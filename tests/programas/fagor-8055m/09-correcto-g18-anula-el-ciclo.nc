; SINTÉTICO
; Prueba: G18 anula el ciclo activo y G81 en el plano XZ con profundización en Y, págs. 148 y 151; sin ningún diagnóstico
G90 G17 G71 G94 G40 G80
G54
T1 D1 M6
G43
S1000 M3
G00 X0 Y0 Z50
G81 G99 X10 Y10 Z2 I-10 F100
G18
G01 Y25 F1000
G81 G99 X30 Y10 Z2 I-8 K1
G80
G17
G00 Z50
M5
M30
