import { describe, it, expect } from 'vitest';
import { analizar } from '../../src/nucleo/parser';
import type { Expresion } from '../../src/nucleo/ast';
import type { SintaxisDialecto } from '../../src/nucleo/tipos';

// Sintaxis de prueba (no son datos reales de ningún dialecto).
const FUNCIONES = ['SIN', 'COS', 'TAN', 'ABS', 'SQRT', 'ARG', 'EXP', 'POSX', 'ORGX', 'PI'];
const OPERADORES = ['MOD', 'EQ', 'NE', 'GT', 'GE', 'LT', 'LE', 'AND', 'OR', 'XOR', 'NOT'];

/** Sentencias sin delimitadores, `;` como comentario, estilo macro. */
const sintaxisPrueba: SintaxisDialecto = {
  comentario: [{ inicio: ';' }],
  cabecera: '^%',
  palabrasClave: ['GOTO', 'IF', 'ELSE', 'CALL', 'PCALL', 'RPT', 'SUB', 'RET', 'MSG', ...FUNCIONES, ...OPERADORES],
  prefijoParametro: 'P',
  borradoBloque: '/',
};

/**
 * Sintaxis con la forma de la real del 8055T (manual 8055T, cap. 2, 11 y 12,
 * págs. 245-248, 437-440, 469-482): sentencias de alto nivel entre paréntesis,
 * comentario con `;`, parámetros `P`, borrado `/`.
 */
const sintaxis8055: SintaxisDialecto = {
  comentario: [{ inicio: ';' }],
  cabecera: '^%',
  palabrasClave: [
    'GOTO', 'IF', 'ELSE', 'CALL', 'PCALL', 'MCALL', 'MDOFF', 'RPT', 'SUB', 'RET', 'MSG', 'ERROR', 'ESBLK', 'DSBLK', 'POSX',
    ...FUNCIONES, ...OPERADORES,
  ],
  prefijoParametro: 'P',
  borradoBloque: '/',
  delimitadorSentencia: { abre: '(', cierra: ')' },
};

/** Estilo macro de Haas: `#` para parámetros, sin delimitadores. */
const sintaxisHaasPrueba: SintaxisDialecto = {
  comentario: [{ inicio: '(', fin: ')' }],
  cabecera: '^%$',
  palabrasClave: ['GOTO', 'IF', 'THEN', ...FUNCIONES, ...OPERADORES],
  prefijoParametro: '#',
  borradoBloque: '/',
};

const num = (valor: number): Expresion => ({ tipo: 'numero', valor });
const par = (nombre: string): Expresion => ({ tipo: 'parametro', nombre });

describe('parser: bloques ISO', () => {
  it('parsea N, palabras y comentario', () => {
    const p = analizar('N10 G01 X20 Z-5 F.2 ;des', sintaxisPrueba);
    expect(p.bloques).toHaveLength(1);
    const b = p.bloques[0];
    expect(b.numeroN).toBe(10);
    expect(b.palabras).toHaveLength(4);
    expect(b.palabras.map((w) => [w.letra, w.valor, w.texto])).toEqual([
      ['G', num(1), 'G01'], ['X', num(20), 'X20'], ['Z', num(-5), 'Z-5'], ['F', num(0.2), 'F.2'],
    ]);
    expect(b.palabras[1].rango).toEqual({ linea: 1, colIni: 8, colFin: 11 });
    expect(b.comentario).toBe(';des');
    expect(b.errores).toEqual([]);
    expect(b.linea).toBe(1);
    expect(b.indice).toBe(0);
    expect(b.etiqueta).toBe('N10');
  });

  it('línea de cabecera no es bloque', () => {
    const p = analizar('%PROG,MX,\nG00 X0', sintaxisPrueba);
    expect(p.cabecera).toEqual({ texto: '%PROG,MX,', linea: 1 });
    expect(p.bloques).toHaveLength(1);
    expect(p.bloques[0].linea).toBe(2);
    expect(p.bloques[0].errores).toEqual([]);
  });

  it('bloque borrable', () => {
    const p = analizar('/G00 X10\nG01 X5', sintaxisPrueba);
    expect(p.bloques[0].borrable).toBe(true);
    expect(p.bloques[0].palabras).toHaveLength(2);
    expect(p.bloques[1].borrable).toBe(false);
  });

  it('borrado con nivel (/1, /2) y con espacio no da errores', () => {
    const p = analizar('/2 G00 X10\n/ N5 G01 X5', sintaxisPrueba);
    expect(p.bloques.map((b) => b.borrable)).toEqual([true, true]);
    expect(p.bloques[0].errores).toEqual([]);
    expect(p.bloques[1].numeroN).toBe(5);
    expect(p.bloques[1].errores).toEqual([]);
  });

  it('expresiones con prioridad', () => {
    const p = analizar('G01 X[P1+2*3]', sintaxisPrueba);
    const x = p.bloques[0].palabras[1];
    expect(x.letra).toBe('X');
    expect(x.valor).toEqual({
      tipo: 'binaria', op: '+', izq: par('P1'),
      der: { tipo: 'binaria', op: '*', izq: num(2), der: num(3) },
    });
    expect(p.bloques[0].errores).toEqual([]);
  });

  it('coma decimal', () => {
    const p = analizar('G01 X10,5 Z2', sintaxisPrueba);
    const b = p.bloques[0];
    expect(b.errores).toHaveLength(1);
    expect(b.errores[0].sugerencia).toBe('X10.5');
    expect(b.errores[0].rango).toEqual({ linea: 1, colIni: 4, colFin: 9 });
    // Se recupera el valor y se sigue con el resto del bloque.
    expect(b.palabras.map((w) => w.letra)).toEqual(['G', 'X', 'Z']);
    expect(b.palabras[1].valor).toEqual(num(10.5));
  });

  it('el valor de una palabra puede omitirse (cero) o ser un parámetro con signo', () => {
    const p = analizar('G X-P3 YP4', sintaxisPrueba);
    const b = p.bloques[0];
    expect(b.errores).toEqual([]);
    expect(b.palabras[0].valor).toEqual(num(0));
    expect(b.palabras[1].valor).toEqual({ tipo: 'unaria', op: '-', arg: par('P3') });
    expect(b.palabras[2].valor).toEqual(par('P4'));
  });

  it('línea solo con comentario es un bloque sin palabras; las vacías no son bloques', () => {
    const p = analizar('; hola\n\n   \nG00 X1\n', sintaxisPrueba);
    expect(p.bloques).toHaveLength(2);
    expect(p.bloques[0]).toMatchObject({ comentario: '; hola', palabras: [], linea: 1 });
    expect(p.bloques[1].linea).toBe(4);
    expect(p.bloques[1].indice).toBe(1);
  });

  it('tolera CRLF, tabuladores y minúsculas', () => {
    const p = analizar('%PROG\r\nn10\tg01 x1.5\r\n\r\ng00 z0 \r\n', sintaxisPrueba);
    expect(p.bloques).toHaveLength(2);
    expect(p.bloques.flatMap((b) => b.errores)).toEqual([]);
    expect(p.bloques[0].numeroN).toBe(10);
    expect(p.bloques[0].palabras.map((w) => w.texto)).toEqual(['G01', 'X1.5']);
  });

  it('señala caracteres desconocidos y números sin letra sin lanzar', () => {
    const p = analizar('G01 ? X1 5', sintaxisPrueba);
    const b = p.bloques[0];
    expect(b.errores.length).toBeGreaterThanOrEqual(2);
    expect(b.palabras.map((w) => w.letra)).toEqual(['G', 'X']);
  });
});

describe('parser: expresiones', () => {
  const expr = (texto: string, sintaxis = sintaxis8055): Expresion => {
    const p = analizar(`(P1=${texto})`, sintaxis);
    expect(p.bloques[0].errores).toEqual([]);
    const s = p.bloques[0].sentencia;
    if (s?.tipo !== 'asignacion') throw new Error('se esperaba una asignación');
    return s.valor;
  };

  it('precedencia del manual: ^ > * / > + -', () => {
    expect(expr('1+2*3^2')).toEqual({
      tipo: 'binaria', op: '+', izq: num(1),
      der: {
        tipo: 'binaria', op: '*', izq: num(2),
        der: { tipo: 'binaria', op: '^', izq: num(3), der: num(2) },
      },
    });
  });

  it('EXP y MOD tienen la prioridad de ^ y asocian por la izquierda (manual 8055T, pág. 471)', () => {
    expect(expr('2 EXP 3 EXP 2')).toEqual({
      tipo: 'binaria', op: '^',
      izq: { tipo: 'binaria', op: '^', izq: num(2), der: num(3) },
      der: num(2),
    });
    expect(expr('1+7 MOD 4')).toEqual({
      tipo: 'binaria', op: '+', izq: num(1), der: { tipo: 'binaria', op: 'MOD', izq: num(7), der: num(4) },
    });
  });

  it('resta y suma asocian por la izquierda', () => {
    expect(expr('P4/P5-P6*P7-P8/P9')).toEqual({
      tipo: 'binaria', op: '-',
      izq: {
        tipo: 'binaria', op: '-',
        izq: { tipo: 'binaria', op: '/', izq: par('P4'), der: par('P5') },
        der: { tipo: 'binaria', op: '*', izq: par('P6'), der: par('P7') },
      },
      der: { tipo: 'binaria', op: '/', izq: par('P8'), der: par('P9') },
    });
  });

  it('el menos unario liga más que EXP (manual: unario y funciones van primero)', () => {
    // El lexer une el signo al número, así que (-2) ^ 2 llega ya como literal -2.
    expect(expr('-2 EXP 2')).toEqual({ tipo: 'binaria', op: '^', izq: num(-2), der: num(2) });
    expect(expr('-P2 EXP 2')).toEqual({
      tipo: 'binaria', op: '^', izq: { tipo: 'unaria', op: '-', arg: par('P2') }, der: num(2),
    });
    expect(expr('-(2*3)')).toEqual({
      tipo: 'unaria', op: '-', arg: { tipo: 'binaria', op: '*', izq: num(2), der: num(3) },
    });
  });

  it('funciones con y sin paréntesis: (SIN 10+5) es ((SIN 10)+5)', () => {
    const esperado: Expresion = {
      tipo: 'binaria', op: '+', izq: { tipo: 'funcion', nombre: 'SIN', args: [num(10)] }, der: num(5),
    };
    expect(expr('SIN 10+5')).toEqual(esperado);
    expect(expr('(SIN 10)+5')).toEqual(esperado);
    expect(expr('SIN(45)')).toEqual({ tipo: 'funcion', nombre: 'SIN', args: [num(45)] });
    expect(expr('ARG(-1,-2)')).toEqual({ tipo: 'funcion', nombre: 'ARG', args: [num(-1), num(-2)] });
    expect(expr('ABS -8')).toEqual({ tipo: 'funcion', nombre: 'ABS', args: [num(-8)] });
  });

  it('prioridad relacional y lógica: + > EQ > AND > OR', () => {
    const e = expr('P1 EQ 2+3 AND P2 NE 0 OR P3');
    expect(e).toEqual({
      tipo: 'binaria', op: 'OR',
      izq: {
        tipo: 'binaria', op: 'AND',
        izq: { tipo: 'binaria', op: 'EQ', izq: par('P1'), der: { tipo: 'binaria', op: '+', izq: num(2), der: num(3) } },
        der: { tipo: 'binaria', op: 'NE', izq: par('P2'), der: num(0) },
      },
      der: par('P3'),
    });
  });

  it('NOT, variables del sistema y constantes', () => {
    expect(expr('NOT P2')).toEqual({ tipo: 'unaria', op: 'NOT', arg: par('P2') });
    expect(expr('POSX-5')).toEqual({
      tipo: 'binaria', op: '-', izq: { tipo: 'funcion', nombre: 'POSX', args: [] }, der: num(5),
    });
    expect(expr('ORGX 55')).toEqual({ tipo: 'funcion', nombre: 'ORGX', args: [num(55)] });
    expect(expr('2*PI')).toEqual({
      tipo: 'binaria', op: '*', izq: num(2), der: { tipo: 'funcion', nombre: 'PI', args: [] },
    });
  });

  it('en Haas EXP[1] es función (prefijo) y no operador', () => {
    const p = analizar('#1=EXP[1]', sintaxisHaasPrueba);
    expect(p.bloques[0].errores).toEqual([]);
    expect(p.bloques[0].sentencia).toEqual({
      tipo: 'asignacion', destino: '#1', valor: { tipo: 'funcion', nombre: 'EXP', args: [num(1)] },
    });
  });

  it('paréntesis sin cerrar y operandos que faltan dan error, sin lanzar', () => {
    for (const texto of ['(P1=(2+3)', '(P1=2+)', '(P1=)', '(P1=2 3)', 'X[1+', 'G01 X[']) {
      const p = analizar(texto, texto.startsWith('(') ? sintaxis8055 : sintaxisPrueba);
      expect(p.bloques[0].errores.length).toBeGreaterThan(0);
    }
  });
});

describe('parser: alto nivel sin delimitadores (sintaxis de prueba)', () => {
  it('registra etiquetas y subrutinas', () => {
    const p = analizar(
      ['N10 G00 X0', 'GOTO N30', 'SUB 12', 'G01 X5', 'RET', 'N30 CALL 12', 'N40 M30'].join('\n'),
      sintaxisPrueba,
    );
    expect(p.bloques.flatMap((b) => b.errores)).toEqual([]);
    expect(p.etiquetas.get('N10')).toBe(0);
    expect(p.etiquetas.get('N30')).toBe(5);
    expect(p.etiquetas.get('N40')).toBe(6);
    expect(p.subrutinas.get('12')).toBe(2);
    expect(p.bloques[1].sentencia).toEqual({ tipo: 'salto', destino: 'N30' });
    expect(p.bloques[2].sentencia).toEqual({ tipo: 'subInicio', nombre: '12' });
    expect(p.bloques[4].sentencia).toEqual({ tipo: 'subFin' });
    expect(p.bloques[5].sentencia).toEqual({ tipo: 'llamada', destino: '12', argumentos: {}, palabraClave: 'CALL' });
  });

  it('con etiqueta repetida se queda la primera', () => {
    const p = analizar('N10 G00 X0\nN10 G01 X1', sintaxisPrueba);
    expect(p.etiquetas.get('N10')).toBe(0);
  });

  it('IF … GOTO es un salto condicional', () => {
    const p = analizar('IF P1 GT 3 GOTO N20', sintaxisPrueba);
    expect(p.bloques[0].sentencia).toEqual({
      tipo: 'salto', destino: 'N20',
      condicion: { tipo: 'binaria', op: 'GT', izq: par('P1'), der: num(3) },
    });
  });

  it('un bloque con sentencia puede llevar comentario y número N', () => {
    const p = analizar('N5 P3=P3+1 ; contador', sintaxisPrueba);
    const b = p.bloques[0];
    expect(b.numeroN).toBe(5);
    expect(b.comentario).toBe('; contador');
    expect(b.sentencia).toMatchObject({ tipo: 'asignacion', destino: 'P3' });
    expect(b.palabras).toEqual([]);
  });

  it('GOTO con destino calculado queda como «otra» (no simulada)', () => {
    const p = analizar('GOTO N[P1]', sintaxisPrueba);
    expect(p.bloques[0].errores).toEqual([]);
    expect(p.bloques[0].sentencia).toMatchObject({ tipo: 'otra', palabraClave: 'GOTO' });
  });
});

describe('parser: sintaxis con la forma de la real del 8055T', () => {
  it('[forma 8055T] asignación entre paréntesis y comentario (págs. 473, 440)', () => {
    const p = analizar('N15 (P100=POSX) ; cota real en X', sintaxis8055);
    const b = p.bloques[0];
    expect(b.errores).toEqual([]);
    expect(b.numeroN).toBe(15);
    expect(b.sentencia).toEqual({
      tipo: 'asignacion', destino: 'P100', valor: { tipo: 'funcion', nombre: 'POSX', args: [] },
    });
    expect(b.comentario).toBe('; cota real en X');
    expect(b.palabras).toEqual([]);
  });

  it('[forma 8055T] abreviatura de parámetro local (A13.7) y varias asignaciones separadas por comas', () => {
    const a = analizar('(A13.7)', sintaxis8055).bloques[0];
    expect(a.errores).toEqual([]);
    expect(a.sentencia).toEqual({ tipo: 'asignacion', destino: 'A', valor: num(13.7) });

    const m = analizar('(P1=P1+P2, P1=P1*P4)', sintaxis8055).bloques[0];
    expect(m.errores).toEqual([]);
    expect(m.sentencia).toMatchObject({ tipo: 'secuencia' });
    if (m.sentencia?.tipo === 'secuencia') {
      expect(m.sentencia.sentencias).toHaveLength(2);
      expect(m.sentencia.sentencias[1]).toMatchObject({ tipo: 'asignacion', destino: 'P1' });
    }
  });

  it('[forma 8055T] destino con variable del sistema: (ORGX 55 = ORGX 54 + P100)', () => {
    const b = analizar('(ORGX 55 = (ORGX 54 + P100))', sintaxis8055).bloques[0];
    expect(b.errores).toEqual([]);
    expect(b.sentencia).toMatchObject({ tipo: 'asignacion', destino: 'ORGX55' });
  });

  it('[forma 8055T] SUB, RET, CALL y etiquetas N (pág. 478)', () => {
    const p = analizar(
      ['G90 G01 X100 Z330', '(CALL 10)', 'M30', '(SUB 10) ; subrutina', 'G91 G01 Z-10', '(RET)', 'N22 G01 X10', '(GOTO N22)'].join('\n'),
      sintaxis8055,
    );
    expect(p.bloques.flatMap((b) => b.errores)).toEqual([]);
    expect(p.subrutinas.get('10')).toBe(3);
    expect(p.etiquetas.get('N22')).toBe(6);
    expect(p.bloques[1].sentencia).toEqual({ tipo: 'llamada', destino: '10', argumentos: {}, palabraClave: 'CALL' });
    expect(p.bloques[5].sentencia).toEqual({ tipo: 'subFin' });
    expect(p.bloques[7].sentencia).toEqual({ tipo: 'salto', destino: 'N22' });
    expect(p.bloques[3].comentario).toBe('; subrutina');
  });

  it('[forma 8055T] PCALL con argumentos: (PCALL 52, A3, B5, P10=20) (pág. 480)', () => {
    const b = analizar('(PCALL 52, A3, B5, C-4, P10=20)', sintaxis8055).bloques[0];
    expect(b.errores).toEqual([]);
    expect(b.sentencia).toEqual({
      tipo: 'llamada', destino: '52', palabraClave: 'PCALL',
      argumentos: { A: num(3), B: num(5), C: num(-4), P10: num(20) },
    });
  });

  it('[forma 8055T] RPT con el número de repeticiones al final del bloque: N30 (RPT N10, N20) N3 (pág. 476)', () => {
    const b = analizar('N30 (RPT N10, N20) N3', sintaxis8055).bloques[0];
    expect(b.errores).toEqual([]);
    expect(b.numeroN).toBe(30);
    expect(b.sentencia).toEqual({ tipo: 'repeticion', desde: 'N10', hasta: 'N20', veces: num(3) });
    expect(b.palabras).toEqual([]);
    const sin = analizar('(RPT N10, N20)', sintaxis8055).bloques[0];
    expect(sin.sentencia).toEqual({ tipo: 'repeticion', desde: 'N10', hasta: 'N20', veces: num(1) });
  });

  it('[forma 8055T] IF con GOTO, con acción y con ELSE (pág. 477)', () => {
    const a = analizar('(IF (P8 EQ 12.8) GOTO N100)', sintaxis8055).bloques[0];
    expect(a.errores).toEqual([]);
    expect(a.sentencia).toEqual({
      tipo: 'salto', destino: 'N100',
      condicion: { tipo: 'binaria', op: 'EQ', izq: par('P8'), der: num(12.8) },
    });

    const b = analizar('(IF (P8 EQ 12.8) CALL 3 ELSE PCALL 5, A2, B5, D8)', sintaxis8055).bloques[0];
    expect(b.errores).toEqual([]);
    expect(b.sentencia).toEqual({
      tipo: 'condicional',
      condicion: { tipo: 'binaria', op: 'EQ', izq: par('P8'), der: num(12.8) },
      entonces: { tipo: 'llamada', destino: '3', argumentos: {}, palabraClave: 'CALL' },
      sino: { tipo: 'llamada', destino: '5', argumentos: { A: num(2), B: num(5), D: num(8) }, palabraClave: 'PCALL' },
    });

    const c = analizar('(IF (E EQ 10) M10)', sintaxis8055).bloques[0];
    expect(c.errores).toEqual([]);
    expect(c.sentencia).toMatchObject({
      tipo: 'condicional',
      condicion: { tipo: 'binaria', op: 'EQ', izq: par('E'), der: num(10) },
      entonces: { tipo: 'asignacion', destino: 'M', valor: num(10) },
    });
  });

  it('[forma 8055T] sentencias reconocidas pero no simuladas: ESBLK, MSG, ERROR', () => {
    const p = analizar('G01 X30 Z10 F1000 T1 D1 (ESBLK) ; bloque único\n(MSG "Comprobar, herramienta")\n(ERROR 3, "x")', sintaxis8055);
    expect(p.bloques.flatMap((b) => b.errores)).toEqual([]);
    expect(p.bloques[0].palabras.map((w) => w.letra)).toEqual(['G', 'X', 'Z', 'F', 'T', 'D']);
    expect(p.bloques[0].sentencia).toEqual({ tipo: 'otra', palabraClave: 'ESBLK', texto: 'ESBLK' });
    expect(p.bloques[0].comentario).toBe('; bloque único');
    expect(p.bloques[1].sentencia).toEqual({ tipo: 'otra', palabraClave: 'MSG', texto: 'MSG "Comprobar, herramienta"' });
    expect(p.bloques[2].sentencia).toMatchObject({ tipo: 'otra', palabraClave: 'ERROR' });
  });

  it('[forma 8055T] un paréntesis sin cerrar o contenido extra se señalan', () => {
    const a = analizar('(P1=3', sintaxis8055).bloques[0];
    expect(a.errores.length).toBeGreaterThan(0);
    const b = analizar('(CALL 3 4)', sintaxis8055).bloques[0];
    expect(b.errores.length).toBeGreaterThan(0);
    const c = analizar('()', sintaxis8055).bloques[0];
    expect(c.errores.length).toBeGreaterThan(0);
  });

  it('[forma 8055T] la cabecera y el borrado conviven con las sentencias', () => {
    const p = analizar('%PROG,MX,\n/(P1=1)\nG00 XP1', sintaxis8055);
    expect(p.cabecera?.linea).toBe(1);
    expect(p.bloques[0]).toMatchObject({ borrable: true, linea: 2 });
    expect(p.bloques[0].sentencia).toMatchObject({ tipo: 'asignacion', destino: 'P1' });
  });
});

describe('parser: estilo Haas de prueba (sin delimitadores, #)', () => {
  it('asignación a parámetro y salto condicional con corchetes', () => {
    const p = analizar('%\nO00001\n#1=5\nIF [#1 EQ 5] GOTO10\nN10 G01 X[#1+1]\n%', sintaxisHaasPrueba);
    expect(p.cabecera?.linea).toBe(1);
    const b = p.bloques;
    expect(b.flatMap((x) => x.errores)).toEqual([]);
    expect(b.find((x) => x.sentencia?.tipo === 'asignacion')?.sentencia).toEqual({
      tipo: 'asignacion', destino: '#1', valor: num(5),
    });
    expect(b.find((x) => x.sentencia?.tipo === 'salto')?.sentencia).toEqual({
      tipo: 'salto', destino: 'N10',
      condicion: { tipo: 'binaria', op: 'EQ', izq: par('#1'), der: num(5) },
    });
    expect(p.etiquetas.get('N10')).toBeDefined();
  });
});

describe('parser: robustez', () => {
  it('nunca lanza con 200 líneas aleatorias de caracteres imprimibles', () => {
    let semilla = 987654321;
    const azar = (): number => {
      semilla = (semilla * 1664525 + 1013904223) >>> 0;
      return semilla / 4294967296;
    };
    const imprimibles = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i));
    const piezas = ['N', 'G01', 'X', 'P1', '(', ')', '[', ']', '=', 'IF', 'GOTO', 'SUB', 'CALL', 'RPT', ',', ';', '/', '%', 'SIN', 'EQ', '#', '.'];
    for (const sintaxis of [sintaxisPrueba, sintaxis8055, sintaxisHaasPrueba]) {
      const lineas: string[] = [];
      for (let n = 0; n < 200; n++) {
        let texto = '';
        const largo = 1 + Math.floor(azar() * 30);
        for (let i = 0; i < largo; i++) {
          texto += azar() < 0.3 ? piezas[Math.floor(azar() * piezas.length)] : imprimibles[Math.floor(azar() * imprimibles.length)];
          if (azar() < 0.3) texto += ' ';
        }
        lineas.push(texto);
      }
      expect(() => analizar(lineas.join('\n'), sintaxis)).not.toThrow();
      // Línea a línea, por si alguna combinación concreta fallase.
      for (const l of lineas) expect(() => analizar(l, sintaxis)).not.toThrow();
    }
  });

  it('los rangos de los errores caen dentro de la línea', () => {
    const fuente = 'G01 X10,5 ? Y[1+\n(P1=(2)\nN';
    const p = analizar(fuente, sintaxis8055);
    const lineas = fuente.split('\n');
    for (const b of p.bloques) {
      for (const e of b.errores) {
        expect(e.rango.colIni).toBeGreaterThanOrEqual(0);
        expect(e.rango.colFin).toBeLessThanOrEqual(lineas[e.rango.linea - 1].length);
      }
    }
  });

  it('programa vacío', () => {
    const p = analizar('', sintaxisPrueba);
    expect(p.bloques).toEqual([]);
    expect(p.cabecera).toBeUndefined();
  });
});

describe('funciones y operadores del 8055T (manual 8055T, págs. 469-471)', () => {
  it('LN no es una función del 8055T: LN P2 no se admite como función con argumento', () => {
    const p = analizar('(P1=LN P2)', { ...sintaxis8055, palabrasClave: [...(sintaxis8055.palabrasClave ?? []), 'LN'] });
    expect(p.bloques[0].errores.length).toBeGreaterThan(0);
  });
  it('a EXP b es el operador (potencia) y EXP delante de un operando es la función', () => {
    expect(analizar('(P1=2 EXP 3)', sintaxis8055).bloques[0].sentencia).toEqual({
      tipo: 'asignacion', destino: 'P1', valor: { tipo: 'binaria', op: '^', izq: num(2), der: num(3) },
    });
  });
});
