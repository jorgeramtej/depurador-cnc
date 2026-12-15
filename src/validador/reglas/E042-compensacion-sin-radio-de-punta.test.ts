import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import type { Herramienta } from '../regla';
import { E042 } from './E042-compensacion-sin-radio-de-punta';

const PROGRAMA = 'T1 D1\nG00 X50 Z5\nG42 G01 X0 Z0 F0.2\nG01 Z-20\nG40 G00 X50\nM30\n';
const con = (fuente: string, herramientas: Herramienta[]) => ({ ...contexto(fuente), herramientas });

describe('E042 compensación de punta sin radio u orientación', () => {
  it('se dispara si la herramienta de la tabla no tiene radio ni orientación: aviso, línea y ejemplo en sintaxis 8055T', () => {
    const ds = validarCon(E042, con(PROGRAMA, [{ numero: 1 }]));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E042');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(3);
    expect(d.que).toContain('T1');
    expect(d.que).toContain('radio de punta');
    expect(d.que).toContain('orientación');
    expect(d.porque).toContain('pág. 335');
    expect(d.ejemplo).toBe('(TOR1=0.4,TOF1=3)');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 335 });
  });

  it('solo nombra lo que falta', () => {
    const ds = validarCon(E042, con(PROGRAMA, [{ numero: 1, radioPunta: 0.4 }]));
    expect(ds).toHaveLength(1);
    expect(ds[0].que).toContain('orientación');
    expect(ds[0].que).not.toContain('radio de punta');
    expect(ds[0].ejemplo).toBe('(TOF1=3)');
  });

  it('no se dispara con radio y orientación en la tabla', () => {
    expect(validarCon(E042, con(PROGRAMA, [{ numero: 1, radioPunta: 0.4, orientacion: 3 }]))).toEqual([]);
  });

  it('no se dispara si no hay tabla de herramientas, si la herramienta no está en ella o si no hay compensación', () => {
    expect(validarCon(E042, contexto(PROGRAMA))).toEqual([]);
    expect(validarCon(E042, con(PROGRAMA, [{ numero: 5 }]))).toEqual([]);
    expect(validarCon(E042, con('T1 D1\nG00 X50 Z5\nG01 Z-20 F0.2\nM30\n', [{ numero: 1 }]))).toEqual([]);
  });

  it('una vez por herramienta, aunque se active la compensación varias veces', () => {
    const p = 'T1 D1\nG42 G01 X0 Z0 F0.2\nG40 G00 X50\nG42 G01 X0 Z-5\nG40 G00 X50\nM30\n';
    expect(validarCon(E042, con(p, [{ numero: 1 }])).map((d) => d.rango.linea)).toEqual([2]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E042, { ...contextoFresa('G01 X10 F100\n'), herramientas: [{ numero: 1 }] })).toEqual([]);
  });
});
