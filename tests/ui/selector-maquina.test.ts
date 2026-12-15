// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { crearAlmacen, estadoPorDefecto } from '../../src/ui/estado-app';
import { selectorMaquina } from '../../src/ui/configuracion/maquina';

describe('selector de máquina', () => {
  const opciones = [...selectorMaquina(crearAlmacen(estadoPorDefecto(), () => {})).querySelectorAll('option')];

  it('las cuatro máquinas salen habilitadas y con su nombre', () => {
    expect(opciones.map((o) => o.value)).toEqual(['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa']);
    expect(opciones.every((o) => !o.disabled)).toBe(true);
    expect(opciones.map((o) => o.textContent)).toEqual([
      'Fagor 8055T (torno)', 'Fagor 8055M (fresa)', 'Haas torno (programación Haas)', 'Haas fresa (programación Haas)',
    ]);
  });
});
