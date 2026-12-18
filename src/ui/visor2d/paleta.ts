/**
 * Paleta fija de herramientas del visor. Cada herramienta tiene un color Y un marcador
 * propio: nunca se distinguen solo por el color.
 *
 * Criterios (comprobados en tests/ui/visor2d/paleta.test.ts):
 * - Contraste ≥ 4,5:1 sobre el azul de plano del visor (--plano, #123462), que es el mismo
 *   en el tema claro y en el modo proyector.
 * - Diferencia CIEDE2000 ≥ 8 entre cualquier par con visión normal y con protanopia,
 *   deuteranopia y tritanopia simuladas (Machado et al., 2009); ≥ 12 entre T1 y T4, que
 *   son las que más aparecen juntas en un programa de clase.
 * - Lejos del gris azulado de lo incierto, del ámbar de la selección (--marca en el visor)
 *   y de la tinta clara de los tramos sin herramienta.
 *
 * Se eligieron con una búsqueda que maximiza la diferencia mínima bajo las cuatro visiones
 * entre los colores claros que se leen sobre el azul.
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
  { nombre: 'rosa', color: '#ce8d9d', marcador: 'aspa' },
  { nombre: 'turquesa', color: '#69d3c2', marcador: 'circulo' },
  { nombre: 'naranja', color: '#ec8013', marcador: 'cuadrado' },
  { nombre: 'violeta', color: '#c87aff', marcador: 'triangulo' },
  { nombre: 'pistacho', color: '#b7e198', marcador: 'rombo' },
  { nombre: 'verde', color: '#4db36f', marcador: 'trianguloInvertido' },
  { nombre: 'menta', color: '#b8ffd5', marcador: 'cruz' },
  { nombre: 'lila', color: '#e4c2f4', marcador: 'estrella' },
].map((e) => Object.freeze(e as EstiloHerramienta)));

/** Tramos sin herramienta activa (no se ha programado ninguna T). Tinta clara del plano. */
export const COLOR_SIN_HERRAMIENTA = '#eef4fb';
/** Tramos que parten de una posición que no se conoce. */
export const COLOR_INCIERTO = '#8ea6c6';

const SIN_HERRAMIENTA: EstiloHerramienta = Object.freeze({ nombre: 'blanco', color: COLOR_SIN_HERRAMIENTA, marcador: 'ninguno' as Marcador });

/** Estilo de una herramienta por su número; sin número válido, el estilo neutro. */
export function estiloHerramienta(numero: number | null): EstiloHerramienta {
  if (numero === null || !Number.isInteger(numero) || numero < 0) return SIN_HERRAMIENTA;
  return PALETA_HERRAMIENTAS[numero % PALETA_HERRAMIENTAS.length]!;
}
