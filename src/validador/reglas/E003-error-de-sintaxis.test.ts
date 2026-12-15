import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E003 } from './E003-error-de-sintaxis';

describe('E003 error de sintaxis', () => {
  it('coma decimal: explica el punto decimal y da el ejemplo X10.5', () => {
    const ds = validarCon(E003, contexto('G00 Z5\nG01 X10,5 F100\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E003');
    expect(d.gravedad).toBe('error');
    expect(d.rango).toEqual({ linea: 2, colIni: 4, colFin: 9 });
    expect(d.que).toContain('X10,5');
    expect(d.porque).toContain('punto');
    expect(d.como).toContain('X10.5');
    expect(d.ejemplo).toBe('G01 X10.5 F100');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 245 });
  });

  it('carácter no reconocido: se dispara y el ejemplo lo quita', () => {
    const ds = validarCon(E003, contexto('G01 X5 ¿ F100\nM30\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].rango.linea).toBe(1);
    expect(ds[0].que).toContain('¿');
    expect(ds[0].ejemplo).toBe('G01 X5 F100');
    esSintaxis8055t(ds[0].ejemplo);
  });

  it('el caso general dice qué encontró el analizador y cómo leer un bloque', () => {
    const [d] = validarCon(E003, contexto('G01 X5 ¿ F100\nM30\n'));
    expect(d.porque).toContain('El analizador se detuvo en «¿»');
    expect(d.porque).toContain('columna 8');
    expect(d.como).toContain('de izquierda a derecha');
  });

  it('falta cerrar un paréntesis', () => {
    const ds = validarCon(E003, contexto('(P1=3\nM30\n'));
    expect(ds.length).toBeGreaterThan(0);
    expect(ds[0].rango.linea).toBe(1);
    expect(ds[0].ejemplo).toBe('(P1=3)');
    esSintaxis8055t(ds[0].ejemplo);
    expect(ds[0].referencia).toMatchObject({ pagina: 473 });
  });

  it('no repite los errores que ya cuenta E002 (variables #)', () => {
    expect(validarCon(E003, contexto('#100=1\nM30\n'))).toEqual([]);
  });

  it('no se dispara con el programa corregido', () => {
    expect(validarCon(E003, contexto('G00 Z5\nG01 X10.5 F100\n; comentario con coma, aquí 1,5\nM30\n'))).toEqual([]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E003.controles).toContain('haas-fresa');
  });

  it('se aplica al 8055M (fresa) y cita las páginas de su manual', () => {
    const ds = validarCon(E003, contextoM('G01 X10,5 F100\n'));
    expect(ds.length).toBeGreaterThan(0);
    const d = ds[0];
    expect(d.codigo).toBe('E003');
    expect(d.referencia?.manual).toBe('8055M');
    expect(d.referencia?.pagina).toBe(61);
    expect(d.porque).toContain('pág. 61');
  });
});
