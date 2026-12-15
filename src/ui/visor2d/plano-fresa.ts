/**
 * Plano de la vista 2D de la fresa («Planta XY» o «Alzado XZ»): se recuerda entre visitas. El torno
 * no lo usa (siempre ZX). Sin almacenamiento o con un valor roto se vuelve a la planta.
 */
import type { PlanoFresa } from './escena';

/** Clave versionada del almacenamiento local. */
export const CLAVE_PLANO_FRESA = 'depuradorCNC.planoFresa.v1';
export const PLANO_FRESA_POR_DEFECTO: PlanoFresa = 'XY';

/**
 * Ayuda del botón «Alzado XZ». En G18 el plano es ZX: el eje de abscisas es Z y el de ordenadas X (8055M, pág. 40),
 * y G03 es antihorario en ese plano (pág. 83). El alzado dibuja X en horizontal y Z en vertical (ejes cambiados),
 * así que el arco se ve reflejado: un G03 en G18 se ve en sentido horario.
 */
export const AYUDA_ALZADO_XZ = 'En este alzado X va en horizontal y Z en vertical, al revés que el plano G18 (Z, X): un G03 en G18 se ve en sentido horario.';

export function leerPlanoFresa(): PlanoFresa {
  try {
    const v = localStorage.getItem(CLAVE_PLANO_FRESA);
    return v === 'XY' || v === 'XZ' ? v : PLANO_FRESA_POR_DEFECTO;
  } catch {
    return PLANO_FRESA_POR_DEFECTO;
  }
}

export function guardarPlanoFresa(plano: PlanoFresa): void {
  try { localStorage.setItem(CLAVE_PLANO_FRESA, plano); } catch { /* sin almacenamiento: solo en esta visita */ }
}
