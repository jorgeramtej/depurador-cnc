/**
 * Paleta fija de herramientas del visor. Cada herramienta tiene un color Y un marcador
 * propio: nunca se distinguen solo por el color.
 *
 * Criterios (comprobados en tests/ui/visor2d/paleta.test.ts):
 * - Contraste ≥ 4,5:1 sobre la hoja blanca, que es la misma en el tema claro y en el modo
 *   proyector: un solo juego de colores sirve para los dos.
 * - Diferencia CIEDE2000 ≥ 8 entre cualquier par con visión normal y con protanopia,
 *   deuteranopia y tritanopia simuladas (Machado et al., 2009); ≥ 12 entre T1 y T4, que
 *   son las que más aparecen juntas en un programa de clase.
 * - Lejos del gris de lo incierto y del azul cobalto de la selección (--marca).
 *
 * Se eligieron con una búsqueda que maximiza la diferencia mínima bajo las cuatro visiones
 * y se retocaron a mano para que convivan con la tinta pizarra de la hoja.
 */

export type Marcador =
  | 'ninguno' | 'aspa' | 'circulo' | 'cuadrado' | 'triangulo' | 'rombo' | 'trianguloInvertido' | 'cruz' | 'estrella';

export interface EstiloHerramienta {
  /** Nombre del color, para la leyenda accesible. */
  nombre: string;
  color: string;
  marcador: Marcador;
}

/** Índice = número de herramienta % 8 (T1 → 1, T8 → 0). */
export const PALETA_HERRAMIENTAS: readonly EstiloHerramienta[] = Object.freeze([
  { nombre: 'oliva', color: '#6a5300', marcador: 'aspa' },
  { nombre: 'verde azulado', color: '#227766', marcador: 'circulo' },
  { nombre: 'carmín', color: '#cc0055', marcador: 'cuadrado' },
  { nombre: 'ocre', color: '#996600', marcador: 'triangulo' },
  { nombre: 'ciruela', color: '#880066', marcador: 'rombo' },
  { nombre: 'azul', color: '#3366ff', marcador: 'trianguloInvertido' },
  { nombre: 'pizarra', color: '#444433', marcador: 'cruz' },
  { nombre: 'malva', color: '#886699', marcador: 'estrella' },
].map((e) => Object.freeze(e as EstiloHerramienta)));

/** Tramos sin herramienta activa (no se ha programado ninguna T). Grafito de la hoja. */
export const COLOR_SIN_HERRAMIENTA = '#4b5663';
/** Tramos que parten de una posición que no se conoce. */
export const COLOR_INCIERTO = '#7d8792';

const SIN_HERRAMIENTA: EstiloHerramienta = Object.freeze({ nombre: 'grafito', color: COLOR_SIN_HERRAMIENTA, marcador: 'ninguno' as Marcador });

/** Estilo de una herramienta por su número; sin número válido, el estilo neutro. */
export function estiloHerramienta(numero: number | null): EstiloHerramienta {
  if (numero === null || !Number.isInteger(numero) || numero < 0) return SIN_HERRAMIENTA;
  return PALETA_HERRAMIENTAS[numero % PALETA_HERRAMIENTAS.length]!;
}
