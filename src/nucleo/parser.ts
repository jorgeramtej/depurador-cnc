import { tokenizar } from './lexer';
import type { Rango, SintaxisDialecto, Token } from './tipos';
import type {
  Bloque, ErrorSintaxis, Expresion, OperadorBinario, Palabra, Programa, Sentencia,
} from './ast';

/**
 * Analizador sintáctico de bloques ISO y sentencias de alto nivel.
 *
 * Es genérico: todo lo que depende del dialecto llega en `SintaxisDialecto`
 * (comentarios, cabecera, palabras clave, delimitadores de las sentencias de
 * alto nivel y palabras de cada sentencia). `analizar` nunca lanza: los
 * problemas se devuelven como `ErrorSintaxis` dentro de cada bloque.
 *
 * Expresiones (prioridad de mayor a menor, manual 8055T cap. 11.5.1, pág. 471):
 * NOT / funciones / menos unario (se aplican al operando que les sigue),
 * `^` (EXP) y MOD, `* /`, `+ -`, relacionales, AND y XOR, OR. Todos asocian
 * por la izquierda salvo los prefijos.
 */

/** Error interno de análisis; se captura y se convierte en `ErrorSintaxis`. */
class ErrorAnalisis extends Error {
  constructor(mensaje: string, readonly rango: Rango, readonly sugerencia?: string) {
    super(mensaje);
  }
}

/**
 * Funciones que toman argumentos (con o sin paréntesis).
 * 'EXP' figura aquí como función por Haas (`EXP[x]`); el 8055T solo tiene el operador `a EXP b` (D-007).
 * Otras palabras clave en una expresión son variables del sistema o constantes. */
const FUNCIONES = new Set([
  'SIN', 'COS', 'TAN', 'ASIN', 'ACOS', 'ATAN', 'ARG', 'ABS', 'LOG', 'SQRT', 'ROUND', 'FIX', 'FUP', 'BCD', 'BIN', 'EXP',
]);

// Niveles de prioridad binaria: 0 OR, 1 AND/XOR, 2 relacionales, 3 + -, 4 * /, 5 ^ EXP MOD.
const NIVEL_MAX = 5;
interface InfoOperador { nivel: number; op: OperadorBinario }
const OPERADORES_SIMBOLO: Record<string, InfoOperador> = {
  '+': { nivel: 3, op: '+' }, '-': { nivel: 3, op: '-' },
  '*': { nivel: 4, op: '*' }, '/': { nivel: 4, op: '/' },
  '^': { nivel: 5, op: '^' },
  '<': { nivel: 2, op: 'LT' }, '>': { nivel: 2, op: 'GT' },
  '<=': { nivel: 2, op: 'LE' }, '>=': { nivel: 2, op: 'GE' },
  '==': { nivel: 2, op: 'EQ' }, '<>': { nivel: 2, op: 'NE' }, '!=': { nivel: 2, op: 'NE' },
};
const OPERADORES_PALABRA: Record<string, InfoOperador> = {
  EXP: { nivel: 5, op: '^' }, MOD: { nivel: 5, op: 'MOD' },
  EQ: { nivel: 2, op: 'EQ' }, NE: { nivel: 2, op: 'NE' }, GT: { nivel: 2, op: 'GT' },
  GE: { nivel: 2, op: 'GE' }, LT: { nivel: 2, op: 'LT' }, LE: { nivel: 2, op: 'LE' },
  AND: { nivel: 1, op: 'AND' }, XOR: { nivel: 1, op: 'XOR' }, OR: { nivel: 0, op: 'OR' },
};

interface Config {
  delim?: { abre: string; cierra: string };
  salto: Set<string>;
  condicional: Set<string>;
  sino: Set<string>;
  llamada: Set<string>;
  repeticion: Set<string>;
  subInicio: Set<string>;
  subFin: Set<string>;
  mientras: Set<string>;
  hacer: Set<string>;
  fin: Set<string>;
  sinSimular: Set<string>;
  /** Palabras que inician una sentencia aunque no vayan al principio del bloque (estilo macro, sin delimitadores). */
  inicioSentencia: Set<string>;
  prefijo: string;
  /** Dialecto con macros (Haas): `#[…]`, GOTO calculado, ATAN[a]/[b], THEN con instrucciones. */
  macros: boolean;
  /** Dialecto con `,R` y `,C` de esquina (Haas). */
  esquinas: boolean;
  alias: NonNullable<SintaxisDialecto['macros']>['alias'];
}

function configurar(s: SintaxisDialecto): Config {
  const conjunto = (valor: string[] | undefined, defecto: string[]): Set<string> =>
    new Set((valor ?? defecto).map((k) => k.toUpperCase()));
  const p = s.sentencias ?? {};
  const mientras = conjunto(p.mientras, []);
  const hacer = conjunto(p.hacer, []);
  const fin = conjunto(p.fin, []);
  const sinSimular = conjunto(p.sinSimular, []);
  const salto = conjunto(p.salto, ['GOTO']);
  const condicional = conjunto(p.condicional, ['IF']);
  return {
    delim: s.delimitadorSentencia,
    salto,
    condicional,
    sino: conjunto(p.sino, ['ELSE']),
    llamada: conjunto(p.llamada, ['CALL', 'PCALL']),
    repeticion: conjunto(p.repeticion, ['RPT']),
    subInicio: conjunto(p.subInicio, ['SUB']),
    subFin: conjunto(p.subFin, ['RET']),
    mientras, hacer, fin, sinSimular,
    inicioSentencia: new Set([...salto, ...condicional, ...mientras, ...hacer, ...fin, ...sinSimular]),
    prefijo: (s.prefijoParametro ?? 'P').toUpperCase(),
    macros: s.macros !== undefined,
    esquinas: s.esquinasConComa === true,
    alias: s.macros?.alias,
  };
}

/** Contexto de una línea: texto original, número y configuración. */
interface Ctx { linea: string; numLinea: number; cfg: Config }

class Cursor {
  constructor(readonly toks: Token[], public pos = 0) {}
  get fin(): boolean { return this.pos >= this.toks.length; }
  peek(desp = 0): Token | undefined { return this.toks[this.pos + desp]; }
  sig(): Token { return this.toks[this.pos++]; }
}

const esAbre = (t: Token | undefined): boolean => !!t && (t.tipo === 'parenAbre' || (t.tipo === 'desconocido' && t.texto === '['));
const esCierra = (t: Token | undefined): boolean => !!t && (t.tipo === 'parenCierra' || (t.tipo === 'desconocido' && t.texto === ']'));
const esOperador = (t: Token | undefined, texto: string): boolean => !!t && t.tipo === 'operador' && t.texto === texto;
const esPalabra = (t: Token | undefined, texto: string): boolean => !!t && t.tipo === 'palabraClave' && t.texto === texto;
const esEntero = (t: Token | undefined): boolean => !!t && t.tipo === 'numero' && /^\d+$/.test(t.texto);

function rangoFinLinea(ctx: Ctx): Rango {
  return { linea: ctx.numLinea, colIni: ctx.linea.length, colFin: ctx.linea.length };
}
const rangoDe = (t: Token | undefined, ctx: Ctx): Rango => (t ? t.rango : rangoFinLinea(ctx));

function infoOperador(t: Token | undefined): InfoOperador | undefined {
  if (!t) return undefined;
  if (t.tipo === 'operador') return OPERADORES_SIMBOLO[t.texto];
  if (t.tipo === 'palabraClave') return OPERADORES_PALABRA[t.texto];
  return undefined;
}

/** Analizador de expresiones sobre un cursor de tokens. */
class AnalizadorExpresion {
  /** `alto`: estamos en una sentencia de alto nivel, donde una letra sola es un parámetro local (A-Z). */
  constructor(private c: Cursor, private ctx: Ctx, private alto: boolean) {}

  /** Expresión completa (nivel más bajo de prioridad). */
  expresion(): Expresion {
    return this.binario(0);
  }

  private binario(nivel: number): Expresion {
    if (nivel > NIVEL_MAX) return this.unario();
    let izq = this.binario(nivel + 1);
    for (;;) {
      const t = this.c.peek();
      if (nivel === 3 && t?.tipo === 'numero' && /^[+-]/.test(t.texto)) {
        // El lexer unió el signo al número porque el operando anterior no era un valor
        // (p. ej. una variable del sistema: `POSX-5`). Se separa: es una suma o una resta.
        const op: OperadorBinario = t.texto[0] === '-' ? '-' : '+';
        this.c.toks[this.c.pos] = {
          ...t, texto: t.texto.slice(1), rango: { ...t.rango, colIni: t.rango.colIni + 1 },
        };
        izq = { tipo: 'binaria', op, izq, der: this.binario(4) };
        continue;
      }
      const info = infoOperador(t);
      if (!info || info.nivel !== nivel) return izq;
      this.c.sig();
      izq = { tipo: 'binaria', op: info.op, izq, der: this.binario(nivel + 1) };
    }
  }

  /** Prefijos (menos, NOT, funciones): se aplican al operando siguiente, de derecha a izquierda. */
  private unario(): Expresion {
    const t = this.c.peek();
    if (!t) throw new ErrorAnalisis('Falta un operando en la expresión.', rangoFinLinea(this.ctx));
    if (esOperador(t, '-')) {
      this.c.sig();
      return { tipo: 'unaria', op: '-', arg: this.unario() };
    }
    if (esOperador(t, '+')) {
      this.c.sig();
      return this.unario();
    }
    if (esPalabra(t, 'NOT')) {
      this.c.sig();
      return { tipo: 'unaria', op: 'NOT', arg: this.unario() };
    }
    if (t.tipo === 'palabraClave' && FUNCIONES.has(t.texto)) {
      this.c.sig();
      const args = esAbre(this.c.peek()) ? this.listaArgumentos() : [this.unario()];
      // Haas: `ATAN[a]/[b]` es la forma de dos argumentos de FANUC (fresa, pág. 331: «Igual que FANUC ATAN[ ]/[1]»).
      if (this.ctx.cfg.macros && t.texto === 'ATAN' && esOperador(this.c.peek(), '/') && esAbre(this.c.peek(1))) {
        this.c.sig();
        args.push(...this.listaArgumentos());
      }
      return { tipo: 'funcion', nombre: t.texto, args };
    }
    return this.primario();
  }

  /** `( e1, e2, … )` o `[ … ]`. */
  private listaArgumentos(): Expresion[] {
    const abre = this.c.sig();
    const args: Expresion[] = [];
    if (esCierra(this.c.peek())) {
      this.c.sig();
      return args;
    }
    for (;;) {
      args.push(this.expresion());
      const t = this.c.peek();
      if (t?.tipo === 'coma') { this.c.sig(); continue; }
      if (esCierra(t)) { this.c.sig(); return args; }
      throw new ErrorAnalisis(`Falta cerrar «${abre.texto}».`, abre.rango);
    }
  }

  private primario(): Expresion {
    const t = this.c.peek();
    if (!t) throw new ErrorAnalisis('Falta un operando en la expresión.', rangoFinLinea(this.ctx));
    switch (t.tipo) {
      case 'numero': {
        this.c.sig();
        const valor = Number(t.texto);
        if (Number.isNaN(valor)) throw new ErrorAnalisis(`Número no válido «${t.texto}».`, t.rango);
        return { tipo: 'numero', valor };
      }
      case 'parametro': {
        this.c.sig();
        // `#[expresión]`: referencia indirecta (Haas, fresa pág. 329); es una función del evaluador.
        if (this.ctx.cfg.macros && t.texto === this.ctx.cfg.prefijo) {
          if (!esAbre(this.c.peek())) throw new ErrorAnalisis(`Tras «${t.texto}» falta el número de variable o una expresión entre corchetes.`, t.rango);
          return { tipo: 'funcion', nombre: t.texto, args: [this.primario()] };
        }
        return { tipo: 'parametro', nombre: normalizarParametro(t.texto, this.ctx.cfg) };
      }
      case 'letra':
        if (!this.alto) break;
        this.c.sig();
        if (esAbre(this.c.peek())) {
          throw new ErrorAnalisis(
            `El parámetro indirecto «${t.texto}(…)» no está soportado.`,
            { ...t.rango, colFin: this.c.peek()!.rango.colFin },
          );
        }
        return { tipo: 'parametro', nombre: t.texto };
      case 'palabraClave': {
        if (OPERADORES_PALABRA[t.texto]) break;
        // Variable del sistema o constante (POSX, PI, ORGX 55…): se representa como función
        // con un índice opcional, que debe ir pegado (número sin signo o grupo).
        this.c.sig();
        const sig = this.c.peek();
        const args: Expresion[] = [];
        if ((sig?.tipo === 'numero' && /^\d/.test(sig.texto)) || esAbre(sig)) args.push(this.primario());
        return { tipo: 'funcion', nombre: t.texto, args };
      }
      default:
        if (esAbre(t)) {
          this.c.sig();
          const dentro = this.expresion();
          if (!esCierra(this.c.peek())) throw new ErrorAnalisis(`Falta cerrar «${t.texto}».`, t.rango);
          this.c.sig();
          return this.ctx.cfg.macros && dentro.tipo === 'binaria' ? { ...dentro, entreCorchetes: true } : dentro;
        }
    }
    throw new ErrorAnalisis(`Se esperaba un operando y aparece «${t.texto}».`, t.rango);
  }

  /**
   * Valor de una palabra ISO: número, parámetro (con signo opcional) o grupo
   * `[expresión]`. Devuelve `undefined` si no hay valor.
   */
  valorIso(sintaxisAbre: string | undefined): Expresion | undefined {
    const t = this.c.peek();
    if (!t) return undefined;
    if (t.tipo === 'numero' || t.tipo === 'parametro') return this.primario();
    if (esOperador(t, '-')) {
      this.c.sig();
      const arg = this.valorIso(sintaxisAbre);
      if (!arg) throw new ErrorAnalisis('Falta el valor tras el signo.', t.rango);
      return { tipo: 'unaria', op: '-', arg };
    }
    if (esOperador(t, '+')) {
      this.c.sig();
      const arg = this.valorIso(sintaxisAbre);
      if (!arg) throw new ErrorAnalisis('Falta el valor tras el signo.', t.rango);
      return arg;
    }
    // Un grupo que abre con el delimitador de las sentencias de alto nivel no es un valor.
    if (esAbre(t) && t.texto !== sintaxisAbre) return this.primario();
    return undefined;
  }
}

/** Número heredado → NGC (Haas: `#100` es `#10100`, fresa pág. 308). Sin alias, el nombre no cambia. */
function normalizarParametro(nombre: string, cfg: Config): string {
  if (!cfg.alias || !nombre.startsWith(cfg.prefijo)) return nombre;
  const resto = nombre.slice(cfg.prefijo.length);
  if (!/^\d+$/.test(resto)) return nombre;
  const n = Number(resto);
  const a = cfg.alias.find((x) => n >= x.desde && n <= x.hasta);
  return a ? `${cfg.prefijo}${n + a.suma}` : nombre;
}

/** Texto original que cubren los tokens `desde`…`hasta` (ambos incluidos). */
function textoDe(toks: Token[], ctx: Ctx): string {
  if (toks.length === 0) return '';
  return ctx.linea.slice(toks[0].rango.colIni, toks[toks.length - 1].rango.colFin);
}

/** Etiqueta literal: `N22` o `22` (sin consumir si no lo es). Devuelve `N22`. */
function etiquetaLiteral(c: Cursor): string | undefined {
  const t = c.peek();
  if (t?.tipo === 'letra' && t.texto === 'N' && esEntero(c.peek(1))) {
    c.pos += 2;
    return `N${Number(c.toks[c.pos - 1].texto)}`;
  }
  if (esEntero(t)) {
    c.pos += 1;
    return `N${Number(t!.texto)}`;
  }
  return undefined;
}

/** Posición del primer token ELSE (nivel 0) a partir de `desde`, o el final. */
function posicionSino(c: Cursor, ctx: Ctx, desde: number): number {
  let prof = 0;
  for (let i = desde; i < c.toks.length; i++) {
    const t = c.toks[i];
    if (esAbre(t)) prof++;
    else if (esCierra(t)) prof--;
    else if (prof === 0 && t.tipo === 'palabraClave' && ctx.cfg.sino.has(t.texto)) return i;
  }
  return c.toks.length;
}

/** Analiza una sentencia de alto nivel (el contenido ya sin delimitadores). */
function analizarSentencia(toks: Token[], ctx: Ctx): Sentencia {
  if (toks.length === 0) throw new ErrorAnalisis('Sentencia vacía.', rangoFinLinea(ctx));
  const c = new Cursor(toks);
  const s = analizarAccion(c, ctx, false);
  if (!c.fin) {
    const t = c.peek()!;
    throw new ErrorAnalisis(`Sobra «${t.texto}» al final de la sentencia.`, t.rango);
  }
  return s;
}

/**
 * Índice de un bucle: `DO1`, `END2`… Con `palabras` se espera además la palabra DO antes del número.
 * Va de 1 a 3 (fresa, pág. 340). `WH [#1] D01` (cero en vez de la letra O) es el error que advierte la pág. 342.
 */
function indiceBucle(c: Cursor, ctx: Ctx, nombre: string, palabras: Set<string> | undefined): number {
  if (palabras) {
    const d = c.peek();
    if (!(d?.tipo === 'palabraClave' && palabras.has(d.texto))) {
      const pista = d?.tipo === 'letra' && d.texto === 'D' ? ' (¿has escrito D01 con un cero en vez de la letra O de DO1?)' : '';
      throw new ErrorAnalisis(`Tras la condición falta ${nombre}n: WHILE [cond] DO1${pista}.`, rangoDe(d, ctx));
    }
    c.sig();
  }
  const n = c.peek();
  if (!esEntero(n) || Number(n!.texto) < 1 || Number(n!.texto) > 3) {
    throw new ErrorAnalisis(`${nombre} lleva un índice de 1 a 3 (por ejemplo ${nombre}1).`, rangoDe(n, ctx));
  }
  c.sig();
  return Number(n!.texto);
}

/** Una sentencia (o acción de un IF) a partir de la posición del cursor. */
function analizarAccion(c: Cursor, ctx: Ctx, dentroDeIf: boolean): Sentencia {
  const cfg = ctx.cfg;
  const t = c.peek();
  if (!t) throw new ErrorAnalisis('Falta la acción de la sentencia.', rangoFinLinea(ctx));
  const nuevaExpr = (cur: Cursor): AnalizadorExpresion => new AnalizadorExpresion(cur, ctx, true);

  /** Consume hasta el ELSE (o el final) y devuelve «otra» (reconocida, no simulada). */
  const inicio = c.pos;
  const otra = (clave: string): Sentencia => {
    c.pos = dentroDeIf ? posicionSino(c, ctx, c.pos) : c.toks.length;
    return { tipo: 'otra', palabraClave: clave, texto: textoDe(c.toks.slice(inicio, c.pos), ctx) };
  };

  if (t.tipo === 'palabraClave') {
    const k = t.texto;
    if (cfg.salto.has(k)) {
      c.sig();
      const destino = etiquetaLiteral(c);
      if (destino === undefined) {
        // Haas: GOTO#n y GOTO[expresión] calculan el bloque y lo redondean (fresa, págs. 337-338).
        const sig = c.peek();
        if (cfg.macros && sig && (sig.tipo === 'parametro' || esAbre(sig))) return { tipo: 'salto', destino: '', destinoExpr: nuevaExpr(c).expresion() };
        return otra(k);
      }
      return { tipo: 'salto', destino };
    }
    if (cfg.condicional.has(k)) {
      if (dentroDeIf) throw new ErrorAnalisis('No se permite un IF dentro de un IF.', t.rango);
      c.sig();
      const condicion = nuevaExpr(c).expresion();
      const conThen = esPalabra(c.peek(), 'THEN');
      if (conThen) c.sig();
      // Haas: `IF [cond] THEN G01 X#24` ejecuta cualquier instrucción (fresa pág. 340); solo se simulan las asignaciones.
      if (cfg.macros && conThen && c.peek()?.tipo === 'letra') {
        const resto = otra(k);
        return { tipo: 'condicional', condicion, entonces: { tipo: 'otra', palabraClave: 'THEN', texto: resto.tipo === 'otra' ? resto.texto : '' } };
      }
      const entonces = analizarAccion(c, ctx, true);
      let sino: Sentencia | undefined;
      const s = c.peek();
      if (s?.tipo === 'palabraClave' && cfg.sino.has(s.texto)) {
        c.sig();
        sino = analizarAccion(c, ctx, true);
      }
      if (entonces.tipo === 'salto' && !entonces.condicion && !sino) {
        return { tipo: 'salto', destino: entonces.destino, condicion };
      }
      return { tipo: 'condicional', condicion, entonces, ...(sino ? { sino } : {}) };
    }
    if (cfg.sinSimular.has(k)) return otra(k);
    if (cfg.mientras.has(k)) {
      c.sig();
      // Los corchetes de la condición son obligatorios (fresa, pág. 340).
      if (!esAbre(c.peek())) throw new ErrorAnalisis(`La condición de ${k} va entre corchetes: ${k} [#1 LT 5] DO1.`, rangoDe(c.peek() ?? t, ctx));
      const condicion = nuevaExpr(c).expresion();
      return { tipo: 'mientras', condicion, n: indiceBucle(c, ctx, 'DO', cfg.hacer) };
    }
    if (cfg.hacer.has(k)) {
      c.sig();
      return { tipo: 'mientras', n: indiceBucle(c, ctx, k, undefined) };
    }
    if (cfg.fin.has(k)) {
      c.sig();
      return { tipo: 'finBucle', n: indiceBucle(c, ctx, k, undefined) };
    }
    if (cfg.llamada.has(k)) {
      c.sig();
      const destExpr = nuevaExpr(c).expresion();
      if (destExpr.tipo !== 'numero') return otra(k);
      const argumentos: Record<string, Expresion> = {};
      while (c.peek()?.tipo === 'coma') {
        c.sig();
        const a = c.peek();
        const sigue = c.peek(1);
        let clave: string;
        if ((a?.tipo === 'parametro' || a?.tipo === 'letra') && esOperador(sigue, '=')) {
          clave = a.texto;
          c.pos += 2;
        } else if (a?.tipo === 'letra') {
          clave = a.texto;
          c.pos += 1;
        } else {
          throw new ErrorAnalisis('Argumento de llamada no válido: se esperaba «P10=20» o «A3».', rangoDe(a, ctx));
        }
        argumentos[clave] = nuevaExpr(c).expresion();
      }
      return { tipo: 'llamada', destino: String(destExpr.valor), argumentos, palabraClave: k };
    }
    if (cfg.repeticion.has(k)) {
      c.sig();
      const desde = etiquetaLiteral(c);
      if (desde === undefined || c.peek()?.tipo !== 'coma') return otra(k);
      c.sig();
      const hasta = etiquetaLiteral(c);
      if (hasta === undefined) return otra(k);
      // El número de repeticiones va al final del bloque (`N3`); lo completa el analizador de bloques.
      return { tipo: 'repeticion', desde, hasta, veces: { tipo: 'numero', valor: 1 } };
    }
    if (cfg.subInicio.has(k)) {
      if (dentroDeIf) throw new ErrorAnalisis('No se permite un SUB dentro de un IF.', t.rango);
      c.sig();
      const e = nuevaExpr(c).expresion();
      if (e.tipo !== 'numero') return otra(k);
      return { tipo: 'subInicio', nombre: String(e.valor) };
    }
    if (cfg.subFin.has(k)) {
      c.sig();
      return { tipo: 'subFin' };
    }
    // Otra palabra clave: si hay un `=` es una asignación a una variable del sistema (`TIMER = 5`);
    // si no, es una sentencia reconocida que no se simula (MSG, ESBLK…).
    const fin = dentroDeIf ? posicionSino(c, ctx, c.pos) : c.toks.length;
    const hayIgual = c.toks.slice(c.pos, fin).some((x) => esOperador(x, '='));
    if (!hayIgual) {
      c.sig();
      return otra(k);
    }
  }
  return analizarAsignaciones(c, ctx, dentroDeIf);
}

/** Una o varias asignaciones separadas por comas (hasta el ELSE o el final). */
function analizarAsignaciones(c: Cursor, ctx: Ctx, dentroDeIf: boolean): Sentencia {
  const fin = dentroDeIf ? posicionSino(c, ctx, c.pos) : c.toks.length;
  const toks = c.toks.slice(c.pos, fin);
  c.pos = fin;

  // Segmentos separados por comas de nivel 0.
  const segmentos: Token[][] = [[]];
  let prof = 0;
  for (const t of toks) {
    if (esAbre(t)) prof++;
    else if (esCierra(t)) prof--;
    if (t.tipo === 'coma' && prof === 0) segmentos.push([]);
    else segmentos[segmentos.length - 1].push(t);
  }

  const sentencias = segmentos.map((seg): Sentencia => {
    if (seg.length === 0) throw new ErrorAnalisis('Asignación vacía.', rangoDe(toks[0], ctx));
    let nivel = 0;
    let igual = -1;
    for (let i = 0; i < seg.length; i++) {
      if (esAbre(seg[i])) nivel++;
      else if (esCierra(seg[i])) nivel--;
      else if (nivel === 0 && esOperador(seg[i], '=')) { igual = i; break; }
    }
    let destinoToks: Token[];
    let valorToks: Token[];
    if (igual >= 0) {
      destinoToks = seg.slice(0, igual);
      valorToks = seg.slice(igual + 1);
      if (destinoToks.length === 0) throw new ErrorAnalisis('Falta el destino de la asignación.', seg[igual].rango);
    } else if (seg[0].tipo === 'letra' && seg.length > 1) {
      // Abreviatura de parámetro local: (A13.7) equivale a (A=13.7).
      destinoToks = [seg[0]];
      valorToks = seg.slice(1);
    } else {
      throw new ErrorAnalisis(`Sentencia no reconocida «${textoDe(seg, ctx)}».`, rangoDe(seg[0], ctx));
    }
    if (valorToks.length === 0) throw new ErrorAnalisis('Falta el valor de la asignación.', seg[seg.length - 1].rango);
    const cur = new Cursor(valorToks);
    const valor = new AnalizadorExpresion(cur, ctx, true).expresion();
    if (!cur.fin) {
      const x = cur.peek()!;
      throw new ErrorAnalisis(`Sobra «${x.texto}» en la expresión.`, x.rango);
    }
    // `#[expresión] = …`: el destino se calcula al ejecutar (Haas, fresa pág. 329).
    if (ctx.cfg.macros && destinoToks[0].tipo === 'parametro' && destinoToks[0].texto === ctx.cfg.prefijo) {
      const cd = new Cursor(destinoToks.slice(1));
      if (!esAbre(cd.peek())) throw new ErrorAnalisis('Tras «#» falta el número de variable o una expresión entre corchetes.', destinoToks[0].rango);
      const destinoIndirecto = new AnalizadorExpresion(cd, ctx, true).expresion();
      if (!cd.fin) throw new ErrorAnalisis(`Sobra «${cd.peek()!.texto}» en el destino de la asignación.`, cd.peek()!.rango);
      return { tipo: 'asignacion', destino: textoDe(destinoToks, ctx).toUpperCase(), valor, destinoIndirecto };
    }
    return { tipo: 'asignacion', destino: normalizarParametro(destinoToks.map((x) => x.texto).join(''), ctx.cfg), valor };
  });
  return sentencias.length === 1 ? sentencias[0] : { tipo: 'secuencia', sentencias };
}

/** Analiza una línea ya tokenizada y devuelve su bloque. */
function analizarBloque(todos: Token[], texto: string, numLinea: number, indice: number, cfg: Config): Bloque {
  const ctx: Ctx = { linea: texto, numLinea, cfg };
  const errores: ErrorSintaxis[] = [];
  const palabras: Palabra[] = [];
  const bloque: Bloque = { indice, linea: numLinea, borrable: false, palabras, errores, texto };
  const error = (e: unknown, respaldo: Rango): void => {
    if (e instanceof ErrorAnalisis) {
      errores.push({ mensaje: e.message, rango: e.rango, ...(e.sugerencia ? { sugerencia: e.sugerencia } : {}) });
    } else {
      errores.push({ mensaje: 'Error interno al analizar el bloque.', rango: respaldo });
    }
  };

  // Los comentarios se separan del resto, estén donde estén.
  const comentarios = todos.filter((t) => t.tipo === 'comentario');
  if (comentarios.length > 0) bloque.comentario = comentarios.map((t) => t.texto).join(' ');
  let toks = todos.filter((t) => t.tipo !== 'comentario');
  // Fin de bloque (Haas, «;»): termina el bloque. Más bloques en la misma línea no se admiten (un bloque por línea).
  const iFin = toks.findIndex((t) => t.tipo === 'finBloque');
  if (iFin >= 0) {
    const resto = toks.slice(iFin + 1).filter((t) => t.tipo !== 'finBloque');
    if (resto.length > 0) {
      errores.push({
        mensaje: `Hay más de un bloque en la línea: tras el fin de bloque «${toks[iFin].texto}» sigue «${textoDe(resto, ctx)}».`,
        rango: { linea: numLinea, colIni: resto[0].rango.colIni, colFin: resto[resto.length - 1].rango.colFin },
        sugerencia: 'Escribe cada bloque en su propia línea.',
      });
    }
    toks = toks.slice(0, iFin);
  }
  const c = new Cursor(toks);

  // --- Cabecera de bloque: condiciones de salto y número N (manual 8055T, pág. 246). ---
  if (c.peek()?.tipo === 'borrado') {
    bloque.borrable = true;
    c.sig();
    for (;;) {
      const t = c.peek();
      const previo = c.toks[c.pos - 1];
      if (t?.tipo === 'numero' && /^[1-3]$/.test(t.texto) && t.rango.colIni === previo.rango.colFin) c.sig();
      else if (esOperador(t, '/')) c.sig();
      else break;
    }
  }
  const n = c.peek();
  if (n?.tipo === 'letra' && n.texto === 'N') {
    if (esEntero(c.peek(1))) {
      bloque.numeroN = Number(c.peek(1)!.texto);
      bloque.etiqueta = `N${bloque.numeroN}`;
      c.pos += 2;
    } else {
      errores.push({ mensaje: 'Falta el número tras la «N» de etiqueta.', rango: n.rango });
      c.sig();
    }
  }

  const abreDelim = cfg.delim?.abre;
  /** Analiza una sentencia con el contenido `dentro`; solo una por bloque. */
  const poner = (dentro: Token[], rangoInicio: Rango): void => {
    try {
      const s = analizarSentencia(dentro, ctx);
      if (bloque.sentencia) throw new ErrorAnalisis('Solo se admite una sentencia de alto nivel por bloque.', rangoInicio);
      bloque.sentencia = s;
    } catch (e) {
      error(e, rangoInicio);
    }
  };

  // --- Sentencia de alto nivel sin delimitadores (estilo macro): ocupa el resto de la línea. ---
  if (!cfg.delim) {
    const t = c.peek();
    const esSentencia = t?.tipo === 'palabraClave' || t?.tipo === 'parametro';
    if (t && esSentencia) {
      poner(c.toks.slice(c.pos), t.rango);
      c.pos = c.toks.length;
    }
  }

  // --- Palabras ISO y sentencias delimitadas. ---
  while (!c.fin) {
    const t = c.peek()!;
    const inicio = c.pos;
    try {
      if (abreDelim !== undefined && t.texto === abreDelim && esAbre(t)) {
        c.sig();
        let prof = 1;
        let cierre = -1;
        for (let i = c.pos; i < c.toks.length; i++) {
          if (esAbre(c.toks[i])) prof++;
          else if (esCierra(c.toks[i]) && --prof === 0) { cierre = i; break; }
        }
        if (cierre < 0) {
          errores.push({ mensaje: `Falta cerrar «${cfg.delim!.cierra}».`, rango: t.rango });
          poner(c.toks.slice(c.pos), t.rango);
          c.pos = c.toks.length;
        } else {
          poner(c.toks.slice(c.pos, cierre), { ...t.rango, colFin: c.toks[cierre].rango.colFin });
          c.pos = cierre + 1;
        }
        continue;
      }
      // Estilo macro: una palabra de sentencia (GOTO, IF, WHILE…) tras otras palabras del bloque
      // abre la sentencia, que ocupa el resto (Haas: «G01 X5 GOTO10», fresa pág. 337).
      if (!cfg.delim && t.tipo === 'palabraClave' && cfg.inicioSentencia.has(t.texto)) {
        poner(c.toks.slice(c.pos), t.rango);
        c.pos = c.toks.length;
        continue;
      }
      // Haas: «,R» (redondeo) y «,C» (chaflán) de esquina entre dos movimientos lineales (torno pág. 356, fresa pág. 357).
      if (cfg.esquinas && t.tipo === 'coma') {
        const l = c.peek(1);
        if (l?.tipo === 'letra' && (l.texto === 'R' || l.texto === 'C') && l.rango.colIni === t.rango.colFin) {
          c.pos += 2;
          const valor = new AnalizadorExpresion(c, ctx, false).valorIso(abreDelim) ?? { tipo: 'numero', valor: 0 };
          const rango = { linea: numLinea, colIni: t.rango.colIni, colFin: c.toks[c.pos - 1].rango.colFin };
          palabras.push({ letra: `,${l.texto}`, valor, texto: texto.slice(rango.colIni, rango.colFin).toUpperCase(), rango });
          continue;
        }
      }
      if (t.tipo === 'letra') {
        c.sig();
        const expr = new AnalizadorExpresion(c, ctx, false);
        let valor = expr.valorIso(abreDelim);
        let fin = c.toks[c.pos - 1];
        let textoPalabra: string | undefined;
        // Coma decimal (X10,5): se avisa con la forma correcta y se recupera el valor.
        const vTok = c.toks[c.pos - 1];
        const coma = c.peek();
        const dec = c.peek(1);
        if (
          valor?.tipo === 'numero' && vTok.tipo === 'numero' && coma?.tipo === 'coma' && coma.rango.colIni === vTok.rango.colFin &&
          dec?.tipo === 'numero' && /^\d+$/.test(dec.texto) && dec.rango.colIni === coma.rango.colFin
        ) {
          const rango = { linea: numLinea, colIni: t.rango.colIni, colFin: dec.rango.colFin };
          const sugerida = `${t.texto}${vTok.texto}.${dec.texto}`;
          errores.push({
            mensaje: `Coma decimal en «${texto.slice(rango.colIni, rango.colFin)}»: el separador decimal es el punto.`,
            rango,
            sugerencia: sugerida,
          });
          valor = { tipo: 'numero', valor: Number(`${vTok.texto}.${dec.texto}`) };
          c.pos += 2;
          fin = dec;
          textoPalabra = sugerida;
        }
        if (!valor) valor = { tipo: 'numero', valor: 0 }; // valor omitido = 0 (manual 8055T, pág. 245)
        const rango = { linea: numLinea, colIni: t.rango.colIni, colFin: fin.rango.colFin };
        palabras.push({ letra: t.texto, valor, texto: textoPalabra ?? texto.slice(rango.colIni, rango.colFin).toUpperCase(), rango });
        continue;
      }
      if (t.tipo === 'palabraClave') {
        throw new ErrorAnalisis(`La palabra clave «${t.texto}» no se espera aquí.`, t.rango);
      }
      c.sig();
      throw new ErrorAnalisis(
        t.tipo === 'numero' ? `El número «${t.texto}» no lleva letra delante.` : `Carácter o elemento no reconocido «${t.texto}».`,
        t.rango,
      );
    } catch (e) {
      error(e, t.rango);
      if (c.pos <= inicio) c.pos = inicio + 1;
      // Recuperación: salta hasta la siguiente letra, donde empezará otra palabra.
      if (t.tipo === 'letra') while (!c.fin && c.peek()!.tipo !== 'letra') c.sig();
    }
  }

  // El número de repeticiones de un RPT va al final del bloque (`N3`, manual 8055T, pág. 476).
  if (bloque.sentencia?.tipo === 'repeticion') {
    const i = palabras.map((p) => p.letra).lastIndexOf('N');
    if (i >= 0) {
      bloque.sentencia = { ...bloque.sentencia, veces: palabras[i].valor };
      palabras.splice(i, 1);
    }
  }
  return bloque;
}

/**
 * Analiza el texto de un programa. No lanza nunca: los problemas se devuelven
 * como `errores` de cada bloque. Las líneas vacías no generan bloque; las que
 * solo tienen comentario sí (sin palabras). La línea de cabecera (`%…`) no es bloque.
 */
export function analizar(fuente: string, sintaxis: SintaxisDialecto): Programa {
  const programa: Programa = {
    bloques: [], etiquetas: new Map(), subrutinas: new Map(), cierresBucle: new Map(), aperturasBucle: new Map(),
  };
  const lineas = fuente.split(/\r\n|\r|\n/);
  const tokens = tokenizar(fuente, sintaxis);
  const cfg = configurar(sintaxis);

  let cabecera: RegExp | undefined;
  if (sintaxis.cabecera) {
    try {
      cabecera = new RegExp(sintaxis.cabecera);
    } catch {
      cabecera = undefined;
    }
  }

  const letraPrograma = sintaxis.numeroPrograma?.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const numeroPrograma = letraPrograma ? new RegExp(`^${letraPrograma}(\\d+)(?!\\d)`, 'i') : undefined;

  lineas.forEach((texto, i) => {
    const recortado = texto.trim();
    if (recortado === '') return;
    if (cabecera && recortado.startsWith('%') && cabecera.test(recortado)) {
      if (!programa.cabecera) programa.cabecera = { texto: recortado, linea: i + 1 };
      return; // las siguientes (p. ej. el `%` final de Haas) se ignoran
    }
    // Número de programa (Haas: «O40001 (nombre)», fresa pág. 236): como la cabecera, no es un bloque.
    if (numeroPrograma && !programa.numeroPrograma && programa.bloques.length === 0) {
      const m = numeroPrograma.exec(recortado);
      if (m) {
        programa.numeroPrograma = { numero: Number(m[1]), linea: i + 1 };
        return;
      }
    }
    const indice = programa.bloques.length;
    let bloque: Bloque;
    try {
      bloque = analizarBloque(tokens[i], texto, i + 1, indice, cfg);
    } catch {
      bloque = {
        indice, linea: i + 1, borrable: false, palabras: [], texto,
        errores: [{ mensaje: 'Error interno al analizar el bloque.', rango: { linea: i + 1, colIni: 0, colFin: texto.length } }],
      };
    }
    programa.bloques.push(bloque);
  });

  for (const b of programa.bloques) {
    if (b.etiqueta && !programa.etiquetas.has(b.etiqueta)) programa.etiquetas.set(b.etiqueta, b.indice);
    const s = b.sentencia;
    if (s?.tipo === 'subInicio' && !programa.subrutinas.has(s.nombre)) programa.subrutinas.set(s.nombre, b.indice);
  }
  emparejarBucles(programa);
  return programa;
}

/**
 * Empareja cada `WHILE … DOn` (o `DOn`) con su `ENDn`: «La parte DOn-ENDn de la instrucción es un
 * par coincidente» (fresa, pág. 340). Dos bucles seguidos pueden usar el mismo índice. Los que
 * quedan sueltos se señalan como error en su bloque.
 */
function emparejarBucles(programa: Programa): void {
  const abiertos: { n: number; indice: number }[] = [];
  const error = (b: Bloque, mensaje: string): void => {
    b.errores.push({ mensaje, rango: { linea: b.linea, colIni: 0, colFin: Math.max(1, b.texto.length) } });
  };
  for (const b of programa.bloques) {
    const s = b.sentencia;
    if (s?.tipo === 'mientras') {
      abiertos.push({ n: s.n, indice: b.indice });
    } else if (s?.tipo === 'finBucle') {
      let k = abiertos.length - 1;
      while (k >= 0 && abiertos[k].n !== s.n) k--;
      if (k < 0) {
        error(b, `END${s.n} no tiene su DO${s.n} delante.`);
        continue;
      }
      // Los bucles abiertos dentro de este se quedan sin cerrar.
      for (const sinCerrar of abiertos.splice(k + 1)) error(programa.bloques[sinCerrar.indice], `Falta el END${sinCerrar.n} de este bucle.`);
      const abre = abiertos.pop()!;
      programa.cierresBucle.set(abre.indice, b.indice);
      programa.aperturasBucle.set(b.indice, abre.indice);
    }
  }
  for (const a of abiertos) error(programa.bloques[a.indice], `Falta el END${a.n} de este bucle.`);
}
