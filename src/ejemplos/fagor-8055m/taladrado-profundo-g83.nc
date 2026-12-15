; TALADRADO PROFUNDO - G83 CON TRES PASOS
; Bruto: placa de 100 x 60 x 20 mm, cara superior en Z0 y origen X0 Y0 en la esquina inferior izquierda.
; Herramienta: T1 broca de 6 mm. Cada paso de taladrado es de 6 mm (I-6) y son 3 pasos (J3): llega a Z-16.
; Sin errores. Un aviso pendiente E112 (D-030) en el G83: el manual no da los valores de INPOSW1 e INPOSW2.
G90 G17 G71 G94 G40 G80 ; cabecera de seguridad
G54 ; origen de pieza
T1 D1 M6 ; broca de 6
G43
S1000 M3
G00 X25 Y30 Z50
G83 G99 X25 Y30 Z2 I-6 J3 F90 ; primer agujero, vuelve al plano de referencia Z2
X75 ; segundo agujero con los mismos datos
G80
G00 Z50
M5
M30
