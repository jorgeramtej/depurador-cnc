(SINTETICO)
(Prueba: E050 pendiente de validar D-051, G81 sin plano R solo da un aviso y el ciclo no se dibuja)
G00 G90 G17 G21 G40 G49 G80 G54
T1 M06
S1000 M03
G00 X20. Y15.
G43 H01 Z50.
G81 G99 Z-12. F120.
G80
G00 Z50.
M05
M30
