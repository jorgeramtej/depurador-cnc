import { describe, expect, it } from 'vitest';
import { contexto, contextoM, validarCon } from '../../../tests/validador/ayuda';
import { E115 } from './E115-ciclo-con-arco-activo';

const CABECERA = 'G90 G17 G54\nT1 D1 M06\nS1000 M03\nG43 G00 X0 Y0 Z10\n';

describe('E115 ciclo fijo definido con G02, G03, G33 o G34 activas', () => {
  it('ciclo definido con G03 todavía activa: error, línea, función activa y página 144', () => {
    const ds = validarCon(E115, contextoM(`${CABECERA}G03 X10 Y0 I5 J0 F100\nG81 G99 X20 Y0 Z2 I-5\nM30\n`));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E115');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(6);
    expect(d.que).toContain('G03');
    expect(d.porque).toContain('pág. 144');
    expect(d.como).toContain('G01');
    expect(d.ejemplo).toBe('G01 G81 G99 X20 Y0 Z2 I-5');
    expect(d.referencia).toMatchObject({ manual: '8055M', pagina: 144 });
    expect(d.pendiente).toBeUndefined();
  });

  it('ciclo definido en el mismo bloque que G02, G08 o G09: error', () => {
    expect(validarCon(E115, contextoM(`${CABECERA}G81 G02 X10 Y0 I5 J0 Z2 I-5 F100\nM30\n`))).toHaveLength(1);
    expect(validarCon(E115, contextoM(`${CABECERA}G01 X5 F100\nG81 G09 X10 Y0 Z2 I-5\nM30\n`))).toHaveLength(1);
  });

  it('ciclo definido con G00 o G01 activas, o con un arco en un bloque posterior al de definición: nada', () => {
    expect(validarCon(E115, contextoM(`${CABECERA}G01 X10 F100\nG81 G99 X20 Y0 Z2 I-5\nM30\n`))).toEqual([]);
    expect(validarCon(E115, contextoM(`${CABECERA}G81 G99 X20 Y0 Z2 I-5 F100\nG03 X30 Y10 I0 J10\nM30\n`))).toEqual([]);
  });

  it('un G01 antes en el mismo bloque lo corrige: ciclo con G03 anulada por G01', () => {
    expect(validarCon(E115, contextoM(`${CABECERA}G03 X10 Y0 I5 J0 F100\nG01 G81 G99 X20 Y0 Z2 I-5\nM30\n`))).toEqual([]);
  });

  it('no se aplica al torno 8055T', () => {
    expect(validarCon(E115, contexto('G03 X10 Z-5 I0 K-5 F0.2\nG81 X10 Z50 Q30 R20 L1 M1 C1\nM30\n'))).toEqual([]);
  });
});
