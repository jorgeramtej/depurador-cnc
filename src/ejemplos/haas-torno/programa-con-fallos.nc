%
O0005 (PROGRAMA CON FALLOS DEL TORNO HAAS - PARA COMENTAR EN CLASE)
(Bruto: barra de 30 mm de diametro, Z0 en la cara, plato desde Z-60)
(Fallos puestos a proposito: G01 sin F, rapido dentro del bruto, husillo parado, G90 usado como absoluto y U y W confundidos)
T101
G00 G18 G21 G40 G80 G99
G54
G00 X32. Z2.
G01 Z-20. (sin F ni husillo en marcha)
G00 X24. Z-10. (rapido dentro del bruto)
G97 S800 M03
G90 X20. Z-30. (en el torno Haas G90 es un ciclo, no las cotas absolutas)
G01 U-2. W-5. F0.2 (U y W son incrementales: aqui se buscaba X y Z)
G00 X100. Z50.
M05
M30
%
