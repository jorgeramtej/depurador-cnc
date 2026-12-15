; TORNILLO M20 x 2.5 - PRACTICA 5
; Bruto: barra de 25 mm de diametro, cara en Z1, plato desde Z-50.
; Cilindrado a 20 mm y rosca exterior con el ciclo G86.
; Da un aviso esperado: E112, porque el dibujo del ciclo G86 sigue una lectura del
; manual pendiente de validar en la maquina (duda D-019).
G90 G71 G95 G40 ; cabecera de seguridad
G54 ; origen de pieza
G92 S3000 ; limite de velocidad del cabezal
T1 D1 ; desbaste y acabado
G96 S200 M03 M41
G00 X28 Z0
G01 X0 F0.12 ; refrentado
G00 Z2
X22
G01 Z-35 F0.2 ; primera pasada
X26
G00 Z2
X20
G01 Z-35 F0.12 ; diametro de la rosca
X26
G00 X100 Z100 ; retirada para cambiar
T3 D3 ; herramienta de roscar de 60 grados
G97 S800 M03 ; roscado a revoluciones constantes
G00 X24 Z5
G86 X20 Z2 Q20 R-30 I1.53 B0.3 E0.1 D1 L0.05 C2.5 A30 ; rosca M20 x 2.5
G00 X100 Z100 ; retirada
M05
M30
