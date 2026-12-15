import { cargarDialecto } from '../dialectos/cargar';
import type { Programa } from '../nucleo/ast';
import type { Diagnostico } from '../validador/regla';
import type { Traza } from '../nucleo/interprete';
import { analizarTodo, crearAlmacen, guardarEstado, leerEstado, type EstadoApp } from './estado-app';
import { crearEditor } from './editor/editor';
import { contarGravedades, crearLista, frasesRecuento } from './diagnosticos/lista';
import { activarSinConexion } from './sin-conexion';
import { campoTolerancia, formularioConfiguracion, selectorMaquina } from './configuracion/maquina';
import { formularioBruto } from './configuracion/bruto';
import { tablaHerramientas } from './configuracion/herramientas';
import { EJEMPLOS, ejemplosDe } from './ficheros/ejemplos';
import { EXTENSIONES, FIN_LINEA_POR_DEFECTO, descargarPrograma, detectarFinLinea, extensionAdmitida, leerFichero, type FinLinea } from './ficheros/cargar-guardar';
import { el, nuevoId } from './dom';
import { crearVisor } from './visor2d/visor';
import { construirEscena, proyectarEnPlano, type Escena, type PlanoEscena, type PlanoFresa, type TramoEscena } from './visor2d/escena';
import { AYUDA_ALZADO_XZ, guardarPlanoFresa, leerPlanoFresa } from './visor2d/plano-fresa';
import { bloqueDeLinea, bloquesResaltados, primerDiagnosticoDeBloque, textoAnuncio, tramosDeBloques } from './visor2d/seleccion';
import { ajustar, bloqueDeberiaMover, infoMovimiento, mover, subrutinaDeCadaPaso, textoPaso, type AccionCursor, type CursorEjecucion, type InfoMovimiento } from './ejecucion/cursor';
import { cambiosDeEstado, contextoDelPaso, contextoEstado, crearPanelEstado, primerPasoQueFija, type ContextoEstado } from './ejecucion/panel-estado';
import { crearBarra, type InfoBarra } from './ejecucion/barra';
import { ESTADO_VISTA_INICIAL, cargarVista3d, crearSinFallar, siguienteVista, type EventoVista, type VistaTrayectoria } from './visor3d/vista';
import type { Visor3d } from './visor3d/visor3d';
import { simularPieza, type EstadoPieza, type SimulacionPieza } from '../material/pieza';
import { avisoMaterial, lineaDeLaIncertidumbre } from './material/avisos';
import type { Bruto, Herramienta } from '../validador/regla';

/** Retardo entre la última tecla y el análisis. */
const RETARDO_ANALISIS = 300;
/** Retardo entre un análisis y el cálculo de la pieza mecanizada: el alumno que sigue escribiendo no lo espera. */
const RETARDO_MATERIAL = 60;
/** Retardo entre un movimiento del cursor y el resalte de su bloque (una ráfaga de flechas resalta solo el último). */
const RETARDO_CURSOR = 120;
/** Panel del estado del paso abierto o plegado en cada tema; se recuerda entre visitas. */
const CLAVE_ESTADO_PASO = 'depuradorCNC.estadoPaso.v1';
/** Última pestaña de la columna derecha en modo proyector. */
const CLAVE_PESTANA_PROYECTOR = 'depuradorCNC.pestanaProyector.v1';
const NOMBRES_VISTA: Record<Vista, string> = { programa: 'Programa', diagnosticos: 'Diagnósticos', trayectoria: 'Trayectoria' };

type Vista = 'programa' | 'diagnosticos' | 'trayectoria';

export function iniciarApp(raiz: HTMLElement): void {
  const almacen = crearAlmacen(leerEstado(), conRetardo(guardarEstado, 300));
  let nombreFichero = 'programa.nc';
  let diagnosticos: Diagnostico[] = [];
  let programa: Programa | null = null;

  // ------------------------------------------------------------- cabecera
  const anuncio = el('div', { class: 'solo-lectores', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const estadoFichero = el('p', { class: 'estado-fichero', role: 'status' });

  const idEjemplos = nuevoId('ejemplos');
  const ejemplos = el('select', { id: idEjemplos, class: 'campo-select' });
  const pintarEjemplos = () => {
    ejemplos.replaceChildren(el('option', { value: '' }, 'Elige un ejemplo…'),
      ...ejemplosDe(almacen.obtener().dialecto).map((e) => el('option', { value: e.id }, e.titulo)));
  };
  pintarEjemplos();
  ejemplos.addEventListener('change', () => {
    const e = EJEMPLOS.find((x) => x.id === ejemplos.value);
    ejemplos.value = '';
    if (!e || !puedeSustituir()) return;
    nombreFichero = `${e.id}.nc`;
    const conSuPieza = puedeSustituirPieza();
    if (conSuPieza) almacen.cambiar({ bruto: e.contexto.bruto, herramientas: e.contexto.herramientas });
    cargarPrograma(e.fuente, FIN_LINEA_POR_DEFECTO, `Ejemplo «${e.titulo}» abierto${conSuPieza ? ', con su bruto y sus herramientas' : '. Se mantienen tu bruto y tus herramientas'}.`);
  });

  const entradaFichero = el('input', { type: 'file', accept: [...EXTENSIONES, 'text/plain'].join(','), class: 'solo-lectores', tabindex: -1, 'aria-hidden': 'true' });
  const abrir = el('button', { type: 'button', class: 'boton' }, iconoAbrir(), 'Abrir');
  abrir.addEventListener('click', () => entradaFichero.click());
  entradaFichero.addEventListener('change', async () => {
    const f = entradaFichero.files?.[0];
    entradaFichero.value = '';
    if (!f) return;
    if (!extensionAdmitida(f.name)) { avisar(`«${f.name}» no es un programa: abre un fichero .nc, .txt o .pim.`); return; }
    if (!puedeSustituir()) return;
    try {
      const { texto, codificacion } = await leerFichero(f);
      nombreFichero = f.name;
      cargarPrograma(texto, detectarFinLinea(texto), `«${f.name}» abierto${codificacion === 'windows-1252' ? ' (codificación de Windows, windows-1252)' : ''}.`);
    } catch {
      avisar(`No se ha podido leer «${f.name}».`);
    }
  });
  const guardar = el('button', { type: 'button', class: 'boton' }, iconoGuardar(), 'Guardar');
  guardar.addEventListener('click', () => { descargarPrograma(editor.texto(), nombreFichero, almacen.obtener().finLinea); avisar(`Guardado como «${nombreFichero}» en tus descargas.`); });

  const abrirConfig = el('button', { type: 'button', class: 'boton', 'aria-haspopup': 'dialog' }, iconoAjustes(), 'Máquina y herramientas');
  const proyector = el('button', { type: 'button', class: 'boton boton--alternar', 'aria-pressed': String(almacen.obtener().modoProyector) }, iconoProyector(), 'Modo proyector');
  proyector.addEventListener('click', () => almacen.cambiar({ modoProyector: !almacen.obtener().modoProyector }));

  const cabecera = el('header', { class: 'cabecera' },
    el('div', { class: 'marca' },
      el('h1', { class: 'marca-titulo' }, 'Depurador CNC'),
      el('p', { class: 'marca-lema' }, 'Pega tu programa y entiende cada fallo')),
    el('div', { class: 'cabecera-controles' },
      selectorMaquina(almacen),
      el('div', { class: 'campo' }, el('label', { for: idEjemplos }, 'Ejemplos'), ejemplos),
      el('div', { class: 'grupo-botones', role: 'group', 'aria-label': 'Fichero' }, abrir, guardar, entradaFichero),
      el('div', { class: 'grupo-botones', role: 'group', 'aria-label': 'Vista' }, abrirConfig, proyector),
    ),
  );

  // ------------------------------------------------------------- paneles
  const contEditor = el('div', { class: 'editor', id: 'editor' });
  const numeroLineas = el('span', { class: 'panel-dato' });
  const panelEditor = panel('programa', 'Programa', contEditor, numeroLineas);

  const lista = crearLista((i) => elegir(i));
  const panelDiag = panel('diagnosticos', 'Diagnósticos', lista.raiz);

  const visor = crearVisor({
    alElegirTramo: (t, origen) => elegirTramo(t, origen),
    alActivarTramo: (t) => activarTramo(t),
  });
  /** La cámara vuelve a encuadrarlo todo tras el próximo análisis (ejemplo, fichero o máquina nuevos). */
  let encajarTrasAnalisis = true;
  // Ejecución bloque a bloque: la barra bajo el dibujo y el estado del paso al lado o debajo (según el ancho del panel).
  const barra = crearBarra({
    alMover: (accion, origen) => moverPaso(accion, origen),
    alSalir: () => { salirDeEjecucion(); mostrarLateral('trayectoria'); },
    alAlternarEstado: () => alternarEstado(),
  });
  const panelEstado = crearPanelEstado();
  const idEstado = nuevoId('estado-paso');
  const envolturaEstado = el('div', { class: 'ejecucion-estado', id: idEstado, hidden: true }, panelEstado.raiz);
  // El contenedor mide el panel (consulta de contenedor) y la rejilla de dentro reparte dibujo, barra y estado.
  const ejecucion = el('div', { class: 'ejecucion-rejilla' }, visor.raiz, barra.raiz, envolturaEstado);
  const contEjecucion = el('div', { class: 'ejecucion' }, ejecucion);
  // Selector «2D | 3D»: la 3D (three.js) se carga con import() la primera vez que se abre.
  const b2d = el('button', { type: 'button', class: 'selector-vista-opcion', 'aria-pressed': 'true' }, '2D');
  const b3d = el('button', { type: 'button', class: 'selector-vista-opcion', 'aria-pressed': 'false' }, '3D');
  const selectorVista = el('div', { class: 'selector-vista', role: 'group', 'aria-label': 'Vista de la trayectoria' }, b2d, b3d);
  const mensajeVista = el('p', { class: 'selector-vista-mensaje', role: 'status' });
  // Solo en la fresa: el plano de la vista 2D (planta XY o alzado XZ). Con el torno no hay nada que elegir.
  const bXY = el('button', { type: 'button', class: 'selector-vista-opcion', 'aria-pressed': 'true' }, 'Planta XY');
  const bXZ = el('button', { type: 'button', class: 'selector-vista-opcion', 'aria-pressed': 'false', title: AYUDA_ALZADO_XZ }, 'Alzado XZ');
  const selectorPlano = el('div', { class: 'selector-vista', role: 'group', 'aria-label': 'Plano de la vista de fresa', hidden: true }, bXY, bXZ);
  // Pieza mecanizada: un conmutador común a la 2D y la 3D y, sobre el dibujo, lo que falta para calcularla.
  const bMaterial = el('button', {
    type: 'button', class: 'boton visor-boton', 'aria-pressed': String(almacen.obtener().mostrarMaterial),
    title: 'Enseña la pieza mecanizada: el material que queda tras los cortes del programa',
  }, 'Material');
  const idAvisoMaterial = nuevoId('aviso-material');
  const textoAvisoMaterial = el('span', { class: 'material-aviso-texto' });
  const abrirDesdeAviso = el('button', { type: 'button', class: 'boton boton--secundario material-aviso-boton', 'aria-haspopup': 'dialog' }, 'Máquina y herramientas');
  const avisoMat = el('div', { class: 'material-aviso', id: idAvisoMaterial, role: 'status', hidden: true }, textoAvisoMaterial, abrirDesdeAviso);
  const mandosTray = el('div', { class: 'trayectoria-mandos' }, selectorVista, selectorPlano, bMaterial, visor.mandos, mensajeVista);
  const panelTray = panel('trayectoria', 'Trayectoria', contEjecucion, mandosTray);
  contEjecucion.before(avisoMat);
  // Solo en desarrollo: acceso al visor desde la consola para las capturas y las medidas.
  if (import.meta.env.DEV) (window as unknown as { visorTrayectoria: typeof visor }).visorTrayectoria = visor;

  // ------------------------------------------------------------- vista 2D o 3D
  // Las dos vistas reciben siempre lo mismo (escena, resaltado y paso): al cambiar de una a otra se conserva.
  // La 2D se actualiza aunque esté oculta (sin tamaño no dibuja); la 3D solo existe mientras se ve.
  let visor3d: Visor3d | null = null;
  let modulo3d: typeof import('./visor3d/visor3d') | null = null;
  let estadoVista = ESTADO_VISTA_INICIAL;
  /** «Corte» de la 3D: se conserva aunque la 3D se destruya al volver a la 2D. */
  let corte3d = false;
  /** Giro del plano XZ: se conserva aunque la 3D se destruya al volver a la 2D. */
  let anguloPlano = 0;
  let ultimoResaltado: ReadonlySet<number> = new Set();
  let ultimoPaso: { n: number | null; detalle: Parameters<typeof visor.ponerPaso>[1] } = { n: null, detalle: {} };
  function ponerResaltadosVistas(bloques: ReadonlySet<number>, opciones?: { encajar?: boolean }) {
    ultimoResaltado = new Set(bloques);
    visor.ponerResaltados(bloques, opciones);
    visor3d?.ponerResaltados(bloques);
  }
  let ultimaNota: string | null = null;
  function ponerNotaVistas(texto: string | null) {
    ultimaNota = texto;
    visor.ponerNota(texto);
    visor3d?.ponerNota(texto);
  }
  function ponerPasoVistas(n: number | null, detalle: Parameters<typeof visor.ponerPaso>[1] = {}) {
    ultimoPaso = { n, detalle };
    visor.ponerPaso(n, detalle);
    visor3d?.ponerPaso(n, { punta: detalle?.punta ?? null });
  }
  function despacharVista(ev: EventoVista) {
    const r = siguienteVista(estadoVista, ev);
    estadoVista = r.estado;
    for (const a of r.acciones) {
      if (a === 'cargar') {
        void cargarVista3d(() => import('./visor3d/visor3d')).then((m) => {
          modulo3d = m;
          despacharVista(m ? { tipo: 'cargada' } : { tipo: 'fallo' });
        });
      } else if (a === 'crear3d') crearVista3d();
      else destruirVista3d();
    }
    pintarSelectorVista();
  }
  function crearVista3d() {
    destruirVista3d();
    const m = modulo3d;
    // Sin WebGL (o la GPU no deja crear el contexto): se queda la 2D con el mensaje, sin propagar el error.
    const v = m ? crearSinFallar(() => m.crearVisor3d({ angulo: anguloPlano, alCambiarAngulo: (a) => { anguloPlano = a; }, corte: corte3d, alCambiarCorte: (c) => { corte3d = c; } })) : null;
    const ok = v !== null && crearSinFallar(() => {
      visor.raiz.after(v.raiz);
      visor.mandos.after(v.mandos);
      visor3d = v;
      if (escena) v.ponerEscena(escena, { encajar: true });
      v.ponerResaltados(ultimoResaltado);
      v.ponerPaso(ultimoPaso.n, { punta: ultimoPaso.detalle?.punta ?? null });
      v.ponerNota(ultimaNota);
      v.ponerMaterial(materialEnVistas);
      return true;
    }) === true;
    if (!ok) {
      if (v) { visor3d = v; destruirVista3d(); }
      despacharVista({ tipo: 'fallo' });
    }
  }
  function destruirVista3d() {
    if (!visor3d) return;
    const v = visor3d;
    visor3d = null;
    try { v.destruir(); } catch (err) { console.warn(err); }
  }
  let viendo3d = false;
  let planoFresa: PlanoFresa = leerPlanoFresa();
  const esFresaActual = () => cargarDialecto(almacen.obtener().dialecto).tipo === 'fresa';
  /** Plano del dibujo: el del torno es fijo (ZX); en la fresa lo elige el alumno. */
  const planoActual = (): PlanoEscena => (esFresaActual() ? planoFresa : 'ZX');
  function pintarSelectorPlano() {
    selectorPlano.hidden = !esFresaActual() || viendo3d;
    bXY.setAttribute('aria-pressed', String(planoFresa === 'XY'));
    bXZ.setAttribute('aria-pressed', String(planoFresa === 'XZ'));
  }
  function elegirPlano(p: PlanoFresa) {
    if (p === planoFresa) return;
    planoFresa = p;
    guardarPlanoFresa(p);
    pintarSelectorPlano();
    if (!traza || !programa || !esFresaActual()) return;
    // Otra proyección de la misma traza: se rehace la escena y la cámara vuelve a encajar la pieza.
    escena = escenaDe(traza, almacen.obtener().bruto);
    visor.ponerEscena(escena, { encajar: true });
    visor3d?.ponerEscena(escena, { encajar: false });
    if (cursor.paso !== null) mostrarPaso('reanalisis');
    anuncio.textContent = `Vista de fresa: ${p === 'XY' ? 'planta XY' : 'alzado XZ'}.`;
  }
  bXY.addEventListener('click', () => elegirPlano('XY'));
  bXZ.addEventListener('click', () => elegirPlano('XZ'));
  selectorPlano.addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    ev.preventDefault();
    const p: PlanoFresa = ev.key === 'ArrowLeft' ? 'XY' : 'XZ';
    elegirPlano(p);
    (p === 'XY' ? bXY : bXZ).focus();
  });
  function pintarSelectorVista() {
    const e = estadoVista;
    b2d.setAttribute('aria-pressed', String(e.pedida === '2d'));
    b3d.setAttribute('aria-pressed', String(e.pedida === '3d'));
    const sin3d = e.carga === 'no-disponible';
    b3d.setAttribute('aria-disabled', String(sin3d));
    if (sin3d) b3d.title = e.mensaje ?? ''; else b3d.removeAttribute('title');
    const ver3d = e.visible === '3d' && !!visor3d;
    viendo3d = ver3d;
    pintarSelectorPlano();
    visor.raiz.hidden = ver3d;
    visor.mandos.hidden = ver3d;
    mensajeVista.textContent = e.mensaje ?? (e.carga === 'cargando' && e.pedida === '3d' ? 'Cargando la vista 3D…' : '');
    mensajeVista.hidden = !mensajeVista.textContent;
    mensajeVista.classList.toggle('selector-vista-mensaje--aviso', !!e.mensaje);
  }
  b2d.addEventListener('click', () => despacharVista({ tipo: 'elegir', vista: '2d' }));
  b3d.addEventListener('click', () => despacharVista({ tipo: 'elegir', vista: '3d' }));
  selectorVista.addEventListener('keydown', (ev) => {
    // Flechas entre las dos opciones, como un grupo de botones de radio.
    if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
    ev.preventDefault();
    const v: VistaTrayectoria = ev.key === 'ArrowLeft' ? '2d' : '3d';
    despacharVista({ tipo: 'elegir', vista: v });
    (v === '2d' ? b2d : b3d).focus();
  });
  pintarSelectorVista();
  if (import.meta.env.DEV) (window as unknown as { vista3d: unknown }).vista3d = { visor: () => visor3d, elegir: (v: VistaTrayectoria) => despacharVista({ tipo: 'elegir', vista: v }) };

  // Pestañas: en pantallas estrechas (menos de 900 px), las tres vistas; en modo proyector desde 900 px,
  // la columna derecha con Diagnósticos y Trayectoria (el programa, a la izquierda y a todo lo alto).
  // Las dos usan el mismo patrón (crearPestanas); los dos modos no coinciden nunca.
  const vistas: Vista[] = ['programa', 'diagnosticos', 'trayectoria'];
  const paneles: Record<Vista, HTMLElement> = { programa: panelEditor, diagnosticos: panelDiag, trayectoria: panelTray };
  const marcaPestanaDiag = el('span', { class: 'pestana-cuenta' });
  const marcaPestanaDiagProyector = el('span', { class: 'pestana-cuenta' });
  const estrecho = window.matchMedia('(max-width: 899.98px)');
  const pestanas = crearPestanas(vistas, 'pestana', 'Vistas', marcaPestanaDiag, (v) => {
    for (const w of vistas) paneles[w].classList.toggle('panel--activo', w === v);
    if (v === 'programa') editor.vista.requestMeasure();
  });
  const barraPestanas = pestanas.barra;
  const ponerVista = pestanas.poner;
  const vistasLateral: Vista[] = ['diagnosticos', 'trayectoria'];
  /** true mientras la aplicación cambia de pestaña por su cuenta (no se guarda como preferencia). */
  let cambioAutomatico = false;
  const pestanasProyector = crearPestanas(vistasLateral, 'pestana-proyector', 'Vista de la columna derecha', marcaPestanaDiagProyector, (v) => {
    for (const w of vistasLateral) paneles[w].classList.toggle('panel--lateral-activo', w === v);
    // Solo se recuerda la pestaña que elige el alumno, no los cambios automáticos.
    if (proyectorConPestanas() && !cambioAutomatico) { try { localStorage.setItem(CLAVE_PESTANA_PROYECTOR, v); } catch { /* solo en esta visita */ } }
  });
  pestanasProyector.barra.classList.add('pestanas--proyector');
  const proyectorConPestanas = () => !estrecho.matches && almacen.obtener().modoProyector;
  /** En modo proyector, pasa la columna derecha a esa vista (fuera de él no hace nada). */
  function mostrarLateral(v: 'diagnosticos' | 'trayectoria') {
    if (proyectorConPestanas() && pestanasProyector.activa() !== v) {
      cambioAutomatico = true;
      try { pestanasProyector.poner(v); } finally { cambioAutomatico = false; }
    }
  }
  function aplicarModoPestanas() {
    const conProyector = proyectorConPestanas();
    for (const v of vistas) {
      if (estrecho.matches) { paneles[v].setAttribute('role', 'tabpanel'); paneles[v].setAttribute('aria-labelledby', `pestana-${v}`); }
      else if (conProyector && v !== 'programa') { paneles[v].setAttribute('role', 'tabpanel'); paneles[v].setAttribute('aria-labelledby', `pestana-proyector-${v}`); }
      else { paneles[v].removeAttribute('role'); paneles[v].setAttribute('aria-labelledby', `titulo-${v}`); }
    }
    // aria-controls solo en la barra que se ve: las dos barras muestran los mismos paneles y cada panel
    // tiene que tener una sola pestaña que lo controle.
    const controlar = (barra: HTMLElement, si: boolean) => barra.querySelectorAll<HTMLElement>('[role="tab"]').forEach((b) => {
      if (si) b.setAttribute('aria-controls', `panel-${b.dataset.vista}`);
      else b.removeAttribute('aria-controls');
    });
    controlar(pestanas.barra, estrecho.matches);
    controlar(pestanasProyector.barra, conProyector);
    raiz.classList.toggle('con-pestanas', estrecho.matches);
    raiz.classList.toggle('con-pestanas-proyector', conProyector);
    editor.vista.requestMeasure();
  }
  {
    let guardada: string | null = null;
    try { guardada = localStorage.getItem(CLAVE_PESTANA_PROYECTOR); } catch { /* sin almacenamiento */ }
    pestanasProyector.poner(guardada === 'trayectoria' ? 'trayectoria' : 'diagnosticos');
  }

  const mesa = el('main', { class: 'mesa', id: 'principal' }, panelEditor, pestanasProyector.barra, panelTray, panelDiag);

  // ------------------------------------------------------------- configuración (diálogo)
  const cerrarConfig = el('button', { type: 'button', class: 'boton' }, 'Cerrar');
  const dialogo = el('dialog', { class: 'hoja-config', 'aria-labelledby': 'titulo-config' },
    el('div', { class: 'hoja-config-cabeza' }, el('h2', { id: 'titulo-config' }, 'Máquina y herramientas'), cerrarConfig),
    el('div', { class: 'hoja-config-cuerpo' },
      seccionConfig('Configuración de la máquina', 'Lo que el manual deja a los parámetros máquina. Cambiarlo vuelve a analizar el programa.', formularioConfiguracion(almacen)),
      seccionConfig('Bruto', 'Opcional. Sin bruto no se comprueban los choques con el material ni con el plato.', formularioBruto(almacen)),
      seccionConfig('Herramientas', 'Opcional. Tu tabla de herramientas y correctores.', tablaHerramientas(almacen)),
      seccionConfig('Arcos', null, campoTolerancia(almacen)),
    ),
  );
  abrirConfig.addEventListener('click', () => dialogo.showModal());
  abrirDesdeAviso.addEventListener('click', () => dialogo.showModal());
  cerrarConfig.addEventListener('click', () => dialogo.close());
  dialogo.addEventListener('click', (ev) => { if (ev.target === dialogo) dialogo.close(); });
  // El foco vuelve al botón que abrió el diálogo (el del aviso, si se abrió desde ahí y sigue a la vista).
  let abiertoDesde: HTMLElement = abrirConfig;
  abrirConfig.addEventListener('click', () => { abiertoDesde = abrirConfig; });
  abrirDesdeAviso.addEventListener('click', () => { abiertoDesde = abrirDesdeAviso; });
  dialogo.addEventListener('close', () => { (abiertoDesde.isConnected && !abiertoDesde.closest('[hidden]') ? abiertoDesde : abrirConfig).focus(); });

  raiz.replaceChildren(
    el('a', { class: 'saltar', href: '#editor' }, 'Saltar al programa'),
    cabecera, barraPestanas, mesa, el('footer', { class: 'pie' }, estadoFichero), anuncio, dialogo,
  );

  // ------------------------------------------------------------- editor
  let cargando = false;
  const inicial = almacen.obtener();
  const editor = crearEditor(contEditor, inicial.fuente, cargarDialecto(inicial.dialecto).sintaxis, (texto) => {
    if (cargando) return;
    almacen.cambiar({ fuente: texto, diagnosticoSeleccionado: null, bloqueSeleccionado: null });
  });
  // Clic en la marca del margen: se elige el diagnóstico más grave de esa línea (en proyector, a la pestaña Diagnósticos).
  editor.alPulsarMargen((linea) => {
    const b = programa ? bloqueDeLinea(programa, linea) : null;
    const i = b ? primerDiagnosticoDeBloque(diagnosticos, b.indice) : null;
    if (i !== null) elegir(i);
  });
  editor.alMoverCursor((linea) => {
    clearTimeout(temporizadorCursor);
    temporizadorCursor = setTimeout(() => cursorEnLinea(linea), RETARDO_CURSOR);
  });
  document.querySelector<HTMLAnchorElement>('.saltar')?.addEventListener('click', (ev) => { ev.preventDefault(); if (estrecho.matches) ponerVista('programa'); editor.vista.focus(); });

  function cargarPrograma(texto: string, finLinea: FinLinea, mensaje: string) {
    if (cursor.paso !== null) salirDeEjecucion(false);
    cargando = true;
    editor.ponerTexto(texto);
    cargando = false;
    encajarTrasAnalisis = true;
    almacen.cambiar({ fuente: editor.texto(), finLinea, diagnosticoSeleccionado: null, bloqueSeleccionado: null });
    analizarYa();
    editor.vista.scrollDOM.scrollTop = 0;
    avisar(mensaje);
  }

  /** Antes de sustituir el programa, se pregunta si lo que hay no es un ejemplo ni está vacío. */
  function puedeSustituir(): boolean {
    const t = editor.texto().trim();
    if (t === '' || EJEMPLOS.some((e) => e.fuente.trim() === t)) return true;
    return window.confirm('Se sustituirá el programa del editor. Si no lo has guardado, se perderá. ¿Seguir?');
  }

  /** Un ejemplo trae su bruto y sus herramientas: si el alumno ha puesto los suyos, se pregunta antes de cambiarlos. */
  function puedeSustituirPieza(): boolean {
    const { bruto, herramientas } = almacen.obtener();
    // Sin depender del orden de los campos, que cambia al guardar y volver a leer.
    const igual = (a: unknown, b: unknown): boolean => a === b || (typeof a === 'object' && typeof b === 'object' && a !== null && b !== null
      && [...new Set([...Object.keys(a), ...Object.keys(b)])].every((k) => igual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k])));
    const propioBruto = bruto !== undefined && !EJEMPLOS.some((e) => igual(e.contexto.bruto, bruto));
    const propiasHerramientas = herramientas.length > 0 && !EJEMPLOS.some((e) => igual(e.contexto.herramientas, herramientas));
    if (!propioBruto && !propiasHerramientas) return true;
    return window.confirm('El ejemplo trae su bruto y sus herramientas. ¿Sustituir los tuyos? Si cancelas, el ejemplo se abre con los que tienes.');
  }

  function elegir(i: number) {
    const d = diagnosticos[i];
    if (!d) return;
    // Un diagnóstico señala un bloque, no un paso (el bloque puede ejecutarse varias veces o ninguna): se sale del paso a paso.
    if (cursor.paso !== null) salirDeEjecucion();
    mostrarLateral('diagnosticos');
    almacen.cambiar({ diagnosticoSeleccionado: i });
    if (estrecho.matches) { ponerVista('programa'); editor.irA(d, true); }
    else editor.irA(d, false);
    if (programa) resaltar(bloquesResaltados({ diagnostico: d }, programa), true);
  }

  // ------------------------------------------------------------- resalte cruzado
  /** Resalta esos bloques en la trayectoria y los guarda como selección; con `encajar`, la cámara los busca si no se ven. */
  function resaltar(bloques: Set<number>, encajar: boolean) {
    almacen.cambiar({ bloqueSeleccionado: bloques.values().next().value ?? null });
    ponerResaltadosVistas(bloques, { encajar });
    const primero = bloques.values().next().value;
    ponerNotaVistas(primero !== undefined && escena && tramosDeBloques(escena, bloques).length === 0 ? notaSinTrayectoria(primero) : null);
  }

  /**
   * «La línea 12 no genera trayectoria (mira el diagnóstico)», para un bloque que no dibuja nada pero del que se
   * esperaba un movimiento (cotas, código de movimiento o ciclo) o que tiene diagnósticos. En un `G96 S180 M03`
   * no se avisa: no enseñaría nada.
   */
  function notaSinTrayectoria(bloque: number): string | null {
    const b = programa?.bloques[bloque];
    if (!b || !bloqueDeberiaMover(b, diagnosticos, infoMov)) return null;
    const linea = programa?.bloques[bloque]?.linea ?? bloque + 1;
    return `La línea ${linea} no genera trayectoria${diagnosticos.some((d) => d.indiceBloque === bloque) ? ' (mira el diagnóstico)' : ''}`;
  }

  /** Quita el resalte de la trayectoria, del editor y de la lista. */
  function quitarSeleccion() {
    almacen.cambiar({ diagnosticoSeleccionado: null, bloqueSeleccionado: null });
    ponerResaltadosVistas(new Set());
    ponerNotaVistas(null);
    editor.quitarResalte();
  }

  /** El cursor llega a una línea: se resalta su bloque; sin bloque (comentario, línea vacía), se quita. */
  let temporizadorCursor: ReturnType<typeof setTimeout> | undefined;
  function cursorEnLinea(linea: number) {
    if (!programa) return;
    // El alumno lleva el cursor a otra línea: elige un bloque, no un paso; se sale del paso a paso.
    if (cursor.paso !== null) salirDeEjecucion();
    const bloques = bloquesResaltados({ lineaCursor: linea }, programa);
    const d = diagnosticos[almacen.obtener().diagnosticoSeleccionado ?? -1];
    if (d && !bloques.has(d.indiceBloque)) almacen.cambiar({ diagnosticoSeleccionado: null });
    resaltar(bloques, true);
  }

  /** Clic, toque o flechas en el dibujo. El editor salta a la línea con un clic; con las flechas solo se anuncia. */
  function elegirTramo(t: TramoEscena | null, origen: 'puntero' | 'teclado') {
    // Bloque a bloque, un tramo señala un paso concreto: el cursor va a ese paso. Escape sale; un clic en vacío no hace nada.
    if (cursor.paso !== null) {
      if (t) moverPaso({ ir: t.indicePaso }, 'discreto');
      else if (origen === 'teclado') salirDeEjecucion();
      return;
    }
    const b = t && programa ? programa.bloques[t.indiceBloque] : undefined;
    if (!t || !b) { quitarSeleccion(); return; }
    if (origen === 'puntero') mostrarLateral('trayectoria');
    resaltar(new Set([b.indice]), origen === 'teclado');
    visor.anunciar(textoAnuncio(b));
    if (origen === 'puntero') {
      // Si el bloque tiene diagnósticos, se marca el primero de la lista; después se coloca el editor
      // (marcar un diagnóstico nuevo quita la línea resaltada).
      almacen.cambiar({ diagnosticoSeleccionado: primerDiagnosticoDeBloque(diagnosticos, b.indice) });
      editor.irALinea(b.linea, false);
    }
  }

  /**
   * Intro sobre un tramo: el programa se abre en su línea y el foco pasa al editor. Bloque a bloque, el
   * cursor va al paso del tramo (como con un clic) y el editor solo recibe el foco: el paso ya marca su
   * línea, y elegir un diagnóstico aquí dejaría el resalte y el paso en desacuerdo.
   */
  function activarTramo(t: TramoEscena) {
    const b = programa?.bloques[t.indiceBloque];
    if (!b) return;
    if (cursor.paso !== null) {
      moverPaso({ ir: t.indicePaso }, 'discreto');
      if (estrecho.matches) ponerVista('programa');
      editor.vista.focus();
      return;
    }
    almacen.cambiar({ diagnosticoSeleccionado: primerDiagnosticoDeBloque(diagnosticos, b.indice) });
    if (estrecho.matches) ponerVista('programa');
    editor.irALinea(b.linea, true);
  }

  // ------------------------------------------------------------- ejecución bloque a bloque
  let traza: Traza | null = null;
  let escena: Escena | null = null;
  let subrutinas: (string | null)[] = [];
  let ctxEstado: ContextoEstado = {};
  let primerosQueFijan: Record<string, number> = {};
  let infoMov: InfoMovimiento = { letrasEje: new Set(), mueven: new Set(), cotasSinTramo: new Set() };
  let cursor: CursorEjecucion = { paso: null };
  let fotogramaPaso = 0;
  let estadoAbierto = leerEstadoAbierto();
  const tema = (): 'claro' | 'proyector' => (almacen.obtener().modoProyector ? 'proyector' : 'claro');

  function moverPaso(accion: AccionCursor, origen: 'discreto' | 'deslizador') {
    const total = traza?.pasos.length ?? 0;
    const antes = cursor.paso;
    // Un movimiento del cursor del editor pendiente de aplicar ya no vale: manda el paso.
    clearTimeout(temporizadorCursor);
    cursor = mover(cursor, accion, total);
    if (cursor.paso === null) { if (antes !== null) salirDeEjecucion(); return; }
    if (antes === null) mostrarLateral('trayectoria');
    // Al entrar, el paso sustituye a la selección de un diagnóstico.
    if (antes === null && almacen.obtener().diagnosticoSeleccionado !== null) almacen.cambiar({ diagnosticoSeleccionado: null });
    if (origen === 'deslizador') {
      // Arrastre: como mucho un paso por fotograma.
      if (!fotogramaPaso) fotogramaPaso = requestAnimationFrame(() => { fotogramaPaso = 0; mostrarPaso('deslizador'); });
      return;
    }
    cancelAnimationFrame(fotogramaPaso);
    fotogramaPaso = 0;
    mostrarPaso(origen);
  }

  /** Lleva el dibujo, el editor, la barra y el panel al paso del cursor. Solo redibuja: la escena no se reconstruye. */
  function mostrarPaso(origen: 'discreto' | 'deslizador' | 'reanalisis') {
    const n = cursor.paso;
    const p = n === null ? undefined : traza?.pasos[n];
    if (n === null || !p || !traza) return;
    const b = programa?.bloques[p.indiceBloque];
    const linea = b?.linea ?? p.indiceBloque + 1;
    const d = p.despues;
    const desconocida = d.posicionIncierta.has('x') || d.posicionIncierta.has('z');
    // La punta en el plano de la escena (el reparto H/V sale del plano, no de «Z, X»); en la fresa, además, en 3D.
    const plano = escena?.plano ?? 'ZX';
    const inciertaEnFresa = plano !== 'ZX' && d.posicionIncierta.has('y');
    const punta = desconocida || inciertaEnFresa ? null : { ...proyectarEnPlano(plano, d.posicion), herramienta: d.herramienta, ...(plano !== 'ZX' ? { pos3: d.posicion } : {}) };
    ponerPasoVistas(n, { punta, cotaX: d.cotaX, seguir: origen === 'discreto' });
    if (almacen.obtener().bloqueSeleccionado !== p.indiceBloque) almacen.cambiar({ bloqueSeleccionado: p.indiceBloque });
    ponerResaltadosVistas(new Set([p.indiceBloque]));
    const nota = p.segmentos.length === 0 ? notaSinTrayectoria(p.indiceBloque) : null;
    ponerNotaVistas(nota);
    // Al reanalizar mientras el alumno escribe, solo se marca la línea: ni se mueve su cursor ni se desplaza el editor.
    editor.mostrarLinea(linea, origen !== 'reanalisis');
    const ctx = contextoDelPaso(ctxEstado, primerosQueFijan, n);
    panelEstado.pintar({ antes: p.antes, despues: d, incidencias: p.incidencias, tramos: p.segmentos.length }, ctx.despues, ctx.antes);
    barra.pintar(infoBarra());
    aplicarEstadoAbierto();
    // La pieza en este paso (al reanalizar, la calcula el análisis cuando acaba de escribir el alumno).
    if (origen !== 'reanalisis') actualizarMaterial();
    if (origen === 'discreto') {
      const cambian = cambiosDeEstado(p.antes, d, ctx.despues, ctx.antes).filter((c) => c.cambia).map((c) => `${c.etiqueta}: ${c.despues}`);
      barra.anunciar([
        `Paso ${n + 1} de ${traza.pasos.length}`,
        b ? textoAnuncio(b) : `Línea ${linea}`,
        cambian.length ? `Cambia ${cambian.join('; ')}` : '',
        nota ?? '',
        p.incidencias.length ? `${p.incidencias.length} ${p.incidencias.length === 1 ? 'incidencia' : 'incidencias'}` : '',
      ].filter(Boolean).join('. ') + '.');
    }
  }

  function infoBarra(): InfoBarra {
    const total = traza?.pasos.length ?? 0;
    const n = cursor.paso;
    const p = n === null ? undefined : traza?.pasos[n];
    if (n === null || !p) {
      return total === 0
        ? { paso: null, total, texto: 'No hay pasos que ejecutar.', valorTexto: 'sin pasos' }
        : { paso: null, total, texto: `Programa completo: ${total} ${total === 1 ? 'paso' : 'pasos'}. Avanza para ejecutarlo bloque a bloque.`, valorTexto: `programa completo, ${total} pasos` };
    }
    const linea = programa?.bloques[p.indiceBloque]?.linea ?? p.indiceBloque + 1;
    return { paso: n, total, texto: textoPaso(n, total, linea, subrutinas[n]), valorTexto: `paso ${n + 1} de ${total}, línea ${linea}` };
  }

  /** Vuelve al programa completo: todo el dibujo en firme, sin punta ni panel. */
  function salirDeEjecucion(anunciar = true, estaba = cursor.paso !== null) {
    cursor = { paso: null };
    cancelAnimationFrame(fotogramaPaso);
    fotogramaPaso = 0;
    ponerPasoVistas(null);
    ponerNotaVistas(null);
    ponerResaltadosVistas(new Set());
    if (almacen.obtener().bloqueSeleccionado !== null) almacen.cambiar({ bloqueSeleccionado: null });
    editor.quitarResalte();
    panelEstado.pintar(null, ctxEstado);
    barra.pintar(infoBarra());
    aplicarEstadoAbierto();
    actualizarMaterial();
    if (estaba && anunciar) barra.anunciar('Programa completo.');
  }

  function leerEstadoAbierto(): Record<'claro' | 'proyector', boolean> {
    try {
      const v = JSON.parse(localStorage.getItem(CLAVE_ESTADO_PASO) ?? 'null') as Record<string, unknown> | null;
      if (v && typeof v === 'object') return { claro: v.claro !== false, proyector: v.proyector === true };
    } catch { /* almacenamiento bloqueado o JSON roto */ }
    // En proyector, plegado: el dibujo no debe encoger más.
    return { claro: true, proyector: false };
  }
  function alternarEstado() {
    estadoAbierto = { ...estadoAbierto, [tema()]: !estadoAbierto[tema()] };
    try { localStorage.setItem(CLAVE_ESTADO_PASO, JSON.stringify(estadoAbierto)); } catch { /* solo en esta visita */ }
    aplicarEstadoAbierto();
  }
  function aplicarEstadoAbierto() {
    const ejecutando = cursor.paso !== null;
    const abierto = estadoAbierto[tema()];
    envolturaEstado.hidden = !ejecutando || !abierto;
    ejecucion.classList.toggle('ejecucion--con-estado', !envolturaEstado.hidden);
    // Mientras se ejecuta bloque a bloque, la fila de arriba (programa y trayectoria) crece en escritorio.
    mesa.classList.toggle('mesa--ejecutando', ejecutando);
    barra.ponerEstado(ejecutando ? abierto : null, idEstado);
  }
  // ------------------------------------------------------------- pieza mecanizada
  /** La simulación vale mientras no cambien la traza, el bruto ni la tabla de herramientas (se crea al primer uso). */
  let simulacion: { sim: SimulacionPieza; traza: Traza; bruto: Bruto; herramientas: Herramienta[] } | null = null;
  /** Lo que tienen ahora las vistas, y de qué simulación es: con la misma versión de la misma simulación no se rehace nada. */
  let materialEnVistas: EstadoPieza | null = null;
  let simulacionEnVistas: SimulacionPieza | null = null;
  let lineaIncierta: { traza: Traza; linea: number | null } | null = null;
  let temporizadorMaterial: ReturnType<typeof setTimeout> | undefined;

  function simulacionActual(): SimulacionPieza | null {
    const e = almacen.obtener();
    // Perezosa: solo con la pieza a la vista, con bruto y con algo que ejecutar.
    if (!e.mostrarMaterial || !e.bruto || !traza || traza.pasos.length === 0) return null;
    if (!simulacion || simulacion.traza !== traza || simulacion.bruto !== e.bruto || simulacion.herramientas !== e.herramientas) {
      simulacion = { sim: simularPieza(traza, e.bruto, e.herramientas), traza, bruto: e.bruto, herramientas: e.herramientas };
    }
    return simulacion.sim;
  }

  function lineaDeIncertidumbre(): number | null {
    if (!traza) return null;
    if (lineaIncierta?.traza !== traza) {
      const bloques = programa?.bloques ?? [];
      lineaIncierta = { traza, linea: lineaDeLaIncertidumbre(traza, (i) => bloques[i]?.linea ?? i + 1) };
    }
    return lineaIncierta.linea;
  }

  /** Aviso sobre el dibujo y estado del conmutador. */
  function pintarAvisoMaterial(estado: EstadoPieza | null) {
    const e = almacen.obtener();
    const a = avisoMaterial({ hayBruto: !!e.bruto, mostrar: e.mostrarMaterial, estado, lineaIncierta: estado?.incierta ? lineaDeIncertidumbre() : null });
    if (textoAvisoMaterial.textContent !== a.texto) textoAvisoMaterial.textContent = a.texto;
    avisoMat.hidden = a.texto === '';
    avisoMat.classList.toggle('material-aviso--nota', a.nota);
    bMaterial.setAttribute('aria-pressed', String(e.mostrarMaterial));
    bMaterial.setAttribute('aria-disabled', String(!e.bruto));
    if (!e.bruto) bMaterial.setAttribute('aria-describedby', idAvisoMaterial); else bMaterial.removeAttribute('aria-describedby');
  }

  /** Lleva a las vistas la pieza del paso del cursor (o la final); solo rehace lo que ha cambiado. */
  function actualizarMaterial() {
    clearTimeout(temporizadorMaterial);
    let estado: EstadoPieza | null = null;
    try {
      const s = simulacionActual();
      estado = s ? s.hasta(cursor.paso) : null;
      if (estado && s) {
        const igual = materialEnVistas && simulacionEnVistas === s && materialEnVistas.version === estado.version && materialEnVistas.tipo === estado.tipo;
        if (!igual) { materialEnVistas = estado; simulacionEnVistas = s; visor.ponerMaterial(estado); visor3d?.ponerMaterial(estado); }
      } else if (materialEnVistas) {
        materialEnVistas = null;
        simulacionEnVistas = null;
        visor.ponerMaterial(null);
        visor3d?.ponerMaterial(null);
      }
    } catch (err) {
      console.error(err);
      estado = null;
      materialEnVistas = null;
      simulacionEnVistas = null;
      visor.ponerMaterial(null);
      visor3d?.ponerMaterial(null);
    }
    pintarAvisoMaterial(estado);
  }
  const programarMaterial = () => {
    clearTimeout(temporizadorMaterial);
    temporizadorMaterial = setTimeout(actualizarMaterial, RETARDO_MATERIAL);
  };
  bMaterial.addEventListener('click', () => {
    if (!almacen.obtener().bruto) { abrirDesdeAviso.focus(); return; }
    almacen.cambiar({ mostrarMaterial: !almacen.obtener().mostrarMaterial });
  });

  // Solo en desarrollo: para las capturas.
  if (import.meta.env.DEV) (window as unknown as { ejecucionPaso: unknown }).ejecucionPaso = { mover: moverPaso, salir: salirDeEjecucion, cursor: () => cursor };

  /** Escena de la traza en el plano que toca (ZX en el torno; planta o alzado en la fresa). */
  function escenaDe(t: Traza, bruto: EstadoApp['bruto']): Escena {
    // X como la programó el alumno: lo dice el estado modal al final de la ejecución.
    const cotaX = t.pasos[t.pasos.length - 1]?.despues.cotaX ?? 'diametro';
    const bloques = programa?.bloques ?? [];
    return construirEscena(t, bruto, cotaX, (i) => bloques[i]?.linea ?? i + 1, planoActual());
  }

  // ------------------------------------------------------------- análisis
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  function analizarYa() {
    clearTimeout(temporizador);
    const e = almacen.obtener();
    performance.mark('depurador:analisis-inicio');
    let r: ReturnType<typeof analizarTodo>;
    try {
      r = analizarTodo(e);
    } catch (err) {
      console.error(err);
      avisar('No se ha podido analizar el programa: es un fallo de la herramienta, no de tu programa.');
      return;
    }
    performance.mark('depurador:analisis-fin');
    diagnosticos = r.diagnosticos;
    programa = r.programa;
    // Con otro análisis los índices pueden haber cambiado: si la selección ya no existe, se quita.
    const antes = almacen.obtener();
    if ((antes.diagnosticoSeleccionado !== null && antes.diagnosticoSeleccionado >= diagnosticos.length)
      || (antes.bloqueSeleccionado !== null && antes.bloqueSeleccionado >= r.programa.bloques.length)) quitarSeleccion();
    editor.ponerDiagnosticos(diagnosticos);
    lista.pintar(diagnosticos, e.diagnosticoSeleccionado);
    // X como la programó el alumno: lo dice el estado modal al final de la ejecución.
    traza = r.traza;
    programa = r.programa;
    escena = escenaDe(r.traza, e.bruto);
    pintarSelectorPlano();
    visor.ponerEscena(escena, { encajar: encajarTrasAnalisis });
    visor3d?.ponerEscena(escena, { encajar: encajarTrasAnalisis });
    encajarTrasAnalisis = false;
    // La pieza no se calcula aquí: con bruto, tras una pausa (el alumno sigue escribiendo); sin él, solo el aviso.
    if (e.bruto) { programarMaterial(); pintarAvisoMaterial(materialEnVistas); } else actualizarMaterial();
    traza = r.traza;
    subrutinas = subrutinaDeCadaPaso(r.traza.pasos, r.programa);
    const dialecto = cargarDialecto(e.dialecto);
    // La configuración tal como la eligió el alumno: lo que no ha elegido es un valor pendiente o supuesto.
    ctxEstado = contextoEstado(dialecto, e.config);
    primerosQueFijan = primerPasoQueFija(r.traza.pasos, r.programa, dialecto, ctxEstado);
    infoMov = infoMovimiento(dialecto);
    // Bloque a bloque: el cursor se recoloca en los pasos nuevos; sin pasos, se vuelve al programa completo.
    const pasoPrevio = cursor.paso;
    cursor = ajustar(cursor, r.traza.pasos.length);
    if (pasoPrevio !== null && cursor.paso === null) salirDeEjecucion(true, true);
    else if (cursor.paso !== null) mostrarPaso('reanalisis');
    else barra.pintar(infoBarra());
    performance.mark('depurador:pintado-fin');
    performance.measure('depurador:analisis', 'depurador:analisis-inicio', 'depurador:analisis-fin');
    performance.measure('depurador:pintado', 'depurador:analisis-fin', 'depurador:pintado-fin');
    const c = contarGravedades(diagnosticos);
    for (const m of [marcaPestanaDiag, marcaPestanaDiagProyector]) {
      m.textContent = String(diagnosticos.length);
      m.dataset.errores = String(c.error);
    }
    anuncio.textContent = `Análisis terminado: ${frasesRecuento(c)}.`;
    numeroLineas.textContent = `${editor.vista.state.doc.lines} líneas`;
    // Escribiendo, el resalte sigue al cursor (sin mover la cámara a cada análisis).
    if (cursor.paso === null && editor.vista.hasFocus && almacen.obtener().bloqueSeleccionado === null) resaltar(bloquesResaltados({ lineaCursor: editor.lineaCursor() }, r.programa), false);
  }
  const programarAnalisis = () => { clearTimeout(temporizador); temporizador = setTimeout(analizarYa, RETARDO_ANALISIS); };

  let previo: EstadoApp = almacen.obtener();
  almacen.suscribir((e) => {
    const p = previo;
    previo = e;
    if (e.modoProyector !== p.modoProyector) aplicarProyector(e.modoProyector);
    if (e.dialecto !== p.dialecto) { editor.ponerSintaxis(cargarDialecto(e.dialecto).sintaxis); pintarEjemplos(); encajarTrasAnalisis = true; if (cursor.paso !== null) salirDeEjecucion(false); }
    if (e.diagnosticoSeleccionado !== p.diagnosticoSeleccionado) {
      lista.seleccionar(e.diagnosticoSeleccionado);
      if (e.diagnosticoSeleccionado === null) editor.quitarResalte();
    }
    if (e.bloqueSeleccionado !== p.bloqueSeleccionado && e.bloqueSeleccionado === null && cursor.paso === null) { ponerResaltadosVistas(new Set()); ponerNotaVistas(null); }
    if (e.mostrarMaterial !== p.mostrarMaterial) {
      actualizarMaterial();
      anuncio.textContent = e.mostrarMaterial ? 'Se muestra la pieza mecanizada.' : 'Pieza mecanizada oculta.';
    }
    const cambiaPrograma = e.fuente !== p.fuente;
    const cambiaContexto = e.dialecto !== p.dialecto || e.config !== p.config || e.bruto !== p.bruto || e.herramientas !== p.herramientas || e.toleranciaArco !== p.toleranciaArco;
    // Otra máquina, configuración, bruto o herramientas: los diagnósticos cambian y un índice
    // guardado señalaría otro distinto. Se quita la selección antes de reanalizar.
    if (cambiaContexto) { if (e.diagnosticoSeleccionado !== null || e.bloqueSeleccionado !== null) quitarSeleccion(); analizarYa(); }
    else if (cambiaPrograma && !cargando) programarAnalisis();
  });

  function aplicarProyector(activo: boolean) {
    document.documentElement.classList.toggle('proyector', activo);
    proyector.setAttribute('aria-pressed', String(activo));
    aplicarModoPestanas();
    visor.ponerTema();
    visor3d?.ponerTema();
    aplicarEstadoAbierto();
    editor.vista.requestMeasure();
  }

  function avisar(m: string) {
    estadoFichero.textContent = m;
  }

  estrecho.addEventListener('change', aplicarModoPestanas);
  aplicarModoPestanas();
  ponerVista('programa');
  aplicarProyector(inicial.modoProyector);
  analizarYa();
  activarSinConexion(avisar);
}

// ------------------------------------------------------------------ piezas

/**
 * Pestañas accesibles (patrón de pestañas de ARIA): flechas, Inicio y Fin con el foco en la barra,
 * solo la activa en el orden de tabulación. `alElegir` muestra el panel de la vista.
 */
function crearPestanas(vistas: Vista[], prefijo: string, etiqueta: string, marcaDiagnosticos: HTMLElement, alElegir: (v: Vista) => void) {
  const botones = vistas.map((v) => el('button', {
    // aria-controls lo pone aplicarModoPestanas, solo en la barra visible.
    type: 'button', role: 'tab', id: `${prefijo}-${v}`, class: 'pestana', 'data-vista': v,
  }, NOMBRES_VISTA[v], v === 'diagnosticos' ? marcaDiagnosticos : null));
  const barra = el('div', { class: 'pestanas', role: 'tablist', 'aria-label': etiqueta }, ...botones);
  let activa: Vista = vistas[0]!;
  function poner(v: Vista, enfocar = false) {
    activa = v;
    botones.forEach((b, i) => {
      const es = vistas[i] === v;
      b.setAttribute('aria-selected', String(es));
      b.tabIndex = es ? 0 : -1;
      if (es && enfocar) b.focus();
    });
    alElegir(v);
  }
  botones.forEach((b, i) => b.addEventListener('click', () => poner(vistas[i]!)));
  barra.addEventListener('keydown', (ev) => {
    const i = vistas.indexOf(activa);
    const salto = ev.key === 'ArrowRight' ? 1 : ev.key === 'ArrowLeft' ? -1 : 0;
    if (ev.key === 'Home' || ev.key === 'End') { ev.preventDefault(); poner(vistas[ev.key === 'Home' ? 0 : vistas.length - 1]!, true); }
    else if (salto) { ev.preventDefault(); poner(vistas[(i + salto + vistas.length) % vistas.length]!, true); }
  });
  return { barra, poner, activa: () => activa };
}

function panel(id: Vista, titulo: string, contenido: HTMLElement, dato?: HTMLElement): HTMLElement {
  return el('section', { class: `panel panel--${id}`, id: `panel-${id}`, 'aria-labelledby': `titulo-${id}` },
    el('div', { class: 'panel-cabeza' }, el('h2', { class: 'panel-titulo', id: `titulo-${id}` }, titulo), dato ?? null),
    contenido);
}

function seccionConfig(titulo: string, ayuda: string | null, contenido: HTMLElement): HTMLElement {
  const id = nuevoId('seccion');
  return el('section', { class: 'seccion-config', 'aria-labelledby': id },
    el('h3', { id }, titulo), ayuda ? el('p', { class: 'seccion-ayuda' }, ayuda) : null, contenido);
}

function conRetardo<T>(f: (x: T) => void, ms: number): (x: T) => void {
  let t: ReturnType<typeof setTimeout> | undefined;
  let ultimo: T;
  const vaciar = () => { clearTimeout(t); t = undefined; f(ultimo); };
  window.addEventListener('pagehide', () => { if (t !== undefined) vaciar(); });
  return (x) => { ultimo = x; clearTimeout(t); t = setTimeout(vaciar, ms); };
}

const NS = 'http://www.w3.org/2000/svg';
function icono(d: string): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icono');
  svg.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  svg.append(p);
  return svg;
}
const iconoAbrir = () => icono('M3 6.5V18a1 1 0 0 0 1 1h16a1 1 0 0 0 1-1V9a1 1 0 0 0-1-1h-8l-2-2.5H4a1 1 0 0 0-1 1Z');
const iconoGuardar = () => icono('M12 4v11M7.5 10.5 12 15l4.5-4.5M5 19.5h14');
const iconoAjustes = () => icono('M4 7h10M18 7h2M4 17h4M12 17h8M16 4.5v5M10 14.5v5');
const iconoProyector = () => icono('M3 5.5h18v10H3zM12 15.5v4M8 19.5h8');
