/**
 * Visor de la trayectoria: lienzo, leyenda, mandos y eventos. El dibujo está en dibujar.ts
 * y la geometría en escena.ts; aquí solo hay DOM, cámara y entrada (ratón, dedo y lápiz
 * con eventos de puntero, rueda, teclado).
 */
import { el, nuevoId } from '../dom';
import type { Posicion } from '../../nucleo/estado-modal';
import { aMundo, desplazar, encajar as encajarCaja, encajarAnimado, zoomEn, type Camara } from './camara';
import { dibujarEscena, leerColores, type ColoresTema } from './dibujar';
import { avisoNoDibujados, cajaPieza, cotaXEn, coordenadasPlano, resumenEscena, type Escena, type TramoEscena } from './escena';
import { cajaDeTramos, camaraParaMostrar, estaVisible, siguienteTramo, toleranciaPuntero, tramoMasCercano, tramosDeBloques } from './seleccion';
import { estiloHerramienta, type Marcador } from './paleta';
import { encajaEnPlano, prepararMaterial, type MaterialDibujo } from './material2d';
import type { EstadoPieza } from '../../material/pieza';

/** Cómo avisa el visor de lo que el alumno elige en el dibujo. */
export interface OpcionesVisor {
  /** Clic, toque o flechas sobre un tramo (null: clic en vacío o Escape, se quita la selección). */
  alElegirTramo?(tramo: TramoEscena | null, origen: 'puntero' | 'teclado'): void;
  /** Intro sobre el tramo elegido: el editor salta a su línea. */
  alActivarTramo?(tramo: TramoEscena): void;
}

export interface Visor {
  /** Lienzo y leyenda: va en el cuerpo del panel. */
  raiz: HTMLElement;
  /** Botones «Encajar pieza», «Ver todo», «Acercar» y «Alejar»: van en la cabecera del panel. */
  mandos: HTMLElement;
  /** Nueva escena tras cada análisis. Con `encajar`, la cámara vuelve a encuadrar la pieza. */
  ponerEscena(escena: Escena, opciones?: { encajar?: boolean }): void;
  /** Encuadra la pieza (por defecto) o todo el recorrido. */
  encajar(animar?: boolean, modo?: ModoEncaje): void;
  /**
   * Bloques resaltados. Seguro de llamar en cualquier momento, también con bloques sin tramos o que
   * ya no existen. Con `encajar`, si sus tramos quedan fuera de la vista la cámara los encaja con
   * una transición corta (sin ella con `prefers-reduced-motion`); si ya se ven, no se mueve.
   */
  ponerResaltados(bloques: ReadonlySet<number>, opciones?: { encajar?: boolean }): void;
  /** Texto para la región aria-live del visor (p. ej. «Línea 5: G01 X40 Z-20»). */
  anunciar(texto: string): void;
  /**
   * Paso de la ejecución bloque a bloque (Tarea 2.4); null = programa completo. Solo redibuja: la escena
   * no se reconstruye. `punta`: dónde acaba la herramienta (en el plano de la escena: ver `proyectarEnPlano`), o null si algún eje
   * es desconocido; `cotaX`: cómo programa X el alumno en ese paso (para las coordenadas bajo el puntero).
   */
  ponerPaso(paso: number | null, detalle?: DetallePaso): void;
  /** Nota pequeña sobre el dibujo (p. ej. «La línea 12 no genera trayectoria»); null la quita. */
  ponerNota(texto: string | null): void;
  /**
   * La pieza mecanizada en ese momento (null: se dibuja el bruto relleno, como antes). Si es el mismo objeto que la
   * vez anterior no se rehace nada; el dibujo y la imagen se preparan cuando cambia la pieza, no en cada fotograma.
   */
  ponerMaterial(estado: EstadoPieza | null): void;
  /** Vuelve a leer los colores del tema (al cambiar el modo proyector). */
  ponerTema(): void;
  /** Cámara actual (null hasta el primer encaje): para las tareas 2.3 y 2.4 y las pruebas. */
  camara(): Camara | null;
  /** Medida de la última vez que se dibujó (ms), para el informe de rendimiento. */
  ultimoDibujoMs(): number;
  /** Suelta el ResizeObserver, los avisos de matchMedia y los fotogramas pendientes (al quitar el visor). */
  destruir(): void;
}

export type ModoEncaje = 'pieza' | 'todo';

export interface DetallePaso {
  punta?: { h: number; v: number; herramienta: number | null; pos3?: Posicion } | null;
  cotaX?: 'diametro' | 'radio';
  /**
   * La cámara sigue a la herramienta: si los tramos del paso no se ven, vuelve al encaje de la pieza
   * cuando ahí se ven (lo normal) y, si no, los busca como el resaltado de la Tarea 2.3.
   */
  seguir?: boolean;
}

const MARGEN_ENCAJE = 28;
/** Leyenda abierta o cerrada en cada tema; se recuerda entre visitas. */
const CLAVE_LEYENDA = 'depuradorCNC.leyenda.v1';
const MARGEN_INFERIOR = 36;
const FACTOR_BOTON = 1.5;
const DURACION_ENCAJE = 220;
/** Desplazamiento mayor (px) a partir del cual un gesto es un arrastre y no un clic. */
const UMBRAL_CLIC = 5;
const NS = 'http://www.w3.org/2000/svg';

export function crearVisor(opcionesVisor: OpcionesVisor = {}): Visor {
  const idResumen = nuevoId('visor-resumen');
  const idAyuda = nuevoId('visor-ayuda');
  const lienzo = el('canvas', {
    class: 'visor-canvas', tabindex: 0, role: 'img',
    'aria-label': 'Trayectoria de la herramienta en el plano ZX', 'aria-describedby': `${idResumen} ${idAyuda}`,
  });
  const resumen = el('p', { id: idResumen, class: 'solo-lectores' });
  const ayuda = el('p', { id: idAyuda, class: 'solo-lectores' },
    'Rueda del ratón o pellizco para acercar, arrastrar para mover. Clic o toque en un tramo para ver su línea en el programa. Con el foco en el dibujo: flechas para recorrer los tramos en orden de ejecución, Intro para ir a su línea en el programa, Escape para quitar la selección; mayúsculas con las flechas para mover la vista; teclas más y menos para acercar y alejar, cero para encajar la pieza.');
  const anuncio = el('p', { class: 'solo-lectores', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const coordX = el('span');
  const coordZ = el('span');
  const coordenadas = el('p', { class: 'visor-coordenadas', 'aria-hidden': 'true', hidden: true }, coordX, coordZ);
  const aviso = el('p', { class: 'visor-aviso', role: 'status' });
  // La nota la anuncia quien la pone (la barra de ejecución, el resaltado): aquí solo se ve.
  const nota = el('p', { class: 'visor-nota', 'aria-hidden': 'true', hidden: true });
  const idLeyenda = nuevoId('visor-leyenda');
  const bLeyenda = el('button', {
    type: 'button', class: 'boton visor-boton visor-boton--icono visor-alternar-leyenda', 'aria-expanded': 'true', 'aria-controls': idLeyenda,
    'aria-label': 'Leyenda',
  }, iconoLeyenda());
  const zona = el('div', { class: 'visor-lienzo' }, lienzo, coordenadas, aviso, nota, resumen, ayuda, anuncio);

  const herramientasLeyenda = el('ul', { class: 'leyenda-lista' });
  // Solo en la fresa: el punto de un ciclo (o una bajada en Z) visto en planta.
  const itemPuntoCiclo = elementoLeyenda(muestraPuntoCiclo(), 'Punto de ciclo');
  itemPuntoCiclo.hidden = true;
  const leyenda = el('aside', { class: 'visor-leyenda', id: idLeyenda, 'aria-label': 'Leyenda de la trayectoria' },
    el('ul', { class: 'leyenda-lista' },
      elementoLeyenda(muestraLinea('continuo'), 'Avance'),
      elementoLeyenda(muestraLinea('discontinuo'), 'Rápido'),
      elementoLeyenda(muestraLinea('incierto'), 'Desde una posición desconocida'),
      elementoLeyenda(muestraPendiente(), 'Pendiente de validar'),
      itemPuntoCiclo),
    herramientasLeyenda,
    el('p', { class: 'leyenda-nota' }, 'Trayectoria programada, sin compensación de radio'));
  const raiz = el('div', { class: 'visor' }, el('div', { class: 'visor-rejilla' }, zona, leyenda));

  const boton = (texto: string, etiqueta: string | null, icono: SVGSVGElement | null) => el('button', {
    type: 'button', class: `boton visor-boton${etiqueta ? ' visor-boton--icono' : ''}`, ...(etiqueta ? { 'aria-label': etiqueta, title: etiqueta } : {}),
  }, icono, etiqueta ? null : texto);
  const bEncajar = boton('Encajar pieza', null, iconoEncajar());
  const bTodo = boton('Ver todo', null, iconoTodo());
  const bAcercar = boton('', 'Acercar', iconoMas());
  const bAlejar = boton('', 'Alejar', iconoMenos());
  const mandos = el('div', { class: 'visor-mandos', role: 'toolbar', 'aria-label': 'Vista de la trayectoria' }, bEncajar, bTodo, bAcercar, bAlejar, bLeyenda);

  // ------------------------------------------------------------- estado
  let escena: Escena | null = null;
  let cam: Camara | null = null;
  /** true mientras la cámara es la del encaje automático: si cambia el tamaño, se vuelve a encajar. */
  let camAuto = true;
  /**
   * true si la cámara la ha puesto el seguimiento de la herramienta (bloque a bloque) lejos del encaje de la pieza,
   * p. ej. para enseñar la retirada a X100 Z100. No es del alumno: en cuanto el paso vuelve a caber en el encaje de la
   * pieza, o cambia el tamaño del panel, se vuelve a él.
   */
  let camSeguida = false;
  /** Qué encuadra el encaje automático (al cargar, al cambiar de tamaño): lo último que eligió el alumno. */
  let modo: ModoEncaje = 'pieza';
  let resaltados: ReadonlySet<number> = new Set();
  let hastaPaso: number | null = null;
  let detallePaso: DetallePaso = {};
  /** Índice (en `escena.tramos`) del tramo elegido con el puntero o las flechas; −1 = ninguno. */
  let tramoActual = -1;
  // Los colores se leen con el visor ya en el documento: suelto, getComputedStyle no ve las propiedades del tema
  // (al arrancar en modo proyector saldrían los del tema claro). Hasta entonces, los de por defecto.
  let colores: ColoresTema = leerColores(raiz);
  let coloresLeidos = raiz.isConnected;
  /** La pieza que se ha pedido dibujar, y lo ya preparado de ella para este plano y estos colores. */
  let materialEstado: EstadoPieza | null = null;
  let preparado: { estado: EstadoPieza; plano: Escena['plano']; colores: ColoresTema; dibujo: MaterialDibujo | null } | null = null;
  const materialAhora = (): MaterialDibujo | null => {
    if (!materialEstado || !escena) return null;
    if (!preparado || preparado.estado !== materialEstado || preparado.plano !== escena.plano || preparado.colores !== colores) {
      preparado = { estado: materialEstado, plano: escena.plano, colores, dibujo: prepararMaterial(materialEstado, escena.plano, colores) };
    }
    return preparado.dibujo;
  };
  const textoResumen = () => (escena ? `${resumenEscena(escena)}${materialEstado && encajaEnPlano(materialEstado, escena.plano) ? ' Se muestra la pieza mecanizada.' : ''}` : '');
  let destruido = false;
  let ancho = 0;
  let alto = 0;
  let pendiente = 0;
  let animacion = 0;
  /** Cámara a la que va la transición en curso (null si no hay ninguna): las decisiones se toman sobre ella. */
  let objetivo: Camara | null = null;
  let msUltimo = 0;
  const ctx = lienzo.getContext('2d');

  const tema = (): 'claro' | 'proyector' => (document.documentElement.classList.contains('proyector') ? 'proyector' : 'claro');
  /**
   * Encaje con un margen extra por debajo del eje de giro: ahí van la escala gráfica y las
   * coordenadas, que así no pisan el eje ni la pieza.
   */
  const camaraEncajada = (): Camara => {
    const caja = !escena ? { minH: -60, maxH: 10, minV: 0, maxV: 40 } : modo === 'pieza' ? cajaPieza(escena) : escena.caja;
    const previa = encajarCaja(caja, ancho, alto, MARGEN_ENCAJE);
    return encajarCaja({ ...caja, minV: caja.minV - MARGEN_INFERIOR / previa.escala }, ancho, alto, MARGEN_ENCAJE);
  };

  function programar() {
    if (pendiente || destruido) return;
    pendiente = requestAnimationFrame(() => { pendiente = 0; dibujar(); });
  }

  function dibujar() {
    if (destruido) return;
    if (!coloresLeidos && raiz.isConnected) { colores = leerColores(raiz); coloresLeidos = true; }
    if (!ctx || !escena || ancho <= 0 || alto <= 0) return;
    if (!cam) { cam = camaraEncajada(); camAuto = true; }
    const dpr = window.devicePixelRatio || 1;
    const w = Math.max(1, Math.round(ancho * dpr));
    const h = Math.max(1, Math.round(alto * dpr));
    if (lienzo.width !== w || lienzo.height !== h) { lienzo.width = w; lienzo.height = h; }
    const t0 = performance.now();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dibujarEscena(ctx, escena, cam, {
      resaltados, hastaPaso, punta: hastaPaso === null ? null : detallePaso.punta ?? null, tema: tema(), colores, anchoPx: ancho, altoPx: alto,
      material: materialAhora(),
      corteY: hastaPaso === null ? null : detallePaso.punta?.pos3?.y ?? null,
    });
    msUltimo = performance.now() - t0;
  }

  /** Cámara que pone el alumno (zoom, arrastre): ya no se reencaja sola al cambiar el tamaño. */
  function moverCamara(nueva: Camara, auto = false, seguida = false) {
    cancelAnimationFrame(animacion);
    animacion = 0;
    objetivo = null;
    cam = nueva;
    camAuto = auto;
    camSeguida = seguida;
    programar();
  }

  /** Lleva la cámara a `destino`, con transición corta salvo con `prefers-reduced-motion`. */
  function irACamara(destino: Camara, animar: boolean, auto: boolean, seguida = false) {
    const reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!animar || !cam || reducido) { moverCamara(destino, auto, seguida); return; }
    const desde = cam;
    const inicio = performance.now();
    cancelAnimationFrame(animacion);
    objetivo = destino;
    camSeguida = seguida;
    const paso = (ahora: number) => {
      const t = Math.min(1, (ahora - inicio) / DURACION_ENCAJE);
      cam = encajarAnimado(desde, destino, 1 - (1 - t) ** 3);
      camAuto = auto;
      dibujar();
      animacion = t < 1 ? requestAnimationFrame(paso) : 0;
      if (!animacion) objetivo = null;
    };
    animacion = requestAnimationFrame(paso);
  }

  function encajar(animar = false, nuevoModo: ModoEncaje = 'pieza') {
    modo = nuevoModo;
    if (ancho <= 0 || alto <= 0 || !escena) { cam = null; return; }
    irACamara(camaraEncajada(), animar, true);
  }

  function zoomCentro(factor: number) {
    if (!cam) return;
    moverCamara(zoomEn(cam, factor, ancho / 2, alto / 2, ancho, alto));
  }

  // ------------------------------------------------------------- tamaño y densidad de píxeles
  const observador = new ResizeObserver((entradas) => {
    const r = entradas[entradas.length - 1]?.contentRect;
    if (!r) return;
    if (r.width === ancho && r.height === alto) return;
    ancho = r.width;
    alto = r.height;
    // Si la cámara no la ha movido el alumno, el nuevo tamaño vuelve a encajar la pieza.
    if (camAuto || camSeguida) { cam = null; camSeguida = false; cancelAnimationFrame(animacion); animacion = 0; objetivo = null; }
    programar();
  });
  observador.observe(zona);
  // Al pasar la ventana a otra pantalla cambia devicePixelRatio sin cambiar el tamaño.
  let mqDpr: MediaQueryList | null = null;
  const alCambiarDpr = () => { programar(); vigilarDpr(); };
  const vigilarDpr = () => {
    mqDpr?.removeEventListener('change', alCambiarDpr);
    if (destruido) return;
    mqDpr = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    mqDpr.addEventListener('change', alCambiarDpr);
  };
  vigilarDpr();

  // ------------------------------------------------------------- puntero: ratón, dedo y lápiz
  const punteros = new Map<number, { x: number; y: number }>();
  let pellizco: { distancia: number; x: number; y: number } | null = null;
  const local = (ev: PointerEvent | WheelEvent) => { const r = lienzo.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; };
  const datosPellizco = () => {
    const [a, b] = [...punteros.values()];
    return a && b ? { distancia: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 } : null;
  };

  function mostrarCoordenadas(x: number, y: number) {
    if (!cam || !escena) return;
    const m = aMundo(cam, ancho, alto, x, y);
    // X como la programa el alumno: en la ejecución bloque a bloque, la del paso que se mira; si no,
    // la del paso del tramo más cercano al puntero.
    const cota = (hastaPaso !== null ? detallePaso.cotaX : undefined) ?? cotaXEn(escena, m.h, m.v);
    const [primera, segunda] = coordenadasPlano(escena.plano, m.h, m.v, cota);
    coordX.textContent = cota === 'diametro' && escena.plano === 'ZX' ? `${primera} (Ø)` : primera;
    coordZ.textContent = segunda;
    coordenadas.hidden = false;
  }

  /** Gesto en curso que todavía puede ser un clic (un solo puntero y sin moverse). */
  let clic: { id: number; x: number; y: number } | null = null;

  lienzo.addEventListener('pointerdown', (ev) => {
    lienzo.setPointerCapture(ev.pointerId);
    punteros.set(ev.pointerId, local(ev));
    clic = punteros.size === 1 && (ev.pointerType !== 'mouse' || ev.button === 0) ? { id: ev.pointerId, ...local(ev) } : null;
    pellizco = punteros.size === 2 ? datosPellizco() : null;
    lienzo.classList.add('visor-canvas--arrastre');
  });
  lienzo.addEventListener('pointermove', (ev) => {
    const p = local(ev);
    mostrarCoordenadas(p.x, p.y);
    const previo = punteros.get(ev.pointerId);
    if (clic && clic.id === ev.pointerId && Math.hypot(p.x - clic.x, p.y - clic.y) > UMBRAL_CLIC) clic = null;
    if (!previo || !cam) return;
    punteros.set(ev.pointerId, p);
    if (punteros.size === 1) {
      moverCamara(desplazar(cam, p.x - previo.x, p.y - previo.y));
    } else if (punteros.size === 2 && pellizco) {
      const ahora = datosPellizco();
      if (!ahora) return;
      let c = desplazar(cam, ahora.x - pellizco.x, ahora.y - pellizco.y);
      if (pellizco.distancia > 0 && ahora.distancia > 0) c = zoomEn(c, ahora.distancia / pellizco.distancia, ahora.x, ahora.y, ancho, alto);
      pellizco = ahora;
      moverCamara(c);
    }
  });
  const soltar = (ev: PointerEvent) => {
    if (ev.type === 'pointerup' && clic && clic.id === ev.pointerId && punteros.size === 1) {
      const p = local(ev);
      const t = escena && cam ? tramoMasCercano(escena, cam, ancho, alto, p.x, p.y, toleranciaPuntero(ev.pointerType)) : null;
      elegirTramo(t, 'puntero');
    }
    if (clic && clic.id === ev.pointerId) clic = null;
    punteros.delete(ev.pointerId);
    pellizco = punteros.size === 2 ? datosPellizco() : null;
    if (punteros.size === 0) lienzo.classList.remove('visor-canvas--arrastre');
    if (ev.pointerType === 'touch' && punteros.size === 0) coordenadas.hidden = true;
  };
  lienzo.addEventListener('pointerup', soltar);
  lienzo.addEventListener('pointercancel', soltar);
  lienzo.addEventListener('pointerleave', (ev) => { if (!punteros.has(ev.pointerId)) coordenadas.hidden = true; });
  lienzo.addEventListener('wheel', (ev) => {
    if (!cam) return;
    ev.preventDefault();
    const unidad = ev.deltaMode === 1 ? 16 : ev.deltaMode === 2 ? alto : 1;
    const factor = Math.exp(-ev.deltaY * unidad * 0.0015);
    const p = local(ev);
    moverCamara(zoomEn(cam, factor, p.x, p.y, ancho, alto));
  }, { passive: false });
  lienzo.addEventListener('dblclick', () => encajar(true));

  // ------------------------------------------------------------- teclado y botones
  /** Elige el tramo (o ninguno), lo recuerda para las flechas y avisa a la app. */
  function elegirTramo(t: TramoEscena | null, origen: 'puntero' | 'teclado') {
    tramoActual = t && escena ? escena.tramos.indexOf(t) : -1;
    opcionesVisor.alElegirTramo?.(t, origen);
  }

  /** Primer o último tramo de los resaltados desde fuera (diagnóstico, cursor), punto de partida de las flechas. */
  function puntoDePartida(sentido: 1 | -1): number {
    if (!escena) return -1;
    if (tramoActual >= 0 && tramoActual < escena.tramos.length) return tramoActual;
    if (resaltados.size === 0) return -1;
    let i = -1;
    for (let k = 0; k < escena.tramos.length; k++) {
      if (!resaltados.has(escena.tramos[k]!.indiceBloque)) continue;
      i = k;
      if (sentido === -1) break;
    }
    return i;
  }

  lienzo.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || !cam) return;
    const mover = 48;
    const pasoTramo = (sentido: 1 | -1) => {
      if (!escena) return;
      // Bloque a bloque también se puede ir a lo que falta por ejecutar (se ve atenuado): el tramo elegido lleva el cursor a su paso.
      const i = siguienteTramo(escena, puntoDePartida(sentido), sentido, null);
      const t = escena.tramos[i];
      if (t) elegirTramo(t, 'teclado');
    };
    switch (ev.key) {
      case '+': case '=': zoomCentro(FACTOR_BOTON); break;
      case '-': case '−': case '_': zoomCentro(1 / FACTOR_BOTON); break;
      case '0': encajar(true, 'pieza'); break;
      case 'ArrowLeft': if (ev.shiftKey) moverCamara(desplazar(cam, mover, 0)); else pasoTramo(-1); break;
      case 'ArrowRight': if (ev.shiftKey) moverCamara(desplazar(cam, -mover, 0)); else pasoTramo(1); break;
      case 'ArrowUp': if (ev.shiftKey) moverCamara(desplazar(cam, 0, mover)); else pasoTramo(-1); break;
      case 'ArrowDown': if (ev.shiftKey) moverCamara(desplazar(cam, 0, -mover)); else pasoTramo(1); break;
      case 'Enter': {
        const t = escena?.tramos[puntoDePartida(1)];
        if (!t) return;
        opcionesVisor.alActivarTramo?.(t);
        break;
      }
      case 'Escape':
        if (tramoActual < 0 && resaltados.size === 0) return;
        elegirTramo(null, 'teclado');
        break;
      default: return;
    }
    ev.preventDefault();
  });
  bEncajar.addEventListener('click', () => encajar(true, 'pieza'));
  bTodo.addEventListener('click', () => encajar(true, 'todo'));

  // ------------------------------------------------------------- leyenda plegable
  const leerLeyenda = (): Record<'claro' | 'proyector', boolean> => {
    const porDefecto = { claro: true, proyector: false };
    try {
      const v = JSON.parse(localStorage.getItem(CLAVE_LEYENDA) ?? 'null') as unknown;
      if (v && typeof v === 'object') {
        const o = v as Record<string, unknown>;
        return { claro: typeof o.claro === 'boolean' ? o.claro : true, proyector: typeof o.proyector === 'boolean' ? o.proyector : false };
      }
    } catch { /* almacenamiento bloqueado o JSON roto: valores por defecto */ }
    return porDefecto;
  };
  let estadoLeyenda = leerLeyenda();
  const aplicarLeyenda = () => {
    const abierta = estadoLeyenda[tema()];
    leyenda.hidden = !abierta;
    bLeyenda.setAttribute('aria-expanded', String(abierta));
    bLeyenda.title = abierta ? 'Ocultar la leyenda' : 'Mostrar la leyenda';
  };
  bLeyenda.addEventListener('click', () => {
    estadoLeyenda = { ...estadoLeyenda, [tema()]: !estadoLeyenda[tema()] };
    try { localStorage.setItem(CLAVE_LEYENDA, JSON.stringify(estadoLeyenda)); } catch { /* sin almacenamiento: solo en esta visita */ }
    aplicarLeyenda();
  });
  aplicarLeyenda();
  bAcercar.addEventListener('click', () => zoomCentro(FACTOR_BOTON));
  bAlejar.addEventListener('click', () => zoomCentro(1 / FACTOR_BOTON));

  // ------------------------------------------------------------- API
  return {
    raiz,
    mandos,
    ponerEscena(nueva, opciones = {}) {
      const estabaVacia = !escena || escena.tramos.length === 0;
      escena = nueva;
      // Los índices pueden haber cambiado con el nuevo análisis: si el tramo elegido ya no existe o ya no es de un bloque resaltado, se olvida.
      if (tramoActual >= nueva.tramos.length || (tramoActual >= 0 && !resaltados.has(nueva.tramos[tramoActual]!.indiceBloque))) tramoActual = -1;
      if (opciones.encajar || !cam || (estabaVacia && nueva.tramos.length > 0)) cam = null;
      resumen.textContent = textoResumen();
      lienzo.setAttribute('aria-label', nueva.plano === 'ZX' ? 'Trayectoria de la herramienta en el plano ZX'
        : nueva.plano === 'XY' ? 'Trayectoria de la herramienta en planta, plano XY' : 'Trayectoria de la herramienta en alzado, plano XZ');
      itemPuntoCiclo.hidden = nueva.plano !== 'XY';
      const textoAviso = [nueva.aviso, avisoNoDibujados(nueva)].filter(Boolean).join('. ');
      aviso.textContent = textoAviso;
      aviso.hidden = !textoAviso;
      aviso.classList.toggle('visor-aviso--vacio', nueva.tramos.length === 0);
      herramientasLeyenda.replaceChildren(...nueva.herramientas.map((n) => {
        const e = estiloHerramienta(n);
        return elementoLeyenda(muestraHerramienta(e.color, e.marcador), `T${n}`, `herramienta T${n}, ${e.nombre}`);
      }));
      herramientasLeyenda.hidden = nueva.herramientas.length === 0;
      if (!cam) encajar(false, opciones.encajar ? 'pieza' : modo);
      programar();
    },
    encajar,
    ponerResaltados(bloques, opciones = {}) {
      resaltados = new Set(bloques);
      if (escena && tramoActual >= 0 && !resaltados.has(escena.tramos[tramoActual]?.indiceBloque ?? -1)) tramoActual = -1;
      if (opciones.encajar && escena && cam && ancho > 0 && alto > 0) {
        const caja = cajaDeTramos(tramosDeBloques(escena, resaltados));
        const destino = caja ? camaraParaMostrar(cam, caja, ancho, alto) : null;
        if (destino) irACamara(destino, true, false);
      }
      programar();
    },
    anunciar(texto) { anuncio.textContent = ''; anuncio.textContent = texto; },
    ponerPaso(paso, detalle = {}) {
      hastaPaso = paso === null || !Number.isFinite(paso) ? null : paso;
      detallePaso = detalle;
      // Se mira la cámara a la que se va, no la de este fotograma: con pasos rápidos, una transición
      // anterior todavía en marcha acabaría lejos de la herramienta.
      const actual = objetivo ?? cam;
      if (detalle.seguir && hastaPaso !== null && escena && actual && ancho > 0 && alto > 0) {
        const n = hastaPaso;
        // Los tramos del paso y la punta de la herramienta (un paso sin tramos también tiene dónde mirar).
        const deTramos = cajaDeTramos(escena.tramos.filter((t) => t.indicePaso === n));
        const p = detalle.punta;
        const caja = !p ? deTramos : !deTramos ? { minH: p.h, maxH: p.h, minV: p.v, maxV: p.v }
          : { minH: Math.min(deTramos.minH, p.h), maxH: Math.max(deTramos.maxH, p.h), minV: Math.min(deTramos.minV, p.v), maxV: Math.max(deTramos.maxV, p.v) };
        // Margen holgado: un tramo pegado al borde tampoco se lee bien.
        const pieza = caja && modo === 'pieza' ? camaraEncajada() : null;
        const cabeEnPieza = !!caja && !!pieza && estaVisible(caja, pieza, ancho, alto, 32);
        if (caja && camSeguida && cabeEnPieza) irACamara(pieza!, true, true); // vuelve de la retirada al encaje de la pieza
        else if (caja && !estaVisible(caja, actual, ancho, alto, 32)) {
          if (cabeEnPieza) irACamara(pieza!, true, true);
          else {
            // Como camaraParaMostrar, con el mismo margen holgado: conserva la escala y solo la reduce si no cabe.
            const ajustada = encajarCaja(caja, ancho, alto, 60);
            irACamara({ escala: Math.min(actual.escala, ajustada.escala), origenH: ajustada.origenH, origenV: ajustada.origenV }, true, false, true);
          }
        }
      }
      programar();
    },
    ponerNota(texto) { nota.textContent = texto ?? ''; nota.hidden = !texto; },
    ponerMaterial(estado) {
      if (estado === materialEstado) return;
      materialEstado = estado;
      resumen.textContent = textoResumen();
      programar();
    },
    ponerTema() { colores = leerColores(raiz); coloresLeidos = raiz.isConnected; aplicarLeyenda(); programar(); },
    camara: () => cam,
    ultimoDibujoMs: () => msUltimo,
    destruir() {
      destruido = true;
      observador.disconnect();
      mqDpr?.removeEventListener('change', alCambiarDpr);
      mqDpr = null;
      cancelAnimationFrame(pendiente);
      cancelAnimationFrame(animacion);
      pendiente = 0;
      animacion = 0;
    },
  };
}

// ------------------------------------------------------------------ leyenda

function elementoLeyenda(muestra: SVGSVGElement, texto: string, etiqueta?: string): HTMLLIElement {
  return el('li', { class: 'leyenda-elemento', ...(etiqueta ? { 'aria-label': etiqueta } : {}) }, muestra, el('span', {}, texto));
}

function svg(clase: string): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 32 12');
  s.setAttribute('class', `leyenda-muestra ${clase}`);
  s.setAttribute('aria-hidden', 'true');
  return s;
}

function hijo(s: SVGSVGElement, etiqueta: string, atributos: Record<string, string>): SVGElement {
  const e = document.createElementNS(NS, etiqueta);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  s.append(e);
  return e;
}

function muestraLinea(trazo: 'continuo' | 'discontinuo' | 'incierto'): SVGSVGElement {
  const s = svg(`leyenda-muestra--${trazo}`);
  if (trazo === 'incierto') {
    // Como en el dibujo: un trozo punteado que llega al primer punto conocido.
    hijo(s, 'line', { x1: '4', y1: '10', x2: '24', y2: '4' });
    hijo(s, 'circle', { cx: '25.5', cy: '3.6', r: '2.4' });
  } else hijo(s, 'line', { x1: '1', y1: '6', x2: '31', y2: '6' });
  return s;
}

function muestraPendiente(): SVGSVGElement {
  const s = svg('leyenda-muestra--pendiente');
  hijo(s, 'circle', { cx: '16', cy: '6', r: '5.2' });
  const t = hijo(s, 'text', { x: '16', y: '9.2', 'text-anchor': 'middle' });
  t.textContent = '?';
  return s;
}

function muestraPuntoCiclo(): SVGSVGElement {
  const s = svg('leyenda-muestra--punto');
  hijo(s, 'circle', { cx: '16', cy: '6', r: '3.6' });
  hijo(s, 'circle', { cx: '16', cy: '6', r: '1.3', class: 'relleno' });
  return s;
}

function muestraHerramienta(color: string, forma: Marcador): SVGSVGElement {
  const s = svg('leyenda-muestra--herramienta');
  s.style.color = color;
  hijo(s, 'line', { x1: '1', y1: '6', x2: '31', y2: '6' });
  const r = 3.6;
  const x = 16;
  const y = 6;
  const d: Record<Marcador, string> = {
    ninguno: '',
    circulo: `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`,
    cuadrado: `M${x - r * 0.85} ${y - r * 0.85}h${r * 1.7}v${r * 1.7}h${-r * 1.7}z`,
    triangulo: `M${x} ${y - r * 1.1}L${x + r} ${y + r * 0.75}L${x - r} ${y + r * 0.75}z`,
    trianguloInvertido: `M${x} ${y + r * 1.1}L${x + r} ${y - r * 0.75}L${x - r} ${y - r * 0.75}z`,
    rombo: `M${x} ${y - r * 1.15}L${x + r} ${y}L${x} ${y + r * 1.15}L${x - r} ${y}z`,
    aspa: `M${x - r} ${y - r}L${x + r} ${y + r}M${x + r} ${y - r}L${x - r} ${y + r}`,
    cruz: `M${x - r * 1.1} ${y}H${x + r * 1.1}M${x} ${y - r * 1.1}V${y + r * 1.1}`,
    estrella: Array.from({ length: 10 }, (_, i) => {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 === 0 ? r * 1.15 : r * 0.5;
      return `${i === 0 ? 'M' : 'L'}${(x + rr * Math.cos(a)).toFixed(2)} ${(y + rr * Math.sin(a)).toFixed(2)}`;
    }).join('') + 'z',
  };
  if (d[forma]) hijo(s, 'path', { d: d[forma], class: forma === 'aspa' || forma === 'cruz' ? 'abierta' : 'cerrada' });
  return s;
}

function icono(d: string): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'icono');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}
const iconoEncajar = () => icono('M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5');
const iconoLeyenda = () => icono('M4 7h2M9 7h11M4 12h2M9 12h11M4 17h2M9 17h11');
const iconoTodo = () => icono('M4 4l5 5M4 4v5M4 4h5M20 4l-5 5M20 4v5M20 4h-5M4 20l5-5M4 20v-5M4 20h5M20 20l-5-5M20 20v-5M20 20h-5');
const iconoMas = () => icono('M12 5v14M5 12h14');
const iconoMenos = () => icono('M5 12h14');
