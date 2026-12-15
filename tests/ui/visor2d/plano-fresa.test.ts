// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { AYUDA_ALZADO_XZ, CLAVE_PLANO_FRESA, guardarPlanoFresa, leerPlanoFresa } from '../../../src/ui/visor2d/plano-fresa';

describe('plano de la fresa persistido', () => {
  afterEach(() => localStorage.clear());
  it('por defecto, la planta XY; la clave está versionada', () => {
    expect(leerPlanoFresa()).toBe('XY');
    expect(CLAVE_PLANO_FRESA).toMatch(/\.v1$/);
  });
  it('recuerda el alzado', () => {
    guardarPlanoFresa('XZ');
    expect(localStorage.getItem(CLAVE_PLANO_FRESA)).toBe('XZ');
    expect(leerPlanoFresa()).toBe('XZ');
  });
  it('un valor roto vuelve a la planta', () => {
    localStorage.setItem(CLAVE_PLANO_FRESA, 'ZX');
    expect(leerPlanoFresa()).toBe('XY');
  });
});

describe('ayuda del alzado XZ', () => {
  it('explica el sentido de los arcos con los datos del manual: G03 en G18 (plano ZX) se ve en sentido horario', () => {
    expect(AYUDA_ALZADO_XZ).toContain('G03');
    expect(AYUDA_ALZADO_XZ).toContain('G18');
    expect(AYUDA_ALZADO_XZ).toContain('horario');
  });
});
