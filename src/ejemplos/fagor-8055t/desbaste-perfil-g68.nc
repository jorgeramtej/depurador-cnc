; BULON CON RADIO - PRACTICA 7
; Bruto: barra de 40 mm de diametro, cara en Z1, plato desde Z-70.
; Desbaste del perfil con el ciclo G68 y repaso del perfil con G42.
; Da un aviso esperado: E112, porque el dibujo del ciclo G68 sigue una lectura del
; manual pendiente de validar en la maquina (duda D-014).
G90 G71 G95 G40 ; cabecera de seguridad
G54 ; origen de pieza
G92 S2500 ; limite de velocidad del cabezal
T1 D1 ; desbaste
G96 S180 M03 M41
G00 X44 Z0
G01 X0 F0.15 ; refrentado
G00 X44 Z2
G68 X0 Z0 C2 D1 L0.4 M0.1 F0.25 H0.1 S10 E20 ; desbaste del perfil N10-N20
G00 X100 Z100 ; retirada para cambiar
T2 D2 ; acabado
G96 S220 M03
G00 X0 Z3
G42 G01 X0 Z0 F0.1 ; entrada con compensacion
G01 X16 ; perfil de acabado
G03 X20 Z-2 I0 K-2
G01 Z-20
X30 Z-30
Z-45
X40
G40 G01 X44 ; salida de la compensacion
G00 X100 Z100 ; retirada
M05
M30
; perfil de la pieza
N10 G01 X16 Z0
G03 X20 Z-2 I0 K-2
G01 Z-20
X30 Z-30
Z-45
N20 X40
