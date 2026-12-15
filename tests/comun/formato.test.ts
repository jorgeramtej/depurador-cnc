import { describe, expect, it } from 'vitest';
import { numeroEs } from '../../src/comun/formato';

describe('numeroEs: números en la prosa, a la española', () => {
  it('coma decimal y tres decimales por defecto', () => {
    expect(numeroEs(2.0616)).toBe('2,062');
    expect(numeroEs(0.5)).toBe('0,5');
  });
  it('quita los ceros sobrantes y la coma si no hay decimales', () => {
    expect(numeroEs(1.5)).toBe('1,5');
    expect(numeroEs(25)).toBe('25');
    expect(numeroEs(2.0004)).toBe('2');
    expect(numeroEs(10.1)).toBe('10,1');
  });
  it('acepta otro número de decimales', () => {
    expect(numeroEs(2.061553, 4)).toBe('2,0616');
    expect(numeroEs(0.01, 4)).toBe('0,01');
    expect(numeroEs(3.7, 0)).toBe('4');
  });
  it('sin separador de miles', () => {
    expect(numeroEs(12345.678)).toBe('12345,678');
  });
  it('negativos y cero negativo', () => {
    expect(numeroEs(-32.562)).toBe('-32,562');
    expect(numeroEs(-0.0001)).toBe('0');
    expect(numeroEs(-0)).toBe('0');
  });
  it('valores no finitos se escriben tal cual, sin lanzar', () => {
    expect(numeroEs(Number.NaN)).toBe('NaN');
    expect(numeroEs(Infinity)).toBe('Infinity');
  });
});
