import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E021 } from './E021-cabezal-sin-velocidad';

describe('E021 cabezal en marcha sin velocidad S', () => {
  it('con G97 y M03 sin S y luego mecanizando: aviso pendiente (el manual no dice qué velocidad usa)', () => {
    const ds = validarCon(E021, contexto('T1 D1\nM03\nG01 Z-20 F100\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E021');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('M03');
    expect(d.porque).toContain('Comportamiento pendiente de validar en la máquina.');
    expect(d.porque).toContain('no dice a qué velocidad');
    expect(d.pendiente).toBe(true);
    expect(d.idDuda).toBe('D-026');
    expect(d.ejemplo).toBe('S1000 M03');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 281 });
  });

  it('con G96 el manual dice que el CNC da error: gravedad error, sin texto de pendiente', () => {
    const ds = validarCon(E021, contexto('G96\nM03\nG01 Z-20 F100\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].gravedad).toBe('error');
    expect(ds[0].porque).toContain('muestra un error');
    expect(ds[0].porque).not.toContain('pendiente de validar');
    expect(ds[0].idDuda).toBeUndefined();
    expect(ds[0].ejemplo).toBe('S180 M03');
    esSintaxis8055t(ds[0].ejemplo);
    expect(ds[0].referencia).toMatchObject({ pagina: 279 });
  });

  it('G92 S es un límite y M19 S una posición: no cuentan como velocidad', () => {
    expect(validarCon(E021, contexto('G92 S2000\nM03\nG01 Z-20 F100\n'))).toHaveLength(1);
    expect(validarCon(E021, contexto('M03\nM19 S90\nG01 Z-20 F100\n'))).toHaveLength(1);
  });

  it('no se dispara con S antes, en el mismo bloque o en el bloque siguiente al M03', () => {
    expect(validarCon(E021, contexto('S1000 M03\nG01 Z-20 F100\n'))).toEqual([]);
    expect(validarCon(E021, contexto('S1000\nM03\nG01 Z-20 F100\n'))).toEqual([]);
    expect(validarCon(E021, contexto('M03\nS1000\nG01 Z-20 F100\n'))).toEqual([]);
    expect(validarCon(E021, contexto('G00 X50 Z5\nM30\n'))).toEqual([]);
  });

  it('avisa una vez por tramo: no en cada bloque, y otra vez solo si se para y se arranca de nuevo', () => {
    const una = validarCon(E021, contexto('M03\nG01 Z-20 F100\nX30\nZ-40\nM30\n'));
    expect(una).toHaveLength(1);
    const dos = validarCon(E021, contexto('M03\nG01 Z-20 F100\nM05\nM04\nG01 Z-40 F100\n'));
    expect(dos.map((d) => d.rango.linea)).toEqual([1, 4]);
  });

  it('si el cabezal se para sin haber recibido nunca una S, se avisa en el M03', () => {
    const ds = validarCon(E021, contexto('M03\nG00 X50\nM05\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([1]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E021, contextoFresa('M03\nG01 X10 F100\n'))).toEqual([]);
  });
});
