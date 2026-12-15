import { describe, it, expect } from 'vitest';
import {
  aTres, agruparPorEstilo, contornoEncuadre, encuadre3d, geometria3d, lineasResaltadas, marcasPendientes, segmentosHasta,
} from '../../../src/ui/visor3d/escena3d';
import { construirEscena, type Escena } from '../../../src/ui/visor2d/escena';
import { COLOR_INCIERTO, estiloHerramienta } from '../../../src/ui/visor2d/paleta';
import { depurar } from '../../../src/validador/depurar';
import type { PasoTraza, Segmento, Traza } from '../../../src/nucleo/interprete';
import type { Bruto } from '../../../src/validador/regla';

const trazaDe = (fuente: string): Traza => depurar(fuente, 'fagor-8055t').contexto.traza;
const escenaDe = (fuente: string, bruto?: Bruto): Escena => construirEscena(trazaDe(fuente), bruto, 'diametro');

function trazaCon(segmentos: Segmento[]): Traza {
  const pasos = segmentos.map((s, i) => ({ indiceBloque: s.indiceBloque, ordenEjecucion: i, segmentos: [s], incidencias: [] }) as unknown as PasoTraza);
  return { pasos, completa: true };
}
const seg = (p: Partial<Segmento>): Segmento => ({
  tipo: 'lineal', desde: { x: 10, y: 0, z: 0 }, hasta: { x: 10, y: 0, z: -10 }, herramienta: 1, indiceBloque: 0, ...p,
});

const BRUTO: Bruto = { tipo: 'cilindro', diametro: 50, longitud: 80, zCara: 1, zAmarre: -60 };
/** Distancia de un punto de three.js al eje de giro (el eje X de three.js). */
const alEje = ([, y, z]: readonly number[]) => Math.hypot(y!, z!);

describe('geometria3d: bruto y eje', () => {
  it('el cilindro coincide con el bruto: radio = diámetro / 2, misma cara y longitud', () => {
    const g = geometria3d(escenaDe('G90 G00 X60 Z5\nG01 X40 Z0 F0.2', BRUTO));
    expect(g.bruto).toEqual({ radio: 25, zCara: 1, longitud: 80 });
  });

  it('la zona de amarre va desde zAmarre hacia el cabezal (Z menores) y por fuera del bruto', () => {
    const g = geometria3d(escenaDe('G90 G00 X60 Z5', BRUTO));
    expect(g.amarre!.zHasta).toBe(-60);
    expect(g.amarre!.zDesde).toBeLessThan(-60);
    expect(g.amarre!.radio).toBeGreaterThan(25);
  });

  it('sin bruto no hay cilindro ni amarre; el eje de giro abarca la trayectoria', () => {
    const g = geometria3d(escenaDe('G90 G00 X60 Z5\nG01 X40 Z-30 F0.2'));
    expect(g.bruto).toBeUndefined();
    expect(g.amarre).toBeUndefined();
    expect(g.eje.zMin).toBeLessThanOrEqual(-30);
    expect(g.eje.zMax).toBeGreaterThanOrEqual(5);
  });
});

describe('geometria3d: trayectoria', () => {
  it('Z de la máquina va a lo largo del eje de giro (X de three.js) y X hacia arriba (Y de three.js)', () => {
    const g = geometria3d(construirEscena(trazaCon([seg({ desde: { x: 20, y: 0, z: 0 }, hasta: { x: 20, y: 0, z: -15 } })]), undefined, 'diametro'));
    expect(g.lineas[0]!.puntos).toEqual([[0, 20, 0], [-15, 20, 0]]);
  });

  it('una línea a X radio 20 queda a 20 del eje', () => {
    const g = geometria3d(escenaDe('G90 G00 X40 Z5\nG01 Z-20 F0.2'), 0);
    const avance = g.lineas.find((l) => l.trazo === 'continuo')!;
    for (const p of avance.puntos) expect(alEje(p)).toBeCloseTo(20, 9);
  });

  it('el giro del plano XZ conserva la distancia al eje y la Z; a 90° la X pasa a la Z de three.js', () => {
    const e = escenaDe('G90 G00 X40 Z5\nG01 Z-20 F0.2\nG02 X50 Z-25 I5 K0');
    const g0 = geometria3d(e, 0);
    for (const angulo of [30, 90, 200, 360]) {
      const g = geometria3d(e, angulo);
      g.lineas.forEach((l, i) => l.puntos.forEach((p, k) => {
        const q = g0.lineas[i]!.puntos[k]!;
        expect(p[0]).toBeCloseTo(q[0], 9);
        expect(alEje(p)).toBeCloseTo(alEje(q), 9);
      }));
    }
    expect(aTres(-10, 20, 90)[1]).toBeCloseTo(0, 9);
    expect(aTres(-10, 20, 90)[2]).toBeCloseTo(20, 9);
    expect(aTres(-10, 20, 360)).toEqual(aTres(-10, 20, 0).map((n) => expect.closeTo(n, 9)));
  });

  it('los trazos y colores se conservan: rápido discontinuo, avance continuo, incierto punteado en gris', () => {
    const e = escenaDe('G90 T1 D1\nG00 X40 Z5\nG01 Z-20 F0.2', BRUTO);
    const g = geometria3d(e);
    expect(g.lineas.map((l) => l.trazo)).toEqual(e.tramos.map((t) => t.trazo));
    expect(g.lineas.map((l) => l.color)).toEqual(e.tramos.map((t) => t.color));
    expect(g.lineas.map((l) => l.trazo)).toContain('incierto');
    expect(g.lineas.find((l) => l.trazo === 'incierto')!.color).toBe(COLOR_INCIERTO);
    expect(g.lineas.find((l) => l.trazo === 'continuo')!.color).toBe(estiloHerramienta(1).color);
  });

  it('conserva paso, bloque y la marca de pendiente de validar de cada tramo', () => {
    const e = construirEscena(trazaCon([seg({ indiceBloque: 3 }), seg({ indiceBloque: 4, idsDuda: ['D-001'] })]), undefined, 'diametro');
    const g = geometria3d(e);
    expect(g.lineas.map((l) => [l.indicePaso, l.indiceBloque, l.pendiente])).toEqual([[0, 3, false], [1, 4, true]]);
    expect(marcasPendientes(g)).toHaveLength(1);
    expect(marcasPendientes(g)[0]![0]).toBeCloseTo(-5, 9);
  });

  it('un tramo desde una posición desconocida solo dibuja el trozo que llega al punto conocido', () => {
    const e = escenaDe('G90 G00 X40 Z5');
    const t = e.tramos[0]!;
    expect(t.desdeDesconocido).toBe(true);
    const l = geometria3d(e).lineas[0]!;
    expect(l.puntos.at(-1)).toEqual([5, 20, 0]);
    expect(l.puntos[0]).not.toEqual([0, 0, 0]);
  });

  it('una escena vacía no da líneas ni valores no finitos', () => {
    const g = geometria3d(escenaDe('; solo un comentario'));
    expect(g.lineas).toEqual([]);
    expect([g.eje.zMin, g.eje.zMax].every(Number.isFinite)).toBe(true);
  });
});

describe('agruparPorEstilo: pocos búferes, no un objeto por tramo', () => {
  it('agrupa por color y trazo, con dos vértices por segmento y el paso de cada segmento', () => {
    const e = escenaDe('G90 T1 D1\nG00 X40 Z5\nG01 Z-20 F0.2\nG01 X50\nG00 X100 Z100\nT2 D2\nG00 X40 Z5\nG01 Z-10');
    const g = geometria3d(e);
    const grupos = agruparPorEstilo(g.lineas);
    const claves = grupos.map((x) => x.clave);
    expect(new Set(claves).size).toBe(claves.length);
    // T1 avance, T1 rápido, T2 avance, T2 rápido e incierto: 5 grupos.
    expect(grupos).toHaveLength(5);
    const segmentos = g.lineas.reduce((n, l) => n + l.puntos.length - 1, 0);
    expect(grupos.reduce((n, x) => n + x.segmentos, 0)).toBe(segmentos);
    for (const x of grupos) {
      expect(x.posiciones.length).toBe(x.segmentos * 6);
      expect(x.pasos.length).toBe(x.segmentos);
      for (let i = 1; i < x.pasos.length; i++) expect(x.pasos[i]!).toBeGreaterThanOrEqual(x.pasos[i - 1]!);
    }
    const avanceT1 = grupos.find((x) => x.color === estiloHerramienta(1).color && x.trazo === 'continuo')!;
    expect(avanceT1.segmentos).toBe(2);
    expect([...avanceT1.posiciones.slice(0, 6)]).toEqual([5, 20, 0, -20, 20, 0]);
  });

  it('20 000 tramos caben en unos pocos grupos', () => {
    const segs: Segmento[] = [];
    for (let i = 0; i < 20000; i++) {
      segs.push(seg({ tipo: i % 3 === 0 ? 'rapido' : 'lineal', herramienta: (i % 4) + 1, indiceBloque: i, desde: { x: 10 + (i % 7), y: 0, z: -i * 0.01 }, hasta: { x: 11 + (i % 5), y: 0, z: -i * 0.01 - 0.5 } }));
    }
    const grupos = agruparPorEstilo(geometria3d(construirEscena(trazaCon(segs), undefined, 'diametro')).lineas);
    expect(grupos.length).toBeLessThanOrEqual(9);
  });

  it('segmentosHasta: lo ejecutado de cada grupo hasta un paso (búsqueda binaria); null = todo', () => {
    const e = escenaDe('G90 T1 D1\nG00 X40 Z5\nG01 Z-20 F0.2\nG01 X50\nG01 Z-30');
    const grupos = agruparPorEstilo(geometria3d(e).lineas);
    const avance = grupos.find((x) => x.trazo === 'continuo')!;
    const pasos = [...avance.pasos];
    expect(segmentosHasta(avance, null)).toBe(avance.segmentos);
    expect(segmentosHasta(avance, -1)).toBe(0);
    expect(segmentosHasta(avance, pasos[0]!)).toBe(1);
    expect(segmentosHasta(avance, pasos[1]!)).toBe(2);
    expect(segmentosHasta(avance, 9999)).toBe(avance.segmentos);
  });
});

describe('lineasResaltadas', () => {
  const e = construirEscena(trazaCon([seg({ indiceBloque: 0 }), seg({ indiceBloque: 1 }), seg({ indiceBloque: 1 }), seg({ indiceBloque: 2 })]), undefined, 'diametro');
  const g = geometria3d(e);
  it('sin paso: las líneas de los bloques resaltados', () => {
    expect(lineasResaltadas(g, new Set([1]), null).map((l) => l.indicePaso)).toEqual([1, 2]);
    expect(lineasResaltadas(g, new Set([77]), null)).toEqual([]);
  });
  it('con paso: las del paso (no las del bloque, que puede ejecutarse varias veces)', () => {
    expect(lineasResaltadas(g, new Set([1]), 2).map((l) => l.indicePaso)).toEqual([2]);
  });
});

describe('encuadre3d', () => {
  it('encaja el bruto y los avances: centro en el eje, radio que los abarca', () => {
    const e = escenaDe('G90 G00 X100 Z100\nG00 X40 Z5\nG01 Z-20 F0.2', BRUTO);
    const c = encuadre3d(e);
    expect(c.centro[1]).toBe(0);
    expect(c.centro[2]).toBe(0);
    // El bruto (de Z1 a Z-79, radio 25) cabe en la esfera; la retirada a Z100 no cuenta.
    for (const [z, r] of [[1, 25], [-79, 25], [-79, 0]] as const) expect(Math.hypot(z - c.centro[0], r)).toBeLessThanOrEqual(c.radio);
    expect(c.radio).toBeLessThan(100);
  });
  it('un único punto o una escena vacía dan un radio finito de al menos 1 mm', () => {
    for (const f of ['; nada', 'G90 G01 X0 Z0 F0.2']) {
      const c = encuadre3d(escenaDe(f));
      expect(Number.isFinite(c.radio)).toBe(true);
      expect(c.radio).toBeGreaterThanOrEqual(1);
      expect(c.centro.every(Number.isFinite)).toBe(true);
    }
  });
  it('contornoEncuadre: los dos círculos extremos del sólido que se encaja', () => {
    const c = encuadre3d(escenaDe('G90 G00 X40 Z5\nG01 Z-20 F0.2', BRUTO));
    const pts = contornoEncuadre(c, 16);
    expect(pts).toHaveLength(32);
    for (const p of pts) {
      expect([c.zMin, c.zMax]).toContain(p[0]);
      expect(alEje(p)).toBeCloseTo(c.radioPieza, 9);
    }
    expect(c.radioPieza).toBeGreaterThanOrEqual(25);
  });
});
