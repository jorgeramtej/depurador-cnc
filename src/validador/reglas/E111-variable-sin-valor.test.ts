import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E111 } from './E111-variable-sin-valor';

describe('E111 variable sin valor conocido: la trayectoria se corta', () => {
  it('variable sin valor: aviso, explica que el dibujo queda incompleto y propone dar valor', () => {
    const ds = validarCon(E111, contexto('G00 X40 Z2\nG01 Z[P100] F100\nG01 X20\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E111');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('P100');
    expect(d.porque).toContain('incompleto');
    expect(d.porque).toContain('442');
    expect(d.ejemplo).toBe('(P100=10)');
    expect(d.que).toContain('P100');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 442 });
  });

  it('valor que no se puede calcular (división por cero): mismo código, sin ejemplo de variable', () => {
    const [d] = validarCon(E111, contexto('(P1=0)\nG00 X[10/P1]\nM30\n'));
    expect(d.codigo).toBe('E111');
    expect(d.rango.linea).toBe(2);
    expect(d.porque).toContain('incompleto');
  });

  it('no se dispara si la variable tiene valor', () => {
    expect(validarCon(E111, contexto('(P100=10)\nG00 X[P100] Z2\nM30\n'))).toEqual([]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E111.controles).toContain('haas-fresa');
  });

  it('se aplica al 8055M (fresa) y cita las páginas de su manual', () => {
    const ds = validarCon(E111, contextoM('G00 XP100\n'));
    expect(ds.length).toBeGreaterThan(0);
    const d = ds[0];
    expect(d.codigo).toBe('E111');
    expect(d.referencia?.manual).toBe('8055M');
    expect(d.referencia?.pagina).toBe(336);
    expect(d.porque).toContain('pág. 336');
  });
});
