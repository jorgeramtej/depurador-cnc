// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { crearVisor } from '../../../src/ui/visor2d/visor';

describe('crearVisor: destruir()', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('desconecta el ResizeObserver, quita el aviso de matchMedia y cancela los fotogramas pendientes', () => {
    const desconectar = vi.fn();
    class ObservadorFalso {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = desconectar;
    }
    vi.stubGlobal('ResizeObserver', ObservadorFalso);
    const poner = vi.fn();
    const quitar = vi.fn();
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: false, addEventListener: poner, removeEventListener: quitar })));
    const pedir = vi.fn(() => 7);
    const cancelar = vi.fn();
    vi.stubGlobal('requestAnimationFrame', pedir);
    vi.stubGlobal('cancelAnimationFrame', cancelar);

    const visor = crearVisor();
    expect(poner).toHaveBeenCalledTimes(1);
    const oyente = poner.mock.calls[0]![1];
    visor.ponerTema(); // deja un fotograma pendiente
    expect(pedir).toHaveBeenCalled();

    visor.destruir();
    expect(desconectar).toHaveBeenCalledTimes(1);
    expect(quitar).toHaveBeenCalledWith('change', oyente);
    expect(cancelar).toHaveBeenCalledWith(7);

    // Después de destruir no se piden más fotogramas.
    pedir.mockClear();
    visor.ponerTema();
    expect(pedir).not.toHaveBeenCalled();
  });
});

describe('crearVisor: selección', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('resaltar un bloque sin tramos, uno inexistente o tras cambiar de escena no falla', async () => {
    class ObservadorFalso { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); }
    vi.stubGlobal('ResizeObserver', ObservadorFalso);
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    const { depurar } = await import('../../../src/validador/depurar');
    const { construirEscena } = await import('../../../src/ui/visor2d/escena');
    const escenaDe = (f: string) => construirEscena(depurar(f, 'fagor-8055t').contexto.traza, undefined, 'diametro');
    const visor = crearVisor({ alElegirTramo: vi.fn(), alActivarTramo: vi.fn() });
    visor.ponerEscena(escenaDe('G90 G00 X40 Z0\nG01 Z-20 F0.2\nG04 P1'));
    expect(() => visor.ponerResaltados(new Set([2]), { encajar: true })).not.toThrow(); // G04: sin tramos
    expect(() => visor.ponerResaltados(new Set([77]), { encajar: true })).not.toThrow(); // ya no existe
    expect(() => visor.ponerResaltados(new Set())).not.toThrow();
    visor.ponerResaltados(new Set([1]));
    expect(() => visor.ponerEscena(escenaDe('G04 P1'))).not.toThrow(); // se reanaliza y desaparecen los tramos
    expect(() => visor.anunciar('Línea 2: G01 Z-20 F0.2')).not.toThrow();
    visor.destruir();
  });
});

describe('crearVisor: ejecución bloque a bloque', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('ponerPaso con punta, sin punta, fuera de rango y tras reanalizar no falla; la nota se pone y se quita', async () => {
    class ObservadorFalso { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); }
    vi.stubGlobal('ResizeObserver', ObservadorFalso);
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    const { depurar } = await import('../../../src/validador/depurar');
    const { construirEscena } = await import('../../../src/ui/visor2d/escena');
    const escenaDe = (f: string) => construirEscena(depurar(f, 'fagor-8055t').contexto.traza, undefined, 'diametro');
    const visor = crearVisor();
    visor.ponerEscena(escenaDe('G90 G00 X40 Z0\nG01 Z-20 F0.2\nG04 P1'));
    expect(() => visor.ponerPaso(1, { punta: { h: -20, v: 20, herramienta: 1 }, cotaX: 'diametro', seguir: true })).not.toThrow();
    expect(() => visor.ponerPaso(2, { punta: null, seguir: true })).not.toThrow(); // paso sin tramos y posición desconocida
    expect(() => visor.ponerPaso(99, { seguir: true })).not.toThrow();
    expect(() => visor.ponerEscena(escenaDe(''))).not.toThrow(); // se reanaliza con 0 pasos
    expect(() => visor.ponerPaso(null)).not.toThrow();
    const nota = visor.raiz.querySelector<HTMLElement>('.visor-nota')!;
    visor.ponerNota('La línea 3 no genera trayectoria');
    expect(nota.hidden).toBe(false);
    expect(nota.textContent).toBe('La línea 3 no genera trayectoria');
    visor.ponerNota(null);
    expect(nota.hidden).toBe(true);
    visor.destruir();
  });
});

describe('crearVisor: torno con fresa elegida y al revés', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it('ponerEscena, ponerPaso y ponerResaltados no fallan con el plano que no es', async () => {
    class ObservadorFalso { observe = vi.fn(); unobserve = vi.fn(); disconnect = vi.fn(); }
    vi.stubGlobal('ResizeObserver', ObservadorFalso);
    vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    const { depurar } = await import('../../../src/validador/depurar');
    const { construirEscena } = await import('../../../src/ui/visor2d/escena');
    const torno = depurar('G90 G0 X60 Z5\nG1 X40 Z-20 F0.2', 'fagor-8055m').contexto.traza;
    const fresa = depurar('G90 G0 X0 Y0 Z5\nG1 X10 Y10 Z-2 F100', 'fagor-8055t').contexto.traza;
    const visor = crearVisor();
    for (const e of [
      construirEscena(torno, undefined, 'diametro', undefined, 'XY'),
      construirEscena(torno, undefined, 'diametro', undefined, 'XZ'),
      construirEscena(fresa, undefined, 'diametro', undefined, 'ZX'),
      construirEscena(fresa, undefined, 'radio', undefined, 'XY'),
    ]) {
      expect(() => { visor.ponerEscena(e, { encajar: true }); visor.ponerPaso(0, { punta: { h: 1, v: 2, herramienta: 1 }, seguir: true }); visor.ponerResaltados(new Set([0, 1, 99])); visor.ponerPaso(null); }).not.toThrow();
    }
    visor.destruir();
  });
});
