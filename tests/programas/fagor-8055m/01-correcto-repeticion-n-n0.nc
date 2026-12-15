; SINTÉTICO
; Prueba: ciclo modal con N (repite el ciclo) y N0 (solo desplaza), pág. 145; sin ningún diagnóstico
G90 G17 G71 G94 G40 G80
G54
T1 D1 M6
G43
S1000 M3
G00 X0 Y0 Z50
G81 G99 X10 Y10 Z2 I-10 F100
G91 X10 N3
G90 X60 N0
G80
G00 Z50
M5
M30
