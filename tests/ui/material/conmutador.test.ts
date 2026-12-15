// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { iniciarApp } from '../../../src/ui/app';
import { CLAVE_ALMACENAMIENTO, estadoPorDefecto } from '../../../src/ui/estado-app';
import { EJEMPLOS } from '../../../src/ui/ficheros/ejemplos';

const esperar = (ms = 120) => new Promise((r) => setTimeout(r, ms));

function montar(estado: Record<string, unknown> = {}): HTMLElement {
  localStorage.setItem(CLAVE_ALMACENAMIENTO, JSON.stringify({ ...estadoPorDefecto(), ...estado }));
  const raiz = document.createElement('div');
  document.body.replaceChildren(raiz);
  iniciarApp(raiz);
  return raiz;
}
const material = (raiz: HTMLElement) => [...raiz.querySelectorAll('button')].find((b) => b.textContent === 'Material')!;
const aviso = (raiz: HTMLElement) => raiz.querySelector<HTMLElement>('.material-aviso')!;

const BRUTO_TORNO = { tipo: 'cilindro', diametro: 50, longitud: 80, zCara: 1, zAmarre: -60 };
const BRUTO_FRESA = { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 100, z: 0 } };
const fuenteDe = (id: string) => EJEMPLOS.find((e) => e.id === id)!.fuente;

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal('Path2D', class { moveTo() {} lineTo() {} closePath() {} rect() {} arc() {} });
});

describe('conmutador «Material»', () => {
  it('está en los mandos de la trayectoria, con aria-pressed y activado por defecto', () => {
    const raiz = montar({ bruto: BRUTO_TORNO, fuente: fuenteDe('eje-escalonado') });
    const b = material(raiz);
    expect(b.closest('.trayectoria-mandos')).not.toBeNull();
    expect(b.getAttribute('aria-pressed')).toBe('true');
    expect(b.getAttribute('aria-disabled')).toBe('false');
    expect(b.tabIndex).toBeGreaterThanOrEqual(0);
  });

  it('con un estado antiguo, sin el campo, sale activado', () => {
    localStorage.setItem(CLAVE_ALMACENAMIENTO, JSON.stringify({ fuente: 'M30\n', bruto: BRUTO_TORNO }));
    const raiz = document.createElement('div');
    document.body.replaceChildren(raiz);
    iniciarApp(raiz);
    expect(material(raiz).getAttribute('aria-pressed')).toBe('true');
  });

  it('pulsarlo lo apaga y lo enciende', async () => {
    const raiz = montar({ bruto: BRUTO_TORNO, fuente: fuenteDe('eje-escalonado') });
    const b = material(raiz);
    b.click();
    expect(b.getAttribute('aria-pressed')).toBe('false');
    b.click();
    expect(b.getAttribute('aria-pressed')).toBe('true');
  });

  it('sin bruto no se puede usar y dice por qué, de forma visible y accesible', () => {
    const raiz = montar({ fuente: fuenteDe('eje-escalonado') });
    const b = material(raiz);
    expect(b.getAttribute('aria-disabled')).toBe('true');
    const a = aviso(raiz);
    expect(a.hidden).toBe(false);
    expect(a.textContent).toContain('Sin bruto');
    expect(a.textContent).toContain('Máquina y herramientas');
    expect(a.getAttribute('role')).toBe('status');
    expect(b.getAttribute('aria-describedby')).toBe(a.id);
    // Pulsarlo no cambia nada.
    b.click();
    expect(b.getAttribute('aria-pressed')).toBe('true');
    // El aviso lleva a «Máquina y herramientas».
    expect(a.querySelector('button')?.textContent).toBe('Máquina y herramientas');
  });

  it('con bruto y todos los datos no hay aviso; sin el diámetro de la fresa, dice qué falta', async () => {
    const torno = montar({ bruto: BRUTO_TORNO, fuente: fuenteDe('eje-escalonado'), herramientas: [{ numero: 1, tipo: 'exterior' }, { numero: 2, tipo: 'exterior' }] });
    await esperar();
    expect(aviso(torno).hidden).toBe(true);

    const sinTipo = montar({ bruto: BRUTO_TORNO, fuente: fuenteDe('eje-escalonado'), herramientas: [{ numero: 1 }] });
    await esperar();
    expect(aviso(sinTipo).textContent).toContain('Falta el tipo de T1');

    const fresa = montar({ dialecto: 'fagor-8055m', bruto: BRUTO_FRESA, fuente: fuenteDe('placa-taladros-g81'), herramientas: [] });
    await esperar();
    expect(aviso(fresa).hidden).toBe(false);
    expect(aviso(fresa).textContent).toMatch(/Falta el diámetro de T\d/);

    // Apagado el conmutador, ya no se avisa de la pieza.
    material(fresa).click();
    expect(aviso(fresa).hidden).toBe(true);
    material(fresa).click();
    expect(aviso(fresa).hidden).toBe(false);
  });

  it('no calcula la pieza hasta que hace falta: con el conmutador apagado no hay aviso aunque falten datos', async () => {
    const fresa = montar({ dialecto: 'fagor-8055m', bruto: BRUTO_FRESA, fuente: fuenteDe('placa-taladros-g81'), mostrarMaterial: false });
    await esperar();
    expect(material(fresa).getAttribute('aria-pressed')).toBe('false');
    expect(aviso(fresa).hidden).toBe(true);
  });
});
