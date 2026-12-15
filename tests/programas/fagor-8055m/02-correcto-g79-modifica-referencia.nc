; SINTÉTICO
; Prueba: G79 cambia el plano de referencia sin redefinir el ciclo, pág. 146; sin ningún diagnóstico
G90 G17 G71 G94 G40 G80
G54
T1 D1 M6
G43
S1000 M3
G00 X0 Y0 Z50
G81 G99 X15 Y25 Z2 I-10 F100
G98 X25
G79 Z6
G99 X35
G98 X45
G80
G00 Z50
M5
M30
