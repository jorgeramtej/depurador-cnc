import { describe, expect, it } from 'vitest';
import { contexto, contextoM, validarCon } from '../../../tests/validador/ayuda';
import { E114 } from './E114-plano-de-referencia-incoherente';

const CABECERA = 'G90 G17 G54\nT1 D1 M06\nS1000 M03\nG43 G00 X0 Y0 Z10\n';

describe('E114 ciclo con plano de referencia o profundidad incoherentes', () => {
  it('profundidad por encima del plano de referencia: aviso pendiente (D-041), con las tres cotas y la página 150', () => {
    const ds = validarCon(E114, contextoM(`${CABECERA}G81 G99 X5 Y5 Z2 I5 F100\nM30\n`));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E114');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(5);
    expect(d.que).toContain('G81');
    expect(d.que).toContain('Z10');
    expect(d.que).toContain('Z2');
    expect(d.que).toContain('Z5');
    expect(d.porque).toContain('pág. 150');
    expect(d.porque).toContain('Comportamiento pendiente de validar en la máquina.');
    expect(d.pendiente).toBe(true);
    expect(d.idDuda).toBe('D-041');
    expect(d.referencia).toMatchObject({ manual: '8055M', pagina: 150 });
    expect(d.ejemplo).toBe('G81 G99 X5 Y5 Z2 I-1 F100');
  });

  it('plano de partida por debajo del de referencia: aviso', () => {
    const ds = validarCon(E114, contextoM('G90 G17 G54\nT1 D1 M06\nS1000 M03\nG43 G00 X0 Y0 Z10\nG81 G99 X5 Y5 Z15 I-5 F100\nM30\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].rango.linea).toBe(5);
    expect(ds[0].que).toContain('Z15');
  });

  it('cotas coherentes (referencia entre la partida y la profundidad), también en incremental: nada', () => {
    expect(validarCon(E114, contextoM(`${CABECERA}G81 G99 X5 Y5 Z2 I-5 F100\nM30\n`))).toEqual([]);
    expect(validarCon(E114, contextoM(`${CABECERA}G91 G81 G99 X5 Z-8 I-5 F100\nM30\n`))).toEqual([]);
    expect(validarCon(E114, contextoM(`${CABECERA}G91 G81 G99 X5 Z-8 I5 F100\nM30\n`))).toHaveLength(1);
  });

  it('con la herramienta ya en el plano de referencia no hay incoherencia', () => {
    expect(validarCon(E114, contextoM('G90 G17 G54\nT1 D1 M06\nS1000 M03\nG43 G00 X0 Y0 Z2\nG81 G99 X5 Y5 Z2 I-5 F100\nM30\n'))).toEqual([]);
  });

  it('un solo diagnóstico por definición aunque los bloques siguientes repitan el ciclo', () => {
    const ds = validarCon(E114, contextoM(`${CABECERA}G81 G99 X5 Y5 Z2 I5 F100\nX15\nX25\nM30\n`));
    expect(ds).toHaveLength(1);
  });

  it('en G18 se compara en el eje perpendicular al plano (Y)', () => {
    const ok = validarCon(E114, contextoM('G90 G18 G54\nT1 D1 M06\nS1000 M03\nG43 G00 X0 Y10 Z0\nG81 G99 X5 Z5 Y2 I-5 F100\nM30\n'));
    expect(ok).toEqual([]);
  });

  it('no se aplica al torno 8055T', () => {
    expect(validarCon(E114, contexto('G81 X10 Z50 Q30 R20 L1 M1 C1\nM30\n'))).toEqual([]);
  });
});
