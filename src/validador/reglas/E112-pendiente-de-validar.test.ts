import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, validarCon } from '../../../tests/validador/ayuda';
import { E112 } from './E112-pendiente-de-validar';

const CON_D = 'G00 X41 Z60\nG81 X10 Z50 Q30 R20 C4 D1 L1 M1\nM30\n';

describe('E112 detalle pendiente de validar', () => {
  it('G81 con D en diámetros (D-014): aviso pendiente, un solo diagnóstico por bloque y duda, con la duda y el aviso de pendiente', () => {
    const ds = validarCon(E112, contexto(CON_D));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E112');
    expect(d.gravedad).toBe('aviso');
    expect(d.pendiente).toBe(true);
    expect(d.idDuda).toBe('D-014');
    // Bloque con ciclo: el texto habla del dibujo y la referencia es la del ciclo.
    expect(d.que).toMatch(/^El dibujo del bloque «G81/);
    expect(d.porque).toContain('Para dibujar esta parte');
    expect(d.referencia).toMatchObject({ manual: '8055T' });
    expect(d.referencia?.pagina).not.toBe(476);
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('D-014');
    expect(d.porque).toContain('Esto no significa que tu programa esté mal');
    expect(d.porque).toContain('distancia de seguridad D');
    expect(d.porque).toContain('Comportamiento pendiente de validar en la máquina.');
    expect(d.como).toContain('profesor');
  });

  it('no se dispara sin dudas (ciclo sin D)', () => {
    expect(validarCon(E112, contexto('G00 X41 Z60\nG81 X10 Z50 Q30 R20 C4 L1 M1\nM30\n'))).toEqual([]);
  });

  it('un bucle que repite el bloque no repite el diagnóstico', () => {
    const ds = validarCon(E112, contexto('G00 X41 Z60\nN10 G81 X10 Z50 Q30 R20 C4 D1 L1 M1\nRPT N10,N10 N3\nM30\n'));
    expect(ds).toHaveLength(1);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E112, contextoFresa('G01 X10 F100\n'))).toEqual([]);
  });
  it('GOTO como último bloque del tramo de un RPT (D-028): aviso pendiente en la línea del GOTO, con su idDuda', () => {
    const ds = validarCon(E112, contexto('N5 (RPT N10, N20) N3\nM30\nN10 G00 X10 Z5\nN20 (GOTO N40)\nN30 X20\nN40 M30\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].rango.linea).toBe(4);
    expect(ds[0].idDuda).toBe('D-028');
    expect(ds[0].gravedad).toBe('aviso');
    expect(ds[0].porque).toContain('GOTO');
    // Fuera de un ciclo: texto general (no habla de dibujo) y la referencia es el «Dónde» de D-028.
    expect(ds[0].que).toBe('El bloque «N20 (GOTO N40)» se simula con la mejor lectura del manual en un detalle que el manual no resuelve (D-028).');
    expect(ds[0].que).not.toContain('dibujo');
    expect(ds[0].porque).not.toContain('dibujar');
    expect(ds[0].referencia).toEqual({ manual: '8055T', pagina: 476, seccion: '12.4 Sentencias de control de flujo' });
    expect(ds[0].porque).toContain('Comportamiento pendiente de validar en la máquina.');
  });
});
