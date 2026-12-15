import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E050 } from './E050-ciclo-incompleto';

describe('E050 ciclo fijo con parámetros obligatorios ausentes', () => {
  it('G81 sin C: error, línea, parámetro con su significado y ejemplo que lo añade en sintaxis 8055T', () => {
    const ds = validarCon(E050, contexto('G00 X41 Z60\nG81 X10 Z50 Q30 R20 L1 M1\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E050');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('G81');
    expect(d.que).toContain('C');
    expect(d.porque).toContain('Qué significa lo que falta: C:');
    expect(d.porque).toContain('Paso de torneado');
    expect(d.ejemplo).toBe('G81 X10 Z50 Q30 R20 L1 M1 C1');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T' });
    expect(d.pendiente).toBeUndefined();
    expect(d.idDuda).toBeUndefined();
  });

  it('nombra todos los parámetros que faltan', () => {
    const ds = validarCon(E050, contexto('G00 X50 Z30\nG81 X10 Z50\nM30\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].que).toMatch(/Q, R, C|C, Q, R|Q, R/);
    expect(ds[0].que).toContain('faltan los parámetros');
    esSintaxis8055t(ds[0].ejemplo);
  });

  it('«como» en singular para un parámetro y en plural para varios', () => {
    const uno = validarCon(E050, contexto('G00 X41 Z60\nG81 X10 Z50 Q30 R20 L1 M1\nM30\n'))[0];
    expect(uno.como).toContain('el parámetro que falta');
    expect(uno.como).toContain('El valor del ejemplo es solo orientativo');
    const varios = validarCon(E050, contexto('G00 X50 Z30\nG81 X10 Z50\nM30\n'))[0];
    expect(varios.como).toContain('los parámetros que faltan');
    expect(varios.como).toContain('Los valores del ejemplo son solo orientativos');
  });

  it('G88 sin D (D-009): pendiente, aviso con la frase de pendiente y la duda', () => {
    const ctx = contexto('G00 X50 Z30\nG88 X30 Z0 Q20 R20 C6\nM30\n');
    const ds = validarCon(E050, ctx);
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.pendiente).toBe(true);
    expect(d.idDuda).toBe('D-009');
    expect(d.gravedad).toBe('aviso');
    expect(d.porque).toContain('D-009');
    expect(d.porque).toContain('Comportamiento pendiente de validar en la máquina.');
    expect(d.que).toContain('D');
    esSintaxis8055t(d.ejemplo);
  });

  it('no se dispara con el ciclo completo', () => {
    expect(validarCon(E050, contexto('G00 X41 Z60\nG81 X10 Z50 Q30 R20 C4 L1 M1\nM30\n'))).toEqual([]);
  });

  it('un bucle que repite el bloque no repite el diagnóstico', () => {
    const ds = validarCon(E050, contexto('G00 X41 Z60\nN10 G81 X10 Z50 Q30 R20 L1 M1\nRPT N10,N10 N3\nM30\n'));
    expect(ds.filter((d) => d.rango.linea === 2)).toHaveLength(1);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E050, contextoFresa('G81 Z-5\nM30\n'))).toEqual([]);
  });
});

describe('E050 en la fresa (8055M): páginas del propio manual', () => {
  it('no dice que los ciclos no son modales y cita la tabla de G y la modalidad del 8055M', () => {
    const ds = validarCon(E050, contextoM('G90 G17 G54\nG00 X0 Y0 Z50\nG81 G99 X10 Y10 Z2 F100\nG80\nM30\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].porque).not.toContain('no son modales');
    expect(ds[0].porque).not.toContain('275');
    expect(ds[0].porque).toContain('hasta G80');
    expect(ds[0].porque).toContain('pág. 145');
  });

  it('en el torno mantiene lo de que no son modales, con la página de su tabla de G', () => {
    const ds = validarCon(E050, contexto('G00 X41 Z60\nG81 X10 Z50 Q30 R20 L1 M1\nM30\n'));
    expect(ds[0].porque).toContain('los ciclos no son modales (págs. 274-275)');
  });

  it('se aplica a los dos controles Fagor y a los dos Haas', () => {
    expect(E050.controles).toEqual(['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa']);
  });
});
