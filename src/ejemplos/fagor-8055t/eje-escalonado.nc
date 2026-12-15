; EJE ESCALONADO CON ACABADO COMPENSADO - PRACTICA 3
; Bruto: barra de 50 mm de diametro, cara en Z1, plato desde Z-60.
; Desbaste con G81 y acabado con compensacion de radio de punta (G42/G40).
; Sin avisos ni consejos esperados.
G90 G71 G95 G40 ; cabecera de seguridad
G54 ; origen de pieza
G92 S2500 ; limite de velocidad del cabezal
T1 D1 ; desbaste, plaquita de 0.8
G96 S180 M03 M41
G00 X54 Z2
G00 Z0
G01 X0 F0.15 ; refrentado
G00 Z2
X48
G81 X30 Z0 Q30 R-25 C2 L0.5 M0.2 F0.25 ; desbaste del escalon
G00 X100 Z100 ; retirada para cambiar
T2 D2 ; acabado, plaquita de 0.4
G96 S220 M03
G00 X24 Z3
G42 G01 X30 Z0 F0.1 ; entrada con compensacion
Z-25
X44
X48 Z-27 ; chaflan
Z-40
G40 G01 X54 ; salida de la compensacion
G00 X100 Z100 ; retirada
M05
M30
