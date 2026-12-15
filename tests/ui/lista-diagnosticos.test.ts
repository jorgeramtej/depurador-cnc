// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { crearLista } from '../../src/ui/diagnosticos/lista';
import type { Diagnostico } from '../../src/validador/regla';

const diag = (extra: Partial<Diagnostico>): Diagnostico => ({
  codigo: 'E112', gravedad: 'aviso', rango: { linea: 2, colIni: 0, colFin: 5 }, indiceBloque: 1,
  que: 'Qué pasa.', porque: 'Por qué.', como: 'Cómo.', ...extra,
});

describe('tarjeta de diagnóstico', () => {
  it('un diagnóstico pendiente muestra «Duda D-NNN» junto al distintivo de pendiente', () => {
    const lista = crearLista(() => {});
    lista.pintar([diag({ pendiente: true, idDuda: 'D-014' })], null);
    const cabeza = lista.raiz.querySelector('.tarjeta-cabeza')!;
    expect(cabeza.querySelector('.distintivo-pendiente')).not.toBeNull();
    const duda = cabeza.querySelector('.distintivo-duda');
    expect(duda?.textContent).toBe('Duda D-014');
    // Justo detrás del distintivo de pendiente.
    expect(duda?.previousElementSibling?.classList.contains('distintivo-pendiente')).toBe(true);
  });

  it('sin pendiente no hay distintivo de duda', () => {
    const lista = crearLista(() => {});
    lista.pintar([diag({})], null);
    expect(lista.raiz.querySelector('.distintivo-duda')).toBeNull();
    expect(lista.raiz.querySelector('.distintivo-pendiente')).toBeNull();
  });
});
