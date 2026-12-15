import { describe, expect, it } from 'vitest';
import { depurar } from '../depurar';

describe('programa de fresa con el torno 8055T', () => {
  it('solo da diagnósticos de existencia y sintaxis (E001, E002, E003; y E050, porque el G81 sin parámetros sí es un ciclo del 8055T), sin excepciones', () => {
    const fuente = ['G17', 'G43 H1', 'G81 Z-5 R2 F100', 'M06', '#100=1', 'G00 X10 Y10', 'M30'].join('\n') + '\n';
    let ds: ReturnType<typeof depurar>['diagnosticos'] = [];
    expect(() => { ds = depurar(fuente, 'fagor-8055t').diagnosticos; }).not.toThrow();
    const codigos = new Set(ds.map((d) => d.codigo));
    expect(codigos.has('E001')).toBe(true);
    expect(codigos.has('E002')).toBe(true);
    expect(ds.filter((d) => d.codigo === 'E003')).toEqual([]);
    // Desde la tarea 1.18 también son legítimos los consejos y avisos de estructura de cualquier programa sin cabecera, origen
    // ni comentarios (E100, E080, E102): no dependen de que el programa sea de fresa.
    for (const c of codigos) expect(['E001', 'E002', 'E003', 'E050', 'E110', 'E080', 'E100', 'E102']).toContain(c);
    // E050 es legítimo: G81 es un ciclo fijo real del 8055T (torneado, pág. 376) y la línea 3 no trae sus parámetros obligatorios.
    // La lista de códigos permitidos se mantiene estrecha: a existencia y sintaxis solo se suman E050 (y E110) y, desde la 1.18,
    // los avisos de estructura que da cualquier programa sin cabecera, origen ni comentarios (E080, E100, E102).
    expect(ds.filter((d) => d.codigo === 'E050').map((d) => d.rango.linea)).toEqual([3]);
    // G43 (línea 2) es el E001; la variable #100 (línea 5) es el E002, una sola vez.
    expect(ds.filter((d) => d.codigo === 'E001').map((d) => d.rango.linea)).toEqual([2]);
    expect(ds.filter((d) => d.codigo === 'E002').map((d) => d.rango.linea)).toEqual([5]);
  });
});
