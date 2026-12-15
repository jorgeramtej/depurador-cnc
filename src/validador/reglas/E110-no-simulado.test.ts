import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E110 } from './E110-no-simulado';

describe('E110 código válido que la herramienta no simula', () => {
  it('G61 (no simulado): consejo con línea, texto tranquilizador y referencia', () => {
    const ds = validarCon(E110, contexto('G00 X10 Z5\nG61 X5\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E110');
    expect(d.gravedad).toBe('consejo');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('G61');
    expect(d.porque).toContain('puede estar perfectamente bien');
    expect(d.como).toContain('no tienes que cambiar nada');
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 410 });
  });

  it('si el bloque trae un ejemplo, está en sintaxis 8055T', () => {
    const [d] = validarCon(E110, contexto('G61 X5\n'));
    if (d.ejemplo !== undefined) esSintaxis8055t(d.ejemplo);
  });

  it('un bloque en un bucle no repite el consejo', () => {
    const ds = validarCon(E110, contexto('N10 G61 X5\nRPT N10, N10 N3\nM30\n'));
    expect(ds.filter((d) => d.rango.linea === 1)).toHaveLength(1);
  });

  it('no informa de las incidencias pendienteValidar (son E112 de la tarea 1.17)', () => {
    const fuente = 'G00 X50 Z60\nG68 X0 Z50 C5 D1 L0 S10 E20\nM30\nN10 G01 X20 Z40\nZ30\nX5 Z25\nZ15\nN20 X40 Z10';
    const ctx = contexto(fuente);
    const tipos = ctx.traza.pasos.flatMap((p) => p.incidencias.map((i) => i.tipo));
    expect(tipos).toContain('pendienteValidar');
    expect(tipos.every((t) => t !== 'noSimulado')).toBe(true);
    expect(validarCon(E110, ctx)).toEqual([]);
  });

  it('no se dispara con un programa que solo usa códigos simulados', () => {
    expect(validarCon(E110, contexto('G00 X10 Z5\nG01 X5 F100\nM03 S1000\nM30\n'))).toEqual([]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E110, contextoFresa('G81 Z-5 R2 F100\n'))).toEqual([]);
  });
});
