import type { ConvencionArco } from '../../nucleo/arcos';

/**
 * Convención de arcos del torno Haas (manual HAAS-TORNO, G02 y G03, págs. 363-364).
 *
 * - Centro: I y K son «la distancia del punto de partida al centro del arco» (pág. 363), es decir,
 *   incrementales. I va en RADIO aunque X vaya en diámetros: el ejemplo de la pág. 364 programa
 *   `G02 U.1376 W-.0688 R.0688 (I.0688)`, con U el doble de I.
 * - Signo de R (pág. 364): positivo, arco de 180 grados o menos; negativo, más de 180 grados.
 * - Las cotas del centro no son obligatorias: I o K, o R (pág. 363); `centroCompleto` queda sin marcar.
 * - Sentido: G02 horario y G03 antihorario. El lado desde el que se mira está en la figura F7.8, que no
 *   sobrevive en el texto: se toma el mismo que en el 8055T y se anota en D-047.
 */
export const CONVENCION_ARCO_HAAS_TORNO: ConvencionArco = {
  centro: 'incremental',
  signoRMayor: 'negativo',
};
