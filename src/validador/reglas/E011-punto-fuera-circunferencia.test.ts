import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E011 } from './E011-punto-fuera-circunferencia';

describe('E011 arco: punto final fuera de la circunferencia', () => {
  // Desde X0 Z0 (X en diámetros), centro a 20 de radio en X: el punto final tendría que estar a 20 del centro y está a 21.
  const programa = 'G00 X0 Z0\nG03 X40 Z-21 I20 K0 F100\nM30\n';

  it('se dispara y enseña los números: radio al inicio, al final, diferencia y tolerancia', () => {
    const ds = validarCon(E011, contexto(programa));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E011');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('radio al inicio es 20 mm');
    expect(d.que).toContain('radio al final es 21 mm');
    expect(d.que).toContain('diferencia es 1 mm');
    expect(d.que).toContain('tolerancia es 0,01 mm');
    expect(d.porque).toContain('incrementales');
    expect(d.porque).toContain('radio');
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 295 });
  });

  it('el ejemplo mueve el punto final sobre la circunferencia y está en sintaxis 8055T', () => {
    const [d] = validarCon(E011, contexto(programa));
    expect(d.ejemplo).toBe('G03 X40 Z-20 I20 K0 F100');
    esSintaxis8055t(d.ejemplo);
    // Con el ejemplo, ya no hay incidencia.
    expect(validarCon(E011, contexto(`G00 X0 Z0\n${d.ejemplo}\nM30\n`))).toEqual([]);
  });

  it('no se dispara con el arco correcto, ni con la diferencia dentro de la tolerancia', () => {
    expect(validarCon(E011, contexto('G00 X0 Z0\nG03 X40 Z-20 I20 K0 F100\n'))).toEqual([]);
    expect(validarCon(E011, contexto('G00 X0 Z0\nG03 X40 Z-20.005 I20 K0 F100\n'))).toEqual([]);
  });

  it('no se dispara con los fallos de datos del arco (son del E012)', () => {
    expect(validarCon(E011, contexto('G00 X0 Z0\nG03 X40 Z-20 I20 F100\n'))).toEqual([]);
  });

  it('desde la Tarea 4.5 se activa también para la fresa Haas (el dialecto sintético lleva ese id)', () => {
    expect(E011.controles).toContain('haas-fresa');
  });

  it('se aplica al 8055M (fresa) y cita las páginas de su manual', () => {
    const ds = validarCon(E011, contextoM('G17 G00 X0 Y0\nG03 X95 Y10 I50 J0 F100\n'));
    expect(ds.length).toBeGreaterThan(0);
    const d = ds[0];
    expect(d.codigo).toBe('E011');
    expect(d.referencia?.manual).toBe('8055M');
    expect(d.referencia?.pagina).toBe(83);
    expect(d.porque).toContain('I y J');
  });
});
