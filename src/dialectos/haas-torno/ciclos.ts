import { calcularArco } from '../../nucleo/arcos';
import type { Bloque, Expresion, Programa } from '../../nucleo/ast';
import type { ExpansionCiclo, ExpansorCiclo, OpcionesExpansor } from '../../nucleo/ciclos-tipos';
import type { EstadoModal, Posicion } from '../../nucleo/estado-modal';
import type { Incidencia, Segmento, TipoIncidencia } from '../../nucleo/trayectoria';
import { CONVENCION_ARCO_HAAS_TORNO } from './arcos';
import { expansoresFijos } from './ciclos-fijos';

/*
 * Ciclos G70, G71 y G72 del torno Haas (manual HAAS-TORNO, págs. 389-396).
 *
 * El manual describe los ciclos con texto y figuras; lo que se dibuja sigue ese texto y lo que no dice
 * se apunta como duda (D-045 D por defecto, D-046 tipo de G72, D-047 signos, D-054 recorridos no
 * descritos):
 * - Flujo (D-055, a confirmar): tras G71 o G72 el programa sigue en el bloque posterior a Q; los bloques de P a Q no se
 *   ejecutan como movimientos normales, solo los recorre G70 (ejemplo 10.4, págs. 571-572: el perfil va entre G71 y G70).
 * - Perfil: los bloques de N<P> a N<Q> del mismo programa (pág. 391). El bloque P es la aproximación desde S
 *   hasta el primer punto del perfil; el perfil propiamente dicho son los bloques siguientes.
 * - Pasadas (pág. 392): la posición de cada pasada se obtiene «aplicando D a la posición actual»; cada pasada
 *   se detiene antes de cortar la trayectoria programada, con las sobremedidas de acabado U/2 (en radio) y W;
 *   la herramienta se retira 45°, y en rápido va al plano de despeje (S más la sobremedida en el eje de la
 *   pasada, pág. 392 y 396). Al acabar recorre la trayectoria desplazada para rematar el corte (pág. 393) y
 *   vuelve a S (pág. 396).
 * - Las pasadas cortan siempre a avance: la F del G71 «se utiliza durante todo el ciclo de desbaste» (pág. 391) y
 *   G72 avanza «a la velocidad de avance especificada» (pág. 396). El G del bloque P de G71 (pág. 392, «movimiento a lo
 *   largo del plano de desbaste Z») solo decide cómo se baja a cada nivel en el plano [3] de la figura F7.21, fuera
 *   del material: el ejemplo 10.4 lleva `N1 G00 X2.` y no puede desbastar en rápido. Lectura a confirmar (D-054).
 * - G70 ejecuta los bloques P a Q con sus F, S y T y vuelve en G00 a la posición inicial (págs. 389-390).
 *
 * Plano canónico de los desbastes (G71 y G72 son el mismo ciclo con los ejes cambiados): `a` es el eje en que
 * se mueve cada pasada, de `a` mayor a `a` menor (G71: Z; G72: X), y `b` el eje en que se profundiza, de `b`
 * mayor a `b` menor (G71: X en radio; G72: Z). El signo de U y de W solo se ve en las figuras (D-047): se
 * toma el espejo del plano según el signo (U negativa en G71 es desbaste de interior, ejemplo 10.7).
 */

const MM_POR_PULGADA = 25.4;
const TOLERANCIA_ARCO = 0.01;
const EPS = 1e-9;
const DOS_PI = 2 * Math.PI;
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';
/** Ajuste 286 (pág. 534): profundidad de pasada de G71 y G72 si no se programa D (0,100 pulgadas). */
const AJUSTE_286_MM = 0.1 * MM_POR_PULGADA;
const MAX_PASADAS = 10000;

const aMm = (v: number, e: EstadoModal): number => (e.unidades === 'pulgadas' ? v * MM_POR_PULGADA : v);
/** Cota X en las unidades activas (radios o diámetros) → radio en mm. */
const radioDe = (v: number, e: EstadoModal): number => aMm(e.cotaX === 'diametro' ? v / 2 : v, e);

interface PuntoZX { z: number; x: number }
interface TramoZX {
  tipo: 'recta' | 'arco';
  desde: PuntoZX;
  hasta: PuntoZX;
  centro?: PuntoZX;
  sentido?: 'horario' | 'antihorario';
  /** El bloque que lo genera va en G00. */
  rapido: boolean;
}

// ---------------------------------------------------------------- resultados

const sinExpandir = (e: EstadoModal, tipo: TipoIncidencia, detalle: string, idDuda?: string): ExpansionCiclo => ({
  segmentos: [], incidencias: [idDuda ? { tipo, detalle, idDuda } : { tipo, detalle }], posicionFinal: e.posicion,
});
const noSimuladoPorDuda = (e: EstadoModal, idDuda: string, detalle: string): ExpansionCiclo =>
  sinExpandir(e, 'noSimulado', `${detalle} (${idDuda}). No se dibuja el ciclo. ${PENDIENTE}`, idDuda);
const lecturaPendiente = (idDuda: string, detalle: string): Incidencia => ({
  tipo: 'pendienteValidar', idDuda, detalle: `${detalle} (${idDuda}). ${PENDIENTE}`,
});

/** Acumula los segmentos de un ciclo; los tramos de longitud cero se omiten. */
class Trazado {
  readonly segmentos: Segmento[] = [];
  pos: Posicion;
  readonly dudasUsadas = new Set<string>();
  constructor(private readonly e: EstadoModal, private readonly codigo: string) { this.pos = e.posicion; }

  private agrega(s: Omit<Segmento, 'desde' | 'herramienta' | 'indiceBloque' | 'deCiclo'>, dudas: readonly string[]): void {
    if (Math.abs(s.hasta.x - this.pos.x) < EPS && Math.abs(s.hasta.z - this.pos.z) < EPS) return;
    for (const id of dudas) this.dudasUsadas.add(id);
    this.segmentos.push({
      ...s, desde: this.pos, herramienta: this.e.herramienta, indiceBloque: -1, deCiclo: this.codigo,
      ...(dudas.length > 0 ? { idsDuda: [...dudas] } : {}),
    });
    this.pos = s.hasta;
  }
  rapido(hasta: Posicion, dudas: readonly string[] = []): void { this.agrega({ tipo: 'rapido', hasta }, dudas); }
  lineal(hasta: Posicion, dudas: readonly string[] = []): void { this.agrega({ tipo: 'lineal', hasta }, dudas); }
  arco(hasta: Posicion, centro: Posicion, sentido: 'horario' | 'antihorario'): void {
    this.agrega({ tipo: 'arco', hasta, centro, sentido, plano: 'ZX' }, []);
  }
}

// ---------------------------------------------------------------- lectura del perfil

type LecturaPerfil =
  | {
    ok: true;
    /** Bloques P a Q como tramos (el primero parte de S). */
    tramos: TramoZX[];
    /** Cuántos tramos son del bloque P (la aproximación desde S): el perfil son los siguientes. */
    tramosDeP: number;
    /** El bloque P lleva cota X (X o U) y cota Z (Z o W): tipo II (págs. 392 y 396). */
    pConX: boolean;
    pConZ: boolean;
    bloques: { desde: number; hasta: number };
  }
  | { ok: false; tipo: TipoIncidencia; detalle: string; arco?: Incidencia['arco']; rango?: Incidencia['rango'] };

const ADMITIDAS = new Set(['G00', 'G01', 'G02', 'G03']);
/** Se leen y no cambian la geometría del perfil: compensación, velocidad de corte y tipo de avance. */
const IGNORADAS = new Set(['G40', 'G41', 'G42', 'G96', 'G97', 'G98', 'G99']);
const LETRAS_IGNORADAS = new Set(['F', 'S', 'T', 'N', 'M', 'D']);
const nombreG = (v: number): string => `G${Number.isInteger(v) && v >= 0 ? String(v).padStart(2, '0') : String(v)}`;

function literal(x: Expresion): number | null {
  if (x.tipo === 'numero') return x.valor;
  if (x.tipo === 'unaria' && x.op === '-' && x.arg.tipo === 'numero') return -x.arg.valor;
  return null;
}

/** Rango del bloque del perfil que da el fallo: el diagnóstico señala ese bloque y no la llamada al ciclo. */
const rangoDe = (b: Bloque): NonNullable<Incidencia['rango']> => ({ linea: b.linea, colIni: 0, colFin: Math.max(1, b.texto.length) });

function leerPerfil(programa: Programa, e: EstadoModal, P: number, Q: number, codigo: string, tolerancia: number): LecturaPerfil {
  const invalido = (detalle: string): LecturaPerfil => ({ ok: false, tipo: 'cicloInvalido', detalle: `${codigo}: ${detalle}.` });
  const noSimulado = (detalle: string): LecturaPerfil => ({ ok: false, tipo: 'noSimulado', detalle: `${codigo}: ${detalle}. No se dibuja el ciclo.` });
  const iP = programa.etiquetas.get(`N${P}`);
  const iQ = programa.etiquetas.get(`N${Q}`);
  if (iP === undefined) return invalido(`no existe el bloque N${P} donde empieza la trayectoria (P, pág. 391)`);
  if (iQ === undefined) return invalido(`no existe el bloque N${Q} donde acaba la trayectoria (Q, pág. 391)`);
  if (iQ < iP) return invalido(`el bloque N${Q} (Q) está antes que el N${P} (P)`);

  let movimiento = e.movimiento;
  let incremental = e.cotas === 'incrementales';
  let pos: PuntoZX = { z: e.posicion.z, x: e.posicion.x };
  const tramos: TramoZX[] = [];
  let tramosDeP = 0;
  let pConX = false;
  let pConZ = false;

  for (let i = iP; i <= iQ; i++) {
    const b: Bloque = programa.bloques[i];
    const donde = `bloque de la línea ${b.linea}`;
    if (b.errores.length > 0) return noSimulado(`el ${donde} del perfil tiene errores de sintaxis`);
    if (b.sentencia) return noSimulado(`el ${donde} del perfil es de lenguaje de alto nivel (macros, saltos), que no se simula`);
    const valores = new Map<string, number>();
    const codigos: string[] = [];
    for (const w of b.palabras) {
      const v = literal(w.valor);
      if (v === null) return noSimulado(`el ${donde} usa variables o expresiones («${w.texto}»), que no se simulan en el perfil`);
      if (w.letra === 'G') codigos.push(nombreG(v));
      else if (!LETRAS_IGNORADAS.has(w.letra)) valores.set(w.letra, v);
    }
    for (const c of codigos) {
      if (ADMITIDAS.has(c)) movimiento = c;
      else if (c === 'G390') incremental = false;
      else if (c === 'G391') incremental = true;
      else if (!IGNORADAS.has(c)) return noSimulado(`${c} del ${donde} no se simula dentro del perfil`);
    }
    const otras = [...valores.keys()].filter((l) => !['X', 'Z', 'U', 'W', 'I', 'K', 'R'].includes(l));
    if (otras.length > 0) return noSimulado(`la letra ${otras.join(', ')} del ${donde} no se simula dentro del perfil`);
    const conX = valores.has('X') || valores.has('U');
    const conZ = valores.has('Z') || valores.has('W');
    if (i === iP) { pConX = conX; pConZ = conZ; }
    if (conX || conZ) {
      const x = valores.has('X')
        ? (incremental ? pos.x + radioDe(valores.get('X')!, e) : radioDe(valores.get('X')!, e))
        : valores.has('U') ? pos.x + radioDe(valores.get('U')!, e) : pos.x;
      const z = valores.has('Z')
        ? (incremental ? pos.z + aMm(valores.get('Z')!, e) : aMm(valores.get('Z')!, e))
        : valores.has('W') ? pos.z + aMm(valores.get('W')!, e) : pos.z;
      const hasta: PuntoZX = { z, x };
      if (Math.hypot(hasta.z - pos.z, hasta.x - pos.x) >= EPS) {
        if (movimiento === null) return noSimulado(`el ${donde} mueve los ejes sin G00, G01, G02 ni G03 activa`);
        if (movimiento === 'G00' || movimiento === 'G01') {
          tramos.push({ tipo: 'recta', desde: pos, hasta, rapido: movimiento === 'G00' });
        } else {
          const sentido = movimiento === 'G02' ? 'horario' : 'antihorario';
          const conCentro = valores.has('I') || valores.has('K');
          if (!conCentro && !valores.has('R')) {
            return { ok: false, tipo: 'arcoIncoherente', detalle: `${codigo}: el arco del ${donde} no tiene centro (I, K) ni radio (R). No se dibuja el ciclo.`, arco: { motivo: 'sinCentroNiRadio', plano: 'ZX' }, rango: rangoDe(b) };
          }
          const r = calcularArco({
            desde: { x: pos.x, y: 0, z: pos.z }, hasta: { x, y: 0, z }, plano: 'ZX', sentido, convencion: CONVENCION_ARCO_HAAS_TORNO,
            // I va en radio y K en Z (pág. 364): solo se pasan a mm.
            ...(conCentro ? { centro: { i: aMm(valores.get('I') ?? 0, e), k: aMm(valores.get('K') ?? 0, e) } } : { radio: aMm(valores.get('R')!, e) }),
          }, tolerancia);
          if (!r.ok) {
            return { ok: false, tipo: 'arcoIncoherente', detalle: `${codigo}: el arco del ${donde} no es coherente (${r.motivo}). No se dibuja el ciclo.`, arco: { motivo: r.motivo === 'datosInsuficientes' ? 'circuloCompletoConR' : r.motivo, plano: 'ZX', tolerancia }, rango: rangoDe(b) };
          }
          tramos.push({ tipo: 'arco', desde: pos, hasta, centro: { z: r.centro.z, x: r.centro.x }, sentido, rapido: false });
        }
        pos = hasta;
      }
    }
    if (i === iP) tramosDeP = tramos.length;
  }
  if (tramos.length === 0) return invalido('el perfil entre P y Q no tiene ningún desplazamiento');
  return { ok: true, tramos, tramosDeP, pConX, pConZ, bloques: { desde: iP, hasta: iQ } };
}

// ---------------------------------------------------------------- geometría en el plano canónico (a, b)

interface PuntoAB { a: number; b: number }
type TramoAB =
  | { tipo: 'recta'; p: PuntoAB; q: PuntoAB }
  | { tipo: 'arco'; p: PuntoAB; q: PuntoAB; c: PuntoAB; antihorario: boolean };

/** Correspondencia entre (z, x) y (a, b): `aEs` es el eje de las pasadas; `sa` y `sb` son espejos (±1). */
interface Marco { aEs: 'z' | 'x'; sa: 1 | -1; sb: 1 | -1 }
const aAB = (m: Marco, q: PuntoZX): PuntoAB => (m.aEs === 'z' ? { a: m.sa * q.z, b: m.sb * q.x } : { a: m.sa * q.x, b: m.sb * q.z });
const deAB = (m: Marco, q: PuntoAB, y: number): Posicion => (m.aEs === 'z' ? { x: q.b / m.sb, y, z: q.a / m.sa } : { x: q.a / m.sa, y, z: q.b / m.sb });
/** Sentido en el plano (a, b) de un arco dado en ZX: el cambio de ejes (o un solo espejo) lo invierte. */
const conservaGiro = (m: Marco): boolean => (m.aEs === 'z' ? m.sa * m.sb > 0 : m.sa * m.sb < 0);

function aTramosAB(m: Marco, ts: readonly TramoZX[]): TramoAB[] {
  return ts.map((t) => {
    const p = aAB(m, t.desde);
    const q = aAB(m, t.hasta);
    if (t.tipo === 'recta') return { tipo: 'recta', p, q };
    const antihorarioZX = t.sentido === 'antihorario';
    return { tipo: 'arco', p, q, c: aAB(m, t.centro!), antihorario: conservaGiro(m) ? antihorarioZX : !antihorarioZX };
  });
}

const modulo = (v: number): number => ((v % DOS_PI) + DOS_PI) % DOS_PI;

/** Barrido (con signo, antihorario positivo) de un arco del plano (a, b). */
function barridoArco(t: Extract<TramoAB, { tipo: 'arco' }>): { a0: number; barrido: number; radio: number } {
  const a0 = Math.atan2(t.p.b - t.c.b, t.p.a - t.c.a);
  const a1 = Math.atan2(t.q.b - t.c.b, t.q.a - t.c.a);
  const radio = Math.hypot(t.p.a - t.c.a, t.p.b - t.c.b);
  const ccw = modulo(a1 - a0);
  return { a0, radio, barrido: t.antihorario ? (ccw < EPS ? DOS_PI : ccw) : -((modulo(a0 - a1) < EPS) ? DOS_PI : modulo(a0 - a1)) };
}
const puntoDelArco = (t: Extract<TramoAB, { tipo: 'arco' }>, f: number): PuntoAB => {
  const { a0, barrido, radio } = barridoArco(t);
  return { a: t.c.a + radio * Math.cos(a0 + f * barrido), b: t.c.b + radio * Math.sin(a0 + f * barrido) };
};

/** Puntos de muestra de la trayectoria, para comprobar que no cambia de dirección. */
function muestras(ts: readonly TramoAB[]): PuntoAB[] {
  const r: PuntoAB[] = [ts[0].p];
  for (const t of ts) {
    if (t.tipo === 'arco') for (let k = 1; k < 16; k++) r.push(puntoDelArco(t, k / 16));
    r.push(t.q);
  }
  return r;
}

/**
 * Primer punto de la trayectoria en que `b` supera `nivel`: ahí se detiene la pasada («cada pasada se detiene
 * antes de intersecar la trayectoria», pág. 392). Devuelve su `a`, o null si la trayectoria no llega a ese nivel.
 */
function primerCruce(ts: readonly TramoAB[], nivel: number): number | null {
  for (const t of ts) {
    if (t.p.b > nivel + EPS) return t.p.a;
    if (t.tipo === 'recta') {
      if (t.q.b > nivel + EPS) return t.p.a + ((nivel - t.p.b) / (t.q.b - t.p.b)) * (t.q.a - t.p.a);
      continue;
    }
    const { a0, barrido, radio } = barridoArco(t);
    const k = (nivel - t.c.b) / radio;
    if (Math.abs(k) > 1) continue;
    const t1 = Math.asin(k);
    const candidatos = [t1, Math.PI - t1].map((th) => {
      const d = barrido > 0 ? modulo(th - a0) : modulo(a0 - th);
      return d / Math.abs(barrido);
    }).filter((f) => f >= -EPS && f < 1 - 1e-7).sort((x, y) => x - y);
    for (const f of candidatos) {
      const antes = puntoDelArco(t, Math.min(1, f + 1e-6));
      if (antes.b > nivel + EPS) return t.c.a + radio * Math.cos(a0 + f * barrido);
    }
  }
  return null;
}

// ---------------------------------------------------------------- G71 y G72

type CodigoDesbaste = 'G71' | 'G72';
const PAG = { G71: { parametros: 391, tipos: 392, tipo2: 393, fin: 396 }, G72: { parametros: 393, tipos: 396, tipo2: 396, fin: 396 } } as const;

function expandirDesbaste(codigo: CodigoDesbaste, e: EstadoModal, p: Record<string, number>, programa: Programa, o?: OpcionesExpansor): ExpansionCiclo {
  const pag = PAG[codigo];
  if (e.plano !== 'ZX') {
    return sinExpandir(e, 'noSimulado', `El ciclo ${codigo} solo se simula en el plano G18 (ZX), que el manual exige (pág. ${pag.parametros}). No se dibuja.`);
  }
  const dudas = new Map<string, string>();
  const nota = (id: string, texto: string): void => { if (!dudas.has(id)) dudas.set(id, texto); };

  const lectura = leerPerfil(programa, e, p.P, p.Q, codigo, o?.toleranciaArco ?? TOLERANCIA_ARCO);
  if (!lectura.ok) return { ...sinExpandir(e, lectura.tipo, lectura.detalle), ...(lectura.arco ? { incidencias: [{ tipo: lectura.tipo, detalle: lectura.detalle, arco: lectura.arco, ...(lectura.rango ? { rango: lectura.rango } : {}) }] } : {}) };
  // Tras G71 o G72 el programa sigue en el bloque posterior a Q: los de P a Q solo los recorre G70 (ejemplo 10.4, págs. 571-572).
  const terminar = (x: ExpansionCiclo): ExpansionCiclo => ({ ...x, continuaTras: lectura.bloques.hasta });

  if ((p.I ?? 0) !== 0 || (p.K ?? 0) !== 0) {
    return terminar(noSimuladoPorDuda(e, 'D-054', `${codigo}: con I o K el manual dice que se hace una pasada adicional paralela a la trayectoria, pero no dice dónde acaban las pasadas de desbaste ni qué recorrido tiene esa pasada (pág. ${pag.tipo2})`));
  }
  if (lectura.pConX && lectura.pConZ) {
    return terminar(noSimuladoPorDuda(e, 'D-054', `${codigo}: el bloque P lleva X y Z, desbaste de tipo II (pág. ${pag.tipo2}); el manual solo dice que tras cada pasada la herramienta sigue la trayectoria y se retira paralelamente a X, sin dar el recorrido`));
  }

  const U = p.U ?? 0;
  const W = p.W ?? 0;
  const rapidoEnP = lectura.tramos[0]?.rapido === true && lectura.tramosDeP > 0;
  const marco: Marco = codigo === 'G71'
    ? { aEs: 'z', sa: W < 0 ? -1 : 1, sb: U < 0 ? -1 : 1 }
    : { aEs: 'x', sa: U < 0 ? -1 : 1, sb: W < 0 ? -1 : 1 };
  if ((codigo === 'G71' && W < 0) || (codigo === 'G72' && (U < 0 || W < 0))) {
    nota('D-047', `${codigo}: con ${codigo === 'G71' ? 'W' : 'U o W'} negativa el signo solo se ve en las figuras; se refleja el plano según el signo (pág. ${pag.tipos})`);
  }
  // Sobremedidas de acabado en el eje de las pasadas (a) y en el de profundidad (b): U en diámetro, W en Z.
  const sobreU = Math.abs(radioDe(U, e));
  const sobreW = Math.abs(aMm(W, e));
  const oa = codigo === 'G71' ? sobreW : sobreU;
  const ob = codigo === 'G71' ? sobreU : sobreW;

  let d = AJUSTE_286_MM;
  if (p.D === undefined) {
    nota('D-045', `${codigo} sin D usa el ajuste 286, profundidad de pasada de los ciclos G71 y G72 (0,100 pulgadas por defecto, pág. 534); en tu máquina el ajuste puede ser otro`);
  } else {
    d = aMm(p.D, e);
    if (d <= 0) return terminar(sinExpandir(e, 'cicloInvalido', `${codigo}: la profundidad de pasada D debe ser un radio positivo (pág. ${pag.parametros}).`));
  }
  if (codigo === 'G72') nota('D-046', 'G72: el tipo de desbaste se elige por el bloque P como en G71 (solo Z: tipo 1; X y Z: tipo 2) porque la frase del manual sobre el ajuste 33 está truncada (pág. 396)');

  // Trayectoria desplazada (sobremedidas) en el plano canónico; sin el bloque P, que es la aproximación.
  const desplaza = (q: PuntoZX): PuntoZX => (marco.aEs === 'z' ? { z: q.z + oa / marco.sa, x: q.x + ob / marco.sb } : { x: q.x + oa / marco.sa, z: q.z + ob / marco.sb });
  const perfilZX = lectura.tramos.slice(lectura.tramosDeP).map((t): TramoZX => ({
    ...t, desde: desplaza(t.desde), hasta: desplaza(t.hasta), ...(t.centro ? { centro: desplaza(t.centro) } : {}),
  }));
  if (perfilZX.length === 0) return terminar(sinExpandir(e, 'cicloInvalido', `${codigo}: tras el bloque P no hay ningún bloque de la trayectoria hasta Q.`));
  const perfil = aTramosAB(marco, perfilZX);
  const pts = muestras(perfil);
  for (let k = 1; k < pts.length; k++) {
    const sube = pts[k].a > pts[k - 1].a + 1e-7;
    const baja = pts[k].b < pts[k - 1].b - 1e-7;
    if (sube || baja) {
      return terminar(noSimuladoPorDuda(e, 'D-054', `${codigo}: la trayectoria cambia de dirección en ${sube ? (codigo === 'G71' ? 'Z' : 'X') : (codigo === 'G71' ? 'X' : 'Z')}, que el manual no admite en el tipo I (págs. ${pag.tipos}-${pag.tipo2}); no dice qué hace el CNC`));
    }
  }

  const S = aAB(marco, { z: e.posicion.z, x: e.posicion.x });
  const aDespeje = S.a + oa;
  const suelo = Math.min(...pts.map((q) => q.b));
  const niveles: number[] = [];
  for (let k = 1; S.b > suelo + EPS; k++) {
    const nivel = S.b - k * d;
    if (nivel <= suelo + EPS) { niveles.push(suelo); break; }
    niveles.push(nivel);
    if (niveles.length > MAX_PASADAS) return terminar(sinExpandir(e, 'noSimulado', `${codigo}: la profundidad de pasada D es tan pequeña que el ciclo tendría más de ${MAX_PASADAS} pasadas; no se dibuja.`));
  }

  const y = e.posicion.y;
  const P = (q: PuntoAB): Posicion => deAB(marco, q, y);
  const tr = new Trazado(e, codigo);
  const D054 = ['D-054'];
  const ultimo = perfil[perfil.length - 1].q;
  // Bajada a cada nivel por el plano de despeje: en G71, según el G del bloque P (pág. 392). La pasada, a avance.
  const bajadaAAvance = codigo === 'G71' && !rapidoEnP;
  for (const nivel of niveles) {
    const fin = Math.min(primerCruce(perfil, nivel) ?? ultimo.a, aDespeje);
    if (bajadaAAvance) tr.lineal(P({ a: aDespeje, b: nivel }), D054); else tr.rapido(P({ a: aDespeje, b: nivel }), D054);
    tr.lineal(P({ a: fin, b: nivel }));
    // Retirada de 45° (pág. 392) y rápido al plano de despeje; el valor de la retirada es el ajuste 287 (D-054).
    tr.rapido(P({ a: fin + d, b: nivel + d }), D054);
    tr.rapido(P({ a: aDespeje, b: nivel + d }), D054);
  }
  // Remate: la herramienta recorre la trayectoria desplazada al avance del ciclo (pág. 393).
  tr.rapido(P(perfil[0].p), D054);
  for (const [i, t] of perfil.entries()) {
    if (t.tipo === 'recta') tr.lineal(P(t.q));
    else tr.arco(P(t.q), P(t.c), perfilZX[i].sentido!);
  }
  // Vuelta a S (pág. 396): primero en b, después en a (el recorrido no está en el texto).
  tr.rapido(P({ a: ultimo.a, b: S.b }), D054);
  tr.rapido(P(S), D054);

  const incidencias = [...new Set([...tr.dudasUsadas, ...dudas.keys()])].sort().map((id) => lecturaPendiente(id, dudas.get(id) ?? TEXTO_DUDA[id](codigo, pag.parametros)));
  return { segmentos: tr.segmentos, incidencias, posicionFinal: e.posicion, continuaTras: lectura.bloques.hasta };
}

const TEXTO_DUDA: Record<string, (codigo: string, pag: number) => string> = {
  'D-054': (codigo) => `${codigo}: el manual no da el valor de la retirada de 45° (ajuste 287, pág. 534: «distancia entre la herramienta y el material»; se toma D), ni el recorrido en rápido hasta el plano de despeje, el acercamiento a la trayectoria del remate ni la vuelta a S`,
};

// ---------------------------------------------------------------- G70

function expandirG70(e: EstadoModal, p: Record<string, number>, programa: Programa, o?: OpcionesExpansor): ExpansionCiclo {
  const codigo = 'G70';
  if (e.plano !== 'ZX') {
    return sinExpandir(e, 'noSimulado', 'El ciclo G70 solo se simula en el plano G18 (ZX), que el manual exige (pág. 389). No se dibuja.');
  }
  const lectura = leerPerfil(programa, e, p.P, p.Q, codigo, o?.toleranciaArco ?? TOLERANCIA_ARCO);
  if (!lectura.ok) return { ...sinExpandir(e, lectura.tipo, lectura.detalle), ...(lectura.arco ? { incidencias: [{ tipo: lectura.tipo, detalle: lectura.detalle, arco: lectura.arco, ...(lectura.rango ? { rango: lectura.rango } : {}) }] } : {}) };
  const tr = new Trazado(e, codigo);
  const P = (q: PuntoZX): Posicion => ({ x: q.x, y: e.posicion.y, z: q.z });
  // Los bloques P a Q se ejecutan con sus movimientos (pág. 390): el bloque P parte de la posición de llamada.
  for (const t of lectura.tramos) {
    if (t.tipo === 'arco') tr.arco(P(t.hasta), P(t.centro!), t.sentido!);
    else if (t.rapido) tr.rapido(P(t.hasta));
    else tr.lineal(P(t.hasta));
  }
  // Tras el bloque Q, un G00 devuelve a la posición inicial guardada antes del G70 (pág. 390).
  tr.rapido(e.posicion);
  return { segmentos: tr.segmentos, incidencias: [], posicionFinal: e.posicion };
}

// ---------------------------------------------------------------- tabla

/** Expansores de los ciclos del torno Haas: G70, G71 y G72 (perfil, aquí) y los demás ciclos (`ciclos-fijos.ts`). */
export const expansores: Record<string, ExpansorCiclo> = {
  ...expansoresFijos,
  G70: (e, p, prog, _def, o) => expandirG70(e, p, prog, o),
  G71: (e, p, prog, _def, o) => expandirDesbaste('G71', e, p, prog, o),
  G72: (e, p, prog, _def, o) => expandirDesbaste('G72', e, p, prog, o),
};
