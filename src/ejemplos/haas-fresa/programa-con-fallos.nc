%
O0015 (PROGRAMA CON FALLOS DE LA FRESA HAAS - PARA COMENTAR EN CLASE)
(Bruto: placa de 100 x 60 x 20 mm, Z0 en la cara superior y X0 Y0 en la esquina inferior izquierda)
(Fallos a proposito: sin G43, rapido dentro del bruto, G81 sin R que solo avisa porque el manual no lo deja claro, y un G71 de torno)
G00 G90 G17 G21 G40 G49 G80 G54
T1 M06
S1000 M03
G00 X10. Y10.
G00 Z-3. (rapido dentro de la placa)
G01 X40. F200. (primer corte sin G43)
G81 Z-12. F100. (sin plano R: aviso pendiente D-051)
G80
G71 P10 Q20 D1. F0.2 (ciclo de torno)
G00 Z50.
M05
M30
%
