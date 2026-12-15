// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';

// happy-dom no tiene WebGL: no se intenta dibujar, solo se comprueba que el módulo lo detecta y avisa
// con una excepción que la app recoge (crearSinFallar) para quedarse con la 2D.
describe('visor3d sin WebGL', () => {
  it('webglDisponible() es false y crearVisor3d lanza antes de tocar el DOM', async () => {
    const m = await import('../../../src/ui/visor3d/visor3d');
    expect(m.webglDisponible()).toBe(false);
    expect(() => m.crearVisor3d()).toThrow(/WebGL/);
    const { crearSinFallar } = await import('../../../src/ui/visor3d/vista');
    expect(crearSinFallar(() => m.crearVisor3d())).toBeNull();
  });
});
