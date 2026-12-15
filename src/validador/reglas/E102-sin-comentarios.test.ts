import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E102 } from './E102-sin-comentarios';

describe('E102 programa sin comentarios', () => {
  it('se dispara una vez, en la primera línea: consejo, con un comentario de ejemplo', () => {
    const ds = validarCon(E102, contexto('G00 X50 Z5\nG01 Z-10 F0.2\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E102');
    expect(d.gravedad).toBe('consejo');
    expect(d.rango.linea).toBe(1);
    expect(d.porque).toContain('pág. 248');
    expect(d.ejemplo).toContain(';');
    esSintaxis8055t(d.ejemplo);
  });

  it('no se dispara si hay algún comentario (bloque entero o al final de un bloque)', () => {
    expect(validarCon(E102, contexto('; PIEZA 1\nG00 X50 Z5\nM30\n'))).toEqual([]);
    expect(validarCon(E102, contexto('G00 X50 Z5 ; aproximación\nM30\n'))).toEqual([]);
  });

  it('un programa vacío no da nada', () => {
    expect(validarCon(E102, contexto(''))).toEqual([]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E102.controles).toContain('haas-fresa');
  });

  it('se aplica al 8055M (fresa) y cita las páginas de su manual', () => {
    const ds = validarCon(E102, contextoM('G00 X10\n'));
    expect(ds.length).toBeGreaterThan(0);
    const d = ds[0];
    expect(d.codigo).toBe('E102');
    expect(d.referencia?.manual).toBe('8055M');
    expect(d.referencia?.pagina).toBe(36);
    expect(d.porque).toContain('pág. 36');
  });
});
