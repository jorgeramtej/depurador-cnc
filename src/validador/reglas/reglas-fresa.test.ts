import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { depurar } from '../depurar';
import { contextoM, validarCon } from '../../../tests/validador/ayuda';
import { E110 } from './E110-no-simulado';

const LEER = (f: string) => readFileSync(join(import.meta.dirname, '..', '..', '..', 'tests', 'programas', 'fagor-8055t', f), 'utf8');

describe('N aislada fuera de un ciclo (E110)', () => {
  it('en el 8055M cita la pág. 36 del manual de la fresa y no la del 8055T', () => {
    const ds = validarCon(E110, contextoM('G90 G17 G54\nG01 X10 F100 N3\nM30\n'));
    const d = ds.find((x) => x.que.includes('repetición de bloque'));
    expect(d).toBeDefined();
    expect(d!.que).toContain('8055M, pág. 36');
    expect(d!.que).not.toContain('8055T');
  });
});

describe('programa de torno con la fresa elegida y al revés', () => {
  it('un programa de torno con el 8055M da E001 claros y ninguna excepción (ni E000)', () => {
    for (const f of ['01-correcto-cilindrado-g81.nc', '09-falla-ciclo-sin-parametro.nc']) {
      let r!: ReturnType<typeof depurar>;
      expect(() => { r = depurar(LEER(f), 'fagor-8055m'); }, f).not.toThrow();
      const e001 = r.diagnosticos.filter((d) => d.codigo === 'E001');
      expect(e001.length, f).toBeGreaterThan(0);
      expect(e001[0].referencia?.manual).toBe('8055M');
      expect(r.diagnosticos.filter((d) => d.codigo === 'E000'), f).toEqual([]);
    }
  });

  it('un programa de fresa con el 8055T da E001 claros y ninguna excepción (ni E000)', () => {
    const fuente = ['G17', 'G43 H1', 'G81 G99 X5 Y5 Z2 I-5 F100', 'G44', 'M06', 'G00 X10 Y10', 'M30'].join('\n') + '\n';
    let r!: ReturnType<typeof depurar>;
    expect(() => { r = depurar(fuente, 'fagor-8055t'); }).not.toThrow();
    const e001 = r.diagnosticos.filter((d) => d.codigo === 'E001');
    expect(e001.map((d) => d.rango.linea)).toEqual([2, 3, 4]);
    expect(e001[0].referencia?.manual).toBe('8055T');
    expect(r.diagnosticos.filter((d) => d.codigo === 'E000')).toEqual([]);
  });
});
