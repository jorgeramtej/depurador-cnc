import type { EstadoModal, Posicion } from './estado-modal';

/**
 * Convenciones de un dialecto para interpretar un arco. Son ENTRADAS de
 * `calcularArco`: el núcleo no sabe qué hace cada control; cada dialecto aporta
 * las suyas (para el 8055T, ver `src/dialectos/fagor-8055t/arcos.ts`).
 */
export interface ConvencionArco {
  /** `incremental`: I/J/K miden desde el punto de partida. `absoluto`: son cotas de pieza del centro. */
  centro: 'incremental' | 'absoluto';
  /** Signo de R que elige el arco MAYOR de 180º (el otro signo elige el menor). */
  signoRMayor: 'negativo' | 'positivo';
  /**
   * true: las dos cotas del centro del plano (p. ej. I y K en ZX) son obligatorias
   * aunque valgan cero. No lo comprueba `calcularArco`, sino el intérprete.
   */
  centroCompleto?: boolean;
}

/**
 * Datos de un arco. Todo en unidades internas (mm; en torno, X en RADIO):
 * `calcularArco` NO convierte unidades. Si el programa da I o X en diámetros,
 * quien llama (el intérprete) las pasa antes a radio.
 * Sentido: en cada plano, el eje primero del par cíclico (XY, YZ, ZX) hace de
 * abscisa y el segundo de ordenada; `antihorario` es el giro de la abscisa hacia
 * la ordenada. En ZX: Z abscisa, X ordenada.
 */
export interface DatosArco {
  desde: Posicion;
  hasta: Posicion;
  plano: EstadoModal['plano'];
  sentido: 'horario' | 'antihorario';
  /**
   * Cotas del centro (I = eje X, J = eje Y, K = eje Z). Las que falten valen 0 (incremental) o la
   * cota de `desde` (absoluto). El 8055T (pág. 295) las exige siempre, aunque valgan cero: este
   * cálculo no lo comprueba, el intérprete (Tarea 1.8) debe avisar si falta alguna.
   */
  centro?: { i?: number; j?: number; k?: number };
  /** Radio programado; el signo elige arco mayor/menor según la convención. Se ignora si hay `centro`. */
  radio?: number;
  convencion: ConvencionArco;
}

export type ResultadoArco =
  | { ok: true; centro: Posicion; radio: number; error: number }
  | { ok: false; motivo: 'radioPequeno' | 'puntoFueraCircunferencia' | 'datosInsuficientes'; error?: number; radioInicio?: number; radioFin?: number };

type Eje = 'x' | 'y' | 'z';
/** [abscisa, ordenada] de cada plano. */
const EJES_PLANO: Record<EstadoModal['plano'], readonly [Eje, Eje]> = { XY: ['x', 'y'], YZ: ['y', 'z'], ZX: ['z', 'x'] };
const LETRA_CENTRO: Record<Eje, 'i' | 'j' | 'k'> = { x: 'i', y: 'j', z: 'k' };
const EPS = 1e-9;

/**
 * Calcula centro y radio de un arco y comprueba que el punto final esté en la
 * circunferencia con la tolerancia dada (mm; por defecto del proyecto: 0,01).
 * Con centro: radioInicio y radioFin deben diferir como mucho `tolerancia`;
 * el radio devuelto es el de inicio. Con R: se calcula el centro; si R es menor
 * que la mitad de la cuerda en más de la tolerancia → `radioPequeno`.
 */
export function calcularArco(a: DatosArco, tolerancia: number): ResultadoArco {
  const [ea, eb] = EJES_PLANO[a.plano];
  const p0 = [a.desde[ea], a.desde[eb]] as const;
  const p1 = [a.hasta[ea], a.hasta[eb]] as const;

  if (a.centro) {
    const cota = (e: Eje, orden: 0 | 1): number => {
      const v = a.centro?.[LETRA_CENTRO[e]];
      return a.convencion.centro === 'incremental' ? p0[orden] + (v ?? 0) : (v ?? p0[orden]);
    };
    const c = [cota(ea, 0), cota(eb, 1)] as const;
    const radioInicio = Math.hypot(p0[0] - c[0], p0[1] - c[1]);
    const radioFin = Math.hypot(p1[0] - c[0], p1[1] - c[1]);
    const error = Math.abs(radioInicio - radioFin);
    if (error > tolerancia + EPS) return { ok: false, motivo: 'puntoFueraCircunferencia', error, radioInicio, radioFin };
    // Radio nulo (p. ej. desde = hasta con I = K = 0): no hay circunferencia.
    if (radioInicio < EPS) return { ok: false, motivo: 'radioPequeno', radioInicio, radioFin };
    return { ok: true, centro: aPosicion(a, ea, eb, c), radio: radioInicio, error };
  }

  if (a.radio === undefined) return { ok: false, motivo: 'datosInsuficientes' };

  const dx = p1[0] - p0[0];
  const dy = p1[1] - p0[1];
  const cuerda = Math.hypot(dx, dy);
  // Punto inicial = final con R: infinitas soluciones.
  if (cuerda < EPS) return { ok: false, motivo: 'datosInsuficientes' };

  const r = Math.abs(a.radio);
  const deficit = cuerda / 2 - r;
  if (deficit > tolerancia + EPS) return { ok: false, motivo: 'radioPequeno', error: deficit };
  const h = Math.sqrt(Math.max(0, r * r - (cuerda / 2) ** 2));
  const error = Math.max(0, deficit);

  // Normal a la izquierda del sentido de la cuerda. En un arco menor antihorario el centro cae a la izquierda.
  const nx = -dy / cuerda;
  const ny = dx / cuerda;
  const esMayor = a.convencion.signoRMayor === 'negativo' ? a.radio < 0 : a.radio > 0;
  const aLaIzquierda = (a.sentido === 'antihorario') !== esMayor;
  const lado = aLaIzquierda ? 1 : -1;
  const c = [(p0[0] + p1[0]) / 2 + lado * h * nx, (p0[1] + p1[1]) / 2 + lado * h * ny] as const;
  // Con R algo corto (dentro de la tolerancia) el centro es el punto medio y el radio real es media cuerda.
  return { ok: true, centro: aPosicion(a, ea, eb, c), radio: Math.max(r, cuerda / 2), error };
}

function aPosicion(a: DatosArco, ea: Eje, eb: Eje, c: readonly [number, number]): Posicion {
  return { ...a.desde, [ea]: c[0], [eb]: c[1] };
}
