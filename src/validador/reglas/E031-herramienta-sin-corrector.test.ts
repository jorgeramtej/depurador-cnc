import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E031 } from './E031-herramienta-sin-corrector';

describe('E031 herramienta con corrector vacío (D0)', () => {
  it('se dispara con D0 explícito: aviso, línea y ejemplo en sintaxis 8055T (pág. 284)', () => {
    const ds = validarCon(E031, contexto('G90\nT3 D0\nG00 X50 Z5\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E031');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('T3');
    expect(d.que).toContain('D0');
    expect(d.porque).toContain('X=0, Z=0, F=0, R=0, I=0 y K=0');
    expect(d.ejemplo).toBe('T3 D3');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 284 });
  });

  it('T sola es correcta (el CNC toma el corrector de la tabla de herramientas, pág. 284): no se dispara', () => {
    expect(validarCon(E031, contexto('T2\nG00 X50 Z5\nT1\nM30\n'))).toEqual([]);
  });

  it('no se dispara con T y D en el mismo bloque', () => {
    expect(validarCon(E031, contexto('T1 D1\nG00 X50 Z5\nT2 D2\nM30\n'))).toEqual([]);
  });

  it('avisa una vez por herramienta; otra vez si se arregló y se rompe de nuevo', () => {
    const una = validarCon(E031, contexto('T1 D0\nG00 X50\nT1 D0\nG00 X40\n'));
    expect(una.map((d) => d.rango.linea)).toEqual([1]);
    const dos = validarCon(E031, contexto('T1 D0\nT1 D1\nT1 D0\n'));
    expect(dos.map((d) => d.rango.linea)).toEqual([1, 3]);
    const distintas = validarCon(E031, contexto('T1 D0\nT2 D0\n'));
    expect(distintas.map((d) => d.rango.linea)).toEqual([1, 2]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E031, contextoFresa('T1 D0\nG01 X10 F100\n'))).toEqual([]);
  });
});
