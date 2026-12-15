import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E001 } from './E001-codigo-inexistente';

describe('E001 código G/M que no existe en el control', () => {
  it('se dispara con un G inexistente: código, línea, rango y ejemplo en sintaxis 8055T', () => {
    const ds = validarCon(E001, contexto('G00 X10\nG999 X5\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E001');
    expect(d.gravedad).toBe('error');
    expect(d.rango).toEqual({ linea: 2, colIni: 0, colFin: 4 });
    expect(d.indiceBloque).toBe(1);
    expect(d.que).toContain('G999');
    expect(d.ejemplo).toBe('X5');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 274 });
  });

  it('un bloque con dos códigos inexistentes da dos diagnósticos y no repite los de bucles', () => {
    const ds = validarCon(E001, contexto('G77777 G88888 X5\nM30\n'));
    expect(ds.map((d) => d.que.match(/G\d+/)![0])).toEqual(['G77777', 'G88888']);
    const bucle = validarCon(E001, contexto('N10 G999 X1\nRPT N10, N10 N3\nM30\n'));
    expect(bucle.filter((d) => d.rango.linea === 1)).toHaveLength(1);
  });

  it('avisa también en bloques que nunca se ejecutan', () => {
    const ds = validarCon(E001, contexto('M30\nG999 X5\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([2]);
  });

  it('G43 H1 (Haas): explica la confusión y propone T y D en el ejemplo', () => {
    const [d] = validarCon(E001, contexto('G43 H1\n'));
    expect(d.codigo).toBe('E001');
    expect(d.porque).toContain('Haas');
    expect(d.porque).toContain('335');
    expect(d.ejemplo).toBe('T1 D1');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 335 });
  });

  it('una M que no está en la tabla es un consejo, no un fallo (el PLC puede definirla, pág. 287)', () => {
    const [d] = validarCon(E001, contexto('M08\nM30\n'));
    expect(d.gravedad).toBe('consejo');
    expect(d.porque).toContain('287');
    expect(d.referencia).toMatchObject({ pagina: 287 });
  });

  it('G49: dice que no existe en la tabla de funciones G y no afirma que no haya nada que anular', () => {
    const [d] = validarCon(E001, contexto('G49\n'));
    expect(d.como).toContain('no existe en la tabla de funciones G del 8055T');
    expect(d.como).not.toContain('nada que anular');
    expect(d.referencia).toMatchObject({ pagina: 335 });
  });

  it('una M fuera del rango 0-9999 sigue siendo error', () => {
    const [d] = validarCon(E001, contexto('M12345\n'));
    expect(d.gravedad).toBe('error');
  });

  it('no se dispara con el programa corregido', () => {
    expect(validarCon(E001, contexto('G00 X10\nG01 X5 F100\nM03 S1000\nM30\n'))).toEqual([]);
  });

  it('no confunde con códigos las letras M de los parámetros de un ciclo fijo', () => {
    expect(validarCon(E001, contexto('G68 X0 Z50 C4 D1 L1 M1 S10 E20\n'))).toEqual([]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E001.controles).toContain('haas-fresa');
  });

  it('se aplica al 8055M (fresa) y cita las páginas de su manual', () => {
    const ds = validarCon(E001, contextoM('G999 X5\nG01 X5 F100\n'));
    expect(ds.length).toBeGreaterThan(0);
    const d = ds[0];
    expect(d.codigo).toBe('E001');
    expect(d.referencia?.manual).toBe('8055M');
    expect(d.referencia?.pagina).toBe(62);
    expect(d.porque).toContain('págs. 62-63');
  });
});
