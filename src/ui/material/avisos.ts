/**
 * Textos de la vista de la pieza mecanizada: lo que falta para saber qué material se quita y, sin bruto,
 * por qué no hay pieza. Puro: sin DOM.
 */
import type { Traza } from '../../nucleo/interprete';
import type { EstadoPieza } from '../../material/pieza';

/** Avisos que se enseñan como mucho; el resto se resume en «y N más». */
export const AVISOS_MAXIMOS = 3;

export const TEXTO_SIN_BRUTO = 'Sin bruto no se muestra la pieza mecanizada: defínelo en «Máquina y herramientas».';
export const TEXTO_INCIERTA_SIN_LINEA = 'No se conoce la posición de la herramienta en algún corte: desde ahí el material deja de actualizarse.';

export const textoIncierta = (linea: number | null): string => (linea === null ? TEXTO_INCIERTA_SIN_LINEA
  : `Desde la línea ${linea} no se conoce la posición de la herramienta: el material deja de actualizarse.`);

/**
 * Número de línea del primer corte (tramo que no es rápido) cuya posición no se conoce: desde ahí la simulación
 * se detiene. null si no hay ninguno. `lineaDeBloque` pasa del índice del bloque a su línea.
 */
export function lineaDeLaIncertidumbre(traza: Traza, lineaDeBloque: (indiceBloque: number) => number | null): number | null {
  for (const p of traza.pasos) {
    if (p.segmentos.some((s) => s.tipo !== 'rapido' && s.posicionIncierta)) return lineaDeBloque(p.indiceBloque);
  }
  return null;
}

export interface AvisoMaterial {
  /** Texto del aviso; vacío = no hay nada que decir. */
  texto: string;
  /** El aviso es una indicación y no un problema de la pieza (sin bruto). */
  nota: boolean;
}

/**
 * Qué decir junto a la vista. Sin bruto, que hay que definirlo (aunque el conmutador esté apagado). Con la pieza
 * mostrada, las faltas de datos (diámetro, ancho, tipo…) y, si la hay, la posición desconocida.
 */
export function avisoMaterial(d: { hayBruto: boolean; mostrar: boolean; estado: EstadoPieza | null; lineaIncierta: number | null }): AvisoMaterial {
  if (!d.hayBruto) return { texto: TEXTO_SIN_BRUTO, nota: true };
  if (!d.mostrar || !d.estado) return { texto: '', nota: false };
  const frases = d.estado.faltas.map((f) => f.texto);
  if (d.estado.incierta) frases.push(textoIncierta(d.lineaIncierta));
  if (frases.length === 0) return { texto: '', nota: false };
  const vistas = frases.slice(0, AVISOS_MAXIMOS);
  const resto = frases.length - vistas.length;
  return { texto: [...vistas, ...(resto > 0 ? [`Y ${resto} ${resto === 1 ? 'aviso más' : 'avisos más'}.`] : [])].join(' '), nota: false };
}
