; SINTÉTICO
; Prueba: G80 anula el ciclo y el G01 posterior es un movimiento normal, pág. 148; sin ningún diagnóstico
G90 G17 G71 G94 G40 G80
G54
T1 D1 M6
G43
S1000 M3
G00 X0 Y0 Z50
G81 G99 X10 Y10 Z2 I-10 F100
X30
G80
G00 Z5
G01 X50 Y10 F200
G00 Z50
M5
M30
