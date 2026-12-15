import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, validarCon } from '../../../tests/validador/ayuda';
import { E090 } from './E090-destino-inexistente';

describe('E090 salto o llamada a un destino inexistente', () => {
  it('GOTO a una etiqueta que no existe: error, en su línea, citando la pág. 476', () => {
    const ds = validarCon(E090, contexto('G00 X50 Z5\n(GOTO N99)\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E090');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('N99');
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 476 });
  });

  it('CALL a una subrutina que no existe cita la pág. 478', () => {
    const ds = validarCon(E090, contexto('(CALL 7)\nM30\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].que).toContain('7');
    expect(ds[0].referencia).toMatchObject({ pagina: 478 });
  });

  it('no se dispara si el destino existe', () => {
    expect(validarCon(E090, contexto('(GOTO N10)\nG00 X1\nN10 G00 X50\nM30\n'))).toEqual([]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E090.controles).toContain('haas-fresa');
  });

  it('se aplica al 8055M (fresa) y cita las páginas de su manual', () => {
    const ds = validarCon(E090, contextoM('(GOTO N99)\n'));
    expect(ds.length).toBeGreaterThan(0);
    const d = ds[0];
    expect(d.codigo).toBe('E090');
    expect(d.referencia?.manual).toBe('8055M');
    expect(d.referencia?.pagina).toBe(389);
    expect(d.porque).toContain('pág. 389');
  });
});
