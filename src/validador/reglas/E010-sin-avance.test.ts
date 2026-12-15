import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E010 } from './E010-sin-avance';

describe('E010 interpolación sin avance programado', () => {
  it('se dispara con G01 sin F: código, línea, texto del manual y ejemplo en sintaxis 8055T', () => {
    const ds = validarCon(E010, contexto('G00 X40 Z2\nG01 Z-20\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E010');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(2);
    expect(d.indiceBloque).toBe(1);
    expect(d.que).toContain('G01 Z-20');
    expect(d.porque).toContain('F0');
    expect(d.porque).toContain('MAXFEED');
    expect(d.porque).toContain('modal');
    expect(d.ejemplo).toBe('G01 Z-20 F100');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 280 });
  });

  it('un arco sin F y un ciclo que avanza sin F también se avisan, solo la primera vez', () => {
    const arco = validarCon(E010, contexto('G00 X0 Z0\nG03 X20 Z-10 I0 K-10\nG01 Z-30\nM30\n'));
    expect(arco.map((d) => d.rango.linea)).toEqual([2]);
    const ciclo = validarCon(E010, contexto('G00 X30 Z5\nG81 X20 Z-10\nM30\n'));
    expect(ciclo.every((d) => d.codigo === 'E010')).toBe(true);
  });

  it('con G95 propone un avance por vuelta', () => {
    const [d] = validarCon(E010, contexto('G95\nG01 Z-20\n'));
    expect(d.ejemplo).toBe('G01 Z-20 F0.2');
    esSintaxis8055t(d.ejemplo);
  });

  it('no se dispara con el programa corregido, con F en un bloque anterior (modal) ni con G00', () => {
    expect(validarCon(E010, contexto('G00 X40 Z2\nG01 Z-20 F100\nM30\n'))).toEqual([]);
    expect(validarCon(E010, contexto('F100\nG00 X40 Z2\nG01 Z-20\nX30\nM30\n'))).toEqual([]);
    expect(validarCon(E010, contexto('G00 X40 Z2\nZ-20\nM30\n'))).toEqual([]);
  });

  it('un F0 explícito también se avisa, con su propio texto (avance máximo MAXFEED)', () => {
    const ds = validarCon(E010, contexto('G01 Z-20 F0\nX30\nM30\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].gravedad).toBe('error');
    expect(ds[0].que).toContain('F0');
    expect(ds[0].que).toContain('programaste F0');
    expect(ds[0].porque).toContain('MAXFEED');
    expect(ds[0].ejemplo).toBe('G01 Z-20 F100');
    esSintaxis8055t(ds[0].ejemplo);
  });

  it('avisa una vez por tramo: otra vez solo si tras una F válida se vuelve a quedar sin F', () => {
    const una = validarCon(E010, contexto('G01 Z-20\nX30\nZ-40\nM30\n'));
    expect(una).toHaveLength(1);
    const valida = validarCon(E010, contexto('G01 Z-20 F100\nX30\nF0\nZ-40\nZ-50\nM30\n'));
    expect(valida.map((d) => d.rango.linea)).toEqual([4]);
    const dos = validarCon(E010, contexto('G01 Z-20\nF100\nX30\nF0\nZ-40\n'));
    expect(dos.map((d) => d.rango.linea)).toEqual([1, 5]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E010.controles).toContain('haas-fresa');
  });

  it('se aplica al 8055M (fresa) y cita las páginas de su manual', () => {
    const ds = validarCon(E010, contextoM('G01 X10\n'));
    expect(ds.length).toBeGreaterThan(0);
    const d = ds[0];
    expect(d.codigo).toBe('E010');
    expect(d.referencia?.manual).toBe('8055M');
    expect(d.referencia?.pagina).toBe(65);
    expect(d.porque).toContain('pág. 65');
  });
});
