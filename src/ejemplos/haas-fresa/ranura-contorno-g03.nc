%
O0014 (RANURA RECTANGULAR CON ESQUINAS REDONDEADAS - G01 Y G03)
(Bruto: placa de 100 x 60 x 20 mm, Z0 en la cara superior y X0 Y0 en la esquina inferior izquierda)
(T1: fresa de 8 mm. La trayectoria es la del centro de la fresa, a 3 mm de profundidad)
(Esquinas con G03 de radio 6: arcos de un cuarto de circunferencia en sentido antihorario)
(Sin avisos esperados)
G00 G90 G17 G21 G40 G49 G80 G54
T1 M06
G00 X-10. Y6.
S2500 M03
G43 H01 Z50.
G00 Z2.
G01 Z-3. F100. (penetracion fuera de la placa)
G01 X88. F200.
G03 X94. Y12. R6.
G01 Y48.
G03 X88. Y54. R6.
G01 X12.
G03 X6. Y48. R6.
G01 Y12.
G03 X12. Y6. R6.
G01 X-10.
G00 Z50.
G49 (anula el corrector de longitud)
M05
M30
%
