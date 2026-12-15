; SINTÉTICO
; Prueba: G84 con retroceso en el plano de referencia: solo el aviso pendiente E112 de D-035, pág. 168
G90 G17 G71 G94 G40 G80
G54
T1 D1 M6
G43
S1000 M3
G00 X0 Y0 Z50
G84 G99 X20 Y20 Z3 I-10 F200
X40
G80
G00 Z50
M5
M30
