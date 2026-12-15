(SINTETICO)
(Prueba: G70 repite el perfil de P a Q con las F de esos bloques y vuelve al punto de partida)
T101
G00 G18 G21 G40 G80 G99
G54
G97 S800 M03
G00 X32. Z2.
N10 G01 X14. F0.1
G01 Z-10.
X22.
G03 X26. Z-12. R2.
G01 Z-35.
N20 X30.
G00 X32. Z2.
G70 P10 Q20
G00 X100. Z50.
M05
M30
