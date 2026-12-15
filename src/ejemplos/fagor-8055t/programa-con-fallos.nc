; PROGRAMA CON FALLOS - PARA COMENTAR EN CLASE
; Tiene fallos puestos a proposito: errores, avisos y consejos.
; Busca cada uno en la lista de diagnosticos y corrigelo.
; La coma decimal de Z0,5 esta puesta a proposito (es uno de los fallos).
G90 G71 G95
T1 D1
G96 S180 M03
G00 X54 Z2
G01 X46 Z0,5 F0.2
G01 Z-30
G02 X50 Z-32 I2 K-0.5
G01 X-2
G00 X100 Z100
T2 D2
G42 G01 X30 Z0 F0.1
Z-20
G00 X100 Z100
M05
