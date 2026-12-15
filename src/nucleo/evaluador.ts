import type { Expresion } from './ast';
import { evaluarCondicionMacros, evaluarMacros, type ReglasMacros } from './evaluador-macros';

/**
 * Evaluador de expresiones paramétricas del lenguaje de alto nivel.
 *
 * Semántica según el manual del 8055T, cap. 11 (PDF págs. 469-472). Donde el
 * manual no define el comportamiento no se adivina: se devuelve
 * `funcionNoSoportada` y el caso consta en `docs/DUDAS.md`.
 * El primer error encontrado (de izquierda a derecha) se propaga tal cual.
 */

/**
 * `sistema`: la variable es del sistema y su valor no se conoce (Haas). `idDuda`: el caso
 * está pendiente de validar en la máquina (docs/DUDAS.md); lo pone el evaluador de macros.
 */
export type ResultadoEval =
  | { ok: true; valor: number }
  | { ok: false; motivo: 'desconocido' | 'division0' | 'funcionNoSoportada'; nombre?: string; sistema?: boolean; idDuda?: string };

export type ResultadoCondicion =
  | { ok: true; verdadero: boolean }
  | { ok: false; motivo: 'desconocido' | 'division0' | 'funcionNoSoportada'; nombre?: string; sistema?: boolean; idDuda?: string };

type Fallo = Extract<ResultadoEval, { ok: false }>;

const noSoportada = (nombre?: string): Fallo =>
  nombre === undefined ? { ok: false, motivo: 'funcionNoSoportada' } : { ok: false, motivo: 'funcionNoSoportada', nombre };
const division0: Fallo = { ok: false, motivo: 'division0' };
const bueno = (valor: number): ResultadoEval => (Number.isFinite(valor) ? { ok: true, valor } : noSoportada());

const GRADOS = Math.PI / 180;
const MAX_32 = 0xffffffff;

/** Operandos de los operadores binarios (pág. 469): enteros de 32 bits sin signo (anchura supuesta, D-003). */
const esEntero32 = (n: number): boolean => Number.isInteger(n) && n >= 0 && n <= MAX_32;

/** Funciones de un argumento (págs. 470 y 471: paréntesis opcionales solo con constante, lo resuelve el parser). */
function funcionUnaria(nombre: string, x: number): ResultadoEval {
  switch (nombre) {
    // Pág. 470: las funciones trigonométricas trabajan en grados (SIN 30 → 0.5, ASIN 1 → 90).
    case 'SIN': return bueno(Math.sin(x * GRADOS));
    case 'COS': return bueno(Math.cos(x * GRADOS));
    case 'TAN':
      // Indefinida en 90º + k·180º; el manual no dice qué ocurre (DUDAS D-004).
      if (Math.abs(Math.cos(x * GRADOS)) < 1e-12) return noSoportada(nombre);
      return bueno(Math.tan(x * GRADOS));
    case 'ASIN':
      if (x < -1 || x > 1) return noSoportada(nombre); // D-004
      return bueno(Math.asin(x) / GRADOS);
    case 'ACOS':
      if (x < -1 || x > 1) return noSoportada(nombre); // D-004
      return bueno(Math.acos(x) / GRADOS);
    // Pág. 470: ATAN 1 → 45. El rango -90º a 90º es INFERIDO: el manual solo dice «entre 90º».
    case 'ATAN': return bueno(Math.atan(x) / GRADOS);
    // Pág. 470: ABS -8 → 8.
    case 'ABS': return bueno(Math.abs(x));
    // Pág. 470: LOG es decimal (LOG 100 → 2). Argumento ≤ 0 sin definir (D-004).
    case 'LOG': return x > 0 ? bueno(Math.log10(x)) : noSoportada(nombre);
    // Pág. 470: SQRT 16 → 4. Argumento negativo sin definir (D-004).
    case 'SQRT': return x >= 0 ? bueno(Math.sqrt(x)) : noSoportada(nombre);
    // Pág. 470: ROUND 5.83 → 6. El empate (x.5) y los negativos no se definen (D-005).
    case 'ROUND':
      if (Math.abs(x % 1) === 0.5) return noSoportada(nombre);
      return bueno(x >= 0 ? Math.round(x) : -Math.round(-x));
    // Pág. 470: FIX 5.423 → 5 («parte entera»). Para negativos «parte entera» es ambigua (D-005).
    case 'FIX': return x >= 0 ? bueno(Math.floor(x)) : noSoportada(nombre);
    // Pág. 470: FUP 7 → 7; FUP 5.423 → 6 («parte entera más uno»). Negativos sin definir (D-005).
    case 'FUP': return x >= 0 ? bueno(Math.ceil(x)) : noSoportada(nombre);
    // Pág. 470: BCD 234 → 564 (= $234), en 32 bits: hasta 8 dígitos decimales.
    case 'BCD': {
      if (!Number.isInteger(x) || x < 0 || x > 99999999) return noSoportada(nombre); // D-005
      return bueno(parseInt(String(x), 16));
    }
    // BIN: el manual solo da BIN $AB → 171, sin explicar qué hace con un decimal (D-006).
    default: return noSoportada(nombre);
  }
}

const UNARIAS = new Set(['SIN', 'COS', 'TAN', 'ASIN', 'ACOS', 'ATAN', 'ABS', 'LOG', 'SQRT', 'ROUND', 'FIX', 'FUP', 'BCD', 'BIN']);

/** Con `reglas` (dialectos con macros, Haas) se aplica la semántica de `evaluador-macros.ts`; sin ellas, la de Fagor. */
export function evaluar(e: Expresion, parametros: ReadonlyMap<string, number>, reglas?: ReglasMacros): ResultadoEval {
  if (reglas) return evaluarMacros(e, parametros, reglas);
  switch (e.tipo) {
    case 'numero':
      return { ok: true, valor: e.valor };
    case 'parametro': {
      const v = parametros.get(e.nombre);
      return v === undefined ? { ok: false, motivo: 'desconocido', nombre: e.nombre } : { ok: true, valor: v };
    }
    case 'unaria': {
      // NOT es lógico entre condiciones y binario entre números (pág. 469): sobre un número es ambiguo (D-003).
      if (e.op === 'NOT') return noSoportada('NOT');
      const a = evaluar(e.arg, parametros);
      return a.ok ? { ok: true, valor: -a.valor } : a;
    }
    case 'funcion':
      return evaluarFuncion(e.nombre, e.args, parametros);
    case 'binaria': {
      const izq = evaluar(e.izq, parametros);
      if (!izq.ok) return izq;
      const der = evaluar(e.der, parametros);
      if (!der.ok) return der;
      return operar(e.op, izq.valor, der.valor);
    }
  }
}

function evaluarFuncion(nombre: string, args: Expresion[], parametros: ReadonlyMap<string, number>): ResultadoEval {
  // Pág. 469: PI es la única constante con nombre del lenguaje.
  if (nombre === 'PI' && args.length === 0) return { ok: true, valor: Math.PI };
  // ARG(x,y): arcotangente de y/x entre 0 y 360º (pág. 470; ARG(-1,-2) → 243.4349).
  if (nombre === 'ARG') {
    if (args.length !== 2) return noSoportada(nombre);
    const x = evaluar(args[0], parametros);
    if (!x.ok) return x;
    const y = evaluar(args[1], parametros);
    if (!y.ok) return y;
    if (x.valor === 0 && y.valor === 0) return noSoportada(nombre); // D-004
    const grados = Math.atan2(y.valor, x.valor) / GRADOS;
    return bueno(grados < 0 ? grados + 360 : grados);
  }
  // Solo existen las funciones de las págs. 470-471. `EXP(x)` y `LN` no son funciones del 8055T:
  // en el 8055T `EXP` solo es el operador `a EXP b` (pág. 469). Variables del sistema (POSX, ORGX…): fuera de alcance.
  if (!UNARIAS.has(nombre)) return noSoportada(nombre);
  if (args.length !== 1) return noSoportada(nombre);
  const a = evaluar(args[0], parametros);
  if (!a.ok) return a;
  const r = funcionUnaria(nombre, a.valor);
  return r.ok || r.nombre !== undefined ? r : noSoportada(nombre);
}

function operar(op: string, a: number, b: number): ResultadoEval {
  switch (op) {
    case '+': return bueno(a + b);
    case '-': return bueno(a - b);
    case '*': return bueno(a * b);
    case '/': return b === 0 ? division0 : bueno(a / b);
    // Pág. 469: 7 MOD 4 → 3 (resto de la división). Con negativos el signo del resto no está definido (D-002).
    case 'MOD':
      if (b === 0) return division0;
      if (a < 0 || b < 0) return noSoportada('MOD');
      return bueno(a % b);
    // Pág. 469: «EXP: exponencial», 2 EXP 3 → 8: potencia a^b. Base negativa con exponente no entero: sin resultado real (D-002).
    case '^':
      if (a === 0 && b < 0) return division0;
      if (a < 0 && !Number.isInteger(b)) return noSoportada('EXP');
      return bueno(a ** b);
    // Pág. 469: entre variables o constantes actúan como operadores binarios (bit a bit).
    // SUPUESTO: la anchura de 32 bits para AND/OR/XOR no está documentada; la frase de «32 bits» del manual
    // (pág. 470) solo cubre BIN/BCD. El signo del bit 31 tampoco se define: se admiten operandos sin signo (D-003).
    case 'AND': case 'OR': case 'XOR': {
      if (!esEntero32(a) || !esEntero32(b)) return noSoportada(op);
      const r = op === 'AND' ? a & b : op === 'OR' ? a | b : a ^ b;
      return { ok: true, valor: r >>> 0 };
    }
    // Pág. 472: el resultado es «verdadero o falso»; el manual no dice qué número es cada uno (D-001).
    default: return noSoportada(op);
  }
}

/**
 * Evalúa una expresión relacional/lógica como condición (págs. 469 y 472:
 * «el resultado de estas expresiones es verdadero o falso»). Sin asignar
 * números a verdadero/falso. Una expresión aritmética sola, o mezclada con
 * AND/OR/XOR/NOT, no es una condición para el manual (D-001, D-003).
 */
export function evaluarCondicion(e: Expresion, parametros: ReadonlyMap<string, number>, reglas?: ReglasMacros): ResultadoCondicion {
  if (reglas) return evaluarCondicionMacros(e, parametros, reglas);
  if (e.tipo === 'unaria' && e.op === 'NOT') {
    const a = evaluarCondicion(e.arg, parametros);
    return a.ok ? { ok: true, verdadero: !a.verdadero } : a;
  }
  if (e.tipo !== 'binaria') return noSoportada();
  const relacional = { EQ: 1, NE: 1, GT: 1, GE: 1, LT: 1, LE: 1 } as Record<string, number>;
  if (relacional[e.op]) {
    const izq = evaluar(e.izq, parametros);
    if (!izq.ok) return izq;
    const der = evaluar(e.der, parametros);
    if (!der.ok) return der;
    const a = izq.valor, b = der.valor;
    switch (e.op) {
      case 'EQ': return { ok: true, verdadero: a === b };
      case 'NE': return { ok: true, verdadero: a !== b };
      case 'GT': return { ok: true, verdadero: a > b };
      case 'GE': return { ok: true, verdadero: a >= b };
      case 'LT': return { ok: true, verdadero: a < b };
      default: return { ok: true, verdadero: a <= b };
    }
  }
  if (e.op === 'AND' || e.op === 'OR' || e.op === 'XOR') {
    const izq = evaluarCondicion(e.izq, parametros);
    if (!izq.ok) return izq;
    const der = evaluarCondicion(e.der, parametros);
    if (!der.ok) return der;
    const a = izq.verdadero, b = der.verdadero;
    return { ok: true, verdadero: e.op === 'AND' ? a && b : e.op === 'OR' ? a || b : a !== b };
  }
  return noSoportada();
}
