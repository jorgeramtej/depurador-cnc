import { describe, expect, it } from 'vitest';
import { BARRA, contexto, contextoConBruto as conBruto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E101 } from './E101-cambio-sin-retirada';

describe('E101 cambio de herramienta sin retirada previa', () => {
  it('se dispara si se cambia de T con la herramienta aún dentro del contorno del bruto: aviso, con retirada de ejemplo', () => {
    const ds = validarCon(E101, conBruto('T1 D1\nG00 X60 Z2\nG01 X40 F0.2\nG01 Z-20\nT2 D2\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E101');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(5);
    expect(d.que).toContain('T2 D2');
    expect(d.que).toContain('junto a la pieza');
    expect(d.porque).toContain('torreta');
    expect(d.ejemplo).toBe('G00 X60\nG00 Z11\nT2 D2');
    esSintaxis8055t(d.ejemplo);
  });

  it('no se dispara si antes se retira la herramienta fuera del bruto', () => {
    expect(validarCon(E101, conBruto('T1 D1\nG00 X60 Z2\nG01 X40 F0.2\nG01 Z-20\nG00 X100 Z100\nT2 D2\nM30\n'))).toEqual([]);
  });

  it('no se dispara con la primera T (aún no se conoce la posición) ni si la T no cambia de herramienta', () => {
    expect(validarCon(E101, conBruto('T1 D1\nG00 X60 Z2\nM30\n'))).toEqual([]);
    expect(validarCon(E101, conBruto('T1 D1\nG00 X60 Z2\nG01 X40 F0.2\nT1 D1\nM30\n'))).toEqual([]);
  });

  it('omite una posición incierta', () => {
    expect(validarCon(E101, conBruto('T1 D1\nG00 X60 Z2\nG01 X40 F0.2\nG74\nT2 D2\nM30\n'))).toEqual([]);
  });

  it('no se aplica sin bruto (no hay criterio de distancia segura en el manual) ni a otro control o tipo de máquina', () => {
    expect(validarCon(E101, contexto('T1 D1\nG00 X60 Z2\nG01 X40 F0.2\nG01 Z-20\nT2 D2\nM30\n'))).toEqual([]);
    expect(validarCon(E101, { ...contextoFresa('T1\nG01 X0 Z0 F100\nT2\n'), bruto: BARRA })).toEqual([]);
  });
});
