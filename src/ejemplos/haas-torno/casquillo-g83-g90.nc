%
O0007 (CASQUILLO - PRACTICA 7)
(Bruto: barra de 40 mm de diametro, cara en Z0, plato desde Z-50)
(T1 cuchilla exterior, T2 broca de 16 mm, T3 cuchilla de interior)
(Taladrado con G83 y mandrinado interior con G90)
(Aviso esperado: E112, por lecturas del manual pendientes de validar)
T101 (cilindrado exterior)
G00 G18 G21 G40 G80 G99 (arranque seguro, avance por revolucion)
G54
G50 S2500 (limite de 2500 rpm)
G96 S180 M03
G00 X42. Z2.
G90 X36. Z-35. F0.2
G00 X100. Z50.
T202 (broca de 16 mm)
G97 S700 M03
G00 X0 Z5.
G83 Z-42. Q8. R2. F0.12 (taladrado con picoteo)
G80
G00 Z50.
X100.
T303 (interior)
G97 S900 M03
G00 X14. Z2.
G90 X20. Z-30. F0.12 (mandrinado en tres pasadas)
X23.
X24.
G00 Z50.
X100.
M05
M30
%
