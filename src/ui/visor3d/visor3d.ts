/**
 * Vista 3D (three.js, MIT): de revolución en el torno; en la fresa, el bruto es una caja translúcida y la
 * trayectoria es la real en X, Y y Z. Este módulo se carga con import() la primera vez
 * que el alumno abre «3D»: three.js va en un trozo aparte y la 2D sigue siendo la vista por defecto.
 *
 * - Cámara ORTOGRÁFICA: es una proyección paralela, como las vistas de un plano; los diámetros se
 *   comparan igual en toda la pieza (sin la deformación de la perspectiva) y el encaje es exacto.
 * - Se dibuja bajo demanda: solo cuando algo cambia (cámara, escena, paso, tema, tamaño). Solo hay un
 *   bucle continuo mientras «Girar» está activo.
 * - La trayectoria va en pocos búferes de segmentos, uno por color y trazo (escena3d.agruparPorEstilo);
 *   lo ejecutado y lo que falta comparten el búfer y se separan con drawRange.
 */
import {
  AmbientLight, BoxGeometry, BufferAttribute, BufferGeometry, Color, EdgesGeometry, CanvasTexture, CylinderGeometry, DirectionalLight, DoubleSide, Float32BufferAttribute,
  FrontSide, Group, LineBasicMaterial, LineDashedMaterial, LineLoop, LineSegments, Mesh, MeshLambertMaterial,
  OrthographicCamera, Points, PointsMaterial, Scene, SRGBColorSpace, Spherical, Vector3, WebGLRenderer, type Material,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js';
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { el, nuevoId } from '../dom';
import { leerColores, type ColoresTema } from '../visor2d/dibujar';
import { resumenEscena, type Escena } from '../visor2d/escena';
import type { Posicion } from '../../nucleo/estado-modal';
import { estiloHerramienta } from '../visor2d/paleta';
import type { EstadoPieza } from '../../material/pieza';
import { bandasSeccion, mallaFresa, mallaSeccion, solidoRevolucion, type Malla } from '../material/geometria';
import { numeroEs } from '../../comun/formato';
import {
  agruparPorEstilo, contornoEncuadre, encuadre3d, geometria3d, lineasResaltadas, marcasPendientes, segmentosHasta,
  tresDesdeMaquina, type Geometria3d, type GrupoLineas,
} from './escena3d';

export interface OpcionesVisor3d {
  /** Giro inicial del plano XZ (grados): se conserva entre una apertura y otra de la 3D. */
  angulo?: number;
  alCambiarAngulo?(angulo: number): void;
  /** «Corte» (un cuarto de la pieza quitado para ver el interior): se conserva entre una apertura y otra de la 3D. */
  corte?: boolean;
  alCambiarCorte?(corte: boolean): void;
}

export interface DetallePaso3d {
  /** `h` y `v` son del plano de la escena (torno); en la fresa se usa `pos3`, la posición de la máquina. */
  punta?: { h: number; v: number; herramienta: number | null; pos3?: Posicion } | null;
}

export interface Visor3d {
  /** Lienzo y mandos del giro: va donde estaba el visor 2D. */
  raiz: HTMLElement;
  /** «Encajar», «Acercar» y «Alejar»: van en la cabecera del panel. */
  mandos: HTMLElement;
  ponerEscena(escena: Escena, opciones?: { encajar?: boolean }): void;
  ponerResaltados(bloques: ReadonlySet<number>): void;
  ponerPaso(paso: number | null, detalle?: DetallePaso3d): void;
  /** Nota pequeña sobre el dibujo (la misma que la 2D: «La línea N no genera trayectoria»). */
  ponerNota(texto: string | null): void;
  /**
   * La pieza mecanizada en ese momento (null: solo el bruto translúcido, como antes). Una pieza distinta rehace la
   * malla (suelta antes la anterior); la misma no hace nada.
   */
  ponerMaterial(estado: EstadoPieza | null): void;
  ponerTema(): void;
  encajar(): void;
  angulo(): number;
  /** Dibuja ya y espera a la GPU (lectura de un píxel): ms. Para las medidas del informe. */
  medirRender(): number;
  /** Lo que tardó el último dibujo (sin esperar a la GPU). */
  ultimoRenderMs(): number;
  /** Suelta geometrías, materiales, texturas, el renderizador y los observadores. */
  destruir(): void;
}

/** WebGL 2 (lo que pide three.js): sin él, la app se queda con la 2D. */
export function webglDisponible(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    const ok = !!gl;
    (gl?.getExtension('WEBGL_lose_context') as { loseContext(): void } | null)?.loseContext();
    return ok;
  } catch {
    return false;
  }
}

const RAD = Math.PI / 180;
const OPACIDAD_PENDIENTE = 0.2;
/** Opacidad de la trayectoria que queda dentro o detrás del material (se ve atenuada a través del sólido). */
const OPACIDAD_TRAS_MATERIAL = 0.3;
/** Grados por segundo con «Girar». */
const VELOCIDAD_GIRO = 18;
const PASO_TECLA = 6 * RAD;
const FACTOR_ZOOM = 1.25;
/** Dirección desde la que se mira al encajar: casi de frente al plano XZ (como la 2D), algo desde arriba y la derecha. */
const DIRECCION_VISTA = new Vector3(0.42, 0.5, 1).normalize();
/** Fresa: en perspectiva caballera desde la derecha y algo por delante, bastante desde arriba (se ve la planta y el alzado). */
const DIRECCION_VISTA_FRESA = new Vector3(0.6, 0.85, 1).normalize();

/** Grosor y guiones en px, como la 2D (dibujar.ts); los guiones se pasan a mm según el zoom. */
const MEDIDAS = {
  claro: { guion: [7, 4], punto: [1.5, 4], halo: 7, punta: 22, marca: 18 },
  proyector: { guion: [10, 6], punto: [2, 6], halo: 10, punta: 28, marca: 24 },
} as const;

export function crearVisor3d(opciones: OpcionesVisor3d = {}): Visor3d {
  if (!webglDisponible()) throw new Error('Sin WebGL 2');

  // ------------------------------------------------------------- DOM
  const idResumen = nuevoId('visor3d-resumen');
  const idAyuda = nuevoId('visor3d-ayuda');
  const renderer = new WebGLRenderer({ antialias: true, alpha: false, preserveDrawingBuffer: false });
  renderer.outputColorSpace = SRGBColorSpace;
  const lienzo = renderer.domElement;
  lienzo.className = 'visor-canvas visor3d-canvas';
  lienzo.tabIndex = 0;
  lienzo.setAttribute('role', 'img');
  lienzo.setAttribute('aria-label', 'Vista 3D de revolución de la trayectoria');
  lienzo.setAttribute('aria-describedby', `${idResumen} ${idAyuda}`);
  const resumen = el('p', { id: idResumen, class: 'solo-lectores' });
  const ayuda = el('p', { id: idAyuda, class: 'solo-lectores' },
    'Arrastrar para girar la vista, rueda del ratón o pellizco para acercar, botón derecho o dos dedos para desplazar. Con el foco en el dibujo: flechas para girar la vista, teclas más y menos para acercar y alejar, cero para encajar.');
  const aviso = el('p', { class: 'visor-aviso', role: 'status', hidden: true });
  const nota = el('p', { class: 'visor-nota', 'aria-hidden': 'true', hidden: true });
  const gizmo = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  gizmo.setAttribute('class', 'visor3d-ejes');
  gizmo.setAttribute('viewBox', '0 0 72 72');
  gizmo.setAttribute('aria-hidden', 'true');
  const zona = el('div', { class: 'visor-lienzo visor3d-lienzo' }, lienzo, gizmo, aviso, nota, resumen, ayuda);

  const idGiro = nuevoId('giro-plano');
  const giro = el('input', { type: 'range', id: idGiro, class: 'barra-deslizador visor3d-deslizador', min: 0, max: 360, step: 1, value: 0 }) as HTMLInputElement;
  const lecturaGiro = el('output', { class: 'visor3d-grados', for: idGiro });
  const reducido = window.matchMedia('(prefers-reduced-motion: reduce)');
  const bGirar = el('button', { type: 'button', class: 'boton visor-boton', 'aria-pressed': 'false' }, iconoGirar(), 'Girar');
  const barraGiro = el('div', { class: 'visor3d-giro' },
    el('label', { for: idGiro, class: 'visor3d-etiqueta' }, 'Giro del plano XZ'), giro, lecturaGiro, bGirar);
  const raiz = el('div', { class: 'visor visor3d' }, zona, barraGiro);

  const boton = (texto: string, etiqueta: string | null, icono: SVGSVGElement) => el('button', {
    type: 'button', class: `boton visor-boton${etiqueta ? ' visor-boton--icono' : ''}`, ...(etiqueta ? { 'aria-label': etiqueta, title: etiqueta } : {}),
  }, icono, etiqueta ? null : texto);
  const bEncajar = boton('Encajar', null, iconoEncajar());
  const bAcercar = boton('', 'Acercar', iconoMas());
  const bAlejar = boton('', 'Alejar', iconoMenos());
  const bCorte = el('button', {
    type: 'button', class: 'boton visor-boton', 'aria-pressed': String(!!opciones.corte), hidden: true,
    title: 'Quita un cuarto de la pieza para ver el interior (taladros y mandrinados)',
  }, 'Corte');
  const mandos = el('div', { class: 'visor-mandos', role: 'toolbar', 'aria-label': 'Vista 3D' }, bEncajar, bAcercar, bAlejar, bCorte);

  // ------------------------------------------------------------- escena de three.js
  const escena3 = new Scene();
  const camara = new OrthographicCamera(-50, 50, 50, -50, 0.1, 10000);
  camara.up.set(0, 1, 0);
  const controles = new OrbitControls(camara, lienzo);
  controles.enableDamping = false; // con amortiguación haría falta un bucle continuo
  controles.minZoom = 0.05;
  controles.maxZoom = 400;
  controles.zoomToCursor = true;
  const ambiente = new AmbientLight(0xffffff, 1.9);
  escena3.add(ambiente);
  const luz = new DirectionalLight(0xffffff, 1.4);
  luz.position.set(0.3, 1, 0.8);
  escena3.add(luz);

  /** Lo que no gira con el plano: bruto, amarre y eje. */
  const fijo = new Group();
  /** El plano XZ de la trayectoria (gira alrededor del eje de giro, el X de three.js). */
  const plano = new Group();
  escena3.add(fijo, plano);

  let colores: ColoresTema = leerColores(raiz);
  let coloresLeidos = raiz.isConnected;
  const tema = (): 'claro' | 'proyector' => (document.documentElement.classList.contains('proyector') ? 'proyector' : 'claro');

  let escena: Escena | null = null;
  let geo: Geometria3d | null = null;
  let material: EstadoPieza | null = null;
  let corte = !!opciones.corte;
  /** ¿Hay pieza mecanizada que dibujar y es de este tipo de máquina? */
  const hayMaterial = (): boolean => !!material && !!geo && (material.tipo === 'torno') === (geo.modo === 'revolucion');
  let conMaterialPintado = false;
  const esFresa = () => geo?.modo === 'fresa';
  let grupos: { g: GrupoLineas; firme: LineSegments; resto: LineSegments; velo: LineSegments }[] = [];
  let resaltados: ReadonlySet<number> = new Set();
  let paso: number | null = null;
  let detalle: DetallePaso3d = {};
  let angulo = normalizar(opciones.angulo ?? 0);
  let destruido = false;
  let pendiente = 0;
  let bucle = 0;
  let ancho = 0;
  let alto = 0;
  let msUltimo = 0;
  let encajado = false;
  let ppmDashes = -1;

  // Capas que se rehacen: cada una sabe soltar lo suyo.
  const capaFija = crearCapa(fijo);
  const capaLineas = crearCapa(plano);
  const capaSiluetas = crearCapa(fijo);
  const capaMaterial = crearCapa(fijo);
  let siluetas: { radio: number; z0: number; z1: number; geometria: BufferGeometry }[] = [];

  // ------------------------------------------------------------- dibujo bajo demanda
  function pedir() {
    if (pendiente || destruido) return;
    pendiente = requestAnimationFrame(() => { pendiente = 0; render(); });
  }

  function render() {
    if (destruido || ancho <= 0 || alto <= 0) return;
    if (!coloresLeidos && raiz.isConnected) { coloresLeidos = true; aplicarTema(); }
    const t0 = performance.now();
    actualizarGuiones();
    actualizarSiluetas();
    renderer.render(escena3, camara);
    dibujarEjes();
    msUltimo = performance.now() - t0;
  }

  /** Píxeles por mm en pantalla (cámara ortográfica). */
  const ppm = () => (alto / (camara.top - camara.bottom)) * camara.zoom;

  /** Guiones de tamaño constante en pantalla: se pasan de px a mm con el zoom actual. */
  function actualizarGuiones() {
    const k = ppm();
    if (!(k > 0) || Math.abs(k - ppmDashes) < 1e-9) return;
    ppmDashes = k;
    const m = MEDIDAS[tema()];
    escena3.traverse((o) => {
      const mat = (o as LineSegments).material as Material | undefined;
      if (mat && (mat as LineDashedMaterial).isLineDashedMaterial) {
        const d = mat as LineDashedMaterial;
        const patron = d.userData.patron === 'punto' ? m.punto : m.guion;
        d.dashSize = patron[0] / k;
        d.gapSize = patron[1] / k;
      }
    });
  }

  // ------------------------------------------------------------- tamaño
  const observador = new ResizeObserver((entradas) => {
    const r = entradas[entradas.length - 1]?.contentRect;
    if (!r || (r.width === ancho && r.height === alto)) return;
    ancho = r.width;
    alto = r.height;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(ancho, alto, false);
    haloMaterial.resolution.set(ancho, alto);
    if (!encajado) encajar(); else { ajustarFrustum(); pedir(); }
  });
  observador.observe(zona);

  /** Frustum con la mitad de alto `semialto` (mm, a zoom 1) y el ancho según la proporción del lienzo. */
  let semialto = 50;
  function ajustarFrustum() {
    const aspecto = ancho > 0 && alto > 0 ? ancho / alto : 1;
    camara.top = semialto;
    camara.bottom = -semialto;
    camara.left = -semialto * aspecto;
    camara.right = semialto * aspecto;
    camara.updateProjectionMatrix();
  }

  function encajar() {
    if (ancho <= 0 || alto <= 0) return;
    const e = escena ? encuadre3d(escena) : { centro: [-25, 0, 0] as const, radio: 50, zMin: -60, zMax: 10, radioPieza: 40 };
    const aspecto = ancho / alto;
    // Si ya se ha girado la vista, «Encajar» conserva la dirección; si no, la de partida.
    const direccion = encajado ? camara.position.clone().sub(controles.target).normalize() : (esFresa() ? DIRECCION_VISTA_FRESA : DIRECCION_VISTA).clone();
    const objetivo = new Vector3(...e.centro);
    camara.position.copy(objetivo).addScaledVector(direccion, e.radio * 8);
    camara.lookAt(objetivo);
    camara.updateMatrixWorld();
    // Encuadre justo: se proyecta el contorno del sólido en los ejes de la pantalla y se centra.
    const derecha = new Vector3().setFromMatrixColumn(camara.matrixWorld, 0);
    const arriba = new Vector3().setFromMatrixColumn(camara.matrixWorld, 1);
    let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
    const d = new Vector3();
    for (const p of contornoEncuadre(e)) {
      d.set(p[0], p[1], p[2]).sub(objetivo);
      const x = d.dot(derecha);
      const y = d.dot(arriba);
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    const desplazamiento = derecha.multiplyScalar((x0 + x1) / 2).add(arriba.multiplyScalar((y0 + y1) / 2));
    objetivo.add(desplazamiento);
    camara.position.add(desplazamiento);
    semialto = Math.max(1, Math.max((y1 - y0) / 2, (x1 - x0) / 2 / aspecto) * 1.12);
    camara.near = 0.01;
    camara.far = e.radio * 40;
    camara.zoom = 1;
    controles.target.copy(objetivo);
    ajustarFrustum();
    controles.update();
    encajado = true;
    pedir();
  }

  function zoom(factor: number) {
    camara.zoom = Math.min(controles.maxZoom, Math.max(controles.minZoom, camara.zoom * factor));
    camara.updateProjectionMatrix();
    pedir();
  }

  /** Gira la vista alrededor del punto que se mira (flechas del teclado). */
  function orbitar(dTheta: number, dPhi: number) {
    const desplazamiento = camara.position.clone().sub(controles.target);
    const s = new Spherical().setFromVector3(desplazamiento);
    s.theta += dTheta;
    s.phi = Math.min(Math.PI - 0.05, Math.max(0.05, s.phi + dPhi));
    desplazamiento.setFromSpherical(s);
    camara.position.copy(controles.target).add(desplazamiento);
    controles.update();
    pedir();
  }

  controles.addEventListener('change', pedir);
  controles.addEventListener('start', () => { encajado = true; });

  lienzo.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    switch (ev.key) {
      case 'ArrowLeft': orbitar(-PASO_TECLA, 0); break;
      case 'ArrowRight': orbitar(PASO_TECLA, 0); break;
      case 'ArrowUp': orbitar(0, -PASO_TECLA); break;
      case 'ArrowDown': orbitar(0, PASO_TECLA); break;
      case '+': case '=': zoom(FACTOR_ZOOM); break;
      case '-': case '−': case '_': zoom(1 / FACTOR_ZOOM); break;
      case '0': encajar(); break;
      default: return;
    }
    ev.preventDefault();
  });
  lienzo.addEventListener('dblclick', () => encajar());
  bEncajar.addEventListener('click', () => encajar());
  bAcercar.addEventListener('click', () => zoom(FACTOR_ZOOM));
  bAlejar.addEventListener('click', () => zoom(1 / FACTOR_ZOOM));
  bCorte.addEventListener('click', () => {
    corte = !corte;
    construirMaterial();
    actualizarResumen();
    opciones.alCambiarCorte?.(corte);
    pedir();
  });

  // ------------------------------------------------------------- giro del plano XZ
  function ponerAngulo(a: number, avisar = true) {
    angulo = normalizar(a);
    plano.rotation.x = esFresa() ? 0 : angulo * RAD;
    giro.value = String(Math.round(angulo) % 360 === 0 && a >= 360 ? 360 : Math.round(angulo));
    lecturaGiro.textContent = `${Math.round(angulo)}°`;
    giro.style.setProperty('--avance', `${(angulo / 360) * 100}%`);
    giro.setAttribute('aria-valuetext', `${Math.round(angulo)} grados`);
    if (avisar) opciones.alCambiarAngulo?.(angulo);
    pedir();
  }
  giro.addEventListener('input', () => { pararGiro(); ponerAngulo(Number(giro.value)); actualizarResumen(); });

  function pararGiro() {
    cancelAnimationFrame(bucle);
    bucle = 0;
    bGirar.setAttribute('aria-pressed', 'false');
    actualizarResumen();
  }
  function empezarGiro() {
    if (reducido.matches) return;
    bGirar.setAttribute('aria-pressed', 'true');
    let antes = performance.now();
    const paso = (ahora: number) => {
      const dt = Math.min(0.1, (ahora - antes) / 1000);
      antes = ahora;
      ponerAngulo(angulo + VELOCIDAD_GIRO * dt, false);
      render();
      bucle = requestAnimationFrame(paso);
    };
    bucle = requestAnimationFrame(paso);
  }
  bGirar.addEventListener('click', () => {
    if (bucle) { pararGiro(); opciones.alCambiarAngulo?.(angulo); } else empezarGiro();
  });
  /** Con «reducir movimiento» no hay giro continuo: el plano se gira con el deslizador. */
  const aplicarReducido = () => {
    if (reducido.matches) pararGiro();
    bGirar.hidden = reducido.matches;
  };
  reducido.addEventListener('change', aplicarReducido);
  aplicarReducido();

  // ------------------------------------------------------------- construcción
  function construirFijo() {
    capaFija.vaciar();
    capaSiluetas.vaciar();
    siluetas = [];
    if (!geo) return;
    const c = colores;
    conMaterialPintado = hayMaterial();
    if (geo.modo === 'fresa') { if (geo.caja) caja(geo.caja.min, geo.caja.max, c.brutoBorde, tema() === 'proyector' ? 0.12 : 0.15, conMaterialPintado); return; }
    // Eje de giro: trazo largo y corto, como el eje de un plano.
    const eje = new BufferGeometry();
    eje.setAttribute('position', new Float32BufferAttribute([geo.eje.zMin, 0, 0, geo.eje.zMax, 0, 0], 3));
    const lineaEje = new LineSegments(eje, guiones(c.grafito, 'guion', 0.9));
    lineaEje.computeLineDistances();
    capaFija.poner(lineaEje);
    if (geo.amarre) {
      const a = geo.amarre;
      cilindro(a.radio, a.zDesde, a.zHasta, c.amarre, 0.38, c.amarre);
    }
    if (geo.bruto) {
      const b = geo.bruto;
      cilindro(b.radio, b.zCara - b.longitud, b.zCara, c.brutoBorde, tema() === 'proyector' ? 0.1 : 0.13, c.brutoBorde, conMaterialPintado);
    }
  }

  /** Fresa: el bruto como caja translúcida con sus aristas. */
  function caja(min: readonly number[], max: readonly number[], color: string, opacidad: number, soloAristas = false) {
    const g = new BoxGeometry(Math.max(1e-3, max[0]! - min[0]!), Math.max(1e-3, max[1]! - min[1]!), Math.max(1e-3, max[2]! - min[2]!));
    g.translate((min[0]! + max[0]!) / 2, (min[1]! + max[1]!) / 2, (min[2]! + max[2]!) / 2);
    // Con la pieza mecanizada, el bruto es solo su contorno: la caja translúcida taparía lo que se ha quitado.
    if (!soloAristas) capaFija.poner(Object.assign(new Mesh(g, new MeshLambertMaterial({ color, transparent: true, opacity: opacidad, depthWrite: false, side: DoubleSide })), { renderOrder: 0 }));
    const aristas = new LineSegments(new EdgesGeometry(g), new LineBasicMaterial({ color, transparent: true, opacity: soloAristas ? 0.6 : 0.85 }));
    capaFija.poner(aristas);
    if (soloAristas) g.dispose(); // las aristas ya tienen la suya
  }

  /** Cilindro sobre el eje de giro, de z0 a z1: superficie translúcida, círculos en los extremos y silueta. */
  function cilindro(radio: number, z0: number, z1: number, relleno: string, opacidad: number, borde: string, soloContorno = false) {
    if (!soloContorno) {
      const largo = Math.max(1e-3, z1 - z0);
      const g = new CylinderGeometry(radio, radio, largo, 96, 1, true);
      g.rotateZ(Math.PI / 2);
      g.translate((z0 + z1) / 2, 0, 0);
      const m = new MeshLambertMaterial({ color: relleno, transparent: true, opacity: opacidad, depthWrite: false, side: DoubleSide });
      const malla = new Mesh(g, m);
      malla.renderOrder = 0;
      capaFija.poner(malla);
      const tapa = new CylinderGeometry(radio, radio, 0.0001, 96, 1, false);
      tapa.rotateZ(Math.PI / 2);
      tapa.translate(z1, 0, 0);
      capaFija.poner(Object.assign(new Mesh(tapa, new MeshLambertMaterial({ color: relleno, transparent: true, opacity: opacidad * 0.6, depthWrite: false, side: FrontSide })), { renderOrder: 0 }));
    }
    for (const z of [z0, z1]) {
      const pts: number[] = [];
      for (let i = 0; i < 96; i++) { const a = (i / 96) * Math.PI * 2; pts.push(z, radio * Math.cos(a), radio * Math.sin(a)); }
      const cg = new BufferGeometry();
      cg.setAttribute('position', new Float32BufferAttribute(pts, 3));
      capaFija.poner(new LineLoop(cg, new LineBasicMaterial({ color: borde, transparent: true, opacity: 0.8 })));
    }
    // Generatrices de la silueta: se recalculan con la dirección de la cámara (actualizarSiluetas).
    const sg = new BufferGeometry();
    sg.setAttribute('position', new Float32BufferAttribute(new Float32Array(12), 3));
    capaSiluetas.poner(new LineSegments(sg, new LineBasicMaterial({ color: borde, transparent: true, opacity: 0.8 })));
    siluetas.push({ radio, z0, z1, geometria: sg });
  }

  /** Las dos generatrices que hacen de contorno del cilindro vistas desde la cámara (proyección paralela). */
  function actualizarSiluetas() {
    if (siluetas.length === 0) return;
    const d = new Vector3();
    camara.getWorldDirection(d);
    const n = Math.hypot(d.y, d.z);
    for (const s of siluetas) {
      const p = s.geometria.getAttribute('position') as Float32BufferAttribute;
      if (n < 1e-6) { p.array.fill(0); p.needsUpdate = true; continue; } // mirando a lo largo del eje: solo los círculos
      const y = (-d.z / n) * s.radio;
      const z = (d.y / n) * s.radio;
      p.array.set([s.z0, y, z, s.z1, y, z, s.z0, -y, -z, s.z1, -y, -z]);
      p.needsUpdate = true;
      s.geometria.computeBoundingSphere();
    }
  }

  /** La pieza mecanizada: sólido de revolución (torno) o mapa de alturas (fresa), opaco y con luz. */
  function construirMaterial() {
    capaMaterial.vaciar();
    const hay = hayMaterial();
    ambiente.intensity = hay ? 1.15 : 1.9;
    luz.intensity = hay ? 2.5 : 1.4;
    luz.position.set(hay ? -0.45 : 0.3, 1, hay ? 0.7 : 0.8);
    bCorte.hidden = !(hay && material!.tipo === 'torno');
    bCorte.setAttribute('aria-pressed', String(corte));
    if (!hay || !material) return;
    const c = colores;
    // El sólido va un poco atrás en profundidad: la trayectoria que coincide con su superficie (la pieza acabada) se ve.
    const solido = (color: string | null) => new MeshLambertMaterial({
      ...(color ? { color } : { vertexColors: true }), side: FrontSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1,
    });
    if (material.tipo === 'torno') {
      capaMaterial.poner(malla(solidoRevolucion(material.pieza.revolucion(), { corte }), solido(c.piezaRelleno)));
      if (corte) capaMaterial.poner(malla(mallaSeccion(bandasSeccion(material.pieza)), solido(c.piezaCorte)));
      return;
    }
    const alto = new Color(c.piezaAlto), bajo = new Color(c.piezaBajo);
    const r = mallaFresa(material.pieza, { rampa: { bajo: [bajo.r, bajo.g, bajo.b], alto: [alto.r, alto.g, alto.b] } });
    capaMaterial.poner(malla(r.malla, solido(null)));
  }

  function construirLineas() {
    capaLineas.vaciar();
    grupos = [];
    ppmDashes = -1;
    if (!geo) return;
    const orden: Record<string, number> = { incierto: 0, discontinuo: 1, continuo: 2 };
    for (const g of agruparPorEstilo(geo.lineas).sort((a, b) => orden[a.trazo]! - orden[b.trazo]!)) {
      const color = g.trazo === 'incierto' ? colores.incierto : g.color;
      const firmeG = new BufferGeometry();
      firmeG.setAttribute('position', new Float32BufferAttribute(g.posiciones, 3));
      const material = () => g.trazo === 'continuo'
        ? new LineBasicMaterial({ color, transparent: true })
        : guiones(color, g.trazo === 'incierto' ? 'punto' : 'guion', 1);
      const firme = new LineSegments(firmeG, material());
      if (g.trazo !== 'continuo') firme.computeLineDistances();
      // Lo que falta por ejecutar: el mismo búfer, otra parte (drawRange) y muy atenuado.
      const restoG = new BufferGeometry();
      restoG.setAttribute('position', firmeG.getAttribute('position'));
      if (firmeG.getAttribute('lineDistance')) restoG.setAttribute('lineDistance', firmeG.getAttribute('lineDistance'));
      const mRest = material();
      mRest.transparent = true;
      mRest.opacity = OPACIDAD_PENDIENTE;
      mRest.depthWrite = false;
      const resto = new LineSegments(restoG, mRest);
      // Con la pieza mecanizada: la misma trayectoria atenuada y sin prueba de profundidad, para verla dentro del sólido.
      const velG = new BufferGeometry();
      velG.setAttribute('position', firmeG.getAttribute('position'));
      if (firmeG.getAttribute('lineDistance')) velG.setAttribute('lineDistance', firmeG.getAttribute('lineDistance'));
      const mVel = material();
      mVel.transparent = true;
      mVel.opacity = OPACIDAD_TRAS_MATERIAL;
      mVel.depthTest = false;
      mVel.depthWrite = false;
      const velo = new LineSegments(velG, mVel);
      firme.renderOrder = 2 + orden[g.trazo]!;
      resto.renderOrder = 1;
      velo.renderOrder = 1.7;
      firme.frustumCulled = false;
      resto.frustumCulled = false;
      velo.frustumCulled = false;
      capaLineas.poner(firme);
      capaLineas.poner(resto);
      capaLineas.poner(velo);
      grupos.push({ g, firme, resto, velo });
    }
    // Marcas «pendiente de validar»: un punto con «?» del color de aviso en la mitad de cada tramo.
    const marcas = marcasPendientes(geo).slice(0, 2000);
    if (marcas.length > 0) {
      const mg = new BufferGeometry();
      mg.setAttribute('position', new Float32BufferAttribute(marcas.flat(), 3));
      const tex = texturaPendiente(colores);
      const mat = new PointsMaterial({ size: MEDIDAS[tema()].marca, sizeAttenuation: false, map: tex, transparent: true, depthTest: false, alphaTest: 0.05 });
      const pts = new Points(mg, mat);
      pts.renderOrder = 8;
      capaLineas.poner(pts, tex);
    }
    aplicarPaso();
  }

  /** Lo ejecutado en firme y lo que falta atenuado (programa completo: todo en firme). */
  function aplicarPaso() {
    const conMaterial = hayMaterial();
    for (const { g, firme, resto, velo } of grupos) {
      const k = segmentosHasta(g, paso);
      firme.geometry.setDrawRange(0, k * 2);
      velo.geometry.setDrawRange(0, k * 2);
      velo.visible = conMaterial && k > 0;
      resto.geometry.setDrawRange(k * 2, (g.segmentos - k) * 2);
      resto.visible = k < g.segmentos;
    }
  }

  // Halo y punta: un objeto cada uno que se reutiliza (en la ejecución bloque a bloque cambian a cada paso);
  // solo se cambia su geometría, sin crear materiales, texturas ni programas de la GPU nuevos.
  const haloMaterial = new LineMaterial({ color: colores.marca, linewidth: MEDIDAS[tema()].halo, transparent: true, opacity: 0.32, depthTest: false, depthWrite: false });
  const halo = new LineSegments2(new LineSegmentsGeometry(), haloMaterial);
  halo.renderOrder = 1.5;
  halo.frustumCulled = false;
  halo.visible = false;
  plano.add(halo);
  const texPunta = texturaPunta();
  const puntaMaterial = new PointsMaterial({ size: MEDIDAS[tema()].punta, sizeAttenuation: false, map: texPunta, transparent: true, depthTest: false, alphaTest: 0.05 });
  const puntaGeometria = new BufferGeometry();
  puntaGeometria.setAttribute('position', new Float32BufferAttribute([0, 0, 0], 3));
  const punta = new Points(puntaGeometria, puntaMaterial);
  punta.renderOrder = 9;
  punta.frustumCulled = false;
  punta.visible = false;
  plano.add(punta);

  /** Halo del color de selección bajo los tramos resaltados (líneas gruesas de three/examples). */
  function construirResalte() {
    const lineas = geo ? lineasResaltadas(geo, resaltados, paso) : [];
    halo.visible = lineas.length > 0;
    if (!halo.visible) return;
    const pos: number[] = [];
    for (const l of lineas) for (let k = 1; k < l.puntos.length; k++) pos.push(...l.puntos[k - 1]!, ...l.puntos[k]!);
    const g = new LineSegmentsGeometry();
    g.setPositions(pos);
    halo.geometry.dispose();
    halo.geometry = g;
  }

  /** Punta de la herramienta en el paso: marca de centro (círculo y cruz) del color de la herramienta. */
  function construirPunta() {
    const p = paso === null ? null : detalle.punta ?? null;
    punta.visible = !!p;
    if (!p) return;
    const atributo = puntaGeometria.getAttribute('position') as Float32BufferAttribute;
    if (esFresa()) {
      const q = p.pos3 ? tresDesdeMaquina(p.pos3) : null;
      punta.visible = !!q;
      if (q) atributo.setXYZ(0, q[0], q[1], q[2]);
    } else atributo.setXYZ(0, p.h, p.v, 0);
    atributo.needsUpdate = true;
    puntaMaterial.color.set(estiloHerramienta(p.herramienta).color);
  }

  function aplicarTema() {
    colores = leerColores(raiz);
    haloMaterial.color.set(colores.marca);
    haloMaterial.linewidth = MEDIDAS[tema()].halo;
    puntaMaterial.size = MEDIDAS[tema()].punta;
    renderer.setClearColor(colores.hoja, 1);
    construirFijo();
    construirMaterial();
    construirLineas();
    construirResalte();
    construirPunta();
    pedir();
  }

  // ------------------------------------------------------------- ejes (Z y X) en una esquina
  function dibujarEjes() {
    const c = colores;
    const v = new Vector3();
    const ejes: [string, Vector3][] = esFresa()
      ? [['X', new Vector3(1, 0, 0)], ['Y', new Vector3(0, 0, -1)], ['Z', new Vector3(0, 1, 0)]]
      : [
        ['Z', new Vector3(1, 0, 0)],
        ['X', new Vector3(0, Math.cos(angulo * RAD), Math.sin(angulo * RAD))],
      ];
    const partes: string[] = [`<circle cx="36" cy="36" r="2.5" fill="${c.tinta}"/>`];
    for (const [nombre, dir] of ejes) {
      v.copy(dir).transformDirection(camara.matrixWorldInverse);
      const x = 36 + v.x * 22;
      const y = 36 - v.y * 22;
      const lx = 36 + v.x * 31;
      const ly = 36 - v.y * 31;
      partes.push(`<line x1="36" y1="36" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" stroke="${c.tinta}" stroke-width="1.6" stroke-linecap="round"/>`);
      partes.push(`<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="middle" fill="${c.tinta}">${nombre}</text>`);
    }
    gizmo.innerHTML = partes.join('');
  }

  function actualizarResumen() {
    if (!escena) return;
    const conPieza = hayMaterial() ? ' Se muestra la pieza mecanizada.' : '';
    const conCorte = hayMaterial() && corte && material?.tipo === 'torno' ? ' Con un cuarto de la pieza cortado para ver el interior.' : '';
    if (geo?.caja) {
      const { min, max } = geo.caja;
      const dx = numeroEs(max[0] - min[0]);
      const dy = numeroEs(max[2] - min[2]);
      const dz = numeroEs(max[1] - min[1]);
      resumen.textContent = `${resumenEscena(escena)} Vista 3D con la trayectoria real en X, Y y Z. Bruto: caja de ${dx} por ${dy} por ${dz} mm.${conPieza}`;
      return;
    }
    if (esFresa()) { resumen.textContent = `${resumenEscena(escena)} Vista 3D con la trayectoria real en X, Y y Z. Sin bruto definido.${conPieza}`; return; }
    const b = geo?.bruto;
    const bruto = b ? ` Bruto de Ø${numeroEs(2 * b.radio)} de Z${numeroEs(b.zCara)} a Z${numeroEs(b.zCara - b.longitud)}.` : ' Sin bruto definido.';
    resumen.textContent = `${resumenEscena(escena)}${bruto}${conPieza}${conCorte} Plano XZ girado ${Math.round(angulo)} grados.`;
  }

  ponerAngulo(angulo, false);

  // ------------------------------------------------------------- API
  return {
    raiz,
    mandos,
    ponerEscena(nueva, o = {}) {
      const estabaVacia = !escena || escena.tramos.length === 0;
      escena = nueva;
      geo = geometria3d(nueva, 0); // el giro lo hace el grupo del plano (solo en el torno)
      barraGiro.hidden = esFresa();
      if (esFresa()) pararGiro();
      plano.rotation.x = esFresa() ? 0 : angulo * RAD;
      lienzo.setAttribute('aria-label', esFresa() ? 'Vista 3D de la trayectoria de fresado' : 'Vista 3D de revolución de la trayectoria');
      if (!coloresLeidos && raiz.isConnected) { colores = leerColores(raiz); coloresLeidos = true; }
      renderer.setClearColor(colores.hoja, 1);
      construirFijo();
      construirMaterial();
      construirLineas();
      construirResalte();
      construirPunta();
      aviso.textContent = nueva.aviso ?? '';
      aviso.hidden = !nueva.aviso;
      aviso.classList.toggle('visor-aviso--vacio', nueva.tramos.length === 0);
      actualizarResumen();
      if (o.encajar || !encajado || (estabaVacia && nueva.tramos.length > 0)) { encajado = false; encajar(); }
      pedir();
    },
    ponerResaltados(bloques) {
      resaltados = new Set(bloques);
      construirResalte();
      pedir();
    },
    ponerPaso(n, d = {}) {
      paso = n === null || !Number.isFinite(n) ? null : n;
      detalle = d;
      aplicarPaso();
      construirResalte();
      construirPunta();
      pedir();
    },
    ponerNota(texto) { nota.textContent = texto ?? ''; nota.hidden = !texto; },
    ponerMaterial(estado) {
      if (estado === material) return;
      material = estado;
      if (hayMaterial() !== conMaterialPintado) construirFijo(); // el bruto pasa de caja translúcida a contorno, o al revés
      construirMaterial();
      aplicarPaso();
      actualizarResumen();
      pedir();
    },
    ponerTema() { aplicarTema(); },
    encajar,
    angulo: () => angulo,
    medirRender() {
      const t0 = performance.now();
      render();
      const gl = renderer.getContext();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      return performance.now() - t0;
    },
    ultimoRenderMs: () => msUltimo,
    destruir() {
      if (destruido) return;
      destruido = true;
      cancelAnimationFrame(pendiente);
      cancelAnimationFrame(bucle);
      pendiente = 0;
      bucle = 0;
      observador.disconnect();
      reducido.removeEventListener('change', aplicarReducido);
      controles.removeEventListener('change', pedir);
      controles.dispose();
      for (const c of [capaFija, capaLineas, capaSiluetas, capaMaterial]) c.vaciar();
      halo.geometry.dispose();
      haloMaterial.dispose();
      puntaGeometria.dispose();
      puntaMaterial.dispose();
      texPunta.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      raiz.remove();
      mandos.remove();
    },
  };
}

// ------------------------------------------------------------------ piezas

type Objeto = Mesh | LineSegments | LineLoop | Points | LineSegments2;

/** Un grupo de objetos que se rehace entero: al vaciarlo suelta sus geometrías, materiales y texturas. */
function crearCapa(padre: Group) {
  const objetos: Objeto[] = [];
  const texturas: CanvasTexture[] = [];
  return {
    poner(o: Objeto, textura?: CanvasTexture) { objetos.push(o); padre.add(o); if (textura) texturas.push(textura); },
    vaciar() {
      for (const o of objetos) {
        padre.remove(o);
        o.geometry.dispose();
        const m = o.material as Material | Material[];
        (Array.isArray(m) ? m : [m]).forEach((x) => x.dispose());
      }
      for (const t of texturas) t.dispose();
      objetos.length = 0;
      texturas.length = 0;
    },
  };
}

/** Malla de three.js con los búferes de una malla pura (la geometría la suelta quien vacía la capa). */
function malla(m: Malla, material: Material): Mesh {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(m.posiciones, 3));
  g.setAttribute('normal', new BufferAttribute(m.normales, 3));
  if (m.colores) g.setAttribute('color', new BufferAttribute(m.colores, 3));
  g.setIndex(new BufferAttribute(m.indices, 1));
  g.computeBoundingSphere();
  const o = new Mesh(g, material);
  o.renderOrder = 0;
  return o;
}

function guiones(color: string, patron: 'guion' | 'punto', opacidad: number): LineDashedMaterial {
  const m = new LineDashedMaterial({ color, dashSize: 6, gapSize: 4, transparent: opacidad < 1, opacity: opacidad });
  m.userData.patron = patron;
  return m;
}

function normalizar(a: number): number {
  if (!Number.isFinite(a)) return 0;
  return ((a % 360) + 360) % 360;
}

function lienzoTextura(lado: number, dibujar: (ctx: CanvasRenderingContext2D, lado: number) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = lado;
  c.height = lado;
  const ctx = c.getContext('2d')!;
  dibujar(ctx, lado);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** Marca de centro de plano (círculo y cruz) en blanco: el color lo pone el material. */
function texturaPunta(): CanvasTexture {
  return lienzoTextura(64, (ctx, l) => {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(l / 2, l / 2, l * 0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(l / 2, 3); ctx.lineTo(l / 2, l - 3);
    ctx.moveTo(3, l / 2); ctx.lineTo(l - 3, l / 2);
    ctx.stroke();
  });
}

/** «?» en un círculo del color de aviso sobre la hoja, como en la 2D. */
function texturaPendiente(c: ColoresTema): CanvasTexture {
  return lienzoTextura(64, (ctx, l) => {
    ctx.fillStyle = c.hoja;
    ctx.strokeStyle = c.aviso;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(l / 2, l / 2, l * 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c.aviso;
    ctx.font = `700 ${Math.round(l * 0.55)}px ${c.letra}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('?', l / 2, l / 2 + 2);
  });
}

const NS = 'http://www.w3.org/2000/svg';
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
const iconoMas = () => icono('M12 5v14M5 12h14');
const iconoMenos = () => icono('M5 12h14');
/** Flecha que rodea un eje horizontal: girar alrededor del eje de giro. */
const iconoGirar = () => icono('M3 12h18M8 6.5a7 5.5 0 1 0 8 0M16 6.5l-.5 3M16 6.5l3 .8');
