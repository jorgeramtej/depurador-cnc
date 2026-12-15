%
O0013 (PLACA ROSCADA - CENTRADO G81 Y MACHO G84)
(Bruto: placa de 100 x 60 x 20 mm, Z0 en la cara superior y X0 Y0 en la esquina inferior izquierda)
(T1: broca de centrar de 8 mm. T2: macho M6 de paso 1. Basado en el ejemplo G84 del manual, pag. 415)
(Avance del macho = revoluciones por minuto x paso: 500 rpm x 1 mm = 500 mm/min)
(Sin avisos esperados)
G00 G90 G17 G21 G40 G49 G80 G54
T1 M06
G00 X25. Y30.
S1500 M03
G43 H01 Z10.
G81 G99 Z-2. R2. F120. (centrado de los tres agujeros)
X50.
X75.
G80
G00 Z50.
M05
T2 M06
G00 G90 G54 X25. Y30.
S500 M03
G43 H02 Z10.
G84 G99 Z-12. R5. F500. (roscado con macho)
X50.
X75.
G80
G00 Z50.
G49 (anula el corrector de longitud)
M05
M30
%
