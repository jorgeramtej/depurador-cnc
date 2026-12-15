; PROGRAMA CON FALLOS DEL 8055M - PARA COMENTAR EN CLASE
; Bruto: placa de 100 x 60 x 20 mm, cara superior en Z0 y origen X0 Y0 en la esquina inferior izquierda.
; Herramienta: T1 fresa-broca de 8 mm. Tiene fallos puestos a proposito: busca cada uno en la lista de diagnosticos.
; Fallos: sin compensacion de longitud, rapido dentro del bruto, G01 sin F, ciclo con G03 activa y plano de referencia incoherente.
G90 G17 G71 G94 G40 G80
G54
T1 D1 M6
S1000 M3
G00 X10 Y10 Z5
G00 Z-3
G01 X40 Y10
G03 X50 Y20 I0 J10 F120
G81 G99 X30 Y30 Z2 I-8
G80
G00 Z50
G81 G99 X60 Y30 Z-5 I5 F100
G80
M05
M30
