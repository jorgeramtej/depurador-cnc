import type { Traza } from '../../src/nucleo/interprete';
import type { Segmento } from '../../src/nucleo/trayectoria';
import type { Posicion } from '../../src/nucleo/estado-modal';
import type { BrutoCilindro } from '../../src/validador/material-torno';

/** Barra de Ø50 con la cara en Z1 (como la de los tests del validador). */
export const BARRA: BrutoCilindro = { tipo: 'cilindro', diametro: 50, longitud: 80, zCara: 1, zAmarre: -60 };

export const pos = (x: number, y: number, z: number): Posicion => ({ x, y, z });

/** Tramo recto del torno: de (z0, x0) a (z1, x1), herramienta 1. */
export function lin(z0: number, x0: number, z1: number, x1: number, extra: Partial<Segmento> = {}): Segmento {
  return { tipo: 'lineal', desde: pos(x0, 0, z0), hasta: pos(x1, 0, z1), herramienta: 1, indiceBloque: 0, ...extra };
}

export function rap(z0: number, x0: number, z1: number, x1: number): Segmento {
  return lin(z0, x0, z1, x1, { tipo: 'rapido' });
}

/** Arco del torno (plano ZX): centro (zc, xc). */
export function arco(z0: number, x0: number, z1: number, x1: number, zc: number, xc: number, sentido: 'horario' | 'antihorario', extra: Partial<Segmento> = {}): Segmento {
  return { tipo: 'arco', desde: pos(x0, 0, z0), hasta: pos(x1, 0, z1), centro: pos(xc, 0, zc), sentido, plano: 'ZX', herramienta: 1, indiceBloque: 0, ...extra };
}

/** Tramo recto de la fresa. */
export function lin3(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, extra: Partial<Segmento> = {}): Segmento {
  return { tipo: 'lineal', desde: pos(x0, y0, z0), hasta: pos(x1, y1, z1), herramienta: 1, indiceBloque: 0, ...extra };
}

/** Traza con un tramo por paso. */
export function trazaDe(segmentos: Segmento[]): Traza {
  return {
    completa: true,
    pasos: segmentos.map((s, i) => ({
      indiceBloque: i, ordenEjecucion: i, antes: null as never, despues: null as never, segmentos: [s], incidencias: [],
    })),
  };
}
