import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E080 } from './E080-sin-origen-de-pieza';

describe('E080 sin origen de pieza antes del primer movimiento', () => {
  it('se dispara en el primer movimiento si no hay G54-G57 ni G92 con cotas: aviso, citando la pág. 269', () => {
    const ds = validarCon(E080, contexto('G90 G71\nT1 D1\nG00 X50 Z5\nG01 Z-10 F0.2\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E080');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(3);
    expect(d.que).toContain('G00 X50 Z5');
    expect(d.porque).toContain('apagar y encender');
    expect(d.porque).toContain('pág. 269');
    expect(d.ejemplo).toBe('G54');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 269 });
  });

  it('no se dispara con G54 o con una preselección G92 X Z antes de moverse', () => {
    expect(validarCon(E080, contexto('G54\nG00 X50 Z5\nM30\n'))).toEqual([]);
    expect(validarCon(E080, contexto('G92 X100 Z50\nG00 X50 Z5\nM30\n'))).toEqual([]);
  });

  it('G92 S (límite de rpm) no es un origen; un G53 (cotas máquina) antes del origen no es el primer movimiento', () => {
    expect(validarCon(E080, contexto('G92 S2000\nG00 X50 Z5\nM30\n')).map((d) => d.rango.linea)).toEqual([2]);
    expect(validarCon(E080, contexto('G53 X200 Z300\nG54\nG00 X50 Z5\nM30\n'))).toEqual([]);
  });

  it('un programa sin movimientos no da nada', () => {
    expect(validarCon(E080, contexto('G90\nM30\n'))).toEqual([]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E080.controles).toContain('haas-fresa');
  });
});
