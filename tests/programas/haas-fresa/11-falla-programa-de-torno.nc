(SINTETICO)
(Prueba: Contraste: un programa de torno Haas en la fresa - G71 y G70 son de torno)
G00 G18 G21 G40 G80 G99
T101
G97 S800 M03
G00 X32. Z2.
G71 P10 Q20 D1.5 U0.3 W0.1 F0.25
N10 G01 X14. F0.1
G01 Z-10.
N20 X30.
G70 P10 Q20
M05
M30
