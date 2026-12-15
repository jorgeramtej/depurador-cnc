import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E030 } from './E030-sin-herramienta';

describe('E030 mecanizado sin herramienta activa', () => {
  it('se dispara con mecanizado sin T: código, línea, texto del manual y ejemplo en sintaxis 8055T', () => {
    const ds = validarCon(E030, contexto('S1000 M03\nG00 X50 Z5\nG01 Z-20 F100\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E030');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(3);
    expect(d.que).toContain('G01 Z-20 F100');
    expect(d.porque).toContain('no aplica compensación longitudinal');
    expect(d.ejemplo).toBe('T1 D1');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 284 });
  });

  it('se avisa solo la primera vez, aunque siga mecanizando sin herramienta', () => {
    const ds = validarCon(E030, contexto('S1000 M03\nG00 X30 Z5\nG01 X20 Z-10 F100\nG01 Z-30 F100\nM30\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([3]);
  });

  it('no se dispara con la herramienta seleccionada antes ni con solo rápidos', () => {
    expect(validarCon(E030, contexto('T1 D1\nG01 Z-20 F100\n'))).toEqual([]);
    expect(validarCon(E030, contexto('G00 X50 Z5\nG00 Z-20\n'))).toEqual([]);
    expect(validarCon(E030, contexto('G01 Z-20 F100 T1 D1\n'))).toEqual([]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E030, contextoFresa('G01 X10 F100\n'))).toEqual([]);
  });
});
