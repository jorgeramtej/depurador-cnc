import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E070 } from './E070-mezcla-absolutas-incrementales';

describe('E070 G91 activo en un rápido tras un cambio de herramienta u origen', () => {
  it('se dispara con G91 en un rápido justo después de un cambio de herramienta', () => {
    const ds = validarCon(E070, contexto('G91\nT2 D2 M06\nG00 X50 Z5\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E070');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(3);
    expect(d.que).toContain('G91');
    expect(d.que).toContain('herramienta');
    expect(d.porque).toContain('modal');
    expect(d.ejemplo).toBe('G90 G00 X50 Z5');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 254 });
  });

  it('se dispara tras un cambio de origen (G54-G59 y G92 con cotas) y con la T en el mismo bloque', () => {
    expect(validarCon(E070, contexto('G91\nG54\nG00 X50 Z5\n'))[0].que).toContain('origen');
    expect(validarCon(E070, contexto('G91\nG92 X0 Z0\nG00 X50 Z5\n'))[0].que).toContain('origen');
    const mismo = validarCon(E070, contexto('G91\nT1 G00 X50\n'));
    expect(mismo).toHaveLength(1);
  });

  it('si el bloque lleva el propio G91, el ejemplo lo cambia por G90', () => {
    const [d] = validarCon(E070, contexto('T2 D2 M06\nG91 G00 X50\n'));
    expect(d.ejemplo).toBe('G90 G00 X50');
    esSintaxis8055t(d.ejemplo);
  });

  it('no se dispara en absolutas, ni con G91 en un avance, ni lejos del cambio, ni con G92 S', () => {
    expect(validarCon(E070, contexto('G90\nT2 D2 M06\nG00 X50 Z5\n'))).toEqual([]);
    expect(validarCon(E070, contexto('G91\nT2 D2 M06\nG01 X-5 F100\n'))).toEqual([]);
    expect(validarCon(E070, contexto('G91\nG92 S2000\nG00 X50\n'))).toEqual([]);
  });

  it('mira desde el último cambio, aunque haya bloques en medio: T1 D1 M06, S500 M03, G00 X-5', () => {
    const ds = validarCon(E070, contexto('G91\nT1 D1 M06\nS500 M03\nG00 X-5\nG00 X-5\nM30\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([4]);
    expect(ds[0].que).toContain('línea 2');
  });

  it('un G90 antes del rápido lo deja sin avisar; un cambio nuevo vuelve a armar el aviso', () => {
    expect(validarCon(E070, contexto('G91\nT2 D2 M06\nG90\nG00 X50\nG91\nG00 X5\n'))).toEqual([]);
    const ds = validarCon(E070, contexto('G91\nT2 M06\nG00 X5\nT3 M06\nG00 X5\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([3, 5]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E070.controles).toContain('haas-fresa');
  });
});
