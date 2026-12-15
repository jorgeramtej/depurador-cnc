import type { ConvencionArco } from '../../nucleo/arcos';

/**
 * Convención de arcos del Fagor 8055T (manual de programación, cap. 6).
 *
 * - Centro (pág. 295, apartado a): las cotas I, J, K «se definirán en radios» y
 *   son relativas al punto de partida; hay que programarlas siempre, aunque
 *   valgan cero. Por tanto, en torno, I va en RADIO aunque X se programe en
 *   diámetros: el intérprete no debe convertir I; X y las cotas finales sí.
 * - Signo de R (pág. 296, apartado c): arco < 180º → R positivo; arco > 180º →
 *   R negativo. Tabla: G02 R- (arco 1), G02 R+ (2), G03 R+ (3), G03 R- (4).
 * - Circunferencia completa con R: el CNC da error (pág. 296).
 * - Sentido (pág. 294): G02 horario, G03 antihorario según el sistema de
 *   coordenadas de la figura: un cubo isométrico con Z hacia arriba y X hacia
 *   el observador, para el movimiento de la HERRAMIENTA sobre la pieza. G03 va
 *   de X a Y en XY, de Y a Z en YZ y de Z a X en ZX. Es lo que usa `calcularArco`
 *   (abscisa → ordenada = antihorario). En el torno, con Z a la derecha y X
 *   arriba, G03 es antihorario. Comprobado con la tabla de R de la pág. 296 y
 *   con el ejemplo de la pág. 297.
 */
export const CONVENCION_ARCO_8055T: ConvencionArco = {
  centro: 'incremental',
  signoRMayor: 'negativo',
  // Pág. 295: las cotas del centro «son necesarias programarlas siempre aunque tengan valor cero».
  centroCompleto: true,
};

/**
 * Con G06 en el bloque (pág. 299, no modal) las cotas I, J, K son ABSOLUTAS
 * respecto al cero de pieza, en radios o diámetros según el parámetro máquina
 * de ejes DFORMAT. Mientras D-012 esté pendiente, la simulación toma I/J/K en
 * RADIOS: el intérprete NO las divide entre dos (solo pasa pulgadas a mm).
 */
export const CONVENCION_ARCO_8055T_G06: ConvencionArco = { ...CONVENCION_ARCO_8055T, centro: 'absoluto' };
