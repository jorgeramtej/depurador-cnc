%
O0003 (DESBASTE EN LA CARA G72 - PRACTICA 3)
(Bruto: barra de 30 mm de diametro, Z0 en la cara, plato desde Z-60)
(T1: herramienta de corte exterior. Adaptado del ejemplo 10.9 del manual, pag. 576)
(G72 desbasta en pasadas paralelas a la cara; perfil de N10 a N20. Avisos esperados: E112, D-046 y D-054)
T101 (herramienta 1 y su desplazamiento)
G00 G18 G21 G40 G80 G99 (arranque seguro)
G54
G50 S2500 (limite de 2500 rpm)
G97 S800 M03 (CSS apagado, husillo a derechas)
G00 G54 X32. Z2. (primera posicion)
G96 S180 (CSS encendido)
G72 P10 Q20 D1. U0.2 W0.1 F0.25 (desbaste de cara)
N10 G01 Z-3. F0.1 (P: inicio de la trayectoria)
G01 X20.
X16. Z-1.
G01 Z0.
N20 X0. (Q: fin de la trayectoria)
G70 P10 Q20 (pasada de acabado)
G00 X100. Z50. (retirada)
M05
M30
%
