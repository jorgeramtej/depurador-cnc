import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E041 } from './E041-compensacion-sin-salida';

describe('E041 compensación de radio mal anulada', () => {
  it('en un arco: error, línea, texto con la página y ejemplo recto en sintaxis 8055T', () => {
    const ds = validarCon(E041, contexto('G01 X10 Z0 F0.2\nG41 G01 X20 Z0\nG03 X30 Z-5 R5\nG40 X40\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E041');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(4);
    expect(d.que).toContain('G03');
    expect(d.porque).toContain('pág. 345');
    expect(d.ejemplo).toBe('G01 G40 X40');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 345 });
  });

  it('sin movimiento de salida (G40 sola): aviso y ejemplo con G40 G00', () => {
    const ds = validarCon(E041, contexto('G41 G01 X20 Z0 F0.2\nG01 Z-10\nG40\nG00 X50\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(3);
    expect(d.porque).toContain('pág. 345');
    expect(d.porque).toContain('El manual no dice qué muestra el CNC');
    expect(d.ejemplo).toBe('G40 G00 X100 Z100');
    esSintaxis8055t(d.ejemplo);
  });

  it('no se dispara con el ejemplo del manual (G40 G00 X240 Z220; pág. 349)', () => {
    expect(validarCon(E041, contexto('T1 D1\nG42 G01 X0 Z200 F0.2\nG03 X60 Z170 I0 K-30\nG01 Z120\nG40 G00 X240 Z220\nM30\n'))).toEqual([]);
  });

  it('no se dispara si la compensación no estaba activa (G40 de cabecera)', () => {
    expect(validarCon(E041, contexto('G90 G40\nG00 X50 Z5\nG40\nM30\n'))).toEqual([]);
  });

  it('no se dispara cuando el G40 lo pone un ciclo (págs. 338 y 376)', () => {
    // G81 anula la compensación por sí mismo: el bloque del ciclo no lleva G40 y no es un fallo del alumno.
    expect(validarCon(E041, contexto('G00 X41 Z60\nG42 G01 X41 Z60 F0.2\nG81 X10 Z50 Q30 R20 C4 L1 M1\nG00 X60\nM30\n'))).toEqual([]);
  });

  it('una vez por tramo: un segundo G40 sin movimiento no repite; con otra compensación en medio, sí', () => {
    const una = validarCon(E041, contexto('G41 G01 X1 Z1 F1\nG40\nG40\nG00 X5\n'));
    expect(una.map((d) => d.rango.linea)).toEqual([2]);
    const dos = validarCon(E041, contexto('G41 G01 X1 Z1 F1\nG40\nG42 G01 X2 Z2\nG40\n'));
    expect(dos.map((d) => d.rango.linea)).toEqual([2, 4]);
  });

  it('G41 seguido directamente de G40 es el fallo de E040: E041 no lo repite', () => {
    expect(validarCon(E041, contexto('G01 X10 Z0 F0.2\nG41\nG40\nG00 X50\nM30\n'))).toEqual([]);
    // Con movimiento entre medio, el G40 sin movimiento sí es de E041.
    expect(validarCon(E041, contexto('G01 X10 Z0 F0.2\nG41 G01 X20\nG40\nG00 X50\n')).map((d) => d.rango.linea)).toEqual([3]);
  });

  it('declara su gravedad doble para el catálogo', () => {
    expect(E041.notaGravedad).toBe('error (en arco) / aviso (sin movimiento)');
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E041, contextoFresa('G01 X10 F100\nG40\n'))).toEqual([]);
  });
});
