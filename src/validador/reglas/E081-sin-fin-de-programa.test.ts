import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E081 } from './E081-sin-fin-de-programa';

describe('E081 sin fin de programa', () => {
  it('se dispara si la ejecución acaba sin M30 ni M02: error, en el último bloque', () => {
    const ds = validarCon(E081, contexto('G00 X50 Z5\nG01 Z-10 F0.2\nG00 X100\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E081');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(3);
    expect(d.porque).toContain('M05');
    expect(d.porque).toContain('pág. 288');
    expect(d.ejemplo).toBe('M30');
    esSintaxis8055t(d.ejemplo);
  });

  it('no se dispara con M30 o M02', () => {
    expect(validarCon(E081, contexto('G00 X50\nM30\n'))).toEqual([]);
    expect(validarCon(E081, contexto('G00 X50\nM02\n'))).toEqual([]);
  });

  it('no se dispara si la ejecución se detuvo antes (variable sin valor): ahí no se sabe cómo acabaría', () => {
    expect(validarCon(E081, contexto('G00 XP100\nM30\n'))).toEqual([]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E081.controles).toContain('haas-fresa');
  });

  it('se aplica al 8055M (fresa) y cita las páginas de su manual', () => {
    const ds = validarCon(E081, contextoM('G00 X10\n'));
    expect(ds.length).toBeGreaterThan(0);
    const d = ds[0];
    expect(d.codigo).toBe('E081');
    expect(d.referencia?.manual).toBe('8055M');
    expect(d.referencia?.pagina).toBe(75);
    expect(d.porque).toContain('pág. 75');
  });
});
