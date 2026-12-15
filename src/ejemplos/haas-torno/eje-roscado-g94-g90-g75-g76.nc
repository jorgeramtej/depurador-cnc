%
O0006 (EJE ROSCADO - PRACTICA 6)
(Bruto: barra de 30 mm de diametro, cara en Z1, plato desde Z-60)
(T1 cuchilla exterior, T2 ranurar de 3 mm, T3 roscar de 60 grados)
(Refrentado G94, cilindrado G90, garganta G75 y rosca M20 x 2.5 con G76)
(Aviso esperado: E112, por lecturas del manual pendientes de validar)
T101 (desbaste)
G00 G18 G21 G40 G80 G99 (arranque seguro, avance por revolucion)
G54
G50 S2500 (limite de 2500 rpm)
G96 S180 M03 (velocidad de corte constante)
G00 X32. Z3.
G94 X-1. Z0 F0.15 (refrentado)
G00 X32. Z2.
G90 X27. Z-40. F0.2 (cilindrado: el ciclo sigue activo)
X24.
X22.
X20.
G00 X100. Z50.
T202 (ranurar de 3 mm)
G97 S600 M03
G00 X32. Z-28. (esquina izquierda de la plaquita)
G75 X16. I1. F0.08 (garganta de salida de la rosca)
G00 X100.
Z50.
T303 (roscar)
G97 S600 M03
G00 X24. Z5.
G76 X16.933 Z-26. K1.534 D0.4 F2.5 A60 (rosca M20 x 2.5)
G00 X100. Z50.
M05
M30
%
