// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { PiezaFresa } from '../../../src/material/fresa';
import { simularPieza } from '../../../src/material/pieza';
import { COLORES_POR_DEFECTO, dibujarEscena } from '../../../src/ui/visor2d/dibujar';
import { construirEscena } from '../../../src/ui/visor2d/escena';
import { prepararMaterial } from '../../../src/ui/visor2d/material2d';
import { crearVisor } from '../../../src/ui/visor2d/visor';
import { depurar } from '../../../src/validador/depurar';
import type { Bruto, Herramienta } from '../../../src/validador/regla';
import { BARRA } from '../../material/ayuda';

class CaminoFalso { moveTo() {} lineTo() {} closePath() {} rect() {} arc() {} }

/** Un contexto 2D falso que anota cada llamada y cada asignación, en orden. */
function contextoFalso() {
  const registro: string[] = [];
  const valores = new Map<string, unknown>();
  const ctx = new Proxy({}, {
    get(_o, nombre: string) {
      if (nombre === 'getTransform') return () => ({ a: 1 });
      if (nombre === 'canvas') return { width: 800, height: 400 };
      if (nombre === 'measureText') return () => ({ width: 10 });
      if (nombre === 'createLinearGradient') return () => ({ addColorStop() {} });
      if (valores.has(nombre)) return valores.get(nombre);
      return (...args: unknown[]) => { registro.push(`${nombre}(${args.map((a) => (typeof a === 'number' ? Math.round(a * 100) / 100 : typeof a === 'object' ? 'obj' : String(a))).join(',')})`); };
    },
    set(_o, nombre: string, v) { valores.set(nombre, v); registro.push(`${nombre}=${String(v)}`); return true; },
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, registro };
}

const PROGRAMA_TORNO = 'G90 G95 G00 X60 Z2\nT1.1\nG00 X30 Z2\nG01 Z-30 F0.2\nG01 X50\nG00 X60 Z2\nM30';

function escenaTorno(bruto: Bruto | undefined = BARRA) {
  const r = depurar(PROGRAMA_TORNO, 'fagor-8055t', { ...(bruto ? { bruto } : {}) });
  return { escena: construirEscena(r.contexto.traza, bruto, 'diametro'), traza: r.contexto.traza };
}

describe('2D del torno con la pieza mecanizada', () => {
  vi.stubGlobal('Path2D', CaminoFalso);

  it('sin material se dibuja el bruto relleno, como antes (null o sin la opción)', () => {
    const { escena } = escenaTorno();
    const a = contextoFalso(), b = contextoFalso(), c = contextoFalso();
    const cam = { escala: 6, origenH: -30, origenV: 10 };
    const base = { resaltados: new Set<number>(), hastaPaso: null, tema: 'claro' as const, colores: COLORES_POR_DEFECTO, anchoPx: 800, altoPx: 400 };
    dibujarEscena(a.ctx, escena, cam, base);
    dibujarEscena(b.ctx, escena, cam, { ...base, material: null });
    dibujarEscena(c.ctx, escena, cam, { ...base, material: null, corteY: 3 });
    expect(b.registro).toEqual(a.registro);
    expect(c.registro).toEqual(a.registro);
    expect(a.registro).toContain(`fillStyle=${COLORES_POR_DEFECTO.brutoRelleno}`);
    expect(a.registro.some((l) => l.startsWith('fillRect(') && l.includes('obj') === false)).toBe(true);
    expect(a.registro.some((l) => l.includes(COLORES_POR_DEFECTO.piezaRelleno))).toBe(false);
  });

  it('con material, el relleno del bruto da paso a la sección y el bruto queda como línea discontinua', () => {
    const { escena, traza } = escenaTorno();
    const estado = simularPieza(traza, BARRA, [{ numero: 1 }]).hasta(null);
    const material = prepararMaterial(estado, 'ZX', COLORES_POR_DEFECTO);
    expect(material?.tipo).toBe('torno');
    const { ctx, registro } = contextoFalso();
    dibujarEscena(ctx, escena, { escala: 6, origenH: -30, origenV: 10 }, {
      resaltados: new Set(), hastaPaso: null, tema: 'claro', colores: COLORES_POR_DEFECTO, anchoPx: 800, altoPx: 400, material,
    });
    expect(registro).not.toContain(`fillStyle=${COLORES_POR_DEFECTO.brutoRelleno}`);
    expect(registro).toContain(`fillStyle=${COLORES_POR_DEFECTO.piezaRelleno}`);
    expect(registro).toContain(`strokeStyle=${COLORES_POR_DEFECTO.piezaBorde}`);
    // El contorno del bruto sigue: un rectángulo con trazo discontinuo.
    const iBorde = registro.indexOf(`strokeStyle=${COLORES_POR_DEFECTO.brutoBorde}`);
    expect(iBorde).toBeGreaterThan(-1);
    expect(registro.slice(iBorde - 1, iBorde + 4).some((l) => l.startsWith('setLineDash(obj'))).toBe(true);
    expect(registro.slice(iBorde).some((l) => l.startsWith('strokeRect('))).toBe(true);
    // La sección se pinta antes que la trayectoria.
    expect(registro.indexOf(`fillStyle=${COLORES_POR_DEFECTO.piezaRelleno}`)).toBeLessThan(registro.lastIndexOf('stroke(obj)'));
  });

  it('el material de la fresa no vale en el plano del torno ni al revés', () => {
    const { traza } = escenaTorno();
    const torno = simularPieza(traza, BARRA, [{ numero: 1 }]).hasta(null);
    expect(prepararMaterial(torno, 'XY', COLORES_POR_DEFECTO)).toBeNull();
    expect(prepararMaterial(torno, 'XZ', COLORES_POR_DEFECTO)).toBeNull();
    const fresa = { tipo: 'fresa' as const, pieza: new PiezaFresa({ tipo: 'prisma', min: { x: 0, y: 0, z: -5 }, max: { x: 10, y: 10, z: 0 } }), faltas: [], incierta: false, version: 0 };
    expect(prepararMaterial(fresa, 'ZX', COLORES_POR_DEFECTO)).toBeNull();
    expect(prepararMaterial(fresa, 'XZ', COLORES_POR_DEFECTO)?.tipo).toBe('fresa');
  });
});

describe('2D de la fresa con la pieza mecanizada', () => {
  const PRISMA: Bruto = { tipo: 'prisma', min: { x: 0, y: 0, z: -10 }, max: { x: 60, y: 40, z: 0 } };
  const PROGRAMA = 'G90 G17 G00 X5 Y20 Z5\nT1 M06\nG00 Z2\nG01 Z-4 F100\nG01 X55 F200\nG00 Z5\nM30';
  const herramientas: Herramienta[] = [{ numero: 1, diametro: 6 }];

  it('la planta dibuja la imagen sombreada y el alzado, la silueta y el corte por la Y de la herramienta', () => {
    const r = depurar(PROGRAMA, 'fagor-8055m', { bruto: PRISMA, herramientas });
    const estado = simularPieza(r.contexto.traza, PRISMA, herramientas).hasta(null);
    expect(estado.tipo).toBe('fresa');
    const cam = { escala: 8, origenH: 30, origenV: 20 };
    for (const plano of ['XY', 'XZ'] as const) {
      const escena = construirEscena(r.contexto.traza, PRISMA, 'diametro', undefined, plano);
      const material = prepararMaterial(estado, plano, COLORES_POR_DEFECTO);
      expect(material).not.toBeNull();
      const { ctx, registro } = contextoFalso();
      dibujarEscena(ctx, escena, cam, { resaltados: new Set(), hastaPaso: null, tema: 'claro', colores: COLORES_POR_DEFECTO, anchoPx: 800, altoPx: 400, material, corteY: 20 });
      expect(registro).not.toContain(`fillStyle=${COLORES_POR_DEFECTO.brutoRelleno}`);
      if (plano === 'XZ') {
        expect(registro).toContain(`fillStyle=${COLORES_POR_DEFECTO.piezaRelleno}`);
        expect(registro).toContain(`fillStyle=${COLORES_POR_DEFECTO.piezaCorte}`);
      }
    }
  });
});

describe('visor 2D: ponerMaterial', () => {
  it('actualiza el resumen oculto con una frase, y lo quita con null', () => {
    vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
    vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    const visor = crearVisor();
    const { escena, traza } = escenaTorno();
    visor.ponerEscena(escena);
    const resumen = visor.raiz.querySelector('p.solo-lectores')!;
    expect(resumen.textContent).not.toContain('pieza mecanizada');
    const estado = simularPieza(traza, BARRA, [{ numero: 1 }]).hasta(null);
    visor.ponerMaterial(estado);
    expect(resumen.textContent).toContain('Se muestra la pieza mecanizada.');
    visor.ponerMaterial(null);
    expect(resumen.textContent).not.toContain('pieza mecanizada');
    visor.destruir();
  });
});
