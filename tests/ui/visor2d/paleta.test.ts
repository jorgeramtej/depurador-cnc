import { describe, it, expect } from 'vitest';
import {
  PALETA_HERRAMIENTAS, COLOR_INCIERTO, COLOR_SIN_HERRAMIENTA, estiloHerramienta,
} from '../../../src/ui/visor2d/paleta';
import { contraste, diferenciaMinima } from './color';

const colores = PALETA_HERRAMIENTAS.map((p) => p.color);
/** Azul de plano del visor (--plano), el mismo en claro y en proyector. */
const HOJA = '#123462';
/** Acento de selección dentro del visor (--marca en .visor = --ambar). */
const MARCA = '#ffc53d';

describe('paleta de herramientas', () => {
  it('tiene 8 colores distintos con nombre y marcador propio', () => {
    expect(PALETA_HERRAMIENTAS).toHaveLength(8);
    expect(new Set(colores).size).toBe(8);
    expect(new Set(PALETA_HERRAMIENTAS.map((p) => p.marcador)).size).toBe(8);
    for (const p of PALETA_HERRAMIENTAS) expect(p.nombre).toMatch(/^[a-záéíóúñ ]+$/);
  });

  it('cada color se lee sobre el azul de plano en claro y en proyector (contraste ≥ 4,5:1)', () => {
    for (const c of colores) expect(contraste(c, HOJA), c).toBeGreaterThanOrEqual(4.5);
  });

  it('los colores se distinguen entre sí también con daltonismo (ΔE2000 ≥ 8 en las 4 visiones)', () => {
    for (let i = 0; i < 8; i++) {
      for (let j = i + 1; j < 8; j++) {
        expect(diferenciaMinima(colores[i]!, colores[j]!), `${i}-${j}`).toBeGreaterThanOrEqual(8);
      }
    }
  });

  it('T1 a T4, las más usadas, están aún más separadas (ΔE2000 ≥ 12)', () => {
    for (let i = 1; i <= 4; i++) {
      for (let j = i + 1; j <= 4; j++) {
        expect(diferenciaMinima(colores[i]!, colores[j]!), `${i}-${j}`).toBeGreaterThanOrEqual(12);
      }
    }
  });

  it('ningún color se confunde con el gris de lo incierto, el ámbar de selección ni la tinta sin herramienta', () => {
    for (const c of colores) {
      expect(diferenciaMinima(c, COLOR_INCIERTO), c).toBeGreaterThanOrEqual(10);
      expect(diferenciaMinima(c, MARCA), c).toBeGreaterThanOrEqual(12);
      expect(diferenciaMinima(c, COLOR_SIN_HERRAMIENTA), c).toBeGreaterThanOrEqual(12);
    }
    expect(contraste(COLOR_INCIERTO, HOJA)).toBeGreaterThanOrEqual(3);
    expect(contraste(COLOR_SIN_HERRAMIENTA, HOJA)).toBeGreaterThanOrEqual(4.5);
  });

  it('asigna por número de herramienta (numero % 8) y da un estilo neutro sin herramienta', () => {
    expect(estiloHerramienta(1)).toBe(PALETA_HERRAMIENTAS[1]);
    expect(estiloHerramienta(9)).toBe(PALETA_HERRAMIENTAS[1]);
    expect(estiloHerramienta(16)).toBe(PALETA_HERRAMIENTAS[0]);
    expect(estiloHerramienta(null).color).toBe(COLOR_SIN_HERRAMIENTA);
    expect(estiloHerramienta(-3).color).toBe(COLOR_SIN_HERRAMIENTA);
  });
});
