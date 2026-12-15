%
O0011 (PLACA CON TALADROS - G81 CON G98 Y G99)
(Bruto: placa de 100 x 60 x 20 mm, Z0 en la cara superior y X0 Y0 en la esquina inferior izquierda)
(T1: broca de 8 mm. Basado en el ejemplo G81 del manual de fresadora, pag. 410 y G98/G99, pag. 421)
(Primer agujero con retroceso al plano inicial con G98; el resto al plano R con G99)
(Sin avisos esperados)
G00 G90 G17 G21 G40 G49 G80 G54 (arranque seguro)
T1 M06 (seleccionar herramienta 1)
G00 X20. Y15. (rapido a la 1.a posicion)
S1200 M03 (husillo a derechas)
G43 H01 Z50. (corrector de longitud 1, 50 mm sobre la placa)
G81 G98 Z-12. R2. F120. (plano R en Z2, vuelve a Z50 tras este agujero)
G99 X50. (a partir de aqui vuelve al plano R)
X80.
Y45.
X50.
X20.
G80 (anula el ciclo)
G00 Z50.
G49 (anula el corrector de longitud)
M05
M30
%
