import type { ExpansionCiclo, ExpansorCiclo } from '../../nucleo/ciclos-tipos';
import { expandirCajera, planosDeCajera } from './cajeras';
import { ejeLongitudinal, retrocesoCiclo, type EstadoModal, type Posicion } from '../../nucleo/estado-modal';
import type { Incidencia, Segmento, TipoIncidencia } from '../../nucleo/trayectoria';

/*
 * Expansión de los ciclos de taladrado y macho del Fagor 8055M (manual de programación, cap. 9):
 * G81, G82, G83, G69, G84, G85, G86 y G89.
 *
 * Todos siguen el funcionamiento general de la pág. 150: rápido del eje longitudinal desde el
 * plano de partida hasta el de referencia, mecanizado y retroceso hasta el plano de partida (G98)
 * o el de referencia (G99). El eje longitudinal es el perpendicular al plano activo (págs. 143 y 151).
 *
 * Contrato con el intérprete (Tarea 3.2): `estado.posicion` es el punto alcanzado (el eje
 * longitudinal sigue donde estaba), `parametros` son los del ciclo activo sin las letras de los
 * ejes del plano de trabajo, el plano de partida es `estado.ciclo.partida` y G98/G99 se leen con
 * `retrocesoCiclo`. Las esperas (K) no mueven ningún eje: el modelo de trayectoria no tiene
 * tramos temporizados, así que no generan tramo.
 */

const MM_POR_PULGADA = 25.4;
const EPS = 1e-9;
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';

const aMm = (v: number, e: EstadoModal): number => (e.unidades === 'pulgadas' ? v * MM_POR_PULGADA : v);
const LETRA: Readonly<Record<keyof Posicion, string>> = { x: 'X', y: 'Y', z: 'Z' };
const signo = (v: number): number => (v > 0 ? 1 : v < 0 ? -1 : 0);

/** Frase de cada duda de docs/DUDAS.md que usan estos ciclos, para el aviso de lectura pendiente. */
const LECTURAS: Readonly<Record<string, string>> = {
  'D-030': 'G83 se aproxima en rápido a 1 mm del paso anterior; el manual lo hace depender de INPOSW1 e INPOSW2 (pág. 166)',
  'D-031': 'G69 no baja de L con R distinto de 1 y recorta el último paso; el manual no dice qué hace al llegar a L (pág. 154)',
  'D-033': 'G86 solo separa la cuchilla (D y E) con G17; con otro plano el manual no dice a qué ejes se refieren (pág. 176)',
  'D-035': 'G84 sin R se toma como roscado normal (R0); el manual no dice qué tipo se asume (pág. 169)',
  'D-037': 'G69: D se mide desde la referencia hacia el fondo, I incremental parte de la superficie y los retrocesos H y la aproximación C se toman como se explica en DUDAS.md (págs. 153-155)',
  'D-038': 'G84 con desalojo: el manual no dice cómo vuelve el eje a la profundidad anterior tras el retroceso H (pág. 169)',
};

const sinExpandir = (e: EstadoModal, tipo: TipoIncidencia, detalle: string): ExpansionCiclo => ({
  segmentos: [], incidencias: [{ tipo, detalle }], posicionFinal: e.posicion,
});

/** Acumula los tramos de un ciclo desde la posición de partida; omite los de longitud cero. */
class Trazado {
  readonly segmentos: Segmento[] = [];
  pos: Posicion;
  readonly dudasUsadas = new Set<string>();

  constructor(private readonly e: EstadoModal, private readonly codigo: string, readonly eje: keyof Posicion) {
    this.pos = e.posicion;
  }

  private agrega(tipo: 'rapido' | 'lineal', hasta: Posicion, dudas: readonly string[]): void {
    const { x, y, z } = this.pos;
    if (Math.abs(hasta.x - x) < EPS && Math.abs(hasta.y - y) < EPS && Math.abs(hasta.z - z) < EPS) return;
    for (const id of dudas) this.dudasUsadas.add(id);
    this.segmentos.push({
      tipo, desde: this.pos, hasta, herramienta: this.e.herramienta, indiceBloque: -1, deCiclo: this.codigo,
      ...(dudas.length > 0 ? { idsDuda: [...dudas] } : {}),
    });
    this.pos = hasta;
  }

  /** Movimiento según el eje longitudinal hasta la cota `v`. */
  rapido(v: number, ...dudas: string[]): void { this.agrega('rapido', { ...this.pos, [this.eje]: v }, dudas); }
  lineal(v: number, ...dudas: string[]): void { this.agrega('lineal', { ...this.pos, [this.eje]: v }, dudas); }
  /** Movimiento en el plano de trabajo (G86): `d` es el desplazamiento relativo. */
  planoRapido(d: Partial<Posicion>, ...dudas: string[]): void { this.agrega('rapido', this.desplazada(d), dudas); }
  planoLineal(d: Partial<Posicion>, ...dudas: string[]): void { this.agrega('lineal', this.desplazada(d), dudas); }
  private desplazada(d: Partial<Posicion>): Posicion {
    return { x: this.pos.x + (d.x ?? 0), y: this.pos.y + (d.y ?? 0), z: this.pos.z + (d.z ?? 0) };
  }

  resultado(extra: Incidencia[] = []): ExpansionCiclo {
    const avisos: Incidencia[] = [...this.dudasUsadas].sort().map((id) => ({
      tipo: 'pendienteValidar', idDuda: id, detalle: `${LECTURAS[id]} (${id}). ${PENDIENTE}`,
    }));
    return { segmentos: this.segmentos, incidencias: [...extra, ...avisos], posicionFinal: this.pos };
  }
}

/** Cotas comunes de un ciclo: plano de partida, de referencia y adónde se retrocede al final. */
interface Marco {
  eje: keyof Posicion;
  partida: number;
  ref: number;
  /** Cota del plano de retroceso (G98: partida, G99: referencia). */
  retroceso: number;
  /** Pasa la profundidad I a mm y, si se programó en incremental, la suma a `base`. */
  cota: (v: number, base: number) => number;
  /** La profundidad I se programó en incremental. */
  incrementalI: boolean;
}

const MODO_NO_VALIDO = 'No se dibuja el ciclo.';

/** `v` es un entero dentro del rango que da el manual. */
const entero = (v: number, min: number, max: number): boolean => Number.isInteger(v) && v >= min && v <= max;

function marco(e: EstadoModal, p: Record<string, number>): Marco {
  const eje = ejeLongitudinal(e);
  const partida = e.ciclo?.partida ?? e.posicion[eje];
  // Cada cota usa el modo G90/G91 con el que se programó (págs. 146 y 147).
  const modo = (l: string): 'absolutas' | 'incrementales' => e.ciclo?.modos?.[l] ?? e.cotas;
  const incrementalI = modo('I') === 'incrementales';
  const cota = (v: number, base: number): number => (incrementalI ? base + aMm(v, e) : aMm(v, e));
  const z = p[LETRA[eje]];
  // Sin plano de referencia programado, es la posición de la herramienta (pág. 150).
  const ref = z === undefined ? e.posicion[eje]
    : modo(LETRA[eje]) === 'incrementales' ? partida + aMm(z, e) : aMm(z, e);
  const g = retrocesoCiclo(e);
  // Pág. 150: G98 → plano de partida, G99 → plano de referencia. G98 es el estado por defecto (apéndice A, pág. 438).
  return { eje, partida, ref, retroceso: g === 'G99' ? ref : partida, cota, incrementalI };
}

// ---------------------------------------------------------------- G81, G82, G85, G86, G89

/** G81, G82 (págs. 159 y 162): rápido a la referencia, avance al fondo, espera K y retroceso en rápido. */
function expandirTaladro(codigo: 'G81' | 'G82', e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  if (p.I === undefined) return sinExpandir(e, 'cicloIncompleto', `Al ciclo ${codigo} le falta I.`);
  const m = marco(e, p);
  const t = new Trazado(e, codigo, m.eje);
  t.rapido(m.ref);
  t.lineal(m.cota(p.I, m.ref));
  // Espera K: sin movimiento.
  t.rapido(m.retroceso);
  return t.resultado();
}

/** G85 y G89 (págs. 174 y 191): el retroceso hasta la referencia es en avance de trabajo; de ahí a la partida, en rápido (G98). */
function expandirRetornoEnAvance(codigo: 'G85' | 'G89', e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  if (p.I === undefined) return sinExpandir(e, 'cicloIncompleto', `Al ciclo ${codigo} le falta I.`);
  const m = marco(e, p);
  const t = new Trazado(e, codigo, m.eje);
  t.rapido(m.ref);
  t.lineal(m.cota(p.I, m.ref));
  t.lineal(m.ref);
  t.rapido(m.retroceso);
  return t.resultado();
}

/**
 * G86 (pág. 177): como G81, pero con Q la cuchilla se separa de la pared (D según X, E según Y) en avance
 * lento antes de retirar en rápido, y después se deshace la separación en rápido (pasos 5 a 8).
 */
function expandirG86(e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  if (p.I === undefined) return sinExpandir(e, 'cicloIncompleto', 'Al ciclo G86 le falta I.');
  const m = marco(e, p);
  const t = new Trazado(e, 'G86', m.eje);
  t.rapido(m.ref);
  t.lineal(m.cota(p.I, m.ref));
  // Espera K y orientación del cabezal (Q): sin movimiento.
  const d = p.D === undefined ? 0 : aMm(p.D, e);
  const ee = p.E === undefined ? 0 : aMm(p.E, e);
  // Para separar la cuchilla hay que programar Q además de D o E (pág. 176).
  const separa = p.Q !== undefined && (d !== 0 || ee !== 0);
  if (separa && e.plano === 'XY') {
    t.planoLineal({ x: d, y: ee });
    t.rapido(m.retroceso);
    t.planoRapido({ x: -d, y: -ee });
  } else {
    // Con otro plano el manual no dice a qué ejes se refieren D y E (D-033): se retira sin separar.
    t.rapido(m.retroceso, ...(separa ? ['D-033'] : []));
  }
  return t.resultado();
}

// ---------------------------------------------------------------- G83

/**
 * G83 (pág. 166): J pasos de profundidad I desde la referencia. Entre pasos retrocede en rápido hasta la
 * referencia y se aproxima en rápido hasta 1 mm del paso anterior (según INPOSW1 e INPOSW2: D-030).
 */
function expandirG83(e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  if (p.I === undefined || p.J === undefined) return sinExpandir(e, 'cicloIncompleto', 'Al ciclo G83 le falta I o J.');
  const m = marco(e, p);
  if (!entero(p.J, 1, 9999)) return sinExpandir(e, 'cicloInvalido', `En G83, J debe ser un entero entre 1 y 9999 (pág. 165); se programó J${p.J}. ${MODO_NO_VALIDO}`);
  const paso = aMm(p.I, e);
  if (Math.abs(paso) <= EPS) return sinExpandir(e, 'cicloInvalido', `En G83, I no puede valer 0: el paso de taladrado sería nulo (pág. 165). ${MODO_NO_VALIDO}`);
  const pasos = p.J;
  const t = new Trazado(e, 'G83', m.eje);
  t.rapido(m.ref);
  for (let k = 1; k <= pasos; k++) {
    if (k > 1) {
      const previa = m.ref + (k - 1) * paso;
      t.rapido(m.ref);
      // Hasta 1 mm del paso anterior, sin pasar del plano de referencia.
      const cerca = previa - signo(paso);
      t.rapido((cerca - m.ref) * signo(paso) < 0 ? m.ref : cerca, 'D-030');
    }
    t.lineal(m.ref + k * paso, ...(k > 1 ? ['D-030'] : []));
  }
  t.rapido(m.retroceso);
  return t.resultado();
}

// ---------------------------------------------------------------- G69

/**
 * G69 (págs. 153-155). Pasos B, R·B, R·(R·B)... sin bajar de L; el primero mide B + D desde la referencia. Tras
 * cada paso retrocede H (o a la cota H si J0) y cada J pasos hasta la referencia; luego se aproxima en rápido
 * hasta C del paso anterior. Lo que el manual no resuelve va en D-031 y D-037.
 */
function expandirG69(e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  if (p.I === undefined || p.B === undefined) return sinExpandir(e, 'cicloIncompleto', 'Al ciclo G69 le falta I o B.');
  if (p.C === 0) return sinExpandir(e, 'cicloInvalido', 'En G69, C no puede valer 0: el CNC da error (pág. 153). No se dibuja el ciclo.');
  if (p.J !== undefined && !entero(p.J, 0, 9999)) return sinExpandir(e, 'cicloInvalido', `En G69, J debe ser un entero entre 0 y 9999 (pág. 154); se programó J${p.J}. ${MODO_NO_VALIDO}`);
  // Pág. 153: B a 0 da error en el CNC; un valor que redondea a 0 (a 5 decimales) lo es también.
  if (Math.abs(p.B) < 5e-6) return sinExpandir(e, 'cicloInvalido', `En G69, B no puede valer 0: el CNC da error (pág. 153). ${MODO_NO_VALIDO}`);
  const m = marco(e, p);
  const t = new Trazado(e, 'G69', m.eje);
  const incremental = m.incrementalI;
  const sentido = signo(incremental ? p.I : aMm(p.I, e) - m.ref) || -1;
  const d = p.D === undefined ? 0 : aMm(Math.abs(p.D), e);
  const superficie = m.ref + sentido * d;
  const fondo = incremental ? superficie + aMm(p.I, e) : aMm(p.I, e);
  const total = (fondo - superficie) * sentido;
  const B = aMm(Math.abs(p.B), e);
  const C = aMm(p.C === undefined ? 1 : Math.abs(p.C), e);
  const R = p.R === undefined || p.R === 0 ? 1 : p.R;
  const L = p.L === undefined || p.L === 0 ? 1 : aMm(Math.abs(p.L), e);
  const J = p.J === undefined ? 0 : p.J;
  const H = p.H === undefined || p.H === 0 ? null : p.H;

  t.rapido(m.ref);
  let hecho = Math.min(B, total);
  let paso = B;
  let limitado = false;
  t.lineal(superficie + sentido * hecho, 'D-037');
  // Espera K: sin movimiento.
  let n = 1;
  while (hecho < total - EPS) {
    // Defensa: un paso nulo no avanzaría nunca.
    if (paso <= EPS) return sinExpandir(e, 'cicloInvalido', `En G69 el paso de taladrado no puede ser 0 (pág. 153). ${MODO_NO_VALIDO}`);
    // Retroceso tras el paso n (pág. 154).
    let alto: number;
    if (H === null || (J !== 0 && n % J === 0)) alto = m.ref;
    else if (J === 0) alto = aMm(H, e);
    else alto = superficie + sentido * hecho - sentido * aMm(Math.abs(H), e);
    if ((alto - m.ref) * sentido < 0) alto = m.ref;
    t.rapido(alto, 'D-037');
    const previa = superficie + sentido * hecho;
    const cerca = previa - sentido * C;
    if ((cerca - alto) * sentido > EPS) t.rapido(cerca, 'D-037');
    // Siguiente paso: R veces el anterior, sin bajar de L (si R ≠ 1; D-031).
    if (R !== 1) {
      const reducido = paso * R;
      if (reducido < L) limitado = true;
      paso = Math.max(reducido, L);
    }
    hecho = Math.min(hecho + paso, total);
    t.lineal(superficie + sentido * hecho, 'D-037', ...(limitado ? ['D-031'] : []));
    n++;
  }
  t.rapido(m.retroceso);
  return t.resultado();
}

// ---------------------------------------------------------------- G84

/**
 * G84 (pág. 170): avance hasta el fondo, espera K, inversión del giro y retroceso en avance hasta la
 * referencia; con G98, rápido hasta el plano de partida. Con R1, B y H hay desalojo de viruta: pasadas de B con
 * retroceso H (sin H, hasta la referencia); la espera K solo se aplica al final (pág. 168).
 */
function expandirG84(e: EstadoModal, p: Record<string, number>): ExpansionCiclo {
  if (p.I === undefined) return sinExpandir(e, 'cicloIncompleto', 'Al ciclo G84 le falta I.');
  if (p.R === 1 && p.B !== undefined && Math.abs(p.B) <= EPS) return sinExpandir(e, 'cicloInvalido', `En G84, B no puede valer 0: el CNC da error (pág. 169). ${MODO_NO_VALIDO}`);
  const m = marco(e, p);
  const t = new Trazado(e, 'G84', m.eje);
  // El avance de retroceso (J, pág. 169) no se simula: solo se conserva la geometría.
  const avisoJ: Incidencia[] = p.J !== undefined && p.J !== 1
    ? [{ tipo: 'noSimulado', detalle: `En G84, J${p.J} fija el avance de retroceso en J veces el de roscado (pág. 169); la velocidad de retroceso no se simula, solo la geometría.` }]
    : [];
  const fondo = m.cota(p.I, m.ref);
  const sentido = signo(fondo - m.ref);
  // Sin R, el manual no dice el tipo de roscado: se toma R0 (D-035). El desalojo solo existe con R1 (pág. 169).
  const dudaTipo = p.R === undefined ? ['D-035'] : [];
  const desalojo = p.R === 1 && p.B !== undefined && sentido !== 0;
  t.rapido(m.ref);
  if (!desalojo) {
    t.lineal(fondo, ...dudaTipo);
  } else {
    const B = aMm(Math.abs(p.B as number), e);
    const H = p.H === undefined || p.H === 0 ? null : aMm(Math.abs(p.H), e);
    const total = Math.abs(fondo - m.ref);
    let hecho = Math.min(B, total);
    t.lineal(m.ref + sentido * hecho);
    while (hecho < total - EPS) {
      const actual = m.ref + sentido * hecho;
      let alto = H === null ? m.ref : actual - sentido * H;
      if ((alto - m.ref) * sentido < 0) alto = m.ref;
      // El retroceso es en avance (todo el ciclo va al 100 % de F, pág. 170); la vuelta no está descrita (D-038).
      t.lineal(alto, 'D-038');
      t.lineal(actual, 'D-038');
      hecho = Math.min(hecho + B, total);
      t.lineal(m.ref + sentido * hecho, 'D-038');
    }
  }
  // Espera K, inversión del giro y retroceso en avance hasta la referencia.
  t.lineal(m.ref, ...dudaTipo);
  t.rapido(m.retroceso);
  return t.resultado(avisoJ);
}

// ---------------------------------------------------------------- tabla

/** Expansores de los ciclos de taladrado y macho del 8055M. */
export const expansores: Record<string, ExpansorCiclo> = {
  G81: (e, p) => expandirTaladro('G81', e, p),
  G82: (e, p) => expandirTaladro('G82', e, p),
  G83: (e, p) => expandirG83(e, p),
  G69: (e, p) => expandirG69(e, p),
  G84: (e, p) => expandirG84(e, p),
  G85: (e, p) => expandirRetornoEnAvance('G85', e, p),
  G86: (e, p) => expandirG86(e, p),
  G89: (e, p) => expandirRetornoEnAvance('G89', e, p),
  // Cajeras (págs. 178-189): el diámetro de la fresa sale de la tabla de herramientas del alumno.
  G87: (e, p, _programa, _def, o) => expandirCajera('G87', e, p, o),
  G88: (e, p, _programa, _def, o) => expandirCajera('G88', e, p, o),
};

// ---------------------------------------------------------------- coherencia de los planos

/** Ciclos cuya I es la profundidad total (G83 usa I como paso de cada pasada; las cajeras G87 y G88, la profundidad de la cajera). */
const CON_PROFUNDIDAD_TOTAL: ReadonlySet<string> = new Set(['G81', 'G82', 'G84', 'G85', 'G86', 'G89', 'G69', 'G87', 'G88']);

/** Los tres planos de un ciclo, en mm y en cotas absolutas del eje longitudinal. */
export interface PlanosDeCiclo {
  /** Letra del eje longitudinal (Z con G17). */
  letra: string;
  partida: number;
  referencia: number;
  profundidad: number;
}

/**
 * Plano de partida, de referencia y profundidad de un ciclo ya definido (pág. 150), con el modo G90/G91 con el
 * que se programó cada cota. Undefined si el ciclo no tiene profundidad total o si falta el plano de referencia
 * o la profundidad: sin Z el plano de referencia es la posición de la herramienta y no se compara.
 */
export function planosDeCiclo(codigo: string, e: EstadoModal, p: Record<string, number>): PlanosDeCiclo | undefined {
  if (!CON_PROFUNDIDAD_TOTAL.has(codigo) || p.I === undefined) return undefined;
  const eje = ejeLongitudinal(e);
  if (p[LETRA[eje]] === undefined) return undefined;
  if (codigo === 'G87' || codigo === 'G88') {
    // Cajeras: I incremental parte del plano de partida en G87 (pág. 179) y del de referencia en G88 (pág. 184).
    const c = planosDeCajera(codigo, e, p);
    return { letra: LETRA[eje], partida: c.partida, referencia: c.ref, profundidad: c.fondo };
  }
  const m = marco(e, p);
  return { letra: LETRA[eje], partida: m.partida, referencia: m.ref, profundidad: m.cota(p.I, m.ref) };
}
