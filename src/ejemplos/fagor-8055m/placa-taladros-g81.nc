; PLACA CON TALADROS - G81 CON G98 Y G99
; Bruto: placa de 100 x 60 x 20 mm, cara superior en Z0 y origen X0 Y0 en la esquina inferior izquierda.
; Herramienta: T1 broca de 8 mm. Primer agujero con retroceso al plano de partida (G98), resto al de referencia (G99).
; Sin errores ni avisos esperados.
G90 G17 G71 G94 G40 G80 ; cabecera de seguridad
G54 ; origen de pieza
T1 D1 M6 ; broca de 8
G43 ; compensacion de longitud
S1200 M3
G00 X20 Y15 Z50 ; punto de partida, 50 mm sobre la placa
G81 G98 X20 Y15 Z2 I-12 F120 ; plano de referencia Z2, profundidad Z-12. Vuelve a Z50
G99 X50 ; vuelve al plano de referencia, Z2
X80
Y45
X50
X20
G80 ; anula el ciclo
G00 Z50
M5
M30
