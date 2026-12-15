(SINTETICO)
(Prueba: E050 y E001: un programa del 8055T ejecutado como Haas - G71 sin P ni Q, G92 S2500 que en Haas es el ciclo de roscado sin X, Z ni F, y G88 no existe)
G90 G71 G95 G40
G54
G92 S2500
T1 D1
G96 S180 M03
G00 X54 Z2
G88 X20 Z-10
M30
