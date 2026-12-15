/**
 * Programa típico de clase en sintaxis real del 8055T, de principio a fin: comentario de cabecera, cabecera de
 * seguridad (G90 G71 G95 G40, págs. 253-254, 277 y 338), origen G54 solo en su bloque (pág. 269), límite de rpm
 * (G92 S, pág. 268) antes de G96 (pág. 279), T1 D1 (págs. 283-284), refrentado hasta X0, cilindrado, ciclo G81
 * (pág. 376), retirada, cambio a T2 D2 lejos de la pieza, pasada de acabado, retirada, M05 y M30 (pág. 288).
 * Bruto: barra de Ø50 con la cara en Z1 y el plato desde Z-60 (`BARRA`).
 */
export const PROGRAMA_DE_CLASE = [
  '; EJE ESCALONADO - PRACTICA 3',
  'G90 G71 G95 G40 ; cabecera de seguridad',
  'G54 ; origen de pieza',
  'G92 S2000 ; limite de rpm',
  'G96 S180 M03',
  'T1 D1 ; desbaste',
  'G00 X54 Z0',
  'G01 X0 F0.15 ; refrentado',
  'G00 Z2',
  'X46',
  'G01 Z-30 F0.2 ; cilindrado',
  'X52',
  'G00 Z2',
  'X48',
  'G81 X36 Z0 Q36 R-15 C2 L0.5 M0.2 F0.2 ; desbaste del escalon',
  'G00 X100 Z100 ; retirada',
  'T2 D2 ; acabado',
  'G96 S220 M03',
  'G00 X36 Z2',
  'G01 Z-15 F0.1',
  'X46',
  'G00 X100 Z100 ; retirada',
  'M05',
  'M30',
].join('\n') + '\n';
