import { describe, expect, it } from 'vitest';
import { Text } from '@codemirror/state';
import { diagnosticosACodeMirror, rangoAPosiciones, textoDelEditor } from '../../src/ui/editor/marcas';
import type { Diagnostico } from '../../src/validador/regla';
import { depurar } from '../../src/validador/depurar';

const doc = (fuente: string) => textoDelEditor(fuente);

const diag = (linea: number, colIni: number, colFin: number, gravedad: Diagnostico['gravedad'] = 'error'): Diagnostico => ({
  codigo: 'E999', gravedad, rango: { linea, colIni, colFin }, indiceBloque: 0, que: 'Qué.', porque: 'Porque.', como: 'Cómo.',
});

describe('rango del diagnóstico → posiciones de CodeMirror', () => {
  it('línea base 1, columna base 0 y colFin exclusivo', () => {
    const d = doc('G00 X10\nG01 Z0,5 F0.2\nM30');
    // «Z0,5» en la línea 2, columnas 4..8
    const p = rangoAPosiciones(d, { linea: 2, colIni: 4, colFin: 8 });
    expect(d.sliceString(p.from, p.to)).toBe('Z0,5');
  });

  it('en un texto con CRLF marca el mismo fragmento que con LF', () => {
    const fuente = 'G00 X10\r\nG01 Z0,5 F0.2\r\nM30\r\n';
    const d = doc(fuente);
    expect(d.lines).toBe(4);
    const r = depurar(fuente, 'fagor-8055t').diagnosticos.find((x) => x.codigo === 'E003')!;
    const p = rangoAPosiciones(d, r.rango);
    expect(d.sliceString(p.from, p.to)).toBe('Z0,5');
  });

  it('un rango que llega al \\r final de una línea CRLF se recorta al final de la línea', () => {
    const d = doc('G00 X10\r\nM30');
    const p = rangoAPosiciones(d, { linea: 1, colIni: 0, colFin: 8 });
    expect(d.sliceString(p.from, p.to)).toBe('G00 X10');
  });

  it('recorta líneas y columnas fuera del documento sin lanzar', () => {
    const d = doc('G00 X10\nM30');
    expect(rangoAPosiciones(d, { linea: 99, colIni: 0, colFin: 3 })).toEqual({ from: d.line(2).from, to: d.line(2).to });
    expect(rangoAPosiciones(d, { linea: 0, colIni: -4, colFin: 2 })).toEqual({ from: 0, to: 2 });
    const p = rangoAPosiciones(d, { linea: 1, colIni: 5, colFin: 3 });
    expect(p.from).toBeLessThanOrEqual(p.to);
  });

  it('un rango vacío marca la línea entera para que el subrayado se vea', () => {
    const d = doc('G00 X10\nM30');
    const p = rangoAPosiciones(d, { linea: 1, colIni: 3, colFin: 3 });
    expect(d.sliceString(p.from, p.to)).toBe('G00 X10');
  });

  it('en una línea vacía from y to coinciden', () => {
    const d = doc('G00\n\nM30');
    const p = rangoAPosiciones(d, { linea: 2, colIni: 0, colFin: 1 });
    expect(p.from).toBe(p.to);
    expect(p.from).toBe(d.line(2).from);
  });
});

describe('diagnósticos → @codemirror/lint', () => {
  it('traduce la gravedad: error → error, aviso → warning, consejo → info', () => {
    const d = Text.of(['G00 X10', 'M30']);
    const r = diagnosticosACodeMirror(d, [diag(1, 0, 3), diag(1, 4, 7, 'aviso'), diag(2, 0, 3, 'consejo')]);
    expect(r.map((x) => x.severity)).toEqual(['error', 'warning', 'info']);
    expect(r[0]!.message).toContain('E999');
    expect(r[0]!.message).toContain('Qué.');
  });
});
