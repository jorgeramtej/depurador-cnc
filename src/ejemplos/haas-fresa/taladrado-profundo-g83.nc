%
O0012 (TALADRADO PROFUNDO - G83 CON Q)
(Bruto: placa de 100 x 60 x 20 mm, Z0 en la cara superior y X0 Y0 en la esquina inferior izquierda)
(T1: broca de 8 mm. Basado en el ejemplo G83 del manual de fresadora, pag. 414)
(Q es la profundidad de cada picoteo: 5 mm por vez hasta Z-16)
(Avisos esperados: E112, pendientes de validar en la maquina)
G00 G90 G17 G21 G40 G49 G80 G54
T1 M06
G00 X25. Y30.
S1000 M03
G43 H01 Z10.
G83 G99 Z-16. Q5. R2. F100. (picoteo normal, vuelve al plano R en cada picoteo)
X50.
X75.
G80
G00 Z50.
G49 (anula el corrector de longitud)
M05
M30
%
