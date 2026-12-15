/**
 * Escena del visor: de la traza a figuras en un plano, en mm. Pura: sin DOM.
 * Torno (plano ZX): H = Z (horizontal, a la derecha) y V = X en RADIO (vertical, hacia arriba):
 * media sección por encima del eje de giro, como en el plano de la pieza.
 * Fresa: planta XY (H = X, V = Y) o alzado XZ (H = X, V = Z).
 */
import type { Traza, TipoSegmento } from '../../nucleo/interprete';
import type { Posicion } from '../../nucleo/estado-modal';
import type { Bruto } from '../../validador/regla';
import { numeroEs } from '../../comun/formato';
import type { Caja } from './camara';
import { COLOR_INCIERTO, estiloHerramienta, type Marcador } from './paleta';

export interface PuntoEscena { h: number; v: number }

/** Plano del dibujo: ZX en el torno; XY (planta) o XZ (alzado) en la fresa. */
export type PlanoEscena = 'ZX' | 'XY' | 'XZ';
export type PlanoFresa = 'XY' | 'XZ';
type Letra = 'x' | 'y' | 'z';

const EJES: Record<PlanoEscena, { h: Letra; v: Letra }> = {
  ZX: { h: 'z', v: 'x' },
  XY: { h: 'x', v: 'y' },
  XZ: { h: 'x', v: 'z' },
};

/** Letras de los ejes horizontal y vertical del plano, en mayúsculas. */
export function ejesDePlano(plano: PlanoEscena): { h: 'X' | 'Y' | 'Z'; v: 'X' | 'Y' | 'Z' } {
  const e = EJES[plano];
  return { h: e.h.toUpperCase() as 'X' | 'Y' | 'Z', v: e.v.toUpperCase() as 'X' | 'Y' | 'Z' };
}

/** Punto de la escena de una posición de la máquina: el reparto H/V sale del plano. */
export function proyectarEnPlano(plano: PlanoEscena, p: Posicion): PuntoEscena {
  const e = EJES[plano];
  return { h: p[e.h], v: p[e.v] };
}

/** Cuál es el plano de dibujo de cada tipo de máquina: el del torno es fijo; la fresa elige. */
export const esFresa = (plano: PlanoEscena): plano is PlanoFresa => plano !== 'ZX';

export interface TramoEscena {
  /** Paso de la traza (bloque ejecutado) que lo genera. */
  indicePaso: number;
  indiceBloque: number;
  tipo: TipoSegmento;
  puntos: PuntoEscena[];
  herramienta: number | null;
  color: string;
  marcador: Marcador;
  /** continuo = avance; discontinuo = rápido; incierto = parte de una posición desconocida. */
  trazo: 'continuo' | 'discontinuo' | 'incierto';
  /** Se apoya en una lectura del manual pendiente de validar (idsDuda). */
  pendiente: boolean;
  /**
   * Parte de un punto que no se conoce (la posición de arranque, cuyo 0, 0 es solo un convenio de la
   * simulación, o un eje que quedó incierto) y acaba en uno conocido: no se dibuja la línea desde ese
   * punto, solo un trozo punteado que llega al destino. `puntos` conserva los datos tal cual (2.3, 2.4).
   */
  desdeDesconocido?: boolean;
  /**
   * Ejes del plano (x, z) que no se conocen en este tramo cuando ni el principio ni el final se conocen
   * del todo: el tramo se dibuja entero, punteado, con las cotas de convenio que guarda el intérprete,
   * pero esos ejes no cuentan para el encaje.
   */
  ejesDesconocidos?: readonly Letra[];
  /** Cómo programaba X el alumno en este paso (G151/G152 pueden cambiarlo a mitad de programa). */
  cotaX: 'diametro' | 'radio';
  /**
   * Fresa: el tramo cae en un solo punto del plano (una bajada en Z vista en planta XY, p. ej.): se
   * dibuja como un marcador, no como una línea de longitud cero.
   */
  colapsado?: boolean;
  /** Código del ciclo fijo que lo genera (p. ej. 'G81'). */
  deCiclo?: string;
  /** Fresa: los puntos en 3D de la máquina (X, Y, Z en mm), para la vista 3D; el arco va discretizado. */
  puntos3d?: Posicion[];
  /** Caja del tramo, para no dibujar lo que cae fuera de la vista (sin los puntos desconocidos). */
  caja: Caja;
}

export interface Escena {
  /** Plano del dibujo (el reparto H/V de los tramos). */
  plano: PlanoEscena;
  caja: Caja;
  tramos: TramoEscena[];
  /** Bruto en media sección: de V = 0 a V = radio, de minH (Z de amarre lejana) a maxH (cara). */
  bruto?: { minH: number; maxH: number; radio: number };
  /** Fresa: el bruto como rectángulo en el plano (planta o alzado). */
  brutoRect?: Caja;
  /** Fresa: las esquinas del prisma (mm de la máquina), para la caja de la vista 3D. */
  brutoPrisma?: { min: Posicion; max: Posicion };
  /** Zona de las garras del plato, desde zAmarre hacia el cabezal. */
  amarre?: Caja;
  /** Mensaje para el alumno cuando no hay nada que dibujar o la ejecución se cortó. */
  aviso?: string;
  /** Tramos que no se pueden dibujar (cotas no calculables): «N tramos no se dibujan: posición desconocida». */
  noDibujados: number;
  /** Herramientas que aparecen, en orden de aparición (sin la nula). */
  herramientas: number[];
  /** Cómo programó X el alumno: para las coordenadas y el resumen. */
  cotaX: 'diametro' | 'radio';
}

/** Error de cuerda máximo al discretizar un arco (mm). */
export const ERROR_CUERDA = 0.01;
/** Puntos máximos por arco (protege de radios absurdos). */
const MAX_PUNTOS_ARCO = 4096;
const EPS = 1e-9;
/** Caja por defecto cuando no hay nada que dibujar (mm). */
const CAJA_VACIA: Caja = { minH: -60, maxH: 10, minV: 0, maxV: 40 };
/** Caja por defecto de la fresa cuando no hay nada que dibujar (mm). */
const CAJA_VACIA_FRESA: Record<PlanoFresa, Caja> = {
  XY: { minH: -10, maxH: 100, minV: -10, maxV: 100 },
  XZ: { minH: -10, maxH: 100, minV: -40, maxV: 20 },
};
/** Ejes del plano de cada arco (a, b y el perpendicular): «antihorario» gira de a hacia b. */
const EJES_ARCO: Record<'XY' | 'ZX' | 'YZ', readonly [Letra, Letra, Letra]> = {
  XY: ['x', 'y', 'z'], ZX: ['z', 'x', 'y'], YZ: ['y', 'z', 'x'],
};
/** Margen de «Encajar pieza»: fracción del tamaño de la caja que se añade por cada lado. */
export const MARGEN_PIEZA = 0.1;

/**
 * Puntos de un arco en el plano H-V con su centro y sentido reales. `antihorario` gira de H
 * hacia V (en ZX, de Z hacia X): es la lectura de la pág. 294 que ya aplica el intérprete
 * (CONVENCION_ARCO_8055T). Si inicio = final, circunferencia completa.
 */
export function discretizarArco(
  desde: PuntoEscena, hasta: PuntoEscena, centro: PuntoEscena, sentido: 'horario' | 'antihorario',
  errorCuerda = ERROR_CUERDA,
): PuntoEscena[] {
  const r = Math.hypot(desde.h - centro.h, desde.v - centro.v);
  if (!(r > EPS) || !Number.isFinite(r)) return [{ ...desde }, { ...hasta }];
  const a0 = Math.atan2(desde.v - centro.v, desde.h - centro.h);
  const a1 = Math.atan2(hasta.v - centro.v, hasta.h - centro.h);
  const completa = Math.hypot(hasta.h - desde.h, hasta.v - desde.v) < EPS;
  let barrido: number;
  if (sentido === 'antihorario') {
    barrido = a1 - a0;
    while (barrido <= EPS) barrido += 2 * Math.PI;
    if (completa) barrido = 2 * Math.PI;
  } else {
    barrido = a1 - a0;
    while (barrido >= -EPS) barrido -= 2 * Math.PI;
    if (completa) barrido = -2 * Math.PI;
  }
  // Ángulo máximo por cuerda para que la flecha (r − r·cos(θ/2)) no pase de errorCuerda.
  const k = Math.max(-1, Math.min(1, 1 - errorCuerda / r));
  const paso = 2 * Math.acos(k);
  const n = Math.min(MAX_PUNTOS_ARCO, Math.max(2, Math.ceil(Math.abs(barrido) / (paso > 0 ? paso : Math.PI / 8))));
  const puntos: PuntoEscena[] = [{ ...desde }];
  for (let i = 1; i < n; i++) {
    const a = a0 + (barrido * i) / n;
    puntos.push({ h: centro.h + r * Math.cos(a), v: centro.v + r * Math.sin(a) });
  }
  puntos.push({ ...hasta });
  return puntos;
}

/**
 * Fresa: puntos de un tramo en 3D (mm de la máquina). Un arco se discretiza en su plano y el eje
 * perpendicular avanza de forma lineal (una hélice, si hay movimiento en él).
 */
function puntos3dDelTramo(s: { tipo: TipoSegmento; desde: Posicion; hasta: Posicion; centro?: Posicion; sentido?: 'horario' | 'antihorario'; plano?: 'XY' | 'ZX' | 'YZ' }): Posicion[] {
  if (s.tipo !== 'arco' || !s.centro || !s.sentido) return [{ ...s.desde }, { ...s.hasta }];
  const [a, b, c] = EJES_ARCO[s.plano ?? 'XY'];
  const plano = discretizarArco({ h: s.desde[a], v: s.desde[b] }, { h: s.hasta[a], v: s.hasta[b] }, { h: s.centro[a], v: s.centro[b] }, s.sentido);
  const n = plano.length - 1;
  return plano.map((p, i) => ({ [a]: p.h, [b]: p.v, [c]: s.desde[c] + (s.hasta[c] - s.desde[c]) * (n > 0 ? i / n : 1) }) as unknown as Posicion);
}

function ampliar(c: Caja, h: number, v: number): void {
  if (!Number.isFinite(h) || !Number.isFinite(v)) return;
  if (h < c.minH) c.minH = h;
  if (h > c.maxH) c.maxH = h;
  if (v < c.minV) c.minV = v;
  if (v > c.maxV) c.maxV = v;
}

function ampliarEje(c: Caja, eje: 'h' | 'v', n: number): void {
  if (!Number.isFinite(n)) return;
  if (eje === 'h') { if (n < c.minH) c.minH = n; if (n > c.maxH) c.maxH = n; }
  else { if (n < c.minV) c.minV = n; if (n > c.maxV) c.maxV = n; }
}

const cajaInicial = (): Caja => ({ minH: Infinity, maxH: -Infinity, minV: Infinity, maxV: -Infinity });
const cajaValida = (c: Caja): boolean => [c.minH, c.maxH, c.minV, c.maxV].every(Number.isFinite) && c.minH <= c.maxH && c.minV <= c.maxV;

/**
 * Construye la escena del torno. `lineaDe` da la línea del programa de un bloque (para el
 * aviso de ejecución detenida); por defecto, el índice del bloque + 1.
 */
export function construirEscena(
  traza: Traza, bruto: Bruto | undefined, cotaX: 'diametro' | 'radio',
  lineaDe: (indiceBloque: number) => number = (i) => i + 1,
  plano: PlanoEscena = 'ZX',
): Escena {
  const tramos: TramoEscena[] = [];
  const herramientas: number[] = [];
  const total = cajaInicial();
  const fresa = esFresa(plano);
  // La fresa no tiene diámetro: X se programa siempre como cota.
  if (fresa) cotaX = 'radio';
  const letras = EJES[plano];
  const ejesPlano = plano === 'ZX' ? (['x', 'z'] as const) : ([letras.h, letras.v] as const);

  let noDibujados = 0;

  traza.pasos.forEach((paso, indicePaso) => {
    // Ejes del plano ZX que no se conocen antes y después del bloque (las trazas hechas a mano no traen estados).
    const planoAntes = ejesPlano.filter((e) => paso.antes?.posicionIncierta?.has(e) === true);
    const planoDespues = ejesPlano.filter((e) => paso.despues?.posicionIncierta?.has(e) === true);
    const cotaPaso = paso.despues?.cotaX ?? cotaX;
    const segs = paso.segmentos;
    // Ejes desconocidos al principio del tramo en curso; se decide tramo a tramo, no por el paso entero.
    let inciertosInicio: readonly Letra[] = planoAntes;
    segs.forEach((s, i) => {
      const desde = proyectarEnPlano(plano, s.desde);
      const hasta = proyectarEnPlano(plano, s.hasta);
      // En el torno solo hay arcos en ZX. Un arco en otro plano (G17/G19) no se sabe proyectar: se dibuja
      // su cuerda y se marca como pendiente, para que no pase por un tramo dibujado de verdad.
      const arcoZX = s.tipo === 'arco' && s.centro && s.sentido && (s.plano ?? 'ZX') === 'ZX';
      const arcoFueraDePlano = !fresa && s.tipo === 'arco' && !arcoZX;
      const puntos3d = fresa ? puntos3dDelTramo(s) : undefined;
      const puntos = puntos3d ? puntos3d.map((p) => proyectarEnPlano(plano, p))
        : arcoZX ? discretizarArco(desde, hasta, { h: s.centro!.z, v: s.centro!.x }, s.sentido!) : [desde, hasta];
      if (!puntos.every((p) => Number.isFinite(p.h) && Number.isFinite(p.v))) { noDibujados++; inciertosInicio = planoDespues; return; }
      const incierto = s.posicionIncierta === true;
      // Ejes desconocidos al final: en el último tramo, los del estado tras el bloque; en uno intermedio,
      // los del principio si el siguiente tramo también parte de un eje incierto, y ninguno si no.
      const ultimo = i === segs.length - 1;
      const inciertosFin: readonly Letra[] = !incierto ? [] : ultimo ? planoDespues : segs[i + 1]?.posicionIncierta === true ? inciertosInicio : [];
      const desdeDesconocido = incierto && inciertosInicio.length > 0 && inciertosFin.length === 0;
      const ejesDesconocidos = incierto && !desdeDesconocido ? [...new Set([...inciertosInicio, ...inciertosFin])] : [];
      inciertosInicio = inciertosFin;
      const caja = cajaInicial();
      if (desdeDesconocido) ampliar(caja, hasta.h, hasta.v);
      else for (const p of puntos) ampliar(caja, p.h, p.v);
      const colapsado = fresa && puntos.every((p) => Math.abs(p.h - puntos[0]!.h) < EPS && Math.abs(p.v - puntos[0]!.v) < EPS);
      const estilo = estiloHerramienta(s.herramienta);
      if (s.herramienta !== null && !herramientas.includes(s.herramienta)) herramientas.push(s.herramienta);
      tramos.push({
        indicePaso,
        indiceBloque: s.indiceBloque,
        tipo: s.tipo,
        puntos,
        herramienta: s.herramienta,
        color: incierto ? COLOR_INCIERTO : estilo.color,
        marcador: estilo.marcador,
        trazo: incierto ? 'incierto' : s.tipo === 'rapido' ? 'discontinuo' : 'continuo',
        pendiente: (s.idsDuda?.length ?? 0) > 0 || arcoFueraDePlano,
        ...(desdeDesconocido ? { desdeDesconocido: true } : {}),
        ...(ejesDesconocidos.length > 0 ? { ejesDesconocidos } : {}),
        cotaX: fresa ? 'radio' : cotaPaso,
        ...(fresa ? { puntos3d: puntos3d!, ...(colapsado ? { colapsado: true } : {}), ...(s.deCiclo ? { deCiclo: s.deCiclo } : {}) } : {}),
        caja,
      });
      // Encaje: solo los ejes que se conocen (las cotas de convenio no deben alejar la vista).
      if (!ejesDesconocidos.includes(letras.h)) { ampliarEje(total, 'h', caja.minH); ampliarEje(total, 'h', caja.maxH); }
      if (!ejesDesconocidos.includes(letras.v)) { ampliarEje(total, 'v', caja.minV); ampliarEje(total, 'v', caja.maxV); }
    });
  });

  const escena: Escena = { plano, caja: total, tramos, herramientas, cotaX, noDibujados };

  if (fresa) {
    // Bruto prisma: un rectángulo en la planta o en el alzado. Un cilindro (de un torno) no se dibuja.
    if (bruto?.tipo === 'prisma') {
      const a = proyectarEnPlano(plano, bruto.min);
      const b = proyectarEnPlano(plano, bruto.max);
      escena.brutoPrisma = { min: { ...bruto.min }, max: { ...bruto.max } };
      const rect: Caja = { minH: Math.min(a.h, b.h), maxH: Math.max(a.h, b.h), minV: Math.min(a.v, b.v), maxV: Math.max(a.v, b.v) };
      if (cajaValida(rect) && rect.maxH > rect.minH && rect.maxV > rect.minV) {
        escena.brutoRect = rect;
        ampliar(total, rect.minH, rect.minV);
        ampliar(total, rect.maxH, rect.maxV);
      }
    }
  } else if (bruto?.tipo === 'cilindro' && bruto.diametro > 0 && bruto.longitud > 0) {
    const radio = bruto.diametro / 2;
    const minH = bruto.zCara - bruto.longitud;
    escena.bruto = { minH, maxH: bruto.zCara, radio };
    // Garras: por encima del bruto, desde zAmarre hacia el cabezal; alto proporcional al diámetro.
    const alto = Math.min(30, Math.max(5, radio * 0.35));
    escena.amarre = { minH: Math.min(minH, bruto.zAmarre - 10), maxH: bruto.zAmarre, minV: radio, maxV: radio + alto };
    ampliar(total, minH, 0);
    ampliar(total, bruto.zCara, radio);
    ampliar(total, escena.amarre.minH, escena.amarre.maxV);
  }

  // Un eje sin ningún valor conocido (todo incierto en él): se completa con la caja por defecto.
  const vacia = fresa ? CAJA_VACIA_FRESA[plano] : CAJA_VACIA;
  if (!(total.minH <= total.maxH)) { total.minH = vacia.minH; total.maxH = vacia.maxH; }
  if (!(total.minV <= total.maxV)) { total.minV = vacia.minV; total.maxV = vacia.maxV; }
  if (!cajaValida(total)) Object.assign(total, vacia);
  // El eje de giro (V = 0) siempre a la vista: es la referencia de la media sección (solo en el torno).
  if (!fresa) ampliar(total, total.minH, 0);

  const ultimo = traza.pasos[traza.pasos.length - 1];
  if (!traza.completa && ultimo) {
    const linea = lineaDe(ultimo.indiceBloque);
    escena.aviso = tramos.length > 0
      ? `La ejecución se detuvo en la línea ${linea}`
      : `No hay movimientos que dibujar: la ejecución se detuvo en la línea ${linea}`;
  } else if (tramos.length === 0) {
    escena.aviso = 'No hay movimientos que dibujar';
  }
  return escena;
}

/** Coordenadas como las programó el alumno: X en diámetro si `cotaX` es diámetro, coma decimal. */
export function textoCoordenadas(h: number, v: number, cotaX: 'diametro' | 'radio'): { x: string; z: string } {
  return { x: `X ${numeroEs(cotaX === 'diametro' ? 2 * v : v)}`, z: `Z ${numeroEs(h)}` };
}

/**
 * Coordenadas bajo el puntero, rotuladas con los ejes del plano y en el orden en que se leen: en el
 * torno X y Z (X en diámetro si así programa el alumno); en la fresa, el eje horizontal y el vertical.
 */
export function coordenadasPlano(plano: PlanoEscena, h: number, v: number, cotaX: 'diametro' | 'radio'): [string, string] {
  if (plano === 'ZX') { const t = textoCoordenadas(h, v, cotaX); return [t.x, t.z]; }
  const e = ejesDePlano(plano);
  return [`${e.h} ${numeroEs(h)}`, `${e.v} ${numeroEs(v)}`];
}

/** Aviso de los tramos que no se dibujan, o null si no hay. */
export function avisoNoDibujados(e: Escena): string | null {
  if (e.noDibujados <= 0) return null;
  return e.noDibujados === 1 ? '1 tramo no se dibuja: posición desconocida' : `${e.noDibujados} tramos no se dibujan: posición desconocida`;
}

export function resumenEscena(e: Escena): string {
  const extra = avisoNoDibujados(e);
  return resumenBase(e) + (extra ? ` ${extra}.` : '');
}

function resumenBase(e: Escena): string {
  if (e.tramos.length === 0) return 'Trayectoria: no hay movimientos que dibujar.';
  if (e.plano !== 'ZX') {
    const c = cajaInicial();
    for (const t of e.tramos) { ampliar(c, t.caja.minH, t.caja.minV); ampliar(c, t.caja.maxH, t.caja.maxV); }
    const n = e.tramos.length;
    const nh = e.herramientas.length;
    const herr = nh === 0 ? 'sin herramienta' : nh === 1 ? '1 herramienta' : `${nh} herramientas`;
    const ej = ejesDePlano(e.plano);
    const vista = e.plano === 'XY' ? 'planta XY' : 'alzado XZ';
    return `Trayectoria en ${vista}: ${n} ${n === 1 ? 'tramo' : 'tramos'}, ${herr}, de ${ej.h}${numeroEs(c.minH)} a ${ej.h}${numeroEs(c.maxH)} y de ${ej.v}${numeroEs(c.minV)} a ${ej.v}${numeroEs(c.maxV)}.`;
  }
  let minH = Infinity;
  let maxH = -Infinity;
  let maxV = -Infinity;
  for (const t of e.tramos) {
    minH = Math.min(minH, t.caja.minH);
    maxH = Math.max(maxH, t.caja.maxH);
    maxV = Math.max(maxV, t.caja.maxV);
  }
  const n = e.tramos.length;
  const nh = e.herramientas.length;
  const herr = nh === 0 ? 'sin herramienta' : nh === 1 ? '1 herramienta' : `${nh} herramientas`;
  const x = numeroEs(e.cotaX === 'diametro' ? 2 * maxV : maxV);
  return `Trayectoria: ${n} ${n === 1 ? 'tramo' : 'tramos'}, ${herr}, de Z${numeroEs(minH)} a Z${numeroEs(maxH)}, X hasta ${x} en ${e.cotaX === 'diametro' ? 'diámetro' : 'radio'}.`;
}

/**
 * Caja de «la pieza», lo que encuadra «Encajar pieza» (por defecto): el bruto si lo hay, todos los
 * avances (G01, G02, G03 y las pasadas de los ciclos) y el eje de giro, con un 10 % de margen por
 * lado. Los rápidos y lo incierto no cuentan: las retiradas lejanas (X100 Z100) pueden quedar fuera.
 * Sin avances, la caja de todo.
 */
export function cajaPieza(e: Escena): Caja {
  const c = cajaInicial();
  let avances = 0;
  for (const t of e.tramos) {
    if (t.tipo === 'rapido' || t.trazo === 'incierto') continue;
    avances++;
    ampliar(c, t.caja.minH, t.caja.minV);
    ampliar(c, t.caja.maxH, t.caja.maxV);
  }
  if (avances === 0 || !cajaValida(c)) return { ...e.caja };
  if (e.brutoRect) {
    ampliar(c, e.brutoRect.minH, e.brutoRect.minV);
    ampliar(c, e.brutoRect.maxH, e.brutoRect.maxV);
  }
  if (e.bruto) {
    ampliar(c, e.bruto.minH, 0);
    ampliar(c, e.bruto.maxH, e.bruto.radio);
  }
  if (e.plano === 'ZX') ampliar(c, c.minH, 0);
  const mh = Math.max(c.maxH - c.minH, 1) * MARGEN_PIEZA;
  const mv = Math.max(c.maxV - c.minV, 1) * MARGEN_PIEZA;
  return { minH: c.minH - mh, maxH: c.maxH + mh, minV: c.minV - mv, maxV: c.maxV + mv };
}

/** Punto donde un tramo sale de la vista, con la dirección (sin normalizar) hacia fuera. */
export interface SalidaDeVista { h: number; v: number; dh: number; dv: number }

/**
 * Puntos en los que los tramos dibujables cruzan el borde de la vista (recorte de Liang-Barsky de cada
 * cuerda). Sirve para marcar «fuera de la vista» cuando «Encajar pieza» deja fuera una retirada.
 */
export function salidasDeVista(tramos: readonly TramoEscena[], vista: Caja, max = 64): SalidaDeVista[] {
  const salida: SalidaDeVista[] = [];
  for (const t of tramos) {
    if (salida.length >= max) break;
    if (t.desdeDesconocido) continue;
    const k = t.caja;
    // Del todo dentro o del todo fuera: sin cruces.
    if (k.minH >= vista.minH && k.maxH <= vista.maxH && k.minV >= vista.minV && k.maxV <= vista.maxV) continue;
    if (k.maxH < vista.minH || k.minH > vista.maxH || k.maxV < vista.minV || k.minV > vista.maxV) continue;
    for (let i = 1; i < t.puntos.length && salida.length < max; i++) {
      const a = t.puntos[i - 1]!;
      const b = t.puntos[i]!;
      const dh = b.h - a.h;
      const dv = b.v - a.v;
      let t0 = 0;
      let t1 = 1;
      let valido = true;
      for (const [p, q] of [[-dh, a.h - vista.minH], [dh, vista.maxH - a.h], [-dv, a.v - vista.minV], [dv, vista.maxV - a.v]] as const) {
        if (p === 0) { if (q < 0) { valido = false; break; } continue; }
        const r = q / p;
        if (p < 0) { if (r > t1) { valido = false; break; } if (r > t0) t0 = r; } else { if (r < t0) { valido = false; break; } if (r < t1) t1 = r; }
      }
      if (!valido || t0 > t1) continue;
      // Entra desde fuera: la marca en la entrada apunta hacia atrás (hacia donde está lo que no se ve).
      if (t0 > EPS) salida.push({ h: a.h + dh * t0, v: a.v + dv * t0, dh: -dh, dv: -dv });
      if (t1 < 1 - EPS) salida.push({ h: a.h + dh * t1, v: a.v + dv * t1, dh, dv });
    }
  }
  return salida;
}

/**
 * Cómo programaba X el alumno cerca de un punto: la del paso cuyo tramo pasa más cerca (G151/G152 pueden
 * cambiarla a mitad de programa). Sin tramos, la de la escena. En la ejecución bloque a bloque el visor
 * no la usa: toma la `cotaX` del paso que se está mirando (Tarea 2.4).
 */
export function cotaXEn(e: Escena, h: number, v: number): 'diametro' | 'radio' {
  let mejor = Infinity;
  let cota = e.cotaX;
  for (const t of e.tramos) {
    const k = t.caja;
    // Cota inferior de la distancia a la caja: si ya es peor, no se mira el tramo.
    const dh = Math.max(k.minH - h, 0, h - k.maxH);
    const dv = Math.max(k.minV - v, 0, v - k.maxV);
    if (dh * dh + dv * dv >= mejor) continue;
    for (let i = 1; i < t.puntos.length; i++) {
      const d = distancia2Segmento(h, v, t.puntos[i - 1]!, t.puntos[i]!);
      if (d < mejor) { mejor = d; cota = t.cotaX; }
    }
  }
  return cota;
}

function distancia2Segmento(h: number, v: number, a: PuntoEscena, b: PuntoEscena): number {
  const dh = b.h - a.h;
  const dv = b.v - a.v;
  const l2 = dh * dh + dv * dv;
  const t = l2 > 0 ? Math.max(0, Math.min(1, ((h - a.h) * dh + (v - a.v) * dv) / l2)) : 0;
  const x = a.h + dh * t - h;
  const y = a.v + dv * t - v;
  return x * x + y * y;
}

/** A partir de este número de tramos pendientes en un mismo paso, basta una marca «?» para todos. */
const MAX_MARCAS_POR_PASO = 4;

/**
 * Tramos pendientes de validar que llevan la marca «?». Un ciclo con muchos tramos pendientes (una cajera o un
 * taladrado con picoteo) lleva solo una: decenas de marcas taparían la pieza sin decir nada más.
 */
export function conMarcaPendiente<T extends { pendiente: boolean; indicePaso: number }>(tramos: readonly T[]): T[] {
  const porPaso = new Map<number, number>();
  const pendientes = tramos.filter((t) => t.pendiente);
  for (const t of pendientes) porPaso.set(t.indicePaso, (porPaso.get(t.indicePaso) ?? 0) + 1);
  const puestos = new Set<number>();
  return pendientes.filter((t) => {
    if (porPaso.get(t.indicePaso)! <= MAX_MARCAS_POR_PASO) return true;
    if (puestos.has(t.indicePaso)) return false;
    puestos.add(t.indicePaso);
    return true;
  });
}
