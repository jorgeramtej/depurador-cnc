; SINTÉTICO
; Prueba: G86 (retroceso en rápido) y G89 (retroceso en avance de trabajo), págs. 182 y 190; sin ningún diagnóstico
G90 G17 G71 G94 G40 G80
G54
T1 D1 M6
G43
S1000 M3
G00 X0 Y0 Z50
G86 G99 X20 Y20 Z2 I-15 K10 F80
G89 G99 X40 Y20 Z2 I-15 K10 F80
G80
G00 Z50
M5
M30
