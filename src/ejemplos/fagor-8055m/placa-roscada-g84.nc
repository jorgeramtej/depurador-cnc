; PLACA ROSCADA - CENTRADO CON G81 Y ROSCADO CON G84
; Bruto: placa de 80 x 50 x 15 mm, cara superior en Z0 y origen X0 Y0 en la esquina inferior izquierda.
; Herramientas: T1 broca de centrar de 4 mm, T2 macho M6 de paso 1 mm (F = paso x S = 1 x 200).
; Sin errores. Un aviso pendiente E112 (D-035) en el G84: es una duda del manual apuntada en docs/DUDAS.md.
G90 G17 G71 G94 G40 G80 ; cabecera de seguridad
G54 ; origen de pieza
T1 D1 M6 ; broca de centrar
G43
S1500 M3
G00 X20 Y15 Z30
G81 G99 X20 Y15 Z2 I-3 F100 ; centrado
X60
G80
G00 Z30
M5
T2 D2 M6 ; macho M6
G43
S200 M3
G00 X20 Y15 Z30
G84 G99 X20 Y15 Z3 I-10 F200 ; roscado de 10 mm de profundidad
X60
G80
G00 Z30
M5
M30
