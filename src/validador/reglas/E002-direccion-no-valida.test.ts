import { describe, expect, it } from 'vitest';
import { contexto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E002 } from './E002-direccion-no-valida';

describe('E002 dirección o palabra no válida en este control', () => {
  it('se dispara con una letra que no existe en el 8055T (O de número de programa)', () => {
    const ds = validarCon(E002, contexto('O1000\nG00 X10\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E002');
    expect(d.gravedad).toBe('error');
    expect(d.rango).toEqual({ linea: 1, colIni: 0, colFin: 5 });
    expect(d.que).toContain('O1000');
    expect(d.porque).toContain('%');
    expect(d.porque).toContain('N numera o etiqueta el bloque (págs. 246 y 248)');
    expect(d.ejemplo).toBe('%1000');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 244 });
  });

  it('se dispara con una variable de Haas (#100=1) y propone la forma del 8055T', () => {
    const ds = validarCon(E002, contexto('#100=1\nG00 X10\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.rango.linea).toBe(1);
    expect(d.rango.colIni).toBe(0);
    expect(d.que).toContain('#100');
    expect(d.ejemplo).toBe('(P100=1)');
    esSintaxis8055t(d.ejemplo);
    expect(d.porque).toContain('P100');
  });

  it('una variable # dentro de un bloque con cotas', () => {
    const [d] = validarCon(E002, contexto('G01 X#100 F100\n'));
    expect(d.codigo).toBe('E002');
    expect(d.ejemplo).toBe('G01 XP100 F100');
    esSintaxis8055t(d.ejemplo);
  });

  it('una palabra de varias letras que no es del 8055T (WHILE)', () => {
    const ds = validarCon(E002, contexto('WHILE P1\nM30\n'));
    expect(ds.length).toBeGreaterThan(0);
    expect(ds[0].que).toContain('WHILE');
    expect(ds[0].porque).toContain('IF');
  });

  it('una letra inexistente que no es la O remite a la lista de letras (pág. 273)', () => {
    const [d] = validarCon(E002, contexto('G01 X5 O3 F100\n'));
    expect(d.referencia).toMatchObject({ pagina: 273 });
    expect(d.ejemplo).toBe('G01 X5 F100');
    esSintaxis8055t(d.ejemplo);
  });

  it('no se dispara con el programa corregido ni con letras válidas (H de G83, E, L, ejes)', () => {
    expect(validarCon(E002, contexto('%1000\n(P100=1)\nG00 X10 Z5\nG01 X5 F0.2\nM30\n'))).toEqual([]);
    expect(validarCon(E002, contexto('G83 X0 Z-10 H2 C1 K1\nG04 K1\nT1 D1\nM30\n'))).toEqual([]);
  });

  it('no se aplica a otro control ni a otro tipo de máquina (el sintético de fresa)', () => {
    expect(validarCon(E002, contextoFresa('O1000\n'))).toEqual([]);
  });

  it('se aplica al 8055M (fresa) y cita las páginas de su manual', () => {
    const ds = validarCon(E002, contextoM('O1000\n'));
    expect(ds.length).toBeGreaterThan(0);
    const d = ds[0];
    expect(d.codigo).toBe('E002');
    expect(d.referencia?.manual).toBe('8055M');
    expect(d.referencia?.pagina).toBe(30);
    expect(d.porque).toContain('8055M');
  });
});

describe('E002 T y D con decimales (formato T4 D4 del 8055T)', () => {
  it('T1.1 se marca con ejemplo T1 D1 y cita las págs. 283-284', () => {
    const ds = validarCon(E002, contexto('G90\nT1.1\nG00 X50\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].codigo).toBe('E002');
    expect(ds[0].rango.linea).toBe(2);
    expect(ds[0].que).toContain('T1.1');
    expect(ds[0].porque).toContain('T4 D4');
    expect(ds[0].ejemplo).toBe('T1 D1');
    esSintaxis8055t(ds[0].ejemplo);
    expect(ds[0].referencia).toMatchObject({ manual: '8055T', pagina: 283 });
  });

  it('un D con decimales también, y T1 D1 correcto no avisa', () => {
    const ds = validarCon(E002, contexto('T1 D1.5\n'));
    expect(ds).toHaveLength(1);
    expect(ds[0].que).toContain('D1.5');
    expect(ds[0].ejemplo).toBe('T1 D1');
    expect(validarCon(E002, contexto('T1 D1\nT2\n'))).toEqual([]);
  });
});
