import { describe, expect, it } from 'vitest';
import { ejemploSinErrores } from '../bloques';
import { contexto, contextoFresa, contextoM, validarCon } from '../../../tests/validador/ayuda';
import { E052 } from './E052-ciclo-modal-sin-anular';

describe('E052 ciclo modal no anulado (controles con ciclos modales)', () => {
  it('se dispara en la fresa sintética: aviso, línea del bloque que sigue mecanizando y ejemplo con G80', () => {
    const ctx = contextoFresa('G90 G81 Z-5 R2 F100\nG01 X10 Y10\nG80\nM30\n');
    const ds = validarCon(E052, ctx);
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E052');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('G81');
    expect(d.ejemplo).toBe('G80\nG01 X10 Y10');
    expect(ejemploSinErrores(d.ejemplo!, ctx.dialecto)).toBe(true);
    expect(d.referencia).toBeDefined();
  });

  it('no se dispara si el ciclo se anula con G80 antes de seguir mecanizando', () => {
    expect(validarCon(E052, contextoFresa('G90 G81 Z-5 R2 F100\nG80\nG01 X10 Y10 F100\nM30\n'))).toEqual([]);
  });

  it('no se dispara si el siguiente bloque es otra llamada al ciclo', () => {
    expect(validarCon(E052, contextoFresa('G90 G81 Z-5 R2 F100\nG81 X10 Y10\nG80\nM30\n'))).toEqual([]);
  });

  it('una vez por ciclo activado; otra vez si se anula y se vuelve a activar', () => {
    const una = validarCon(E052, contextoFresa('G90 G81 Z-5 R2 F100\nG01 X10\nG01 X20\nG80\n'));
    expect(una.map((d) => d.rango.linea)).toEqual([2]);
    const dos = validarCon(E052, contextoFresa('G90 G81 Z-5 R2 F100\nG01 X10\nG80\nG81 Z-5 R2 F100\nG01 X20\nG80\n'));
    expect(dos.map((d) => d.rango.linea)).toEqual([2, 5]);
  });

  it('un bloque solo con cotas dentro de la zona de influencia repite el ciclo y no se avisa (8055M, pág. 145)', () => {
    const ctx = contextoM('G90 G17 G00 X0 Y0 Z50\nG81 G99 X10 Y10 Z2 I-10 F100\nG91 X10 N3\nG98 X30\nG80\nM30\n');
    expect(validarCon(E052, ctx)).toEqual([]);
  });

  it('no se aplica al 8055T: sus ciclos no son modales (pág. 275)', () => {
    expect(E052.controles).not.toContain('fagor-8055t');
    expect(validarCon(E052, contexto('G00 X41 Z60\nG81 X10 Z50 Q30 R20 C4 L1 M1\nG01 X30 Z0 F0.2\nM30\n'))).toEqual([]);
  });
});
