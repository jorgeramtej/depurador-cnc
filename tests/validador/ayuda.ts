import { expect } from 'vitest';
import { cargarDialecto } from '../../src/dialectos/cargar';
import type { Dialecto } from '../../src/dialectos/esquema';
import { analizar } from '../../src/nucleo/parser';
import { interpretar } from '../../src/nucleo/interprete';
import type { Bruto, ContextoValidacion, Regla } from '../../src/validador/regla';
import type { BrutoCilindro } from '../../src/validador/material-torno';
import { validar } from '../../src/validador/validar';
import { fresa } from '../nucleo/fixture-fresa';

/** Contexto de validación de un programa con un dialecto cualquiera (por defecto el 8055T). */
export function contexto(fuente: string, dialecto: Dialecto = cargarDialecto('fagor-8055t')): ContextoValidacion {
  const programa = analizar(fuente, dialecto.sintaxis);
  const traza = interpretar(programa, dialecto, { config: {}, toleranciaArco: 0.01, limiteBloques: 100000 });
  return { programa, dialecto, traza, herramientas: [], toleranciaArco: 0.01 };
}

/** Contexto de un programa con el dialecto sintético de fresa (otro control y otro tipo de máquina). */
export const contextoFresa = (fuente: string): ContextoValidacion => contexto(fuente, fresa);

/** Contexto de un programa con el dialecto del Fagor 8055M (fresa). */
export const contextoM = (fuente: string): ContextoValidacion => contexto(fuente, cargarDialecto('fagor-8055m'));

/** Valida con una sola regla, pasando por el filtrado de `validar`. */
export const validarCon = (regla: Regla, ctx: ContextoValidacion) => validar(ctx, [regla]);

/** Comprueba que un ejemplo está en sintaxis 8055T: el analizador no da ningún error. */
export function esSintaxis8055t(ejemplo: string | undefined): void {
  expect(ejemplo).toBeTruthy();
  const d = cargarDialecto('fagor-8055t');
  const p = analizar(ejemplo!, d.sintaxis);
  expect(p.bloques.flatMap((b) => b.errores)).toEqual([]);
}

/** Barra de Ø50 que sobresale 61 mm del plato: cara en Z1 (1 mm para refrentar), plato desde Z-60. */
export const BARRA: BrutoCilindro = { tipo: 'cilindro', diametro: 50, longitud: 80, zCara: 1, zAmarre: -60 };

/** Contexto del 8055T con bruto (por defecto, `BARRA`). */
export const contextoConBruto = (fuente: string, bruto: Bruto = BARRA): ContextoValidacion => ({ ...contexto(fuente), bruto });
