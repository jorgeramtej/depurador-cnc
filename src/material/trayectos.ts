import type { Posicion } from '../nucleo/estado-modal';
import type { Segmento } from '../nucleo/trayectoria';

/** Plano de trabajo: eje de la abscisa, de la ordenada y eje normal (el que avanza en las hélices). */
const EJES: Record<'XY' | 'ZX' | 'YZ', readonly ['x' | 'y' | 'z', 'x' | 'y' | 'z', 'x' | 'y' | 'z']> = {
  XY: ['x', 'y', 'z'],
  ZX: ['z', 'x', 'y'],
  YZ: ['y', 'z', 'x'],
};

const DOS_PI = 2 * Math.PI;
const modulo2Pi = (v: number): number => ((v % DOS_PI) + DOS_PI) % DOS_PI;

/** Máximo de cuerdas de un arco. */
const CUERDAS_MAX = 2000;

/**
 * Polilínea de un tramo (extremos incluidos). Un tramo recto da dos puntos. Un arco se
 * discretiza en cuerdas cuya flecha no pasa de `tolerancia` (mm); si el eje normal al plano
 * cambia de cota, el arco es una hélice y esa cota crece linealmente con el ángulo. Un arco sin
 * centro, o de un plano distinto de `plano` cuando se pide `soloPlano`, se trata por su cuerda.
 * Convención de giro (la de la F1): `antihorario` es el giro de la abscisa hacia la ordenada
 * del plano (XY: de X a Y; ZX: de Z a X; YZ: de Y a Z).
 */
export function puntosDelTramo(s: Segmento, planoPorDefecto: 'XY' | 'ZX' | 'YZ', tolerancia: number, soloPlano = false): Posicion[] {
  const plano = s.plano ?? planoPorDefecto;
  if (s.tipo !== 'arco' || !s.centro || !s.sentido || (soloPlano && plano !== planoPorDefecto)) return [s.desde, s.hasta];
  const [ea, eb, en] = EJES[plano];
  const c = s.centro;
  const a0 = s.desde[ea] - c[ea], b0 = s.desde[eb] - c[eb];
  const a1 = s.hasta[ea] - c[ea], b1 = s.hasta[eb] - c[eb];
  const r0 = Math.hypot(a0, b0), r1 = Math.hypot(a1, b1);
  const rMax = Math.max(r0, r1);
  if (rMax < 1e-9) return [s.desde, s.hasta];
  const t0 = Math.atan2(b0, a0), t1 = Math.atan2(b1, a1);
  let barrido = s.sentido === 'antihorario' ? modulo2Pi(t1 - t0) : modulo2Pi(t0 - t1);
  if (barrido < 1e-9) barrido = DOS_PI; // desde = hasta: circunferencia completa
  const paso = rMax > tolerancia ? 2 * Math.acos(1 - tolerancia / rMax) : Math.PI / 2;
  const n = Math.min(CUERDAS_MAX, Math.max(barrido > Math.PI ? 2 : 1, Math.ceil(barrido / paso)));
  const signo = s.sentido === 'antihorario' ? 1 : -1;
  const salida: Posicion[] = [s.desde];
  for (let k = 1; k < n; k++) {
    const f = k / n;
    const ang = t0 + signo * barrido * f;
    const r = r0 + (r1 - r0) * f;
    const p = { x: 0, y: 0, z: 0 };
    p[ea] = c[ea] + r * Math.cos(ang);
    p[eb] = c[eb] + r * Math.sin(ang);
    p[en] = s.desde[en] + (s.hasta[en] - s.desde[en]) * f;
    salida.push(p);
  }
  salida.push(s.hasta);
  return salida;
}
