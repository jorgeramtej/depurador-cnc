import { describe, it, expect } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import { analizar } from '../../src/nucleo/parser';
import { interpretar, type Segmento, type Traza } from '../../src/nucleo/interprete';
import type { Posicion } from '../../src/nucleo/estado-modal';

/*
 * Ciclos de perfil del 8055T: G66 (seguimiento de perfil, págs. 352-358), G68 (desbastado
 * en el eje X, págs. 359-366) y G69 (desbastado en el eje Z, págs. 367-375).
 *
 * El manual NO trae programas de ejemplo con cotas para estos ciclos (se buscó en todo el
 * PDF: solo aparecen la sintaxis y las figuras). Cada test reproduce la FIGURA citada con
 * cotas elegidas para que las cuentas sean exactas; los valores esperados se calculan a mano.
 */

const torno = cargarDialecto('fagor-8055t');
const RADIO = { cotaX: 'radio' };
const ejecutar = (texto: string, config: Record<string, string> = RADIO): Traza =>
  interpretar(analizar(texto, torno.sintaxis), torno, { config, toleranciaArco: 0.01, limiteBloques: 100000 });

type Eje = 'x' | 'z';
const EPS = 1e-6;
const cerca = (v: number, e: number): boolean => Math.abs(v - e) < EPS;
const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';

function esperaTramo(s: Segmento, tipo: Segmento['tipo'], desde: Partial<Posicion>, hasta: Partial<Posicion>): void {
  expect(s.tipo).toBe(tipo);
  for (const [k, v] of Object.entries(desde)) expect(s.desde[k as Eje]).toBeCloseTo(v as number, 6);
  for (const [k, v] of Object.entries(hasta)) expect(s.hasta[k as Eje]).toBeCloseTo(v as number, 6);
}

/** Pasadas de desbaste: tramos en avance que salen de la cota `aInicio` del eje `a` sin cambiar la cota `b`. */
function pasadas(segs: readonly Segmento[], a: Eje, b: Eje, aInicio: number): { nivel: number; fin: number }[] {
  return segs
    .filter((s) => s.tipo === 'lineal' && cerca(s.desde[a], aInicio) && cerca(s.desde[b], s.hasta[b]) && !cerca(s.hasta[a], aInicio))
    .map((s) => ({ nivel: s.desde[b], fin: s.hasta[a] }));
}

function esperaLista(obtenidos: readonly number[], esperados: readonly number[]): void {
  expect(obtenidos).toHaveLength(esperados.length);
  esperados.forEach((v, i) => expect(obtenidos[i]).toBeCloseTo(v, 6));
}

const tipos = (t: Traza, i = 1) => t.pasos[i].incidencias.map((x) => x.tipo);
function esperaPendiente(t: Traza, idDuda: string, i = 1): void {
  const p = t.pasos[i].incidencias.filter((x) => x.tipo === 'pendienteValidar' && x.idDuda === idDuda);
  expect(p).toHaveLength(1);
  expect(p[0].detalle).toContain(PENDIENTE);
}
const marcados = (segs: readonly Segmento[], id: string) => segs.filter((s) => s.idsDuda?.includes(id));

// ---------------------------------------------------------------- zona

/** Puntos de un tramo (21 muestras; los arcos en ZX, antihorario de Z a X). */
function muestras(s: Segmento): { x: number; z: number }[] {
  const r: { x: number; z: number }[] = [];
  if (s.tipo !== 'arco') {
    for (let i = 0; i <= 20; i++) r.push({ x: s.desde.x + (s.hasta.x - s.desde.x) * (i / 20), z: s.desde.z + (s.hasta.z - s.desde.z) * (i / 20) });
    return r;
  }
  const c = s.centro!;
  const f0 = Math.atan2(s.desde.x - c.x, s.desde.z - c.z);
  const f1 = Math.atan2(s.hasta.x - c.x, s.hasta.z - c.z);
  const radio = Math.hypot(s.desde.x - c.x, s.desde.z - c.z);
  const dp = 2 * Math.PI;
  const giro = s.sentido === 'antihorario' ? (((f1 - f0) % dp) + dp) % dp : -((((f0 - f1) % dp) + dp) % dp);
  for (let i = 0; i <= 20; i++) { const f = f0 + (giro * i) / 20; r.push({ z: c.z + radio * Math.cos(f), x: c.x + radio * Math.sin(f) }); }
  return r;
}

type PZ = [number, number]; // [z, x]

/** ¿El punto está estrictamente dentro del polígono cerrado (z, x)? */
function dentro(pol: readonly PZ[], z: number, x: number): boolean {
  let n = 0;
  for (let i = 0; i < pol.length; i++) {
    const [z1, x1] = pol[i];
    const [z2, x2] = pol[(i + 1) % pol.length];
    if ((x1 > x) !== (x2 > x) && z < z1 + ((x - x1) * (z2 - z1)) / (x2 - x1)) n++;
  }
  return n % 2 === 1;
}

/** ¿El segmento corta la caja abierta (z0,z1)×(x0,x1)? (recorte de Liang-Barsky) */
function cortaCaja(a: PZ, b: PZ, z0: number, z1: number, x0: number, x1: number): boolean {
  let t0 = 0; let t1 = 1;
  const dz = b[0] - a[0]; const dx = b[1] - a[1];
  for (const [p, q] of [[-dz, a[0] - z0], [dz, z1 - a[0]], [-dx, a[1] - x0], [dx, x1 - a[1]]] as const) {
    if (Math.abs(p) < 1e-15) { if (q <= 0) return false; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 - t0 > 1e-12;
}

const distSeg = (z: number, x: number, a: PZ, b: PZ): number => {
  const dz = b[0] - a[0]; const dx = b[1] - a[1];
  const l2 = dz * dz + dx * dx;
  const u = Math.max(0, Math.min(1, ((z - a[0]) * dz + (x - a[1]) * dx) / l2));
  return Math.hypot(z - a[0] - u * dz, x - a[1] - u * dx);
};

/**
 * Tramos que invaden la pieza más su demasía: caja ±M según Z y ±L según X, o, sin M,
 * circunferencia de radio L. `pieza` es el perfil cerrado por el lado de la pieza.
 */
function invaden(segs: readonly Segmento[], pieza: readonly PZ[], L: number, M?: number): string[] {
  const fuera: string[] = [];
  segs.forEach((s, i) => {
    for (const p of muestras(s)) {
      // Los puntos del borde (a menos de 1e-6) no cuentan como dentro.
      const enBorde = pieza.some((a, k) => distSeg(p.z, p.x, a, pieza[(k + 1) % pieza.length]) < 1e-6);
      let mal = !enBorde && dentro(pieza, p.z, p.x);
      for (let k = 0; k < pieza.length && !mal; k++) {
        const a = pieza[k]; const b = pieza[(k + 1) % pieza.length];
        if (M === undefined) mal = distSeg(p.z, p.x, a, b) < L - 1e-6;
        else mal = cortaCaja(a, b, p.z - M + 1e-6, p.z + M - 1e-6, p.x - L + 1e-6, p.x + L - 1e-6);
      }
      if (mal) { fuera.push(`tramo ${i} (${s.tipo}) en z=${p.z.toFixed(4)} x=${p.x.toFixed(4)}`); break; }
    }
  });
  return fuera;
}

/**
 * Rápidos que atraviesan material sin mecanizar. Cada pasada horizontal en avance (G68:
 * X constante) quita la franja entre su nivel y el de la pasada inmediata superior que se
 * solapa con ella según Z (o X del punto de llamada `xLlamada`), a lo largo de la pasada. Un punto de un
 * rápido fuera de la pieza, por debajo de `xLlamada` y fuera de toda franja, es material.
 */
function rapidosPorElMaterial(segs: readonly Segmento[], pieza: readonly PZ[], xLlamada: number): string[] {
  const horizontales = segs.filter((s) => s.tipo === 'lineal' && cerca(s.desde.x, s.hasta.x) && !cerca(s.desde.z, s.hasta.z));
  const tramoZ = (s: Segmento): [number, number] => [Math.min(s.desde.z, s.hasta.z), Math.max(s.desde.z, s.hasta.z)];
  const franjas = horizontales.map((s) => {
    const [z0, z1] = tramoZ(s);
    // Nivel inmediato superior entre las pasadas que se solapan con esta según Z.
    const arriba = horizontales
      .filter((o) => o.desde.x > s.desde.x + 1e-9 && tramoZ(o)[0] < z1 - 1e-9 && tramoZ(o)[1] > z0 + 1e-9)
      .reduce((m, o) => Math.min(m, o.desde.x), xLlamada);
    return { z0, z1, x0: s.desde.x, x1: Math.max(arriba, s.desde.x) };
  });
  const mal: string[] = [];
  segs.forEach((s, i) => {
    if (s.tipo !== 'rapido') return;
    for (const p of muestras(s)) {
      if (p.x >= xLlamada - 1e-9) continue;
      const enBorde = pieza.some((a, k) => distSeg(p.z, p.x, a, pieza[(k + 1) % pieza.length]) < 1e-6);
      if (enBorde || dentro(pieza, p.z, p.x)) continue; // la pieza la vigila `invaden`
      const cortado = franjas.some((f) => p.z >= f.z0 - 1e-6 && p.z <= f.z1 + 1e-6 && p.x >= f.x0 - 1e-6 && p.x <= f.x1 + 1e-6);
      if (!cortado) { mal.push(`tramo ${i} en z=${p.z.toFixed(4)} x=${p.x.toFixed(4)}`); break; }
    }
  });
  return mal;
}

// ---------------------------------------------------------------- G68

// Figura de la pág. 359 simplificada: perfil en escalones de (Z50, X0) a (Z10, X20), punto
// de llamada arriba a la derecha (X30 Z60, radios). Con L1 M1 el perfil desplazado es
// b = 1 → a = 51 → b = 11 → a = 31 → b = 21 → a = 11 (pared izquierda por el punto final).
const PERFIL_ESCALONES = 'M30\nN10 G01 X10\nZ30\nX20\nN20 Z10';
const PIEZA_ESCALONES: PZ[] = [[50, 0], [50, 10], [30, 10], [30, 20], [10, 20], [10, 0]];
const NIVELES = [26, 22, 18, 14, 10, 6, 2, 1];
const FINES = [11, 11, 31, 31, 51, 51, 51, 51];

describe('G68 desbastado en el eje X (págs. 359-366)', () => {
  it('pág. 359 y 361-362: pasadas a paso C desde el punto de llamada, la última a X+L; retirada a 45° con D; vuelta al punto de llamada', () => {
    const t = ejecutar(`G00 X30 Z60\nG68 X0 Z50 C4 D1 L1 M1 S10 E20\n${PERFIL_ESCALONES}`);
    expect(tipos(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    const ps = pasadas(segs, 'z', 'x', 60);
    // «Todas las pasadas con este paso, excepto la última que eliminará el material sobrante» (pág. 359).
    esperaLista(ps.map((p) => p.nivel), NIVELES);
    esperaLista(ps.map((p) => p.fin), FINES);
    // Primera pasada (D distinto de 0: retirada a 45° hasta D, pág. 359).
    esperaTramo(segs[0], 'rapido', { x: 30, z: 60 }, { x: 26, z: 60 });
    esperaTramo(segs[1], 'lineal', { x: 26, z: 60 }, { x: 26, z: 11 });
    esperaTramo(segs[2], 'rapido', { x: 26, z: 11 }, { x: 27, z: 12 });
    esperaTramo(segs[3], 'rapido', { x: 27, z: 12 }, { x: 27, z: 60 });
    expect(segs).toHaveLength(8 * 4 + 1);
    esperaTramo(segs.at(-1)!, 'rapido', { x: 2, z: 60 }, { x: 30, z: 60 });
    // Termina en el punto de llamada (pág. 364) y asume G00, G40 y G90 (pág. 366).
    expect(t.pasos[1].despues.posicion).toEqual({ x: 30, y: 0, z: 60 });
    expect(invaden(segs, PIEZA_ESCALONES, 1, 1)).toEqual([]);
    expect(segs.some((s) => s.idsDuda)).toBe(false);
    expect(segs.every((s) => s.deCiclo === 'G68')).toBe(true);
  });

  it('pág. 360: sin D la retirada sigue el perfil hasta la pasada anterior', () => {
    const t = ejecutar(`G00 X30 Z60\nG68 X0 Z50 C4 L1 M1 S10 E20\n${PERFIL_ESCALONES}`);
    expect(tipos(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    esperaLista(pasadas(segs, 'z', 'x', 60).map((p) => p.nivel), NIVELES);
    // Pasada a X18: acaba en Z31 y sube por el perfil desplazado hasta X22 (la pasada anterior).
    const i = segs.findIndex((s) => s.tipo === 'lineal' && cerca(s.desde.x, 18) && cerca(s.hasta.x, 18) && cerca(s.desde.z, 60));
    esperaTramo(segs[i], 'lineal', { x: 18, z: 60 }, { x: 18, z: 31 });
    let j = i + 1;
    while (segs[j].tipo === 'lineal') j++;
    // El perfil desplazado tiene una meseta a X21 (por debajo de X22): la sigue hasta la pared Z11.
    esperaTramo(segs[j - 1], 'lineal', {}, { x: 22, z: 11 });
    esperaTramo(segs[j], 'rapido', { x: 22, z: 11 }, { x: 22, z: 60 });
    expect(invaden(segs, PIEZA_ESCALONES, 1, 1)).toEqual([]);
  });

  it('pág. 360: con D0 la salida coincide con la entrada', () => {
    const t = ejecutar(`G00 X30 Z60\nG68 X0 Z50 C4 D0 L1 M1 S10 E20\n${PERFIL_ESCALONES}`);
    const segs = t.pasos[1].segmentos;
    esperaTramo(segs[1], 'lineal', { x: 26, z: 60 }, { x: 26, z: 11 });
    esperaTramo(segs[2], 'rapido', { x: 26, z: 11 }, { x: 26, z: 60 });
    expect(segs).toHaveLength(8 * 3 + 1);
  });

  it('págs. 360 y 364: F hace la pasada final paralela al perfil con las demasías; H, el acabado por el perfil; vuelve al punto de llamada', () => {
    const t = ejecutar(`G00 X30 Z60\nG68 X0 Z50 C4 D1 L1 M1 F0.3 H0.1 S10 E20\n${PERFIL_ESCALONES}`);
    expect(tipos(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    expect(segs).toHaveLength(32 + 12 + 6);
    const f = segs.slice(32, 44);
    esperaTramo(f[0], 'rapido', { x: 2, z: 60 }, { x: 1, z: 60 });
    esperaTramo(f[1], 'lineal', { x: 1, z: 60 }, { x: 1, z: 51 });
    expect(f.slice(1, 11).every((s) => s.tipo === 'lineal')).toBe(true);
    esperaTramo(f[10], 'lineal', { x: 21, z: 11 }, { x: 30, z: 11 });
    esperaTramo(f[11], 'rapido', { x: 30, z: 11 }, { x: 30, z: 60 });
    // Acabado (figura de la pág. 364): en rápido al punto inicial, el perfil y en rápido al punto de llamada.
    const h = segs.slice(44);
    esperaTramo(h[0], 'rapido', { x: 30, z: 60 }, { x: 0, z: 50 });
    esperaTramo(h[1], 'lineal', { x: 0, z: 50 }, { x: 10, z: 50 });
    esperaTramo(h[4], 'lineal', { x: 20, z: 30 }, { x: 20, z: 10 });
    esperaTramo(h[5], 'rapido', { x: 20, z: 10 }, { x: 30, z: 60 });
    expect(invaden(segs.slice(0, 44), PIEZA_ESCALONES, 1, 1)).toEqual([]);
    expect(invaden(segs, PIEZA_ESCALONES, 0)).toEqual([]);
  });

  it('pág. 360 (sin M): demasía L constante y arco G03 del perfil (centro con I, K)', () => {
    // Perfil: arco G03 de (Z50, X0) a (Z40, X10) con centro (Z40, X0), y recta hasta Z10.
    // Desplazado a 1 mm: arco de radio 11, recta X11 y pared Z11.
    const t = ejecutar('G00 X20 Z60\nG68 X0 Z50 C4 D1 L1 S10 E20\nM30\nN10 G03 X10 Z40 I0 K-10\nN20 G01 Z10');
    expect(tipos(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    const ps = pasadas(segs, 'z', 'x', 60);
    esperaLista(ps.map((p) => p.nivel), [16, 12, 8, 4, 1]);
    esperaLista(ps.map((p) => p.fin), [11, 11, 40 + Math.sqrt(57), 40 + Math.sqrt(105), 40 + Math.sqrt(120)]);
    const pieza: PZ[] = [];
    for (let k = 0; k <= 400; k++) { const f = (Math.PI / 2) * (k / 400); pieza.push([40 + 10 * Math.cos(f), 10 * Math.sin(f)]); }
    pieza.push([10, 10], [10, 0]);
    expect(invaden(segs, pieza, 1 - 1e-4)).toEqual([]);
  });

  it('págs. 362-363: canal — sigue el perfil sin él y lo mecaniza al final; punto 1 = fin de la pasada interrumpida (pág. 363), contorno hasta 2 (D-023)', () => {
    // Valle entre un pico (Z40-Z30, X20) y la pared Z10-Z15 (hasta X40). Sin demasías.
    const prog = 'G00 X50 Z60\nG68 X0 Z50 C5 D1 L0 S10 E20\nM30\nN10 G01 X20 Z40\nZ30\nX5 Z25\nZ15\nN20 X40 Z10';
    const t = ejecutar(prog);
    expect(tipos(t)).toEqual(['pendienteValidar']);
    esperaPendiente(t, 'D-023');
    const segs = t.pasos[1].segmentos;
    const pared = (x: number): number => 15 - (5 * (x - 5)) / 35;
    // Desbaste principal: 10 pasadas; bajo el pico (X15 o menos) acaban en el flanco derecho, sin entrar en el canal.
    const ps = pasadas(segs, 'z', 'x', 60);
    esperaLista(ps.map((p) => p.nivel), [45, 40, 35, 30, 25, 20, 15, 10, 5, 0]);
    esperaLista(ps.map((p) => p.fin), [10, 10, pared(35), pared(30), pared(25), pared(20), 42.5, 45, 47.5, 50]);
    // Canal: punto 1 = «el punto en que se interrumpió el mecanizado del perfil» (pág. 363):
    // el final de la pasada a X15 en el flanco derecho del pico (Z42,5). Se llega por esa
    // pasada, ya mecanizada, y se sigue el contorno por encima del pico hasta 2.
    const k = segs.findIndex((s) => s.tipo === 'rapido' && cerca(s.hasta.z, 42.5) && cerca(s.hasta.x, 15));
    esperaTramo(segs[k - 1], 'rapido', { x: 1, z: 60 }, { x: 15, z: 60 });
    esperaTramo(segs[k], 'rapido', { x: 15, z: 60 }, { x: 15, z: 42.5 });
    esperaTramo(segs[k + 1], 'lineal', { x: 15, z: 42.5 }, { x: 20, z: 40 });
    esperaTramo(segs[k + 2], 'lineal', { x: 20, z: 40 }, { x: 20, z: 30 });
    esperaTramo(segs[k + 3], 'lineal', { x: 20, z: 30 }, { x: 15, z: 30 - 5 / 3 });
    // Pasadas del canal: 2-3 en G01 hacia la pared; 3-4 a 45°; 4-5 en rápido sobre 2.
    esperaTramo(segs[k + 4], 'lineal', { x: 15, z: 30 - 5 / 3 }, { x: 15, z: pared(15) });
    esperaTramo(segs[k + 5], 'rapido', {}, { x: 16, z: pared(15) + 1 });
    esperaTramo(segs[k + 6], 'rapido', {}, { x: 16, z: 30 - 5 / 3 });
    const canal = segs.slice(k + 4).filter((s) => s.tipo === 'lineal' && cerca(s.desde.x, s.hasta.x) && s.hasta.z < s.desde.z);
    esperaLista(canal.map((s) => s.desde.x), [15, 10, 5]);
    esperaLista(canal.map((s) => s.hasta.z), [pared(15), pared(10), 15]);
    // Todo lo del canal lleva la marca D-023; el desbaste principal no.
    expect(marcados(segs.slice(0, k - 1), 'D-023')).toHaveLength(0);
    expect(marcados(segs.slice(k), 'D-023').length).toBe(segs.length - k - 1);
    esperaTramo(segs.at(-1)!, 'rapido', {}, { x: 50, z: 60 });
    expect(t.pasos[1].despues.posicion).toEqual({ x: 50, y: 0, z: 60 });
    expect(invaden(segs, [[50, 0], [40, 20], [30, 20], [25, 5], [15, 5], [10, 40], [10, 0]], 0)).toEqual([]);
    expect(rapidosPorElMaterial(segs, [[50, 0], [40, 20], [30, 20], [25, 5], [15, 5], [10, 40], [10, 0]], 50)).toEqual([]);
  });

  it('pág. 363: con el pico entre dos pasadas, ningún rápido atraviesa el material que deja el desbaste principal', () => {
    // Pico en X18, entre las pasadas X20 y X15: queda un escalón de material sobre él.
    const pieza: PZ[] = [[50, 0], [40, 18], [30, 18], [25, 5], [15, 5], [10, 40], [10, 0]];
    const t = ejecutar('G00 X50 Z60\nG68 X0 Z50 C5 D1 L0 S10 E20\nM30\nN10 G01 X18 Z40\nZ30\nX5 Z25\nZ15\nN20 X40 Z10');
    expect(tipos(t)).toEqual(['pendienteValidar']);
    const segs = t.pasos[1].segmentos;
    const z1 = 50 - (10 * 15) / 18; // fin de la pasada X15 en el flanco derecho del pico
    const k = segs.findIndex((s) => s.tipo === 'rapido' && cerca(s.hasta.z, z1) && cerca(s.hasta.x, 15));
    expect(k).toBeGreaterThan(0);
    esperaTramo(segs[k + 1], 'lineal', { x: 15, z: z1 }, { x: 18, z: 40 });
    esperaTramo(segs[k + 3], 'lineal', { x: 18, z: 30 }, { x: 15, z: 25 + 50 / 13 });
    expect(invaden(segs, pieza, 0)).toEqual([]);
    expect(rapidosPorElMaterial(segs, pieza, 50)).toEqual([]);
  });

  it('pág. 366: el avance activo tras el ciclo es el último programado: H si hay acabado, si no F de la pasada final', () => {
    const base = 'G00 X30 Z60 F0.5\nG68 X0 Z50 C4 D1 L1 M1';
    const resto = ` S10 E20\n${PERFIL_ESCALONES}`;
    expect(ejecutar(`${base} F0.3 H0.1${resto}`).pasos[1].despues.avance).toBe(0.1);
    expect(ejecutar(`${base} F0.3${resto}`).pasos[1].despues.avance).toBe(0.3);
    expect(ejecutar(`${base} H0.1${resto}`).pasos[1].despues.avance).toBe(0.1);
    // Sin F ni H el desbaste va al avance de antes de la llamada (K, pág. 361): no cambia.
    expect(ejecutar(`${base}${resto}`).pasos[1].despues.avance).toBe(0.5);
    expect(ejecutar(`${base} F0 H0${resto}`).pasos[1].despues.avance).toBe(0.5);
  });

  it('págs. 357 y 365 (D-022): los bloques del perfil que se ejecutan por el flujo normal llevan un aviso, una vez por bloque', () => {
    const t = ejecutar('G00 X30 Z60\nG68 X0 Z50 C4 D1 L1 M1 S10 E20\nN10 G01 X10\nZ30\nX20\nN20 Z10\nM30');
    for (const i of [2, 3, 4, 5]) {
      expect(tipos(t, i)).toEqual(['pendienteValidar']);
      esperaPendiente(t, 'D-022', i);
    }
    expect(tipos(t, 6)).toEqual([]);
    // Saltado con GOTO o tras M30, sin aviso.
    const s = ejecutar(`G00 X30 Z60\nG68 X0 Z50 C4 D1 L1 M1 S10 E20\n${PERFIL_ESCALONES}`);
    expect(s.pasos.flatMap((p) => p.incidencias)).toEqual([]);
  });

  it('pág. 366: asume G00, G40 y G90 al acabar', () => {
    const t = ejecutar('G00 G42 X30 Z60\nG91 G68 X0 Z50 C4 D1 L1 M1 S10 E20\nM30\nN10 G90 G01 X10\nZ30\nX20\nN20 Z10');
    expect(t.pasos[1].segmentos.length).toBeGreaterThan(0);
    const d = t.pasos[1].despues;
    expect(d.compRadio).toBe('ninguna');
    expect(d.movimiento).toBe('G00');
    expect(d.cotas).toBe('absolutas');
  });

  it('pág. 357: los bloques del perfil no se ejecutan otra vez si el programa salta sobre ellos (GOTO)', () => {
    const t = ejecutar('G00 X30 Z60\nG68 X0 Z50 C4 D1 L1 M1 S10 E20\n(GOTO N30)\nN10 G01 X10\nZ30\nX20\nN20 Z10\nN30 M30');
    expect(t.pasos.map((p) => p.indiceBloque)).toEqual([0, 1, 2, 7]);
    expect(pasadas(t.pasos[1].segmentos, 'z', 'x', 60)).toHaveLength(8);
  });

  describe('errores del CNC (cicloInvalido)', () => {
    const inv = (prog: string, texto: string): void => {
      const t = ejecutar(prog);
      expect(tipos(t)).toEqual(['cicloInvalido']);
      expect(t.pasos[1].incidencias[0].detalle).toContain(texto);
      expect(t.pasos[1].segmentos).toEqual([]);
      expect(t.pasos[1].despues.posicion).toEqual(t.pasos[0].despues.posicion);
    };
    it('pág. 359: C0', () => inv(`G00 X30 Z60\nG68 X0 Z50 C0 L1 M1 S10 E20\n${PERFIL_ESCALONES}`, 'pág. 359'));
    it('pág. 366: punto de llamada a menos de L del perfil según X', () => inv(`G00 X21 Z60\nG68 X0 Z50 C4 L1 M1 S10 E20\n${PERFIL_ESCALONES}`, 'pág. 366'));
    it('pág. 366: punto de llamada a menos de M del perfil según Z', () => inv(`G00 X30 Z51\nG68 X0 Z50 C4 L1 M1 S10 E20\n${PERFIL_ESCALONES}`, 'pág. 366'));
    it('pág. 365: no existe la etiqueta E', () => inv(`G00 X30 Z60\nG68 X0 Z50 C4 L1 M1 S10 E99\n${PERFIL_ESCALONES}`, 'N99'));
    it('pág. 365: alto nivel dentro del perfil (norma 3)', () => inv('G00 X30 Z60\nG68 X0 Z50 C4 L1 M1 S10 E20\nM30\nN10 G01 X10\n(P1=3)\nN20 Z10', 'norma 3'));
    it('pág. 365: programación paramétrica (norma 3)', () => inv('G00 X30 Z60\nG68 X0 Z50 C4 L1 M1 S10 E20\nM30\nN10 G01 XP1\nN20 Z10', 'norma 3'));
    it('pág. 365: otro ciclo fijo dentro del perfil (norma 4)', () => inv('G00 X30 Z60\nG68 X0 Z50 C4 L1 M1 S10 E20\nM30\nN10 G01 X10\nG81 X10 Z50 Q20 R30 C2\nN20 Z10', 'norma 4'));
    it('pág. 365: traslado de origen dentro del perfil (norma 2)', () => inv('G00 X30 Z60\nG68 X0 Z50 C4 L1 M1 S10 E20\nM30\nN10 G01 X10\nG54\nN20 Z10', 'norma 2'));
  });

  it('pág. 365 (D-025): una función que no está en la lista del perfil se ignora con aviso (el manual no dice que dé error)', () => {
    const t = ejecutar('G00 X30 Z60\nG68 X0 Z50 C4 L1 M1 S10 E20\nM30\nN10 G41 G01 X10\nN20 Z10');
    expect(tipos(t)).toEqual(['pendienteValidar']);
    esperaPendiente(t, 'D-025');
    expect(t.pasos[1].incidencias[0].detalle).toContain('G41');
    expect(t.pasos[1].incidencias[0].detalle).toContain('pág. 365');
    expect(pasadas(t.pasos[1].segmentos, 'z', 'x', 60).length).toBeGreaterThan(0);
  });

  it('pág. 361: el perfil en otro programa (Q) no se simula; termina en el punto de llamada', () => {
    const t = ejecutar(`G00 X30 Z60\nG68 X0 Z50 C4 L1 M1 S10 E20 Q123\n${PERFIL_ESCALONES}`);
    expect(tipos(t)).toEqual(['noSimulado']);
    expect(t.pasos[1].despues.posicion).toEqual({ x: 30, y: 0, z: 60 });
  });

  it('pág. 307: redondeo G36 entre dos rectas del perfil: el acabado H lo recorre en arco', () => {
    const t = ejecutar('G00 X30 Z60\nG68 X0 Z50 C4 D1 L1 M1 H0.1 S10 E20\nM30\nN10 G01 G36 R2 X10\nN20 Z10');
    expect(tipos(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    const arco = segs.filter((s) => s.tipo === 'arco');
    expect(arco).toHaveLength(1);
    esperaTramo(arco[0], 'arco', { x: 8, z: 50 }, { x: 10, z: 48 });
    expect(arco[0].sentido).toBe('antihorario');
    expect(arco[0].centro!.z).toBeCloseTo(48, 9);
    expect(arco[0].centro!.x).toBeCloseTo(8, 9);
  });
});

// ---------------------------------------------------------------- G69

describe('G69 desbastado en el eje Z (págs. 367-375)', () => {
  it('pág. 367 en diámetros: pasadas según X a paso C en Z; X en diámetros se pasa a radio; vuelve al punto de llamada', () => {
    // El perfil en escalones de G68 girado: de (X100 Z0) a (X20 Z20) en diámetros, llamada en X120 Z30.
    const t = ejecutar('G00 X120 Z30\nG69 X100 Z0 C4 D1 L1 M1 S10 E20\nM30\nN10 G01 Z10\nX60\nZ20\nN20 X20', {});
    expect(tipos(t)).toEqual(['pendienteValidar']);
    const segs = t.pasos[1].segmentos;
    const ps = pasadas(segs, 'x', 'z', 60);
    esperaLista(ps.map((p) => p.nivel), NIVELES);
    esperaLista(ps.map((p) => p.fin), FINES);
    esperaTramo(segs[0], 'rapido', { x: 60, z: 30 }, { x: 60, z: 26 });
    esperaTramo(segs[1], 'lineal', { x: 60, z: 26 }, { x: 11, z: 26 });
    esperaTramo(segs[2], 'rapido', { x: 11, z: 26 }, { x: 12, z: 27 });
    expect(t.pasos[1].despues.posicion).toEqual({ x: 60, y: 0, z: 30 });
    // Con cotas en diámetros D (1) se toma en radios (D-014).
    esperaPendiente(t, 'D-014');
    const pieza: PZ[] = [[0, 50], [10, 50], [10, 30], [20, 30], [20, 10], [0, 10]];
    expect(invaden(segs, pieza, 1, 1)).toEqual([]);
  });

  it('pág. 367 (sin M): arco G02 del perfil; cambiar Z por X invierte el sentido de giro y el acabado H lo recorre en G02', () => {
    // El arco de la prueba de G68 con X y Z cambiados: de (X50, Z0) a (X40, Z10), centro (X40, Z0).
    const t = ejecutar('G00 X60 Z20\nG69 X50 Z0 C4 D1 L1 H0.1 S10 E20\nM30\nN10 G02 X40 Z10 I-10 K0\nN20 G01 X10');
    expect(tipos(t)).toEqual([]);
    const segs = t.pasos[1].segmentos;
    const ps = pasadas(segs, 'x', 'z', 60);
    esperaLista(ps.map((p) => p.nivel), [16, 12, 8, 4, 1]);
    esperaLista(ps.map((p) => p.fin), [11, 11, 40 + Math.sqrt(57), 40 + Math.sqrt(105), 40 + Math.sqrt(120)]);
    const arcos = segs.filter((s) => s.tipo === 'arco');
    expect(arcos).toHaveLength(1);
    esperaTramo(arcos[0], 'arco', { x: 50, z: 0 }, { x: 40, z: 10 });
    expect(arcos[0].sentido).toBe('horario');
  });

  it('pág. 367: C0 da error', () => {
    const t = ejecutar('G00 X60 Z30\nG69 X50 Z0 C0 L1 M1 S10 E20\nM30\nN10 G01 Z10\nN20 X10');
    expect(tipos(t)).toEqual(['cicloInvalido']);
    expect(t.pasos[1].incidencias[0].detalle).toContain('pág. 367');
  });
});

// ---------------------------------------------------------------- G66

describe('G66 seguimiento de perfil (págs. 352-358)', () => {
  // Perfil: de (Z50, X10) a Z30, rampa a (Z20, X20) y recta hasta Z0. Sin M: pasadas equidistantes.
  const PERFIL = 'M30\nN10 G01 Z30\nX20 Z20\nN20 Z0';

  it('pág. 355: sin M, pasadas equidistantes a I − C, I − 2C… y la última a L; acabado H por el perfil; G00 de vuelta al punto de llamada (D-024)', () => {
    const t = ejecutar(`G00 X40 Z60\nG66 X10 Z50 I6 C2 A0 L1 H0.1 S10 E20\n${PERFIL}`);
    expect(tipos(t)).toEqual(['pendienteValidar']);
    esperaPendiente(t, 'D-024');
    const segs = t.pasos[1].segmentos;
    // Cada pasada: 1-2 en G00, el perfil desplazado (recta, rampa, arco de la esquina convexa, recta) y 3-1 en G00.
    const inicios = segs.filter((s) => s.tipo === 'rapido' && cerca(s.desde.z, 60) && cerca(s.desde.x, 40));
    esperaLista(inicios.map((s) => s.hasta.x), [14, 12, 11, 10]);
    expect(segs).toHaveLength(3 * 6 + 5);
    esperaTramo(segs[1], 'lineal', { x: 14, z: 50 }, { x: 14, z: 30 + 4 * (Math.SQRT2 - 1) });
    expect(segs[3].tipo).toBe('arco');
    esperaTramo(segs[4], 'lineal', { x: 24, z: 20 }, { x: 24, z: 0 });
    esperaTramo(segs[5], 'rapido', { x: 24, z: 0 }, { x: 40, z: 60 });
    // Acabado por el perfil.
    esperaTramo(segs[19], 'lineal', { x: 10, z: 50 }, { x: 10, z: 30 });
    esperaTramo(segs.at(-1)!, 'rapido', { x: 20, z: 0 }, { x: 40, z: 60 });
    expect(t.pasos[1].despues.posicion).toEqual({ x: 40, y: 0, z: 60 });
    expect(t.pasos[1].despues.compRadio).toBe('ninguna');
    expect(marcados(segs, 'D-024')).toHaveLength(segs.length);
    expect(invaden(segs, [[50, 10], [30, 10], [20, 20], [0, 20], [0, 0], [50, 0]], 0)).toEqual([]);
  });

  it('págs. 355-356: si la vuelta 3-1 chocaría con la pieza se hace en dos G00 (3-4 y 4-1)', () => {
    const t = ejecutar('G00 X40 Z60\nG66 X10 Z50 I6 C2 A0 L1 S10 E20\nM30\nN10 G01 Z40\nX30\nZ30\nX10\nN20 Z0');
    const segs = t.pasos[1].segmentos;
    const i = segs.findIndex((s) => s.tipo === 'rapido' && cerca(s.desde.z, 0));
    esperaTramo(segs[i], 'rapido', { x: 14, z: 0 }, { x: 40, z: 0 });
    esperaTramo(segs[i + 1], 'rapido', { x: 40, z: 0 }, { x: 40, z: 60 });
  });

  it('pág. 358: el avance activo tras el ciclo es el de acabado H si lo hay; si no, no cambia', () => {
    expect(ejecutar(`G00 X40 Z60 F0.5\nG66 X10 Z50 I6 C2 A0 L1 H0.1 S10 E20\n${PERFIL}`).pasos[1].despues.avance).toBe(0.1);
    expect(ejecutar(`G00 X40 Z60 F0.5\nG66 X10 Z50 I6 C2 A0 L1 S10 E20\n${PERFIL}`).pasos[1].despues.avance).toBe(0.5);
  });

  it('pág. 352: si I no es mayor que la demasía solo se hace el acabado', () => {
    const t = ejecutar(`G00 X40 Z60\nG66 X10 Z50 I1 C2 A0 L1 H0.1 S10 E20\n${PERFIL}`);
    expect(t.pasos[1].segmentos).toHaveLength(5);
  });

  it('pág. 352: C0 da error; pág. 358: punto de llamada a menos de I del perfil da error', () => {
    expect(tipos(ejecutar(`G00 X40 Z60\nG66 X10 Z50 I6 C0 A0 L1 S10 E20\n${PERFIL}`))).toEqual(['cicloInvalido']);
    const t = ejecutar(`G00 X25 Z60\nG66 X10 Z50 I6 C2 A0 L1 S10 E20\n${PERFIL}`);
    expect(tipos(t)).toEqual(['cicloInvalido']);
    expect(t.pasos[1].incidencias[0].detalle).toContain('pág. 358');
  });

  it('pág. 353: con M las pasadas no son equidistantes y el manual no dice cómo son: no se dibuja (D-024)', () => {
    const t = ejecutar(`G00 X40 Z60\nG66 X10 Z50 I6 C2 A0 L1 M1 S10 E20\n${PERFIL}`);
    expect(tipos(t)).toEqual(['noSimulado']);
    expect(t.pasos[1].incidencias[0].idDuda).toBe('D-024');
    expect(t.pasos[1].despues.posicion).toEqual({ x: 40, y: 0, z: 60 });
  });
});
