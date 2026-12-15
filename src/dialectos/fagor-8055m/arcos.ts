import type { ConvencionArco } from '../../nucleo/arcos';

/**
 * Convención de arcos del Fagor 8055M (manual de programación, apartado 6.3).
 *
 * - Centro (pág. 83): las cotas I, J, K «se definirán en radios» y son relativas al punto de
 *   partida; si no se definen valen cero (a diferencia del 8055T, no hace falta programarlas).
 * - Signo de R (pág. 84): arco menor de 180º, R positivo; mayor de 180º, R negativo. Tabla de la
 *   pág. 85: G02 R- (arco 1), G02 R+ (2), G03 R+ (3), G03 R- (4). Con R no se admite la
 *   circunferencia completa (pág. 84).
 * - Sentido (pág. 83): G02 horario y G03 antihorario, según el sistema de coordenadas del manual
 *   para el movimiento de la herramienta sobre la pieza (el mismo que usa `calcularArco`).
 * - Planos (pág. 40): en G16 el primer eje es el de abscisas y el segundo el de ordenadas; G17 es XY,
 *   G18 es ZX y G19 es YZ. El sentido de G02/G03 se mide en ese plano, con el primer eje como abscisa:
 *   esa es la base de que en G18 el sentido se cuente con Z horizontal y X vertical.
 */
export const CONVENCION_ARCO_8055M: ConvencionArco = {
  centro: 'incremental',
  signoRMayor: 'negativo',
  centroCompleto: false,
};

/** Con G06 en el bloque (pág. 88, no modal) las cotas I, J, K son absolutas respecto al cero de pieza. */
export const CONVENCION_ARCO_8055M_G06: ConvencionArco = { ...CONVENCION_ARCO_8055M, centro: 'absoluto' };
