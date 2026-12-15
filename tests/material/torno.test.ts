import { describe, expect, it } from 'vitest';
import { PiezaTorno } from '../../src/material/torno';
import type { Herramienta } from '../../src/validador/regla';
import { arco, BARRA, lin, rap } from './ayuda';

const T = (extra: Partial<Herramienta> = {}): Herramienta => ({ numero: 1, tipo: 'exterior', ...extra });
const SIN_TIPO: Herramienta = { numero: 1 };
const nuevo = (): PiezaTorno => new PiezaTorno(BARRA);
const cerca = (a: number, b: number, tol = 0.15): void => expect(Math.abs(a - b)).toBeLessThanOrEqual(tol);

describe('PiezaTorno: bruto', () => {
  it('rodajas de 0,1 mm, todo el bruto con material, también dentro del plato', () => {
    const p = nuevo();
    expect(p.nRodajas).toBe(800);
    expect(p.intervalosEn(0.5)).toEqual([[0, 25]]);
    expect(p.intervalosEn(-70)).toEqual([[0, 25]]);
    expect(p.intervalosEn(2)).toEqual([]);
  });
  it('como mucho 4000 rodajas, más anchas', () => {
    const p = new PiezaTorno({ ...BARRA, longitud: 1000 });
    expect(p.nRodajas).toBe(4000);
    expect(p.ancho).toBeCloseTo(0.25);
  });
});

describe('PiezaTorno: cilindrado y refrentado', () => {
  it('cilindrado con escalón', () => {
    const p = nuevo();
    p.quitar(lin(2, 20, -30, 20), T());
    p.quitar(lin(-30, 20, -30, 26), T()); // retirada
    p.quitar(lin(2, 15, -10, 15), T());
    expect(p.radioExteriorEn(-5)).toBe(15);
    expect(p.radioExteriorEn(-20)).toBe(20);
    expect(p.radioExteriorEn(-29.95)).toBe(20);
    expect(p.radioExteriorEn(-30.05)).toBe(25);
    expect(p.radioExteriorEn(-50)).toBe(25);
  });
  it('los rápidos no quitan nada', () => {
    const p = nuevo();
    p.quitar(rap(2, 20, -30, 20), T());
    expect(p.version).toBe(0);
    expect(p.radioExteriorEn(-5)).toBe(25);
  });
  it('el refrentado limpia las creces de la cara y solo ellas', () => {
    const p = nuevo();
    p.quitar(lin(0, 26, 0, 0), T());
    expect(p.intervalosEn(0.95)).toEqual([]);
    expect(p.intervalosEn(0.05)).toEqual([]);
    expect(p.intervalosEn(-0.05)).toEqual([[0, 25]]);
  });
  it('un refrentado pasado el centro (X negativa) es normal', () => {
    const p = nuevo();
    p.quitar(lin(0, 26, 0, -1), T());
    expect(p.intervalosEn(0.5)).toEqual([]);
    expect(p.radioExteriorEn(-1)).toBe(25);
  });
  it('un escalón hacia dentro tras cilindrar (hombro) no se come el material de +Z', () => {
    const p = new PiezaTorno({ ...BARRA, diametro: 60 });
    p.quitar(lin(2, 25, -20, 25), T());
    p.quitar(lin(-20, 25, -20, 20), T()); // escalón: la pieza tiene Ø50 delante
    p.quitar(lin(-20, 20, -40, 20), T());
    expect(p.radioExteriorEn(-10)).toBe(25);
    expect(p.radioExteriorEn(-0.5)).toBe(25);
    expect(p.radioExteriorEn(-30)).toBe(20);
  });
  it('contorno con arco y garganta: el perfil sale como el programado', () => {
    const p = nuevo();
    p.quitar(lin(0, 26, 0, 0), T()); // refrentado
    p.quitar(lin(0, 10, 0, 18), T());
    p.quitar(arco(0, 18, -2, 20, -2, 18, 'antihorario'), T());
    p.quitar(lin(-2, 20, -10, 20), T());
    p.quitar(lin(-10, 20, -12, 15), T()); // baja a la garganta
    p.quitar(lin(-12, 15, -14, 15), T());
    p.quitar(lin(-14, 15, -16, 20), T());
    p.quitar(lin(-16, 20, -30, 20), T());
    p.quitar(lin(-30, 20, -30, 26), T());
    cerca(p.radioExteriorEn(-1), 18 + Math.sqrt(3), 0.12);
    expect(p.radioExteriorEn(-5)).toBe(20);
    expect(p.radioExteriorEn(-9)).toBe(20); // el lado +Z de la garganta es pieza
    cerca(p.radioExteriorEn(-11), 17.5, 0.3);
    expect(p.radioExteriorEn(-13)).toBe(15);
    cerca(p.radioExteriorEn(-15), 17.5, 0.3);
    expect(p.radioExteriorEn(-20)).toBe(20);
    expect(p.radioExteriorEn(-40)).toBe(25);
  });
  it('interior: quita el radio menor que el de la trayectoria', () => {
    const p = nuevo();
    p.quitar(lin(2, 8, -30, 8), T({ tipo: 'interior' }));
    expect(p.intervalosEn(-10)).toEqual([[8, 25]]);
    expect(p.intervalosEn(-40)).toEqual([[0, 25]]);
  });
});

describe('PiezaTorno: ranurar, taladrar y roscar', () => {
  it('ranura con el ancho de la plaquita (esquina izquierda programada)', () => {
    const p = nuevo();
    p.quitar(lin(-20, 26, -20, 15), T({ tipo: 'ranurar', ancho: 3 }));
    expect(p.radioExteriorEn(-18.5)).toBe(15);
    expect(p.radioExteriorEn(-20.05)).toBe(25);
    expect(p.radioExteriorEn(-16.9)).toBe(25);
  });
  it('un ciclo G88 sin tipo se trata como ranurar y pide el ancho', () => {
    const p = nuevo();
    expect(p.quitar(lin(-20, 26, -20, 15, { deCiclo: 'G88' }), SIN_TIPO)).toBe('sinAncho');
    expect(p.version).toBe(0);
    expect(p.quitar(lin(-20, 26, -20, 15, { deCiclo: 'G88' }), { ...SIN_TIPO, ancho: 3 })).toBeNull();
    expect(p.radioExteriorEn(-19)).toBe(15);
  });
  it('tronzado: la plaquita llega a X0 y separa la pieza', () => {
    const p = nuevo();
    p.quitar(lin(-30, 26, -30, 0), T({ tipo: 'ranurar', ancho: 3 }));
    expect(p.intervalosEn(-28)).toEqual([]);
    expect(p.intervalosEn(-26.9)).toEqual([[0, 25]]);
    expect(p.intervalosEn(-31)).toEqual([[0, 25]]);
  });
  it('cilindrado con la plaquita de ranurar tiene su ancho', () => {
    const p = nuevo();
    const ranurar = T({ tipo: 'ranurar', ancho: 4 });
    p.quitar(lin(-5, 26, -5, 23), ranurar);
    p.quitar(lin(-5, 23, -10, 23), ranurar);
    expect(p.radioExteriorEn(-5)).toBe(23);
    expect(p.radioExteriorEn(-1.5)).toBe(23); // la plaquita ocupa [z, z + ancho]
    expect(p.radioExteriorEn(-0.5)).toBe(25);
    expect(p.radioExteriorEn(-10.5)).toBe(25);
  });
  it('taladro con broca y mandrinado después', () => {
    const p = nuevo();
    p.quitar(lin(2, 0, -30, 0), T({ tipo: 'broca', diametro: 10 }));
    expect(p.intervalosEn(-10)).toEqual([[5, 25]]);
    expect(p.intervalosEn(-30.5)).toEqual([[0, 25]]);
    p.quitar(lin(2, 8, -20, 8), T({ tipo: 'interior' }));
    expect(p.intervalosEn(-10)).toEqual([[8, 25]]);
    expect(p.intervalosEn(-25)).toEqual([[5, 25]]);
  });
  it('un ciclo de taladrado a X0 es una broca aunque la tabla no diga el tipo', () => {
    const p = nuevo();
    p.quitar(lin(2, 0, -10, 0, { deCiclo: 'G83' }), { ...SIN_TIPO, diametro: 6 });
    expect(p.intervalosEn(-5)).toEqual([[3, 25]]);
  });
  it('broca fuera del eje o sin diámetro: no quita y dice por qué', () => {
    const p = nuevo();
    expect(p.quitar(lin(2, 5, -10, 5), T({ tipo: 'broca', diametro: 6 }))).toBe('fueraDeEje');
    expect(p.quitar(lin(2, 0, -10, 0), T({ tipo: 'broca' }))).toBe('sinDiametro');
    expect(p.quitar(lin(2, 0, -10, 0), T())).toBe('brocaSinDescribir');
    expect(p.version).toBe(0);
  });
  it('ranura frontal (G74 o entrando en la cara por dentro)', () => {
    const a = nuevo();
    a.quitar(lin(2, 15, -10, 15, { deCiclo: 'G74' }), T({ tipo: 'ranurar', ancho: 4 }));
    expect(a.intervalosEn(-5)).toEqual([[0, 11], [15, 25]]);
    expect(a.intervalosEn(-10.5)).toEqual([[0, 25]]);
    const b = nuevo();
    b.quitar(lin(2, 15, -10, 15), T({ tipo: 'ranurar', ancho: 4 }));
    expect(b.intervalosEn(-5)).toEqual([[0, 11], [15, 25]]);
    // Una segunda pasada más honda empieza ya dentro de la ranura.
    b.quitar(lin(-10, 15, -15, 15), T({ tipo: 'ranurar', ancho: 4 }));
    expect(b.intervalosEn(-14)).toEqual([[0, 11], [15, 25]]);
  });
  it('rosca: valles al fondo, crestas intactas y la segunda pasada alineada', () => {
    const p = nuevo();
    p.quitar(lin(5, 24, -20, 24, { pasoRosca: 2 }), T({ tipo: 'roscar' }));
    expect(p.radioExteriorEn(-10.05)).toBe(24); // centro de un anillo
    expect(p.radioExteriorEn(-9.05)).toBe(25); // cresta: queda el diámetro del bruto
    p.quitar(lin(3, 23, -19, 23, { pasoRosca: 2 }), T({ tipo: 'roscar' })); // otra Z de partida
    expect(p.radioExteriorEn(-10.05)).toBe(23);
    cerca(p.radioExteriorEn(-9.05), 23 + Math.sqrt(3), 0.2);
    expect(p.radioExteriorEn(-30)).toBe(25);
  });
  it('rosca interior: simétrica', () => {
    const p = nuevo();
    p.quitar(lin(2, 8, -30, 8), T({ tipo: 'interior' }));
    p.quitar(lin(5, 9, -20, 9, { pasoRosca: 2 }), T({ tipo: 'interior' }));
    expect(p.intervalosEn(-10.05)[0]![0]).toBe(9);
    cerca(p.intervalosEn(-9.05)[0]![0], 8, 0.2);
  });
});

describe('PiezaTorno: consultas', () => {
  it('contorno: un lazo cerrado antihorario con el material a la izquierda', () => {
    const p = nuevo();
    p.quitar(lin(2, 20, -30, 20), T());
    const l = p.contorno();
    expect(l.length).toBe(1);
    const lazo = l[0]!;
    // Rectángulo con el escalón: 6 vértices.
    expect(lazo.length).toBe(6);
    let area = 0;
    for (let k = 0; k < lazo.length; k++) { const a = lazo[k]!, b = lazo[(k + 1) % lazo.length]!; area += a.z * b.r - b.z * a.r; }
    expect(area / 2).toBeGreaterThan(0);
  });
  it('contorno con un taladro ciego: un lazo exterior y otro hueco (horario) si no toca el eje', () => {
    const p = nuevo();
    p.quitar(lin(2, 8, -30, 8), T({ tipo: 'interior' }));
    expect(p.contorno().length).toBe(1);
  });
  it('revolución: pocas polilíneas y pocos vértices, también con un cono', () => {
    const p = nuevo();
    p.quitar(lin(1, 25, -40, 10), T()); // cono
    const rev = p.revolucion();
    const vertices = rev.reduce((s, l) => s + l.puntos.length, 0);
    expect(vertices).toBeLessThan(40);
    expect(rev.every((l) => !l.cerrada)).toBe(true);
    expect(vertices * 64).toBeLessThan(5000);
  });
  it('clonar es independiente y conserva la versión', () => {
    const p = nuevo();
    p.quitar(lin(2, 20, -30, 20), T());
    const c = p.clonar();
    expect(c.version).toBe(p.version);
    c.quitar(lin(2, 10, -30, 10), T());
    expect(c.version).toBeGreaterThan(p.version);
    expect(p.radioExteriorEn(-10)).toBe(20);
    expect(c.radioExteriorEn(-10)).toBe(10);
  });
});

describe('PiezaTorno: hallazgos de la revisión de la fase 6', () => {
  it('sin tipo no quita nada y lo dice; en el aire no avisa', () => {
    const p = nuevo();
    expect(p.quitar(lin(2, 10, -30, 10), SIN_TIPO)).toBe('sinTipo');
    expect(p.quitar(lin(2, 10, -30, 10))).toBe('sinTipo');
    expect(p.radioExteriorEn(-10)).toBe(25);
    expect(p.quitar(lin(2, 30, -30, 30), SIN_TIPO)).toBeNull();
  });
  it('chaflán o collar corto seguidos de una bajada: el material de delante se conserva', () => {
    const a = nuevo();
    for (const t of [lin(2, 20, -20, 20), lin(-20, 20, -21, 19), lin(-21, 19, -21, 15), lin(-21, 15, -30, 15)]) a.quitar(t, T());
    expect(a.radioExteriorEn(-10)).toBeCloseTo(20, 6);
    expect(a.radioExteriorEn(-19)).toBeCloseTo(20, 6);
    expect(a.radioExteriorEn(-25)).toBeCloseTo(15, 6);
    const b = nuevo();
    for (const t of [lin(2, 15, -20, 15), lin(-20, 15, -20, 20), lin(-20, 20, -21.5, 20), lin(-21.5, 20, -21.5, 15), lin(-21.5, 15, -30, 15)]) b.quitar(t, T());
    expect(b.radioExteriorEn(-21)).toBeCloseTo(20, 6);
    expect(b.radioExteriorEn(-10)).toBeCloseTo(15, 6);
  });
  it('refrentar en zigzag con avance o acercarse con avance sigue limpiando la cara', () => {
    const p = nuevo();
    for (const t of [lin(2, 22, 0, 22), lin(0, 22, 0, 0)]) p.quitar(t, T());
    expect(p.radioExteriorEn(0.5)).toBe(0);
    const q = nuevo();
    for (const t of [lin(0, 26, 0, 0), lin(0, 0, -1, 0), lin(-1, 0, -1, 26), lin(-1, 26, -2, 26), lin(-2, 26, -2, 0)]) q.quitar(t, T());
    expect(q.radioExteriorEn(-1.5)).toBe(0);
  });
});
