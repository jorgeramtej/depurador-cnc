import { describe, it, expect } from 'vitest';
import { evaluar, evaluarCondicion } from '../../src/nucleo/evaluador';
import type { Expresion, OperadorBinario } from '../../src/nucleo/ast';

const num = (valor: number): Expresion => ({ tipo: 'numero', valor });
const par = (nombre: string): Expresion => ({ tipo: 'parametro', nombre });
const bin = (op: OperadorBinario, izq: Expresion, der: Expresion): Expresion => ({ tipo: 'binaria', op, izq, der });
const fn = (nombre: string, ...args: Expresion[]): Expresion => ({ tipo: 'funcion', nombre, args });
const sinParametros = new Map<string, number>();
const ev = (e: Expresion, p: ReadonlyMap<string, number> = sinParametros) => evaluar(e, p);
const valor = (e: Expresion): number => {
  const r = ev(e);
  if (!r.ok) throw new Error(`error ${r.motivo}`);
  return r.valor;
};
const noSoportada = { ok: false, motivo: 'funcionNoSoportada' };

describe('evaluar: aritmética (manual 8055T, pág. 469)', () => {
  it('2+3*4 = 14', () => {
    expect(ev(bin('+', num(2), bin('*', num(3), num(4))))).toEqual({ ok: true, valor: 14 });
  });
  it('resta, división, menos unario', () => {
    expect(valor(bin('-', num(5), num(2)))).toBe(3);
    expect(valor(bin('/', num(9), num(2)))).toBe(4.5);
    expect(valor({ tipo: 'unaria', op: '-', arg: bin('*', num(2), num(3)) })).toBe(-6);
  });
  it('MOD: 7 MOD 4 = 3; EXP: 2 EXP 3 = 8 (el operador ^ del AST)', () => {
    expect(valor(bin('MOD', num(7), num(4)))).toBe(3);
    expect(valor(bin('^', num(2), num(3)))).toBe(8);
  });
  it('parámetro definido', () => {
    expect(ev(bin('+', par('P1'), num(1)), new Map([['P1', 41]]))).toEqual({ ok: true, valor: 42 });
  });
  it('parámetro sin definir: desconocido con su nombre', () => {
    expect(ev(par('P999'))).toEqual({ ok: false, motivo: 'desconocido', nombre: 'P999' });
  });
  it('división entre 0 (también MOD 0 y 0 EXP negativo)', () => {
    expect(ev(bin('/', num(1), num(0)))).toEqual({ ok: false, motivo: 'division0' });
    expect(ev(bin('MOD', num(1), num(0)))).toEqual({ ok: false, motivo: 'division0' });
    expect(ev(bin('^', num(0), num(-1)))).toEqual({ ok: false, motivo: 'division0' });
  });
  it('el primer error gana y se propaga', () => {
    const e = bin('+', bin('/', num(1), num(0)), par('P5'));
    expect(ev(e)).toEqual({ ok: false, motivo: 'division0' });
    const f = bin('+', par('P5'), bin('/', num(1), num(0)));
    expect(ev(f)).toEqual({ ok: false, motivo: 'desconocido', nombre: 'P5' });
    expect(ev(fn('SIN', par('P7')))).toEqual({ ok: false, motivo: 'desconocido', nombre: 'P7' });
  });
  it('MOD con operandos negativos: el manual no lo define', () => {
    expect(ev(bin('MOD', num(-7), num(4)))).toMatchObject(noSoportada);
    expect(ev(bin('MOD', num(7), num(-4)))).toMatchObject(noSoportada);
  });
  it('potencia no real (base negativa con exponente fraccionario): no soportada', () => {
    expect(ev(bin('^', num(-8), num(0.5)))).toMatchObject(noSoportada);
  });
});

describe('evaluar: funciones trigonométricas en grados (manual 8055T, pág. 470)', () => {
  it('SIN 30 = 0.5, COS 30 = 0.8660, TAN 30 = 0.5773', () => {
    expect(valor(fn('SIN', num(30)))).toBeCloseTo(0.5, 10);
    expect(valor(fn('COS', num(30)))).toBeCloseTo(0.8660254, 6);
    expect(valor(fn('TAN', num(30)))).toBeCloseTo(0.5773503, 6);
  });
  it('ASIN 1 = 90, ACOS 1 = 0, ATAN 1 = 45', () => {
    expect(valor(fn('ASIN', num(1)))).toBeCloseTo(90, 10);
    expect(valor(fn('ACOS', num(1)))).toBeCloseTo(0, 10);
    expect(valor(fn('ATAN', num(1)))).toBeCloseTo(45, 10);
  });
  it('ARG(-1,-2) = 243.4349 (entre 0 y 360, argumentos x,y)', () => {
    expect(valor(fn('ARG', num(-1), num(-2)))).toBeCloseTo(243.4349, 4);
    expect(valor(fn('ARG', num(1), num(1)))).toBeCloseTo(45, 10);
  });
  it('fuera de dominio: no soportadas (el manual no lo define)', () => {
    expect(ev(fn('ASIN', num(2)))).toMatchObject(noSoportada);
    expect(ev(fn('ACOS', num(-2)))).toMatchObject(noSoportada);
    expect(ev(fn('TAN', num(90)))).toMatchObject(noSoportada);
    expect(ev(fn('ARG', num(0), num(0)))).toMatchObject(noSoportada);
  });
  it('número de argumentos incorrecto: no soportada', () => {
    expect(ev(fn('SIN'))).toMatchObject(noSoportada);
    expect(ev(fn('ARG', num(1)))).toMatchObject(noSoportada);
    expect(ev(fn('SIN', num(1), num(2)))).toMatchObject(noSoportada);
  });
});

describe('evaluar: otras funciones (manual 8055T, pág. 470)', () => {
  it('ABS -8 = 8, LOG 100 = 2, SQRT 16 = 4', () => {
    expect(valor(fn('ABS', num(-8)))).toBe(8);
    expect(valor(fn('LOG', num(100)))).toBeCloseTo(2, 12);
    expect(valor(fn('SQRT', num(16)))).toBe(4);
  });
  it('ROUND 5.83 = 6; FIX 5.423 = 5; FUP 7 = 7; FUP 5.423 = 6', () => {
    expect(valor(fn('ROUND', num(5.83)))).toBe(6);
    expect(valor(fn('FIX', num(5.423)))).toBe(5);
    expect(valor(fn('FUP', num(7)))).toBe(7);
    expect(valor(fn('FUP', num(5.423)))).toBe(6);
  });
  it('BCD 234 = 564', () => {
    expect(valor(fn('BCD', num(234)))).toBe(564);
    expect(valor(fn('BCD', num(156)))).toBe(0x156);
  });
  it('casos que el manual no define: no soportados', () => {
    expect(ev(fn('SQRT', num(-1)))).toMatchObject(noSoportada);
    expect(ev(fn('LOG', num(0)))).toMatchObject(noSoportada);
    expect(ev(fn('ROUND', num(2.5)))).toMatchObject(noSoportada);
    expect(ev(fn('FIX', num(-5.4)))).toMatchObject(noSoportada);
    expect(ev(fn('FUP', num(-5.4)))).toMatchObject(noSoportada);
    expect(ev(fn('BCD', num(-1)))).toMatchObject(noSoportada);
    expect(ev(fn('BCD', num(12.5)))).toMatchObject(noSoportada);
    expect(ev(fn('BIN', num(171)))).toMatchObject(noSoportada);
  });
  it('constante PI (pág. 469)', () => {
    expect(valor(fn('PI'))).toBe(Math.PI);
  });
  it('EXP(x) como función no existe en el 8055T; LN tampoco; variables del sistema: no soportadas con su nombre', () => {
    expect(ev(fn('EXP', num(1)))).toEqual({ ok: false, motivo: 'funcionNoSoportada', nombre: 'EXP' });
    expect(ev(fn('LN', num(1)))).toEqual({ ok: false, motivo: 'funcionNoSoportada', nombre: 'LN' });
    expect(ev(fn('POSX'))).toEqual({ ok: false, motivo: 'funcionNoSoportada', nombre: 'POSX' });
  });
});

describe('evaluar: operadores lógicos y binarios (manual 8055T, pág. 469)', () => {
  it('AND, OR, XOR entre números actúan bit a bit en 32 bits', () => {
    expect(valor(bin('AND', num(12), num(10)))).toBe(8);
    expect(valor(bin('OR', num(12), num(10)))).toBe(14);
    expect(valor(bin('XOR', num(12), num(10)))).toBe(6);
    expect(valor(bin('AND', num(0xffffffff), num(0xfffffffe)))).toBe(0xfffffffe);
  });
  it('operandos no enteros o fuera de 32 bits: no soportados', () => {
    expect(ev(bin('AND', num(1.5), num(1)))).toMatchObject(noSoportada);
    expect(ev(bin('OR', num(-1), num(1)))).toMatchObject(noSoportada);
    expect(ev(bin('OR', num(2 ** 32), num(1)))).toMatchObject(noSoportada);
  });
  it('NOT sobre un número: lógico o binario, no lo define el manual', () => {
    expect(ev({ tipo: 'unaria', op: 'NOT', arg: num(1) })).toMatchObject(noSoportada);
  });
  it('el valor numérico de verdadero/falso no lo define el manual: relacionales no soportadas como número', () => {
    expect(ev(bin('EQ', num(1), num(1)))).toMatchObject(noSoportada);
    expect(ev(bin('GT', num(1), num(2)))).toMatchObject(noSoportada);
  });
});

describe('evaluarCondicion: verdadero o falso (manual 8055T, págs. 469 y 472)', () => {
  const cond = (e: Expresion, p: ReadonlyMap<string, number> = sinParametros) => evaluarCondicion(e, p);
  it('relacionales EQ NE GT GE LT LE', () => {
    const p = new Map([['P8', 12.8]]);
    expect(cond(bin('EQ', par('P8'), num(12.8)), p)).toEqual({ ok: true, verdadero: true });
    expect(cond(bin('NE', par('P8'), num(12.8)), p)).toEqual({ ok: true, verdadero: false });
    expect(cond(bin('GT', num(2), num(1)))).toEqual({ ok: true, verdadero: true });
    expect(cond(bin('GE', num(1), num(1)))).toEqual({ ok: true, verdadero: true });
    expect(cond(bin('LT', num(2), num(1)))).toEqual({ ok: true, verdadero: false });
    expect(cond(bin('LE', num(1), num(1)))).toEqual({ ok: true, verdadero: true });
  });
  it('condiciones unidas con AND, OR, XOR y NOT', () => {
    const v = bin('EQ', num(1), num(1));
    const f = bin('EQ', num(1), num(2));
    expect(cond(bin('AND', v, f))).toEqual({ ok: true, verdadero: false });
    expect(cond(bin('OR', v, f))).toEqual({ ok: true, verdadero: true });
    expect(cond(bin('XOR', v, v))).toEqual({ ok: true, verdadero: false });
    expect(cond({ tipo: 'unaria', op: 'NOT', arg: f })).toEqual({ ok: true, verdadero: true });
  });
  it('una expresión aritmética sola no es una condición: no soportada', () => {
    expect(cond(num(1))).toMatchObject(noSoportada);
    expect(cond(bin('AND', bin('EQ', num(1), num(1)), num(1)))).toMatchObject(noSoportada);
  });
  it('los errores de los operandos se propagan', () => {
    expect(cond(bin('GT', par('P9'), num(1)))).toEqual({ ok: false, motivo: 'desconocido', nombre: 'P9' });
    expect(cond(bin('GT', bin('/', num(1), num(0)), num(1)))).toEqual({ ok: false, motivo: 'division0' });
  });
});
