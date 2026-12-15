import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E004 } from './E004-codigos-incompatibles';

describe('E004 dos códigos incompatibles en el mismo bloque', () => {
  it('G00 y G01 juntos: error, rango, ejemplo con el último y referencia del manual', () => {
    const ds = validarCon(E004, contexto('G00 G01 X5 F100\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E004');
    expect(d.gravedad).toBe('error');
    expect(d.rango).toEqual({ linea: 1, colIni: 0, colFin: 7 });
    expect(d.que).toContain('G00');
    expect(d.que).toContain('G01');
    expect(d.porque).toContain('incompatibles');
    expect(d.ejemplo).toBe('G01 X5 F100');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 292 });
  });

  it('G90 y G91 juntos', () => {
    const [d] = validarCon(E004, contexto('G90 G91 X5\n'));
    expect(d.codigo).toBe('E004');
    expect(d.referencia).toMatchObject({ pagina: 254 });
  });

  it('dos traslados de origen en un bloque: el manual dice que se programan solos (pág. 269)', () => {
    const [d] = validarCon(E004, contexto('G54 G58\n'));
    expect(d.gravedad).toBe('error');
    expect(d.referencia).toMatchObject({ pagina: 269 });
    expect(d.porque).toContain('269');
  });

  it('M03 y M05 en el mismo bloque: no es error, se ejecutan en orden y vale la última (pág. 287)', () => {
    const [d] = validarCon(E004, contexto('M03 M05\n'));
    expect(d.gravedad).toBe('aviso');
    expect(d.referencia).toMatchObject({ pagina: 287 });
    expect(d.porque).toContain('una tras otra');
    expect(d.ejemplo).toBe('M05');
    esSintaxis8055t(d.ejemplo);
  });

  it('no se dispara con códigos de grupos distintos, repetidos, o sin grupo', () => {
    expect(validarCon(E004, contexto('G01 G90 G95 G18 X5 F0.2\nG04 G00\nM03 M08\nG01 G01 X1\nM30\n'))).toEqual([]);
  });

  it('no se dispara con el programa corregido', () => {
    expect(validarCon(E004, contexto('G00 X5\nG01 X5 F100\nM30\n'))).toEqual([]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E004.controles).toContain('haas-fresa');
  });

  it('se aplica al 8055M (fresa) y cita las páginas de su manual', () => {
    const ds = validarCon(E004, contextoM('G00 G01 X5\n'));
    expect(ds.length).toBeGreaterThan(0);
    const d = ds[0];
    expect(d.codigo).toBe('E004');
    expect(d.referencia?.manual).toBe('8055M');
    expect(d.que).toContain('G00');
  });
});
