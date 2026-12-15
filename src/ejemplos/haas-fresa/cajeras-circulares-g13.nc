%
O0006 (CAJERAS CIRCULARES - PRACTICA 6)
(Bruto: placa de 100 x 60 x 20 mm, cara superior en Z0 y origen en la esquina inferior izquierda)
(T1 fresa de 8 mm. Cajeras de 40 y 24 mm de diametro con G13 y G12)
(Aviso esperado: E112, por la entrada y la salida del circulo, pendientes de validar: D-070)
T1 M06
G00 G17 G21 G40 G49 G80 G90 G94 (arranque seguro)
G54
G00 X30. Y30. (centro de la primera cajera)
S2500 M03
G43 H01 Z25.
Z5.
G13 I6. K20. Q6. Z-6. D01 F200. (cajera de 40 mm, a izquierdas)
G00 Z5.
X75. (centro de la segunda)
G12 I6. K12. Q6. Z-4. D01 F200. (cajera de 24 mm, a derechas)
G00 Z25.
M05
M30
%
