import { describe, it, expect } from 'vitest';
import { construirDialecto } from '../../src/dialectos/cargar';
import { sintaxisHaas } from '../../src/dialectos/haas/sintaxis';
import { analizar } from '../../src/nucleo/parser';
import { interpretar, type OpcionesInterprete, type Traza } from '../../src/nucleo/interprete';
import { fresaJSON } from './fixture-fresa';

/**
 * Sintaxis y macros Haas (Tarea 4.0). Los ejemplos son los del manual de la fresa (HAAS-FRESA);
 * la página citada es la de la marca `<!-- pág. N -->` de docs/manuales/md. Las tablas de códigos
 * son las del dialecto sintético de prueba: aquí solo se prueba la sintaxis.
 */
const haas = construirDialecto({ ...fresaJSON, sintaxis: sintaxisHaas('HAAS-FRESA') });

const ejecutar = (lineas: string[], o: Partial<OpcionesInterprete> = {}): Traza =>
  interpretar(analizar(lineas.join('\n'), haas.sintaxis), haas, { config: {}, toleranciaArco: 0.01, limiteBloques: 100000, ...o });
const finales = (t: Traza): ReadonlyMap<string, number> => t.pasos[t.pasos.length - 1].despues.parametros;
const tipos = (t: Traza): string[] => t.pasos.flatMap((p) => p.incidencias.map((i) => i.tipo));
const bloquesEjecutados = (t: Traza): number[] => t.pasos.map((p) => p.indiceBloque);
const sintaxisErrores = (lineas: string[]): string[] =>
  analizar(lineas.join('\n'), haas.sintaxis).bloques.flatMap((b) => b.errores.map((e) => e.mensaje));

describe('Haas: %, O, comentarios y fin de bloque (págs. 80, 236-237)', () => {
  it('«%» y «O40001 (nombre);» no son bloques; «;» termina el bloque y no es comentario', () => {
    // Pág. 236: «% … O40001 (Programa básico); … M30 (Fin del programa); %»
    const p = analizar('%\nO40001 (Programa básico);\n(G54 X0 Y0 es la esquina);\nG00 X0 Y0 (Rápido a la 1.ª posición);\nM30 (Fin del programa);\n%', haas.sintaxis);
    expect(p.cabecera?.linea).toBe(1);
    expect(p.numeroPrograma).toEqual({ numero: 40001, linea: 2 });
    expect(p.bloques.map((b) => b.linea)).toEqual([3, 4, 5]);
    expect(p.bloques.flatMap((b) => b.errores)).toEqual([]);
    expect(p.bloques[1].palabras.map((w) => w.texto)).toEqual(['G00', 'X0', 'Y0']);
    expect(p.bloques[1].comentario).toBe('(Rápido a la 1.ª posición)');
  });

  it('un comentario con «#» dentro no es una variable', () => {
    const p = analizar('G01 X5 (usa #5021 y #1=3 aquí);', haas.sintaxis);
    expect(p.bloques[0].errores).toEqual([]);
    expect(p.bloques[0].sentencia).toBeUndefined();
    expect(p.bloques[0].comentario).toBe('(usa #5021 y #1=3 aquí)');
    expect(p.bloques[0].palabras.map((w) => w.texto)).toEqual(['G01', 'X5']);
  });

  it('dos bloques en una línea separados por «;» se señalan', () => {
    expect(sintaxisErrores(['G01 X1 ; G01 X2 ;'])[0]).toMatch(/más de un bloque/);
    expect(sintaxisErrores(['G01 X1 ; (solo un comentario)'])).toEqual([]);
  });
});

describe('Haas: variables #n y #[expr] (págs. 328-329)', () => {
  it('direcciones con variable: G#7 G#11 X#1 Y#2 equivale a G0 G90 X1.0 Y0', () => {
    const t = ejecutar(['#7=0 ;', '#11=90 ;', '#1=1.0 ;', '#2=0.0 ;', 'N1 G#7 G#11 X#1 Y#2 ;']);
    expect(t.completa).toBe(true);
    const s = t.pasos.flatMap((p) => p.segmentos);
    expect(s).toHaveLength(1);
    expect(s[0]).toMatchObject({ tipo: 'rapido', hasta: { x: 1, y: 0 } });
  });

  it('referencia indirecta: #1=3 ; #[#1]=3.5 + #1 asigna 6.5 a #3', () => {
    const t = ejecutar(['#1=3 ;', '#[#1]=3.5 + #1 ;']);
    expect(finales(t).get('#3')).toBe(6.5);
    expect(tipos(t)).toEqual([]);
  });

  it('lectura indirecta y dirección con expresión: X[#[#1]+1]', () => {
    const t = ejecutar(['#1=3 ;', '#3=6.5 ;', 'G00 X[#[#1]+1] ;']);
    expect(t.pasos.flatMap((p) => p.segmentos)[0].hasta.x).toBe(7.5);
  });

  it('el número heredado #100 es la variable #10100 (pág. 308)', () => {
    const t = ejecutar(['#100=7 ;', '#2=#10100 ;']);
    expect(finales(t).get('#2')).toBe(7);
    expect(finales(t).get('#10100')).toBe(7);
  });
});

describe('Haas: operadores y funciones (págs. 331-335)', () => {
  const calcular = (expr: string): number | undefined => finales(ejecutar([`#1=${expr} ;`])).get('#1');

  it('booleanos: 1.0 verdadero y 0.0 falso, también fuera de un IF (pág. 333)', () => {
    expect(calcular('[1.0 LT 5.0]')).toBe(1);
    expect(calcular('[5.0 LT 1.0]')).toBe(0);
    expect(calcular('[2 EQ 2]')).toBe(1);
    expect(calcular('[2 NE 2]')).toBe(0);
    expect(calcular('[3 GT 2]')).toBe(1);
    expect(calcular('[3 GE 4]')).toBe(0);
    expect(calcular('[3 LE 3]')).toBe(1);
  });

  it('aritméticos: + - * / y MOD (pág. 334: 27 MOD 20 → 7)', () => {
    expect(calcular('27 MOD 20')).toBe(7);
    expect(calcular('2+3*4')).toBe(14);
    expect(calcular('-[COS[0]]')).toBe(-1);
    expect(calcular('10/4')).toBe(2.5);
  });

  it('lógicos sobre la parte entera: 1.0 OR 2.0 → 3.0 (pág. 334); AND y XOR', () => {
    expect(calcular('1.0 OR 2.0')).toBe(3);
    expect(calcular('3.9 AND 1')).toBe(1);
    expect(calcular('3 XOR 1')).toBe(2);
    expect(calcular('[[5.0 GT 3.0] AND [3.0 LT 10]]')).toBe(1);
  });

  it('funciones en grados: SIN, COS, TAN, ATAN, ACOS, ASIN, SQRT, ABS (pág. 331)', () => {
    expect(calcular('SIN[30]')).toBeCloseTo(0.5, 12);
    expect(calcular('COS[60]')).toBeCloseTo(0.5, 12);
    expect(calcular('TAN[45]')).toBeCloseTo(1, 12);
    expect(calcular('ATAN[1]')).toBeCloseTo(45, 12);
    expect(calcular('ACOS[0.5]')).toBeCloseTo(60, 12);
    expect(calcular('ASIN[1]')).toBeCloseTo(90, 12);
    expect(calcular('SQRT[16]')).toBe(4);
    expect(calcular('ABS[-8]')).toBe(8);
  });

  it('ROUND y FIX (págs. 332 y 333): ROUND 1.714 → 2, 3.1416 → 3, 3.54 → 4; FIX 3.54 → 3', () => {
    expect(calcular('ROUND[1.714]')).toBe(2);
    expect(calcular('ROUND[3.1416]')).toBe(3);
    expect(calcular('ROUND[3.54]')).toBe(4);
    expect(calcular('FIX[3.54]')).toBe(3);
    expect(calcular('FIX[-3.54]')).toBe(-3);
  });

  it('lo que el manual no define se detiene con D-043 y el texto de pendiente', () => {
    const t = ejecutar(['#1=SQRT[-4] ;', 'G00 X1 ;']);
    expect(t.completa).toBe(false);
    const inc = t.pasos[0].incidencias[0];
    expect(inc).toMatchObject({ tipo: 'valorNoEvaluable', idDuda: 'D-043' });
    expect(inc.detalle).toContain('Comportamiento pendiente de validar en la máquina');
  });

  it('ATAN[a]/[b] (forma FANUC) no se simula: D-043', () => {
    const t = ejecutar(['#1=ATAN[1]/[1] ;']);
    expect(t.pasos[0].incidencias[0]).toMatchObject({ tipo: 'valorNoEvaluable', idDuda: 'D-043' });
  });

  it('variable sin valor: #0 se compara con EQ y NE (págs. 336 y 339)', () => {
    expect(calcular('[#9 EQ #0]')).toBe(1);
    expect(calcular('[#9 NE #0]')).toBe(0);
    const t = ejecutar(['#9=5 ;', '#1=[#9 NE #0] ;']);
    expect(finales(t).get('#1')).toBe(1);
    // Una variable con valor 0.0 frente a #0 no está definido: D-044.
    const c = ejecutar(['#9=0 ;', '#1=[#9 NE #0] ;']);
    expect(c.pasos[1].incidencias[0]).toMatchObject({ tipo: 'valorNoEvaluable', idDuda: 'D-044' });
  });
});

describe('Haas: GOTO e IF (págs. 337-340)', () => {
  it('IF [#1 EQ 5.0] GOTO100 salta si se cumple y sigue si no', () => {
    const programa = (v: string): string[] => [`#1=${v} ;`, 'IF [#1 EQ 5.0] GOTO100 ;', 'G01 X99 F10 ;', 'N100 G01 X10 F10 ;'];
    const si = ejecutar(programa('5.0'));
    expect(bloquesEjecutados(si)).toEqual([0, 1, 3]);
    const no = ejecutar(programa('4.0'));
    expect(bloquesEjecutados(no)).toEqual([0, 1, 2, 3]);
  });

  it('IF con operadores lógicos: SI [[#1 GT 3.0] Y [#2 LT 10]] IR A 1 (pág. 334)', () => {
    const t = ejecutar(['#1=5.0 ;', '#2=3.0 ;', 'IF [[#1 GT 3.0] AND [#2 LT 10]] GOTO1 ;', 'G00 X9 ;', 'N1 G00 X1 ;']);
    expect(bloquesEjecutados(t)).toEqual([0, 1, 2, 4]);
  });

  it('IF [#9 NE #0] GOTO3 comprueba si la variable tiene valor (pág. 340)', () => {
    const programa = (previo: string[]): string[] => [...previo, 'N1 IF [#9 NE #0] GOTO3 (COMPROBAR VALOR EN F) ;', 'N2 #3000=11 (SIN VELOCIDAD DE AVANCE) ;', 'N3 (CONTINUAR) ;'];
    expect(bloquesEjecutados(ejecutar(programa(['#9=100 ;'])))).toEqual([0, 1, 3]);
    const sin = ejecutar(programa([]));
    expect(bloquesEjecutados(sin)).toEqual([0, 1, 2]);
    // #3000 (alarma programable) es una variable del sistema: no se simula y no detiene.
    expect(sin.completa).toBe(true);
    expect(tipos(sin)).toContain('noSimulado');
  });

  it('IF … THEN con una asignación (pág. 340): IF [#590 GT 100] THEN #590=0.0', () => {
    const t = ejecutar(['#590=150 ;', 'IF [#590 GT 100] THEN #590 = 0.0 ;']);
    expect(finales(t).get('#10590')).toBe(0);
    const poco = ejecutar(['#590=50 ;', 'IF [#590 GT 100] THEN #590 = 0.0 ;']);
    expect(finales(poco).get('#10590')).toBe(50);
  });

  it('GOTO calculado se redondea: #1=4.49 → N4, 4.5 → N5 (pág. 337)', () => {
    const programa = (v: string): string[] => [`#1=${v} ;`, 'GOTO#1 ;', 'N4 G00 X4 ;', 'M30 ;', 'N5 G00 X5 ;'];
    expect(ejecutar(programa('4.49')).pasos.flatMap((p) => p.segmentos)[0].hasta.x).toBe(4);
    expect(ejecutar(programa('4.5')).pasos.flatMap((p) => p.segmentos)[0].hasta.x).toBe(5);
    const expr = ejecutar(['#1=1 ;', 'GOTO[#1+3] ;', 'N4 G00 X4 ;']);
    expect(expr.pasos.flatMap((p) => p.segmentos)[0].hasta.x).toBe(4);
  });

  it('GOTO en el mismo bloque que otros códigos G se ejecuta después (pág. 337)', () => {
    const t = ejecutar(['G00 X5 GOTO10 ;', 'G00 X99 ;', 'N10 G00 X7 ;']);
    expect(bloquesEjecutados(t)).toEqual([0, 2]);
    expect(t.pasos[0].segmentos[0].hasta.x).toBe(5);
  });

  it('GOTO a una etiqueta que no existe: incidencia, sin excepción', () => {
    expect(tipos(ejecutar(['GOTO77 ;']))).toEqual(['destinoInexistente']);
  });
});

describe('Haas: WHILE DO END (págs. 340-341)', () => {
  it('bucle con contador: se repite mientras la condición es verdadera', () => {
    const t = ejecutar(['#1=0 ;', 'WHILE [#1 LT 3] DO1 ;', '#1=#1+1 ;', 'END1 ;', 'G00 X1 ;']);
    expect(t.completa).toBe(true);
    expect(finales(t).get('#1')).toBe(3);
    expect(bloquesEjecutados(t)).toEqual([0, 1, 2, 3, 1, 2, 3, 1, 2, 3, 1, 4]);
  });

  it('con la condición falsa desde el principio se salta el cuerpo', () => {
    const t = ejecutar(['#1=9 ;', 'WH [#1 LT 3] DO1 ;', 'G00 X99 ;', 'END1 ;', 'G00 X1 ;']);
    expect(bloquesEjecutados(t)).toEqual([0, 1, 4]);
  });

  it('bucles anidados DO1 / DO2', () => {
    const t = ejecutar([
      '#1=0 ;',
      '#4=0 ;',
      'WHILE [#1 LT 3] DO1 ;',
      '#1=#1+1 ;',
      '#2=0 ;',
      'WHILE [#2 LT 2] DO2 ;',
      '#2=#2+1 ;',
      '#4=#4+1 ;',
      'END2 ;',
      'END1 ;',
    ]);
    expect(t.completa).toBe(true);
    expect(finales(t).get('#1')).toBe(3);
    expect(finales(t).get('#4')).toBe(6);
  });

  it('dos bucles seguidos pueden usar el mismo índice (pág. 341)', () => {
    const t = ejecutar([
      '#1=0 ;', 'WH [#1 LT 2] DO1 ;', '#1=#1+1 ;', 'END1 ;',
      '#2=0 ;', 'WH [#2 LT 3] DO1 ;', '#2=#2+1 ;', 'END1 ;',
    ]);
    expect(t.completa).toBe(true);
    expect(finales(t).get('#1')).toBe(2);
    expect(finales(t).get('#2')).toBe(3);
  });

  it('GOTO puede salir de un bucle (pág. 341)', () => {
    const t = ejecutar(['#1=0 ;', 'WHILE [#1 LT 10] DO1 ;', '#1=#1+1 ;', 'IF [#1 EQ 2] GOTO9 ;', 'END1 ;', 'N9 G00 X1 ;']);
    expect(t.completa).toBe(true);
    expect(finales(t).get('#1')).toBe(2);
  });

  it('DO1 … END1 sin condición es un bucle sin fin: lo corta el límite de bloques', () => {
    const t = ejecutar(['DO1 ;', 'G04 ;', 'END1 ;'], { limiteBloques: 30 });
    expect(t.completa).toBe(false);
    expect(tipos(t)).toContain('limiteEjecucion');
    expect(t.pasos).toHaveLength(30);
  });

  it('WHILE con la condición siempre verdadera también lo corta el límite', () => {
    const t = ejecutar(['WHILE [1 EQ 1] DO1 ;', 'END1 ;'], { limiteBloques: 25 });
    expect(tipos(t)).toContain('limiteEjecucion');
  });

  it('errores de estructura: sin END, END suelto, D01 con cero, índice fuera de 1 a 3, sin corchetes', () => {
    expect(sintaxisErrores(['WHILE [#1 LT 3] DO1 ;', 'G00 X1 ;'])[0]).toMatch(/Falta el END1/);
    expect(sintaxisErrores(['END1 ;'])[0]).toMatch(/END1 no tiene su DO1/);
    expect(sintaxisErrores(['WH [#1] D01 ;', 'END1 ;'])[0]).toMatch(/letra O/);
    expect(sintaxisErrores(['WHILE [#1] DO4 ;', 'END4 ;'])[0]).toMatch(/de 1 a 3/);
    expect(sintaxisErrores(['WHILE #1 LT 3 DO1 ;', 'END1 ;'])[0]).toMatch(/corchetes/);
  });

  it('un programa con bucle mal cerrado no lanza al ejecutarse', () => {
    const t = ejecutar(['WHILE [1 EQ 2] DO1 ;', 'G00 X1 ;']);
    expect(tipos(t)).toContain('destinoInexistente');
  });
});

describe('Haas: variables del sistema y DPRNT (págs. 308-309 y 342-343)', () => {
  it('leer una variable del sistema deja el valor sin conocer: aviso y la ejecución se corta ahí', () => {
    const t = ejecutar(['G00 X1 ;', '#100=#5021 ;', 'G00 X2 ;']);
    expect(t.completa).toBe(false);
    expect(t.pasos.flatMap((p) => p.segmentos)).toHaveLength(1);
    const inc = t.pasos[1].incidencias[0];
    expect(inc).toMatchObject({ tipo: 'variableDesconocida', nombre: '#5021' });
    expect(inc.detalle).toContain('es del sistema');
  });

  it('usar una variable del sistema en una dirección o una condición también corta', () => {
    expect(tipos(ejecutar(['G00 X#5021 ;']))).toEqual(['variableDesconocida']);
    expect(tipos(ejecutar(['IF [#1000 EQ 1] GOTO5 ;', 'N5 M30 ;']))).toEqual(['variableDesconocida']);
    expect(tipos(ejecutar(['#1=1 ;', 'G00 X[#[#1+4999]] ;']))).toEqual(['variableDesconocida']);
  });

  it('escribir una variable del sistema no se simula y no corta', () => {
    const t = ejecutar(['#3000=1 ;', '#5221=10 ;', 'G00 X1 ;']);
    expect(t.completa).toBe(true);
    expect(tipos(t)).toEqual(['noSimulado', 'noSimulado']);
  });

  it('DPRNT se reconoce (pág. 343): no da error y no se simula', () => {
    const lineas = ['#1=1.5436 ;', 'DPRNT[X#1[44]*Z#1[03]*T#1[40]] ;', 'DPRNT[***DIAMETRO*MEDIDO***] ;', 'DPRNT[] ;', 'G00 X1 ;'];
    expect(sintaxisErrores(lineas)).toEqual([]);
    const t = ejecutar(lineas);
    expect(t.completa).toBe(true);
    expect(tipos(t)).toEqual(['noSimulado', 'noSimulado', 'noSimulado']);
  });
});
