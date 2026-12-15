; PLACA CON DOS CAJERAS - PRACTICA 8
; Bruto: placa de 120 x 80 x 20 mm, cara superior en Z0 y origen X0 Y0 en la esquina inferior izquierda.
; T1 fresa de 10 mm. Cajera rectangular de 50 x 40 y 10 de fondo (G87) y circular de 40 de diametro y 8 de fondo (G88).
; Da un aviso esperado: E112, porque los enlaces de la espiral estan pendientes de validar en la maquina (duda D-067).
G90 G17 G71 G94 G40 G80 ; cabecera de seguridad
G54 ; origen de pieza
T1 D1 M6 ; fresa de 10
G43
S2000 M3
G00 X35 Y40 Z50
Z5
G87 G98 X35 Y40 Z2 I-10 J25 K20 B5 C6 D2 H150 L0.5 V80 F250 ; cajera rectangular
G88 G98 X90 Y40 Z2 I-8 J20 B4 C6 D2 H150 L0.5 V80 ; cajera circular
G80
G00 Z50
M5
M30
