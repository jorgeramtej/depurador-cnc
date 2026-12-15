import { CABECERA_8055T } from '../dialectos/fagor-8055t/cabecera';
import type { Dialecto, ElementoCabecera } from '../dialectos/esquema';

export type { ElementoCabecera };

/** Cabecera de seguridad mínima del dialecto (vacía si el dialecto no define ninguna). */
export function cabeceraDe(d: Dialecto): readonly ElementoCabecera[] {
  return d.cabeceraSeguridad ?? [];
}

/** Cabecera mínima del 8055T (la misma que carga su dialecto), para el catálogo y los tests. */
export const CABECERA_MINIMA: readonly ElementoCabecera[] = CABECERA_8055T;
