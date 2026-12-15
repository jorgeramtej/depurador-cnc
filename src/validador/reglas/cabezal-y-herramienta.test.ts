import { describe, expect, it } from 'vitest';
import { contexto } from '../../../tests/validador/ayuda';
import { validar } from '../validar';
import { E020 } from './E020-cabezal-parado';
import { E021 } from './E021-cabezal-sin-velocidad';
import { E022 } from './E022-velocidad-constante-sin-limite';
import { E030 } from './E030-sin-herramienta';
import { E031 } from './E031-herramienta-sin-corrector';
import { E032 } from './E032-herramienta-fuera-de-tabla';

const reglas = [E020, E021, E022, E030, E031, E032];

describe('reglas de cabezal y herramienta con programas correctos', () => {
  it('un programa típico de clase no da ninguna de estas reglas (ni, con todas las reglas, ningún diagnóstico)', () => {
    const programa = [
      // Desde la tarea 1.18: comentario, cabecera completa y origen (si no, E102, E100 y E080 lo avisan con razón).
      '; CILINDRADO', 'G90 G71 G95 G40', 'G54', 'G92 S2000', 'G96 S180 M03', 'T1 D1', 'G00 X50 Z5', 'G01 Z-20 F0.2', 'X60', 'G00 X100 Z100', 'M05', 'M30', '',
    ].join('\n');
    const ctx = { ...contexto(programa), herramientas: [{ numero: 1 }] };
    expect(validar(ctx, reglas)).toEqual([]);
    expect(validar(ctx).map((d) => d.codigo)).toEqual([]);
  });

  it('el mismo programa con la herramienta después del cabezal y con G97 tampoco da diagnósticos', () => {
    const programa = ['G90 G95 G97 S1200 M03', 'T1 D1', 'G00 X50 Z5', 'G01 Z-20 F0.2', 'X60', 'G00 X100 Z100', 'M05', 'M30', ''].join('\n');
    expect(validar(contexto(programa), reglas)).toEqual([]);
  });

  it('un programa con cambio de herramienta y tres tramos de mecanizado no repite diagnósticos', () => {
    const programa = [
      'G92 S2500', 'G90 G95 G96 S180 M03', 'T1 D1', 'G00 X50 Z5', 'G01 Z-20 F0.2', 'G00 X100 Z100', 'M05',
      'T2 D2', 'G96 S150 M03', 'G00 X50 Z5', 'G01 Z-10 F0.1', 'X60', 'G00 X100 Z100', 'M05', 'M30', '',
    ].join('\n');
    expect(validar(contexto(programa), reglas)).toEqual([]);
  });

  it('T sola (sin D) es correcta: el CNC toma el corrector de la tabla de herramientas (pág. 284)', () => {
    const programa = ['G92 S2000', 'G90 G95 G96 S180 M03', 'T1', 'G00 X50 Z5', 'G01 Z-20 F0.2', 'G00 X100 Z100', 'M05', 'M30', ''].join('\n');
    expect(validar(contexto(programa), reglas)).toEqual([]);
  });
});
