import { describe, it, expect } from 'vitest';
import {
  encajar, aPantalla, aMundo, zoomEn, desplazar, encajarAnimado,
  ESCALA_MIN, ESCALA_MAX, type Caja, type Camara,
} from '../../../src/ui/visor2d/camara';

const finita = (c: Camara) =>
  Number.isFinite(c.escala) && Number.isFinite(c.origenH) && Number.isFinite(c.origenV) && c.escala > 0;

describe('cámara 2D: conversión', () => {
  it('ida y vuelta aMundo(aPantalla(p)) coincide con p', () => {
    const cam: Camara = { escala: 3.7, origenH: -12, origenV: 40 };
    for (const [h, v] of [[0, 0], [-50, 25], [123.4, -9.9]]) {
      const p = aPantalla(cam, 800, 600, h, v);
      const m = aMundo(cam, 800, 600, p.x, p.y);
      expect(m.h).toBeCloseTo(h, 9);
      expect(m.v).toBeCloseTo(v, 9);
    }
  });

  it('el origen de la cámara cae en el centro y V crece hacia arriba', () => {
    const cam: Camara = { escala: 2, origenH: 10, origenV: 5 };
    expect(aPantalla(cam, 400, 200, 10, 5)).toEqual({ x: 200, y: 100 });
    expect(aPantalla(cam, 400, 200, 11, 6)).toEqual({ x: 202, y: 98 });
  });
});

describe('cámara 2D: encajar', () => {
  it('deja la caja dentro con su margen y misma escala en ambos ejes', () => {
    const caja: Caja = { minH: -100, maxH: 0, minV: 0, maxV: 30 };
    const cam = encajar(caja, 800, 600, 32);
    const a = aPantalla(cam, 800, 600, caja.minH, caja.maxV);
    const b = aPantalla(cam, 800, 600, caja.maxH, caja.minV);
    expect(a.x).toBeGreaterThanOrEqual(32 - 1e-9);
    expect(a.y).toBeGreaterThanOrEqual(32 - 1e-9);
    expect(b.x).toBeLessThanOrEqual(800 - 32 + 1e-9);
    expect(b.y).toBeLessThanOrEqual(600 - 32 + 1e-9);
    // la dimensión limitante toca el margen (100 mm de ancho)
    expect(a.x).toBeCloseTo(32, 6);
    // proporción: 100 mm de ancho y 30 mm de alto con la misma escala
    expect((b.x - a.x) / (b.y - a.y)).toBeCloseTo(100 / 30, 6);
    expect(cam.origenH).toBeCloseTo(-50, 9);
    expect(cam.origenV).toBeCloseTo(15, 9);
  });

  it('una caja de un solo punto da una cámara finita centrada en él', () => {
    const cam = encajar({ minH: 5, maxH: 5, minV: 7, maxV: 7 }, 800, 600);
    expect(finita(cam)).toBe(true);
    expect(cam.origenH).toBe(5);
    expect(cam.origenV).toBe(7);
  });

  it('lados menores de 1 mm se tratan como 1 mm', () => {
    const cam = encajar({ minH: 0, maxH: 0.001, minV: 0, maxV: 0 }, 132, 132, 32);
    expect(cam.escala).toBeCloseTo(68, 9); // (132 - 2·32) px útiles / 1 mm
  });

  it('todos los tramos en la misma cota (altura cero) no producen infinitos', () => {
    const cam = encajar({ minH: -20, maxH: 0, minV: 10, maxV: 10 }, 800, 600);
    expect(finita(cam)).toBe(true);
  });

  it('cotas de 10 000 mm junto a décimas siguen dentro de los límites', () => {
    const cam = encajar({ minH: 0, maxH: 10000, minV: 0, maxV: 0.1 }, 800, 600);
    expect(finita(cam)).toBe(true);
    expect(cam.escala).toBeGreaterThanOrEqual(ESCALA_MIN);
    expect(cam.escala).toBeLessThanOrEqual(ESCALA_MAX);
  });

  it('una caja vacía (min > max) da la cámara por defecto finita', () => {
    const cam = encajar({ minH: 1, maxH: -1, minV: 0, maxV: 0 }, 800, 600);
    expect(finita(cam)).toBe(true);
  });

  it('NaN o infinito en la caja dan una cámara finita', () => {
    const malas: Caja[] = [
      { minH: NaN, maxH: 1, minV: 0, maxV: 1 },
      { minH: 0, maxH: Infinity, minV: 0, maxV: 1 },
      { minH: -Infinity, maxH: Infinity, minV: -Infinity, maxV: Infinity },
      { minH: Infinity, maxH: -Infinity, minV: Infinity, maxV: -Infinity },
    ];
    for (const c of malas) expect(finita(encajar(c, 800, 600))).toBe(true);
  });

  it('tamaños en px cero, negativos o NaN no producen NaN', () => {
    const caja: Caja = { minH: 0, maxH: 50, minV: 0, maxV: 20 };
    for (const [w, h] of [[0, 0], [-10, 300], [300, -5], [NaN, NaN], [Infinity, 100], [10, 10]]) {
      const cam = encajar(caja, w, h, 32);
      expect(finita(cam)).toBe(true);
      expect(cam.escala).toBeGreaterThanOrEqual(ESCALA_MIN);
      const p = aPantalla(cam, w, h, 3, 4);
      expect(Number.isFinite(p.x) && Number.isFinite(p.y)).toBe(true);
      const m = aMundo(cam, w, h, 3, 4);
      expect(Number.isFinite(m.h) && Number.isFinite(m.v)).toBe(true);
    }
  });

  it('margen negativo o NaN se trata como cero', () => {
    expect(finita(encajar({ minH: 0, maxH: 10, minV: 0, maxV: 10 }, 400, 400, -50))).toBe(true);
    expect(finita(encajar({ minH: 0, maxH: 10, minV: 0, maxV: 10 }, 400, 400, NaN))).toBe(true);
  });
});

describe('cámara 2D: zoom y desplazamiento', () => {
  it('zoomEn mantiene fijo el punto bajo el puntero', () => {
    const cam: Camara = { escala: 4, origenH: 10, origenV: -3 };
    const antes = aMundo(cam, 800, 600, 200, 450);
    const nueva = zoomEn(cam, 1.7, 200, 450, 800, 600);
    expect(nueva.escala).toBeCloseTo(4 * 1.7, 9);
    const despues = aMundo(nueva, 800, 600, 200, 450);
    expect(despues.h).toBeCloseTo(antes.h, 9);
    expect(despues.v).toBeCloseTo(antes.v, 9);
  });

  it('el zoom respeta los límites de escala', () => {
    const cam: Camara = { escala: 1000, origenH: 0, origenV: 0 };
    expect(zoomEn(cam, 1e9, 10, 10, 800, 600).escala).toBe(ESCALA_MAX);
    expect(zoomEn(cam, 1e-12, 10, 10, 800, 600).escala).toBe(ESCALA_MIN);
    expect(ESCALA_MIN).toBe(0.01);
    expect(ESCALA_MAX).toBe(2000);
  });

  it('con la escala en el límite el punto del puntero sigue fijo', () => {
    const cam: Camara = { escala: 1900, origenH: 2, origenV: 2 };
    const antes = aMundo(cam, 800, 600, 100, 100);
    const nueva = zoomEn(cam, 50, 100, 100, 800, 600);
    const despues = aMundo(nueva, 800, 600, 100, 100);
    expect(despues.h).toBeCloseTo(antes.h, 9);
    expect(despues.v).toBeCloseTo(antes.v, 9);
  });

  it('factor NaN, cero o negativo no rompe la cámara', () => {
    const cam: Camara = { escala: 5, origenH: 1, origenV: 1 };
    for (const f of [NaN, 0, -2, Infinity]) {
      expect(finita(zoomEn(cam, f, 10, 10, 800, 600))).toBe(true);
    }
    expect(finita(zoomEn(cam, 2, NaN, NaN, 0, 0))).toBe(true);
  });

  it('desplazar mueve el contenido con el arrastre (V hacia arriba)', () => {
    const cam: Camara = { escala: 2, origenH: 0, origenV: 0 };
    const antes = aPantalla(cam, 800, 600, 5, 5);
    const nueva = desplazar(cam, 30, -20);
    const despues = aPantalla(nueva, 800, 600, 5, 5);
    expect(despues.x - antes.x).toBeCloseTo(30, 9);
    expect(despues.y - antes.y).toBeCloseTo(-20, 9);
    expect(finita(desplazar(cam, NaN, Infinity))).toBe(true);
  });
});

describe('cámara 2D: encajarAnimado', () => {
  const desde: Camara = { escala: 1, origenH: 0, origenV: 0 };
  const hasta: Camara = { escala: 100, origenH: 40, origenV: -20 };

  it('en t=0 y t=1 devuelve los extremos', () => {
    const a = encajarAnimado(desde, hasta, 0);
    const b = encajarAnimado(desde, hasta, 1);
    expect(a.escala).toBeCloseTo(1, 9);
    expect(b.escala).toBeCloseTo(100, 9);
    expect(b.origenH).toBeCloseTo(40, 9);
    expect(b.origenV).toBeCloseTo(-20, 9);
  });

  it('interpola la escala de forma logarítmica', () => {
    const m = encajarAnimado(desde, hasta, 0.5);
    expect(m.escala).toBeCloseTo(10, 9); // media geométrica, no 50,5
    expect(m.origenH).toBeCloseTo(20, 9);
    expect(m.origenV).toBeCloseTo(-10, 9);
  });

  it('t fuera de 0–1 o NaN se acota', () => {
    expect(encajarAnimado(desde, hasta, -3).escala).toBeCloseTo(1, 9);
    expect(encajarAnimado(desde, hasta, 7).escala).toBeCloseTo(100, 9);
    expect(finita(encajarAnimado(desde, hasta, NaN))).toBe(true);
  });
});
