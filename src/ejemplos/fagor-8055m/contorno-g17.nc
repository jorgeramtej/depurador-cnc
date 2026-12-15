; CONTORNO EN EL PLANO XY - G01 Y G03 CON COMPENSACION DE LONGITUD
; Bruto: placa de 100 x 80 x 20 mm, cara superior en Z0 y origen X0 Y0 en la esquina inferior izquierda.
; Herramienta: T1 fresa de 10 mm. La trayectoria es la del centro de la fresa: rectangulo de 60 x 40 con esquinas de R10.
; Sin errores ni avisos esperados.
G90 G17 G71 G94 G40 G80 ; cabecera de seguridad
G54 ; origen de pieza
T1 D1 M6 ; fresa de 10
G43
S2000 M3
G00 X20 Y30 Z50
G00 Z5
G01 Z-5 F80 ; entrada en vertical
G01 Y20 F200 ; esquina inferior izquierda de la trayectoria
X70
G03 X80 Y30 I0 J10 ; esquina inferior derecha
G01 Y50
G03 X70 Y60 I-10 J0 ; esquina superior derecha
G01 X30
G03 X20 Y50 I0 J-10 ; esquina superior izquierda
G01 Y30
G00 Z50
M5
M30
