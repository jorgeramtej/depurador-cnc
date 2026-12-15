import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, validarCon } from '../../../tests/validador/ayuda';
import { cargarDialecto } from '../../dialectos/cargar';
import { interpretar } from '../../nucleo/interprete';
import { analizar } from '../../nucleo/parser';
import type { ContextoValidacion } from '../regla';
import { E091 } from './E091-limite-de-ejecucion';

/** Contexto con un límite de bloques pequeño para no ejecutar 100000 bloques en el test. */
function conLimite(fuente: string, limite: number): ContextoValidacion {
  const dialecto = cargarDialecto('fagor-8055t');
  const programa = analizar(fuente, dialecto.sintaxis);
  const traza = interpretar(programa, dialecto, { config: {}, toleranciaArco: 0.01, limiteBloques: limite });
  return { programa, dialecto, traza, herramientas: [], toleranciaArco: 0.01 };
}

describe('E091 límite de ejecución superado', () => {
  it('se dispara con un GOTO sin salida: error, en el bloque donde se detuvo, una sola vez', () => {
    const ds = validarCon(E091, conLimite('N10 G01 X1 F100\n(GOTO N10)\nM30\n', 50));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E091');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(1);
    expect(d.indiceBloque).toBe(0);
    expect(d.que).toContain('50');
    expect(d.porque).toContain('pág. 476');
  });

  it('no se dispara si el programa termina', () => {
    expect(validarCon(E091, contexto('N10 G01 X1 F100\n(RPT N10, N10) N3\nM30\n'))).toEqual([]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E091, contextoFresa('G00 X10\n'))).toEqual([]);
  });
});
