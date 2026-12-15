import { numeroEs } from '../comun/formato';

/** Ayuda mínima para crear elementos sin framework. */
type Hijo = Node | string | null | undefined | false;

export function el<K extends keyof HTMLElementTagNameMap>(
  etiqueta: K,
  atributos: Record<string, string | number | boolean | undefined> = {},
  ...hijos: Hijo[]
): HTMLElementTagNameMap[K] {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(atributos)) {
    if (v === undefined || v === false) continue;
    if (k === 'class') e.className = String(v);
    else e.setAttribute(k, v === true ? '' : String(v));
  }
  for (const h of hijos) if (h !== null && h !== undefined && h !== false) e.append(h);
  return e;
}

let contador = 0;
/** Identificador único para enlazar etiquetas y campos. */
export const nuevoId = (prefijo: string): string => `${prefijo}-${++contador}`;

/** Número de un campo de formulario; acepta coma decimal (teclado español). `undefined` si está vacío o no es un número. */
export function leerNumero(entrada: HTMLInputElement): number | undefined {
  const t = entrada.value.trim().replace(',', '.');
  if (t === '') return undefined;
  const n = Number(t);
  return Number.isFinite(n) ? n : undefined;
}

/** Texto de un número para un campo de formulario, con coma decimal. */
export const escribirNumero = (n: number | undefined): string => (n === undefined ? '' : numeroEs(n, 6));

/** Formato español de un número para leerlo (coma decimal, sin separador de miles). */
export const formatoNumero = (n: number, dec = 3): string => numeroEs(n, dec);
