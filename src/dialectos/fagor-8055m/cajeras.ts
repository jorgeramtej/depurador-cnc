import type { ExpansionCiclo, OpcionesExpansor } from '../../nucleo/ciclos-tipos';
import { ejeLongitudinal, retrocesoCiclo, type EstadoModal, type Posicion } from '../../nucleo/estado-modal';
import type { Incidencia, Segmento, TipoIncidencia } from '../../nucleo/trayectoria';

/*
 * Cajeras del Fagor 8055M: G87 (rectangular, págs. 178-183) y G88 (circular, págs. 184-189).
 *
 * Lo que dicen el texto y las figuras (págs. 179, 180, 181, 185, 186 y 188):
 * - J (y K en G87) son la distancia del centro al borde de la cajera; el radio de la fresa se descuenta de ellas
 *   (el borde de la fresa llega a la pared). El signo de J da el sentido del fresado: J positiva, a derechas (horario,
 *   visto con la abscisa a la derecha y la ordenada arriba) y la espiral sale del centro hacia +abscisa; J negativa,
 *   la figura simétrica (antihorario, hacia −abscisa). Las figuras no llevan flechas salvo la de G87.
 * - Funcionamiento (págs. 181 y 188): rápido del eje longitudinal al plano de referencia; primera bajada al avance V
 *   hasta B + D; vaciado con pasos C desde el centro hasta dejar L de la pared; pasada de acabado L; rápido al centro
 *   separándose 1 mm de la superficie; bajadas nuevas desde 1 mm por encima de la superficie anterior hasta B; retroceso
 *   en rápido al plano de partida (G98) o de referencia (G99). La entrada y salida tangenciales las dice solo la pág. 178
 *   (G87); la pág. 184 (G88) no las repite.
 * - B y C positivos: pasos iguales, del valor programado o menores; negativos: el paso dado y el último con el resto.
 * - C sin programar: 3/4 del diámetro de la fresa; C mayor que el diámetro o 0: error del CNC (págs. 179, 180 y 185).
 * - L positiva: pasada de acabado en arista viva (G07); negativa: arista matada (G05) (pág. 180); sin L o L0, sin pasada
 *   de acabado.
 *
 * Lo que no dicen (D-067, D-068, D-069): el radio de los enlaces redondeados de la espiral y de la entrada y salida
 * tangenciales (se dibujan rectos), cómo cambia la pasada con L negativa (la esquina la deja el radio de la fresa),
 * desde dónde mide I incremental G87 (el texto, el plano de partida; la figura de la pág. 181, el de referencia) y qué
 * hace el CNC si la fresa no cabe, L es demasiado grande o B, J o K valen 0.
 *
 * El diámetro de la fresa sale de la tabla del alumno (`opciones.herramientas`); sin él no se dibuja.
 */

const MM_POR_PULGADA = 25.4;
const EPS = 1e-9;
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';
/** Separación de 1 mm del eje longitudinal con la superficie mecanizada al volver al centro (págs. 181 y 188). */
const SEPARACION = 1;
/** Bajadas o vueltas como máximo: protege de un paso diminuto. */
const MAX_PASOS = 2000;

const aMm = (v: number, e: EstadoModal): number => (e.unidades === 'pulgadas' ? v * MM_POR_PULGADA : v);
const LETRA: Readonly<Record<keyof Posicion, string>> = { x: 'X', y: 'Y', z: 'Z' };
const signo = (v: number): number => (v > 0 ? 1 : v < 0 ? -1 : 0);

/** Plano de trabajo: abscisa, ordenada y eje longitudinal. */
const EJES: Readonly<Record<EstadoModal['plano'], readonly [keyof Posicion, keyof Posicion, keyof Posicion]>> = {
  XY: ['x', 'y', 'z'],
  ZX: ['z', 'x', 'y'],
  YZ: ['y', 'z', 'x'],
};

const LECTURAS: Readonly<Record<string, string>> = {
  'D-067': 'la espiral y la pasada de acabado se dibujan con tramos rectos en los enlaces: las figuras (págs. 179-181 y 185-188) muestran enlaces redondeados y una entrada y salida tangenciales sin dar su radio, y L negativa (arista matada, pág. 180) no cambia el recorrido dibujado',
  'D-068': 'en G87 el texto dice que I incremental se mide desde el plano de partida (pág. 179), pero la figura de la pág. 181 acota I(G91) desde el plano de referencia',
};

const sinExpandir = (e: EstadoModal, tipo: TipoIncidencia, detalle: string, idDuda?: string): ExpansionCiclo => ({
  segmentos: [], incidencias: [{ tipo, detalle, ...(idDuda ? { idDuda } : {}) }], posicionFinal: e.posicion,
});

/** Tramos de un ciclo en el plano de trabajo: `u` es la abscisa, `v` la ordenada y `h` el eje longitudinal. */
class Camino {
  readonly segmentos: Segmento[] = [];
  pos: Posicion;
  readonly dudasUsadas = new Set<string>();
  private readonly ejes: readonly [keyof Posicion, keyof Posicion, keyof Posicion];

  constructor(private readonly e: EstadoModal, private readonly codigo: string, readonly centro: { u: number; v: number }) {
    this.pos = e.posicion;
    this.ejes = EJES[e.plano];
  }

  /** Punto en el plano a partir de coordenadas relativas al centro; `sg` es el espejo en abscisas (signo de J). */
  punto(u: number, v: number, h: number, sg = 1): Posicion {
    const p = { x: 0, y: 0, z: 0 };
    p[this.ejes[0]] = this.centro.u + sg * u;
    p[this.ejes[1]] = this.centro.v + v;
    p[this.ejes[2]] = h;
    return p;
  }

  private agrega(s: Omit<Segmento, 'herramienta' | 'indiceBloque' | 'deCiclo'>, dudas: readonly string[]): void {
    for (const id of dudas) this.dudasUsadas.add(id);
    this.segmentos.push({
      ...s, herramienta: this.e.herramienta, indiceBloque: -1, deCiclo: this.codigo,
      ...(dudas.length > 0 ? { idsDuda: [...dudas] } : {}),
    });
    this.pos = s.hasta;
  }

  private igual(a: Posicion, b: Posicion): boolean {
    return Math.abs(a.x - b.x) < EPS && Math.abs(a.y - b.y) < EPS && Math.abs(a.z - b.z) < EPS;
  }

  recta(tipo: 'rapido' | 'lineal', hasta: Posicion, ...dudas: string[]): void {
    if (this.igual(this.pos, hasta)) return;
    this.agrega({ tipo, desde: this.pos, hasta }, dudas);
  }

  /** Semicircunferencia hasta `hasta` con el centro dado (mismo plano de trabajo, a la altura del punto). */
  arco(hasta: Posicion, centro: Posicion, sentido: 'horario' | 'antihorario', plano: EstadoModal['plano'], ...dudas: string[]): void {
    this.agrega({ tipo: 'arco', desde: this.pos, hasta, centro, sentido, plano }, dudas);
  }

  resultado(extra: Incidencia[] = []): ExpansionCiclo {
    const avisos: Incidencia[] = [...this.dudasUsadas].sort().map((id) => ({
      tipo: 'pendienteValidar', idDuda: id, detalle: `${LECTURAS[id]} (${id}). ${PENDIENTE}`,
    }));
    return { segmentos: this.segmentos, incidencias: [...extra, ...avisos], posicionFinal: this.pos };
  }
}

/** Planos del ciclo (mm, cotas absolutas del eje longitudinal) y sentido de la profundización. */
interface Planos {
  eje: keyof Posicion;
  partida: number;
  ref: number;
  retroceso: number;
  fondo: number;
  /** I incremental en G87 con la partida distinta de la referencia: aquí el texto y la figura se contradicen (D-068). */
  dudosoI: boolean;
}

/**
 * Plano de partida, de referencia, de retroceso y fondo. Z (o el eje longitudinal) es el plano de referencia, absoluto o
 * incremental respecto a la partida; I, absoluta, o incremental respecto a la partida en G87 (pág. 179) y a la referencia
 * en G88 (pág. 184).
 */
export function planosDeCajera(codigo: 'G87' | 'G88', e: EstadoModal, p: Record<string, number>): Planos {
  const eje = ejeLongitudinal(e);
  const partida = e.ciclo?.partida ?? e.posicion[eje];
  const modo = (l: string): 'absolutas' | 'incrementales' => e.ciclo?.modos?.[l] ?? e.cotas;
  const z = p[LETRA[eje]];
  const ref = z === undefined ? e.posicion[eje] : modo(LETRA[eje]) === 'incrementales' ? partida + aMm(z, e) : aMm(z, e);
  const incrementalI = modo('I') === 'incrementales';
  const base = codigo === 'G87' ? partida : ref;
  const fondo = incrementalI ? base + aMm(p.I ?? 0, e) : aMm(p.I ?? 0, e);
  const g = retrocesoCiclo(e);
  return {
    eje, partida, ref, fondo, retroceso: g === 'G99' ? ref : partida,
    dudosoI: codigo === 'G87' && incrementalI && Math.abs(partida - ref) > EPS,
  };
}

/** Diámetro de la herramienta activa en la tabla del alumno, en mm. */
function diametroDe(e: EstadoModal, o?: OpcionesExpansor): number | undefined {
  if (e.herramienta === null) return undefined;
  const d = o?.herramientas?.find((h) => h.numero === e.herramienta)?.diametro;
  return d !== undefined && d > 0 ? d : undefined;
}

/**
 * Cotas del eje longitudinal de cada bajada (págs. 181 y 188): la superficie está a D del plano de referencia; la primera
 * bajada llega a B + D desde la referencia. Con B positivo los pasos son iguales y no mayores que B; con B negativo, de
 * |B| y el último con el resto. Devuelve la lista o el motivo de que no se dibuje.
 */
function bajadas(pl: Planos, b: number, d: number): number[] | string {
  const s = signo(pl.fondo - pl.ref);
  if (s === 0) return 'la profundidad I coincide con el plano de referencia';
  const superficie = pl.ref + s * d;
  const total = (pl.fondo - superficie) * s;
  if (!(total > EPS)) return 'la profundidad I no pasa de la superficie de la pieza (que está a D del plano de referencia)';
  const paso = Math.abs(b);
  if (!(paso > EPS)) return 'B vale 0: el paso de profundización sería nulo';
  const n = Math.ceil(total / paso - 1e-9);
  if (n > MAX_PASOS) return `con B${b} haría más de ${MAX_PASOS} bajadas`;
  const cotas: number[] = [];
  for (let k = 1; k <= n; k++) {
    const hecho = b > 0 ? (total / n) * k : Math.min(k * paso, total);
    cotas.push(k === n ? pl.fondo : superficie + s * hecho);
  }
  return cotas;
}

/**
 * Tamaños sucesivos (desde el centro, en mm) de las vueltas del vaciado hasta `limite`: pasos iguales y no mayores que C
 * con C positivo; de |C| y el último con el resto con C negativo.
 */
function vueltas(limite: number, c: number): number[] | string {
  if (!(limite > EPS)) return [];
  const paso = Math.abs(c);
  const n = Math.ceil(limite / paso - 1e-9);
  if (n > MAX_PASOS) return `con C${c} haría más de ${MAX_PASOS} vueltas`;
  const r: number[] = [];
  for (let k = 1; k <= n; k++) r.push(k === n ? limite : c > 0 ? (limite / n) * k : k * paso);
  return r;
}

/**
 * Espiral rectangular desde el centro (figuras de las págs. 179 y 181), con enlaces rectos (D-067). Cada vuelta k es el
 * rectángulo de semiejes (a_k, b_k), que crecen un paso por vuelta hasta (wh, hh): se llega a su punto medio de +abscisa,
 * se baja por ese lado y se sigue a derechas (horario). Con J negativa es la imagen simétrica (`sg` = −1).
 */
function espiralRectangular(t: Camino, h: number, sg: number, tamanos: readonly number[], wh: number, hh: number): void {
  for (const r of tamanos) {
    const a = Math.min(r, wh), b = Math.min(r, hh);
    const ruta: [number, number][] = [[a, 0], [a, -b], [-a, -b], [-a, b], [a, b], [a, 0]];
    for (const [u, v] of ruta) t.recta('lineal', t.punto(u, v, h, sg), 'D-067');
  }
}

/** Circunferencia completa de radio `r` desde el punto de +abscisa, en el sentido de la espiral, en dos semicircunferencias. */
function circunferencia(t: Camino, h: number, sg: number, r: number, plano: EstadoModal['plano'], ...dudas: string[]): void {
  const sentido = sg > 0 ? 'horario' : 'antihorario';
  const centro = t.punto(0, 0, h);
  t.arco(t.punto(-r, 0, h, sg), centro, sentido, plano, ...dudas);
  t.arco(t.punto(r, 0, h, sg), centro, sentido, plano, ...dudas);
}

/**
 * Espiral circular desde el centro (figuras de las págs. 185 y 188): semicircunferencias sucesivas, la primera por +v hacia
 * +abscisa, que cruzan el eje de abscisas en +R_j (vueltas impares) y −R_j (pares), con R_j el radio al final de cada vuelta
 * j. En cada semiplano las semicircunferencias quedan separadas como mucho un paso C. Para no dejar sin cortar la zona de
 * +v entre la última vuelta y el borde, se cierra con una semicircunferencia de radio R_N por +v hasta +R_N, que es donde
 * las figuras terminan la espiral (el enlace con la pasada de acabado, a la derecha).
 */
function espiralCircular(t: Camino, h: number, sg: number, radios: readonly number[], plano: EstadoModal['plano']): void {
  const sentido = sg > 0 ? 'horario' : 'antihorario';
  let u0 = 0;
  for (const r of radios) {
    // Media vuelta de ida (por +v, hasta +r) y de vuelta (por −v, hasta −r).
    for (const u1 of [r, -r]) {
      t.arco(t.punto(u1, 0, h, sg), t.punto((u0 + u1) / 2, 0, h, sg), sentido, plano);
      u0 = u1;
    }
  }
  const fin = radios.length > 0 ? radios[radios.length - 1]! : 0;
  if (fin > EPS) t.arco(t.punto(fin, 0, h, sg), t.punto(0, 0, h, sg), sentido, plano);
}

/** G87 y G88: ver el comentario del fichero. */
export function expandirCajera(codigo: 'G87' | 'G88', e: EstadoModal, p: Record<string, number>, o?: OpcionesExpansor): ExpansionCiclo {
  const rect = codigo === 'G87';
  const nombre = rect ? 'rectangular' : 'circular';
  const pag = rect ? 179 : 185;
  // Errores que el manual dice que da el CNC (págs. 179-180 y 185).
  if (p.C !== undefined && Math.abs(p.C) < EPS) {
    return sinExpandir(e, 'cicloInvalido', `En ${codigo}, C no puede valer 0: el CNC da error (pág. ${rect ? 180 : 185}). No se dibuja el ciclo.`);
  }
  const dia = diametroDe(e, o);
  if (dia === undefined) {
    const t = e.herramienta === null ? 'la herramienta' : `T${e.herramienta}`;
    return sinExpandir(e, 'noSimulado', `Añade el diámetro de ${t} en la tabla de herramientas para dibujar la cajera ${codigo}: sin él no se sabe cuánto se descuenta de J${rect ? ' y K' : ''} ni hasta dónde llega el vaciado.`);
  }
  const r = dia / 2;
  const c = p.C === undefined ? (3 / 4) * dia : aMm(p.C, e);
  if (Math.abs(c) > dia + EPS) {
    return sinExpandir(e, 'cicloInvalido', `En ${codigo}, C (${r2(Math.abs(c))} mm) no puede ser mayor que el diámetro de la herramienta (${r2(dia)} mm): el CNC da error (pág. ${rect ? 180 : 185}). No se dibuja el ciclo.`);
  }
  const J = aMm(p.J ?? 0, e);
  const media = Math.abs(J);
  const mitadK = rect ? Math.abs(aMm(p.K ?? 0, e)) : media;
  if (!(media > EPS) || !(mitadK > EPS)) {
    return sinExpandir(e, 'noSimulado', `En ${codigo}, ${rect ? 'J y K deben ser distintas de 0' : 'J no puede valer 0'}: la cajera no tendría ${rect ? 'anchura' : 'radio'}. El manual no dice qué hace el CNC (pág. ${pag}, D-069).`, 'D-069');
  }
  // La fresa llega a la pared: el centro se queda a su radio del borde de la cajera.
  const A = media - r, B = mitadK - r;
  if (A < -EPS || B < -EPS) {
    return sinExpandir(e, 'noSimulado', `La fresa de ${r2(dia)} mm no cabe en la cajera ${nombre} ${codigo} (${rect ? `J${r2(media)} y K${r2(mitadK)}` : `J${r2(media)}`} son la distancia del centro al borde, pág. ${pag}). El manual no dice qué hace el CNC (D-069).`, 'D-069');
  }
  const L = p.L === undefined ? 0 : Math.abs(aMm(p.L, e));
  if (A - L < -EPS || B - L < -EPS) {
    return sinExpandir(e, 'noSimulado', `La demasía L (${r2(L)} mm) de ${codigo} deja la pasada de vaciado a menos de cero del centro (la cajera, descontada la fresa, mide ${r2(Math.min(A, B))} mm desde el centro). El manual no dice qué hace el CNC (pág. 180, D-069).`, 'D-069');
  }
  const pl = planosDeCajera(codigo, e, p);
  const niveles = bajadas(pl, aMm(p.B ?? 0, e), p.D === undefined ? 0 : aMm(Math.abs(p.D), e));
  if (typeof niveles === 'string') {
    return sinExpandir(e, 'noSimulado', `${codigo} no se dibuja: ${niveles}. El manual no dice qué hace el CNC (págs. 180 y ${rect ? 181 : 188}, D-069).`, 'D-069');
  }
  // Tamaño del vaciado: el mayor semieje (rectángulo) o el radio (círculo) hasta dejar L de la pared.
  const wh = A - L, hh = B - L;
  const tamanos = vueltas(rect ? Math.max(wh, hh) : wh, c);
  if (typeof tamanos === 'string') return sinExpandir(e, 'noSimulado', `${codigo} no se dibuja: ${tamanos} (D-069).`, 'D-069');

  const [ea, eb] = EJES[e.plano];
  const t = new Camino(e, codigo, { u: e.posicion[ea], v: e.posicion[eb] });
  const s = signo(pl.fondo - pl.ref);
  const sg = J > 0 ? 1 : -1;
  const dudas67 = ['D-067'];
  // Pág. 181 y 188, paso 2: rápido del eje longitudinal hasta el plano de referencia.
  t.recta('rapido', t.punto(0, 0, pl.ref));
  niveles.forEach((z) => {
    // Primera bajada (paso 3) y bajadas nuevas (paso 7): al avance V, desde 1 mm por encima de la superficie anterior.
    t.recta('lineal', t.punto(0, 0, z), ...(pl.dudosoI ? ['D-068'] : []));
    if (rect) {
      espiralRectangular(t, z, sg, tamanos, wh, hh);
      if (L > EPS) {
        // Pasada de acabado a L de la vuelta de vaciado (paso 5): entrada recta (D-067) y rectángulo a la pared.
        t.recta('lineal', t.punto(A, 0, z, sg), ...dudas67);
        for (const [u, v] of [[A, -B], [-A, -B], [-A, B], [A, B], [A, 0]] as [number, number][]) t.recta('lineal', t.punto(u, v, z, sg), ...dudas67);
      }
    } else {
      const radios = tamanos;
      espiralCircular(t, z, sg, radios, e.plano);
      if (L > EPS) {
        // El vaciado acaba en +R; la pasada de acabado entra recta a la pared y da la vuelta completa (D-067).
        const fin = radios.length > 0 ? radios[radios.length - 1]! : 0;
        t.recta('lineal', t.punto(fin + L, 0, z, sg), ...dudas67);
        circunferencia(t, z, sg, fin + L, e.plano, ...dudas67);
      }
    }
    // Paso 6: rápido al centro separándose 1 mm del fondo mecanizado, hacia el plano de referencia.
    t.recta('rapido', t.punto(0, 0, z - s * SEPARACION));
  });
  // Paso 8: retroceso en rápido al plano de partida (G98) o de referencia (G99).
  t.recta('rapido', t.punto(0, 0, pl.retroceso));
  if (pl.dudosoI) t.dudasUsadas.add('D-068');
  return t.resultado();
}

const r2 = (v: number): number => Math.round(v * 100) / 100;
