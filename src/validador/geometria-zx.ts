import type { Segmento } from '../nucleo/trayectoria';

/*
 * Geometría pura en el plano ZX del torno (Z abscisa, X ordenada), en unidades internas:
 * mm y X en RADIO. Sin estado ni dependencias del intérprete: la usan las reglas de bruto
 * y de posición (E060, E061, E062, E101).
 */

/** Punto en el plano ZX. */
export interface PuntoZX { z: number; x: number }

/** Rectángulo cerrado del plano ZX. Los límites pueden ser infinitos (semiplanos, franjas). */
export interface RectanguloZX { zMin: number; zMax: number; xMin: number; xMax: number }

/** Arco del plano ZX. `antihorario` = de Z hacia X, como G03 (8055T, pág. 294). */
export interface ArcoZX { desde: PuntoZX; hasta: PuntoZX; centro: PuntoZX; sentido: 'horario' | 'antihorario' }

/**
 * Holgura de las comprobaciones de posición, en mm: la misma que la tolerancia de arcos por
 * defecto del proyecto. Tocar el borde del bruto o de una zona (rozarlo) no es entrar.
 */
export const HOLGURA = 0.01;

const DOS_PI = 2 * Math.PI;
const modulo2Pi = (v: number): number => ((v % DOS_PI) + DOS_PI) % DOS_PI;

/** El rectángulo con cada borde metido `m` hacia dentro. */
export function encoger(r: RectanguloZX, m: number): RectanguloZX {
  return { zMin: r.zMin + m, zMax: r.zMax - m, xMin: r.xMin + m, xMax: r.xMax - m };
}

const dentro = (p: PuntoZX, r: RectanguloZX): boolean => p.z >= r.zMin && p.z <= r.zMax && p.x >= r.xMin && p.x <= r.xMax;

/** ¿El segmento a-b tiene algún punto en el rectángulo cerrado? (recorte de Liang-Barsky). */
export function segmentoCortaRectangulo(a: PuntoZX, b: PuntoZX, r: RectanguloZX): boolean {
  if (r.zMin > r.zMax || r.xMin > r.xMax) return false;
  const dz = b.z - a.z;
  const dx = b.x - a.x;
  let t0 = 0;
  let t1 = 1;
  // Para cada borde: p·t <= q.
  const bordes: [number, number][] = [[-dz, a.z - r.zMin], [dz, r.zMax - a.z], [-dx, a.x - r.xMin], [dx, r.xMax - a.x]];
  for (const [p, q] of bordes) {
    if (p === 0) {
      if (q < 0) return false;
      continue;
    }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t0 <= t1;
}

/** Datos angulares del arco: ángulo inicial y barrido (positivo) en su sentido. Desde = hasta es la circunferencia completa. */
function angulos(a: ArcoZX): { radio: number; angulo0: number; barrido: number } {
  const radio = Math.hypot(a.desde.z - a.centro.z, a.desde.x - a.centro.x);
  const angulo0 = Math.atan2(a.desde.x - a.centro.x, a.desde.z - a.centro.z);
  const angulo1 = Math.atan2(a.hasta.x - a.centro.x, a.hasta.z - a.centro.z);
  let barrido = a.sentido === 'antihorario' ? modulo2Pi(angulo1 - angulo0) : modulo2Pi(angulo0 - angulo1);
  if (barrido < 1e-12) barrido = DOS_PI;
  return { radio, angulo0, barrido };
}

/** ¿El ángulo está dentro del recorrido del arco (extremos incluidos)? */
function enArco(a: ArcoZX, datos: { angulo0: number; barrido: number }, angulo: number): boolean {
  const t = a.sentido === 'antihorario' ? modulo2Pi(angulo - datos.angulo0) : modulo2Pi(datos.angulo0 - angulo);
  return t <= datos.barrido + 1e-9 || t >= DOS_PI - 1e-9;
}

/** Caja que contiene el arco: sus extremos más los puntos de 0°, 90°, 180° y 270° que recorre. */
export function extremosArco(a: ArcoZX): RectanguloZX {
  const d = angulos(a);
  const pts: PuntoZX[] = [a.desde, a.hasta];
  for (const ang of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    if (enArco(a, d, ang)) pts.push({ z: a.centro.z + d.radio * Math.cos(ang), x: a.centro.x + d.radio * Math.sin(ang) });
  }
  const r = (v: number): number => Math.round(v * 1e9) / 1e9;
  return {
    zMin: r(Math.min(...pts.map((p) => p.z))), zMax: r(Math.max(...pts.map((p) => p.z))),
    xMin: r(Math.min(...pts.map((p) => p.x))), xMax: r(Math.max(...pts.map((p) => p.x))),
  };
}

/**
 * ¿La curva del arco tiene algún punto en el rectángulo cerrado? Sí si un extremo está dentro
 * o si el arco corta alguno de los cuatro bordes (intersección exacta circunferencia-recta).
 */
export function arcoCortaRectangulo(a: ArcoZX, r: RectanguloZX): boolean {
  if (r.zMin > r.zMax || r.xMin > r.xMax) return false;
  if (dentro(a.desde, r) || dentro(a.hasta, r)) return true;
  const d = angulos(a);
  const enBorde = (p: PuntoZX): boolean => enArco(a, d, Math.atan2(p.x - a.centro.x, p.z - a.centro.z));
  // Bordes de Z constante (verticales en el dibujo ZX).
  for (const z of [r.zMin, r.zMax]) {
    if (!Number.isFinite(z)) continue;
    const dz = z - a.centro.z;
    if (Math.abs(dz) > d.radio) continue;
    const h = Math.sqrt(d.radio * d.radio - dz * dz);
    for (const x of [a.centro.x + h, a.centro.x - h]) if (x >= r.xMin && x <= r.xMax && enBorde({ z, x })) return true;
  }
  // Bordes de X constante.
  for (const x of [r.xMin, r.xMax]) {
    if (!Number.isFinite(x)) continue;
    const dx = x - a.centro.x;
    if (Math.abs(dx) > d.radio) continue;
    const h = Math.sqrt(d.radio * d.radio - dx * dx);
    for (const z of [a.centro.z + h, a.centro.z - h]) if (z >= r.zMin && z <= r.zMax && enBorde({ z, x })) return true;
  }
  return false;
}

const zx = (p: { z: number; x: number }): PuntoZX => ({ z: p.z, x: p.x });

/** El tramo como arco del plano ZX, o null si es recto (o un arco de otro plano, que se trata por su cuerda). */
export function arcoDelTramo(s: Segmento): ArcoZX | null {
  if (s.tipo !== 'arco' || !s.centro || !s.sentido || (s.plano !== undefined && s.plano !== 'ZX')) return null;
  return { desde: zx(s.desde), hasta: zx(s.hasta), centro: zx(s.centro), sentido: s.sentido };
}

/** Caja del tramo en ZX. */
export function extremosTramo(s: Segmento): RectanguloZX {
  const a = arcoDelTramo(s);
  if (a) return extremosArco(a);
  return {
    zMin: Math.min(s.desde.z, s.hasta.z), zMax: Math.max(s.desde.z, s.hasta.z),
    xMin: Math.min(s.desde.x, s.hasta.x), xMax: Math.max(s.desde.x, s.hasta.x),
  };
}

/** ¿El tramo (recta o arco) pasa por el rectángulo cerrado? */
export function tramoCortaRectangulo(s: Segmento, r: RectanguloZX): boolean {
  const a = arcoDelTramo(s);
  return a ? arcoCortaRectangulo(a, r) : segmentoCortaRectangulo(zx(s.desde), zx(s.hasta), r);
}
