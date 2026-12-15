import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { depurar } from '../../src/validador/depurar';
import type { IdDialecto } from '../../src/nucleo/tipos';

const PENDIENTE = 'Comportamiento pendiente de validar en la máquina.';
const TORNO = ['%', 'O0001 (PRUEBA)', 'G00 G18 G20 G40 G80 G99 G54', 'T101', 'G97 S800 M03', 'G00 X2.0 Z0.1', 'G01 Z-1.0 F0.01', 'G00 X3.0', 'M05', 'M30', '%'].join('\n') + '\n';
const FRESA = ['%', 'O0002 (PRUEBA)', 'G00 G90 G17 G40 G49 G54', 'T1 M06', 'S1000 M03', 'G43 H01 Z1.0', 'G00 X0 Y0', 'G01 Z-2.0 F100', 'G81 Z-10.0 R1.0 F80', 'G80', 'M05', 'M30', '%'].join('\n') + '\n';
const SUCIO = ['%', 'O0003', 'G01 X10 Y10 F100', 'G02 X20 Y20 R5', 'G71 P1 Q2', 'M30', '%'].join('\r\n') + '\r\n';
const dx = (id: IdDialecto, fuente: string) => depurar(fuente, id).diagnosticos;
const de = (id: IdDialecto, fuente: string, codigo: string) => dx(id, fuente).filter((d) => d.codigo === codigo);

describe('reglas con los controles Haas: sin E000', () => {
  const casos: [IdDialecto, string, string][] = [
    ['haas-torno', 'torno correcto', TORNO], ['haas-torno', 'sucio', SUCIO], ['haas-torno', 'fresa en torno', FRESA],
    ['haas-fresa', 'fresa correcta', FRESA], ['haas-fresa', 'sucio', SUCIO], ['haas-fresa', 'torno en fresa', TORNO],
    ['haas-torno', 'vacío', ''], ['haas-fresa', 'vacío', ''],
  ];
  for (const [id, nombre, fuente] of casos) {
    it(`${id}, ${nombre}`, () => {
      expect(dx(id, fuente).filter((d) => d.codigo === 'E000').map((d) => d.porque)).toEqual([]);
    });
  }
  it('los programas correctos de Haas no dan errores ni avisos de las reglas activadas', () => {
    expect(dx('haas-torno', TORNO).filter((d) => d.gravedad !== 'consejo').map((d) => d.codigo)).toEqual([]);
    expect(dx('haas-fresa', FRESA).filter((d) => d.gravedad !== 'consejo' && d.codigo !== 'E112').map((d) => d.codigo)).toEqual([]);
  });
});

describe('reglas activadas para Haas', () => {
  it('E001: un G inexistente cita la tabla de su manual', () => {
    const d = de('haas-torno', 'G999 X1\n', 'E001')[0]!;
    expect(d.gravedad).toBe('error');
    expect(d.porque).toContain('págs. 349-354');
    expect(d.porque).not.toContain('8055');
  });
  it('E001: una M que no está en la lista es un aviso pendiente (D-057)', () => {
    const d = de('haas-fresa', 'M999\n', 'E001')[0]!;
    expect(d.gravedad).toBe('aviso');
    expect(d.idDuda).toBe('D-057');
    expect(d.porque).toContain(PENDIENTE);
  });
  it('E004: dos M en un bloque son un error del manual, sean del mismo grupo o no', () => {
    const d = de('haas-torno', 'G97 S800 M03 M08\n', 'E004')[0]!;
    expect(d.gravedad).toBe('error');
    expect(d.porque).toContain('pág. 465');
    expect(de('haas-fresa', 'G01 G00 X1\n', 'E004')[0]!.porque).toContain('pág. 236');
  });
  it('E010: sin F es un aviso pendiente (el manual no lo dice)', () => {
    const d = de('haas-fresa', ['G90 G54', 'S500 M03', 'G01 X10'].join('\n') + '\n', 'E010')[0]!;
    expect(d.gravedad).toBe('aviso');
    expect(d.porque).toContain(PENDIENTE);
    expect(d.porque).not.toContain('MAXFEED');
  });
  it('E020: cabezal parado sin hablar de Fagor', () => {
    const d = de('haas-torno', 'G01 X1 F0.1\n', 'E020')[0]!;
    expect(d.porque).toContain('pág. 469');
    expect(d.porque).not.toContain('Al encender el CNC');
  });
  it('E080: sin origen es un aviso pendiente con la duda de cada control', () => {
    expect(de('haas-torno', 'G01 X1 F0.1\n', 'E080')[0]!.idDuda).toBe('D-048');
    expect(de('haas-fresa', 'G01 X1 F10\n', 'E080')[0]!.idDuda).toBe('D-049');
  });
  it('E081: sin M30 es un aviso pendiente', () => {
    const d = de('haas-fresa', 'G00 G54 X1\n', 'E081')[0]!;
    expect(d.gravedad).toBe('aviso');
    expect(d.porque).toContain('pág. 476');
  });
  it('E090: GOTO a una etiqueta inexistente cita las páginas de Haas', () => {
    expect(de('haas-torno', 'GOTO99\nM30\n', 'E090')[0]!.porque).toContain('pág. 334');
  });
  it('E113: con G43 H no avisa; sin G43 ni G49, la pág. 380 da el comportamiento por versión', () => {
    expect(de('haas-fresa', FRESA, 'E113')).toEqual([]);
    const d = de('haas-fresa', ['G90 G54', 'T1 M06', 'S500 M03', 'G01 X10 F10'].join('\n') + '\n', 'E113')[0]!;
    expect(d.porque).toContain('pág. 380');
    expect(d.porque).toContain('100.21.000.1100');
    expect(d.porque).not.toContain(PENDIENTE);
    expect(d.idDuda).toBeUndefined();
  });
  it('E113: con G49 en el arranque seguro y sin G43, avisa de que la longitud está cancelada y puede chocar', () => {
    const d = de('haas-fresa', ['G90 G49 G54', 'T1 M06', 'S500 M03', 'G01 X10 F10'].join('\n') + '\n', 'E113')[0]!;
    expect(d.que).toContain('cancelada desde la línea 1');
    expect(d.porque).toContain('puede chocar');
    expect(d.pendiente).toBeUndefined();
  });
  it('E102: los comentarios de Haas van entre paréntesis', () => {
    const d = de('haas-fresa', 'G00 X1\n', 'E102')[0]!;
    expect(d.porque).toContain('paréntesis');
    expect(d.ejemplo).toMatch(/^\(/);
  });
  it('E111: las variables de Haas llevan #', () => {
    const d = de('haas-fresa', 'G00 X[#100]\n', 'E111')[0]!;
    expect(d.porque).toContain('#');
    expect(d.ejemplo).toBe('#100=10');
  });
});

describe('diagnósticos de contraste, a partir de las tablas', () => {
  it('G98 en el 8055T: cita el torno Haas (avance) y la fresa Haas (plano de retroceso) con sus páginas', () => {
    const d = de('fagor-8055t', 'G98 G01 X10 F100\n', 'E001')[0]!;
    expect(d.porque).toContain('Haas torno');
    expect(d.porque).toContain('pág. 424');
    expect(d.porque).toContain('Haas fresa');
    expect(d.porque).toContain('pág. 421');
    expect(d.porque).toContain('¿Has elegido la máquina correcta?');
  });
  it('G73 de la fresa Haas sin Z ni R: E050 no pregunta por la máquina', () => {
    // Revisión final: el contraste ya no sale en E050 (el ciclo es válido en esta máquina); solo en E001.
    const d = de('haas-fresa', 'G73 X1 F10\n', 'E050')[0]!;
    expect(d.porque).not.toContain('Haas torno');
  });
  it('G73 y G90: el contraste de un código usa las dos páginas', () => {
    const d = de('fagor-8055t', 'G73 X1\n', 'E001')[0]!;
    expect(d.porque).toContain('Haas torno');
    expect(d.porque).toContain('pág. 397');
    expect(d.porque).toContain('pág. 403');
  });
  it('un P100= de Fagor en un programa Haas: dice cómo se escribe cada uno', () => {
    const d = de('haas-torno', 'P100=5\n', 'E003')[0]!;
    expect(d.gravedad).toBe('aviso');
    expect(d.porque).toContain('«P100=…» es la forma de escribir un parámetro en Fagor');
    expect(d.porque).toContain('«#100=…»');
    expect(d.porque).toContain(PENDIENTE);
  });
  it('un «;» de comentario Fagor en Haas: es fin de bloque', () => {
    const d = de('haas-fresa', 'G01 X1 ; hola\n', 'E003')[0]!;
    expect(d.porque).toContain('«;» es el fin de bloque');
  });
  it('(RPT 3) en Haas es un comentario: no se ejecuta', () => {
    const d = de('haas-fresa', '(RPT 3)\n', 'E003')[0]!;
    expect(d.que).toContain('es un comentario');
    expect(d.porque).toContain('Fagor');
  });
  it('un comentario entre paréntesis en el 8055T dice que en Haas es un comentario', () => {
    const d = de('fagor-8055t', 'G01 X1 (hola)\n', 'E003')[0]!;
    expect(d.porque).toContain('Haas');
    expect(d.porque).toContain('encierran comentarios');
  });
  it('#100= en Fagor sigue siendo el E002 de siempre', () => {
    expect(de('fagor-8055t', '#100=5\n', 'E002')[0]!.porque).toContain('otros controles (por ejemplo Haas)');
  });
});

describe('contraste en lo que la herramienta no simula', () => {
  it('G71 en la fresa Haas: E110 sin contraste si el ciclo va solo en su bloque', () => {
    const d = de('haas-fresa', 'G71 X1\n', 'E110')[0]!;
    expect(d.que).toContain('G71');
    expect(d.porque).not.toContain('¿Has elegido la máquina correcta?');
  });
});

describe('ajustes de la Tarea 4.6', () => {
  it('E010: la F de la llamada a G71 es su avance y la de los bloques P a Q sirve para G70 (págs. 390-391)', () => {
    const fuente = ['T101', 'G00 G18 G21 G40 G80 G99 G54', 'G97 S800 M03', 'G00 X32. Z2.', 'G71 P10 Q20 D1.5 U0.3 W0.1 F0.25', 'N10 G01 X14. F0.1', 'G01 Z-10.', 'N20 X30.', 'G70 P10 Q20', 'M30'].join('\n') + '\n';
    expect(de('haas-torno', fuente, 'E010')).toEqual([]);
    expect(de('haas-torno', fuente.replace(' F0.25', '').replace(' F0.1', ''), 'E010').length).toBeGreaterThan(0);
  });
  it('E113: un G43 sin H es un aviso pendiente; con H no avisa', () => {
    const programa = (g43: string): string => ['G00 G90 G17 G21 G40 G49 G80 G54', 'T1 M06', 'S1000 M03', g43, 'G01 Z-3. F100.', 'M30'].join('\n') + '\n';
    const d = de('haas-fresa', programa('G43 Z50.'), 'E113')[0]!;
    expect(d.que).toContain('G43 sin H');
    expect(d.idDuda).toBe('D-057');
    expect(d.porque).toContain('pág. 380');
    expect(de('haas-fresa', programa('G43 H01 Z50.'), 'E113')).toEqual([]);
    const h0 = de('haas-fresa', programa('G43 H0 Z50.'), 'E113');
    expect(h0).toHaveLength(1);
    expect(h0[0]!.que).toContain('G49 o H00');
  });
});

describe('revisión final de la Fase 4: ciclos y cabezal', () => {
  const FRESA_CICLO = (ciclo: string, antes = 'S1000 M03'): string =>
    ['G00 G90 G17 G21 G40 G49 G80 G54', 'T1 M06', antes, 'G00 X0 Y0', 'G43 H01 Z50.', ciclo, 'G80', 'M30'].join('\n') + '\n';

  it('E050: a un ciclo de la fresa solo le falta R: aviso pendiente (D-051) y el ciclo no se dibuja', () => {
    const fuente = FRESA_CICLO('G81 Z-12. F120.');
    const d = de('haas-fresa', fuente, 'E050')[0]!;
    expect(d.gravedad).toBe('aviso');
    expect(d.idDuda).toBe('D-051');
    expect(d.porque).toContain(PENDIENTE);
    expect(d.porque).toContain('págs. 240-241');
    expect(d.porque).toContain('pág. 463');
  });
  it('E050: G71 y G72 en dos bloques son un aviso pendiente (D-045); un G71 suelto sin P ni Q sigue siendo un error', () => {
    const P = (...l: string[]): string => ['T101', 'G00 G18 G21 G40 G80 G99 G54', 'G97 S500 M03', 'G00 X32. Z2.', ...l, 'N10 G00 X14.', 'G01 Z-10. F0.1', 'N20 X30.', 'M30'].join('\n') + '\n';
    for (const [uno, dos] of [['G71 U1. R0.5', 'G71 P10 Q20 U0.2 W0.1 F0.2'], ['G72 W1. R0.5', 'G72 P10 Q20 U0.2 W0.1 F0.2']]) {
      const ds = de('haas-torno', P(uno!, dos!), 'E050');
      expect(ds.map((d) => [d.gravedad, d.idDuda, d.pendiente])).toEqual([['aviso', 'D-045', true]]);
      expect(ds[0]!.porque).toContain(PENDIENTE);
      expect(ds[0]!.ejemplo).toBeUndefined();
    }
    expect(de('haas-torno', P('G71 U1. R0.5'), 'E050')[0]!.gravedad).toBe('error');
  });
  it('E050: si falta Z (sin duda) sigue siendo un error', () => {
    const d = de('haas-fresa', FRESA_CICLO('G81 R2. F120.'), 'E050')[0]!;
    expect(d.gravedad).toBe('error');
    expect(d.idDuda).toBeUndefined();
  });
  it('E020: el G84 de la fresa arranca el cabezal por sí solo (pág. 415) y los demás ciclos toman M03 si no hubo dirección', () => {
    expect(de('haas-fresa', FRESA_CICLO('G84 Z-12. R2. F56.25', 'S900'), 'E020')).toEqual([]);
    expect(de('haas-fresa', FRESA_CICLO('G81 Z-12. R2. F120.', 'S900'), 'E020')).toEqual([]);
    expect(de('haas-fresa', FRESA_CICLO('G82 Z-12. R2. P0.3 F120.', 'S900'), 'E020')).toEqual([]);
  });
  it('E020: tras un M05 explícito el cabezal está parado también en los ciclos, salvo G84', () => {
    expect(de('haas-fresa', FRESA_CICLO('G81 Z-12. R2. F120.', 'S900 M03\nM05'), 'E020')).toHaveLength(1);
    expect(de('haas-fresa', FRESA_CICLO('G84 Z-12. R2. F56.25', 'S900 M03\nM05'), 'E020')).toEqual([]);
  });
  it('E020: un G01 con el cabezal sin arrancar sigue siendo error aunque haya ciclos que lo arrancan', () => {
    expect(de('haas-fresa', ['G90 G54', 'S900', 'G01 X10 F100', 'M30'].join('\n') + '\n', 'E020')).toHaveLength(1);
  });
  it('E020 en el torno: con la herramienta motorizada girando (M133/M134 hasta M135) no se avisa', () => {
    const prog = (m: string): string => ['G98', 'G00 X2. Z1.', m, 'G01 X1. F10.', 'M135', 'G01 X0.5 F10.', 'M30'].join('\n') + '\n';
    expect(de('haas-torno', prog('P1500 M133'), 'E020').map((d) => d.rango.linea)).toEqual([6]);
    expect(de('haas-torno', prog('P1500 M134'), 'E020').map((d) => d.rango.linea)).toEqual([6]);
    expect(de('haas-torno', prog('M08'), 'E020').map((d) => d.rango.linea)).toEqual([4]);
  });
});

describe('G81 sin R en el programa de prueba y en el ejemplo con fallos de la fresa Haas', () => {
  const leer = (ruta: string): string => readFileSync(join(import.meta.dirname, '..', '..', ruta), 'utf8');
  it('09-falla-g81-sin-r: E050 en la línea 8 es un aviso pendiente (D-051), no un error', () => {
    const d = de('haas-fresa', leer('tests/programas/haas-fresa/09-falla-g81-sin-r.nc'), 'E050');
    expect(d.map((x) => [x.rango.linea, x.gravedad, x.idDuda])).toEqual([[8, 'aviso', 'D-051']]);
  });
  it('el ejemplo con fallos: su G81 sin R es un aviso pendiente y el programa sigue dando errores por otras causas', () => {
    const fuente = leer('src/ejemplos/haas-fresa/programa-con-fallos.nc');
    const contexto = JSON.parse(leer('src/ejemplos/haas-fresa/programa-con-fallos.contexto.json')) as Parameters<typeof depurar>[2];
    const ds = depurar(fuente, 'haas-fresa', contexto).diagnosticos;
    expect(ds.filter((x) => x.codigo === 'E050').map((x) => x.gravedad)).toEqual(['aviso']);
    expect(ds.some((x) => x.gravedad === 'error')).toBe(true);
  });
});

describe('E012 con los controles Haas: arcos imposibles, aviso pendiente (D-057)', () => {
  const T = (arco: string): string => ['T101', 'G00 G18 G20 G40 G80 G99 G54', 'G97 S800 M03', 'G00 X2. Z0.1', 'G01 Z-1. F0.01', arco, 'M30'].join('\n') + '\n';
  const F = (arco: string): string => ['G00 G90 G17 G21 G40 G49 G54', 'S1000 M03', 'G00 X0 Y0', 'G01 X10. F100.', arco, 'M30'].join('\n') + '\n';
  const comprobar = (d: ReturnType<typeof de>[number], paginas: string): void => {
    expect(d.gravedad).toBe('aviso');
    expect(d.idDuda).toBe('D-057');
    expect(d.pendiente).toBe(true);
    expect(d.porque).toContain(PENDIENTE);
    expect(d.porque).toContain(paginas);
    expect(`${d.que} ${d.porque} ${d.como}`).not.toMatch(/8055|aunque valgan cero/);
  };
  it('arco sin R, I ni K', () => {
    comprobar(de('haas-torno', T('G02 X3. Z-2.'), 'E012')[0]!, 'págs. 363-365');
    comprobar(de('haas-fresa', F('G03 X20. Y10.'), 'E012')[0]!, 'págs. 359-360');
  });
  it('circunferencia completa con R: la fresa cita la pág. 359', () => {
    const d = de('haas-fresa', F('G02 R5.'), 'E012')[0]!;
    comprobar(d, 'págs. 359-360');
    expect(d.porque).toContain('no funcionará');
    expect(d.ejemplo).toBeDefined();
    comprobar(de('haas-torno', T('G02 R0.5'), 'E012')[0]!, 'págs. 363-365');
  });
  it('radio menor que media cuerda', () => {
    const d = de('haas-fresa', F('G02 X30. Y10. R5.'), 'E012')[0]!;
    comprobar(d, 'págs. 359-360');
    expect(d.que).toContain('menor que la mitad de la cuerda');
    comprobar(de('haas-torno', T('G02 X2. Z-3. R0.2'), 'E012')[0]!, 'págs. 363-365');
  });
  it('solo I o solo K: el manual toma la otra como cero (pág. 365), no es un arco incompleto', () => {
    expect(de('haas-torno', T('G02 X2. Z-1.5 K-0.25'), 'E012')).toEqual([]);
  });
  it('un perfil de G71 con un arco imposible señala el arco, no una F que falta', () => {
    const fuente = ['T101', 'G00 G18 G20 G40 G80 G99 G54', 'G97 S800 M03', 'G00 X3. Z0.1', 'G71 P1 Q2 D0.1 U0.01 W0.005 F0.01', 'N1 G00 X1.', 'G01 Z-1.', 'G02 X2. Z-2.', 'N2 G01 X3.', 'G70 P1 Q2', 'M30'].join('\n') + '\n';
    const ds = dx('haas-torno', fuente);
    expect(ds.filter((d) => d.codigo === 'E012').map((d) => d.rango.linea)).toEqual([8]);
    expect(ds.filter((d) => d.codigo === 'E010')).toEqual([]);
  });
});

describe('compensación de la herramienta de corte en la fresa Haas (pág. 252)', () => {
  const P = (...lineas: string[]): string => ['G00 G90 G17 G21 G40 G49 G54', 'T1 M06', 'S1000 M03', 'G00 X0 Y0', ...lineas].join('\n') + '\n';
  it('E040: activar G41 en un arco es un error', () => {
    const d = de('haas-fresa', P('G41 D01 G02 X10. Y10. R5. F100.', 'G40 G01 X0 Y0', 'M30'), 'E040')[0]!;
    expect(d.gravedad).toBe('error');
    expect(d.rango.linea).toBe(5);
    expect(d.porque).toContain('pág');
    expect(d.porque).toContain('252');
    expect(d.porque).not.toContain('8055');
    expect(d.referencia).toMatchObject({ manual: 'HAAS-FRESA', pagina: 252 });
  });
  it('E041: G40 en un arco es un error', () => {
    const d = de('haas-fresa', P('G41 D01 G01 X5. F100.', 'G40 G03 X10. Y5. R5.', 'M30'), 'E041');
    expect(d.map((x) => [x.gravedad, x.rango.linea])).toEqual([['error', 6]]);
  });
  it('E041: acabar el programa con la compensación activa es un error', () => {
    const d = de('haas-fresa', P('G41 D01 G01 X5. F100.', 'G01 X10.', 'M30'), 'E041');
    expect(d.map((x) => [x.gravedad, x.rango.linea])).toEqual([['error', 7]]);
    expect(d[0]!.porque).toContain('alarma');
    expect(d[0]!.porque).not.toContain('8055');
  });
  it('compensación bien usada, o sin compensar: nada; y el torno Haas no cambia', () => {
    const bien = P('G41 D01 G01 X5. F100.', 'G02 X10. Y5. R5.', 'G40 G01 X0 Y0', 'M30');
    expect(de('haas-fresa', bien, 'E040')).toEqual([]);
    expect(de('haas-fresa', bien, 'E041')).toEqual([]);
    expect(de('haas-fresa', P('G02 X10. Y10. R5. F100.', 'M30'), 'E041')).toEqual([]);
    expect(de('haas-torno', 'G41 G02 X1. Z-1. R1. F0.1\nM30\n', 'E040')).toEqual([]);
  });
});

describe('E022 en el torno Haas: G96 sin G50 S (ADVERTENCIA de la pág. 423)', () => {
  const P = (...lineas: string[]): string => ['T101', 'G00 G18 G20 G40 G80 G99 G54', 'G00 X3. Z0.1', ...lineas, 'M30'].join('\n') + '\n';
  it('avisa en el bloque de G96 cuando se mecaniza sin límite, citando G50 y la pág. 423', () => {
    const d = de('haas-torno', P('G96 S200 M03', 'G01 Z-1. F0.01'), 'E022');
    expect(d.map((x) => [x.gravedad, x.rango.linea])).toEqual([['aviso', 4]]);
    expect(d[0]!.pendiente).toBeUndefined();
    expect(d[0]!.porque).toContain('pág. 423');
    expect(d[0]!.porque).toContain('G50');
    expect(`${d[0]!.que}${d[0]!.porque}${d[0]!.como}`).not.toMatch(/G92|8055|MAXGEAR/);
    expect(d[0]!.ejemplo).toMatch(/^G50 S/);
  });
  it('con G50 S antes (o con G97) no avisa', () => {
    expect(de('haas-torno', P('G50 S1000', 'G96 S200 M03', 'G01 Z-1. F0.01'), 'E022')).toEqual([]);
    expect(de('haas-torno', P('G97 S500 M03', 'G01 Z-1. F0.01'), 'E022')).toEqual([]);
  });
});

describe(',R y ,C de esquina en Haas (torno pág. 356, fresa pág. 357)', () => {
  const T = ['T101', 'G00 G18 G20 G40 G80 G99 G54', 'G97 S800 M03', 'G00 X0.5 Z0.1', 'G01 Z-1. F0.01', 'X3. ,R.25', 'Z-2. ,C0.1', 'X4.', 'M30'].join('\n') + '\n';
  it('no dan E003: se leen y se avisan como E110 (no simulado), por línea', () => {
    expect(de('haas-torno', T, 'E003')).toEqual([]);
    const ds = de('haas-torno', T, 'E110');
    expect(ds.map((d) => [d.gravedad, d.rango.linea])).toEqual([['consejo', 6], ['consejo', 7]]);
    expect(ds[0]!.que).toContain('Redondeo de esquina');
    expect(ds[1]!.que).toContain('Chaflán de esquina');
  });
  it('el recorrido sigue por las rectas programadas', () => {
    const { contexto } = depurar(T, 'haas-torno');
    const linea = (n: number) => contexto.traza.pasos.filter((p) => contexto.programa.bloques[p.indiceBloque]?.linea === n).flatMap((p) => p.segmentos);
    expect(linea(6)).toHaveLength(1);
    expect(linea(6)[0]!.hasta.x).toBeCloseTo(3 * 25.4 / 2, 6);
    expect(linea(7)[0]!.hasta.z).toBeCloseTo(-2 * 25.4, 6);
  });
  it('la fresa también', () => {
    const F = ['G00 G90 G17 G21 G40 G49 G54', 'S1000 M03', 'G00 X0 Y0', 'G01 Z-0.5 F20.', 'Y-5. ,C1.', 'X-5. ,R1.', 'Y0', 'M30'].join('\n') + '\n';
    expect(de('haas-fresa', F, 'E003')).toEqual([]);
    expect(de('haas-fresa', F, 'E110').map((d) => d.rango.linea)).toEqual([5, 6]);
  });
  it('Fagor no cambia: la coma sigue siendo un error de sintaxis', () => {
    expect(de('fagor-8055t', 'G01 X3. ,R.25 F100\n', 'E003').length).toBeGreaterThan(0);
  });
});

describe('ejemplos de E010 y E020 en las unidades activas; códigos de avance del propio control', () => {
  const T = (g: string): string => ['T101', `G00 G18 ${g} G40 G80 G99 G54`, 'G97 S800 M03', 'G00 X2. Z0.1', 'G01 Z-1.', 'M30'].join('\n') + '\n';
  it('torno Haas: el avance se dice en G98/G99 y no en G94/G95', () => {
    const d = de('haas-torno', T('G20'), 'E010')[0]!;
    expect(d.como).toContain('G99');
    expect(d.como).not.toMatch(/G94|G95/);
  });
  it('con G20 el ejemplo va en pulgadas por vuelta; con G21 en mm por vuelta', () => {
    expect(de('haas-torno', T('G20'), 'E010')[0]!.ejemplo).toContain('F0.008');
    expect(de('haas-torno', T('G20'), 'E010')[0]!.como).toContain('pulgadas por vuelta');
    expect(de('haas-torno', T('G21'), 'E010')[0]!.ejemplo).toContain('F0.2');
    const F = ['G90 G54 G20', 'S500 M03', 'G01 X1.'].join('\n') + '\n';
    expect(de('haas-fresa', F, 'E010')[0]!.ejemplo).toContain('F4.');
    expect(de('haas-fresa', F, 'E010')[0]!.como).toContain('G94');
  });
  it('E020 con G96 y G20: la velocidad de ejemplo va en pies/min', () => {
    const d = de('haas-torno', ['G20 G99', 'G96', 'G01 X1. Z-1. F0.01'].join('\n') + '\n', 'E020')[0]!;
    expect(d.ejemplo).toBe('S600 M03');
  });
});

describe('E063 y E091 con Haas: sin G90 de Fagor ni RPT ni parámetros P', () => {
  it('E091: el bucle infinito habla de GOTO, WHILE y variables #, con la página de Haas', () => {
    const fuente = 'G90 G54\nN10 G00 X1.\nGOTO10\nM30\n';
    const dt = de('haas-torno', fuente, 'E091')[0]!;
    expect(dt.referencia).toMatchObject({ manual: 'HAAS-TORNO', pagina: 334 });
    expect(`${dt.que} ${dt.porque} ${dt.como}`).not.toMatch(/RPT|8055|parámetro P|pág\. 476/);
    expect(dt.porque).toContain('pág. 334');
    expect(dt.como).toContain('#');
    expect(dt.que).toContain('GOTO o WHILE');
    const df = de('haas-fresa', fuente, 'E091')[0]!;
    expect(df.referencia).toMatchObject({ manual: 'HAAS-FRESA', pagina: 337 });
    expect(df.porque).toContain('pág. 337');
  });
  it('E091 en Fagor no cambia', () => {
    const d = de('fagor-8055t', 'N10 G00 X1\n(GOTO N10)\nM30\n', 'E091')[0]!;
    expect(d.referencia).toMatchObject({ manual: '8055T', pagina: 476 });
    expect(d.que).toContain('GOTO o RPT');
  });
  it('E063 en el torno Haas recomienda X y Z, no G90', () => {
    const d = de('haas-torno', 'G00 G18 G20 G40 G80 G99 G54\nG53 X0\nG01 Z-1. F0.01\nM30\n', 'E063')[0]!;
    expect(d).toBeDefined();
    expect(d.como).toContain('X y Z');
    expect(d.como).not.toContain('G90');
  });
});

describe('contraste con otro control: solo con indicios de otro control y si el significado cambia de verdad', () => {
  const ELEGIDO = '¿Has elegido la máquina correcta?';
  const todas = (id: IdDialecto, fuente: string): string => dx(id, fuente).map((d) => `${d.que} ${d.porque} ${d.como}`).join('\n');
  it('G53 (igual en ambos Haas) y los ciclos de taladrado de la fresa no provocan la pregunta en un programa correcto', () => {
    const t = ['T101', 'G00 G18 G20 G40 G80 G99 G54', 'G97 S800 M03', 'G00 X2. Z0.1', 'G01 Z-1. F0.01', 'G00 G53 X0', 'G53 Z0 M05', 'M30'].join('\n') + '\n';
    expect(todas('haas-torno', t)).not.toContain(ELEGIDO);
    expect(todas('haas-fresa', FRESA)).not.toContain(ELEGIDO);
    expect(todas('haas-fresa', FRESA.replace('G81 Z-10.0 R1.0 F80', 'G83 Z-10.0 R1.0 Q2. F80'))).not.toContain(ELEGIDO);
  });
  it('la clase del código decide: G53 y G81 no contrastan; G98, G71 y G90 sí', async () => {
    const { contrasteDeCodigo } = await import('../../src/validador/contraste');
    const { cargarDialecto } = await import('../../src/dialectos/cargar');
    const tor = cargarDialecto('haas-torno');
    const fre = cargarDialecto('haas-fresa');
    expect(contrasteDeCodigo(tor, 'G53')).toBe('');
    expect(contrasteDeCodigo(fre, 'G53')).toBe('');
    expect(contrasteDeCodigo(fre, 'G81')).toBe('');
    expect(contrasteDeCodigo(fre, 'G98')).toContain(ELEGIDO);
    expect(contrasteDeCodigo(fre, 'G71')).toContain(ELEGIDO);
    expect(contrasteDeCodigo(tor, 'G90')).toContain(ELEGIDO);
  });
  it('torno Haas: G90 junto a otro G (costumbre de Fagor) contrasta; el ciclo G90 bien escrito, no', () => {
    expect(de('haas-torno', 'G90 G00 X20. Z2.\n', 'E110')[0]!.porque).toContain(ELEGIDO);
    // Desde la fase 6 el ciclo G90 bien escrito se simula y no da E110 (antes era «no simulado»).
    expect(de('haas-torno', 'G90 X20. Z-10. F0.1\n', 'E110')).toHaveLength(0);
  });
  it('torno Haas: G71 sin P ni Q (milímetros en Fagor) contrasta', () => {
    expect(de('haas-torno', 'G90 G71 G95 G40\n', 'E050')[0]!.porque).toContain(ELEGIDO);
  });
  it('sin indicios, E050 y E110 no llevan la pregunta; E001 sí', () => {
    expect(de('haas-fresa', 'G73 X1 F10\n', 'E050')[0]!.porque).not.toContain(ELEGIDO);
    expect(de('haas-fresa', 'G71 X1\n', 'E110')[0]!.porque).not.toContain(ELEGIDO);
    expect(de('fagor-8055t', 'G98 G01 X10 F100\n', 'E001')[0]!.porque).toContain(ELEGIDO);
  });
  it('E003: el contraste de sintaxis solo sale si el fragmento que falla es la forma ajena', () => {
    expect(de('haas-torno', 'G01 X10,5 F100 (P100=5)\n', 'E003')[0]!.porque).not.toContain(ELEGIDO);
    expect(de('haas-torno', 'G01 X10,5 F100\n', 'E003')[0]!.porque).not.toContain(ELEGIDO);
    expect(de('haas-torno', 'P100=5\n', 'E003')[0]!.porque).toContain(ELEGIDO);
    expect(de('haas-fresa', 'G01 X1 ; hola\n', 'E003')[0]!.porque).toContain(ELEGIDO);
    expect(de('fagor-8055t', 'G01 X10,5 F100 ;P100=5\n', 'E003')[0]!.porque).not.toContain(ELEGIDO);
    expect(de('fagor-8055t', 'G01 X1 (hola)\n', 'E003')[0]!.porque).toContain(ELEGIDO);
  });
});

describe('E113: el ejemplo activa la longitud en la aproximación en Z', () => {
  const P = (...lineas: string[]): string => ['G00 G90 G17 G21 G40 G49 G80 G54', 'T1 M06', 'S1000 M03', ...lineas, 'M30'].join('\n') + '\n';
  it('con un corte en X, el ejemplo lleva G43 H01 Z… en su propio bloque antes del corte', () => {
    const d = de('haas-fresa', P('G00 X0 Y0', 'G01 X10. F100.'), 'E113')[0]!;
    expect(d.ejemplo).toBe('G43 H01 Z50.\nG01 X10. F100.');
  });
  it('si el bloque ya mueve Z, G43 H01 va en ese bloque; con G20 la cota del ejemplo va en pulgadas', () => {
    expect(de('haas-fresa', P('G00 X0 Y0', 'G01 Z-5. F100.'), 'E113')[0]!.ejemplo).toBe('G43 H01 G01 Z-5. F100.');
    expect(de('haas-fresa', P('G20', 'G01 X1. F4.'), 'E113')[0]!.ejemplo).toBe('G43 H01 Z2.\nG01 X1. F4.');
  });
});

const O60722 = join(import.meta.dirname, '..', 'programas', 'manuales-haas', 'torno', 'pag576-O60722.nc');
// El programa es del manual: puede faltar en una copia publicada del repositorio.
describe.skipIf(!existsSync(O60722))('E010 en el G70 de O60722 (pág. 395): consejo', () => {
  it('con la F solo en la llamada a G72, el G70 da un consejo pendiente (D-057), no un aviso', () => {
    const fuente = readFileSync(O60722, 'utf8');
    const d = de('haas-torno', fuente, 'E010');
    expect(d.map((x) => [x.gravedad, x.rango.linea])).toEqual([['consejo', 21]]);
    expect(d[0]!.idDuda).toBe('D-057');
    expect(d[0]!.porque).toContain('pág. 395');
    expect(d[0]!.porque).toContain(PENDIENTE);
  });
});
