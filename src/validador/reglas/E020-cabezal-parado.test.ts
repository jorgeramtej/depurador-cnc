import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E020 } from './E020-cabezal-parado';

describe('E020 mecanizado con el cabezal parado', () => {
  it('se dispara con G01 y el cabezal parado: código, línea, texto del manual y ejemplo en sintaxis 8055T', () => {
    const ds = validarCon(E020, contexto('T1 D1\nG00 X50 Z5\nG01 Z-20 F100\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E020');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(3);
    expect(d.indiceBloque).toBe(2);
    expect(d.que).toContain('G01 Z-20 F100');
    expect(d.que).toContain('parado');
    expect(d.porque).toContain('M03');
    expect(d.porque).toContain('no dice que el CNC se niegue');
    expect(d.ejemplo).toBe('S1000 M03');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 288 });
  });

  it('con G96 propone una S en m/min; con S ya conocida solo M03', () => {
    const [g96] = validarCon(E020, contexto('G96\nG01 Z-20 F100\n'));
    expect(g96.ejemplo).toBe('S180 M03');
    const [conS] = validarCon(E020, contexto('S800\nG01 Z-20 F100\n'));
    expect(conS.ejemplo).toBe('M03');
    esSintaxis8055t(conS.ejemplo);
  });

  it('S0 con el cabezal girando también se avisa, con su propio texto', () => {
    const ds = validarCon(E020, contexto('S0 M03\nG01 Z-20 F100\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].que).toContain('S0');
    expect(ds[0].porque).toContain('0 revoluciones por minuto');
  });

  it('no se dispara con el cabezal en marcha, ni con rápidos, ni con M03 en el mismo bloque', () => {
    expect(validarCon(E020, contexto('S1000 M03\nG01 Z-20 F100\nM30\n'))).toEqual([]);
    expect(validarCon(E020, contexto('G00 X50 Z5\nG00 Z-20\n'))).toEqual([]);
    expect(validarCon(E020, contexto('S1000 G01 Z-20 F100 M03\n'))).toEqual([]);
  });

  it('avisa una vez por tramo: otra vez solo si el cabezal gira, se para y se vuelve a mecanizar', () => {
    const una = validarCon(E020, contexto('G01 Z-20 F100\nX30\nZ-40\nM30\n'));
    expect(una).toHaveLength(1);
    const dos = validarCon(E020, contexto('G01 Z-20 F100\nX30\nS500 M03\nZ-40\nM05\nX20\nZ-60\n'));
    expect(dos.map((d) => d.rango.linea)).toEqual([1, 6]);
  });

  it('un M05 deja el cabezal parado: se avisa al mecanizar después', () => {
    const ds = validarCon(E020, contexto('S1000 M03\nG01 Z-20 F100\nM05\nX30\nM30\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([4]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E020.controles).toContain('haas-fresa');
  });
});
