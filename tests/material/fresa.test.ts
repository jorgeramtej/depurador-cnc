import { describe, expect, it } from 'vitest';
import { PiezaFresa } from '../../src/material/fresa';
import type { BrutoPrisma } from '../../src/validador/material-fresa';
import { lin3, pos, rap } from './ayuda';
import type { Segmento } from '../../src/nucleo/trayectoria';

const PLACA: BrutoPrisma = { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } };

/** Número de celdas de una columna (x fijo) con cota ≤ z, por su altura en mm. */
function anchoCortado(p: PiezaFresa, x: number, z: number): number {
  let n = 0;
  for (let iy = 0; iy < p.ny; iy++) {
    const ix = Math.floor((x - p.bruto.min.x) / p.celda);
    if (p.cotas[iy * p.nx + ix]! <= z + 1e-4) n++;
  }
  return n * p.celda;
}

describe('PiezaFresa', () => {
  it('celda = max(0,2 mm, lado mayor / 400) y cotas iniciales en la cara superior', () => {
    const p = new PiezaFresa(PLACA);
    expect(p.celda).toBeCloseTo(0.25);
    expect(p.nx).toBe(400);
    expect(p.ny).toBe(240);
    expect(p.alturaEn(50, 30)).toBe(0);
    expect(p.alturaEn(-1, 30)).toBeNull();
    expect(new PiezaFresa({ ...PLACA, max: { x: 10, y: 6, z: 0 } }).celda).toBe(0.2);
  });
  it('ranura recta: el ancho es el diámetro de la fresa ± una celda', () => {
    const p = new PiezaFresa(PLACA);
    expect(p.quitar(lin3(10, 30, -3, 90, 30, -3), 4)).toBe(true);
    expect(Math.abs(anchoCortado(p, 50, -3) - 8)).toBeLessThanOrEqual(p.celda);
    expect(p.alturaEn(50, 30)).toBeCloseTo(-3);
    expect(p.alturaEn(50, 35)).toBe(0);
    // Los extremos son redondos: a 4 mm del inicio llega la fresa entera, antes no.
    expect(p.alturaEn(6.2, 30)).toBeCloseTo(-3);
    expect(p.alturaEn(5.5, 33)).toBe(0);
  });
  it('los rápidos no quitan y solo se baja', () => {
    const p = new PiezaFresa(PLACA);
    expect(p.quitar(rap(0, 0, 0, 0), 3)).toBe(false);
    p.quitar(lin3(10, 30, -5, 90, 30, -5), 3);
    const v = p.version;
    expect(p.quitar(lin3(10, 30, -2, 90, 30, -2), 3)).toBe(false);
    expect(p.version).toBe(v);
    expect(p.alturaEn(50, 30)).toBeCloseTo(-5);
  });
  it('cajera por arcos: un anillo, con la isla central intacta', () => {
    const p = new PiezaFresa(PLACA);
    const circulo: Segmento = {
      tipo: 'arco', desde: pos(60, 30, -3), hasta: pos(60, 30, -3), centro: pos(50, 30, -3), sentido: 'antihorario', plano: 'XY', herramienta: 1, indiceBloque: 0,
    };
    p.quitar(circulo, 3);
    expect(p.alturaEn(50, 30)).toBe(0); // isla (radio 10 − 3 = 7)
    expect(p.alturaEn(50, 40)).toBeCloseTo(-3); // sobre la trayectoria
    expect(p.alturaEn(50, 30 + 8.5)).toBeCloseTo(-3);
    expect(p.alturaEn(50, 30 + 13.5)).toBe(0); // fuera
    expect(p.alturaEn(50, 30 + 6.5)).toBe(0);
  });
  it('agujero pasante: la cota se queda en min.z y la celda cuenta como vacía', () => {
    const p = new PiezaFresa(PLACA);
    p.quitar(lin3(20, 20, 2, 20, 20, -25), 3);
    expect(p.alturaEn(20, 20)).toBe(-20);
    const ix = Math.floor(20 / p.celda), iy = Math.floor(20 / p.celda);
    expect(p.hayMaterial(ix, iy)).toBe(false);
    expect(p.hayMaterial(ix + 20, iy)).toBe(true);
    expect(p.alturaEn(20, 20 + 2.5)).toBe(-20);
    expect(p.alturaEn(20, 20 + 3.5)).toBe(0);
  });
  it('hélice: la cota baja con el ángulo', () => {
    const p = new PiezaFresa(PLACA);
    const helice: Segmento = {
      tipo: 'arco', desde: pos(60, 30, 0), hasta: pos(60, 30, -6), centro: pos(50, 30, 0), sentido: 'antihorario', plano: 'XY', herramienta: 1, indiceBloque: 0,
    };
    p.quitar(helice, 2);
    // A 90° (50, 40) la fresa lleva −1,5; las celdas dentro de su disco ven hasta unos 0,2 rad más.
    const z = p.alturaEn(50, 40)!;
    expect(z).toBeLessThan(-1.4);
    expect(z).toBeGreaterThan(-2.2);
    expect(p.alturaEn(60, 30)).toBeCloseTo(-6, 0);
  });
  it('arco en el plano XZ (G18): se discretiza con su Z', () => {
    const p = new PiezaFresa(PLACA);
    // Semicírculo en XZ, de (30,30,-10) a (50,30,-10) por abajo (centro (40,30,-10)), pasando por z=-20.
    const arco: Segmento = {
      tipo: 'arco', desde: pos(30, 30, -10), hasta: pos(50, 30, -10), centro: pos(40, 30, -10), sentido: 'horario', plano: 'ZX', herramienta: 1, indiceBloque: 0,
    };
    p.quitar(arco, 1);
    const z = p.alturaEn(40, 30)!;
    expect(z).toBe(-20); // pasa por Z−20, la cara inferior: agujero pasante
  });
  it('clonar es independiente', () => {
    const p = new PiezaFresa(PLACA);
    const c = p.clonar();
    c.quitar(lin3(10, 30, -3, 90, 30, -3), 4);
    expect(p.alturaEn(50, 30)).toBe(0);
    expect(c.alturaEn(50, 30)).toBeCloseTo(-3);
    expect(p.version).toBe(0);
    expect(c.version).toBe(1);
  });
});
