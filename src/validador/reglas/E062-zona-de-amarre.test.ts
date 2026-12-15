import { describe, expect, it } from 'vitest';
import { BARRA, contexto, contextoConBruto as conBruto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E062 } from './E062-zona-de-amarre';

describe('E062 movimiento dentro de la zona de amarre del plato', () => {
  it('se dispara si la herramienta pasa de zAmarre: error, en su línea, con la Z corregida', () => {
    const ds = validarCon(E062, conBruto('G00 X60 Z5\nG01 X46 F0.2\nG01 Z-65\nG00 X60\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E062');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(3);
    expect(d.que).toContain('G01 Z-65');
    expect(d.que).toContain('Z-60');
    expect(d.ejemplo).toBe('G01 Z-58');
    esSintaxis8055t(d.ejemplo);
  });

  it('una vez por tramo (los bloques siguientes dentro del plato no repiten)', () => {
    expect(validarCon(E062, conBruto('G00 X60 Z5\nG01 X46 F0.2\nG01 Z-65\nX50\nG00 X60\nZ5\nM30\n'))).toHaveLength(1);
  });

  it('no se dispara si el mecanizado se queda antes del plato', () => {
    expect(validarCon(E062, conBruto('G00 X60 Z5\nG01 X46 F0.2\nG01 Z-55\nG00 X60\nM30\n'))).toEqual([]);
  });

  it('un tramo con una duda del manual queda pendiente (aviso) y lleva su idDuda', () => {
    const ctx = conBruto('G00 X60 Z5\nG01 X46 F0.2\nG01 Z-65\nG00 X60\nM30\n');
    const seg = ctx.traza.pasos[2].segmentos[0];
    ctx.traza.pasos[2].segmentos[0] = { ...seg, idsDuda: ['D-014'] };
    const ds = validarCon(E062, ctx);
    expect(ds).toHaveLength(1);
    expect(ds[0].gravedad).toBe('aviso');
    expect(ds[0].pendiente).toBe(true);
    expect(ds[0].idDuda).toBe('D-014');
  });

  it('omite los tramos con posición incierta', () => {
    expect(validarCon(E062, conBruto('G00 X60 Z5\nG74\nG91 G01 Z-70 F0.2\nM30\n'))).toEqual([]);
  });

  it('no se aplica sin bruto ni a otro control o tipo de máquina', () => {
    expect(validarCon(E062, contexto('G00 X60 Z5\nG01 Z-65 F0.2\nM30\n'))).toEqual([]);
    expect(validarCon(E062, { ...contextoFresa('G01 Z-100 F100\n'), bruto: BARRA })).toEqual([]);
  });
});
