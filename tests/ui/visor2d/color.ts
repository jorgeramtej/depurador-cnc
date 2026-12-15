/**
 * Ayudas de color SOLO para los tests de la paleta: contraste WCAG, simulación de
 * daltonismo (Machado, Oliveira y Fernandes, 2009, severidad 1) y diferencia de color
 * CIEDE2000. No van en el paquete de la aplicación.
 */

type Rgb = readonly [number, number, number];

export function hexARgb(h: string): Rgb {
  const m = /^#([0-9a-f]{6})$/i.exec(h);
  if (!m) throw new Error(`Color no válido: ${h}`);
  const n = parseInt(m[1]!, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

const aLineal = (c: number): number => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; };
const aGamma = (c: number): number => { const x = Math.min(1, Math.max(0, c)); return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055); };

export function luminancia(h: string): number {
  const [r, g, b] = hexARgb(h).map(aLineal) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Relación de contraste WCAG 2 entre dos colores. */
export function contraste(a: string, b: string): number {
  const x = luminancia(a);
  const y = luminancia(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export type Vision = 'normal' | 'protanopia' | 'deuteranopia' | 'tritanopia';

const MATRICES: Record<Exclude<Vision, 'normal'>, readonly (readonly number[])[]> = {
  protanopia: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deuteranopia: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritanopia: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};

/** Color tal como lo vería una persona con el tipo de visión dado (RGB 0–255). */
export function simular(h: string, v: Vision): Rgb {
  const rgb = hexARgb(h);
  if (v === 'normal') return rgb;
  const l = rgb.map(aLineal);
  const m = MATRICES[v];
  return m.map((f) => aGamma(f[0]! * l[0]! + f[1]! * l[1]! + f[2]! * l[2]!)) as unknown as Rgb;
}

function aLab(rgb: Rgb): [number, number, number] {
  const [r, g, b] = rgb.map(aLineal) as [number, number, number];
  const x = (0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.95047;
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const z = (0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return [116 * f(y) - 16, 500 * (f(x) - f(y)), 200 * (f(y) - f(z))];
}

/** Diferencia de color CIEDE2000 entre dos RGB. */
export function deltaE2000(p: Rgb, q: Rgb): number {
  const [L1, a1, b1] = aLab(p);
  const [L2, a2, b2] = aLab(q);
  const rad = Math.PI / 180;
  const C1 = Math.hypot(a1, b1);
  const C2 = Math.hypot(a2, b2);
  const Cm = (C1 + C2) / 2;
  const G = 0.5 * (1 - Math.sqrt(Cm ** 7 / (Cm ** 7 + 25 ** 7)));
  const ap1 = a1 * (1 + G);
  const ap2 = a2 * (1 + G);
  const Cp1 = Math.hypot(ap1, b1);
  const Cp2 = Math.hypot(ap2, b2);
  const ang = (x: number, y: number) => { const t = Math.atan2(y, x) / rad; return t < 0 ? t + 360 : t; };
  const hp1 = ang(ap1, b1);
  const hp2 = ang(ap2, b2);
  const dL = L2 - L1;
  const dC = Cp2 - Cp1;
  let dh = hp2 - hp1;
  if (Cp1 * Cp2 === 0) dh = 0;
  else if (dh > 180) dh -= 360;
  else if (dh < -180) dh += 360;
  const dH = 2 * Math.sqrt(Cp1 * Cp2) * Math.sin((dh * rad) / 2);
  const Lm = (L1 + L2) / 2;
  const Cpm = (Cp1 + Cp2) / 2;
  let hm = hp1 + hp2;
  if (Cp1 * Cp2 !== 0) {
    if (Math.abs(hp1 - hp2) > 180) hm = hm < 360 ? (hm + 360) / 2 : (hm - 360) / 2;
    else hm /= 2;
  }
  const T = 1 - 0.17 * Math.cos((hm - 30) * rad) + 0.24 * Math.cos(2 * hm * rad) + 0.32 * Math.cos((3 * hm + 6) * rad) - 0.2 * Math.cos((4 * hm - 63) * rad);
  const dth = 30 * Math.exp(-(((hm - 275) / 25) ** 2));
  const RC = 2 * Math.sqrt(Cpm ** 7 / (Cpm ** 7 + 25 ** 7));
  const SL = 1 + (0.015 * (Lm - 50) ** 2) / Math.sqrt(20 + (Lm - 50) ** 2);
  const SC = 1 + 0.045 * Cpm;
  const SH = 1 + 0.015 * Cpm * T;
  const RT = -Math.sin(2 * dth * rad) * RC;
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}

/** Diferencia mínima entre dos colores para todos los tipos de visión. */
export function diferenciaMinima(a: string, b: string): number {
  const visiones: Vision[] = ['normal', 'protanopia', 'deuteranopia', 'tritanopia'];
  return Math.min(...visiones.map((v) => deltaE2000(simular(a, v), simular(b, v))));
}
