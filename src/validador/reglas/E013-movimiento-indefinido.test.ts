import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E013 } from './E013-movimiento-indefinido';

describe('E013 movimiento sin G00/G01 programado', () => {
  it('se dispara si el primer movimiento no lleva G00 ni G01: aviso, pendiente de D-008', () => {
    const ds = validarCon(E013, contexto('X40 Z2\nG01 Z-20 F100\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E013');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(1);
    expect(d.que).toContain('X40 Z2');
    expect(d.porque).toContain('IMOVE');
    expect(d.pendiente).toBe(true);
    expect(d.idDuda).toBe('D-008');
    expect(d.porque).toContain('Comportamiento pendiente de validar en la máquina.');
    expect(d.como).toContain('G00');
    expect(d.ejemplo).toBe('G00 X40 Z2');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 292 });
  });

  it('avisa solo del primer movimiento hasta que se programa G00 o G01', () => {
    const ds = validarCon(E013, contexto('X40 Z2\nX30\nZ-5\nG01 Z-20 F100\nM30\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([1]);
  });

  it('no se dispara si G00 o G01 se programan antes del primer movimiento', () => {
    expect(validarCon(E013, contexto('G00 X40 Z2\nG01 Z-20 F100\n'))).toEqual([]);
    expect(validarCon(E013, contexto('G01 F100\nX40\n'))).toEqual([]);
  });

  it('un bloque sin ejes no es un movimiento', () => {
    expect(validarCon(E013, contexto('S1000 M03\nG00 X40\n'))).toEqual([]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E013, contextoFresa('X10\n'))).toEqual([]);
  });
});

describe('E013 con el manual de cada control', () => {
  it('8055T: cita el 8055T, págs. 292-293', () => {
    const d = validarCon(E013, contexto('X40 Z2\nM30\n'))[0];
    expect(d.porque).toContain('8055T');
    expect(d.porque).toContain('págs. 292-293');
  });

  it('8055M: cita el 8055M, pág. 81, y no el 8055T', () => {
    const ds = validarCon(E013, contextoM('G90 G17 G54\nX40 Y2\nM30\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].porque).toContain('8055M');
    expect(ds[0].porque).toContain('pág. 81');
    expect(ds[0].porque).not.toContain('8055T');
    expect(ds[0].referencia).toMatchObject({ manual: '8055M', pagina: 81 });
    expect(ds[0].idDuda).toBe('D-008');
  });

  it('se limita a los dos controles Fagor', () => {
    expect(E013.controles).toEqual(['fagor-8055t', 'fagor-8055m']);
  });
});
