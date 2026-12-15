# Dudas sobre los manuales

Este fichero recoge **solo lo que los manuales no dejan claro**. Cada entrada indica dónde está la duda, qué hace la herramienta mientras tanto y cómo comprobarlo en una máquina. Los datos de las máquinas reales del centro (versión de software, parámetros) no van aquí.

Formato de cada entrada: título `## D-NNN · máquina · asunto` y los campos Dónde, Qué no está claro, Qué hace la herramienta mientras tanto, Cómo comprobarlo en la máquina y Resultado.

Las pruebas completas, con programas ya escritos y normas de seguridad, están en [la hoja de pruebas](hoja-de-pruebas/HOJA-DE-PRUEBAS.pdf). Para ir a la máquina usa esos programas, no los fragmentos sueltos de este fichero, y siempre en simulación gráfica. La hoja se genera con `node herramientas/hoja-pruebas.mjs`.

## D-001 · 8055T · valor numérico de verdadero y falso
- Dónde: manual 8055T, págs. 469 y 472, apartados 11.4 y 11.5.2
- Qué no está claro: el manual dice que el resultado de una expresión relacional es «verdadero o falso», pero no dice qué número es cada uno (¿1 y 0?) cuando se usan dentro de una expresión aritmética.
- Qué hace la herramienta mientras tanto: `evaluar` devuelve `funcionNoSoportada` para EQ, NE, GT, GE, LT y LE; `evaluarCondicion` los evalúa como booleano sin asignarles número.
- Cómo comprobarlo en la máquina: ejecutar `(P1 = (P2 EQ 3))` con P2=3 y con P2=4, y mirar P1.
- Resultado: (pendiente)

## D-002 · 8055T · MOD con negativos y EXP con base negativa
- Dónde: manual 8055T, pág. 469, apartado 11.4 (operadores aritméticos)
- Qué no está claro: el manual solo da `7 MOD 4 → 3` y `2 EXP 3 → 8`. No dice el signo del resto con operandos negativos, ni qué ocurre con `(-8) EXP 0.5`.
- Qué hace la herramienta mientras tanto: `funcionNoSoportada` si algún operando de MOD es negativo o si la base de EXP es negativa con exponente no entero. `a MOD 0` y `0 EXP negativo` dan `division0`.
- Cómo comprobarlo en la máquina: ejecutar `(P1 = -7 MOD 4)`, `(P2 = 7 MOD -4)` y `(P3 = -8 EXP 0.5)` y mirar los resultados o el error.
- Resultado: (pendiente)

## D-003 · 8055T · NOT, AND, OR y XOR: lógicos o binarios
- Dónde: manual 8055T, págs. 469-470, apartados 11.4 y de conversión a 32 bits
- Qué no está claro: los operadores «actúan como lógicos entre condiciones y como binarios entre variables». No se dice cuál se aplica a `NOT P2` (¿lógico o complemento a 32 bits?), ni si el resultado binario con el bit 31 activo es positivo o negativo (ejemplo del manual: `AND $FFFFFFFE`). Tampoco se documenta la anchura de AND/OR/XOR: la frase de «32 bits» (cap. 14, hacia la pág. 470) solo cubre BIN y BCD, así que los 32 bits para AND/OR/XOR son un supuesto.
- Qué hace la herramienta mientras tanto: `NOT` sobre un número da `funcionNoSoportada`. AND, OR y XOR entre números actúan bit a bit SUPONIENDO enteros de 32 bits (de 0 a 4294967295, supuesto no documentado) y devuelven un valor sin signo; fuera de ese rango, `funcionNoSoportada`. `evaluarCondicion` solo une condiciones relacionales.
- Cómo comprobarlo en la máquina: ejecutar `(P1 = NOT 1)`, `(P2 = NOT 0)` y `(P3 = $FFFFFFFF AND $FFFFFFFE)` y mirar los valores.
- Resultado: (pendiente)

## D-004 · 8055T · argumentos fuera de dominio de las funciones
- Dónde: manual 8055T, pág. 470, apartado 11.4 (funciones trigonométricas y otras)
- Qué no está claro: no se indica el comportamiento de `TAN 90`, `ASIN 2`, `ACOS 2`, `ARG(0,0)`, `LOG 0`, `LOG -1` ni `SQRT -1`.
- Qué hace la herramienta mientras tanto: `funcionNoSoportada` con el nombre de la función.
- Cómo comprobarlo en la máquina: ejecutar cada caso y anotar si el CNC da error o un valor.
- Resultado: (pendiente)

## D-005 · 8055T · ROUND, FIX, FUP y BCD en casos límite
- Dónde: manual 8055T, pág. 470, apartado 11.4 (otras funciones)
- Qué no está claro: `ROUND` de un valor con parte decimal exactamente .5 (`ROUND 2.5`); `FIX` y `FUP` con números negativos (¿«parte entera» hacia cero o hacia abajo?); `BCD` con negativos, con decimales o con más de 8 dígitos.
- Qué hace la herramienta mientras tanto: `funcionNoSoportada` en esos casos.
- Cómo comprobarlo en la máquina: ejecutar `ROUND 2.5`, `ROUND -2.5`, `FIX -5.4`, `FUP -5.4`, `BCD -1` y `BCD 12.5`.
- Resultado: (pendiente)

## D-006 · 8055T · función BIN con un argumento decimal
- Dónde: manual 8055T, pág. 470, apartado 11.4 (otras funciones)
- Qué no está claro: el único ejemplo es `BIN $AB → 171`, con un argumento hexadecimal, y no se explica qué devuelve con un argumento decimal.
- Qué hace la herramienta mientras tanto: `BIN` da siempre `funcionNoSoportada`.
- Cómo comprobarlo en la máquina: ejecutar `(P1 = BIN 171)` y `(P2 = BIN $AB)` y comparar.
- Resultado: (pendiente)

## D-007 · 8055T · EXP como función (e elevado a x) y LN
- Dónde: manual 8055T, págs. 469-471; el analizador compartido con Haas reconoce `EXP[x]` como función
- Qué no está claro: en el 8055T `EXP` aparece solo como operador (`2 EXP 3`), y `LN` no aparece. No hay forma documentada de calcular e^x ni el logaritmo natural.
- Qué hace la herramienta mientras tanto: `EXP` usado como función y variables del sistema (POSX, ORGX…) dan `funcionNoSoportada` con su nombre. `LN` se retiró de las funciones del analizador.
- Cómo comprobarlo en la máquina: ejecutar `(P1 = EXP 1)` y `(P2 = LN 2)` y ver si el CNC los acepta.
- Resultado: (pendiente)

## D-008 · 8055T y 8055M · movimiento (G00 o G01) al encender
- Dónde: manual 8055T, págs. 292-293 (apartados 6.1 y 6.2) y tabla de funciones G de la pág. 274 (G00 y G01 con «?»); manual 8055M, pág. 81 (apartado 6.1, G00: mismo texto con el parámetro «IMOVE»)
- Qué no está claro: el manual dice que al encender, tras M02, M30, emergencia o reset, el CNC asume G00 o G01 «según se personalice el parámetro máquina general IMOVE», pero no presenta ningún valor como estándar, y sus ejemplos o programan G00/G01 de forma explícita o no dicen qué movimiento hacen los bloques sin función G (págs. 254, 259 y 268). No hay forma de decidir, con el manual de programación, qué hace un bloque como `X20 Z5` (en el 8055M, `X20 Y5`) al principio de un programa.
- Qué hace la herramienta mientras tanto: la opción de máquina `movimientoInicial` (estado pendiente) no tiene valor por defecto: mientras el alumno no la fije en la configuración, un bloque sin G00/G01 previo da `movimientoIndefinido` (E013, aviso pendiente) y no se dibuja ningún tramo; la aplicación la muestra como «Sin definir (pendiente de validar)» y no se la pasa al validador. Solo si el alumno elige G00 o G01 se aplica ese valor.
- Cómo comprobarlo en la máquina: consultar el valor de fábrica de «IMOVE» en el manual de instalación del 8055T o, tras un reset, ejecutar `X…` sin función G en modo simulación y ver si el movimiento es rápido o con avance.
- Resultado: (pendiente)

## D-009 · 8055T · G88: ¿es obligatorio el parámetro D?
- Dónde: manual 8055T, pág. 403, apartado 9.11 (G88, ranurado en el eje X); comparar con la pág. 405 (G89)
- Qué no está claro: en G88, D «Define la distancia de seguridad y se programará mediante un valor positivo expresado en radios», sin decir qué valor toma si no se programa (leído en el PDF). En G89 la misma D dice «Si no se programa, se tomará el valor 0». No se sabe si en G88 la D es obligatoria o también vale 0 por omisión.
- Qué hace la herramienta mientras tanto: el ciclo G88 y su código quedan pendientes; D figura como obligatorio por la lectura literal, así que su falta da como mucho un aviso. Sin D, el intérprete da `cicloIncompleto` con esta duda y el texto «Comportamiento pendiente de validar en la máquina.», y no dibuja el ciclo.
- Cómo comprobarlo en la máquina: ejecutar en simulación un G88 completo sin D y ver si el CNC da error o lo acepta (y con qué distancia de seguridad).
- Resultado: (pendiente)

## D-010 · 8055T · G87: eje de referencia del ángulo de penetración A
- Dónde: manual 8055T, págs. 398 y 400, apartado 9.10 (G87, roscado frontal)
- Qué no está claro: el texto de A dice «Estará referido al eje X», igual que en G86 (pág. 396). Pero en el roscado frontal la penetración es según Z (las profundizaciones B van «según el eje Z», pág. 398), y en las figuras de la pág. 400 el ángulo A se mide desde la línea de penetración horizontal, mientras que en las de G86 (pág. 395) esa línea es vertical. Texto y figura no coinciden.
- Qué hace la herramienta mientras tanto: el ciclo G87 queda pendiente. Con A distinto de 0, el ángulo se mide desde el eje de penetración Z, como en la figura (cada pasada se desplaza h·tan A según X); esas pasadas llevan la marca de la duda y el bloque, un aviso `pendienteValidar`. Con A0 no hay aviso.
- Cómo comprobarlo en la máquina: simular un G87 con A30 y con A0 y comparar en el gráfico la dirección de entrada de las pasadas respecto a los ejes X y Z.
- Resultado: (pendiente)

## D-011 · 8055T · sentido de G02/G03 en el plano ZX — resuelta
- Dónde: manual 8055T, pág. 294, apartado 6.3 (interpolación circular, G02 y G03)
- Resultado: resuelta. La figura de la pág. 294 fija el sentido de G02 y G03 respecto al sistema de coordenadas, referido al movimiento de la herramienta sobre la pieza; la herramienta la sigue y no queda nada pendiente.

## D-012 · 8055T · unidades de I/J/K con G06 (parámetro DFORMAT)
- Dónde: manual 8055T, pág. 299 (apartado 6.4, G06)
- Qué no está claro: con G06 las cotas absolutas del centro van en radios o diámetros «dependiendo de» el parámetro máquina de ejes DFORMAT, sin valor por defecto indicado.
- Qué hace la herramienta mientras tanto: se tratan como radios.
- Cómo comprobarlo en la máquina: consultar DFORMAT o simular un G06 con X en diámetros y ver dónde queda el centro.
- Resultado: (pendiente)

## D-013 · 8055T · G66, G68, G69, G81, G82, G84 y G85: disposiciones distintas de la de las figuras
- Dónde: manual 8055T, págs. 376-393 (apartados 9.4, 9.5, 9.7 y 9.8), figuras de funcionamiento y consideraciones; págs. 352-375 (G66, G68 y G69, apartados 9.1-9.3)
- Qué no está claro: todas las figuras muestran un mecanizado exterior con el punto de llamada a la derecha (Z mayor) y por encima (X mayor) del perfil. El manual no dice cómo trabaja el ciclo en un interior (punto de llamada con X menor que el perfil) o hacia Z positivo, ni qué es exactamente una «posición incorrecta» de la herramienta más allá de las distancias mínimas L y M (págs. 379, 383, 389 y 393).
- Qué hace la herramienta mientras tanto: aplica la figura por simetría. El sentido de profundización es el que va del punto inicial (X,Z) al final (R,Q), y el de pasada el que va del punto final al inicial, según el eje de cada ciclo. Si el perfil no lo decide (tramo paralelo a un eje), lo decide el punto de llamada. Las distancias mínimas se exigen en ese sentido: un punto de llamada al otro lado da `cicloInvalido`. Si el punto de llamada está sobre el perfil, no se dibuja (`noSimulado`). En cualquier disposición distinta de la de las figuras, todos los tramos del ciclo llevan la marca de la duda y el bloque, un aviso `pendienteValidar`.
  En G66, G68 y G69 (Tarea 1.12) la herramienta solo dibuja la disposición de las figuras: el perfil va de P0 (abajo a la derecha) a Pn (arriba a la izquierda) y el punto de llamada queda por encima y a la derecha del perfil (en G69, con X y Z cambiados). Con el punto de llamada en otro lado (por ejemplo, un interior) no dibuja el ciclo (`noSimulado` con esta duda).
- Cómo comprobarlo en la máquina: simular un G81 interior (por ejemplo, `G00 X10 Z60` y `G81 X40 Z50 Q20 R20 C2`) y un G81 hacia Z positivo, y comparar las pasadas del gráfico con las de la herramienta. Lo mismo con un G68 interior.
- Resultado: (pendiente)

## D-014 · 8055T · G68, G69, G81, G82, G84 y G85: unidades de D con cotas en diámetros
- Dónde: manual 8055T, págs. 376-377, 380-381, 386-387 y 390-391 (parámetro D); págs. 359 y 367 (D de G68 y G69)
- Qué no está claro: C (G81, G84), L e I se programan «en radios», pero de D solo se dice que es «la distancia de seguridad». No se sabe si con cotas en diámetros D va en radios o en diámetros.
- Qué hace la herramienta mientras tanto: toma D en radios, porque así la retirada es de verdad a 45° (D según X igual a D según Z). Con cotas en diámetros y D distinta de 0, la retirada y el retroceso de cada pasada llevan la marca de la duda y el bloque, un aviso `pendienteValidar`.
  Igual en G68 y G69: con cotas en diámetros y D distinta de 0, la retirada a 45° de cada pasada lleva la marca.
- Cómo comprobarlo en la máquina: con cotas en diámetros, simular un G81 (o un G68) con D5 y medir en el gráfico cuánto sube la herramienta según X en la retirada (5 mm de radio o 2,5 mm).
- Resultado: (pendiente)

## D-015 · 8055T · G66-G89: valores negativos de C, D, I, L, M, E y J
- Dónde: manual 8055T, págs. 376-377 (G81) y equivalentes de G82, G84 y G85; págs. 394-406 (G86-G89); págs. 352, 359 y 367 (G66, G68 y G69)
- Qué no está claro: el manual dice que C = 0 da error y que en G81 y G84 C es «un valor positivo», pero no dice qué hace el CNC con C negativo (en G82 y G85 ni siquiera pide que sea positivo), ni con D, L o M negativos. Una demasía negativa haría que el desbaste cortara más allá del perfil.
- Qué hace la herramienta mientras tanto: no dibuja el ciclo (`noSimulado`, como mucho aviso) y la posición sigue en el punto de llamada. Lo mismo en G86 y G87 con E o J negativos (allí la posición pasa al punto de aproximación, págs. 397 y 402) y en G88 y G89 con C o D negativos (págs. 403 y 405). En G68 y G69 con C o D negativos y en G66 con C o I negativos tampoco se dibuja. En G66, G68 y G69, L y M negativas sí tienen significado (acabado en arista matada, G05, págs. 352, 359 y 367): ver D-022.
- Cómo comprobarlo en la máquina: simular un G81 con C-2, otro con L-1 y otro con D-1, y anotar si el CNC da error o qué dibuja.
- Resultado: (pendiente)

## D-016 · 8055T · G84 y G85: sentido del arco y arcos poco habituales
- Dónde: manual 8055T, págs. 386-393 (apartados 9.7 y 9.8, parámetros I y K y figuras)
- Qué no está claro: el arco del perfil se define con su punto inicial, su punto final y el centro (I, K), pero no se programa el sentido (G02 o G03). Con esos datos hay dos arcos posibles. Las figuras solo muestran cuartos de circunferencia, uno convexo (G84) y uno cóncavo (G85). Tampoco se dice qué pasa con una semicircunferencia, con un arco que tiene un máximo o un mínimo según el eje de profundización (la pasada cortaría el arco dos veces) ni cómo se mantienen las demasías L y M en un arco.
- Qué hace la herramienta mientras tanto: recorre el arco menor de 180° (el de las figuras). Con una semicircunferencia o con un arco que cambia de sentido según el eje de profundización, no dibuja el ciclo (`noSimulado`). Las demasías desplazan el arco L según X y M según Z, sin cambiar el radio. Así el perfil desplazado pasa por los extremos desplazados, que es lo que muestran las figuras. Con L o M distintas de 0, el desbaste y la pasada final de desbaste llevan la marca de la duda y el bloque, un aviso `pendienteValidar`. El arco menor de 180° (el de las figuras) no da aviso.
- Cómo comprobarlo en la máquina: simular un G84 cuyo arco mida más de 180° (y otro de 180° justos) y ver qué arco dibuja el CNC o si da error; con L y M distintos, comparar la última pasada con el arco.
- Resultado: (pendiente)

## D-017 · 8055T · G83: último paso del taladrado, retroceso H, acercamiento C y negativos
- Dónde: manual 8055T, págs. 384-385 (apartado 9.6, parámetros y funcionamiento básico)
- Qué no está claro: (1) El manual no dice qué pasa en el taladrado cuando B no divide a I: si el último paso es más corto o si se pasa de I. Tampoco qué pasa si B es mayor que I. (2) El retroceso H «tras cada taladrado» no se limita en el punto de aproximación: con H grande la herramienta sale más allá de él. (3) Con C ≥ H, la «aproximación en rápido hasta una distancia C del paso de taladrado anterior» aleja la herramienta de la pieza en vez de acercarla. (4) No se dice qué hace el CNC con B, D, H o C negativos. (Lo que antes era la duda del roscado con macho quedó resuelto: la figura B=0 de la pág. 384 acota la entrada con I y el texto dice que el retroceso es en avance de trabajo.)
- Qué hace la herramienta mientras tanto: (1) ningún paso pasa de la profundidad I: el paso que llegaría más allá se acorta; (2) retrocede H aunque pase del punto de aproximación; (3) hace el movimiento tal como lo describe el texto. En los tres casos el tramo afectado lleva la marca de la duda y el bloque, un aviso `pendienteValidar`. (4) Con negativos no dibuja el ciclo (`noSimulado`) y la posición final es el punto de aproximación.
- Cómo comprobarlo en la máquina: simular `G83 X0 Z0 I20 B8 D2` y ver si el tercer paso acaba en Z-20 o en Z-24; simular `G83 X0 Z0 I16 B8 D2 H12 C13` y mirar dónde retrocede y hacia dónde se acerca.
- Resultado: (pendiente)

## D-018 · 8055T · G81-G85: orden de las pasadas finales con F y H a la vez
- Dónde: manual 8055T, págs. 377-379 (G81) y equivalentes de G82, G84 y G85
- Qué no está claro: el camino de cada pasada final se ve en las figuras: la de la pág. 377 para la de desbaste y la de la pág. 379 para la de acabado. Pero cuando se programan F y H a la vez, el manual no dice si la pasada final de desbaste se hace antes que la de acabado.
- Qué hace la herramienta mientras tanto: hace primero la pasada final de desbaste (F) y después la de acabado (H). Las dos llevan la marca de la duda y el bloque, un aviso `pendienteValidar`. Con solo una de ellas no hay aviso.
- Cómo comprobarlo en la máquina: simular un G81 con F y H y ver el orden de las dos últimas pasadas.
- Resultado: (pendiente)

## D-019 · 8055T · G86-G87: traslación de las pasadas según el ángulo de penetración A
- Dónde: manual 8055T, págs. 394, 396 y 397 (G86) y 398, 400 y 402 (G87)
- Qué se ve en las figuras (págs. 394 y 398):
  - La pasada más honda empieza en el punto inicial (Z,X) y las menos hondas empiezan más fuera, lejos de (R,Q). Al profundizar, la entrada se acerca a (R,Q), en una recta paralela a la de trazos del ángulo A.
  - En el extremo de (R,Q) las pasadas más hondas también acaban más cerca de R: la pasada entera va trasladada.
  - La entrada son caídas radiales (según X en G86, según Z en G87) desde la paralela a distancia D, prolongada hacia fuera.
- Qué no está claro:
  - La fórmula exacta de la traslación y su anclaje: si la pasada sin trasladar es la de acabado (a I) o la última de desbaste (a I − |L|). El manual no da cotas.
  - En qué flanco empieza el zig-zag (A negativo, pág. 396). Con el mismo anclaje, las pasadas del flanco de (R,Q) acaban más allá de R, (I − h)·tan|A|; el manual no dice si el CNC lo evita.
  - Con A de 90° o más, la herramienta no podría penetrar.
- Qué hace la herramienta mientras tanto:
  - Traslada cada pasada a la profundidad h, entera (entrada, final y salida J), (I − h)·tan|A| según el eje de la rosca, hacia fuera de (R,Q). La pasada a I va del punto inicial al final.
  - Entrada: en rápido por la paralela a distancia D hasta encima de la entrada y caída radial.
  - Zig-zag: las pasadas impares van hacia fuera y las pares hacia (R,Q).
  - Las pasadas trasladadas llevan la marca de la duda y el bloque, un aviso `pendienteValidar`. Con |A| ≥ 90° no se dibuja el ciclo (`noSimulado`). Con A0 no hay aviso.
- Cómo comprobarlo en la máquina: simular un G86 con A30, otro con A-30 y otro con A0 y medir en el gráfico la cota Z de entrada y de final de cada pasada.
- Resultado: (pendiente)

## D-020 · 8055T · G86-G87: geometría de la salida de rosca J
- Dónde: manual 8055T, págs. 394 y 396 (G86) y 398 y 400 (G87)
- Qué no está claro: J es la distancia del punto final (R,Q) a la que empieza la salida de la rosca, pero el manual no dice cómo es la salida. En la figura de la pág. 394 se ven rectas inclinadas que salen de cada pasada y terminan cerca de la cota del punto final, sin cotas.
- Qué hace la herramienta mientras tanto: la salida es una recta en avance desde la pasada, a J del punto final, hasta la superficie de la rosca en la cota del punto final. Desde allí se retrocede en rápido a la distancia D y se vuelve, por la paralela a la rosca, al punto de aproximación. Los tramos de salida llevan la marca de la duda y el bloque, un aviso `pendienteValidar`. Con J más larga que la rosca no se dibuja el ciclo (`noSimulado`). Sin J (o J0) no hay aviso.
- Cómo comprobarlo en la máquina: simular un G86 con J5 y comparar en el gráfico el final de cada pasada.
- Resultado: (pendiente)

## D-021 · 8055T · G88-G89: punto de referencia de la cuchilla y anchura NOSEW
- Dónde: manual 8055T, págs. 403-404 (G88) y 405-406 (G89)
- Qué no está claro: en las figuras de las págs. 403 y 405 la última penetración queda antes del punto final (R,Q), a la anchura de la cuchilla. El manual dice que da error si la anchura de la ranura es menor que la de la cuchilla (NOSEW), pero no dice:
  - qué punto de la cuchilla sigue la cota programada;
  - cómo se compensa la anchura en el reparto de las penetraciones.
- Qué hace la herramienta mientras tanto:
  - No simula la anchura de la cuchilla, porque no conoce la tabla de herramientas.
  - Dibuja las penetraciones con paso igual, del punto inicial al final, para el punto de referencia de la herramienta. La última llega hasta (R,Q).
  - Los tramos de la última penetración llevan la marca de la duda y el bloque, un aviso `pendienteValidar`.
  - No comprueba el error «anchura menor que NOSEW».
  - Sin C, el paso es NOSEW y no se dibuja (`noSimulado`).
- Cómo comprobarlo en la máquina: simular un G88 con una cuchilla de anchura conocida y medir en el gráfico la cota Z de la primera y de la última penetración.
- Resultado: (pendiente)

## D-022 · 8055T · G66, G68 y G69: lectura del perfil, demasías y caminos en rápido
- Dónde: manual 8055T, págs. 352-375 (apartados 9.1-9.3): parámetros, «Sintaxis de programación de perfiles» (págs. 357, 365 y 374) y consideraciones (págs. 358, 366 y 375)
- Qué no está claro:
  - Si el CNC salta los bloques del perfil cuando la ejecución normal del programa llega a ellos. El manual solo dice que el perfil está entre las etiquetas S y E del mismo programa (o en otro, Q).
  - Cómo es exactamente la demasía con L y M distintas: la figura de la pág. 360 la dibuja paralela a los ejes (M según Z, L según X), sin decir qué pasa en los tramos inclinados y en las esquinas.
  - Qué hace el CNC con L o M negativas, aparte de acabar en arista matada (G05).
  - Cómo se desbasta un perfil que baja de su punto inicial o pasa a la izquierda de su punto final.
  - Qué camino siguen los rápidos al punto inicial del perfil y de vuelta al punto de llamada en el acabado si la diagonal de las figuras atravesara la pieza.
  - La herramienta (su forma, «perfil más próximo» en G66 sin A) y la compensación de radio en el acabado.
- Qué hace la herramienta mientras tanto:
  - No cambia el flujo del programa: los bloques del perfil se ejecutan si se llega a ellos (lo normal es ponerlos tras M30 o saltarlos con GOTO). Si el flujo normal ejecuta un bloque que un ciclo ya leyó como perfil, ese bloque lleva, una sola vez, un aviso `pendienteValidar` con esta duda.
  - Límite: si el flujo llega al perfil ANTES del ciclo que lo usa, todavía no se sabe que es un perfil y no hay aviso. No se analiza el programa por adelantado: las etiquetas S y E pueden depender de parámetros calculados durante la ejecución.
  - Demasía: con M, una caja ±M según Z y ±L según X alrededor del perfil (figura de la pág. 360); sin M, la demasía L constante (circunferencia de radio L), que es lo que dice el texto.
  - L o M negativas: usa su valor absoluto; todos los tramos llevan la marca de la duda y el bloque, un aviso `pendienteValidar`. No simula G05.
  - Perfil que baja de P0 o pasa a la izquierda de Pn, contorno con las demasías que no se puede calcular o rápido que atravesaría la pieza: no dibuja el ciclo (`noSimulado`).
  - Acabado: si la diagonal atravesara la pieza, va en dos rápidos (primero según el eje de las pasadas) y los marca con esta duda.
  - No simula la herramienta ni la compensación de radio: el acabado se dibuja sobre el perfil programado.
- Cómo comprobarlo en la máquina: simular un G68 con el perfil tras M30 y otro con el perfil en mitad del programa sin GOTO; un G68 con L1 M3 sobre un perfil con un tramo a 45° y medir la demasía en el gráfico; un G68 con L-1.
- Resultado: (pendiente)

## D-023 · 8055T · G68 y G69: entrada, salida y orden de los canales
- Dónde: manual 8055T, págs. 362-364 (G68) y 370-372 (G69), figuras de los canales
- Qué está claro: el punto 1 es «el punto en que se interrumpió el mecanizado del perfil» (pág. 363). En las figuras de las págs. 362-363 queda en el flanco derecho del canal, al final de la pasada principal que el canal dejó cortada. Desde él se sigue en G01 el contorno hasta la profundidad de pasada (1-2) y se hacen las pasadas 2-3, 3-4 y 4-5.
- Qué no está claro:
  - por qué camino se llega al punto 1 desde donde acaba el desbaste principal;
  - cómo se sale del canal al terminarlo;
  - en qué orden se mecanizan varios canales, los que están uno junto a otro o los que hay dentro de otro canal;
  - qué hace el CNC con una zona a la que las pasadas no llegan desde arriba o con dos zonas que se unen por debajo.
- Qué hace la herramienta mientras tanto:
  - Entrada: en rápido por la vertical del punto de llamada hasta el nivel de la pasada interrumpida y por esa pasada (ya mecanizada) hasta 1; después, en avance por el contorno hasta la primera pasada (2).
  - Pasadas: 2-3 en avance; retirada según D, como en el desbaste principal; 4-5 en rápido hasta encima de 2. Para la pasada siguiente, en rápido a 2 y en avance por el contorno hasta el siguiente 2.
  - Salida: en rápido al último 2, en avance por el contorno hasta 1 y en rápido por la pasada interrumpida hasta la vertical del punto de llamada. Así ningún rápido atraviesa el material que deja el desbaste principal.
  - Orden: de derecha a izquierda. Un canal sin una pasada principal interrumpida a su derecha (junto a otro canal o dentro de otro) no se dibuja (`noSimulado`).
  - Todos los tramos de los canales llevan la marca de la duda y el bloque, un aviso `pendienteValidar`. Las zonas inaccesibles o que se unen no se dibujan (`noSimulado`), y si un rápido atravesara la pieza, tampoco.
- Cómo comprobarlo en la máquina: simular un G68 con un canal (por ejemplo, el perfil de la prueba «pico entre dos pasadas» de `tests/dialectos/fagor-8055t-ciclos-perfil.test.ts`) y otro con dos canales, y comparar la entrada, la salida y el orden con el gráfico.
- Resultado: (pendiente)

## D-024 · 8055T · G66: forma y reparto de las pasadas de seguimiento de perfil
- Dónde: manual 8055T, págs. 352-358 (apartado 9.1)
- Qué no está claro:
  - Sin M, el manual dice que las pasadas son equidistantes, pero no da su número ni la cota de la primera. Las figuras de las págs. 354-356 las dibujan paralelas al perfil.
  - La frase «sin superar la cota máxima programada» para un último tramo inclinado o curvo.
  - Con M, cómo se reparten las pasadas (no son equidistantes).
  - Sin A, qué eje principal elige el CNC según la herramienta.
  - Cuándo considera el CNC que la vuelta 3-1 chocaría y hace 3-4 y 4-1.
- Qué hace la herramienta mientras tanto:
  - Pasadas paralelas al perfil (circunferencia de radio d) a d = I − C, I − 2C… mientras d sea mayor que L, y la última a L. Si I no es mayor que L, solo el acabado (si H).
  - Cada pasada: en rápido del punto de llamada al inicio de la pasada (1-2), en avance por el perfil desplazado (2-3) y en rápido al punto de llamada (3-1). Si ese rápido pasara por la pieza o a menos de d del perfil, va primero según X hasta la cota del punto de llamada (3-4) y después a él (4-1).
  - No modela la «cota máxima programada».
  - Con M no dibuja el ciclo (`noSimulado`).
  - Sin A no comprueba la distancia del punto de llamada (pág. 358).
  - Todos los tramos llevan la marca de la duda y el bloque, un aviso `pendienteValidar`.
- Cómo comprobarlo en la máquina: simular el G66 de la prueba de `tests/dialectos/fagor-8055t-ciclos-perfil.test.ts` (I6 C2 L1) y contar las pasadas y su distancia al perfil; repetirlo con M1 y sin A.
- Resultado: (pendiente)

## D-025 · 8055T · G66, G68 y G69: funciones que no están en la lista del perfil
- Dónde: manual 8055T, «Sintaxis de programación de perfiles», págs. 357 (G66), 365 (G68) y 374 (G69)
- Qué no está claro: el manual da la lista de funciones que se pueden usar en el perfil (G00, G01, G02, G03, G06, G08, G09, G36, G39, G53, G70, G71, G90, G91 y G93; G05, G07 y G50 se ignoran) pero no dice qué hace el CNC con otra función (por ejemplo, G41): si da error o si la ignora. Las normas 2, 3 y 4 sí dicen que no se permiten imagen espejo, escalas, giros, traslados de origen, alto nivel y otros ciclos.
- Qué hace la herramienta mientras tanto: ignora la función, dibuja el ciclo y pone en el bloque del ciclo un aviso `pendienteValidar` con las funciones ignoradas. Lo que prohíben las normas 2, 3 y 4 sigue dando `cicloInvalido`.
- Cómo comprobarlo en la máquina: simular un G68 con un G41 (o un G94) en un bloque del perfil y anotar si el CNC da error.
- Resultado: (pendiente)

## D-026 · 8055T · M03 o M04 sin S programada (con G97)
- Dónde: manual 8055T, págs. 279 (G96), 281 (S) y 288 (M03/M04)
- Qué no está claro: con G96, el manual dice que sin S y sin una S previa el CNC muestra un error (pág. 279). Con G97 (rpm), el manual no dice a qué velocidad gira el cabezal si se programa M03 o M04 sin haber programado antes ninguna S (¿S0, la última S, la velocidad del último programa?).
- Qué hace la herramienta mientras tanto: la regla E021 avisa de que el cabezal arranca sin S; con G97 es un aviso que lleva el texto «Comportamiento pendiente de validar en la máquina.», y con G96 es un error (el manual lo dice). No se dibuja ni se calcula nada con una velocidad inventada.
- Cómo comprobarlo en la máquina: tras un reset, ejecutar `M03` en un bloque solo, sin S, en modo G97, y anotar si el cabezal arranca y a cuántas rpm.
- Resultado: (pendiente)


## D-027 · 8055T · unidades, tipo de cota y tipo de avance tras un reset
- Dónde: manual 8055T, págs. 253 (G70/G71, parámetro «INCHES»), 254 (G90/G91, «ISYSTEM») y 277 (G94/G95, «IFEED»)
- Qué no está claro: ¿qué unidades, tipo de cota y tipo de avance tiene la máquina del aula tras un reset? El manual dice que al encender, tras M02, M30, emergencia o reset el CNC asume lo que fijen esos parámetros máquina, pero no da un valor estándar; sus ejemplos van en milímetros, en cotas absolutas y con avance en mm/min.
- Qué hace la herramienta mientras tanto: las opciones `unidades`, `cotas` y `tipoAvance` tienen el estado `supuesto`: se asumen G71, G90 y G94 hasta adaptarlas a la máquina del aula (fase 7), y el alumno puede cambiarlas en la configuración, donde se muestran con el distintivo «supuesto». Al contrario que las pendientes (D-008), sí se aplican por defecto.
- Cómo comprobarlo en la máquina: consultar en la máquina del aula (o en el manual de instalación) los parámetros «INCHES», «ISYSTEM» e «IFEED», o tras un reset ejecutar un movimiento corto y ver las unidades, el tipo de cota y las unidades del avance.
- Resultado: (pendiente)

## D-028 · 8055T y 8055M · GOTO como último bloque de la parte que repite un RPT
- Dónde: manual 8055T, pág. 476, apartado 12.4 (sentencias de control de flujo: GOTO y RPT); manual 8055M, pág. 389, apartado 14.4 (describe GOTO y RPT igual y tampoco trata este caso)
- Qué no está claro: el manual dice que RPT ejecuta la parte de programa entre las dos etiquetas y que después la ejecución continúa en el bloque siguiente al RPT; y que GOTO salta al bloque de la etiqueta y la ejecución continúa a partir de él. No dice qué pasa cuando el último bloque de esa parte es un GOTO que salta: ¿se cuenta como una repetición y el CNC vuelve al principio de la parte (o tras el RPT), o el salto abandona la repetición?
- Qué hace la herramienta mientras tanto: sigue el salto y no cuenta la repetición; el RPT queda abierto y solo se repite o se cierra si la ejecución vuelve a terminar su bloque final (el límite de bloques ejecutados protege de un bucle). El intérprete pone en el bloque del GOTO un aviso `pendienteValidar` con D-028 (diagnóstico E112). Si el GOTO no salta (IF falso), el bloque termina con normalidad y no hay duda.
- Cómo comprobarlo en la máquina: ejecutar `N5 (RPT N10, N20) N3` / `M30` / `N10 G00 X10` / `N20 (GOTO N40)` / `N30 X20` / `N40 M30` en modo bloque a bloque y anotar a qué bloque pasa el CNC tras el GOTO y cuántas veces ejecuta N10.
- Resultado: (pendiente)

## D-029 · 8055M · valores iniciales tras un reset (plano, unidades, cotas, avance, movimiento y compensación de longitud)
- Dónde: manual 8055M, págs. 41 (plano, parámetro «IPLANE»), 42 («INCHES»), 43 («ISYSTEM»), 66-67 («IFEED»), 81-82 («IMOVE»), 109-110 («ICORNER») y 140 (compensación de longitud G43, parámetro «ILCOMP»)
- Qué no está claro: ¿qué plano, unidades, tipo de cota, tipo de avance, movimiento (G00 o G01), tipo de esquina (G05 o G07) y compensación de longitud tiene la máquina del aula tras un reset? El manual dice que al encender, tras M02, M30, emergencia o reset el CNC asume lo que fijen esos parámetros máquina, pero no da un valor estándar (en la tabla de funciones G aparecen con «?», págs. 62-63).
- Qué hace la herramienta mientras tanto: `plano`, `unidades`, `cotas` y `tipoAvance` tienen el estado `supuesto` (G17, G71, G90 y G94, con el distintivo «supuesto» en la configuración); `movimientoInicial` es `pendiente`, como en el 8055T (D-008): mientras el alumno no elija valor, no se aplica ninguno. La esquina y la compensación de longitud iniciales no se aplican (G43 empieza inactiva).
- Cómo comprobarlo en la máquina: consultar los parámetros «IPLANE», «INCHES», «ISYSTEM», «IFEED», «IMOVE», «ICORNER» e «ILCOMP» de la máquina del aula, o tras un reset ejecutar un movimiento corto y mirar plano, unidades, tipo de cota, avance y esquina.
- Resultado: (pendiente)

## D-030 · 8055M · G83: aproximación entre pasos de taladrado
- Dónde: manual 8055M, págs. 165-166, apartado 9.9.1 (funcionamiento básico de G83)
- Qué no está claro: tras cada paso el eje retrocede al plano de referencia y se aproxima en rápido «hasta 1 mm del paso anterior» o «hasta el doble de INPOSW2», según INPOSW1 e INPOSW2 (parámetros máquina del eje longitudinal). El manual no da sus valores, y el apartado de J (pág. 165) tiene el título «pasos para retroceder al plano de partida» pero el texto lo define como el número de pasos; el dibujo con el retroceso fijo de 1 mm no se ha podido leer en el Markdown (CALIDAD.md).
- Qué hace la herramienta mientras tanto: el ciclo se declara `pendiente`; con J pasos de profundidad I, retrocede al plano de referencia entre pasos y se aproxima 1 mm del paso anterior, con el aviso «Comportamiento pendiente de validar en la máquina.».
- Cómo comprobarlo en la máquina: ejecutar `G83 G99 X50 Y50 Z2 I-5 J3 F100` en bloque a bloque y anotar la cota a la que se aproxima en rápido cada paso, con los valores de INPOSW1 e INPOSW2 de la máquina.
- Resultado: (pendiente)

## D-031 · 8055M · G69: paso mínimo L con R distinto de 1
- Dónde: manual 8055M, pág. 154, apartado 9.6 (parámetros R y L de G69)
- Qué no está claro: con R distinto de 1 cada paso es R veces el anterior y «el CNC no permitirá pasos menores que el programado en L». No dice si da un error, o si sigue con pasos de valor L hasta la profundidad programada, ni cómo acaba el último paso si queda menos que un paso.
- Qué hace la herramienta mientras tanto: el ciclo se declara `pendiente`; los pasos no bajan de L, el último se recorta a la profundidad programada y el bloque lleva el aviso «Comportamiento pendiente de validar en la máquina.».
- Cómo comprobarlo en la máquina: ejecutar `G69 G99 Z2 I-30 B8 R0.5 L3 F100` y anotar la profundidad de cada paso y si hay error.
- Resultado: (pendiente)

## D-032 · 8055M · ciclo modal: bloque que mueve solo el eje longitudinal o solo cambia G98/G99
- Dónde: manual 8055M, págs. 145 (zona de influencia) y 150 (G98/G99 en los bloques bajo influencia del ciclo)
- Qué no está claro: el manual dice que cada bloque con movimiento de los ejes ejecuta el mecanizado y que uno sin movimiento no. No dice si cuenta como movimiento un bloque que solo mueve el eje longitudinal del ciclo (por ejemplo `Z5`), ni si un bloque con solo `G98` o `G99` repite el mecanizado.
- Qué hace la herramienta mientras tanto: se propone para la Tarea 3.2 considerar movimiento solo el de los ejes del plano de trabajo y el del eje longitudinal con un aviso `pendienteValidar`; un bloque con solo G98 o G99 no mecaniza. Comportamiento pendiente de validar en la máquina.
- Cómo comprobarlo en la máquina: tras `G81 G99 X10 Y10 Z2 I-5`, ejecutar `Z10` y después `G98` solos, y anotar si taladra.
- Resultado: (pendiente)

## D-033 · 8055M · G86: ejes de las separaciones D y E fuera del plano XY
- Dónde: manual 8055M, pág. 176, apartado 9.12 (parámetros D y E de G86)
- Qué no está claro: D es la separación de la cuchilla «según el eje X» y E «según el eje Y», pero el manual dice que los ciclos se pueden programar en otros planos (pág. 151) y no dice a qué ejes se refieren D y E con G18 o G19.
- Qué hace la herramienta mientras tanto: el ciclo se declara `pendiente`; con un plano distinto de G17 se avisa de que D y E no se simulan, con el texto «Comportamiento pendiente de validar en la máquina.».
- Cómo comprobarlo en la máquina: ejecutar `G18 G86 X10 Y10 Z2 I-5 Q90 D1 E1` y anotar según qué ejes se separa la cuchilla.
- Resultado: (pendiente)

## D-034 · 8055M · profundidad (I, J, B) de los ciclos de taladrado sin valor por defecto
- Dónde: manual 8055M, págs. 153 (G69), 158 (G81), 161 (G82), 164-165 (G83), 168 (G84), 173 (G85), 175 (G86), 178-189 (G87 y G88: I, J, K y B) y 190 (G89)
- Qué no está claro: para X, Y, Z, K y otros parámetros el manual dice qué valor toman si no se programan; para I (profundidad), J de G83 y B de G69 no dice nada, y no dice si es un error. Solo lo dice para ciclos distintos (G210: «el CNC visualizará el error», pág. 192).
- Qué hace la herramienta mientras tanto: trata esos parámetros como obligatorios y avisa de que falta uno, con el texto «Comportamiento pendiente de validar en la máquina.».
- Cómo comprobarlo en la máquina: ejecutar `G81 G99 X10 Y10 Z2` sin I y anotar si da error.
- Resultado: (pendiente)

## D-035 · 8055M · G84: tipo de roscado y profundidad sin programar
- Dónde: manual 8055M, págs. 168-169, apartado 9.10 (G84, parámetros R, I y K)
- Qué no está claro: el manual define R0 (normal), R1 y R2 (rígidos) pero no dice qué tipo de roscado se hace si no se programa R. Tampoco dice si I es obligatoria (ver D-034). La inversión del giro y las paradas dependen de los parámetros máquina SREVM05 y STOPTAP.
- Qué hace la herramienta mientras tanto: el ciclo se declara `pendiente`; se trata R omitido como R0 (roscado normal) con el aviso «Comportamiento pendiente de validar en la máquina.».
- Cómo comprobarlo en la máquina: ejecutar `G84 G99 X10 Y10 Z2 I-10 K50 F300 S500` sin R y anotar si el roscado es normal o rígido.
- Resultado: (pendiente)

## D-036 · 8055M · G79 sin ciclo fijo activo
- Dónde: manual 8055M, pág. 146, apartado 9.2.1 (G79)
- Qué no está claro: el manual describe G79 «dentro de la zona de influencia de ciclo fijo» y no dice qué ocurre si se programa sin ciclo activo (si da error o se ignora).
- Qué hace la herramienta mientras tanto: no hace nada (ni mueve ni mecaniza) y avisa con el texto «Comportamiento pendiente de validar en la máquina.».
- Cómo comprobarlo en la máquina: tras `G80`, ejecutar `G79 Z52` y anotar si el CNC da error.
- Resultado: (pendiente)

## D-037 · 8055M · G69: signo de D, I incremental y retrocesos H y C
- Dónde: manual 8055M, págs. 153-155, apartados 9.6 y 9.6.1 (parámetros I, C, D, H y J de G69)
- Qué no está claro: D es la distancia entre el plano de referencia y la superficie y «se suma a B» en la primera profundización, pero no dice en qué sentido se mide; I incremental se refiere a la superficie. Con J distinto de 0, H es una distancia de retroceso sin signo claro (con H negativo se usa su valor absoluto). Tras retroceder, el manual no dice qué hace la aproximación hasta C si el eje ya está más cerca del fondo que ese punto.
- Qué hace la herramienta mientras tanto: D se mide desde la referencia hacia el fondo; la superficie está a D de la referencia y I incremental parte de ella; H se toma en valor absoluto y sin pasar del plano de referencia; la aproximación a C solo se hace si el eje está por encima de ese punto. Los tramos llevan la duda y el aviso «Comportamiento pendiente de validar en la máquina.».
- Cómo comprobarlo en la máquina: simular el ejemplo de la pág. 156 en bloque a bloque y anotar la cota de cada profundización, de cada retroceso y de cada aproximación.
- Resultado: (pendiente)

## D-038 · 8055M · G84: vuelta tras el retroceso del roscado con desalojo
- Dónde: manual 8055M, págs. 168-169, apartado 9.10 (parámetros B y H de G84)
- Qué no está claro: el roscado con desalojo (R1, B, H) retrocede H tras cada pasada, pero el manual no describe cómo vuelve el eje a la profundidad anterior ni si hay más movimientos.
- Qué hace la herramienta mientras tanto: el retroceso y la vuelta se hacen en avance (todo el ciclo va al 100 % de F, pág. 170) hasta la profundidad anterior y después se sigue con la pasada siguiente; los tramos llevan la duda y el aviso «Comportamiento pendiente de validar en la máquina.».
- Cómo comprobarlo en la máquina: ejecutar `G84 G99 X10 Y10 Z2 I-8 R1 B4 H1 F300 S500` en bloque a bloque y anotar los movimientos del eje tras cada pasada.
- Resultado: (pendiente)

## D-039 · 8055M · G79 junto con otras funciones en el mismo bloque
- Dónde: manual 8055M, pág. 146, apartado 9.2.1 (G79)
- Qué no está claro: el manual dice «en el bloque que se define la función G79 no se podrán definir más funciones», pero no dice si el CNC da error o ignora las demás.
- Qué hace la herramienta mientras tanto: aplica G79 como siempre (sin mover ni mecanizar), mantiene las demás funciones tal como se programaron y avisa con el texto «Comportamiento pendiente de validar en la máquina.».
- Cómo comprobarlo en la máquina: con un ciclo activo, ejecutar `G79 G98 Z52` y anotar si el CNC da error.
- Resultado: (pendiente)

## D-040 · 8055M · Compensación de longitud al encender
- Dónde: manual 8055M, pág. 140, apartado 8.2 (G43, G44, G15)
- Qué no está claro: G43 es modal y se anula al encender, tras M02, M30, emergencia o reset solo si el parámetro general ILCOMP vale 0; el manual no da el valor de ILCOMP de las máquinas, así que no se sabe si un programa sin G43 arranca con la compensación activa.
- Qué hace la herramienta mientras tanto: supone la compensación desactivada al empezar y, si el programa mecaniza sin haber programado nunca G43, da un aviso (E113) con el texto «Comportamiento pendiente de validar en la máquina.».
- Cómo comprobarlo en la máquina: encender, ejecutar un bloque con T y D y un movimiento del eje longitudinal sin G43, y anotar si la cota se desplaza la longitud del corrector.
- Resultado: (pendiente)

## D-041 · 8055M · Ciclo con la referencia fuera de la partida y la profundidad
- Dónde: manual 8055M, pág. 150, apartado 9.5 (ciclos fijos de mecanizado)
- Qué no está claro: el manual describe el recorrido (rápido de la partida a la referencia, mecanizado, retroceso) pero no dice qué hace el CNC si el plano de referencia no queda entre el de partida y la profundidad. Los errores 1046 y 1049 (capítulo de la cajera con islas) se dan solo para la cajera con islas G66.
- Qué hace la herramienta mientras tanto: dibuja el ciclo como si nada y avisa (E114) con el texto «Comportamiento pendiente de validar en la máquina.».
- Cómo comprobarlo en la máquina: ejecutar `G81 G99 X10 Y10 Z2 I5 F300` desde Z10 y anotar si el CNC da error o qué recorrido hace.
- Resultado: (pendiente)

## D-042 — retirada (era una limitación del modelo, no una duda de la máquina)
- Era el material que quita una herramienta sin diámetro en la tabla (E060 en la fresa). No es una duda del manual: lo que falta es el diámetro, y E060 lo dice en su aviso («añade el diámetro de T{n} en la tabla de herramientas»). El número se conserva para que la numeración no cambie.

## D-043 · Haas · funciones y operadores de las macros fuera de lo que el manual define
- Dónde: manual HAAS-FRESA, págs. 331-334 (tabla de funciones, notas sobre ROUND, operadores aritméticos y lógicos); el torno repite el capítulo (págs. 328-331).
- Qué no está claro: (1) la columna de unidades de la tabla de funciones sale ilegible en el texto («títulos»); el ejemplo `-[COS[30]]` y el resto del manual indican grados. (2) No se dice qué ocurre con `TAN[90]`, `ASIN` o `ACOS` fuera de -1 a 1, `SQRT` de un negativo, `ROUND` de un negativo (solo se explica «parte fraccionaria ≥ 0.5 sube»), ni qué rango devuelve `ATAN` con un argumento negativo (solo dice «igual que FANUC ATAN[ ]/[1]»). (3) La forma de dos argumentos `ATAN[a]/[b]` no se describe. (4) `MOD` con negativos y `AND`, `OR`, `XOR` con negativos (solo se dice que «se usa la parte entera»). (5) `NOT`, `EXP` y `^` no figuran en las tablas de Haas. (6) Una referencia indirecta `#[expresión]` que no da un entero. (7) `ROUND` dentro de una dirección redondea a 3 decimales (pág. 332): no se simula.
- Qué hace la herramienta mientras tanto: los ángulos van en grados; los casos de (2) a (6) dan «valor no evaluable» con el texto «Comportamiento pendiente de validar en la máquina.» y la ejecución se detiene en ese bloque (no se inventa el resultado).
- Cómo comprobarlo en la máquina: ejecutar `#1=TAN[90]`, `#2=SQRT[-4]`, `#3=ROUND[-2.5]`, `#4=ATAN[-1]`, `#5=ATAN[1]/[1]`, `#6=-7 MOD 4` y `#7=-1 OR 2` y anotar el valor o la alarma.
- Resultado: (pendiente)

## D-044 · Haas · variable con valor 0.0 comparada con #0 (valor indefinido)
- Dónde: manual HAAS-FRESA, págs. 328, 336 y 339-340 (uso de variables, asignación, IF)
- Qué no está claro: `#0` «tiene el valor de indefinido o 0.0 dependiendo de su contexto». El manual usa `[#9 NE #0]` para comprobar si una variable tiene valor, pero no dice qué da esa comparación cuando la variable vale exactamente 0.0. Tampoco dice si `IF [#1]` (sin operador) con `#1` indefinida salta o no: el texto («algo distinto de 0.0, o el valor indefinido #0») admite las dos lecturas.
- Qué hace la herramienta mientras tanto: una variable indefinida es igual a `#0` y una con valor distinto de 0.0, distinta. Con valor 0.0, o con `IF [#1]` sobre una variable indefinida, no se decide: la ejecución se detiene en ese bloque (con el texto «Comportamiento pendiente de validar en la máquina.» en el primer caso).
- Cómo comprobarlo en la máquina: ejecutar `#9=0 ; IF [#9 NE #0] GOTO5 ;` y, con `#9` indefinida, `IF [#9] GOTO5 ;`, y anotar si salta.
- Resultado: (pendiente)

## D-045 · Haas torno · G71 en dos bloques
- Dónde: manual HAAS-TORNO, págs. 391-393 (G71), 393-396 (G72) y 534 (ajuste 286), apartados 7.1.31 y 7.1.32
- Qué no está claro: en G71 la letra D lleva la nota «solo usar cuando se utiliza la notación G71 de un solo bloque», lo que da a entender que existe una notación de dos bloques; pero el manual solo lista las letras de la notación de un solo bloque (D, F, I, K, P, Q, S, T, U, W) y no dice qué letras lleva el primer bloque de G71 (G72 sí lo hace: W y R, pág. 393). Lo que sí está claro es el valor por defecto de la profundidad de pasada: el ajuste 286 «se usa si el programador no especifica un código D» y su valor predeterminado es 0,100 pulgadas (pág. 534).
- Qué hace la herramienta mientras tanto: solo reconoce el G71 de un solo bloque (P y Q obligatorias). Un G71 sin P o sin Q es un ciclo incompleto (error), salvo que lleve R y le siga otro bloque del mismo ciclo con P y Q: entonces se trata como la notación de dos bloques, que da un aviso y no se simula (igual en G72, cuya notación de dos bloques sí da el manual, pág. 393). Si falta D usa el ajuste 286 con su valor predeterminado de 0,100 pulgadas (pág. 534), y lo avisa porque el ajuste puede estar cambiado en la máquina.
- Cómo comprobarlo en la máquina: ejecutar `G71 U1. R0.5` seguido de `G71 P10 Q20 U0.2 W0.1 F0.2` y anotar si la máquina lo acepta o da alarma, y qué valor usa de profundidad de pasada con `G71 P10 Q20` sin D.
- Resultado: (pendiente)

## D-046 · Haas torno · tipo 1 o tipo 2 de G72
- Dónde: manual HAAS-TORNO, pág. 396 (apartado 7.1.32, G72)
- Qué no está claro: el texto extraído dice que con el ajuste 33 en FANUC «se selecciona el Tipo 1 al tener solo un movimiento del eje X en el bloque especificado por P», pero el tipo 1 de G72 es el que no invierte el eje Z y los ejemplos del propio manual (págs. 394 y 395) llevan en el bloque P solo un movimiento de Z. La frase parece estar mal traducida o truncada (queda un «ficticio» suelto al final).
- Qué hace la herramienta mientras tanto: aplica la regla de G71 trasladada al otro eje (solo Z en el bloque P: tipo 1; X y Z: tipo 2, pág. 396) y no dibuja el ciclo hasta que haya expansor; la selección por el ajuste 33 no se simula.
- Cómo comprobarlo en la máquina: ejecutar G72 con un bloque P con solo Z y con X y Z, con el ajuste 33 en Haas y en FANUC, y anotar el recorrido de desbaste.
- Resultado: (pendiente)

## D-047 · Haas torno · signos y sentidos que solo están en las figuras
- Dónde: manual HAAS-TORNO, págs. 363-364 (G02/G03, figuras F7.8 y F7.9), 392 (relaciones de direcciones de G71, F7.22), 396 (G72), 399-406 (G74, G75 y G76), 419 (G90, relaciones de direcciones), 420 (G92) y 422 (G94)
- Qué no está claro: (1) el signo de U, W, I y K en cada cuadrante del plano ZX de G71, G72, G74, G75, G76, G90, G92 y G94 solo se ve en las figuras; el texto dice «cualquiera de los cuatro cuadrantes» y que el signo depende de la dirección de la trayectoria. (2) Desde qué lado se ve el giro horario de G02 (la figura F7.8 distingue tornos de torreta y de mesa y no sobrevive en el texto extraído).
- Qué hace la herramienta mientras tanto: no valida el signo de U, W, I, K (en los ciclos nuevos U y W se suman a la posición actual y I y K se toman con el signo programado). Para G02 y G03 supone el mismo giro que el 8055T (G02 horario con X hacia arriba y Z hacia la derecha) y lo da por pendiente de validar en la máquina.
- Cómo comprobarlo en la máquina: ejecutar un G02 y un G03 con R pequeño en el simulador gráfico del torno y anotar el sentido; ejecutar G71 con U, W, I, K de distinto signo y anotar el cuadrante que desbasta.
- Resultado: (pendiente)

## D-048 · Haas torno · valores al encender
- Dónde: manual HAAS-TORNO, pág. 462 (apartado 7.2), pág. 505 (ajuste 9) y pág. 534 (ajuste 285)
- Qué no está claro: el manual dice que cada grupo tiene un código G predeterminado que se ve en la pantalla de comandos actuales, pero no da la lista. Tampoco da el valor de fábrica del ajuste 9 (pulgadas o milímetros, que fija G20 o G21) ni del ajuste 285 (programación de X en diámetros o en radios) ni cuál de G390 y G391 está activo. Los ejemplos del manual usan G20, G99, G18 y X en diámetros (U de G71 y G90 «diámetro», I «radio», págs. 391 y 418).
- Qué hace la herramienta mientras tanto: supone G21 (milímetros), X en diámetros, plano G18 (el que exige G71, pág. 391) y G390 (X y Z absolutas, pág. 219). G170 deja el estado como está porque no conoce el valor del ajuste 285. El avance por minuto o por vuelta (G98 o G99) no se supone: si el programa no lo fija, el estado inicial no se inventa. Solo los ciclos fijos, sin G98 ni G99 programados, vuelven al plano inicial (G98) y marcan el tramo con D-049.
- Cómo comprobarlo en la máquina: apagar y encender, mirar los códigos activos en la pantalla de comandos actuales y los ajustes 9 y 285, y programar G01 sin G98 ni G99.
- Resultado: (pendiente)

## D-049 · Haas fresa · valores al encender
- Dónde: manual HAAS-FRESA, pág. 249 (G40), pág. 368 (G12 y G13), pág. 419 (G92), pág. 420 (G93), pág. 463 (apartado 7.4) y pág. 508 (ajuste 9)
- Qué no está claro: el manual de la fresa no da la lista de códigos G predeterminados de cada grupo (el torno al menos decía que existe, D-048). Solo dice que G40 es la configuración al encender (pág. 249), que el valor de desplazamiento de G92 se borra al encender (pág. 419) y que el código predeterminado de unidades depende del ajuste 9 (G20 en pulgadas, G21 en milímetros, pág. 508), sin dar el valor de fábrica. No dice qué plano (G17, G18 o G19), qué modo (G90 o G91), qué avance (G94 o G95), qué sistema de trabajo (G54) ni qué plano de retroceso de los ciclos (G98 o G99) están activos al encender. Con G00 pasa lo mismo que en el torno: no se dice cuál es el movimiento inicial. El ajuste 56 (pág. 515) restablece los códigos G modales a sus valores predeterminados con M30 o RESET, y tampoco da la lista.
- Qué hace la herramienta mientras tanto: supone G21 (milímetros), G17 (los ejemplos de G12 y G13 lo llaman «plano circular XY predeterminado», pág. 368), G90, G94 y G40 (este último sí figura en el manual). No supone G98 ni G99, ni el movimiento inicial, ni G54: si el programa no los fija, el estado inicial no se inventa.
- Cómo comprobarlo en la máquina: apagar y encender, mirar los códigos activos en la pantalla de comandos actuales y el ajuste 9, y programar un ciclo G81 sin G98 ni G99 en el primer bloque para ver a qué plano vuelve.
- Resultado: (pendiente)

## D-050 · Haas fresa · compensación de longitud con G49, H0 y M30 — resuelta
- Dónde: manual HAAS-FRESA, pág. 380 (G43), pág. 387 (G49) y pág. 476 (M30)
- Qué no estaba claro: la pág. 387 dice que H0, M30 y RESET también cancelan la compensación; la pág. 476, que desde la versión 100.16.000.1041 M30 «ya no cancela las compensaciones de longitud de herramienta»; y la pág. 380, que desde la versión 100.21.000.1100 la compensación se aplica siempre, salvo que se pida G49 o H00.
- Resultado: resuelta. Las págs. 380 y 476 describen el comportamiento por versión, y la de la pág. 387 es la descripción antigua. La fresadora del aula tiene una versión posterior a las dos: M30 no cancela la longitud y solo la quitan G49 o H00. E113 lo explica.

## D-051 · Haas fresa · R obligatoria en los ciclos fijos
- Dónde: manual HAAS-FRESA, pág. 463 (apartado 7.4) frente a las listas de parámetros de G81 a G89 (págs. 409-418) y a los programas de ejemplo de las págs. 240-241 (O40002 y O40003)
- Qué no está claro: la pág. 463 dice que «las direcciones Z, R y F son datos obligatorios para todos los ciclos preprogramados», pero las listas de parámetros de G81, G82, G83, G84, G85, G86 y G89 marcan R como opcional (con asterisco), y los dos programas de ejemplo de las págs. 240-241 llaman a G81 sin R (`G99 G91 G81 F8.15 X1.25 Z-0.3 L5`, `G99 G81 F8.15 X1.25 Z-0.2`). En el texto extraído tampoco se distingue bien dónde va el asterisco en G89 (P, X, Y).
- Qué hace la herramienta mientras tanto: sigue la regla general de la pág. 463 y trata Z, R y F como obligatorios en ciclos.json; en codigos.json R figura como obligatorio por el mismo motivo. Si en un ciclo lo único que falta es R, avisa (nunca como error) con la frase «Comportamiento pendiente de validar en la máquina.» y no dibuja el ciclo; si falta Z o F sigue siendo un error. Para G89, P se trata como opcional.
- Cómo comprobarlo en la máquina: solo en modo gráfico, simular `G81 Z-5. F100.` sin R y anotar si da alarma o usa un plano R por defecto; repetirlo con `G82` sin P.
- Resultado: (pendiente)

## D-052 · Haas fresa · recorrido de salida de G85, G86 y G89
- Dónde: manual HAAS-FRESA, págs. 416-418 (apartados 7.1.45, 7.1.46 y 7.1.47)
- Qué no está claro: el texto solo da los títulos («perforación de entrada y salida» en G85, «perforación y parada» en G86, «perforación, reposo y salida» en G89) y las figuras F7.31 a F7.33, que no se conservan en el texto extraído. De G86 se sabe que el husillo se detiene en el fondo y que la herramienta se retrae cuando ha parado (pág. 417). No se dice si la salida de G85 y de G89 es en avance o en rápido, ni si G86 retrocede en rápido.
- Qué hace la herramienta mientras tanto: G85 y G89 vuelven a R en avance y G86 sube en rápido (decisión de desarrollo, sin confirmar); los tramos de salida llevan la marca de la duda y se avisa de que el recorrido no está confirmado.
- Cómo comprobarlo en la máquina: ejecutar cada ciclo en el simulador gráfico con avance y anotar el tipo de línea (rápido o avance) del recorrido de salida.
- Resultado: (pendiente)

## D-053 · Haas fresa · modos de G73 con K y Q
- Dónde: manual HAAS-FRESA, pág. 404 (apartado 7.1.36, G73) y pág. 509 (ajuste 22)
- Qué no está claro: G73 tiene tres formas de programarse (I, J y K; K y Q; solo Q). Para I, J y K y para solo Q el texto es claro. Para K y Q dice que la herramienta «regresa al plano R después de que el número total de pasadas alcance la cantidad K», frase que no explica si K es una cantidad de profundidad o de pasadas ni cuánto retrocede entre picoteos (el ajuste 22, pág. 509, da la distancia de retroceso en G73 en general).
- Qué hace la herramienta mientras tanto: reconoce las tres formas, simula las dos claras y avisa de que la combinación de K y Q no está confirmada.
- Cómo comprobarlo en la máquina: ejecutar `G73 Z-10. R2. K3. Q2. F100.` en el simulador gráfico y anotar cuántos picoteos hace y cuándo vuelve a R.
- Resultado: (pendiente)

## D-054 · Haas torno · recorridos de G71 y G72 que el manual no describe
- Dónde: manual HAAS-TORNO, págs. 391-393 (G71), 396 (G72) y 534 (ajustes 286 y 287)
- Qué no está claro: (1) el valor de la retirada de 45° tras cada pasada: el ajuste 287 solo dice que es «la distancia entre la herramienta y el material» y no da valor por defecto ni dice si es la distancia en cada eje; (2) si la retirada de 45° y el regreso al plano de despeje son en rápido (el texto solo dice rápido para el regreso, pág. 392); (3) por dónde se acerca la herramienta a la trayectoria para rematar el corte y por dónde vuelve a la posición inicial S (el manual solo dice que acaba en S, pág. 396); (4) con I y K, «se realiza un desbaste adicional paralelo a la trayectoria» (pág. 393): no dice dónde acaban las pasadas ni dónde está la pasada paralela; (5) el desbaste de tipo II (bloque P con X y Z): tras cada pasada «sigue la trayectoria definida por PQ» y «se retrae paralelamente al eje X» (pág. 393), sin decir hasta dónde sigue la trayectoria; (6) qué hace el CNC cuando la trayectoria cambia de dirección en un eje que el tipo no admite; (7) qué movimiento de G71 va en rápido o a avance según el G del bloque P: el texto dice «a lo largo del plano de desbaste Z» (pág. 392), que por la figura F7.21 y el ejemplo 10.4 se entiende como el plano de despeje.
- Qué hace la herramienta mientras tanto: toma como retirada el valor de D en cada eje y la hace en rápido, con el regreso al plano de despeje; acerca la herramienta en rápido directo al primer punto de la trayectoria desplazada, la recorre al avance del ciclo y vuelve a S moviendo primero el eje de profundidad y después el de las pasadas. Los tramos con esas hipótesis llevan la marca de la duda. Las pasadas de G71 van siempre a avance, y el G del bloque P solo decide si la bajada a cada nivel, fuera del material, es en rápido (G00) o a avance (G01). No dibuja el ciclo con I o K, con tipo II ni con una trayectoria que cambia de dirección; lo avisa.
- Cómo comprobarlo en la máquina: ejecutar el ejemplo 10.4 (pág. 571) en el simulador gráfico con distintos valores del ajuste 287 y anotar la retirada; repetirlo con I y K (ejemplo 10.10, págs. 576-577) y con el ejemplo 10.6 (tipo II, pág. 573).
- Resultado: (pendiente)

## D-055 · Haas torno · bloques P a Q tras G71 y G72
- Dónde: manual HAAS-TORNO, págs. 389-390 (G70), 391-396 (G71 y G72) y ejemplo 10.4, págs. 571-572
- Qué no está claro: del G70 el manual dice que, tras ejecutarlo, se sigue por el bloque posterior a la llamada y no por el bloque Q (pág. 390). De G71 y G72 no dice con palabras si el control salta los bloques N de P a Q cuando el programa llega a ellos después del ciclo.
- Qué hace la herramienta mientras tanto: sigue los ejemplos del manual (págs. 394, 395 y 571 a 577). En el ejemplo 10.4 el perfil va entre el G71, que el comentario describe como «dejando margen de material», y el «G70 P1 Q2 (Pasada de acabado)»: si el perfil se ejecutara en medio, el margen se quitaría antes de la pasada de acabado. Por eso, tras G71 o G72 el programa sigue en el bloque posterior a Q, los bloques de P a Q no se ejecutan como movimientos normales y solo los recorre G70. Decisión de desarrollo a partir de esa evidencia del manual; se mantiene como punto a confirmar.
- Cómo comprobarlo en la máquina: ejecutar el ejemplo 10.4 (pág. 571) y mirar en el simulador gráfico que la herramienta no recorre la trayectoria P-Q entre el G71 y el G70.
- Resultado: (pendiente de confirmar)

## D-056 · Haas fresa · ajustes 22 y 52, vuelta al picoteo y R y Z con G91
- Dónde: manual HAAS-FRESA, págs. 404 y 413 (G73 y G83), 416 (G84), 461-463 (ciclos fijos y G91), 509 (ajuste 22) y 515 (ajuste 52); manual HAAS-TORNO, págs. 399-404 (G74 y G75), 412 (G83), 507 (ajuste 22) y 510 (ajuste 52)
- Qué no está claro: (1) el manual no da el valor de los ajustes 22 y 52; la pág. 413 dice que el ajuste 52 es la distancia por encima de R a la que sube G83 y la pág. 509 que el ajuste 22 es lo que retrocede G73 para romper la viruta; (2) la figura de G83 (F7.28) marca también el ajuste 22, pero el texto no dice cómo vuelve la broca a la profundidad anterior tras subir; (3) con G91 el texto no dice desde dónde se miden R y Z; (4) G84 lista Q (picoteo) sin describir el ciclo con picoteo. (5) En el torno el ajuste 22 se describe para G73, pero las figuras y notas de G74, G75 y G83 lo marcan como retroceso del picoteo, y el ajuste 52 es el de G83; tampoco se da su valor.
- Qué hace la herramienta mientras tanto: los ajustes valen 0 salvo que se den en la configuración (`ajuste22`, `ajuste52`, en las unidades del programa); G83 sube en rápido a R más el ajuste 52 y baja en rápido a la profundidad anterior más el ajuste 22; G73 sube el ajuste 22 en rápido y sigue en avance; con G91 se toma R desde el plano inicial y Z desde R; G84 con Q se dibuja sin picoteo. En el torno, G74, G75 y G83 leen los mismos `ajuste22` y `ajuste52` (retroceso de cada picoteo y subida sobre R). Los tramos afectados llevan la marca de la duda.
- Cómo comprobarlo en la máquina: ejecutar `G83 Z-1. Q0.25 R0.1 F15.` y `G73` con distintos valores de los ajustes 22 y 52 en el simulador gráfico; programar `G91 G81 Z-0.7 R0.1 F10.` desde Z0.5 y mirar a qué cotas baja; ejecutar `G84` con Q.
- Resultado: (pendiente)

## D-057 · Haas · reglas de depuración que el manual no respalda
- Dónde: manuales HAAS-TORNO y HAAS-FRESA, págs. 215 y 236 (programación básica), 217 y 421 (líneas de arranque seguro), 465 y 467 (códigos M), 472 y 476 (M30), 359-360 y 363-365 (G02/G03)
- Qué no está claro: (1) qué hace el control con una M que no figura en su lista; (2) cómo se escribe un número (punto decimal, coma) y qué hace con un fragmento que el analizador no entiende; (3) qué hace con un avance F ausente o F0; (4) la tolerancia con la que acepta que el punto final de un arco esté en la circunferencia; (5) qué hace cuando el programa se acaba sin M30 ni M02; (6) qué longitud usa con un G43 sin H (pág. 380: «se debe introducir una dirección H distinta de cero»); (7) qué hace con un arco imposible (sin R, I ni K; circunferencia completa con R, solo en la fresa el manual dice que «no funcionará», pág. 359; radio menor que media cuerda).
- Qué hace la herramienta mientras tanto: avisa (nunca como error) con la frase «Comportamiento pendiente de validar en la máquina.» en E001 con una M desconocida, E003, E010 (también el G70 cuya F solo está en la llamada a G71 o G72, que baja a consejo), E011, E012 (arcos imposibles; si solo se da I o K, la otra vale cero, torno pág. 365), E081 y E113 (con un G43 sin H). No activa para Haas E002 ni E013 (el manual no da la lista de letras ni qué hace con un movimiento sin G00 o G01), ni E021, E030 a E032, E042, E061, E062, E101 y E114 a E115. Sí activa, porque el manual los respalda, E022 en el torno (G96 sin G50 S, la ADVERTENCIA de la pág. 423, como aviso), E040 y E041 en la fresa (activar o desactivar la compensación de la herramienta de corte en un arco, y acabar el programa con ella activa, son alarmas según la pág. 252; también págs. 249, 256 y 362, como error) y E020 con las excepciones del manual (G84 y la dirección M03 predeterminada de los ciclos de la fresa, págs. 406-418; herramienta motorizada M133/M134 en el torno, pág. 451).
- Cómo comprobarlo en la máquina: en modo gráfico, simular un programa distinto con cada uno de esos casos (`X10,5`, G01 sin F, un arco con un punto final desplazado 0,01 y 0,05, un programa sin M30, un G43 sin H) y no probar códigos M desconocidos, que pueden accionar algo de la máquina, y anotar la alarma o el comportamiento.
- Resultado: (pendiente)

## D-058 · Haas · precedencia de AND, OR y XOR con los relacionales
- Dónde: manual HAAS-FRESA, págs. 333-335 (operadores booleanos y lógicos); el torno repite el capítulo
- Qué no está claro: el manual no da tabla de precedencia. Su ejemplo `IF [#1 AND #2 EQ #3]` se describe como «#1 AND #2 igual a #3», es decir, `[#1 AND #2] EQ #3`, lo contrario de la lectura de la herramienta (`#1 AND [#2 EQ #3]`), heredada del Fagor 8055T, donde los relacionales se evalúan antes que AND, OR y XOR.
- Qué hace la herramienta mientras tanto: sigue evaluando con esa precedencia, pero avisa (pendienteValidar, con la frase «Comportamiento pendiente de validar en la máquina.») en cada bloque que mezcla AND, OR o XOR con EQ, NE, GT, LT, GE o LE sin corchetes que los separen, y pide al alumno que añada corchetes. La aritmética (`*` y `/` antes que `+` y `-`) no cambia.
- Cómo comprobarlo en la máquina: con `#1=1 #2=2 #3=2`, ejecutar `IF [#1 AND #2 EQ #3] GOTO5` y ver si salta, y repetirlo con `#3=0`.
- Resultado: (pendiente)

## D-059 · Haas · valor de una variable sin asignar
- Dónde: manual HAAS-FRESA, pág. 328 (uso de variables); el torno repite el capítulo
- Qué no está claro: «#0 tiene el valor de indefinido o 0.0 dependiendo de su contexto»: no se dice qué valor se lee de una variable de usuario a la que nunca se asignó nada, ni en qué contexto vale 0.0 y en cuál es indefinido.
- Qué hace la herramienta mientras tanto: la ejecución se detiene en el bloque que lee la variable (incidencia variableDesconocida, E111) con el texto «Comportamiento pendiente de validar en la máquina.». En Fagor no cambia. Las comparaciones con #0 siguen como en D-044.
- Cómo comprobarlo en la máquina: ejecutar `#801=#5+1` con #5 sin asignar (nunca un movimiento con #5: podría ir a X0) y anotar la alarma o el valor usado.
- Resultado: (pendiente)

## D-060 · Haas torno · G81, G82 y G83: plano de vuelta, G98 y G99, R omitida y picoteo
- Dónde: manual HAAS-TORNO, págs. 409-413 (G81, G82 y G83), 424 (G98 y G99) y 463 (ciclos predefinidos)
- Qué no está claro: (1) a qué plano vuelve el ciclo al terminar: en la fresa G98 y G99 eligen entre el plano inicial y R, pero en el torno son avance por minuto y por vuelta; (2) el ejemplo O60821 de G82 (pág. 410) no lleva R aunque el listado la da como obligatoria; (3) G83 sin Q ni I: no se dice qué profundidad de picoteo usa.
- Qué hace la herramienta mientras tanto: vuelve siempre a la Z inicial (la de la figura de cada ciclo); sin R no se dibuja el ciclo y avisa de que falta; G83 sin Q ni I no se dibuja y lo avisa. Los tramos afectados llevan la marca de la duda.
- Cómo comprobarlo en la máquina: en el simulador gráfico, sin pieza, ejecutar `G81 Z-0.5 R0.1 F0.005`, `G82 Z-0.5 P1. F0.005` (sin R) y `G83 Z-0.5 F0.005`, con G98 y con G99, y mirar a qué Z vuelve la herramienta o qué alarma aparece.
- Resultado: (pendiente)

## D-061 · Haas torno · G90, G92 y G94: qué recuerdan entre bloques y cómo se anulan
- Dónde: manual HAAS-TORNO, págs. 408 (G80), 418-422 (G90, G92 y G94) y 463 (ciclos predefinidos)
- Qué no está claro: (1) los tres son del grupo 01 y se repiten al dar solo la X («múltiples pasadas»), pero no se dice si el ciclo guarda F, I o K de un bloque al siguiente, ni desde qué punto vuelve a empezar; (2) la pág. 408 dice que G80 cancela los ciclos, pero no menciona los del grupo 01.
- Qué hace la herramienta mientras tanto: el ciclo sigue activo hasta otro código del grupo 01 o G80; cada bloque con X, Z, U o W lo repite desde la misma posición inicial, conservando F, I y K del último bloque que los dio (los nuevos los sustituyen). Un bloque que mezcla G90, G92 o G94 con otro código del grupo 01 u otro ciclo no se simula y lo avisa.
- Cómo comprobarlo en la máquina: en el simulador gráfico, sin pieza, ejecutar `G90 X1.0 Z-1. F0.01` seguido de `X0.9`, y después `G80` y `X0.8`, y ver si el segundo bloque repite el ciclo y si G80 lo anula.
- Resultado: (pendiente)

## D-062 · Haas torno · G94: K en Z o en X
- Dónde: manual HAAS-TORNO, págs. 421-422 (G94, figuras F7.50 y F7.51)
- Qué no está claro: el texto dice que K se suma «al valor de X en el objetivo», pero el listado de parámetros y la figura lo describen como la conicidad en Z.
- Qué hace la herramienta mientras tanto: toma K en Z (aproximación de entrada del ciclo desplazada K en Z) y marca los tramos con la duda.
- Cómo comprobarlo en la máquina: ejecutar `G94 X0.5 Z-0.2 K0.1 F0.01` en el simulador gráfico y mirar si el corte es inclinado en Z o en X.
- Resultado: (pendiente)

## D-063 · Haas torno · chaflán de salida de rosca en G76 y G92, vuelta y paso con G98
- Dónde: manual HAAS-TORNO, págs. 406 (G76), 420-421 (G92), 472 (M23 y M24) y 518 (ajustes 95 y 96)
- Qué no está claro: (1) el chaflán de salida solo se describe como «tamaño del ajuste 95 por el paso, a un ángulo del ajuste 96»: no se dice si el tamaño se mide en Z o a lo largo del chaflán, ni dónde acaba la pasada; (2) cómo sale el ciclo tras la rosca (rápido en X y luego en Z, lo dice la figura sin detalle); (3) qué paso lleva la rosca con G98, donde F es avance por minuto.
- Qué hace la herramienta mientras tanto: con M23 (valor al encender) la rosca va recta hasta el ajuste 95 por el paso antes del objetivo y sigue en diagonal con el ajuste 96 (por defecto 1,0 y 45°; `ajuste95` y `ajuste96` en la configuración); con M24 no hay chaflán; después hace rápido en X y en Z hasta el punto de partida. Con G98 no se marca el paso. Los tramos llevan la marca de la duda.
- Cómo comprobarlo en la máquina: en el simulador gráfico, sin pieza, ejecutar `G92 X0.9 Z-1. F0.0833` con M23 y con M24 y mirar el final de la rosca.
- Resultado: (pendiente)

## D-064 · Haas torno · pasadas de G76: P omitida, recorrido de P2 y P4, posición de las pasadas con A y ajuste 86
- Dónde: manual HAAS-TORNO, págs. 405-408 (G76, figuras F7.36 a F7.38) y 519 (ajuste 99), 526 (ajuste 232), 534 (ajuste 289)
- Qué no está claro: (1) sin P, o con P fuera de 1 a 4, el control usa el ajuste 232 (pág. 526), cuyo valor depende de la máquina; (2) cómo se mueve la herramienta en P2 y P4 (doble filo); (3) con A corta el borde delantero (pág. 407), así que cada pasada avanza en el sentido del roscado, pero no se dice si la Z programada es la de la primera pasada o la de la última; (4) el texto habla del «ajuste 86» para el margen de acabado, pero la lista de ajustes solo tiene el 289 («tolerancia de acabado de rosca»); (5) el ajuste 99 (incremento mínimo, 0,0010 pulgadas por defecto) aparece sin explicar cómo interviene en la pasada.
- Qué hace la herramienta mientras tanto: sin P válida usa `ajuste232` de la configuración y, si no está, P1 con aviso; P2 y P4 se dibujan con pasadas radiales; con A cada pasada avanza en el sentido del roscado y la última acaba en la Z programada; el margen de acabado se lee de `ajuste86` (0 por defecto); el incremento entre pasadas nunca baja del ajuste 99. Los tramos llevan la marca de la duda.
- Cómo comprobarlo en la máquina: en el simulador gráfico, sin pieza, ejecutar el ejemplo O60761 (pág. 408) con P1 a P4, con y sin A60, y con el ajuste 289 distinto de cero.
- Resultado: (pendiente)

## D-065 · Haas torno · G74 y G75: dirección de D, vuelta al terminar y retroceso del picoteo
- Dónde: manual HAAS-TORNO, págs. 399-404 (G74 y G75, figuras F7.29 a F7.33)
- Qué no está claro: (1) hacia qué lado se separa D con un solo ciclo, sin avance entre ciclos; (2) dónde acaba el ciclo (las figuras marcan la posición inicial S pero el texto no lo dice); (3) cuánto retrocede cada picoteo si el ajuste 22 vale 0.
- Qué hace la herramienta mientras tanto: D se separa en sentido contrario al avance entre ciclos (con un solo ciclo, hacia +X en G74 y +Z en G75); al terminar vuelve a la posición inicial S en rápido; el retroceso es el ajuste 22 (`ajuste22`, 0 por defecto), sin pasar del plano inicial. Los tramos llevan la marca de la duda.
- Cómo comprobarlo en la máquina: ejecutar O60741, O60742, O60751 y O60752 en el simulador gráfico, sin pieza, con y sin D, y mirar dónde acaba la herramienta.
- Resultado: (pendiente)

## D-066 · Haas torno · asteriscos y parámetros obligatorios de G74, G75, G76, G81 y G82 que los ejemplos no cumplen
- Dónde: manual HAAS-TORNO, págs. 399-413 (listados y ejemplos de G74, G75, G76, G81, G82 y G83)
- Qué no está claro: los asteriscos de «opcional» no coinciden entre el texto y el listado, y varios ejemplos omiten parámetros que el listado da como obligatorios (X en O60741, Z en O60751, R en el ejemplo de G82).
- Qué hace la herramienta mientras tanto: marca como obligatorios los que no llevan asterisco en el texto, salvo los que los ejemplos del manual omiten, que son opcionales (la R de G82 sigue como obligatoria, pero solo da un aviso, D-060); G76 sin X, Z, U o W no se dibuja y lo avisa.
- Cómo comprobarlo en la máquina: ejecutar cada ciclo omitiendo uno de esos parámetros en el simulador gráfico, sin pieza, y anotar si el control da alarma.
- Resultado: (pendiente)

## D-067 · 8055M · G87 y G88: recorrido del vaciado y de la pasada de acabado
- Dónde: manual 8055M, págs. 178-189 (G87 y G88); figuras de las págs. 179, 180, 181, 185, 186 y 188
- Qué no está claro: (1) las figuras dibujan la espiral con enlaces redondeados y una entrada y salida tangenciales de la pasada de acabado, pero no dan sus radios ni por dónde se enlaza con la pared; (2) el sentido del fresado según el signo de J solo está en las figuras (en G87, con una flecha; en G88, sin ella) y no se dice por dónde empieza la espiral; (3) con L negativa la pasada de acabado es en arista matada (G05, pág. 180), pero no se dice qué cambia en el recorrido; (4) la entrada y salida tangenciales las nombra solo el texto de G87 (pág. 178), no el de G88; (5) con J distinta de K el manual no dice cómo se reparte el vaciado entre los dos ejes.
- Qué hace la herramienta mientras tanto: J positiva, a derechas (horario) desde +abscisa; J negativa, la imagen simétrica. G87 hace vueltas rectangulares que crecen un paso C por cada lado hasta dejar L de la pared; G88, semicircunferencias sucesivas con un paso C entre vueltas, cerradas con una semicircunferencia hacia el enlace. Los enlaces y la entrada de la pasada de acabado son rectos, la salida es el rápido al centro, y la esquina de la cajera la deja el radio de la fresa con cualquier signo de L. Los tramos afectados llevan la marca de la duda.
- Cómo comprobarlo en la máquina: en el simulador gráfico, sin pieza, ejecutar el ejemplo de la pág. 182 (G87) y el de la pág. 189 (G88), con J positiva y con J negativa y con L positiva y negativa, y mirar el sentido, el enlace y la esquina.
- Resultado: (pendiente)

## D-068 · 8055M · G87: referencia de I incremental
- Dónde: manual 8055M, pág. 179 (I de G87), pág. 181 (figura) y pág. 184 (I de G88)
- Qué no está claro: el texto de G87 dice que I incremental se refiere al plano de partida, pero la figura de la pág. 181 acota I(G91) desde el plano de referencia, como el texto de G88 (pág. 184).
- Qué hace la herramienta mientras tanto: sigue el texto: G87 mide I incremental desde el plano de partida y G88 desde el de referencia. Solo avisa en G87 cuando ambos planos no coinciden.
- Cómo comprobarlo en la máquina: en el simulador gráfico, sin pieza, ejecutar `G91 G87 G98 X10 Y10 Z-5 I-20 J10 K10 B5 F100` desde Z0 y mirar hasta qué Z baja (Z-20 si I parte de la partida, Z-25 si parte de la referencia).
- Resultado: (pendiente)

## D-069 · 8055M · G87 y G88: casos que el manual no define
- Dónde: manual 8055M, págs. 178-189 (G87 y G88)
- Qué no está claro: qué hace el CNC si (1) la fresa es más ancha que la cajera, (2) L es mayor que lo que queda entre la fresa y el centro, (3) B, J o K valen 0, (4) la profundidad I no pasa de la superficie (a D del plano de referencia) o coincide con la referencia. El manual solo dice que da error con C a 0 o mayor que el diámetro.
- Qué hace la herramienta mientras tanto: no dibuja el ciclo y lo avisa (noSimulado) con el motivo.
- Cómo comprobarlo en la máquina: en el simulador gráfico, sin pieza, ejecutar un G88 con J menor que el radio de la fresa y otro con L mayor que J, y anotar si el control da error.
- Resultado: (pendiente)

## D-070 · Haas fresa · G12 y G13: entrada, salida, vuelta al centro y valor de D
- Dónde: manual HAAS-FRESA, págs. 368-370 (G12 y G13, figura F7.7, ejemplos O60121 y O60131)
- Qué no está claro: (1) la figura F7.7 solo dibuja los círculos: no muestra entrada ni salida del círculo, ni el desplazamiento entre círculos, ni la vuelta al centro; (2) no se dice dónde acaba la herramienta (los ejemplos la sacan con `G00 Z0.1` y van a otro centro); (3) el valor del corrector D puede ser radio o diámetro de la herramienta y D01 es un corrector de la máquina, no de la tabla del alumno; (4) sin ningún D programado antes no se dice qué corrector se usa.
- Qué hace la herramienta mientras tanto: baja en Z en el centro; va recto en avance al primer círculo por +X; recorre los círculos completos (G12 horario, G13 antihorario) pasando de uno al siguiente en recta por +X; vuelve recto al centro, donde acaba, a la profundidad Z. El radio programado es el del borde de la cajera y al trayecto se le resta el radio de la herramienta (diámetro de la tabla del alumno entre 2) con D distinto de 0; D0, trayectoria programada. Sin ningún D no se dibuja. Los tramos llevan la marca de la duda.
- Cómo comprobarlo en la máquina: en el simulador gráfico, sin pieza, ejecutar el ejemplo O60121 y mirar cómo entra, cómo sale y dónde acaba; repetirlo con D0 y con D01.
- Resultado: (pendiente)

## D-071 · Haas fresa · G12 y G13: K sin Q, L, plano y X o Y en el bloque
- Dónde: manual HAAS-FRESA, págs. 368-371 (G12 y G13) y 463
- Qué no está claro: (1) qué paso lateral usa K sin Q; (2) qué hace L0 o un L no entero, y L con G90 (¿repite a la misma Z?); (3) la pág. 371 dice que G12 y G13 son siempre del plano XY aunque haya G18 o G19 activo; (4) qué hace G12 con X o Y en su bloque (los ejemplos los ponen en otro bloque).
- Qué hace la herramienta mientras tanto: K sin Q, L0 y L no entero no se dibujan; Q sin K, I igual o menor que el radio de la herramienta o I mayor o igual que K se dan como parámetros incoherentes (el manual dice «debe»). Con G90 y L se repite el ciclo a la misma Z. Con G18 o G19 no se dibuja. X e Y del bloque se ignoran.
- Cómo comprobarlo en la máquina: en el simulador gráfico, sin pieza, ejecutar `G12 I0.3 K1.0 F10. Z-0.1 D01` (K sin Q) y `G12 G90 I0.5 F10. Z-0.1 L2 D01`, y anotar la alarma o el recorrido.
- Resultado: (pendiente)

## D-072 · Haas torno · T con una o dos cifras
- Dónde: manual HAAS-TORNO, pág. 219 (5.28 y 5.29)
- Qué no está claro: el manual describe la T como Tnnoo (herramienta y corrector) y no dice qué hace `T1` o `T12`: si elige la herramienta, solo el corrector o da alarma.
- Qué hace la herramienta mientras tanto: T101 es la herramienta 1 con el corrector 1; una T menor que 100 se toma como número de herramienta, sin cambiar el corrector.
- Cómo comprobarlo en la máquina: con la torreta alejada del plato y sin pieza, ejecutar `T1` en el simulador gráfico y anotar qué herramienta y qué corrector quedan activos, o la alarma.
- Resultado: (pendiente)

## D-073 · 8055M · T sin M06: cuándo entra la herramienta
- Dónde: manual 8055M, apartados 5.6 (T y D) y 5.7.6 (M06, pág. 77)
- Qué no está claro: el manual dice que T «permite seleccionar la herramienta» y que el cambio con M06 depende del parámetro máquina TOFFM06 (centro de mecanizado), pero no dice con qué herramienta se corta entre una T y su M06.
- Qué hace la herramienta mientras tanto: la T cuenta como activa desde su bloque, lleve o no M06.
- Cómo comprobarlo en la máquina: leer el parámetro TOFFM06 y, en el simulador gráfico y sin pieza, programar `T2` sin M06 y mirar qué herramienta muestra la pantalla.
- Resultado: (pendiente)
