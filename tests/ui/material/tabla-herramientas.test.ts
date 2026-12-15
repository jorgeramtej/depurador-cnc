// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { AYUDA_FRESA, AYUDA_TORNO, columnaHabilitada, tablaHerramientas } from '../../../src/ui/configuracion/herramientas';
import { crearAlmacen, estadoPorDefecto } from '../../../src/ui/estado-app';

function montar(extra: Partial<ReturnType<typeof estadoPorDefecto>> = {}) {
  const almacen = crearAlmacen({ ...estadoPorDefecto(), ...extra }, () => {});
  const caja = tablaHerramientas(almacen);
  document.body.replaceChildren(caja);
  return { almacen, caja };
}
const anadir = (caja: HTMLElement) => [...caja.querySelectorAll('button')].find((b) => b.textContent === 'Añadir herramienta')!.click();
const cabeceras = (caja: HTMLElement) => [...caja.querySelectorAll('thead th')].map((t) => t.textContent!.trim());
const entrada = (caja: HTMLElement, etiqueta: string) => caja.querySelector<HTMLInputElement>(`input[aria-label^="${etiqueta}"]`)!;
const cambiar = (e: HTMLInputElement | HTMLSelectElement, v: string) => { e.value = v; e.dispatchEvent(new Event('change')); };

describe('tabla de herramientas: torno', () => {
  it('tiene las columnas nuevas y deja intacta la del factor de forma', () => {
    const { caja } = montar();
    expect(cabeceras(caja)).toEqual(['T', 'Tipo', 'Radio de punta R (mm)', 'Factor de forma F', 'Longitud (mm)', 'Diámetro de la broca (mm)', 'Ancho de la plaquita (mm)', 'Acciones']);
    expect(caja.textContent).toContain(AYUDA_TORNO);
    expect(AYUDA_TORNO).toContain('pág. 335');
    expect(AYUDA_TORNO).toContain('pieza mecanizada');
  });

  it('el tipo tiene los cinco valores y «sin indicar»; el diámetro y el ancho se habilitan solo con su tipo', () => {
    const { almacen, caja } = montar();
    anadir(caja);
    const sel = caja.querySelector<HTMLSelectElement>('select')!;
    expect([...sel.options].map((o) => o.text)).toEqual(['Sin indicar', 'Exterior', 'Interior', 'Ranurar o tronzar', 'Roscar', 'Broca']);
    const diametro = entrada(caja, 'Diámetro de la broca'), ancho = entrada(caja, 'Ancho de la plaquita');
    expect([diametro.disabled, ancho.disabled]).toEqual([true, true]);
    cambiar(sel, 'broca');
    expect(almacen.obtener().herramientas[0]!.tipo).toBe('broca');
    expect([diametro.disabled, ancho.disabled]).toEqual([false, true]);
    cambiar(sel, 'ranurar');
    expect([diametro.disabled, ancho.disabled]).toEqual([true, false]);
    cambiar(sel, 'roscar');
    expect([diametro.disabled, ancho.disabled]).toEqual([true, true]);
    cambiar(sel, '');
    expect('tipo' in almacen.obtener().herramientas[0]!).toBe(false);
    // El select sigue siendo el mismo (no se rehace la fila: el foco no se pierde).
    expect(caja.querySelector('select')).toBe(sel);
  });

  it('el diámetro y el ancho tienen que ser positivos; un valor malo no cambia nada', () => {
    const { almacen, caja } = montar({ herramientas: [{ numero: 1, tipo: 'ranurar' }] });
    const ancho = entrada(caja, 'Ancho de la plaquita');
    cambiar(ancho, '0');
    expect(ancho.hasAttribute('aria-invalid')).toBe(true);
    expect(almacen.obtener().herramientas[0]!.ancho).toBeUndefined();
    cambiar(ancho, '-2');
    expect(almacen.obtener().herramientas[0]!.ancho).toBeUndefined();
    cambiar(ancho, '3,5');
    expect(ancho.hasAttribute('aria-invalid')).toBe(false);
    expect(almacen.obtener().herramientas[0]!.ancho).toBe(3.5);
    cambiar(ancho, '');
    expect(almacen.obtener().herramientas[0]!.ancho).toBeUndefined();
  });

  it('las columnas que dependen del tipo (columnaHabilitada)', () => {
    expect(columnaHabilitada({ paraTipo: 'broca' }, { tipo: 'broca' })).toBe(true);
    expect(columnaHabilitada({ paraTipo: 'broca' }, {})).toBe(false);
    expect(columnaHabilitada({}, {})).toBe(true);
  });
});

describe('tabla de herramientas: fresa', () => {
  it('se puede poner el diámetro de la fresa', () => {
    const { almacen, caja } = montar({ dialecto: 'fagor-8055m', herramientas: [{ numero: 1 }] });
    expect(cabeceras(caja)).toEqual(['T', 'Diámetro de la fresa (mm)', 'Longitud (mm)', 'Acciones']);
    expect(caja.textContent).toContain(AYUDA_FRESA);
    const d = entrada(caja, 'Diámetro de la fresa');
    expect(d.disabled).toBe(false);
    cambiar(d, '10');
    expect(almacen.obtener().herramientas[0]!.diametro).toBe(10);
    cambiar(d, '0');
    expect(almacen.obtener().herramientas[0]!.diametro).toBe(10);
  });

  it('una herramienta nueva de fresa no trae ningún diámetro supuesto', () => {
    const { almacen, caja } = montar({ dialecto: 'haas-fresa' });
    anadir(caja);
    expect(almacen.obtener().herramientas).toEqual([{ numero: 1 }]);
  });

  it('al cambiar de máquina cambian las columnas', () => {
    const { almacen, caja } = montar({ herramientas: [{ numero: 1 }] });
    expect(cabeceras(caja)).toContain('Tipo');
    almacen.cambiar({ dialecto: 'fagor-8055m' });
    expect(cabeceras(caja)).not.toContain('Tipo');
    almacen.cambiar({ dialecto: 'haas-torno' });
    expect(cabeceras(caja)).toContain('Tipo');
  });
});
