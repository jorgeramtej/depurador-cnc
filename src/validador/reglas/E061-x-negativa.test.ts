import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E061 } from './E061-x-negativa';

describe('E061 movimiento con X por debajo de 0 (torno)', () => {
  it('se dispara si la herramienta pasa al otro lado del eje: aviso, en su línea', () => {
    const ds = validarCon(E061, contexto('G00 X54 Z0\nG01 X-4 F0.15\nG00 Z5\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E061');
    expect(d.gravedad).toBe('aviso');
    expect(d.rango.linea).toBe(2);
    expect(d.que).toContain('G01 X-4 F0.15');
    expect(d.porque).toContain('eje de giro');
    // Sin tabla de herramientas no se sabe el radio de punta: se pide comprobar que es intencionado, sin dar una práctica de taller como dato del manual.
    expect(d.como).toContain('a propósito');
    expect(d.como).toContain('radio de la punta');
    expect(d.como).toContain('signo');
    expect(d.como).not.toContain('termina en X0');
    expect(d.ejemplo).toBe('G01 X0 F0.15');
    esSintaxis8055t(d.ejemplo);
  });

  it('un arco que baja de X0 también cuenta', () => {
    const ds = validarCon(E061, contexto('G00 X0 Z10\nG02 X0 Z-10 R10 F0.1\nM30\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([2]);
  });

  it('una vez por tramo: se rearma al volver a X positiva', () => {
    expect(validarCon(E061, contexto('G00 X10 Z0\nG01 X-2 F0.1\nZ-1\nZ-2\nG00 X10\nM30\n'))).toHaveLength(1);
    expect(validarCon(E061, contexto('G00 X10 Z0\nG01 X-2 F0.1\nG00 X10\nG01 X-2\nM30\n')).map((d) => d.rango.linea)).toEqual([2, 4]);
  });

  it('no se dispara al refrentar hasta X0 ni con el eje C activo (G15, ejemplo de la pág. 315 con X-12)', () => {
    expect(validarCon(E061, contexto('G00 X54 Z0\nG01 X0 F0.15\nG00 Z5\nM30\n'))).toEqual([]);
    expect(validarCon(E061, contexto('G15\nG00 X30 Z5\nG01 X-12 F1000\nM30\n'))).toEqual([]);
  });

  it('con la tabla de herramientas tolera X hasta −radio de punta (en radio): refrentar pasando el centro lo justo', () => {
    const p = 'T1 D1\nG00 X54 Z0\nG01 X-1.6 F0.15\nG00 Z5\nM30\n'; // X-1.6 en diámetro = 0,8 mm en radio
    expect(validarCon(E061, { ...contexto(p), herramientas: [{ numero: 1, radioPunta: 0.8 }] })).toEqual([]);
    const mas = validarCon(E061, { ...contexto(p), herramientas: [{ numero: 1, radioPunta: 0.4 }] });
    expect(mas.map((d) => d.rango.linea)).toEqual([3]);
    expect(mas[0].porque).toContain('radio de punta de 0,4 mm');
    // Sin radio de punta en la tabla, cualquier X negativa avisa.
    expect(validarCon(E061, { ...contexto(p), herramientas: [{ numero: 1 }] }).map((d) => d.rango.linea)).toEqual([3]);
  });

  it('un tramo con una duda del manual queda pendiente (aviso) y lleva su idDuda', () => {
    const ctx = contexto('G00 X54 Z0\nG01 X-4 F0.15\nG00 Z5\nM30\n');
    const seg = ctx.traza.pasos[1].segmentos[0];
    ctx.traza.pasos[1].segmentos[0] = { ...seg, idsDuda: ['D-014'] };
    const ds = validarCon(E061, ctx);
    expect(ds).toHaveLength(1);
    expect(ds[0].pendiente).toBe(true);
    expect(ds[0].idDuda).toBe('D-014');
    expect(ds[0].porque).toContain('Comportamiento pendiente de validar en la máquina.');
  });

  it('omite los tramos con posición incierta', () => {
    expect(validarCon(E061, contexto('G00 X10 Z5\nG74\nG91 G01 X-30 F0.1\nM30\n'))).toEqual([]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E061, contextoFresa('G00 X-10 Y0\n'))).toEqual([]);
  });
});
