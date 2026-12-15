import { describe, expect, it } from 'vitest';
import { BARRA, contexto } from '../../tests/validador/ayuda';
import type { Segmento } from '../nucleo/trayectoria';
import { HOLGURA, segmentoCortaRectangulo, type PuntoZX } from './geometria-zx';
import { MaterialTorno, rectanguloBruto } from './material-torno';
import { posicionConocida, primerMovimiento, recorrerTramos } from './recorrido';
import type { ContextoValidacion } from './regla';

/** Ejes X/Z que el intérprete conoce tras cada paso (p. ej. 'xz', 'x' o ''). */
const conocidos = (ctx: ContextoValidacion): string[] =>
  ctx.traza.pasos.map((p) => (['x', 'z'] as const).filter((x) => !p.despues.posicionIncierta.has(x)).join(''));

const corte = (desde: PuntoZX, hasta: PuntoZX): Segmento => ({
  tipo: 'lineal', desde: { x: desde.x, y: 0, z: desde.z }, hasta: { x: hasta.x, y: 0, z: hasta.z }, herramienta: 1, indiceBloque: 0,
});
const hay = (m: MaterialTorno, p: PuntoZX): boolean => m.rectangulos(HOLGURA).some((r) => segmentoCortaRectangulo(p, p, r));

describe('bruto y material que queda (torno)', () => {
  it('el bruto en ZX va de zCara − longitud a zCara, con radio diametro/2', () => {
    expect(rectanguloBruto(BARRA)).toEqual({ zMin: -79, zMax: 1, xMin: -25, xMax: 25 });
  });

  it('sin cortes queda todo el bruto por delante del plato; detrás del plato no cuenta (E062)', () => {
    const m = new MaterialTorno(BARRA);
    expect(hay(m, { z: -10, x: 20 })).toBe(true);
    expect(hay(m, { z: -10, x: 26 })).toBe(false);
    expect(hay(m, { z: -65, x: 10 })).toBe(false);
    expect(hay(m, { z: 0.999, x: 10 })).toBe(false); // a menos de la holgura de la cara
  });

  it('refrentado hasta X0 en Z0 quita todo lo que está delante; cilindrado a radio 23 hasta Z-30 quita lo de encima', () => {
    const m = new MaterialTorno(BARRA);
    m.quitar(corte({ z: 0, x: 27 }, { z: 0, x: 0 }));
    expect(hay(m, { z: 0.5, x: 1 })).toBe(false);
    expect(hay(m, { z: -1, x: 1 })).toBe(true);
    m.quitar(corte({ z: 2, x: 23 }, { z: -30, x: 23 }));
    expect(hay(m, { z: -20, x: 24 })).toBe(false);
    expect(hay(m, { z: -20, x: 22 })).toBe(true);
    expect(hay(m, { z: -31, x: 24 })).toBe(true); // por detrás del escalón sigue el material
  });

  it('un arco de corte quita lo que barre', () => {
    const m = new MaterialTorno(BARRA);
    // Cuarto de arco G03 de (Z0, X10) a (Z-10, X20) con centro en (Z-10, X10).
    m.quitar({ ...corte({ z: 0, x: 10 }, { z: -10, x: 20 }), tipo: 'arco', centro: { x: 10, y: 0, z: -10 }, sentido: 'antihorario', plano: 'ZX' });
    expect(hay(m, { z: -0.5, x: 14 })).toBe(false); // por encima del arco (en Z-0.5 el arco pasa por X13.1)
    expect(hay(m, { z: -0.5, x: 12 })).toBe(true);
    expect(hay(m, { z: -15, x: 22 })).toBe(true);
  });
});

describe('posición conocida a lo largo de la traza', () => {
  it('al empezar no se conoce; un movimiento absoluto de X y Z la fija; G74 la vuelve a perder', () => {
    const ctx = contexto('G90\nG00 X50\nZ5\nG74\nG00 X60 Z10\n');
    expect(conocidos(ctx)).toEqual(['', 'x', 'xz', '', 'xz']);
    expect(ctx.traza.pasos.map((p) => posicionConocida(p.despues))).toEqual([false, false, true, false, true]);
    const tramos = recorrerTramos(ctx);
    expect(tramos.map((t) => t.partidaConocida)).toEqual([false, false, false]);
    // El último tramo parte de una posición incierta (G74), pero su destino es seguro: X y Z en cotas absolutas.
    expect(tramos.map((t) => t.finalConocido)).toEqual([false, true, true]);
  });

  it('una preselección G92 X Z fija la posición; las X/Z de un ciclo son parámetros, no el destino', () => {
    expect(conocidos(contexto('G92 X100 Z50\n'))).toEqual(['xz']);
    expect(conocidos(contexto('G81 X36 Z0 Q36 R-15 C2\n'))).toEqual(['']);
  });

  it('el primer movimiento no cuenta G53 ni G74 (cotas máquina)', () => {
    expect(primerMovimiento(contexto('G90\nG53 X200 Z300\nG00 X50 Z5\n'))).toBe(2);
    expect(primerMovimiento(contexto('G90\nM30\n'))).toBe(-1);
  });
});
