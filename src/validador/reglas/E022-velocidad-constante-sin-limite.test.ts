import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E022 } from './E022-velocidad-constante-sin-limite';

describe('E022 velocidad de corte constante sin límite de rpm', () => {
  it('se dispara con G96 y mecanizado sin G92 S: aviso, en la línea de G96, citando págs. 268 y 281', () => {
    const ds = validarCon(E022, contexto('G96 S180 M03\nG00 X50 Z5\nG01 Z-20 F0.2\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E022');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(1);
    expect(d.indiceBloque).toBe(0);
    expect(d.que).toContain('G96 S180 M03');
    expect(d.porque).toContain('X hacia 0');
    expect(d.porque).toContain('MAXGEAR');
    expect(d.porque).toContain('págs. 268 y 281');
    expect(d.ejemplo).toBe('G92 S2000');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 268 });
  });

  it('no se dispara con G92 S antes (o después de G96 pero antes de mecanizar), ni con G97', () => {
    expect(validarCon(E022, contexto('G92 S2000\nG96 S180 M03\nG01 Z-20 F0.2\n'))).toEqual([]);
    expect(validarCon(E022, contexto('G96 S180 M03\nG92 S2000\nG01 Z-20 F0.2\n'))).toEqual([]);
    expect(validarCon(E022, contexto('G97 S1000 M03\nG01 Z-20 F0.2\n'))).toEqual([]);
  });

  it('no avisa si G96 no llega a mecanizar', () => {
    expect(validarCon(E022, contexto('G96 S180 M03\nG00 X50 Z5\nM30\n'))).toEqual([]);
  });

  it('avisa una vez por tramo: otra vez solo si se anula G96 y se vuelve a activar sin límite', () => {
    const una = validarCon(E022, contexto('G96 S180 M03\nG01 Z-20 F0.2\nX30\nZ-40\n'));
    expect(una).toHaveLength(1);
    const dos = validarCon(E022, contexto('G96 S180 M03\nG01 Z-20 F0.2\nG97 S800\nX30\nG96 S150\nZ-40\n'));
    expect(dos.map((d) => d.rango.linea)).toEqual([1, 5]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E022, contextoFresa('G96 S180\nG01 X10 F100\n'))).toEqual([]);
  });
});
