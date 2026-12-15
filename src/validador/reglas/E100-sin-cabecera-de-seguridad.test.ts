import { describe, expect, it } from 'vitest';
import reglasMd from '../../../docs/REGLAS.md?raw';
import { contexto, contextoFresa, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { CABECERA_MINIMA } from '../cabecera-seguridad';
import { E100 } from './E100-sin-cabecera-de-seguridad';

describe('E100 sin cabecera de seguridad', () => {
  it('se dispara una vez, en la primera línea, listando lo que falta antes del primer movimiento', () => {
    const ds = validarCon(E100, contexto('G00 X50 Z5\nG01 Z-10 F0.2\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E100');
    expect(d.gravedad).toBe('consejo');
    expect(d.rango.linea).toBe(1);
    for (const c of ['G90', 'G71', 'G95', 'G40']) expect(d.que).toContain(c);
    expect(d.porque).toContain('ISYSTEM');
    expect(d.porque).toContain('pág. 254');
    expect(d.porque).toContain('pág. 338');
    expect(d.ejemplo).toBe('G90 G71 G95 G40 ; cabecera de seguridad');
    esSintaxis8055t(d.ejemplo);
  });

  it('solo nombra lo que falta; G94 cuenta como tipo de avance y G70 como unidades', () => {
    const ds = validarCon(E100, contexto('G90 G70 G94\nG00 X50 Z5\nM30\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].que).toContain('G40');
    expect(ds[0].que).not.toContain('G90');
    expect(ds[0].ejemplo).toBe('G40 ; cabecera de seguridad');
  });

  it('no repite lo que avisan otras reglas: el origen (E080) y el límite de rpm con G96 (E022)', () => {
    const ds = validarCon(E100, contexto('G96 S180 M03\nG00 X50 Z5\nM30\n'));
    expect(ds[0].que).not.toContain('G54');
    expect(ds[0].que).not.toContain('G92');
  });

  it('no se dispara con la cabecera completa, aunque vaya en el mismo bloque que el primer movimiento', () => {
    expect(validarCon(E100, contexto('G90 G71 G95 G40\nG00 X50 Z5\nM30\n'))).toEqual([]);
    expect(validarCon(E100, contexto('G90 G71 G95 G40 G00 X50 Z5\nM30\n'))).toEqual([]);
  });

  it('la cabecera mínima es un dato: cada elemento con su página, y docs/REGLAS.md la documenta para el profesor', () => {
    expect(CABECERA_MINIMA.length).toBeGreaterThanOrEqual(6);
    const md = reglasMd.replace(/\r\n/g, '\n');
    expect(md).toContain('## Cabecera de seguridad mínima (E100)');
    for (const e of CABECERA_MINIMA) {
      expect(e.referencia.manual).toBe('8055T');
      expect(e.referencia.pagina).toBeGreaterThan(0);
      expect(md).toContain(e.nombre);
    }
  });

  it('no se aplica a otro control ni a otro tipo de máquina', () => {
    expect(validarCon(E100, contextoFresa('G00 X10\n'))).toEqual([]);
  });
});
