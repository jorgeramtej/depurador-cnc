import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E012 } from './E012-radio-o-datos-del-arco';

describe('E012 arco: radio menor que media cuerda o datos insuficientes', () => {
  it('R menor que media cuerda: da los números y propone R = media cuerda', () => {
    const ds = validarCon(E012, contexto('G00 X0 Z0\nG03 X0 Z100 R10 F100\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E012');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('R10');
        expect(d.porque).toContain('cuerda');
    expect(d.que).toContain('mitad de la cuerda (50 mm)');
    expect(d.ejemplo).toBe('G03 X0 Z100 R50 F100');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 296 });
    expect(validarCon(E012, contexto(`G00 X0 Z0\n${d.ejemplo}\nM30\n`))).toEqual([]);
  });

  it('falta K: I y K son obligatorias aunque valgan cero (pág. 295)', () => {
    const [d] = validarCon(E012, contexto('G00 X40 Z60\nG03 X90 Z110 I50 F100\n'));
    expect(d.que).toContain('K');
    expect(d.porque).toContain('aunque valgan cero');
    expect(d.referencia).toMatchObject({ pagina: 295 });
    expect(d.ejemplo).toBe('G03 X90 Z110 I50 F100 K0');
    esSintaxis8055t(d.ejemplo);
  });

  it('arco sin centro ni radio', () => {
    const [d] = validarCon(E012, contexto('G00 X40 Z60\nG03 X90 Z110 F100\n'));
    expect(d.codigo).toBe('E012');
    expect(d.como).toContain('R');
    expect(d.referencia).toMatchObject({ pagina: 295 });
  });

  it('circunferencia completa con R: infinitas soluciones (pág. 296), propone I y K', () => {
    const [d] = validarCon(E012, contexto('G00 X40 Z60\nG02 X40 Z60 R10 F100\n'));
    expect(d.porque).toContain('infinitas soluciones');
    expect(d.referencia).toMatchObject({ pagina: 296 });
    expect(d.ejemplo).toBe('G02 X40 Z60 I10 K0 F100');
    esSintaxis8055t(d.ejemplo);
  });

  it('no se dispara con el programa corregido (R de media cuerda o más, I y K completas)', () => {
    expect(validarCon(E012, contexto('G00 X0 Z0\nG03 X0 Z100 R50 F100\n'))).toEqual([]);
    expect(validarCon(E012, contexto('G00 X40 Z60\nG03 X90 Z110 I50 K0 F100\n'))).toEqual([]);
  });

  it('no se dispara con el punto final fuera de la circunferencia (es el E011)', () => {
    expect(validarCon(E012, contexto('G00 X40 Z60\nG03 X95 Z110 I50 K0 F100\n'))).toEqual([]);
  });

  it('desde la revisión final de la Fase 4 se aplica a Haas (el sintético de fresa lleva ese id), como aviso pendiente (D-057)', () => {
    const ds = validarCon(E012, contextoFresa('G03 X0 Y100 R10\n'));
    expect(ds.map((d) => [d.gravedad, d.idDuda])).toEqual([['aviso', 'D-057']]);
  });

  it('se aplica al 8055M (fresa) y cita las páginas de su manual', () => {
    const ds = validarCon(E012, contextoM('G17 G00 X0 Y0\nG03 X0 Y100 R10 F100\n'));
    expect(ds.length).toBeGreaterThan(0);
    const d = ds[0];
    expect(d.codigo).toBe('E012');
    expect(d.referencia?.manual).toBe('8055M');
    expect(d.referencia?.pagina).toBe(84);
    expect(d.porque).toContain('pág. 84');
  });
});
