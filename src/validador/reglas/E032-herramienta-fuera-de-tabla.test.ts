import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import type { ContextoValidacion } from '../regla';
import { E032 } from './E032-herramienta-fuera-de-tabla';

const conTabla = (c: ContextoValidacion, numeros: number[]): ContextoValidacion => ({ ...c, herramientas: numeros.map((numero) => ({ numero })) });

describe('E032 herramienta que no está en la tabla de herramientas', () => {
  it('se dispara con una T que no está en la tabla: aviso, línea y ejemplo en sintaxis 8055T', () => {
    const ds = validarCon(E032, conTabla(contexto('T1 D1\nG00 X50 Z5\nT5 D5\nM30\n'), [1, 2]));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E032');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(3);
    expect(d.que).toContain('T5');
    expect(d.que).toContain('T1, T2');
    expect(d.porque).toContain('tabla de herramientas');
    expect(d.ejemplo).toBe('T1 D1');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 283 });
  });

  it('no se dispara si la herramienta está en la tabla', () => {
    expect(validarCon(E032, conTabla(contexto('T1 D1\nT2 D2\n'), [1, 2]))).toEqual([]);
  });

  it('sin tabla de herramientas no se comprueba nada', () => {
    expect(validarCon(E032, contexto('T9 D9\nG00 X50\n'))).toEqual([]);
  });

  it('avisa una vez por número de herramienta', () => {
    const ds = validarCon(E032, conTabla(contexto('T5 D5\nG00 X50\nT5 D5\nT6 D6\n'), [1]));
    expect(ds.map((d) => d.rango.linea)).toEqual([1, 4]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E032, conTabla(contextoFresa('T5\nG01 X10 F100\n'), [1]))).toEqual([]);
  });
});
