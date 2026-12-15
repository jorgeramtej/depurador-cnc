(SINTETICO)
(Prueba: G00 cancela el ciclo fijo - pag. 463: los X siguientes ya no taladran)
G00 G90 G17 G21 G40 G49 G80 G54
T1 M06
S1000 M03
G00 X20. Y15.
G43 H01 Z50.
G81 G99 Z-12. R2. F120.
G00 X50.
X80.
G00 Z50.
M05
M30
