import { describe, expect, it } from 'vitest';
import { BARRA, contexto, contextoConBruto as conBruto, contextoFresa, contextoM, esSintaxis8055t, validarCon } from '../../../tests/validador/ayuda';
import { E060 } from './E060-rapido-en-el-bruto';

describe('E060 rápido que entra en el bruto o lo atraviesa', () => {
  it('se dispara con un G00 que entra en el material: error, en su línea, con ejemplo de entrada en G01', () => {
    const ds = validarCon(E060, conBruto('G00 X60 Z5\nG00 X30 Z-20\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0];
    expect(d.codigo).toBe('E060');
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(2);
    expect(d.indiceBloque).toBe(1);
    expect(d.que).toContain('G00 X30 Z-20');
    expect(d.que).toContain('entra');
    expect(d.porque).toContain('G00FEED');
    expect(d.porque).toContain('pág. 292');
    expect(d.ejemplo).toBe('G00 X30 Z3\nG01 Z-20');
    esSintaxis8055t(d.ejemplo);
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 292 });
  });

  it('también si el rápido atraviesa el bruto aunque termine fuera', () => {
    const ds = validarCon(E060, conBruto('G00 X60 Z-20\nG00 X60 Z5\nG00 X-60 Z-10\nM30\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([3]);
    expect(ds[0].que).toContain('atraviesa');
  });

  it('no se dispara con rápidos por fuera ni por la zona ya mecanizada (refrentado y cilindrado previos)', () => {
    const p = [
      'G00 X54 Z0', 'G01 X0 F0.15', 'G00 Z2', 'X46', 'G01 Z-30 F0.2', 'X52', 'G00 Z2',
      'G00 X47 Z-20', // dentro del bruto original, pero ya cilindrado a Ø46
      'G00 X100 Z100', 'M30',
    ].join('\n') + '\n';
    expect(validarCon(E060, conBruto(p))).toEqual([]);
  });

  it('el primer movimiento parte de un punto desconocido: solo cuenta si su destino está dentro del material', () => {
    expect(validarCon(E060, conBruto('G00 X60 Z5\nM30\n'))).toEqual([]);
    const ds = validarCon(E060, conBruto('G00 X30 Z-20\nM30\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([1]);
  });

  it('omite el camino de un tramo con posición incierta (G74): nunca da error sobre una posición desconocida', () => {
    expect(validarCon(E060, conBruto('G00 X60 Z5\nG74\nG00 X60 Z-20\nG00 X-60 Z-20\nM30\n')).map((d) => d.rango.linea)).toEqual([4]);
    expect(validarCon(E060, conBruto('G00 X60 Z5\nG74\nG00 X-60 Z-20\nM30\n'))).toEqual([]); // atravesaría, pero desde una partida desconocida
  });

  it('pero si el destino del rápido es seguro (cotas absolutas de X y Z) y está dentro del material, sí es E060 aunque la partida sea incierta (G53)', () => {
    const ds = validarCon(E060, conBruto('G00 X60 Z5\nG53 X200 Z300\nG00 X40 Z-10\nG00 X100 Z100\nM30\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([3]);
    expect(ds[0].gravedad).toBe('error');
  });

  it('una vez por tramo: tras un rápido que acaba dentro, no se repite hasta que la herramienta sale', () => {
    const ds = validarCon(E060, conBruto('G00 X60 Z5\nG00 X30 Z-20\nG00 X60 Z-20\nG00 X60 Z5\nG00 X30 Z-10\nM30\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([2, 5]);
  });

  it('un choque que solo sale en un tramo con una duda del manual queda pendiente (aviso)', () => {
    const ctx = conBruto('G00 X60 Z5\nG00 X30 Z-20\nM30\n');
    const seg = ctx.traza.pasos[1].segmentos[0];
    ctx.traza.pasos[1].segmentos[0] = { ...seg, idsDuda: ['D-014'] };
    const ds = validarCon(E060, ctx);
    expect(ds).toHaveLength(1);
    expect(ds[0].gravedad).toBe('aviso');
    expect(ds[0].porque).toContain('Comportamiento pendiente de validar en la máquina.');
    expect(ds[0].pendiente).toBe(true);
    expect(ds[0].idDuda).toBe('D-014');
  });

  it('no se aplica sin bruto, ni a otro control o tipo de máquina', () => {
    expect(validarCon(E060, contexto('G00 X60 Z5\nG00 X30 Z-20\nM30\n'))).toEqual([]);
    expect(validarCon(E060, { ...contextoFresa('G00 X0 Y0 Z-5\n'), bruto: BARRA })).toEqual([]);
  });
});

describe('E060 en la fresa (8055M, bruto prisma)', () => {
  const prisma = { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 100, y: 60, z: 0 } } as const;
  const enM = (fuente: string, extra: Partial<ReturnType<typeof contextoM>> = {}) => ({ ...contextoM(fuente), bruto: prisma, ...extra });
  const cabecera = 'G90 G71 G17 G94 G54\nG00 X-10 Y-10 Z5\n';

  it('un G00 que baja dentro del prisma es error, con figura XZ y la referencia de G00 del 8055M', () => {
    const ds = validarCon(E060, enM(cabecera + 'G00 X20 Y20 Z-5\nM30\n'));
    expect(ds).toHaveLength(1);
    const d = ds[0]!;
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(3);
    expect(d.que).toContain('entra');
    expect(d.referencia).toMatchObject({ manual: '8055M', pagina: 81 });
    expect(d.ejemplo).toBe('G00 X20 Y20 Z2\nG01 Z-5');
    expect(typeof d.figura).toBe('function');
  });

  it('un rápido por encima del prisma no da error, y el que lo atraviesa sí', () => {
    expect(validarCon(E060, enM(cabecera + 'G00 X20 Y20 Z2\nG00 X90 Y50 Z2\nM30\n'))).toEqual([]);
    const ds = validarCon(E060, enM('G90 G71 G17 G94 G54\nG00 X-10 Y30 Z-5\nG00 X110 Y30 Z-5\nM30\n'));
    expect(ds.map((d) => d.rango.linea)).toEqual([3]);
    expect(ds[0]!.que).toContain('atraviesa');
  });

  it('un rápido por una zona ya cortada pasa; por material sin cortar, no', () => {
    const p = cabecera + 'G00 X20 Y20 Z2\nG01 Z-5 F200\nG01 X60 F300\nG00 X40 Y20 Z-4\nG00 X40 Y45 Z-4\nM30\n';
    const ds = validarCon(E060, enM(p));
    expect(ds.map((d) => d.rango.linea)).toEqual([7]);
  });

  it('con la herramienta sin diámetro el choque es aviso, sin umbral de distancia y sin duda de la máquina; con diámetro, error', () => {
    const p = cabecera + 'T1 D1 M06\nG00 X20 Y20 Z2\nG01 Z-5 F200\nG01 X60 F300\nG00 Z2\nG00 X40 Y28 Z-4\nM30\n';
    const sin = validarCon(E060, enM(p));
    expect(sin.map((d) => d.gravedad)).toEqual(['aviso']);
    expect(sin[0]!.porque).toContain('aproximada');
    expect(sin[0]!.porque).toContain('el diámetro de T1');
    expect(sin[0]!.como).toContain('añade el diámetro de T1 en la tabla de herramientas');
    expect(sin[0]!.porque).not.toContain('Comportamiento pendiente de validar en la máquina.');
    expect(sin[0]!.pendiente).toBeUndefined();
    expect(sin[0]!.idDuda).toBeUndefined();
    const con = validarCon(E060, enM(p, { herramientas: [{ numero: 1, diametro: 6 }] }));
    expect(con.map((d) => d.gravedad)).toEqual(['error']);
  });

  it('sin diámetro, un choque lejos del corte (más de 10 mm) también es aviso', () => {
    const p = cabecera + 'T1 D1 M06\nG00 X20 Y5 Z2\nG01 Z-5 F200\nG01 X60 F300\nG00 Z2\nG00 X40 Y45 Z-4\nM30\n';
    expect(validarCon(E060, enM(p)).map((d) => d.gravedad)).toEqual(['aviso']);
  });

  it('sin bruto o con bruto cilíndrico no hace nada', () => {
    expect(validarCon(E060, contextoM(cabecera + 'G00 X20 Y20 Z-5\nM30\n'))).toEqual([]);
    expect(validarCon(E060, { ...contextoM(cabecera + 'G00 X20 Y20 Z-5\nM30\n'), bruto: BARRA })).toEqual([]);
  });
});
