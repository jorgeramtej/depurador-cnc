import type { Expresion } from './ast';
import type { ResultadoCondicion, ResultadoEval } from './evaluador';

/**
 * Evaluador de expresiones de las macros Haas. Es aparte del de Fagor: así la semántica
 * del 8055 no cambia. Las referencias son al manual de la fresa HAAS-FRESA (las págs. son
 * las de la marca `<!-- pág. N -->` del texto); el del torno repite este capítulo.
 *
 * Donde el manual no define el comportamiento no se adivina: el resultado es
 * `funcionNoSoportada` con el `idDuda` de docs/DUDAS.md.
 */

/** Qué variables pueden leerse. Las demás son del sistema: su valor depende de la máquina y no se conoce. */
export interface ReglasMacros {
  /** Prefijo de las variables (`#`). */
  prefijo: string;
  /** ¿Es una variable de uso general (se puede leer y escribir)? */
  esVariableDeUsuario(nombre: string): boolean;
}

type Fallo = Extract<ResultadoEval, { ok: false }>;

const noSoportada = (nombre: string, idDuda: string): Fallo => ({ ok: false, motivo: 'funcionNoSoportada', nombre, idDuda });
const division0: Fallo = { ok: false, motivo: 'division0' };
const bueno = (valor: number, nombre: string, idDuda: string): ResultadoEval =>
  Number.isFinite(valor) ? { ok: true, valor } : noSoportada(nombre, idDuda);

const GRADOS = Math.PI / 180;
const MAX_32 = 0xffffffff;
const RELACIONALES = new Set(['EQ', 'NE', 'GT', 'GE', 'LT', 'LE']);

/**
 * Funciones de la tabla de la pág. 331: SIN, COS, TAN, ATAN, SQRT, ABS, ROUND, FIX, ACOS, ASIN.
 * La columna de unidades sale ilegible en el texto («títulos»), pero el ejemplo `-[COS[30]]`
 * (pág. 334) y los ángulos de la tabla son grados, como en todo el manual.
 */
function funcion(nombre: string, x: number): ResultadoEval {
  switch (nombre) {
    case 'SIN': return bueno(Math.sin(x * GRADOS), nombre, 'D-043');
    case 'COS': return bueno(Math.cos(x * GRADOS), nombre, 'D-043');
    case 'TAN':
      if (Math.abs(Math.cos(x * GRADOS)) < 1e-12) return noSoportada(nombre, 'D-043'); // 90º: sin definir
      return bueno(Math.tan(x * GRADOS), nombre, 'D-043');
    case 'ASIN':
      if (x < -1 || x > 1) return noSoportada(nombre, 'D-043');
      return bueno(Math.asin(x) / GRADOS, nombre, 'D-043');
    case 'ACOS':
      if (x < -1 || x > 1) return noSoportada(nombre, 'D-043');
      return bueno(Math.acos(x) / GRADOS, nombre, 'D-043');
    // «Igual que FANUC ATAN[ ]/[1]» (pág. 331). El rango con argumento negativo no se dice.
    case 'ATAN': return x >= 0 ? bueno(Math.atan(x) / GRADOS, nombre, 'D-043') : noSoportada(nombre, 'D-043');
    case 'SQRT': return x >= 0 ? bueno(Math.sqrt(x), nombre, 'D-043') : noSoportada(nombre, 'D-043');
    case 'ABS': return { ok: true, valor: Math.abs(x) };
    // Pág. 332: con parte fraccionaria ≥ 0.5 sube al entero superior; si no, se elimina (1.714 → 2, 3.1416 → 3). Negativos sin definir.
    case 'ROUND': {
      if (x < 0) return noSoportada(nombre, 'D-043');
      const f = x - Math.floor(x);
      return { ok: true, valor: f >= 0.5 ? Math.ceil(x) : Math.floor(x) };
    }
    // Pág. 331: «fracción truncada» (FIX[3.54] → 3, pág. 332).
    case 'FIX': return { ok: true, valor: Math.trunc(x) };
    default: return noSoportada(nombre, 'D-043');
  }
}

const FUNCIONES = new Set(['SIN', 'COS', 'TAN', 'ATAN', 'SQRT', 'ABS', 'ROUND', 'FIX', 'ACOS', 'ASIN']);

export function evaluarMacros(e: Expresion, parametros: ReadonlyMap<string, number>, reglas: ReglasMacros): ResultadoEval {
  const vacio = `${reglas.prefijo}0`;

  const leer = (nombre: string): ResultadoEval => {
    // #0 «no es un número» (pág. 308): solo tiene sentido comparado con EQ o NE (lo trata `comparaConVacio`).
    if (nombre === vacio) return { ok: false, motivo: 'desconocido', nombre };
    if (!reglas.esVariableDeUsuario(nombre)) return { ok: false, motivo: 'desconocido', nombre, sistema: true };
    const v = parametros.get(nombre);
    return v === undefined ? { ok: false, motivo: 'desconocido', nombre } : { ok: true, valor: v };
  };

  const esVacio = (x: Expresion): boolean => x.tipo === 'parametro' && x.nombre === vacio;

  /**
   * `[#9 NE #0]`, `[#2 EQ #0]`: comprobar si una variable tiene valor (págs. 336 y 340: «IF [#9NE#0] GOTO3
   * (COMPROBAR VALOR EN F)»). Una variable sin valor es igual a #0 y una con valor, distinta. Una con valor
   * 0.0 frente a #0 no se define (pág. 328: «#0 tiene el valor de indefinido o 0.0 dependiendo de su contexto»).
   */
  const comparaConVacio = (op: string, izq: Expresion, der: Expresion): ResultadoEval => {
    const otro = esVacio(izq) ? der : izq;
    let iguales: boolean;
    if (esVacio(otro)) iguales = true;
    else if (otro.tipo === 'parametro' && reglas.esVariableDeUsuario(otro.nombre) && !parametros.has(otro.nombre)) iguales = true;
    else {
      const r = evaluarMacros(otro, parametros, reglas);
      if (!r.ok) return r;
      if (r.valor === 0) return noSoportada('#0', 'D-044');
      iguales = false;
    }
    return { ok: true, valor: (op === 'EQ') === iguales ? 1 : 0 };
  };

  switch (e.tipo) {
    case 'numero': return { ok: true, valor: e.valor };
    case 'parametro': return leer(e.nombre);
    case 'unaria': {
      if (e.op === 'NOT') return noSoportada('NOT', 'D-043'); // Haas no lo documenta
      const a = evaluarMacros(e.arg, parametros, reglas);
      return a.ok ? { ok: true, valor: -a.valor } : a;
    }
    case 'funcion': {
      // `#[expresión]`: referencia indirecta (pág. 329). El resultado ha de ser un número de variable entero.
      if (e.nombre === reglas.prefijo && e.args.length === 1) {
        const n = evaluarMacros(e.args[0], parametros, reglas);
        if (!n.ok) return n;
        if (!Number.isInteger(n.valor) || n.valor < 0) return noSoportada(reglas.prefijo, 'D-043');
        return leer(`${reglas.prefijo}${n.valor}`);
      }
      // ATAN[a]/[b] (forma de dos argumentos): el manual solo remite a FANUC (pág. 331).
      if (!FUNCIONES.has(e.nombre) || e.args.length !== 1) return noSoportada(e.nombre, 'D-043');
      const a = evaluarMacros(e.args[0], parametros, reglas);
      return a.ok ? funcion(e.nombre, a.valor) : a;
    }
    case 'binaria': {
      if ((e.op === 'EQ' || e.op === 'NE') && (esVacio(e.izq) || esVacio(e.der))) return comparaConVacio(e.op, e.izq, e.der);
      const izq = evaluarMacros(e.izq, parametros, reglas);
      if (!izq.ok) return izq;
      const der = evaluarMacros(e.der, parametros, reglas);
      if (!der.ok) return der;
      const a = izq.valor, b = der.valor;
      // Pág. 333: los operadores booleanos dan siempre 1.0 (verdadero) o 0.0 (falso), también fuera de un IF.
      if (RELACIONALES.has(e.op)) {
        const v = e.op === 'EQ' ? a === b : e.op === 'NE' ? a !== b : e.op === 'GT' ? a > b : e.op === 'GE' ? a >= b : e.op === 'LT' ? a < b : a <= b;
        return { ok: true, valor: v ? 1 : 0 };
      }
      switch (e.op) {
        case '+': return bueno(a + b, '+', 'D-043');
        case '-': return bueno(a - b, '-', 'D-043');
        case '*': return bueno(a * b, '*', 'D-043');
        case '/': return b === 0 ? division0 : bueno(a / b, '/', 'D-043');
        // Pág. 334: `27 MOD 20` → 7. Con negativos no se define el signo.
        case 'MOD':
          if (b === 0) return division0;
          if (a < 0 || b < 0) return noSoportada('MOD', 'D-043');
          return bueno(a % b, 'MOD', 'D-043');
        // Pág. 334: solo se usa la parte entera (1.0 OR 2.0 → 3.0; 1.0 AND 1.0 → 1.0). Con negativos no se define.
        case 'AND': case 'OR': case 'XOR': {
          const x = Math.trunc(a), y = Math.trunc(b);
          if (x < 0 || y < 0 || x > MAX_32 || y > MAX_32) return noSoportada(e.op, 'D-043');
          return { ok: true, valor: (e.op === 'AND' ? x & y : e.op === 'OR' ? x | y : x ^ y) >>> 0 };
        }
        default: return noSoportada(e.op, 'D-043'); // `^` y EXP no figuran en las tablas de operadores de Haas (pág. 334)
      }
    }
  }
}

/**
 * Condición de un IF o WHILE: «todas las expresiones establecen un valor condicional»,
 * 0.0 es falso y cualquier otro valor es verdadero (pág. 335).
 */
export function evaluarCondicionMacros(e: Expresion, parametros: ReadonlyMap<string, number>, reglas: ReglasMacros): ResultadoCondicion {
  const r = evaluarMacros(e, parametros, reglas);
  return r.ok ? { ok: true, verdadero: r.valor !== 0 } : r;
}

const LOGICOS = new Set(['AND', 'OR', 'XOR']);

/**
 * ¿Mezcla la expresión AND/OR/XOR con un relacional (EQ, NE, GT, LT, GE, LE) sin corchetes que los separen?
 * El manual (págs. 333-335) no da tabla de precedencia y su ejemplo `IF [#1 AND #2 EQ #3]` se describe como
 * «#1 AND #2 igual a #3», lo contrario de la lectura que usa la herramienta (D-058).
 */
export function mezclaLogicaYRelacional(e: Expresion): boolean {
  switch (e.tipo) {
    case 'binaria': {
      if (LOGICOS.has(e.op)) {
        const suelto = (x: Expresion): boolean => x.tipo === 'binaria' && !x.entreCorchetes && RELACIONALES.has(x.op);
        if (suelto(e.izq) || suelto(e.der)) return true;
      }
      return mezclaLogicaYRelacional(e.izq) || mezclaLogicaYRelacional(e.der);
    }
    case 'unaria': return mezclaLogicaYRelacional(e.arg);
    case 'funcion': return e.args.some(mezclaLogicaYRelacional);
    default: return false;
  }
}
