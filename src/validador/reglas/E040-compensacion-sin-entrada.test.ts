import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E040 } from './E040-compensacion-sin-entrada';

describe('E040 compensación de radio mal iniciada', () => {
  it('en un arco (G03 en el mismo bloque): error, línea, texto con la página y ejemplo recto en sintaxis 8055T', () => {
    const ds = validarCon(E040, contexto('G01 X10 Z0 F0.2\nG41 G03 X20 Z-5 R5\nG40 G01 X30\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E040');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('G41');
    expect(d.que).toContain('G03');
    expect(d.porque).toContain('pág. 339');
    expect(d.ejemplo).toBe('G41 G01 X20 Z-5');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 339 });
  });

  it('en un arco heredado de un bloque anterior (G03 modal): error y ejemplo con G01 delante', () => {
    const ds = validarCon(E040, contexto('G90 G03 X10 Z-5 R5 F0.2\nG42 X20 Z-6\nG40 G01 X30\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].gravedad).toBe('error');
    expect(ds[0].rango.linea).toBe(2);
    expect(ds[0].ejemplo).toBe('G01 G42 X20 Z-6');
    esSintaxis8055t(ds[0].ejemplo);
  });

  it('sin movimiento de entrada (G41 y luego G40 con movimiento): aviso, no error, y no afirma un error del CNC', () => {
    const ds = validarCon(E040, contexto('G01 X10 Z0 F0.2\nG41\nG40 G00 X50\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('G41');
    expect(d.porque).toContain('pág. 349');
    expect(d.porque).toContain('El manual no dice qué hace el CNC');
    expect(d.ejemplo).toBe('G41 G01 X20 Z2');
    esSintaxis8055t(d.ejemplo);
  });

  it('sin movimiento de entrada hasta el final del programa', () => {
    const ds = validarCon(E040, contexto('G01 X10 Z0 F0.2\nG42\nM30\n'));
    expect(ds.map((d) => [d.rango.linea, d.gravedad])).toEqual([[2, 'aviso']]);
  });

  it('no se dispara con el ejemplo del manual (G42 G01 en el mismo bloque, G40 G00 de salida; pág. 349)', () => {
    const p = 'T1 D1\nG90 G00 X240 Z220\nG42 G01 X0 Z200 F0.2\nG03 X60 Z170 I0 K-30\nG01 Z120\nG02 X120 Z90 I30 K0\nG01 X160\nG40 G00 X240 Z220\nM30\n';
    expect(validarCon(E040, contexto(p))).toEqual([]);
  });

  it('no se dispara si el movimiento de entrada viene en el bloque siguiente', () => {
    expect(validarCon(E040, contexto('G00 X50 Z5\nG41\nG01 X20 Z0 F0.2\nG40 G00 X50\nM30\n'))).toEqual([]);
  });

  it('no se dispara si un ciclo anula la compensación (el ciclo es el movimiento)', () => {
    expect(validarCon(E040, contexto('G00 X41 Z60\nG42\nG81 X10 Z50 Q30 R20 C4 L1 M1\nG00 X60\nM30\n'))).toEqual([]);
  });

  it('una vez por tramo: repetir G41 en un arco con la compensación activa no repite; tras G40 y volver a romperla, sí', () => {
    const una = validarCon(E040, contexto('G01 X1 Z1 F1\nG41 G03 X5 Z-1 R3\nG41 G03 X8 Z-2 R3\nG40 G01 X9\nM30\n'));
    expect(una.map((d) => d.rango.linea)).toEqual([2]);
    const dos = validarCon(E040, contexto('G01 X1 Z1 F1\nG41 G03 X5 Z-1 R3\nG40 G01 X9\nG41 G03 X8 Z-2 R3\nG40 G01 X9\n'));
    expect(dos.map((d) => d.rango.linea)).toEqual([2, 4]);
  });

  it('declara su gravedad doble para el catálogo', () => {
    expect(E040.notaGravedad).toBe('error (en arco) / aviso (sin movimiento)');
  });

  it('en la fresa Haas (el sintético lleva ese id) solo da el error del arco: alarma de la pág. 252', () => {
    const ds = validarCon(E040, contextoFresa('G01 X10 F100\nG41 G03 X20 Y5 R5\n'));
    expect(ds.map((d) => [d.gravedad, d.rango.linea])).toEqual([['error', 2]]);
    expect(validarCon(E040, contextoFresa('G01 X10 F100\nG41\nM30\n'))).toEqual([]);
  });
});
