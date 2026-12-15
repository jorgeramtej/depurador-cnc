%
O0001 (REFRENTADO Y CILINDRADO - PRACTICA 1)
(Bruto: barra de 30 mm de diametro, Z0 en la cara, plato desde Z-60)
(T1: herramienta de corte exterior. Basado en el ejemplo 10.4 del manual de torno, pag. 572)
(Sin errores ni avisos esperados)
T101 (herramienta 1 y su desplazamiento)
G00 G18 G21 G40 G80 G99 (arranque seguro, avance por revolucion)
G54
G50 S2500 (limite de 2500 rpm)
G97 S800 M03 (CSS apagado, husillo a derechas)
G00 X32. Z2.
G96 S180 (velocidad de corte constante)
G00 Z0
G01 X-1. F0.15 (refrentado)
G00 Z2.
X26.
G01 Z-30. F0.2 (cilindrado a 26 mm)
X30. (sube a la superficie del bruto)
G00 X100. Z50. (retirada)
M05
M30
%
