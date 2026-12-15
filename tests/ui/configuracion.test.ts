// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { crearAlmacen, estadoPorDefecto } from '../../src/ui/estado-app';
import { formularioConfiguracion } from '../../src/ui/configuracion/maquina';

describe('formulario de configuración de la máquina', () => {
  const caja = formularioConfiguracion(crearAlmacen(estadoPorDefecto(), () => {}));

  it('las claves supuestas llevan el distintivo «supuesto» con su explicación', () => {
    const d = [...caja.querySelectorAll('.distintivo-supuesto')];
    expect(d).toHaveLength(3);
    expect(d[0]!.textContent).toBe('supuesto');
    expect(d[0]!.getAttribute('title')).toContain('parámetro máquina');
  });

  it('la clave pendiente sale «Sin definir (pendiente de validar)» y con su distintivo', () => {
    expect(caja.querySelectorAll('.distintivo-pendiente')).toHaveLength(1);
    const opciones = [...caja.querySelectorAll('option')].map((o) => o.textContent);
    expect(opciones).toContain('Sin definir (pendiente de validar)');
    expect(opciones.filter((o) => o === 'Sin definir (pendiente de validar)')).toHaveLength(1);
  });
});
