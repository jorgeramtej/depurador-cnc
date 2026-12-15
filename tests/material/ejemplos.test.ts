import { describe, expect, it } from 'vitest';
import { simularPieza } from '../../src/material/pieza';
import { EJEMPLOS } from '../../src/ui/ficheros/ejemplos';
import { depurar } from '../../src/validador/depurar';
import type { Bruto, Herramienta } from '../../src/validador/regla';
import { BARRA } from './ayuda';

const BRUTO_TORNO: Bruto = { tipo: 'cilindro', diametro: 60, longitud: 100, zCara: 2, zAmarre: -60 };
const BRUTO_FRESA: Bruto = { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } };
const EXTERIORES: Herramienta[] = [1, 2, 3].map((numero) => ({ numero, tipo: 'exterior' }));
const FRESAS: Herramienta[] = [1, 2, 3, 4, 5, 6].map((numero) => ({ numero, diametro: 6 }));

function simular(id: string, bruto: Bruto, herramientas: Herramienta[]) {
  const ej = EJEMPLOS.find((e) => e.id === id)!;
  const { contexto } = depurar(ej.fuente, ej.dialecto, { bruto, herramientas });
  return simularPieza(contexto.traza, bruto, herramientas).hasta(null);
}

describe('ejemplos de la aplicación', () => {
  it('todos se simulan sin lanzar, con o sin tabla de herramientas', () => {
    for (const ej of EJEMPLOS) {
      const torno = ej.dialecto === 'fagor-8055t' || ej.dialecto === 'haas-torno';
      const bruto = torno ? BRUTO_TORNO : BRUTO_FRESA;
      for (const herramientas of [[], FRESAS]) {
        const { contexto } = depurar(ej.fuente, ej.dialecto, { bruto, herramientas });
        const sim = simularPieza(contexto.traza, bruto, herramientas);
        const fin = sim.hasta(null);
        expect(fin.tipo).toBe(torno ? 'torno' : 'fresa');
        // Y se puede recorrer hacia atrás.
        for (let k = sim.pasos - 1; k >= -1; k -= 3) sim.hasta(k);
        expect(sim.hasta(null).version).toBe(fin.version);
      }
    }
  });

  it('torno: el eje escalonado queda con Ø30 hasta Z-25 y Ø48 hasta Z-40', () => {
    const e = simular('eje-escalonado', BARRA, EXTERIORES);
    if (e.tipo !== 'torno') throw new Error('torno');
    expect(e.pieza.radioExteriorEn(0.5)).toBe(0); // refrentado: la cara queda en Z0
    expect(e.pieza.radioExteriorEn(-5)).toBeCloseTo(15, 1);
    expect(e.pieza.radioExteriorEn(-20)).toBeCloseTo(15, 1);
    expect(e.pieza.radioExteriorEn(-35)).toBeCloseTo(24, 1);
    expect(e.pieza.radioExteriorEn(-50)).toBe(25);
    expect(e.incierta).toBe(false);
  });

  it('torno: el tornillo M20 tiene la rosca (valles) en su tramo', () => {
    const e = simular('rosca-m20', BRUTO_TORNO, EXTERIORES);
    if (e.tipo !== 'torno') throw new Error('torno');
    expect(e.pieza.radioExteriorEn(-5)).toBeLessThan(10);
  });

  it('fresa: la ranura con esquinas redondeadas deja el centro y baja a −3 por el borde', () => {
    const e = simular('haas-ranura-contorno-g03', BRUTO_FRESA, [{ numero: 1, diametro: 8 }]);
    if (e.tipo !== 'fresa') throw new Error('fresa');
    expect(e.pieza.alturaEn(50, 30)).toBe(0);
    expect(e.pieza.alturaEn(50, 6)).toBeCloseTo(-3, 5);
    expect(e.pieza.alturaEn(94, 30)).toBeCloseTo(-3, 5);
    expect(e.pieza.alturaEn(50, 0.5)).toBe(0);
    expect(e.faltas).toEqual([]);
  });

  it('fresa: el taladrado profundo con G83 llega a −16', () => {
    const e = simular('haas-taladrado-profundo-g83', BRUTO_FRESA, FRESAS);
    if (e.tipo !== 'fresa') throw new Error('fresa');
    expect(e.pieza.alturaEn(50, 30)).toBeCloseTo(-16, 5);
  });

  it('fresa sin diámetro en la tabla: no quita y lo dice', () => {
    const e = simular('haas-ranura-contorno-g03', BRUTO_FRESA, []);
    if (e.tipo !== 'fresa') throw new Error('fresa');
    expect(e.pieza.version).toBe(0);
    expect(e.faltas.map((f) => f.motivo)).toEqual(['sinDiametro']);
  });
});
