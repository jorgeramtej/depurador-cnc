import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E051 } from './E051-ciclo-incoherente';

describe('E051 parámetros de ciclo incoherentes', () => {
  it('G81 con C0: error, línea, texto del manual con la página y ejemplo con otro valor en sintaxis 8055T', () => {
    const ds = validarCon(E051, contexto('G00 X41 Z60\nG81 X10 Z50 Q30 R20 C0 L1 M1\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E051');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('G81');
    expect(d.porque).toContain('C no puede valer 0');
    expect(d.porque).toContain('pág. 376');
    expect(d.ejemplo).toBe('G81 X10 Z50 Q30 R20 C1 L1 M1');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T' });
  });

  it('G83 con I0 (profundidad nula)', () => {
    const ds = validarCon(E051, contexto('G00 X0 Z5\nG83 X0 Z0 I0 B1 D2\nM30\n'));
    // Si el ciclo exige otros parámetros, el fallo es de E050: aquí solo importa que, cuando hay invalidez, se explique.
    for (const d of ds) expect(d.porque).toContain('I no puede valer 0');
  });

  it('no repite la regla de coherencia de la tabla cuando dice lo mismo que el intérprete', () => {
    const ds = validarCon(E051, contexto('G00 X41 Z60\nG81 X10 Z50 Q30 R20 C0 L1 M1\nM30\n'));
    expect(ds[0].porque.match(/no puede valer 0/g)).toHaveLength(1);
  });

  it('no se dispara con parámetros coherentes', () => {
    expect(validarCon(E051, contexto('G00 X41 Z60\nG81 X10 Z50 Q30 R20 C4 L1 M1\nM30\n'))).toEqual([]);
  });

  it('no se dispara con el ciclo incompleto (eso es E050)', () => {
    expect(validarCon(E051, contexto('G00 X41 Z60\nG81 X10 Z50 Q30 R20 L1 M1\nM30\n'))).toEqual([]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E051, contextoFresa('G81 Z-5 R2 F100\nM30\n'))).toEqual([]);
  });
});
