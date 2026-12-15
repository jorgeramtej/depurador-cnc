# Informe de calidad de la conversión PDF a Markdown

Fecha de la revisión: 2026-12-04.

Este informe indica a las fases posteriores (tablas JSON de códigos G/M y ciclos con referencia de página) **dónde se puede fiar del Markdown de `docs/manuales/md/<id>/` y dónde hay que leer la página del PDF**. El PDF es la fuente de verdad. Ante cualquier duda, `Usar = PDF`.

## Cómo leer este informe

- **Pág. PDF** es siempre el N de la marca `<!-- pág. N -->` del Markdown (página 1-based del PDF). Nunca se citan números impresos.
- En `HAAS-FRESA` y `HAAS-TORNO` el número impreso es la página PDF menos 34 (impreso 357 = PDF 391). Las columnas «Página» de las tablas de códigos de Haas dan el **número impreso**: para localizar la página en el PDF hay que sumarle 34. En `HAAS-FRESA-2023` y en los dos Fagor 8055M/8055T el número impreso coincide con el PDF (8055T numera por capítulo: «Página 2» del capítulo 5 es la PDF 274).
- Método: cada tabla evaluada se renderizó a PNG con pymupdf (110 dpi) y se comparó a ojo con el Markdown (90 páginas renderizadas, 38 examinadas visualmente). Además se cruzó el texto de cada página del PDF con el de su página en el Markdown, palabra a palabra, para detectar texto perdido en el resto de páginas de los capítulos del alcance (en los capítulos del alcance la cobertura es alta, y las discrepancias se citan abajo). Los números de página de los grupos de «programas aplanados» y de «signo menos perdido» salen de un barrido automático de todo el manual y son fiables como lista de páginas afectadas.
- Los dibujos (geometría de ciclos) nunca sobreviven en el Markdown: aparecen como hueco en blanco o como un bloque `Start of picture text` con rótulos sueltos.

## Problemas que afectan a todo un manual

Leer antes que las tablas, porque cambian el nivel de confianza.

| Manual | Pág. PDF | Qué | Problema | Usar |
|---|---|---|---|---|
| HAAS-FRESA, HAAS-TORNO | todo el manual | Guiones y signos menos (U+00AD) | **Resuelto en 533dd7e.** El PDF usa el guion blando U+00AD como signo menos y como guion y la primera conversión lo borraba (`Z-0.62` salía `Z0.62`, `3/8-16` salía `3/816`, `M21-M25` salía `M21M25`). Tras reconvertir se comprobó que los 892 casos (373 en HAAS-FRESA, 519 en HAAS-TORNO) se conservan. | MD |
| HAAS-FRESA, HAAS-TORNO | ver listas abajo | Programas de ejemplo | Cada programa de ejemplo queda aplanado en una sola línea con separador ` ; ` (los saltos de bloque desaparecen; el `;` real del PDF es en realidad U+037E). Los comentarios entre paréntesis se mezclan con el código. Ejemplo: HAAS-TORNO `05-programacion.md` línea 1307 (PDF 232). | PDF para reconstruir bloques |
| HAAS-FRESA, HAAS-TORNO | 1-34 | Índice y listas de figuras/tablas (`00-preliminares.md`) | Tablas de índice ilegibles (columnas rotas, puntos guía, páginas mezcladas). Se anotan una sola vez: no usar para nada. | PDF (no usar el MD) |
| HAAS-FRESA, HAAS-TORNO, HAAS-FRESA-2023 | todo el manual | Traducción | Traducción automática de mala calidad que cambia la terminología: ciclo fijo = «ciclo enlatado», roscado con macho = «grifo»/«golpeo», taladrado intermitente = «picoteo», mandrinado = «aburrido», «Habitar» = pausa (G04), «avión» = plano, «Huso Orient» = orientación del husillo. En los rótulos de las figuras la «X» aparece como «incógnita», la «I» como «Yo», la «P» como «PAG» y la «W» como «Semana». Esto es una limitación del PDF, no de la conversión. | MD con cuidado: al nombrar códigos usar el código (G83), no la traducción |
| 8055T, 8055M | ver listas abajo | Programas de ejemplo | Ejemplos de programa aplanados en una sola línea (varios bloques seguidos, las líneas de comentario `; texto` se pegan al código siguiente, p. ej. `; Posicionamiento G90 X0 Y0 ; Fin de programa M30`). | PDF para reconstruir bloques |

**Guion U+00AD (Haas):** resuelto en 533dd7e; ya no hay listas de páginas afectadas. HAAS-FRESA-2023 y los Fagor no tenían el problema.

**Páginas con programas de ejemplo aplanados** (barrido automático: líneas largas con al menos dos separadores ` ; ` y códigos G/M; puede dejar fuera algún ejemplo corto)

- 8055T: 254, 257, 268-271, 292, 297, 300, 312, 315, 318-320, 326-328, 331-334, 475-478, 481, 486.
- 8055M: 43, 46, 57, 60, 89, 97, 108, 116-118, 122-124, 136-141, 146-147, 156, 159, 162, 167, 171, 174, 183, 189-191, 203, 206, 209, 212, 215-217, 221, 235, 239-242, 255-259, 264-277, 388-393. Con comentarios pegados al código: 118, 136-141, 182.
- HAAS-FRESA: 236, 242-244, 248, 257-258, 262-269, 276, 280, 283, 302, 319, 332, 336-338, 346, 358-378, 382, 385, 388-391, 395, 398-402, 410-416, 419-425, 428-440, 456, 466, 483-486, 489-490.
- HAAS-FRESA-2023: 107-113, 132, 136, 158, 161, 166, 172.
- HAAS-TORNO: 216, 223, 229, 232-239, 274-275, 288-290, 296, 315, 329, 333-335, 357, 361-362, 374, 378, 381, 394-395, 401-404, 408-415, 423-425, 429, 443-446, 450, 453-458, 481-482, 569-583 (capítulo 10, Programas de ejemplo, entero).

## Páginas sin texto

El Markdown marca estas páginas como `<!-- pág. N: SIN TEXTO -->`. Se comprobó en el PDF (texto, imágenes y render a 40 dpi) que no se pierde contenido:

- 8055M pág. 12: página en blanco (sin texto, imágenes ni dibujos).
- 8055M pág. 436: página en blanco (sin texto, imágenes ni dibujos), entre el apéndice de códigos y la tabla G de la pág. 437.
- HAAS-FRESA pág. 2: página en blanco (contiene una imagen completamente blanca; sin texto).
- HAAS-TORNO pág. 2: página en blanco (contiene una imagen completamente blanca; sin texto).

## 8055T (Fagor 8055 torno)

Revisado: tabla de funciones G (cap. 5), apéndice A, ciclos fijos G66, G68, G69, G81-G89 (y G60-G63 como contraste), sentencias de alto nivel (caps. 11-12) y funciones M (cap. 5.5.5). Los parámetros de los ciclos están completos en texto; lo que se pierde son los dibujos.

| Manual | Pág. PDF | Qué | Problema | Usar |
|---|---|---|---|---|
| 8055T | 274-275 | Tabla de funciones G (columnas M/D/V) | Correcta. Se compararon las 76 filas con la imagen: asteriscos y `?` en la columna correcta. En 275 la columna «Apartado» se parte en una columna aparte con puntos guía; no afecta. Las referencias de apartado de G96/G97 (5.3.1/5.3.2) son del propio manual. | MD |
| 8055T | 494-495 | Apéndice A: tabla G (copia de la anterior) | Idéntica a 274-275 fila a fila y flag a flag. | MD |
| 8055T | 285-286 | Códigos de forma de herramienta (0-9) | Solo dibujos: el MD trae rótulos sueltos (`X+ Z+ C P`). El significado de cada código de forma está únicamente en el dibujo. | PDF |
| 8055T | 287-290 | Funciones M (M00-M06, M19, M30, M41-M45) | No hay tabla, solo texto; completo. | MD |
| 8055T | 352-354, 359-361, 367-369, 376-378, 380-382 | G66, G68, G69, G81, G82: bloque de parámetros | Texto completo. Los dibujos de cada ciclo (qué significan C, D, L, M, I sobre el perfil) se han perdido; hueco en blanco. Las definiciones escritas bastan para la sintaxis. | MD (geometría: PDF) |
| 8055T | 354-356, 361-364, 368-373, 377-379, 381-383 | G66/G68/G69/G81/G82: figuras de funcionamiento | Figuras de trayectorias (pasadas, retirada a 45°, colisión). Sin texto equivalente salvo lo parafraseado. | PDF |
| 8055T | 359 | G68: parámetro D | La retirada a 45° (D distinto de 0) frente a retirada siguiendo el perfil (sin D) solo se ve en el dibujo; el texto la describe. La etiqueta es `D 5.5` con espacio, igual que en el PDF. | MD (con el dibujo en PDF) |
| 8055T | 384-385 | G83: parámetros | El parámetro `H5.5` quedó dentro de una celda de tabla junto al pie de página (línea 921 de `12-ciclos-fijos.md`); un analizador que busque `- **H5.5**` no lo encuentra. La lista de pasos sale como `1.Desplazamiento...`. | MD (revisar H) |
| 8055T | 386-393 | G84, G85: parámetros | Completos (X Z Q R C D L M F H I K). Los dibujos del centro del arco (I/K) se pierden. | MD (geometría: PDF) |
| 8055T | 394-396 | G86: parámetros | Completos (X Z Q R K I B E D L C J A W). Figuras de entrada de rosca (A, L>0/L<0) perdidas. | MD (geometría: PDF) |
| 8055T | 395 | G86: profundización de pasadas (parámetro B) | **Se perdió la fórmula**: «De esta forma las profundizaciones, según el eje X, son:» queda seguido de nada. En el PDF son B, B√2, B√3, B√4, ..., B√n (B positivo). Para B negativo sale bien: B, 2B, 3B... | PDF |
| 8055T | 398 | G87: profundización de pasadas (parámetro B) | Igual: fórmula B, B√2, ... B√n perdida (línea 1404 de `12-ciclos-fijos.md`). | PDF |
| 8055T | 396-402 | G86, G87: roscas de varias entradas y funcionamiento básico | Texto completo. El ejemplo de rosca de 3 entradas (396) `G86 X Z ... W0 G86 ... W120 G86 ... W240` queda aplanado en una línea. | MD (ejemplo: PDF) |
| 8055T | 403-406 | G88, G89 (ranurado) | Completos (X Z Q R C D K). | MD |
| 8055T | 407-417 | G60-G63 (taladrado/roscado frontal y chavetero) | Texto completo; figuras perdidas. Fuera del alcance obligatorio. | MD |
| 8055T | 438 | Palabras reservadas del lenguaje de alto nivel | Palabras completas, pero la tabla de 6 columnas se rompió: `TZLO(X-C)` y `WRITE` van en una misma celda y `WBUF` aparece dos veces (el PDF también lo repite). Usar solo como lista de palabras. | MD |
| 8055T | 442-443 | Parámetros P0-P25 y P100-P299 | Texto completo. Ejemplos de sustitución (`GP0 XP1 Y100`) aplanados. | MD |
| 8055T | 440-441 | Variables y compensación (ejemplo N10-N30 con G41) | El ejemplo se aplana y los dos dibujos de la trayectoria A-B se pierden: la explicación de por qué sale un perfil erróneo es gráfica. | PDF |
| 8055T | 469-472 | Operadores, funciones y expresiones | Contenido completo, pero las tablas de operadores se aplanan en párrafos (ejemplo `P1=3 + 4 —> P1=7` pegado a la siguiente definición). La tabla de prioridades y asociatividad (471) pasó a una línea correlativa: orden correcto pero sin columnas. `ATAN ... entre 90º` es así en el PDF (falta el ±). | MD (con cuidado en prioridades: PDF) |
| 8055T | 473-478 | Asignación, GOTO, RPT, IF (cap. 12) | Texto y sintaxis completos. **Los ejemplos de GOTO (476) y RPT (476) pierden los saltos de bloque**: `N10 G91 G01 X-20 Z-20 X10 G02 X10 Z-10 I10 K0 N20 Z-10 N30 (RPT N10, N20) N3 N40 G01 X20 M30` aparece en una línea; en el PDF son 6 bloques con etiquetas N en columna. | MD (ejemplos: PDF) |
| 8055T | 478-481 | SUB, RET, CALL, PCALL, MCALL (cap. 12) | Texto completo. Los ejemplos de subrutina (479-481) aparecen aplanados y sus dibujos (esquema de imbricación y pieza) perdidos. | MD (ejemplos y esquema: PDF) |
| 8055T | 479 | Esquema de imbricación de subrutinas (CALL 1/2/3) | Solo dibujo; en el MD queda un bloque con los rótulos desordenados. | PDF |
| 8055T | 482-493 | MDOFF, PROBE, REPOS, EXEC, OPEN, WRITE y sentencias de personalización | Texto completo; algunas listas con dibujos de pantalla. Fuera del alcance de parámetros/IF/GOTO/CALL/RPT/SUB. | MD |
| 8055T | 501-502 | Apéndice C: resumen de alto nivel | Contenido íntegro. Tres filas (PCALL, MCALL, PROBE) quedan con la celda cortada a mitad de palabra (`(s` / `entencia de asignación`); el texto es completo. La fila OPEN de 502 omite `DNC1/2, A/D` que sí aparece en 484: es una diferencia del propio manual. | MD |

## 8055M (Fagor 8055 fresadora)

Revisado: tabla de funciones G (cap. 5 y apéndice A), funciones M (cap. 5.7), ciclos fijos del cap. 9 (G69, G81, G83, G84, G87, G88 como muestra; G89, G210-G212 y los caps. 10-11 solo por cobertura de texto).

| Manual | Pág. PDF | Qué | Problema | Usar |
|---|---|---|---|---|
| 8055M | 62 | Tabla de funciones G, G00-G49 | Correcta: columnas M/D/V separadas y flags alineados con el PDF. | MD |
| 8055M | 63 | Tabla de funciones G, G50-G145 | **Columnas D y V fusionadas**: el encabezado queda `D<br>V` y las filas solo tienen 2 casillas de flags (`G52 \|\|\*\|`, `G77 \|\*\|\*\|`, `G78 \|\*\|\*\|`). No se puede saber si el asterisco es D o V (G77 y G78 salen idénticos aunque G77 es M+V y G78 es M+D). Además el texto lateral del PDF («PROGRAMACIÓN SEGÚN CÓDIGO ISO...») se coló en la columna Apartado. Descripciones y apartados correctos; flags inutilizables. | PDF (o apéndice A, pág. 438) |
| 8055M | 64 | G159, G210, G211, G212 | Correcta. | MD |
| 8055M | 437-438 | Apéndice A: misma tabla G (G00-G145) con 6 columnas | **Correcta y completa**: coincide con la imagen en las 76 filas, incluidas las del tramo G50-G145. Es la fuente en Markdown de los flags M/D/V de G50-G145. No incluye G159 ni G210-G212 (tampoco el PDF). | MD |
| 8055M | 74-80 | Funciones M (cap. 5.7: M00-M06, M19, M41-M45) | Solo texto; completo. | MD |
| 8055M | 66 | Avance G94: fórmulas de Fx, Fy, Fc | Las fórmulas quedaron como texto de figura con símbolos ilegibles (``, ``...). Cifras de resultado correctas pero la fórmula no. | PDF |
| 8055M | 150-152 | Ciclos: estructura de bloque, programación en otros planos | El ejemplo de plano G19/G18 conserva los bloques; los dibujos se pierden. La tabla de estructura `G** Punto Parámetros F S T D M N` queda como tabla de una fila rota. | MD (estructura: PDF) |
| 8055M | 153-163 | G69 (taladrado profundo con paso variable), G81, G82 | Parámetros de G69 completos (G98/G99 X Y Z I B C D H J K L R). G81 y G82 solo se comprobaron por cobertura de texto. Figuras perdidas. | MD (figuras: PDF) |
| 8055M | 164-166 | G83 (taladrado profundo paso constante) | Parámetros G98/G99 X Y Z I J completos. En 165, `J` (pasos hasta retroceder al plano de partida) y el valor fijo «1 mm» de retroceso entre pasos solo están en el dibujo. | PDF para J |
| 8055M | 167-174 | G84 (roscado con macho) | Parámetros completos (X Y Z I K R J B H); los tres tipos de roscado R0/R1/R2 explicados en texto. | MD |
| 8055M | 177-182 | G87 (cajera rectangular) | Parámetros completos (X Y Z I J K B C D H L V). El signo de J (sentido de mecanizado, «J con signo +/-») solo está en el dibujo de 179. El ejemplo de 182 se aplana al final: `; Posicionamiento G90 X0 Y0 ; Fin de programa M30` pegado. Los dibujos de J/K/C/L (182) perdidos. | MD (signo de J y ejemplo: PDF) |
| 8055M | 183-191 | G88 (cajera circular), G89 | Texto de parámetros completo. | MD |
| 8055M | 146-147, 151-155, 158-159, 161-162, 164-166, 168, 170, 173, 175, 178-190, 192, 195-196, 198-199 | Figuras de ciclos fijos (cap. 9) | Dibujos de geometría; el texto no los repite entero. | PDF |
| 8055M | 201-218 | Mecanizados múltiples G60-G65 | Cobertura de texto correcta; figuras perdidas. No se revisó tabla por tabla. | MD |
| 8055M | 219-280 | Cajeras con islas (G66-G68) | Cobertura de texto correcta (solo difieren cabeceras); casi toda la explicación es gráfica (contornos, islas, cotas). | PDF para la geometría |

## HAAS-FRESA (fresadora 2025)

Revisado: lista de códigos G (351-356), lista de códigos M (467-470), y los ciclos G73, G81, G83, G84 y G150 (sección 7.1). Las comprobaciones se hicieron antes de 533dd7e (guion U+00AD); las filas afectadas se revisaron de nuevo contra el Markdown regenerado.

| Manual | Pág. PDF | Qué | Problema | Usar |
|---|---|---|---|---|
| HAAS-FRESA | 351-356 | Lista de códigos G (código, descripción, grupo, página) | Filas fieles al PDF (se compararon las páginas 351, 353 y 354 a ojo). **La cabecera está mal leída**: dice `Página \| del grupo` pero las columnas son **Grupo** y **Página**; `G00\|…\|01\|322` es grupo 01, página impresa 322 (PDF 356). El PDF ya tiene la cabecera ambigua. En la columna Página: G12/G13 dicen «5» y G98 «382» (errores del propio manual). `G268 /` es un residuo del PDF. Descripciones traducidas con terminología rara (ciclo enlatado, grifo, aburrido). | MD (leer 3.ª columna como grupo y 4.ª como página impresa) |
| HAAS-FRESA | 468 | Lista de códigos M (M06-M65) | Filas fieles; los rangos `M21-M25`, `M51-M55`, `M61-M65` ya salen con guion (resuelto en 533dd7e). La fila M48 lleva la página dentro de la descripción («...palé cargado 444.») y una celda vacía (`\|\|`); es así en el PDF. | MD |
| HAAS-FRESA | 469 | Lista de códigos M (M69-M159) | Cinco filas con el código dentro de la descripción y partidas en dos celdas a mitad de palabra: «Extensión/retracción d\|el brazo de la sonda M104/M105», `M116 / M117 Mordaza Ai\|re ...`, `M130 / M131 Medios\|...`, «Variación de velocidad\|del husillo M138 / M139», `M158 / M159 Conden\|sador...`. En el PDF estas filas atraviesan las dos columnas, de modo que el Markdown es literal, pero hay que extraer el código con una expresión regular sobre toda la fila. | MD (extraer M por regex) |
| HAAS-FRESA | 467 | Lista de códigos M (M00-M05) | Correcta. | MD |
| HAAS-FRESA | 470-496 | Descripción de cada código M | No revisado a fondo. Los rangos de macros ya salen bien (`500-549`, `P10500-10599`); sigue habiendo programas aplanados en 483-486 y 489-490. | MD con cuidado |
| HAAS-FRESA | 403-404 | G70-G72 (círculo de pernos) y G73: lista de parámetros | Lista completa: F I J K L P Q R X Y Z. Los dibujos de G70/G71/G72 (403) y de G73 (404: I/J/K frente a Q) tienen rótulos mal traducidos (`Yo`, `incógnita`). La nota sobre P modal está truncada en el propio PDF. | MD (dibujos: PDF) |
| HAAS-FRESA | 409-410 | G81 | Parámetros E F L R X Y Z; `E` y `F` salen en el mismo punto de lista (en el PDF son dos líneas). El programa de ejemplo de 410 ya conserva los signos (`G81 Z-0.720`) pero sigue aplanado en una línea. | MD para parámetros; PDF para reconstruir los bloques del ejemplo |
| HAAS-FRESA | 412-413 | G83 | Lista de parámetros desordenada: `F`, `I`, `J` y `K` salen en un único párrafo («...F Velocidad de avance *I Tamaño de la profundidad del primer picoteo *J ... *K Profundidad mínima...»). Contenido presente, estructura rota. El ejemplo `G83 Z-0.62` ya sale bien. Dibujo F7.28 perdido. | PDF (o MD solo para el texto) |
| HAAS-FRESA | 415-416 | G84 | Lista de parámetros salpicada de viñetas vacías (`-`) y J partido («consulte también ... Configuración 130)» en otra línea). La lista contiene E, F, J, L, R, X, Y, Z, Q y S (igual que el PDF). El ejemplo ya conserva `Y-2.` y `3/8-16` (resuelto en 533dd7e), pero sigue aplanado. | MD para parámetros; PDF para reconstruir el ejemplo |
| HAAS-FRESA | 433 | G150 (fresado de cavidades) | Parámetros completos (D F I J K P Q R S X Y Z); `X Posición inicial X Posición inicial Y Y` sale mezclado (el PDF ya tiene «Posición inicial Y - Y»). | MD (X/Y: leer del PDF) |
| HAAS-FRESA | 434-435, 438-439 | G150: figuras | Figuras de la geometría de cavidad. | PDF |
| HAAS-FRESA | 403-408, 410, 412-418, 421-422, 424 | Figuras de los ciclos de taladrado | Dibujos de ciclos (planos R, G98/G99, picoteo). Rótulos con letras mal traducidas. | PDF |
| HAAS-FRESA | 363-365 | G02/G03 con fresado de rosca | Ejemplo de fresado de rosca: los negativos (`Z-1.`, `J-0.962`, `Z-1.0625`) ya salen bien tras 533dd7e; el programa sigue aplanado en una línea. | MD (bloques del ejemplo: PDF) |

## HAAS-FRESA-2023 (solo tablas G/M)

| Manual | Pág. PDF | Qué | Problema | Usar |
|---|---|---|---|---|
| HAAS-FRESA-2023 | 163-166 | Lista de códigos G (código, descripción, grupo) | Correcta y completa. La tabla es de **dos bloques de columnas por fila** (código/descripción/grupo dos veces), así que un analizador debe leer las seis columnas. Cabecera `GRUPO` correcta. Rangos y guiones conservados (`P1-P99`). | MD |
| HAAS-FRESA-2023 | 177-178 | Lista de códigos M | Correcta. En 178 la cabecera de la primera fila se fundió con la primera fila (`M51-M55<br>CÓDIGO M`); contenido íntegro. Los `M21-M25`, `M51-M55`, `M61-M65` conservan el guion. | MD |

## HAAS-TORNO (torno)

Revisado: lista de códigos G (349-354), lista de códigos M (465-468), ciclos G70, G71, G72, G74, G75, G76 y revisión del barrido de signos.

| Manual | Pág. PDF | Qué | Problema | Usar |
|---|---|---|---|---|
| HAAS-TORNO | 349-354 | Lista de códigos G (código, descripción, grupo, página) | Filas fieles al PDF (se compararon 350, 352 y 354 a ojo). Misma cabecera confusa `Página \| del grupo` (son Grupo y Página impresa). `G50` aparece dos veces (límite de velocidad del husillo, pág. 343; desplazamiento global de coordenadas, pág. 349): así está en el PDF. `G154` sale `P1-99` (guion ya recuperado). `G211`/`G212` tienen grupo «-» (vacío en el MD). Páginas dudosas del propio manual: G112 (389), G198 (387). En este torno G90/G92/G94 son ciclos y G98/G99 son avance por minuto/revolución; G390/G391 son absoluto/incremental. | MD (cabecera: 3.ª = grupo, 4.ª = página impresa) |
| HAAS-TORNO | 465-468 | Lista de códigos M | Filas fieles. Los rangos ya salen como `M51 - M56`, `M61 - M66`, `M121 - M126` (resuelto en 533dd7e; `M61 - M66` además repite el código en la descripción y la página sale «7»: es así en el PDF). Varias filas con el código partido entre celdas: `M112 / M113 Sistema\|de soplado...`, `Soporte fijo M146 / M1\|47 ...`, `M158 / M159 Condensa\|dor...`, `M170 / M171 Activar el\|freno...`, `M183 / M184 Chorro d\|e aire...`, «Freno de herramienta motori\|zada M214 / M215...». `M110`/`M111` indican página 436 (error del PDF). | MD (códigos partidos: extraer por regex) |
| HAAS-TORNO | 389-390 | G70 (acabado) | Parámetros P y Q completos. El ejemplo `G71 P10 Q50 F.012 ...; N10; F0.014; ...` se aplana en una línea. | MD (ejemplo: PDF) |
| HAAS-TORNO | 391-393 | G71 (desbaste OD/ID) | Lista de parámetros completa (D F I K P Q S T U W). Los dibujos (391, 392) llevan rótulos «PAG» y «Semana» por P y W. | MD (figuras: PDF) |
| HAAS-TORNO | 392, 399 | G71: relaciones de direcciones por cuadrante (F7.22/F7.28) | El signo de U, W, I, K en cada uno de los cuatro cuadrantes del plano ZX **solo está en el dibujo**; el MD trae rótulos sueltos (`U+ W I+ K...`). | PDF |
| HAAS-TORNO | 393-396 | G72 (desbaste de cara) | Parámetros completos, con dos bloques (W R; luego D F I K P Q S T U W). El ejemplo de dos bloques `G72 W... R... G72 F... I...` aparece aplanado en una línea. Dibujos perdidos. | MD (ejemplo y figuras: PDF) |
| HAAS-TORNO | 399-401 | G74 (ranurado frontal) | Parámetros D F I K U W X Z presentes, pero **los asteriscos de «opcional» no se conservan de forma fiable**: en el PDF van a la izquierda y el MD deja unas líneas con `*` (`*K`), otras sin él (`I`, `F`, `D`) y viñetas `-` sueltas. La nota «avión.» al final de U es un residuo de la traducción («plano»). | PDF para saber qué parámetros son obligatorios |
| HAAS-TORNO | 402-404 | G75 (ranurado OD/ID) | Parámetros D F I K U W X Z completos; `*` de opcional con la misma pérdida. Dibujos perdidos. | MD (opcionales y figuras: PDF) |
| HAAS-TORNO | 405-407 | G76 (roscado, pasadas múltiples) | Lista completa y coincidente con la imagen: A D F(E) I K P Q U W X Z con los `*` de opcional correctos. Figuras F7.35/F7.36 (profundidad, diámetros, ángulo A/2) con rótulos mal traducidos. | MD (figuras: PDF) |
| HAAS-TORNO | 390-392, 394-407 | Figuras de los ciclos G70-G76 | Dibujos de trayectorias y relaciones de direcciones. | PDF |

## Resumen de decisiones para las fases siguientes

- Tablas de códigos G/M: se pueden extraer del Markdown en 8055T (todas), 8055M (pág. 62, 64 y apéndice A 437-438), HAAS-FRESA, HAAS-TORNO y HAAS-FRESA-2023, **excepto** 8055M pág. 63 (flags M/D/V) donde hay que usar el apéndice o el PDF.
- En Haas, la tercera columna es el grupo y la cuarta la página impresa (sumar 34 para el PDF); los rangos de códigos M ya salen con guion.
- El problema del guion U+00AD en Haas quedó resuelto en 533dd7e: los signos y rangos se pueden leer del Markdown. Los programas de ejemplo siguen aplanados, así que sus bloques hay que reconstruirlos con ayuda del PDF.
- Los parámetros de los ciclos 8055T y 8055M están completos en texto; las figuras con significado propio (formas de herramienta, fórmulas de profundización de G86/G87, signo de J en G87, relaciones G71 por cuadrante) son «Usar: PDF».
