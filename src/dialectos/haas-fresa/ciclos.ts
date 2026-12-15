import { expandirCirculo } from './circulos';
import type { ExpansionCiclo, ExpansorCiclo, OpcionesExpansor } from '../../nucleo/ciclos-tipos';
import { retrocesoCiclo, type EstadoModal, type Posicion } from '../../nucleo/estado-modal';
import type { Incidencia, Segmento, TipoIncidencia } from '../../nucleo/trayectoria';

/*
 * Expansión de los ciclos de taladrado y macho de la fresa Haas (manual HAAS-FRESA, págs. 404-405 y 409-418 del PDF):
 * G73, G81, G82, G83, G84, G85, G86 y G89.
 *
 * Reglas comunes (págs. 461-463): Z es la cota del fondo y R el plano R, desde el que empieza el trabajo en avance. El
 * movimiento en X e Y entre agujeros es en rápido y lo hace el intérprete. Con G98 el eje Z vuelve al plano inicial (la
 * posición Z del bloque que define el ciclo) y con G99 al plano R, en rápido (págs. 421-422 y 463). Los ciclos solo se
 * simulan con G17: el manual describe el eje del taladro como Z.
 *
 * Contrato con el intérprete: `estado.posicion` es el agujero (X, Y) con la Z donde quedó la herramienta; `estado.ciclo`
 * lleva los parámetros tal como se programaron, el plano inicial en `partida` y el modo G90/G91 de cada letra en `modos`.
 * Las pausas (P), la parada del husillo y su inversión no mueven ningún eje: no generan tramo.
 *
 * Lo que el manual no describe (la figura de cada ciclo no se conserva en el texto) está en D-049, D-052, D-053 y D-056.
 */

const MM_POR_PULGADA = 25.4;
const EPS = 1e-9;
/** Picoteos como máximo por agujero: protege de un Q diminuto. */
const MAX_PICOTEOS = 10000;
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';

const aMm = (v: number, e: EstadoModal): number => (e.unidades === 'pulgadas' ? v * MM_POR_PULGADA : v);
const signo = (v: number): number => (v > 0 ? 1 : v < 0 ? -1 : 0);

/** Frase de cada duda de docs/DUDAS.md que usan estos ciclos, para el aviso de lectura pendiente. */
const LECTURAS: Readonly<Record<string, string>> = {
  'D-049': 'el manual no dice si al encender está activo G98 o G99; sin ninguno programado se vuelve al plano inicial (G98)',
  'D-052': 'la salida de G85, G86 y G89 solo está en figuras que no se conservan en el texto del manual (págs. 417-419); se toma avance en G85 y G89 y rápido en G86',
  'D-053': 'G73 con K y Q a la vez: el manual no aclara si K es una cantidad de profundidad o de pasadas ni cuánto retrocede entre picoteos (pág. 404)',
  'D-056': 'el manual no da el valor de los ajustes 22 y 52 (págs. 509 y 515), no describe la vuelta al picoteo ni, con G91, desde dónde se miden R y Z, ni el picoteo de G84 con Q',
};

const sinExpandir = (e: EstadoModal, tipo: TipoIncidencia, detalle: string): ExpansionCiclo => ({
  segmentos: [], incidencias: [{ tipo, detalle }], posicionFinal: e.posicion,
});

/** Acumula los tramos de un ciclo según el eje Z; omite los de longitud cero. */
class Trazado {
  readonly segmentos: Segmento[] = [];
  pos: Posicion;
  readonly dudasUsadas = new Set<string>();

  constructor(private readonly e: EstadoModal, private readonly codigo: string) {
    this.pos = e.posicion;
  }

  private agrega(tipo: 'rapido' | 'lineal', z: number, dudas: readonly string[]): void {
    if (Math.abs(z - this.pos.z) < EPS) return;
    for (const id of dudas) this.dudasUsadas.add(id);
    const hasta = { ...this.pos, z };
    this.segmentos.push({
      tipo, desde: this.pos, hasta, herramienta: this.e.herramienta, indiceBloque: -1, deCiclo: this.codigo,
      ...(dudas.length > 0 ? { idsDuda: [...new Set(dudas)] } : {}),
    });
    this.pos = hasta;
  }

  rapido(z: number, ...dudas: readonly string[]): void { this.agrega('rapido', z, dudas); }
  lineal(z: number, ...dudas: readonly string[]): void { this.agrega('lineal', z, dudas); }

  resultado(p: Record<string, number>, incluyeS = false, extra: Incidencia[] = []): ExpansionCiclo {
    const avisos: Incidencia[] = [...this.dudasUsadas].sort().map((id) => ({
      tipo: 'pendienteValidar', idDuda: id, detalle: `${LECTURAS[id]} (${id}). ${PENDIENTE}`,
    }));
    // F (y S en G84) son letras del ciclo, no palabras de estado: el CNC los deja activos al acabar.
    const palabrasFinales = [
      ...(p.F !== undefined ? [{ letra: 'F', valor: p.F }] : []),
      ...(incluyeS && p.S !== undefined ? [{ letra: 'S', valor: p.S }] : []),
    ];
    return { segmentos: this.segmentos, incidencias: [...extra, ...avisos], posicionFinal: this.pos, ...(palabrasFinales.length > 0 ? { palabrasFinales } : {}) };
  }
}

/** Planos del ciclo, en mm: el de partida, el R, el fondo y adónde se vuelve al terminar cada agujero. */
interface Marco {
  partida: number;
  ref: number;
  fondo: number;
  retroceso: number;
  /** Dudas que afectan a todos los tramos (R o Z incrementales con G91: D-056). */
  dudas: string[];
  /** Duda del retroceso (G98 o G99 sin programar: D-049). */
  dudaRetroceso: string[];
}

function marco(e: EstadoModal, p: Record<string, number>): Marco {
  const partida = e.ciclo?.partida ?? e.posicion.z;
  const modo = (l: string): 'absolutas' | 'incrementales' => e.ciclo?.modos?.[l] ?? e.cotas;
  const dudas: string[] = [];
  // Con G91 el manual no dice desde dónde se miden R y Z (D-056): R desde el plano inicial y Z desde R.
  const incR = modo('R') === 'incrementales';
  const incZ = modo('Z') === 'incrementales';
  if (incR || incZ) dudas.push('D-056');
  const ref = incR ? partida + aMm(p.R, e) : aMm(p.R, e);
  const fondo = incZ ? ref + aMm(p.Z, e) : aMm(p.Z, e);
  const g = retrocesoCiclo(e);
  return { partida, ref, fondo, retroceso: g === 'G99' ? ref : partida, dudas, dudaRetroceso: g === null ? ['D-049'] : [] };
}

/** Ajuste numérico de máquina (22 o 52) en mm; sin valor, 0 (el manual no da ninguno). */
function ajuste(o: OpcionesExpansor | undefined, clave: 'ajuste22' | 'ajuste52', e: EstadoModal): number {
  const v = Number(o?.config?.[clave]);
  return Number.isFinite(v) && v > 0 ? aMm(v, e) : 0;
}

const SOLO_G17 = (e: EstadoModal, codigo: string): ExpansionCiclo | null =>
  e.plano === 'XY' ? null
    : sinExpandir(e, 'noSimulado', `El ciclo ${codigo} solo se simula con el plano G17: el manual describe el eje del taladro como Z (págs. 404-418). No se dibuja.`);

// ---------------------------------------------------------------- G81, G82, G85, G86, G89

/** G81 y G82 (págs. 410 y 412): rápido a R, avance al fondo, pausa P y retroceso en rápido. */
function expandirTaladro(codigo: 'G81' | 'G82', e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  const m = marco(e, p);
  const t = new Trazado(e, codigo);
  t.rapido(m.ref, ...m.dudas);
  t.lineal(m.fondo, ...m.dudas);
  t.rapido(m.retroceso, ...m.dudas, ...m.dudaRetroceso);
  return t.resultado(p);
}

/** G85 y G89 (págs. 417 y 419): avance al fondo y avance de vuelta a R; de ahí al plano inicial en rápido con G98 (D-052). */
function expandirRetornoEnAvance(codigo: 'G85' | 'G89', e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  const m = marco(e, p);
  const t = new Trazado(e, codigo);
  t.rapido(m.ref, ...m.dudas);
  t.lineal(m.fondo, ...m.dudas);
  t.lineal(m.ref, 'D-052', ...m.dudas);
  t.rapido(m.retroceso, ...m.dudas, ...m.dudaRetroceso);
  return t.resultado(p);
}

/** G86 (pág. 418): avance al fondo, el husillo se detiene y la herramienta se retira en rápido (D-052). */
function expandirG86(e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  const m = marco(e, p);
  const t = new Trazado(e, 'G86');
  t.rapido(m.ref, ...m.dudas);
  t.lineal(m.fondo, ...m.dudas);
  t.rapido(m.retroceso, 'D-052', ...m.dudas, ...m.dudaRetroceso);
  return t.resultado(p);
}

// ---------------------------------------------------------------- G83 y G73

/**
 * Cotas del fondo de cada picoteo, desde R (págs. 404 y 413): con Q, picoteos iguales; con I, J y K, el primero I,
 * cada uno J menos y nunca menos de K (I, J, K y Q son siempre positivos). Devuelve el error si los datos no valen.
 */
function picoteos(codigo: string, e: EstadoModal, p: Record<string, number>, m: Marco): number[] | ExpansionCiclo {
  const sentido = signo(m.fondo - m.ref);
  const total = Math.abs(m.fondo - m.ref);
  if (total <= EPS) return [];
  const invalido = (que: string): ExpansionCiclo => sinExpandir(e, 'cicloInvalido', `En ${codigo}, ${que}. No se dibuja el ciclo.`);
  const usaIJK = p.I !== undefined || p.J !== undefined || p.K !== undefined;
  const cotas: number[] = [];
  let hecho = 0;
  if (p.Q !== undefined && (p.I !== undefined || p.J !== undefined)) {
    return invalido('no se debe programar Q con I, J y K (pág. 413)');
  }
  if (p.Q !== undefined && !usaIJK) {
    const q = aMm(p.Q, e);
    if (!(q > EPS)) return invalido(`Q debe ser positivo (págs. 404 y 413); se programó Q${p.Q}`);
    if (total / q > MAX_PICOTEOS) return invalido(`con Q${p.Q} haría más de ${MAX_PICOTEOS} picoteos`);
    while (hecho < total - EPS) {
      hecho = Math.min(hecho + q, total);
      cotas.push(m.ref + sentido * hecho);
    }
    return cotas;
  }
  if (p.I === undefined) return sinExpandir(e, 'cicloIncompleto', `Al ciclo ${codigo} le falta Q, o I (con J y K) para dar la profundidad de picoteo (págs. 404 y 413). No se dibuja el ciclo.`);
  const I = aMm(p.I, e);
  const J = p.J === undefined ? 0 : aMm(p.J, e);
  if (!(I > EPS) || J < 0 || (p.K !== undefined && p.K <= 0)) return invalido('I, J y K deben ser positivos (págs. 404 y 413)');
  if (J > EPS && p.K === undefined) return sinExpandir(e, 'cicloIncompleto', `Con I y J, al ciclo ${codigo} le falta K, la profundidad mínima de picoteo (págs. 404 y 413). No se dibuja el ciclo.`);
  const K = p.K === undefined ? I : aMm(p.K, e);
  for (let n = 0; hecho < total - EPS; n++) {
    if (n >= MAX_PICOTEOS) return invalido(`haría más de ${MAX_PICOTEOS} picoteos`);
    hecho = Math.min(hecho + Math.max(I - n * J, K), total);
    cotas.push(m.ref + sentido * hecho);
  }
  return cotas;
}

/**
 * G83 (págs. 413-414 y 515): tras cada picoteo retrocede en rápido hasta R, o hasta el ajuste 52 por encima de R, y
 * vuelve en rápido a la profundidad anterior (más el ajuste 22 por encima, figura F7.28) antes de seguir en avance.
 * Tras el último, pausa P y retroceso al plano inicial (G98) o a R (G99).
 */
function expandirG83(e: EstadoModal, p: Record<string, number>, o?: OpcionesExpansor): ExpansionCiclo {
  const m = marco(e, p);
  const cotas = picoteos('G83', e, p, m);
  if (!Array.isArray(cotas)) return cotas;
  const sentido = signo(m.fondo - m.ref);
  const s52 = ajuste(o, 'ajuste52', e);
  const s22 = ajuste(o, 'ajuste22', e);
  const t = new Trazado(e, 'G83');
  t.rapido(m.ref, ...m.dudas);
  const alto = m.ref - sentido * s52;
  cotas.forEach((z, k) => {
    if (k > 0) {
      const previa = cotas[k - 1];
      t.rapido(alto, 'D-056', ...m.dudas);
      const entrada = previa - sentido * s22;
      t.rapido((entrada - alto) * sentido < 0 ? alto : entrada, 'D-056', ...m.dudas);
    }
    t.lineal(z, ...m.dudas);
  });
  if (cotas.length === 0) t.lineal(m.fondo, ...m.dudas);
  t.rapido(m.retroceso, ...m.dudas, ...m.dudaRetroceso);
  return t.resultado(p);
}

/**
 * G73 (págs. 404-405 y 509): picoteos como los de G83, pero entre ellos la herramienta solo sube la distancia del
 * ajuste 22 para romper la viruta; vuelve a R una vez completados todos (solo Q) o los de K (K y Q: D-053, no se dibuja).
 */
function expandirG73(e: EstadoModal, p: Record<string, number>, o?: OpcionesExpansor): ExpansionCiclo {
  if (p.K !== undefined && p.Q !== undefined && p.I === undefined) {
    return {
      segmentos: [], posicionFinal: e.posicion,
      incidencias: [{ tipo: 'pendienteValidar', idDuda: 'D-053', detalle: `G73 con K y Q: no se dibuja. ${LECTURAS['D-053']} (D-053). ${PENDIENTE}` }],
    };
  }
  const m = marco(e, p);
  const cotas = picoteos('G73', e, p, m);
  if (!Array.isArray(cotas)) return cotas;
  const sentido = signo(m.fondo - m.ref);
  const s22 = ajuste(o, 'ajuste22', e);
  const t = new Trazado(e, 'G73');
  t.rapido(m.ref, ...m.dudas);
  cotas.forEach((z, k) => {
    if (k > 0) {
      const sube = cotas[k - 1] - sentido * s22;
      t.rapido((sube - m.ref) * sentido < 0 ? m.ref : sube, 'D-056', ...m.dudas);
    }
    t.lineal(z, ...m.dudas);
  });
  if (cotas.length === 0) t.lineal(m.fondo, ...m.dudas);
  t.rapido(m.retroceso, ...m.dudas, ...m.dudaRetroceso);
  return t.resultado(p);
}

// ---------------------------------------------------------------- G84

/**
 * G84 (pág. 416): avance hasta el fondo, inversión del husillo y retorno en avance hasta R (J > 1 acelera el
 * retroceso, ajuste 130, y no cambia la geometría); con G98, rápido hasta el plano inicial. Con Q el manual solo
 * dice que es la profundidad de picoteo: no se simula el picoteo (D-056). El husillo lo arranca y detiene el ciclo.
 */
function expandirG84(e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  const m = marco(e, p);
  const t = new Trazado(e, 'G84');
  t.rapido(m.ref, ...m.dudas);
  t.lineal(m.fondo, ...m.dudas);
  t.lineal(m.ref, ...m.dudas);
  t.rapido(m.retroceso, ...m.dudas, ...m.dudaRetroceso);
  if (p.Q !== undefined) t.dudasUsadas.add('D-056');
  return t.resultado(p, true);
}

// ---------------------------------------------------------------- tabla

const conPlano = (codigo: string, f: (e: EstadoModal, p: Record<string, number>, o?: OpcionesExpansor) => ExpansionCiclo): ExpansorCiclo =>
  (e, p, _programa, _def, o) => SOLO_G17(e, codigo) ?? f(e, p, o);

/** Expansores de los ciclos de taladrado y macho de la fresa Haas. */
export const expansores: Record<string, ExpansorCiclo> = {
  G73: conPlano('G73', expandirG73),
  G81: conPlano('G81', (e, p) => expandirTaladro('G81', e, p)),
  G82: conPlano('G82', (e, p) => expandirTaladro('G82', e, p)),
  G83: conPlano('G83', expandirG83),
  G84: conPlano('G84', (e, p) => expandirG84(e, p)),
  G85: conPlano('G85', (e, p) => expandirRetornoEnAvance('G85', e, p)),
  G86: conPlano('G86', (e, p) => expandirG86(e, p)),
  G89: conPlano('G89', (e, p) => expandirRetornoEnAvance('G89', e, p)),
  // Cajeras circulares (pág. 368): no modales, siempre en XY; su propio expansor revisa el plano.
  G12: (e, p, _programa, _def, o) => expandirCirculo('G12', e, p, o),
  G13: (e, p, _programa, _def, o) => expandirCirculo('G13', e, p, o),
};
