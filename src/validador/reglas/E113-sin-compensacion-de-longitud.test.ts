import { describe, expect, it } from 'vitest';
import { contexto, contextoM, validarCon } from '../../../tests/validador/ayuda';
import { E113 } from './E113-sin-compensacion-de-longitud';

const CABECERA = 'G90 G17 G54\nT1 D1 M06\nS1000 M03\nG00 X0 Y0 Z5\n';

describe('E113 mecanizado sin compensación de longitud', () => {
  it('sin G43 en todo el programa: aviso pendiente (D-040) en el primer bloque que mecaniza, con la página 140', () => {
    const ds = validarCon(E113, contextoM(`${CABECERA}G01 Z-2 F200\nG01 X20\nG00 Z5\nM30\n`));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E113');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(5);
    expect(d.que).toContain('G43');
    expect(d.porque).toContain('pág. 140');
    expect(d.porque).toContain('no dice que G43 sea obligatoria');
    expect(d.porque).toContain('Comportamiento pendiente de validar en la máquina.');
    expect(d.pendiente).toBe(true);
    expect(d.idDuda).toBe('D-040');
    expect(d.referencia).toMatchObject({ manual: '8055M', pagina: 140 });
    expect(d.ejemplo).toBe('G43 G01 Z-2 F200');
  });

  it('con G43 antes de mecanizar (también en el mismo bloque) no se dispara', () => {
    expect(validarCon(E113, contextoM(`${CABECERA}G43 G01 Z-2 F200\nM30\n`))).toEqual([]);
    expect(validarCon(E113, contextoM(`${CABECERA}G43 Z5\nG01 Z-2 F200\nM30\n`))).toEqual([]);
  });

  it('con G43 anulada por G44, avisa al volver a mecanizar y ya no es pendiente: el manual dice qué hace G44', () => {
    const ds = validarCon(E113, contextoM(`${CABECERA}G43 Z5\nG01 Z-2 F200\nG00 G44 Z5\nG01 X30 F200\nM30\n`));
    expect(ds).toHaveLength(1);
    expect(ds[0].rango.linea).toBe(8);
    expect(ds[0].que).toContain('G44');
    expect(ds[0].pendiente).toBeUndefined();
    expect(ds[0].idDuda).toBeUndefined();
    expect(ds[0].gravedad).toBe('aviso');
  });

  it('un ciclo fijo también cuenta como mecanizado', () => {
    const ds = validarCon(E113, contextoM(`${CABECERA}G81 G99 X10 Y10 Z2 I-5 F100\nM30\n`));
    expect(ds).toHaveLength(1);
    expect(ds[0].rango.linea).toBe(5);
  });

  it('sin herramienta seleccionada no se dispara (eso lo avisa E030) ni en rápido', () => {
    expect(validarCon(E113, contextoM('G90 G17 G54\nS1000 M03\nG01 Z-2 F200\nM30\n'))).toEqual([]);
    expect(validarCon(E113, contextoM(`${CABECERA}G00 X30\nM30\n`))).toEqual([]);
  });

  it('no se aplica al torno 8055T', () => {
    expect(validarCon(E113, contexto('T1 D1\nS1000 M03\nG01 Z-2 F0.2\nM30\n'))).toEqual([]);
  });
});
