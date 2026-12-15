; SINTÉTICO
; Prueba: E001, un programa de torno con la fresa elegida: M0.2 no existe y el G81 de torno no tiene I; sin excepciones
G90 G71 G95 G40
G54
G92 S2500
T1 D1
G96 S180 M03
G00 X54 Z2
G00 Z0
G01 X0 F0.15
G00 Z2
X48
G81 X30 Z0 Q30 R-25 C2 L0.5 M0.2 F0.25
G00 X100 Z100
M05
M30
