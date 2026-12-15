%
O0004 (CILINDRADO EN PASADAS CON MACROS - PRACTICA 4)
(Bruto: barra de 30 mm de diametro, Z0 en la cara, plato desde Z-60)
(T1: herramienta de corte exterior. Variables # y WHILE segun el manual, pags. 328 y 340)
(#101 es el diametro de la pasada: baja 2 mm cada vez hasta llegar a 22 mm)
T101 (herramienta 1 y su desplazamiento)
G00 G18 G21 G40 G80 G99 (arranque seguro)
G54
G50 S2500 (limite de 2500 rpm)
G97 S800 M03 (CSS apagado, husillo a derechas)
G00 X32. Z2.
#101=30. (diametro de partida)
WHILE [#101 GT 22.] DO1
#101=#101-2. (siguiente diametro)
G00 X[#101] (aproximacion al diametro de la pasada)
G01 Z-30. F0.2 (pasada)
G00 X[#101+1.] (separa la herramienta)
Z2. (vuelve a la cara)
END1
G00 X100. Z50. (retirada)
M05
M30
%
