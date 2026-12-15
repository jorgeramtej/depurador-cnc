%
O0002 (DESBASTE G71 Y ACABADO G70 - PRACTICA 2)
(Bruto: barra de 30 mm de diametro, Z0 en la cara, plato desde Z-60)
(T1: herramienta de corte exterior. Adaptado del ejemplo 10.4 del manual, pag. 572)
(G71 desbasta de N10 a N20 dejando U0.3 y W0.1; G70 acaba el mismo perfil. Aviso esperado: E112, D-054)
T101 (herramienta 1 y su desplazamiento)
G00 G18 G21 G40 G80 G99 (arranque seguro)
G54
G50 S2500 (limite de 2500 rpm)
G97 S800 M03 (CSS apagado, husillo a derechas)
G00 G54 X32. Z2. (primera posicion)
G96 S180 (CSS encendido)
G71 P10 Q20 D1.5 U0.3 W0.1 F0.25 (desbaste)
N10 G00 X14. (P: inicio de la trayectoria)
F0.1 (avance del acabado)
G01 Z-10.
X22.
G03 X26. Z-12. R2.
G01 Z-35.
N20 X30. (Q: fin de la trayectoria)
G70 P10 Q20 (pasada de acabado)
G00 X100. Z50. (retirada)
M05
M30
%
