import { describe, expect, it } from 'vitest';
import {
  cajaPieza, construirEscena, coordenadasPlano, ejesDePlano, proyectarEnPlano, resumenEscena, type Escena,
} from '../../../src/ui/visor2d/escena';
import { depurar } from '../../../src/validador/depurar';
import type { Bruto } from '../../../src/validador/regla';
type IdDialecto = 'fagor-8055m' | 'fagor-8055t';

const PRISMA: Bruto = { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } };
const PROGRAMA = 'G17 G90 G0 X0 Y0 Z50\nT1 M6\nG0 X10 Y10 Z5\nG81 G99 X10 Y10 Z2 I-5 F100\nX40 Y30\nG80\nG0 Z200';
const trazaDe = (fuente: string, d: IdDialecto = 'fagor-8055m') => depurar(fuente, d).contexto.traza;
const escena = (plano: 'XY' | 'XZ' | 'ZX', fuente = PROGRAMA, bruto?: Bruto): Escena =>
  construirEscena(trazaDe(fuente), bruto, 'radio', undefined, plano);

describe('plano de la escena', () => {
  it('el torno sigue siendo ZX y la fresa elige XY o XZ', () => {
    expect(construirEscena(trazaDe('G0 X10 Z5', 'fagor-8055t'), undefined, 'diametro').plano).toBe('ZX');
    expect(escena('XY').plano).toBe('XY');
    expect(escena('XZ').plano).toBe('XZ');
  });

  it('reparte los ejes: ZX (H=Z, V=X), XY (H=X, V=Y) y XZ (H=X, V=Z)', () => {
    expect(ejesDePlano('ZX')).toEqual({ h: 'Z', v: 'X' });
    expect(ejesDePlano('XY')).toEqual({ h: 'X', v: 'Y' });
    expect(ejesDePlano('XZ')).toEqual({ h: 'X', v: 'Z' });
    const p = { x: 1, y: 2, z: 3 };
    expect(proyectarEnPlano('ZX', p)).toEqual({ h: 3, v: 1 });
    expect(proyectarEnPlano('XY', p)).toEqual({ h: 1, v: 2 });
    expect(proyectarEnPlano('XZ', p)).toEqual({ h: 1, v: 3 });
  });

  it('los tramos salen de los ejes del plano', () => {
    const xy = escena('XY');
    const xz = escena('XZ');
    const g1 = (e: Escena) => e.tramos.find((t) => t.tipo === 'lineal' && t.deCiclo === 'G81' && t.puntos[0]!.h === 40)!;
    expect(g1(xy).puntos[1]).toEqual({ h: 40, v: 30 });
    expect(g1(xz).puntos[0]).toEqual({ h: 40, v: 2 });
    expect(g1(xz).puntos[1]).toEqual({ h: 40, v: -5 });
  });

  it('la fresa no tiene diámetro, ni zona de amarre, ni eje de giro', () => {
    for (const plano of ['XY', 'XZ'] as const) {
      const e = escena(plano, PROGRAMA, PRISMA);
      expect(e.cotaX).toBe('radio');
      expect(e.amarre).toBeUndefined();
      expect(e.bruto).toBeUndefined();
      expect(resumenEscena(e)).not.toMatch(/diámetro|radio/);
    }
  });

  it('las coordenadas y las etiquetas salen del plano, con coma decimal', () => {
    expect(coordenadasPlano('XY', 12.5, 3, 'radio')).toEqual(['X 12,5', 'Y 3']);
    expect(coordenadasPlano('XZ', 12.5, -3, 'radio')).toEqual(['X 12,5', 'Z -3']);
    expect(coordenadasPlano('ZX', 4, 10, 'diametro')).toEqual(['X 20', 'Z 4']);
  });
});

describe('bruto prisma', () => {
  it('es un rectángulo en cada vista', () => {
    expect(escena('XY', PROGRAMA, PRISMA).brutoRect).toEqual({ minH: 0, maxH: 100, minV: 0, maxV: 60 });
    expect(escena('XZ', PROGRAMA, PRISMA).brutoRect).toEqual({ minH: 0, maxH: 100, minV: -20, maxV: 0 });
  });
  it('sin bruto no hay rectángulo', () => {
    expect(escena('XY').brutoRect).toBeUndefined();
  });
});

describe('ciclos en la fresa', () => {
  it('en XY cada punto de ciclo es un marcador (la bajada en Z colapsa a un punto)', () => {
    const e = escena('XY');
    const puntos = e.tramos.filter((t) => t.colapsado);
    expect(puntos.length).toBeGreaterThan(0);
    expect(puntos.every((t) => t.puntos.length === 2 && t.puntos[0]!.h === t.puntos[1]!.h && t.puntos[0]!.v === t.puntos[1]!.v)).toBe(true);
    expect(puntos.some((t) => t.deCiclo === 'G81')).toBe(true);
  });
  it('en XZ la bajada y la subida son líneas con longitud', () => {
    const e = escena('XZ');
    const delCiclo = e.tramos.filter((t) => t.deCiclo === 'G81');
    expect(delCiclo.length).toBeGreaterThan(0);
    expect(delCiclo.some((t) => t.puntos[0]!.v !== t.puntos[1]!.v)).toBe(true);
    expect(delCiclo.some((t) => t.colapsado)).toBe(false);
  });
  it('en XZ un movimiento sin Z (puro XY) colapsa y cuenta como marcador', () => {
    const e = escena('XZ', 'G90 G0 X0 Y0 Z5\nG1 Y20 F100');
    expect(e.tramos.every((t) => t.colapsado || t.puntos[0]!.v !== t.puntos[1]!.v || t.puntos[0]!.h !== t.puntos[1]!.h)).toBe(true);
  });
  it('el torno nunca marca tramos como colapsados', () => {
    expect(construirEscena(trazaDe('G0 X10 Z5\nG1 X10 Z5 F0.2', 'fagor-8055t'), undefined, 'diametro').tramos.some((t) => t.colapsado)).toBe(false);
  });
});

describe('encaje de la fresa (bruto + avances + 10 %)', () => {
  it('las retiradas lejanas no encogen la pieza', () => {
    const e = escena('XZ', PROGRAMA, PRISMA);
    const c = cajaPieza(e);
    // El rápido G0 Z200 queda fuera; el bruto y los avances dentro, con margen.
    expect(c.maxV).toBeLessThan(40);
    expect(c.minH).toBeLessThanOrEqual(0);
    expect(c.maxH).toBeGreaterThanOrEqual(100);
    expect(c.minV).toBeLessThanOrEqual(-20);
    expect(c.maxV).toBeGreaterThanOrEqual(0);
  });
  it('en XY encuadra el rectángulo del bruto y no incluye un eje de giro', () => {
    const c = cajaPieza(escena('XY', PROGRAMA, PRISMA));
    expect(c.minH).toBeCloseTo(-10, 5);
    expect(c.maxH).toBeCloseTo(110, 5);
    expect(c.minV).toBeCloseTo(-6, 5);
    expect(c.maxV).toBeCloseTo(66, 5);
  });
  it('sin avances devuelve la caja de todo', () => {
    const e = escena('XY', 'G0 X5 Y5 Z5');
    expect(cajaPieza(e)).toEqual(e.caja);
  });
});

describe('torno con fresa elegida y al revés: el visor no se rompe', () => {
  const TORNO = 'G90 G0 X60 Z5\nT1.1\nG1 X40 Z-20 F0.2\nG0 X100 Z100';
  it('programa de torno con plano de fresa', () => {
    const traza = trazaDe(TORNO, 'fagor-8055m');
    for (const plano of ['XY', 'XZ'] as const) {
      const e = construirEscena(traza, { tipo: 'cilindro', diametro: 50, longitud: 80, zCara: 0, zAmarre: -60 }, 'diametro', undefined, plano);
      expect(e.plano).toBe(plano);
      expect(Number.isFinite(cajaPieza(e).minH)).toBe(true);
      expect(resumenEscena(e)).toContain('Trayectoria');
    }
  });
  it('programa de fresa con plano de torno', () => {
    const traza = trazaDe(PROGRAMA, 'fagor-8055t');
    const e = construirEscena(traza, PRISMA, 'diametro', undefined, 'ZX');
    expect(e.plano).toBe('ZX');
    expect(e.brutoRect).toBeUndefined();
    expect(Number.isFinite(cajaPieza(e).minH)).toBe(true);
    const f = construirEscena(trazaDe(PROGRAMA), { tipo: 'cilindro', diametro: 50, longitud: 80, zCara: 0, zAmarre: -60 }, 'radio', undefined, 'XY');
    expect(f.bruto).toBeUndefined();
    expect(f.brutoRect).toBeUndefined();
  });
});
