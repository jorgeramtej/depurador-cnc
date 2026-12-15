import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, validarCon } from '../../../tests/validador/ayuda';
import { E063 } from './E063-posicion-incierta';

describe('E063 posición incierta', () => {
  it('se dispara tras G74: consejo, en su línea, explicando qué comprobaciones se saltan', () => {
    const ds = validarCon(E063, contexto('G00 X50 Z5\nG74\nG00 X60 Z10\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E063');
    expect(d.gravedad).toBe('consejo');
    expect(d.rango.linea).toBe(2);
    expect(d.porque).toContain('movimiento absoluto');
    expect(d.porque).toContain('bruto');
    expect(d.que).toContain('la simulación');
    expect(d.que).not.toContain('esta herramienta');
    // En el torno (plano ZX) solo se nombran X y Z, y sin repetir la explicación de G90/G92.
    expect(d.porque).toContain('la posición de X y Z queda incierta');
    expect(d.porque.match(/G90/g)).toHaveLength(1);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 264 });
  });

  it('no se dispara sin códigos que dejen la posición sin conocer', () => {
    expect(validarCon(E063, contexto('G00 X50 Z5\nG01 Z-10 F0.2\nM30\n'))).toEqual([]);
  });

  it('la posición desconocida del arranque no es un E063: solo cuentan las que deja inciertas un código o un ciclo', () => {
    // El primer tramo parte de un punto desconocido (está marcado), pero eso le pasa a cualquier programa.
    const ctx = contexto('G91 G00 X10 Z5\nG01 Z-10 F0.2\nG90 G00 X50 Z5\nM30\n');
    expect(ctx.traza.pasos[0].segmentos[0].posicionIncierta).toBe(true);
    expect(ctx.traza.pasos[1].segmentos[0].posicionIncierta).toBe(true);
    expect(validarCon(E063, ctx)).toEqual([]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E063, contextoFresa('G00 X10\n'))).toEqual([]);
  });
});

describe('E063 según el tipo de máquina', () => {
  it('fresa (8055M): no nombra reglas ni zonas del torno', () => {
    const ds = validarCon(E063, contextoM('G90 G17 G54\nG00 X50 Y5 Z5\nG53 G00 Z0\nG00 X60\nM30\n'));
    expect(ds.length).toBeGreaterThan(0);
    const t = ds[0].porque;
    expect(t).toContain('E060');
    for (const malo of ['E061', 'E062', 'E101', 'plato', 'por debajo de 0']) expect(t).not.toContain(malo);
  });

  it('torno: mantiene su lista', () => {
    const t = validarCon(E063, contexto('G00 X50 Z5\nG74\nG00 X60 Z10\nM30\n'))[0].porque;
    for (const bueno of ['E060', 'E061', 'E062', 'E101', 'zona del plato']) expect(t).toContain(bueno);
  });
});
