// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { iniciarApp } from '../../../src/ui/app';

/*
 * Pruebas de integración de la aplicación montada (punto de atención 5 de la F2): la selección,
 * el paso a paso y el reanálisis tienen que seguir de acuerdo cuando cambian el programa o el contexto.
 */

function montar(): HTMLElement {
  const raiz = document.createElement('div');
  document.body.replaceChildren(raiz);
  iniciarApp(raiz);
  return raiz;
}

function abrirEjemplo(raiz: HTMLElement, id: string) {
  const sel = [...raiz.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === id))!;
  sel.value = id;
  sel.dispatchEvent(new Event('change'));
}

function boton(raiz: HTMLElement, nombre: string): HTMLButtonElement {
  const b = [...raiz.querySelectorAll('button')].find((x) => x.getAttribute('aria-label') === nombre || x.textContent?.trim() === nombre);
  if (!b) throw new Error(`no hay botón «${nombre}»`);
  return b;
}

const textoPaso = (raiz: HTMLElement) => /paso (\d+) de (\d+)/.exec(raiz.textContent ?? '');

beforeEach(() => {
  localStorage.clear();
  window.confirm = vi.fn(() => true);
});

describe('app montada', () => {
  it('arranca', () => {
    expect(montar().querySelector('h1')?.textContent).toContain('Depurador');
  });

  it('al cambiar el bruto se quita el diagnóstico elegido (los índices ya no valen)', () => {
    const raiz = montar();
    abrirEjemplo(raiz, 'programa-con-fallos');
    const tarjeta = raiz.querySelector<HTMLElement>('.tarjeta')!;
    expect(tarjeta).not.toBeNull();
    tarjeta.click();
    expect(raiz.querySelector('.tarjeta--elegida')).not.toBeNull();

    const casilla = raiz.querySelector<HTMLInputElement>('input[id^="bruto-activo"]')!;
    expect(casilla).not.toBeNull();
    casilla.checked = !casilla.checked;
    casilla.dispatchEvent(new Event('change'));

    expect(raiz.querySelector('.tarjeta--elegida')).toBeNull();
  });

  it('al cambiar de máquina, el editor colorea los comentarios del control nuevo', () => {
    const raiz = montar();
    const sel = raiz.querySelector<HTMLSelectElement>('.campo--maquina select')!;
    sel.value = 'haas-torno';
    sel.dispatchEvent(new Event('change'));
    abrirEjemplo(raiz, 'haas-casquillo');
    const linea = [...raiz.querySelectorAll('.cm-line')].find((l) => l.textContent!.startsWith('(Bruto'))!;
    expect(linea.querySelectorAll('span')).toHaveLength(1);
  });

  it('abrir otro ejemplo tras recargar la página no pregunta si los datos son los de un ejemplo', () => {
    abrirEjemplo(montar(), 'eje-escalonado');
    vi.mocked(window.confirm).mockClear();
    abrirEjemplo(montar(), 'rosca-m20');
    expect(window.confirm).not.toHaveBeenCalled();
  });

  it('el paso a paso se recoloca si el programa nuevo tiene menos pasos', () => {
    const raiz = montar();
    abrirEjemplo(raiz, 'eje-escalonado');
    boton(raiz, 'Último paso').click();
    const antes = textoPaso(raiz)!;
    expect(antes[1]).toBe(antes[2]);

    abrirEjemplo(raiz, 'programa-con-fallos');
    const despues = textoPaso(raiz);
    if (despues) {
      expect(Number(despues[1])).toBeLessThanOrEqual(Number(despues[2]));
      expect(Number(despues[2])).toBeLessThan(Number(antes[2]));
    }
  });
});
