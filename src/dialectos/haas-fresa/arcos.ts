import type { ConvencionArco } from '../../nucleo/arcos';

/**
 * Convención de arcos de la fresa Haas (manual HAAS-FRESA, G02 y G03, pág. 359).
 *
 * - Centro: I, J y K son «las distancias desde el punto de inicio hasta el centro del círculo» (pág. 359),
 *   es decir, incrementales. Un círculo completo exige I, J o K y no lleva punto final; con R no funciona.
 * - Signo de R (pág. 359): positivo, arco de 180 grados o menos; negativo, más de 180 grados.
 * - Sentido: G02 horario y G03 antihorario, vistos desde arriba sobre la mesa en G17 (pág. 371).
 */
export const CONVENCION_ARCO_HAAS_FRESA: ConvencionArco = {
  centro: 'incremental',
  signoRMayor: 'negativo',
};
