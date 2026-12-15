# Índice de códigos G/M, ciclos y sentencias por control

> Generado por `herramientas/manuales/indice.py` (`python -I herramientas/manuales/indice.py`). No editar a mano: las correcciones están en `herramientas/manuales/indice-correcciones.json` y se fusionan en cada ejecución.

Sirve para saltar, desde un código (G00, M06, G83...), al fichero Markdown de `docs/manuales/md/<id>/` y a la **página del PDF** donde el manual lo define. Antes de fiarse de un fichero, leer `docs/manuales/CALIDAD.md` (dice qué tablas del Markdown son fiables y cuáles hay que leer en el PDF).

## Cómo leerlo

- **Pág. PDF** es siempre el N de la marca `<!-- pág. N -->` del fichero (página 1 = primera del PDF). Nunca se citan números impresos. En los Haas el número impreso es la página PDF menos 34; las listas de códigos de Haas dan el número impreso y aquí ya está convertido.
- **Fichero** es el de `docs/manuales/md/<id>/`; la página es la del título de la sección que define el código (*definitoria*), no una mención suelta en un ejemplo. Si el código no tiene título propio, se cita la página del apartado que indica la propia tabla del manual, o la de la lista de funciones (y se avisa en Notas).
- **Pág. lista** es la página PDF de la tabla/lista de funciones del manual donde sale el código (comprobación cruzada).
- **Descripción** conserva el texto del manual (en Haas es una traducción automática: «ciclo enlatado» = ciclo fijo, «grifo» = macho de roscar, «picoteo» = taladrado intermitente...). Los **ciclos fijos** reales se reconocen porque su descripción empieza por «Ciclo fijo»: en Fagor es el propio texto del manual («Ciclo fijo de ...»); en Haas se antepone «Ciclo fijo: » al texto del manual. Las anulaciones y retornos (G80, G98, G99) no son ciclos y no llevan la marca.
- **Notas**: indicadores del Fagor (columnas M/D/V de su tabla: M modal, D por defecto, D? por defecto según parámetro máquina, V visible), grupo del código Haas, avisos de la búsqueda automática y las correcciones manuales (marcadas con **[revisado a mano]**: filas corregidas o añadidas tras cruzarlas con la lista de funciones del manual).
- Orden de los controles: 8055T, 8055M, HAAS-TORNO, HAAS-FRESA. **HAAS-FRESA-2023** es secundario: no tiene sección por código propia en este índice; en las filas de HAAS-FRESA se añade en Notas «también en 2023: pág. N» con la página de su lista de códigos (pp. 163-166 para G y 177-178 para M).
- Códigos con rango en el manual (M21-M25, M51-M56...) se listan uno por uno, apuntando a la misma sección. Un código con varias entradas (G50 del torno Haas sale dos veces en su lista) tiene una fila por entrada.
- En 8055M los indicadores de G50-G145 se toman del apéndice A (pp. 437-438), porque en la tabla de la pág. 63 las columnas D y V están fusionadas (ver CALIDAD.md). Las descripciones de las funciones M de Fagor salen del título de su sección; las de Haas, de la lista del manual (con el código partido entre celdas en algunas filas, corregidas a mano).
- Las **sentencias de alto nivel** (Fagor 8055T y 8055M: GOTO, RPT, IF, SUB, CALL, PCALL, MCALL, parámetros P...) y las **instrucciones de macro Haas** (variables `#`, GOTO, IF, WHILE, DPRNT y G65) van en su propia tabla por control. La lista de sentencias del 8055T sale del apéndice C (pp. 501-502); el 8055M reutiliza la misma lista más DGWZ, MEXEC e INIPAR.

## Cómo se ha revisado

1. **Pasada automática** (`indice.py`): lee las tablas/listas de funciones G y M de cada manual y busca, para cada código, el título de sección que lo define (título numerado que nombra el código; si no existe, el apartado que indica la tabla; si tampoco, la página de la lista). Los títulos que el Markdown representa como viñeta o como línea de texto se reconocen también.
2. **Revisión a mano contra la lista de cada manual**: se extrajo el texto de las páginas de la lista de funciones G y M del PDF (8055T pp. 274-275 y 288-290; 8055M pp. 62-64, 437-438 y 74-80; Haas torno pp. 349-354 y 465-468; Haas fresadora pp. 351-356 y 467-470) y se comprobó que **todo código de la lista está en este índice**. También se comprobó que la página citada contiene el código en el PDF (salvo los miembros de rangos como G114-G129, que el manual no nombra uno a uno). Se compararon además los títulos de las secciones con las listas para detectar códigos definidos en el cuerpo pero ausentes de la lista (p. ej. M140-M142 en la fresadora Haas, G212 y M147 en el torno Haas).
3. **Correcciones**: se guardan en `herramientas/manuales/indice-correcciones.json` y sobreviven a la regeneración. En el resumen, *corregidas* = datos automáticos cambiados (descripción, ciclo fijo...), *solo anotadas* = aviso añadido (p. ej. figura o fórmula que solo está en el PDF) y *añadidas* = filas que la pasada automática no encontró.

## Resumen de contenido

| Control | Funciones G | Funciones M | Sentencias / macro | Filas automáticas (G/M/sent.) | Corregidas a mano (G/M/sent.) | Solo anotadas a mano (G/M/sent.) | Añadidas a mano (G/M/sent.) |
|---|---|---|---|---|---|---|---|
| 8055T | 76 | 14 | 34 | 76/14/34 | 1/5/0 | 9/0/0 | 0/0/0 |
| 8055M | 102 | 14 | 37 | 102/14/37 | 2/7/1 | 20/0/0 | 0/0/0 |
| HAAS-TORNO | 124 | 110 | 11 | 122/109/10 | 8/68/0 | 7/0/0 | 2/1/0 |
| HAAS-FRESA | 111 | 94 | 11 | 111/89/10 | 13/53/0 | 4/0/0 | 0/5/0 |

En HAAS-TORNO y HAAS-FRESA el número de funciones G/M cuenta cada código por separado (`G66/G67` son dos filas, `M21-M25` son cinco).

## 8055T — Fagor 8055 torno (8055T)

Fuente de la lista: tabla de funciones G del capítulo 5 (pp. 274-275; el apéndice A, pp. 494-495, es copia de la misma tabla); funciones M: secciones del apartado de la función auxiliar (M). Los códigos de forma de herramienta (T) y demás tablas no son funciones G/M.

### Funciones G de 8055T (76)

| Código | Descripción | Fichero | Pág. PDF | Pág. lista | Notas |
|---|---|---|---|---|---|
| G00 | Posicionamiento rápido | `09-control-de-trayectoria.md` | 292 | 274 | Indicadores: M D? V |
| G01 | Interpolación lineal | `09-control-de-trayectoria.md` | 293 | 274 | Indicadores: M D? V |
| G02 | Interpolación circular a derechas | `09-control-de-trayectoria.md` | 294 | 274 | Indicadores: M V |
| G03 | Interpolación circular a izquierdas | `09-control-de-trayectoria.md` | 294 | 274 | Indicadores: M V |
| G04 | Temporización/Detención de la preparación de bloques | `10-funciones-preparatorias-adicionales.md` | 318 | 274 |  |
| G05 | Arista matada | `10-funciones-preparatorias-adicionales.md` | 322 | 274 | Indicadores: M D? V; la tabla del manual da el apartado 7.3.1; el título con el código es el 7.3.2 |
| G06 | Centro circunferencia en coordenadas absolutas | `09-control-de-trayectoria.md` | 299 | 274 | Indicadores: V |
| G07 | Arista viva | `10-funciones-preparatorias-adicionales.md` | 321 | 274 | Indicadores: M D?; la tabla del manual da el apartado 7.3.2; el título con el código es el 7.3.1 |
| G08 | Circunferencia tangente a trayectoria anterior | `09-control-de-trayectoria.md` | 300 | 274 | Indicadores: V |
| G09 | Circunferencia por tres puntos | `09-control-de-trayectoria.md` | 301 | 274 | Indicadores: V |
| G10 | Anulación de imagen espejo | `10-funciones-preparatorias-adicionales.md` | 326 | 274 | Indicadores: M D |
| G11 | Imagen espejo en X | `10-funciones-preparatorias-adicionales.md` | 326 | 274 | Indicadores: M V |
| G12 | Imagen espejo en Y | `10-funciones-preparatorias-adicionales.md` | 326 | 274 | Indicadores: M V |
| G13 | Imagen espejo en Z | `10-funciones-preparatorias-adicionales.md` | 326 | 274 | Indicadores: M V |
| G14 | Imagen espejo en las direcciones programadas | `10-funciones-preparatorias-adicionales.md` | 326 | 274 | Indicadores: M V |
| G15 | Eje C | `09-control-de-trayectoria.md` | 313 | 274 | Indicadores: M V; la tabla del manual da el apartado 6.12; el título con el código es el 6.13 |
| G16 | Selección plano principal por dos direcciones | `06-ejes-y-sistemas-de-coordenadas.md` | 251 | 274 | Indicadores: M V |
| G17 | Plano principal X-Y y longitudinal Z | `06-ejes-y-sistemas-de-coordenadas.md` | 251 | 274 | Indicadores: M D? V |
| G18 | Plano principal Z-X y longitudinal Y | `06-ejes-y-sistemas-de-coordenadas.md` | 251 | 274 | Indicadores: M D? V |
| G19 | Plano principal Y-Z y longitudinal X | `06-ejes-y-sistemas-de-coordenadas.md` | 251 | 274 | Indicadores: M V |
| G20 | Definición límites inferiores zonas de trabajo | `06-ejes-y-sistemas-de-coordenadas.md` | 261 | 274 | sin código en el título: apartado 3.7.1 de la tabla |
| G21 | Definición límites superiores zonas de trabajo | `06-ejes-y-sistemas-de-coordenadas.md` | 261 | 274 | sin código en el título: apartado 3.7.1 de la tabla |
| G22 | Habilitación/deshabilitación zonas de trabajo | `06-ejes-y-sistemas-de-coordenadas.md` | 262 | 274 | Indicadores: V; sin código en el título: apartado 3.7.2 de la tabla |
| G28 | Selecciona el Segundo cabezal | `08-programacion-segun-codigo-iso.md` | 278 | 274 | Indicadores: M V |
| G29 | Selecciona el Cabezal principal | `08-programacion-segun-codigo-iso.md` | 278 | 274 | Indicadores: M D |
| G32 | Avance F como función inversa del tiempo | `09-control-de-trayectoria.md` | 317 | 274 | Indicadores: M V |
| G33 | Roscado electrónico | `09-control-de-trayectoria.md` | 310 | 274 | Indicadores: M V; la tabla del manual da el apartado 6.11; el título con el código es el 6.12 |
| G36 | Redondeo de aristas | `09-control-de-trayectoria.md` | 307 | 274 | Indicadores: V; la tabla del manual da el apartado 6.9; el título con el código es el 6.10 |
| G37 | Entrada tangencial | `09-control-de-trayectoria.md` | 303 | 274 | Indicadores: V; la tabla del manual da el apartado 6.7; el título con el código es el 6.8 |
| G38 | Salida tangencial | `09-control-de-trayectoria.md` | 305 | 274 | Indicadores: V; la tabla del manual da el apartado 6.8; el título con el código es el 6.9 |
| G39 | Achaflanado | `09-control-de-trayectoria.md` | 309 | 274 | Indicadores: V; la tabla del manual da el apartado 6.10; el título con el código es el 6.11 |
| G40 | Anulación de compensación radial | `11-compensacion-de-herramientas.md` | 338 | 274 | Indicadores: M D |
| G41 | Compensación radial herramienta a la izquierda | `11-compensacion-de-herramientas.md` | 338 | 274 | Indicadores: M V |
| G42 | Compensación radial herramienta a la derecha | `11-compensacion-de-herramientas.md` | 338 | 274 | Indicadores: M V |
| G50 | Arista matada controlada | `10-funciones-preparatorias-adicionales.md` | 323 | 274 | Indicadores: M V |
| G51 | Look-Ahead | `10-funciones-preparatorias-adicionales.md` | 324 | 274 | Indicadores: M V |
| G52 | Movimiento contra tope | `09-control-de-trayectoria.md` | 316 | 274 | Indicadores: V; la tabla del manual da el apartado 6.13; el título con el código es el 6.14 |
| G53 | Programación respecto al cero máquina | `07-sistemas-de-referencia.md` | 265 | 274 | Indicadores: V |
| G54 | Traslado de origen absoluto 1 | `07-sistemas-de-referencia.md` | 269 | 274 | Indicadores: M V |
| G55 | Traslado de origen absoluto 2 | `07-sistemas-de-referencia.md` | 269 | 274 | Indicadores: M V; sin código en el título: apartado 4.4.2 de la tabla |
| G56 | Traslado de origen absoluto 3 | `07-sistemas-de-referencia.md` | 269 | 274 | Indicadores: M V; sin código en el título: apartado 4.4.2 de la tabla |
| G57 | Traslado de origen absoluto 4 | `07-sistemas-de-referencia.md` | 269 | 274 | Indicadores: M V; sin código en el título: apartado 4.4.2 de la tabla |
| G58 | Traslado de origen aditivo 1 | `07-sistemas-de-referencia.md` | 269 | 274 | Indicadores: M V; sin código en el título: apartado 4.4.2 de la tabla |
| G59 | Traslado de origen aditivo 2 | `07-sistemas-de-referencia.md` | 269 | 274 | Indicadores: M V |
| G60 | Ciclo fijo de taladrado / roscado en la cara de Refrentado | `12-ciclos-fijos.md` | 407 | 275 | Indicadores: V |
| G61 | Ciclo fijo de taladrado / roscado en la cara de Cilindrado | `12-ciclos-fijos.md` | 410 | 275 | Indicadores: V |
| G62 | Ciclo fijo de chavetero en la cara de Cilindrado | `12-ciclos-fijos.md` | 414 | 275 | Indicadores: V |
| G63 | Ciclo fijo de chavetero en la cara de Refrentado | `12-ciclos-fijos.md` | 416 | 275 | Indicadores: V |
| G66 | Ciclo fijo de seguimiento de perfil | `12-ciclos-fijos.md` | 352 | 275 | **[revisado a mano]**; Indicadores: V; Usar el PDF (CALIDAD.md): los dibujos del ciclo (qué significan C, D, L, M, I sobre el perfil) y las figuras de funcionamiento no están en el Markdown; la sintaxis escrita sí. Figuras: pp. 352-383 según el ciclo. |
| G68 | Ciclo fijo de desbastado en el eje X | `12-ciclos-fijos.md` | 359 | 275 | **[revisado a mano]**; Indicadores: V; El parámetro D (retirada a 45° frente a retirada siguiendo el perfil) solo se ve bien en el dibujo: leer la pág. 359 del PDF. Usar el PDF (CALIDAD.md): los dibujos del ciclo (qué significan C, D, L, M, I sobre el perfil) y las figuras de funcionamiento no están en el Markdown; la sintaxis escrita sí. Figuras: pp. 352-383 según el ciclo. |
| G69 | Ciclo fijo de desbastado en el eje Z | `12-ciclos-fijos.md` | 367 | 275 | **[revisado a mano]**; Indicadores: V; Usar el PDF (CALIDAD.md): los dibujos del ciclo (qué significan C, D, L, M, I sobre el perfil) y las figuras de funcionamiento no están en el Markdown; la sintaxis escrita sí. Figuras: pp. 352-383 según el ciclo. |
| G70 | Programación en pulgadas | `06-ejes-y-sistemas-de-coordenadas.md` | 253 | 275 | Indicadores: M D? V |
| G71 | Programación en milímetros | `06-ejes-y-sistemas-de-coordenadas.md` | 253 | 275 | Indicadores: M D? |
| G72 | Factor de escala general y particulares | `10-funciones-preparatorias-adicionales.md` | 327 | 275 | Indicadores: M V |
| G74 | Búsqueda de referencia máquina | `07-sistemas-de-referencia.md` | 264 | 275 | Indicadores: V |
| G75 | Movimiento con palpador hasta tocar | `13-trabajo-con-palpador.md` | 419 | 275 | Indicadores: V |
| G76 | Movimiento con palpador hasta dejar de tocar | `13-trabajo-con-palpador.md` | 419 | 275 | Indicadores: V |
| G77 | Acoplo electrónico de ejes | `10-funciones-preparatorias-adicionales.md` | 333 | 275 | Indicadores: M V |
| G78 | Anulación del acoplo electrónico | `10-funciones-preparatorias-adicionales.md` | 334 | 275 | Indicadores: M D |
| G81 | Ciclo fijo de torneado de tramos rectos | `12-ciclos-fijos.md` | 376 | 275 | **[revisado a mano]**; Indicadores: V; Usar el PDF (CALIDAD.md): los dibujos del ciclo (qué significan C, D, L, M, I sobre el perfil) y las figuras de funcionamiento no están en el Markdown; la sintaxis escrita sí. Figuras: pp. 352-383 según el ciclo. |
| G82 | Ciclo fijo de refrentado de tramos rectos | `12-ciclos-fijos.md` | 380 | 275 | **[revisado a mano]**; Indicadores: V; Usar el PDF (CALIDAD.md): los dibujos del ciclo (qué significan C, D, L, M, I sobre el perfil) y las figuras de funcionamiento no están en el Markdown; la sintaxis escrita sí. Figuras: pp. 352-383 según el ciclo. |
| G83 | Ciclo fijo de taladrado axial / roscado con macho | `12-ciclos-fijos.md` | 384 | 275 | **[revisado a mano]**; Indicadores: V; El título de la sección (9.6) incluye el roscado con macho, que la tabla de funciones omite. El parámetro H5.5 queda dentro de una celda de tabla en pp. 384-385. |
| G84 | Ciclo fijo de torneado de tramos curvos | `12-ciclos-fijos.md` | 386 | 275 | **[revisado a mano]**; Indicadores: V; Usar el PDF (CALIDAD.md): los dibujos del centro del arco (I/K) y las figuras de funcionamiento se perdieron (pp. 386-393). |
| G85 | Ciclo fijo de refrentado de tramos curvos | `12-ciclos-fijos.md` | 390 | 275 | **[revisado a mano]**; Indicadores: V; Usar el PDF (CALIDAD.md): los dibujos del centro del arco (I/K) y las figuras de funcionamiento se perdieron (pp. 386-393). |
| G86 | Ciclo fijo de roscado longitudinal | `12-ciclos-fijos.md` | 394 | 275 | **[revisado a mano]**; Indicadores: V; La fórmula de las profundizaciones (B, B√2, B√3...) se perdió en la conversión: leer la pág. 395 del PDF. Usar el PDF (CALIDAD.md): también las figuras de entrada de rosca (A, L>0/L<0), pp. 394-396. |
| G87 | Ciclo fijo de roscado frontal | `12-ciclos-fijos.md` | 398 | 275 | **[revisado a mano]**; Indicadores: V; La fórmula de las profundizaciones (B, B√2, B√3...) se perdió en la conversión: leer la pág. 398 del PDF. Usar el PDF (CALIDAD.md): el funcionamiento básico y las roscas de varias entradas tienen ejemplos aplanados (pp. 396-402). |
| G88 | Ciclo fijo de ranurado en el eje X | `12-ciclos-fijos.md` | 403 | 275 | Indicadores: V |
| G89 | Ciclo fijo de ranurado en el eje Z | `12-ciclos-fijos.md` | 405 | 275 | Indicadores: V |
| G90 | Programación absoluta | `06-ejes-y-sistemas-de-coordenadas.md` | 254 | 275 | Indicadores: M D? |
| G91 | Programación incremental | `06-ejes-y-sistemas-de-coordenadas.md` | 254 | 275 | Indicadores: M D? V |
| G92 | Preselección de cotas / Limitación velocidad del cabezal | `07-sistemas-de-referencia.md` | 268 | 275 |  |
| G93 | Preselección del origen polar | `07-sistemas-de-referencia.md` | 271 | 275 |  |
| G94 | Avance en milímetros (pulgadas) por minuto | `08-programacion-segun-codigo-iso.md` | 276 | 275 | Indicadores: M D? |
| G95 | Avance en milímetros (pulgadas) por revolución | `08-programacion-segun-codigo-iso.md` | 277 | 275 | Indicadores: M D? V |
| G96 | Velocidad de corte constante | `08-programacion-segun-codigo-iso.md` | 279 | 275 | Indicadores: M V; la tabla del manual da el apartado 5.3.1; el título con el código es el 5.4.1 |
| G97 | Velocidad de giro del cabezal en RPM | `08-programacion-segun-codigo-iso.md` | 279 | 275 | Indicadores: M D; la tabla del manual da el apartado 5.3.2; el título con el código es el 5.4.2 |

### Funciones M de 8055T (14)

| Código | Descripción | Fichero | Pág. PDF | Pág. lista | Notas |
|---|---|---|---|---|---|
| M00 | Parada de programa | `08-programacion-segun-codigo-iso.md` | 288 | 288 |  |
| M01 | Parada condicional del programa | `08-programacion-segun-codigo-iso.md` | 288 | 288 |  |
| M02 | Final de programa | `08-programacion-segun-codigo-iso.md` | 288 | 288 |  |
| M03 | Arranque del cabezal a derechas (sentido horario) | `08-programacion-segun-codigo-iso.md` | 288 | 288 |  |
| M04 | Arranque del cabezal a izquierdas (sentido anti-horario) | `08-programacion-segun-codigo-iso.md` | 288 | 288 |  |
| M05 | Parada del cabezal | `08-programacion-segun-codigo-iso.md` | 288 | 288 |  |
| M06 | Código de cambio de herramienta | `08-programacion-segun-codigo-iso.md` | 289 | 289 | **[revisado a mano]** |
| M19 | Parada orientada del cabezal | `08-programacion-segun-codigo-iso.md` | 289 | 289 |  |
| M30 | Final de programa con vuelta al comienzo | `08-programacion-segun-codigo-iso.md` | 288 | 288 |  |
| M41 | Gama de cabezal 1 (velocidad máxima limitada por MAXGEAR1) | `08-programacion-segun-codigo-iso.md` | 290 | 290 | **[revisado a mano]**; sección compartida con M42, M43, M44; Descripción propia del código: el manual la da junta con M42, M43, M44 (título «M41, M42, M43, M44. Cambio de gamas del cabezal» y su texto sobre las 4 gamas y MAXGEAR1-4). |
| M42 | Gama de cabezal 2 (velocidad máxima limitada por MAXGEAR2) | `08-programacion-segun-codigo-iso.md` | 290 | 290 | **[revisado a mano]**; sección compartida con M41, M43, M44; Descripción propia del código: el manual la da junta con M41, M43, M44 (título «M41, M42, M43, M44. Cambio de gamas del cabezal» y su texto sobre las 4 gamas y MAXGEAR1-4). |
| M43 | Gama de cabezal 3 (velocidad máxima limitada por MAXGEAR3) | `08-programacion-segun-codigo-iso.md` | 290 | 290 | **[revisado a mano]**; sección compartida con M41, M42, M44; Descripción propia del código: el manual la da junta con M41, M42, M44 (título «M41, M42, M43, M44. Cambio de gamas del cabezal» y su texto sobre las 4 gamas y MAXGEAR1-4). |
| M44 | Gama de cabezal 4 (velocidad máxima limitada por MAXGEAR4) | `08-programacion-segun-codigo-iso.md` | 290 | 290 | **[revisado a mano]**; sección compartida con M41, M42, M43; Descripción propia del código: el manual la da junta con M41, M42, M43 (título «M41, M42, M43, M44. Cambio de gamas del cabezal» y su texto sobre las 4 gamas y MAXGEAR1-4). |
| M45 | Cabezal auxiliar / herramienta motorizada | `08-programacion-segun-codigo-iso.md` | 290 | 290 |  |

### Sentencias de lenguaje de alto nivel de 8055T (34)

Lista completa del apéndice C (pp. 501-502) más asignación y parámetros P. Los ejemplos de GOTO/RPT/CALL aparecen aplanados en el Markdown (ver CALIDAD.md).

| Sentencia | Descripción | Fichero | Pág. PDF | Notas |
|---|---|---|---|---|
| = (asignación) | Sentencia de asignación: da valor a un parámetro o variable | `15-sentencias-de-control-de-los-programas.md` | 473 |  |
| Operadores y funciones | Operadores aritméticos, relacionales y lógicos y funciones (SIN, COS, SQRT...) para expresiones | `14-programacion-en-lenguaje-de-alto-nivel.md` | 469 |  |
| Pn (parámetros) | Parámetros o variables de propósito general | `14-programacion-en-lenguaje-de-alto-nivel.md` | 442 |  |
| ERROR | Detiene el programa y visualiza un error | `15-sentencias-de-control-de-los-programas.md` | 474 |  |
| MSG | Visualiza un mensaje | `15-sentencias-de-control-de-los-programas.md` | 474 |  |
| ESBLK | Ejecuta varios bloques como si fueran uno (hasta DSBLK) | `15-sentencias-de-control-de-los-programas.md` | 475 |  |
| DSBLK | Fin del tratamiento de bloques como uno solo | `15-sentencias-de-control-de-los-programas.md` | 475 |  |
| ESTOP | Habilita la tecla Stop y la señal de stop externa | `15-sentencias-de-control-de-los-programas.md` | 475 |  |
| DSTOP | Inhabilita la tecla Stop y la señal de stop externa | `15-sentencias-de-control-de-los-programas.md` | 475 |  |
| EFHOLD | Habilita la señal Feed-hold | `15-sentencias-de-control-de-los-programas.md` | 475 |  |
| DFHOLD | Inhabilita la señal Feed-hold | `15-sentencias-de-control-de-los-programas.md` | 475 |  |
| GOTO | Salto incondicional a una etiqueta N | `15-sentencias-de-control-de-los-programas.md` | 476 |  |
| RPT | Repetición de un tramo de programa entre dos etiquetas N | `15-sentencias-de-control-de-los-programas.md` | 476 |  |
| IF | Condicional IF ... ELSE | `15-sentencias-de-control-de-los-programas.md` | 477 |  |
| SUB | Definición de subrutina | `15-sentencias-de-control-de-los-programas.md` | 478 |  |
| RET | Fin de subrutina | `15-sentencias-de-control-de-los-programas.md` | 478 |  |
| CALL | Llamada a subrutina | `15-sentencias-de-control-de-los-programas.md` | 478 |  |
| PCALL | Llamada a subrutina con parámetros locales | `15-sentencias-de-control-de-los-programas.md` | 480 |  |
| MCALL | Subrutina modal con parámetros locales | `15-sentencias-de-control-de-los-programas.md` | 481 | sin título propio: primera aparición como sentencia en el capítulo 12 |
| MDOFF | Anulación de subrutina modal | `15-sentencias-de-control-de-los-programas.md` | 482 |  |
| PROBE | Ciclo fijo de palpador (con parámetros) | `15-sentencias-de-control-de-los-programas.md` | 482 |  |
| REPOS | Reposicionamiento en subrutinas de interrupción | `15-sentencias-de-control-de-los-programas.md` | 483 |  |
| EXEC | Comienza la ejecución de un programa | `15-sentencias-de-control-de-los-programas.md` | 484 |  |
| OPEN | Comienza la edición de un programa nuevo | `15-sentencias-de-control-de-los-programas.md` | 484 |  |
| WRITE | Añade un bloque al programa en edición | `15-sentencias-de-control-de-los-programas.md` | 485 |  |
| PAGE | Visualiza una página de usuario o de sistema | `15-sentencias-de-control-de-los-programas.md` | 487 |  |
| SYMBOL | Visualiza un símbolo en pantalla | `15-sentencias-de-control-de-los-programas.md` | 487 |  |
| IB | Entrada de datos del usuario (INPUT) | `15-sentencias-de-control-de-los-programas.md` | 488 |  |
| ODW | Define una ventana de datos | `15-sentencias-de-control-de-los-programas.md` | 488 |  |
| DW | Visualiza datos en ventanas | `15-sentencias-de-control-de-los-programas.md` | 489 |  |
| SK | Define un menú de softkeys | `15-sentencias-de-control-de-los-programas.md` | 490 |  |
| WKEY | Espera a que se pulse una tecla | `15-sentencias-de-control-de-los-programas.md` | 490 |  |
| WBUF | Escribe en el buffer de entrada de datos | `15-sentencias-de-control-de-los-programas.md` | 491 |  |
| SYSTEM | Finaliza el programa de personalización | `15-sentencias-de-control-de-los-programas.md` | 491 |  |

## 8055M — Fagor 8055 fresadora (8055M)

Fuente de la lista: tabla de funciones G del capítulo 5 y apéndice A (pp. 437-438), que es la copia limpia con los indicadores M/D/V; funciones M: secciones del apartado de la función auxiliar (M). Los códigos de forma de herramienta (T) y demás tablas no son funciones G/M.

### Funciones G de 8055M (102)

| Código | Descripción | Fichero | Pág. PDF | Pág. lista | Notas |
|---|---|---|---|---|---|
| G00 | Posicionamiento rápido | `07-control-de-la-trayectoria.md` | 81 | 62 | Indicadores: M D? V |
| G01 | Interpolación lineal | `07-control-de-la-trayectoria.md` | 82 | 62 | Indicadores: M D? V |
| G02 | Interpolación circular (helicoidal) derechas | `07-control-de-la-trayectoria.md` | 83 | 62 | Indicadores: M V |
| G03 | Interpolación circular (helicoidal) izquierdas | `07-control-de-la-trayectoria.md` | 83 | 62 | Indicadores: M V |
| G04 | Temporización/Detención de la preparación de bloques | `08-funciones-preparatorias-adicionales.md` | 107 | 62 |  |
| G05 | Arista matada | `08-funciones-preparatorias-adicionales.md` | 110 | 62 | Indicadores: M D? V |
| G06 | Centro circunferencia en coordenadas absolutas | `07-control-de-la-trayectoria.md` | 88 | 62 | Indicadores: V |
| G07 | Arista viva | `08-funciones-preparatorias-adicionales.md` | 109 | 62 | Indicadores: M D? |
| G08 | Circunferencia tangente a trayectoria anterior | `07-control-de-la-trayectoria.md` | 89 | 62 | Indicadores: V |
| G09 | Circunferencia por tres puntos | `07-control-de-la-trayectoria.md` | 90 | 62 | Indicadores: V |
| G10 | Anulación de imagen espejo | `08-funciones-preparatorias-adicionales.md` | 116 | 62 | Indicadores: M D |
| G11 | Imagen espejo en X | `08-funciones-preparatorias-adicionales.md` | 116 | 62 | Indicadores: M V |
| G12 | Imagen espejo en Y | `08-funciones-preparatorias-adicionales.md` | 116 | 62 | Indicadores: M V |
| G13 | Imagen espejo en Z | `08-funciones-preparatorias-adicionales.md` | 116 | 62 | Indicadores: M V |
| G14 | Imagen espejo en las direcciones programadas | `08-funciones-preparatorias-adicionales.md` | 116 | 62 | Indicadores: M V |
| G15 | Selección del eje longitudinal | `09-compensacion-de-herramientas.md` | 140 | 62 | Indicadores: M V |
| G16 | Selección plano principal por dos direcciones y eje longitudinal | `04-ejes-y-sistemas-de-coordenadas.md` | 40 | 62 | Indicadores: M V |
| G17 | Plano principal X-Y y longitudinal Z | `04-ejes-y-sistemas-de-coordenadas.md` | 40 | 62 | Indicadores: M D? V |
| G18 | Plano principal Z-X y longitudinal Y | `04-ejes-y-sistemas-de-coordenadas.md` | 40 | 62 | Indicadores: M D? V |
| G19 | Plano principal Y-Z y longitudinal X | `04-ejes-y-sistemas-de-coordenadas.md` | 40 | 62 | Indicadores: M V |
| G20 | Definición límites inferiores zonas de trabajo | `04-ejes-y-sistemas-de-coordenadas.md` | 51 | 62 | sin código en el título: apartado 3.7.1 de la tabla |
| G21 | Definición límites superiores zonas de trabajo | `04-ejes-y-sistemas-de-coordenadas.md` | 51 | 62 | sin código en el título: apartado 3.7.1 de la tabla |
| G22 | Habilitación/deshabilitación zonas de trabajo | `04-ejes-y-sistemas-de-coordenadas.md` | 52 | 62 | Indicadores: V; sin código en el título: apartado 3.7.2 de la tabla |
| G28 | Selecciona el segundo cabezal | `06-programacion-segun-codigo-iso.md` | 71 | 62 | Indicadores: M V |
| G28-G29 | Conmutación de ejes | `08-funciones-preparatorias-adicionales.md` | 126 | 62 | Indicadores: V |
| G29 | Selecciona el cabezal principal | `06-programacion-segun-codigo-iso.md` | 71 | 62 | Indicadores: M D |
| G30 | Sincronización de cabezales (desfase) | `06-programacion-segun-codigo-iso.md` | 72 | 62 | Indicadores: M V |
| G32 | Avance F como función inversa del tiempo | `07-control-de-la-trayectoria.md` | 100 | 62 | Indicadores: M V |
| G33 | Roscado electrónico | `07-control-de-la-trayectoria.md` | 96 | 62 | Indicadores: M V |
| G34 | Roscado de paso variable | `07-control-de-la-trayectoria.md` | 98 | 62 |  |
| G36 | Redondeo de aristas | `07-control-de-la-trayectoria.md` | 94 | 62 | Indicadores: V |
| G37 | Entrada tangencial | `07-control-de-la-trayectoria.md` | 92 | 62 | Indicadores: V |
| G38 | Salida tangencial | `07-control-de-la-trayectoria.md` | 93 | 62 | Indicadores: V |
| G39 | Achaflanado | `07-control-de-la-trayectoria.md` | 95 | 62 | Indicadores: V |
| G40 | Anulación de compensación radial | `09-compensacion-de-herramientas.md` | 128 | 62 | Indicadores: M D |
| G41 | Compensación radial herramienta a la izquierda | `09-compensacion-de-herramientas.md` | 128 | 62 | Indicadores: M V |
| G41 N | Detección de colisiones | `09-compensacion-de-herramientas.md` | 142 | 62 | Indicadores: M V |
| G42 | Compensación radial herramienta a la derecha | `09-compensacion-de-herramientas.md` | 128 | 62 | Indicadores: M V |
| G42 N | Detección de colisiones | `09-compensacion-de-herramientas.md` | 142 | 62 | Indicadores: M V |
| G43 | Compensación longitudinal | `09-compensacion-de-herramientas.md` | 140 | 62 | Indicadores: M D? V |
| G44 | Anulación de compensación longitudinal | `09-compensacion-de-herramientas.md` | 140 | 62 | Indicadores: M D? |
| G45 | Control tangencial (G45) | `07-control-de-la-trayectoria.md` | 103 | 62 | Indicadores: M V |
| G47 | Desplazar la herramienta según el sistema de coordenadas de la herramienta | `16-transformacion-de-coordenadas.md` | 424 | 62 | Indicadores: V |
| G48 | Transformación TCP | `16-transformacion-de-coordenadas.md` | 428 | 62 | Indicadores: M V |
| G49 | Definición del plano inclinado | `16-transformacion-de-coordenadas.md` | 413 | 62 | Indicadores: M V |
| G50 | Arista matada controlada | `08-funciones-preparatorias-adicionales.md` | 111 | 63 | Indicadores: M V |
| G51 | Look-Ahead | `08-funciones-preparatorias-adicionales.md` | 112 | 63 | Indicadores: M V |
| G52 | Movimiento contra tope | `07-control-de-la-trayectoria.md` | 99 | 63 | Indicadores: V |
| G53 | Programación respecto al cero máquina | `05-sistemas-de-referencia.md` | 55 | 63 | Indicadores: V |
| G54 | Traslado de origen absoluto 1 | `05-sistemas-de-referencia.md` | 58 | 63 | Indicadores: M V |
| G55 | Traslado de origen absoluto 2 | `05-sistemas-de-referencia.md` | 58 | 63 | Indicadores: M V; sin código en el título: apartado 4.4.2 de la tabla |
| G56 | Traslado de origen absoluto 3 | `05-sistemas-de-referencia.md` | 58 | 63 | Indicadores: M V; sin código en el título: apartado 4.4.2 de la tabla |
| G57 | Traslado de origen absoluto 4 | `05-sistemas-de-referencia.md` | 58 | 63 | Indicadores: M V; sin código en el título: apartado 4.4.2 de la tabla |
| G58 | Traslado de origen aditivo 1 | `05-sistemas-de-referencia.md` | 58 | 63 | Indicadores: M V; sin código en el título: apartado 4.4.2 de la tabla |
| G59 | Traslado de origen aditivo 2 | `05-sistemas-de-referencia.md` | 58 | 63 | Indicadores: M V |
| G60 | Mecanizado múltiple en línea recta | `11-mecanizados-multiples.md` | 202 | 63 | **[revisado a mano]**; Indicadores: V; Figuras de los mecanizados múltiples (pp. 201-218) perdidas: leer el PDF para la geometría. |
| G61 | Mecanizado múltiple formando un paralelogramo | `11-mecanizados-multiples.md` | 204 | 63 | **[revisado a mano]**; Indicadores: V; Figuras de los mecanizados múltiples (pp. 201-218) perdidas: leer el PDF para la geometría. |
| G62 | Mecanizado múltiple en malla | `11-mecanizados-multiples.md` | 207 | 63 | **[revisado a mano]**; Indicadores: V; Figuras de los mecanizados múltiples (pp. 201-218) perdidas: leer el PDF para la geometría. |
| G63 | Mecanizado múltiple formando una circunferencia | `11-mecanizados-multiples.md` | 210 | 63 | **[revisado a mano]**; Indicadores: V; Figuras de los mecanizados múltiples (pp. 201-218) perdidas: leer el PDF para la geometría. |
| G64 | Mecanizado múltiple formando un arco | `11-mecanizados-multiples.md` | 213 | 63 | **[revisado a mano]**; Indicadores: V; Figuras de los mecanizados múltiples (pp. 201-218) perdidas: leer el PDF para la geometría. |
| G65 | Mecanizado programado mediante una cuerda de arco | `11-mecanizados-multiples.md` | 216 | 63 | **[revisado a mano]**; Indicadores: V; Figuras de los mecanizados múltiples (pp. 201-218) perdidas: leer el PDF para la geometría. |
| G66 | Ciclo fijo de cajeras con islas | `12-ciclo-fijo-de-cajera-con-islas.md` | 221 | 63 | **[revisado a mano]**; Indicadores: V; sin código en el título: apartado 11.1 de la tabla; Usar el PDF (CALIDAD.md): casi toda la explicación de las cajeras con islas es gráfica (contornos, islas, cotas; pp. 219-280). |
| G67 | Ciclo fijo: Operación de desbaste de cajeras con islas | `12-ciclo-fijo-de-cajera-con-islas.md` | 225 | 63 | **[revisado a mano]**; Indicadores: V; sin código en el título: apartado 11.1.2 de la tabla; Operación de desbaste dentro del ciclo de cajeras con islas (G66). Usar el PDF (CALIDAD.md): casi toda la explicación de las cajeras con islas es gráfica (contornos, islas, cotas; pp. 219-280). |
| G68 | Ciclo fijo: Operación de acabado de cajeras con islas | `12-ciclo-fijo-de-cajera-con-islas.md` | 228 | 63 | **[revisado a mano]**; Indicadores: V; sin código en el título: apartado 11.1.3 de la tabla; Operación de acabado dentro del ciclo de cajeras con islas (G66). Usar el PDF (CALIDAD.md): casi toda la explicación de las cajeras con islas es gráfica (contornos, islas, cotas; pp. 219-280). |
| G69 | Ciclo fijo de taladrado profundo con paso variable | `10-ciclos-fijos.md` | 153 | 63 | **[revisado a mano]**; Indicadores: M V; Usar el PDF (CALIDAD.md): las figuras de geometría del ciclo (pp. 146-199 del cap. 9) no están en el Markdown; los parámetros escritos sí. |
| G70 | Programación en pulgadas | `04-ejes-y-sistemas-de-coordenadas.md` | 42 | 63 | Indicadores: M D? V |
| G71 | Programación en milímetros | `04-ejes-y-sistemas-de-coordenadas.md` | 42 | 63 | Indicadores: M D? |
| G72 | Factor de escala general y particulares | `08-funciones-preparatorias-adicionales.md` | 117 | 63 | Indicadores: M V |
| G73 | Giro del sistema de coordenadas | `08-funciones-preparatorias-adicionales.md` | 121 | 63 | Indicadores: M V |
| G74 | Búsqueda de referencia máquina | `05-sistemas-de-referencia.md` | 54 | 63 | Indicadores: V |
| G75 | Movimiento con palpador hasta tocar | `13-trabajo-con-palpador.md` | 282 | 63 | Indicadores: V |
| G76 | Movimiento con palpador hasta dejar de tocar | `13-trabajo-con-palpador.md` | 282 | 63 | Indicadores: V |
| G77 | Acoplo electrónico de ejes | `08-funciones-preparatorias-adicionales.md` | 124 | 63 | **[revisado a mano]**; Indicadores: M V; En la tabla de la pág. 63 las columnas D y V están fusionadas; los indicadores son los del apéndice A (pág. 438). |
| G77S | Sincronización de cabezales | `06-programacion-segun-codigo-iso.md` | 72 | 63 | Indicadores: M V |
| G78 | Anulación del acoplo electrónico | `08-funciones-preparatorias-adicionales.md` | 125 | 63 | **[revisado a mano]**; Indicadores: M D; En la tabla de la pág. 63 las columnas D y V están fusionadas; los indicadores son los del apéndice A (pág. 438). |
| G78S | Anulación de la sincronización de cabezales | `06-programacion-segun-codigo-iso.md` | 72 | 63 | Indicadores: M D |
| G79 | Modificación de parámetros de un ciclo fijo | `10-ciclos-fijos.md` | 146 | 63 |  |
| G80 | Anulación de ciclo fijo | `10-ciclos-fijos.md` | 148 | 63 | Indicadores: M D; sin código en el título: apartado 9.3 de la tabla |
| G81 | Ciclo fijo de taladrado | `10-ciclos-fijos.md` | 158 | 63 | **[revisado a mano]**; Indicadores: M V; Usar el PDF (CALIDAD.md): las figuras de geometría del ciclo (pp. 146-199 del cap. 9) no están en el Markdown; los parámetros escritos sí. |
| G82 | Ciclo fijo de taladrado con temporización | `10-ciclos-fijos.md` | 161 | 63 | **[revisado a mano]**; Indicadores: M V; Usar el PDF (CALIDAD.md): las figuras de geometría del ciclo (pp. 146-199 del cap. 9) no están en el Markdown; los parámetros escritos sí. |
| G83 | Ciclo fijo de taladrado profundo con paso constante | `10-ciclos-fijos.md` | 164 | 63 | **[revisado a mano]**; Indicadores: M V; El parámetro J y el retroceso fijo de 1 mm entre pasos solo están en el dibujo: leer la pág. 165 del PDF. |
| G84 | Ciclo fijo de roscado con macho | `10-ciclos-fijos.md` | 168 | 63 | **[revisado a mano]**; Indicadores: M V; Usar el PDF (CALIDAD.md): las figuras de geometría del ciclo (pp. 146-199 del cap. 9) no están en el Markdown; los parámetros escritos sí. |
| G85 | Ciclo fijo de escariado | `10-ciclos-fijos.md` | 173 | 63 | **[revisado a mano]**; Indicadores: M V; Usar el PDF (CALIDAD.md): las figuras de geometría del ciclo (pp. 146-199 del cap. 9) no están en el Markdown; los parámetros escritos sí. |
| G86 | Ciclo fijo de mandrinado con retroceso en G00 | `10-ciclos-fijos.md` | 175 | 63 | **[revisado a mano]**; Indicadores: M V; Usar el PDF (CALIDAD.md): las figuras de geometría del ciclo (pp. 146-199 del cap. 9) no están en el Markdown; los parámetros escritos sí. |
| G87 | Ciclo fijo de cajera rectangular | `10-ciclos-fijos.md` | 178 | 63 | **[revisado a mano]**; Indicadores: M V; El signo de J (sentido de mecanizado) solo está en el dibujo: leer la pág. 179 del PDF. |
| G88 | Ciclo fijo de cajera circular | `10-ciclos-fijos.md` | 184 | 63 | **[revisado a mano]**; Indicadores: M V; Usar el PDF (CALIDAD.md): las figuras de geometría del ciclo (pp. 146-199 del cap. 9) no están en el Markdown; los parámetros escritos sí. |
| G89 | Ciclo fijo de mandrinado con retroceso en G01 | `10-ciclos-fijos.md` | 190 | 63 | **[revisado a mano]**; Indicadores: M V; Usar el PDF (CALIDAD.md): las figuras de geometría del ciclo (pp. 146-199 del cap. 9) no están en el Markdown; los parámetros escritos sí. |
| G90 | Programación absoluta | `04-ejes-y-sistemas-de-coordenadas.md` | 43 | 63 | Indicadores: M D? |
| G91 | Programación incremental | `04-ejes-y-sistemas-de-coordenadas.md` | 43 | 63 | Indicadores: M D? V |
| G92 | Preselección de cotas / Limitación velocidad del cabezal | `05-sistemas-de-referencia.md` | 57 | 63 |  |
| G93 | Preselección del origen polar | `05-sistemas-de-referencia.md` | 60 | 63 |  |
| G94 | Avance en milímetros (pulgadas) por minuto | `06-programacion-segun-codigo-iso.md` | 66 | 63 | **[revisado a mano]**; Indicadores: M D?; Usar el PDF (CALIDAD.md): las fórmulas de Fx, Fy, Fc (pág. 66) quedaron ilegibles. |
| G95 | Avance en milímetros (pulgadas) por revolución | `06-programacion-segun-codigo-iso.md` | 67 | 63 | Indicadores: M D? V |
| G96 | Velocidad del punto de corte constante | `06-programacion-segun-codigo-iso.md` | 68 | 63 | Indicadores: M V |
| G97 | Velocidad centro de la herramienta constante | `06-programacion-segun-codigo-iso.md` | 69 | 63 | Indicadores: M D |
| G98 | Vuelta plano de partida al final ciclo fijo | `10-ciclos-fijos.md` | 150 | 63 | Indicadores: M D; sin código en el título: apartado 9.5 de la tabla |
| G99 | Vuelta plano de referencia al final ciclo fijo | `10-ciclos-fijos.md` | 150 | 63 | Indicadores: M V; sin código en el título: apartado 9.5 de la tabla |
| G145 | Desactivación temporal del control tangencial | `07-control-de-la-trayectoria.md` | 104 | 63 | Indicadores: M V |
| G159 | Traslados de origen absolutos | `05-sistemas-de-referencia.md` | 58 | 64 | Indicadores: M |
| G210 | Ciclo fijo de fresado de taladro | `10-ciclos-fijos.md` | 192 | 64 | Indicadores: M V |
| G211 | Ciclo fijo de fresado de rosca interior | `10-ciclos-fijos.md` | 195 | 64 | Indicadores: M V |
| G212 | Ciclo fijo de fresado de rosca exterior | `10-ciclos-fijos.md` | 198 | 64 | Indicadores: M V |

### Funciones M de 8055M (14)

| Código | Descripción | Fichero | Pág. PDF | Pág. lista | Notas |
|---|---|---|---|---|---|
| M00 | Parada de programa | `06-programacion-segun-codigo-iso.md` | 75 | 75 |  |
| M01 | Parada condicional del programa | `06-programacion-segun-codigo-iso.md` | 75 | 75 |  |
| M02 | Final de programa | `06-programacion-segun-codigo-iso.md` | 75 | 75 |  |
| M03 | Arranque del cabezal a derechas (sentido horario) | `06-programacion-segun-codigo-iso.md` | 75 | 75 | **[revisado a mano]**; sección compartida con M04, M05; Descripción propia del código: el manual la da junta con M04, M05 (título 5.7.5 «M03, M4, M5. Arranque y parada de cabezal» y los subtítulos M03/M04/M05). |
| M04 | Arranque del cabezal a izquierdas (sentido anti-horario) | `06-programacion-segun-codigo-iso.md` | 75 | 75 | **[revisado a mano]**; sección compartida con M03, M05; Descripción propia del código: el manual la da junta con M03, M05 (título 5.7.5 «M03, M4, M5. Arranque y parada de cabezal» y los subtítulos M03/M04/M05). |
| M05 | Parada del cabezal | `06-programacion-segun-codigo-iso.md` | 75 | 75 | **[revisado a mano]**; sección compartida con M03, M04; Descripción propia del código: el manual la da junta con M03, M04 (título 5.7.5 «M03, M4, M5. Arranque y parada de cabezal» y los subtítulos M03/M04/M05). |
| M06 | Código de cambio de herramienta | `06-programacion-segun-codigo-iso.md` | 77 | 77 |  |
| M19 | Parada orientada del cabezal | `06-programacion-segun-codigo-iso.md` | 78 | 78 |  |
| M30 | Final de programa con vuelta al comienzo | `06-programacion-segun-codigo-iso.md` | 75 | 75 |  |
| M41 | Gama de cabezal 1 (velocidad máxima limitada por MAXGEAR1) | `06-programacion-segun-codigo-iso.md` | 79 | 79 | **[revisado a mano]**; sección compartida con M42, M43, M44; Descripción propia del código: el manual la da junta con M42, M43, M44 (título 5.7.8 «M41, M42, M43, M44. Cambio de gamas del cabezal» y su texto sobre las 4 gamas y MAXGEAR1-4). |
| M42 | Gama de cabezal 2 (velocidad máxima limitada por MAXGEAR2) | `06-programacion-segun-codigo-iso.md` | 79 | 79 | **[revisado a mano]**; sección compartida con M41, M43, M44; Descripción propia del código: el manual la da junta con M41, M43, M44 (título 5.7.8 «M41, M42, M43, M44. Cambio de gamas del cabezal» y su texto sobre las 4 gamas y MAXGEAR1-4). |
| M43 | Gama de cabezal 3 (velocidad máxima limitada por MAXGEAR3) | `06-programacion-segun-codigo-iso.md` | 79 | 79 | **[revisado a mano]**; sección compartida con M41, M42, M44; Descripción propia del código: el manual la da junta con M41, M42, M44 (título 5.7.8 «M41, M42, M43, M44. Cambio de gamas del cabezal» y su texto sobre las 4 gamas y MAXGEAR1-4). |
| M44 | Gama de cabezal 4 (velocidad máxima limitada por MAXGEAR4) | `06-programacion-segun-codigo-iso.md` | 79 | 79 | **[revisado a mano]**; sección compartida con M41, M42, M43; Descripción propia del código: el manual la da junta con M41, M42, M43 (título 5.7.8 «M41, M42, M43, M44. Cambio de gamas del cabezal» y su texto sobre las 4 gamas y MAXGEAR1-4). |
| M45 | Cabezal auxiliar / herramienta motorizada | `06-programacion-segun-codigo-iso.md` | 80 | 80 |  |

### Sentencias de lenguaje de alto nivel de 8055M (37)

Lista completa del apéndice C (pp. 501-502) más asignación y parámetros P. Los ejemplos de GOTO/RPT/CALL aparecen aplanados en el Markdown (ver CALIDAD.md).

| Sentencia | Descripción | Fichero | Pág. PDF | Notas |
|---|---|---|---|---|
| = (asignación) | Sentencia de asignación: da valor a un parámetro o variable | `15-sentencias-de-control-de-los-programas.md` | 386 |  |
| Operadores y funciones | Operadores aritméticos, relacionales y lógicos y funciones (SIN, COS, SQRT...) para expresiones | `14-programacion-en-lenguaje-de-alto-nivel.md` | 381 | **[revisado a mano]**; Apartado 13.4 (sin título propio en el Markdown: aparece como línea en negrita en la pág. 381). |
| Pn (parámetros) | Parámetros o variables de propósito general | `14-programacion-en-lenguaje-de-alto-nivel.md` | 336 |  |
| ERROR | Detiene el programa y visualiza un error | `15-sentencias-de-control-de-los-programas.md` | 387 |  |
| MSG | Visualiza un mensaje | `15-sentencias-de-control-de-los-programas.md` | 387 |  |
| ESBLK | Ejecuta varios bloques como si fueran uno (hasta DSBLK) | `15-sentencias-de-control-de-los-programas.md` | 388 |  |
| DSBLK | Fin del tratamiento de bloques como uno solo | `15-sentencias-de-control-de-los-programas.md` | 388 |  |
| ESTOP | Habilita la tecla Stop y la señal de stop externa | `15-sentencias-de-control-de-los-programas.md` | 388 |  |
| DSTOP | Inhabilita la tecla Stop y la señal de stop externa | `15-sentencias-de-control-de-los-programas.md` | 388 |  |
| EFHOLD | Habilita la señal Feed-hold | `15-sentencias-de-control-de-los-programas.md` | 388 |  |
| DFHOLD | Inhabilita la señal Feed-hold | `15-sentencias-de-control-de-los-programas.md` | 388 |  |
| GOTO | Salto incondicional a una etiqueta N | `15-sentencias-de-control-de-los-programas.md` | 389 |  |
| RPT | Repetición de un tramo de programa entre dos etiquetas N | `15-sentencias-de-control-de-los-programas.md` | 389 |  |
| IF | Condicional IF ... ELSE | `15-sentencias-de-control-de-los-programas.md` | 389 |  |
| SUB | Definición de subrutina | `15-sentencias-de-control-de-los-programas.md` | 391 |  |
| RET | Fin de subrutina | `15-sentencias-de-control-de-los-programas.md` | 391 |  |
| CALL | Llamada a subrutina | `15-sentencias-de-control-de-los-programas.md` | 392 |  |
| PCALL | Llamada a subrutina con parámetros locales | `15-sentencias-de-control-de-los-programas.md` | 393 |  |
| MCALL | Subrutina modal con parámetros locales | `15-sentencias-de-control-de-los-programas.md` | 394 |  |
| MDOFF | Anulación de subrutina modal | `15-sentencias-de-control-de-los-programas.md` | 394 |  |
| PROBE | Ciclo fijo de palpador (con parámetros) | `15-sentencias-de-control-de-los-programas.md` | 395 |  |
| REPOS | Reposicionamiento en subrutinas de interrupción | `15-sentencias-de-control-de-los-programas.md` | 396 |  |
| EXEC | Comienza la ejecución de un programa | `15-sentencias-de-control-de-los-programas.md` | 397 |  |
| OPEN | Comienza la edición de un programa nuevo | `15-sentencias-de-control-de-los-programas.md` | 397 |  |
| WRITE | Añade un bloque al programa en edición | `15-sentencias-de-control-de-los-programas.md` | 398 |  |
| PAGE | Visualiza una página de usuario o de sistema | `15-sentencias-de-control-de-los-programas.md` | 401 |  |
| SYMBOL | Visualiza un símbolo en pantalla | `15-sentencias-de-control-de-los-programas.md` | 401 |  |
| IB | Entrada de datos del usuario (INPUT) | `15-sentencias-de-control-de-los-programas.md` | 401 |  |
| ODW | Define una ventana de datos | `15-sentencias-de-control-de-los-programas.md` | 402 |  |
| DW | Visualiza datos en ventanas | `15-sentencias-de-control-de-los-programas.md` | 402 |  |
| SK | Define un menú de softkeys | `15-sentencias-de-control-de-los-programas.md` | 402 |  |
| WKEY | Espera a que se pulse una tecla | `15-sentencias-de-control-de-los-programas.md` | 403 |  |
| WBUF | Escribe en el buffer de entrada de datos | `15-sentencias-de-control-de-los-programas.md` | 403 |  |
| SYSTEM | Finaliza el programa de personalización | `15-sentencias-de-control-de-los-programas.md` | 404 |  |
| DGWZ | Define una zona de gráficos de simulación (solo 8055M) | `15-sentencias-de-control-de-los-programas.md` | 387 |  |
| MEXEC | Ejecución de programa con subrutina modal (solo 8055M) | `15-sentencias-de-control-de-los-programas.md` | 397 |  |
| INIPAR | Inicializa parámetros de cinemática (solo 8055M) | `15-sentencias-de-control-de-los-programas.md` | 400 |  |

## HAAS-TORNO — Haas torno

Fuente de la lista: lista de códigos G (cap. 7) y M (cap. 8) del manual; la página del título de cada código se contrasta con la de la lista (impresa + 34). No se usan las tablas de índice de `00-preliminares.md`.

### Funciones G de HAAS-TORNO (124)

| Código | Descripción | Fichero | Pág. PDF | Pág. lista | Notas |
|---|---|---|---|---|---|
| G00 | Posicionamiento de movimiento rápido | `07-codigos-g.md` | 355 | 349 | Grupo 01 |
| G01 | Movimiento de interpolación lineal | `07-codigos-g.md` | 356 | 349 | Grupo 01 |
| G02 | Movimiento de interpolación circular en sentido horario | `07-codigos-g.md` | 363 | 349 | Grupo 01 |
| G03 | Movimiento de interpolación circular en sentido antihorario | `07-codigos-g.md` | 363 | 349 | Grupo 01 |
| G04 | Habitar | `07-codigos-g.md` | 365 | 349 | Grupo 00 |
| G09 | Parada exacta | `07-codigos-g.md` | 366 | 349 | Grupo 00 |
| G10 | Desplazamientos de configuración | `07-codigos-g.md` | 366 | 349 | Grupo 00 |
| G12 | Ciclo fijo: Fresado de cavidades circulares CW | `07-codigos-g.md` | 367 | 349 | **[revisado a mano]**; Grupo 00; Fresado de cavidad circular con herramienta motorizada (eje C). |
| G13 | Ciclo fijo: Fresado de cavidades circulares en sentido antihorario | `07-codigos-g.md` | 367 | 349 | **[revisado a mano]**; Grupo 00; Fresado de cavidad circular con herramienta motorizada (eje C). |
| G14 | Cambio de husillo secundario | `07-codigos-g.md` | 370 | 349 | Grupo 17 |
| G15 | Cancelación del intercambio de husillo secundario | `07-codigos-g.md` | 370 | 350 | Grupo 17 |
| G17 | Plano XY | `07-codigos-g.md` | 371 | 350 | Grupo 02 |
| G18 | Plano XZ | `07-codigos-g.md` | 371 | 350 | Grupo 02 |
| G19 | Avión YZ | `07-codigos-g.md` | 371 | 350 | Grupo 02 |
| G20 | Seleccione pulgadas | `07-codigos-g.md` | 371 | 350 | Grupo 06 |
| G21 | Seleccione métrica | `07-codigos-g.md` | 371 | 350 | Grupo 06 |
| G28 | Regreso al punto cero de la máquina | `07-codigos-g.md` | 371 | 350 | Grupo 00 |
| G29 | Regreso desde el punto de referencia | `07-codigos-g.md` | 372 | 350 | Grupo 00 |
| G31 | Función de omisión | `07-codigos-g.md` | 372 | 350 | Grupo 00 |
| G32 | Corte de roscas | `07-codigos-g.md` | 373 | 350 | Grupo 01 |
| G40 | Cancelación de la compensación de la punta de la herramienta | `07-codigos-g.md` | 375 | 350 | Grupo 07 |
| G41 | Compensación de la punta de la herramienta (TNC) izquierda | `07-codigos-g.md` | 376 | 350 | Grupo 07 |
| G42 | Compensación de la punta de la herramienta (TNC) derecha | `07-codigos-g.md` | 376 | 350 | Grupo 07 |
| G43 | Compensación de longitud de herramienta G43 + (Agregar) | `07-codigos-g.md` | 376 | 350 | Grupo 08 |
| G47 | Grabado de texto G47 | `07-codigos-g.md` | 377 | 350 | Grupo 00 |
| G50 | Límite de velocidad del husillo | `07-codigos-g.md` | 383 | 350 | **[revisado a mano]**; Grupo 00; la lista del manual apunta a la pág. PDF 377 (impresa 343 + 34); se usa la del título 7.1.19; G50 sale dos veces en la lista del manual: esta fila es el límite de velocidad del husillo (7.1.19); la otra, el desplazamiento de coordenadas globales (7.1.20). Ambos títulos están en la misma página PDF. |
| G50 | Establecer desplazamiento de coordenadas globales FANUC | `07-codigos-g.md` | 383 | — | **[revisado a mano]**; Segunda fila G50 de la lista del manual (la 1.ª es el límite de velocidad del husillo). |
| G52 | Establecer sistema de coordenadas local FANUC | `07-codigos-g.md` | 384 | 350 | Grupo 00 |
| G53 | Selección de coordenadas de máquina | `07-codigos-g.md` | 384 | 350 | Grupo 00 |
| G54 | Sistema de Coordenadas #1 FANUC | `07-codigos-g.md` | 384 | 350 | Grupo 12 |
| G55 | Sistema de coordenadas n.° 2 FANUC | `07-codigos-g.md` | 384 | 350 | Grupo 12 |
| G56 | Sistema de coordenadas n.° 3 FANUC | `07-codigos-g.md` | 384 | 350 | Grupo 12 |
| G57 | Sistema de coordenadas n.° 4 FANUC | `07-codigos-g.md` | 384 | 350 | Grupo 12 |
| G58 | Sistema de coordenadas n.° 5 FANUC | `07-codigos-g.md` | 384 | 351 | Grupo 12 |
| G59 | Sistema de coordenadas n.° 6 FANUC | `07-codigos-g.md` | 384 | 351 | Grupo 12 |
| G61 | Modal de parada exacta | `07-codigos-g.md` | 384 | 351 | Grupo 15 |
| G64 | Exacto Parar Cancelar G61 | `07-codigos-g.md` | 384 | 351 | Grupo 15 |
| G65 | Opción de llamada a subprograma macro | `07-codigos-g.md` | 385 | 351 | Grupo 00 |
| G66 | Llamada a subprograma macro modal | `07-codigos-g.md` | 386 | 351 | **[revisado a mano]**; Grupo 00; Descripción propia del código: el manual la da junta con G67 (título «G66 ... modal / Modal G67 ... Cancelar»). |
| G67 | Cancelar la llamada modal a subprograma macro | `07-codigos-g.md` | 386 | 351 | **[revisado a mano]**; Grupo 00; Descripción propia del código: el manual la da junta con G66 (título «G66 ... modal / Modal G67 ... Cancelar»). |
| G68 | Rotación | `07-codigos-g.md` | 388 | 351 | Grupo 16 |
| G69 | Cancelar rotación G68 | `07-codigos-g.md` | 389 | 351 | Grupo 16 |
| G70 | Ciclo fijo: Ciclo de acabado | `07-codigos-g.md` | 389 | 351 | **[revisado a mano]**; Grupo 00; El ejemplo de programa (pp. 389-390) está aplanado en una línea: reconstruir los bloques con el PDF. |
| G71 | Ciclo fijo: Ciclo de eliminación de material exterior/interior | `07-codigos-g.md` | 391 | 351 | **[revisado a mano]**; Grupo 00; Usar el PDF (CALIDAD.md): el signo de U, W, I, K en cada cuadrante del plano ZX (relaciones de direcciones, pp. 392 y 399) solo está en el dibujo. |
| G72 | Ciclo fijo: Ciclo de eliminación de material de cara final | `07-codigos-g.md` | 393 | 351 | **[revisado a mano]**; Grupo 00; El ejemplo de dos bloques y los dibujos (pp. 393-396) están aplanados o perdidos: leer el PDF. |
| G73 | Ciclo fijo: Ciclo de remoción de material de trayectoria irregular | `07-codigos-g.md` | 397 | 351 | Grupo 00 |
| G74 | Ciclo fijo: Ciclo de ranurado de la cara final | `07-codigos-g.md` | 399 | 351 | **[revisado a mano]**; Grupo 00; Usar el PDF (CALIDAD.md): para saber qué parámetros son obligatorios: los asteriscos de «opcional» no se conservan de forma fiable (pp. 399-401). |
| G75 | Ciclo fijo: Ciclo de ranurado OD/ID | `07-codigos-g.md` | 402 | 351 | **[revisado a mano]**; Grupo 00; Usar el PDF (CALIDAD.md): para saber qué parámetros son opcionales: los asteriscos no se conservan de forma fiable (pp. 402-404); dibujos perdidos. |
| G76 | Ciclo fijo: Ciclo de enhebrado, pasadas múltiples | `07-codigos-g.md` | 405 | 351 | **[revisado a mano]**; Grupo 00; Las figuras F7.35/F7.36 (profundidades, ángulo A/2) tienen rótulos mal traducidos: leer el PDF. |
| G80 | Cancelación de ciclo enlatado | `07-codigos-g.md` | 408 | 351 | **[revisado a mano]**; Grupo 09 |
| G81 | Ciclo fijo: Ciclo de perforación preprogramado | `07-codigos-g.md` | 409 | 351 | Grupo 09 |
| G82 | Ciclo fijo: Ciclo pregrabado de perforación puntual | `07-codigos-g.md` | 409 | 351 | Grupo 09 |
| G83 | Ciclo fijo: Ciclo de perforación enlatado de picoteo normal | `07-codigos-g.md` | 411 | 351 | Grupo 09 |
| G84 | Ciclo fijo: Ciclo de golpeo enlatado | `07-codigos-g.md` | 413 | 351 | Grupo 09 |
| G85 | Ciclo fijo: Ciclo enlatado aburrido | `07-codigos-g.md` | 416 | 351 | Grupo 09 |
| G86 | Ciclo fijo: Ciclo enlatado de aburrimiento y parada | `07-codigos-g.md` | 417 | 351 | Grupo 09 |
| G89 | Ciclo fijo: Ciclo enlatado de perforación y permanencia | `07-codigos-g.md` | 418 | 351 | Grupo 09 |
| G90 | Ciclo fijo: Ciclo de torneado OD/ID | `07-codigos-g.md` | 418 | 352 | Grupo 01 |
| G92 | Ciclo fijo: Ciclo de enhebrado | `07-codigos-g.md` | 420 | 352 | Grupo 01 |
| G94 | Ciclo fijo: Ciclo de cara final | `07-codigos-g.md` | 421 | 352 | Grupo 01 |
| G95 | Ciclo fijo: Macho de roscar rígido con herramientas motorizadas (cara) | `07-codigos-g.md` | 422 | 352 | Grupo 09 |
| G96 | Velocidad superficial constante en | `07-codigos-g.md` | 423 | 352 | Grupo 13 |
| G97 | Velocidad superficial constante desactivada | `07-codigos-g.md` | 423 | 352 | Grupo 13 |
| G98 | Alimentación por minuto | `07-codigos-g.md` | 424 | 352 | **[revisado a mano]**; Grupo 10; En este torno G98/G99 son avance por minuto/por revolución, no el retorno de plano de los ciclos fijos del fresado. |
| G99 | Alimentación por revolución | `07-codigos-g.md` | 424 | 352 | **[revisado a mano]**; Grupo 10; En este torno G98/G99 son avance por minuto/por revolución, no el retorno de plano de los ciclos fijos del fresado. |
| G100 | Desactivar imagen especular | `07-codigos-g.md` | 424 | 352 | Grupo 00 |
| G101 | Habilitar imagen especular | `07-codigos-g.md` | 424 | 352 | Grupo 00 |
| G103 | Bloque límite anticipado | `07-codigos-g.md` | 424 | 352 | Grupo 00 |
| G105 | Comando de barra servo | `07-codigos-g.md` | 425 | 352 | **[revisado a mano]**; Grupo 09; Comando de barra servo (grupo 09 en la lista del manual): no es un ciclo de mecanizado. |
| G107 | Mapeo cilíndrico G107 | `07-codigos-g.md` | 427 | 352 | Grupo 00 |
| G110 | Sistema de coordenadas n.° 7 | `07-codigos-g.md` | 428 | 352 | Grupo 12 |
| G111 | Sistema de coordenadas n.° 8 | `07-codigos-g.md` | 428 | 352 | Grupo 12 |
| G112 | Interpolación XY a XC | `07-codigos-g.md` | 428 | 352 | Grupo 04; la lista del manual apunta a la pág. PDF 423 (impresa 389 + 34); se usa la del título 7.1.58 |
| G113 | Cancelar G112 | `07-codigos-g.md` | 430 | 352 | Grupo 04 |
| G114 | Sistema de coordenadas n.° 9 | `07-codigos-g.md` | 430 | 352 | Grupo 12 |
| G115 | Sistema de coordenadas n.° 10 | `07-codigos-g.md` | 430 | 352 | Grupo 12 |
| G116 | Sistema de coordenadas n.° 11 | `07-codigos-g.md` | 430 | 352 | Grupo 12 |
| G117 | Sistema de coordenadas n.° 12 | `07-codigos-g.md` | 430 | 352 | Grupo 12 |
| G118 | Sistema de coordenadas n.° 13 | `07-codigos-g.md` | 430 | 352 | Grupo 12 |
| G119 | Sistema de coordenadas n.° 14 | `07-codigos-g.md` | 430 | 352 | Grupo 12 |
| G120 | Sistema de coordenadas n.° 15 | `07-codigos-g.md` | 430 | 353 | Grupo 12 |
| G121 | Sistema de coordenadas n.° 16 | `07-codigos-g.md` | 430 | 353 | Grupo 12 |
| G122 | Sistema de coordenadas n.° 17 | `07-codigos-g.md` | 430 | 353 | Grupo 12 |
| G123 | Sistema de coordenadas n.° 18 | `07-codigos-g.md` | 430 | 353 | Grupo 12 |
| G124 | Sistema de coordenadas n.° 19 | `07-codigos-g.md` | 430 | 353 | Grupo 12 |
| G125 | Sistema de coordenadas n.° 20 | `07-codigos-g.md` | 430 | 353 | Grupo 12 |
| G126 | Sistema de coordenadas n.° 21 | `07-codigos-g.md` | 430 | 353 | Grupo 12 |
| G127 | Sistema de coordenadas n.° 22 | `07-codigos-g.md` | 430 | 353 | Grupo 12 |
| G128 | Sistema de coordenadas n.° 23 | `07-codigos-g.md` | 430 | 353 | Grupo 12 |
| G129 | Sistema de coordenadas n.° 24 | `07-codigos-g.md` | 430 | 353 | Grupo 12 |
| G154 | Seleccione las coordenadas de trabajo P1-99 | `07-codigos-g.md` | 430 | 353 | Grupo 12 |
| G156 | Ciclo fijo: Ciclo enlatado de brochado | `07-codigos-g.md` | 432 | 353 | Grupo 09 |
| G167 | Modificar configuración | `07-codigos-g.md` | 438 | 353 | Grupo 00 |
| G170 | G170 Cancelar G171/G172 | `07-codigos-g.md` | 439 | 353 | Grupo 20 |
| G171 | Anulación de programación Radius G171 | `07-codigos-g.md` | 439 | 353 | Grupo 20 |
| G172 | Anulación de programación de diámetro G172 | `07-codigos-g.md` | 439 | 353 | Grupo 20 |
| G184 | Ciclo fijo: Ciclo de roscado inverso preprogramado para roscas a la izquierda | `07-codigos-g.md` | 439 | 353 | Grupo 09 |
| G186 | Ciclo fijo: Macho de roscar rígido con herramienta motorizada inversa (para roscas a la izquierda) | `07-codigos-g.md` | 440 | 353 | Grupo 09 |
| G187 | Control de precisión | `07-codigos-g.md` | 441 | 353 | Grupo 00 |
| G195 | Ciclo fijo: Roscado radial con herramienta motorizada hacia adelante (Diámetro) | `07-codigos-g.md` | 442 | 353 | Grupo 09 |
| G196 | Ciclo fijo: Roscado radial con herramienta motorizada inversa (diámetro) | `07-codigos-g.md` | 442 | 353 | Grupo 09 |
| G198 | Desactivar el control síncrono del husillo | `07-codigos-g.md` | 443 | 353 | Grupo 00; la lista del manual apunta a la pág. PDF 421 (impresa 387 + 34); se usa la del título 7.1.71 |
| G199 | Activar el control síncrono del husillo | `07-codigos-g.md` | 443 | 353 | Grupo 00 |
| G200 | Índice sobre la marcha | `07-codigos-g.md` | 445 | 354 | Grupo 00 |
| G211 | Ajuste manual de herramientas | `07-codigos-g.md` | 447 | 354 |  |
| G212 | Configuración automática de la herramienta | `07-codigos-g.md` | 447 | — | **[revisado a mano]**; No está en la lista del manual (solo G211); se define en la misma sección 7.1.74 que G211. |
| G234 | G234 Control del punto central de la herramienta (TCPC) (Grupo 08) | `07-codigos-g.md` | 448 | 354 | Grupo 08 |
| G241 | Ciclo fijo: Ciclo enlatado de taladro radial | `07-codigos-g.md` | 450 | 354 | Grupo 09 |
| G242 | Ciclo fijo: Ciclo prefabricado de perforación radial por puntos | `07-codigos-g.md` | 451 | 354 | Grupo 09 |
| G243 | Ciclo fijo: Ciclo enlatado de perforación radial normal por picoteo | `07-codigos-g.md` | 452 | 354 | Grupo 09 |
| G245 | Ciclo fijo: Ciclo enlatado de mandrinado radial | `07-codigos-g.md` | 454 | 354 | Grupo 09 |
| G246 | Ciclo fijo con orificio radial y parada | `07-codigos-g.md` | 456 | 354 | Grupo 09 |
| G249 | Ciclo fijo de perforación radial y tiempo de reposo | `07-codigos-g.md` | 457 | 354 | Grupo 09 |
| G250 | Cancelar escalado | `07-codigos-g.md` | 458 | 354 | Grupo 11 |
| G251 | Escalada | `07-codigos-g.md` | 458 | 354 | Grupo 11 |
| G254 | G254 Desplazamiento dinámico del trabajo (DWO) | `07-codigos-g.md` | 459 | 354 | Grupo 23 |
| G255 | G255 Cancelar compensación de trabajo dinámica (DWO) | `07-codigos-g.md` | 460 | 354 | Grupo 23 |
| G266 | Ejes visibles Movimiento lineal rápido % | `07-codigos-g.md` | 460 | 354 | Grupo 00 |
| G268 | Habilitar sistema de coordenadas de funciones | `07-codigos-g.md` | 461 | 354 | Grupo 14 |
| G269 | Deshabilitar sistema de coordenadas de funciones | `07-codigos-g.md` | 461 | 354 | Grupo 14 |
| G280 | Desactivar el modo seguro. | `07-codigos-g.md` | 462 | 354 | Grupo 00 |
| G281 | Activa el modo de funcionamiento seguro. | `07-codigos-g.md` | 462 | 354 | Grupo 00 |
| G390 | Comando de posición absoluta | `07-codigos-g.md` | 462 | 354 | Grupo 03 |
| G391 | Comando de posición incremental | `07-codigos-g.md` | 462 | 354 | Grupo 03 |

### Funciones M de HAAS-TORNO (110)

| Código | Descripción | Fichero | Pág. PDF | Pág. lista | Notas |
|---|---|---|---|---|---|
| M00 | Detener el programa | `08-codigos-m.md` | 468 | 465 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M01 (lista de códigos M y título de su sección). |
| M01 | Parada opcional del programa | `08-codigos-m.md` | 469 | 465 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M00 (lista de códigos M y título de su sección). |
| M02 | Fin del programa | `08-codigos-m.md` | 469 | 465 |  |
| M03 | Husillo en avance | `08-codigos-m.md` | 469 | 465 |  |
| M04 | Husillo en reversa | `08-codigos-m.md` | 469 | 465 |  |
| M05 | Parada del husillo | `08-codigos-m.md` | 469 | 465 |  |
| M08 | Refrigerante activado | `08-codigos-m.md` | 469 | 465 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M09 (lista de códigos M y título de su sección). |
| M09 | Refrigerante desactivado | `08-codigos-m.md` | 469 | 465 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M08 (lista de códigos M y título de su sección). |
| M10 | Sujetar el mandril (abrazadera de mandril) | `08-codigos-m.md` | 470 | 465 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M11 (lista de códigos M y título de su sección). |
| M11 | Soltar el mandril (abrazadera de liberación) | `08-codigos-m.md` | 470 | 465 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M10 (lista de códigos M y título de su sección). |
| M12 | Chorro de aire automático activado (opcional) | `08-codigos-m.md` | 470 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M13 (lista de códigos M y título de su sección). |
| M13 | Chorro de aire automático desactivado (opcional) | `08-codigos-m.md` | 470 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M12 (lista de códigos M y título de su sección). |
| M14 | Freno del husillo principal activado (eje C opcional) | `08-codigos-m.md` | 470 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M15 (lista de códigos M y título de su sección). |
| M15 | Freno del husillo principal desactivado (eje C opcional) | `08-codigos-m.md` | 470 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M14 (lista de códigos M y título de su sección). |
| M17 | Rotación de la torreta hacia adelante | `08-codigos-m.md` | 470 | 466 |  |
| M18 | Rotación de la torreta Rev | `08-codigos-m.md` | 470 | 466 |  |
| M19 | Husillo de orientación (opcional) | `08-codigos-m.md` | 471 | 466 |  |
| M21 | Avance del contrapunto (opcional) | `08-codigos-m.md` | 471 | 466 |  |
| M22 | Retracción del contrapunto (opcional) | `08-codigos-m.md` | 471 | 466 |  |
| M23 | Chaflán al final de las roscas activado (G76/G92) | `08-codigos-m.md` | 472 | 466 | **[revisado a mano]**; Texto de la sección 8.1.12 (pág. 472): «M23 / M24 Chaflán fuera de rosca Activado/Desactivado»; M23 realiza el chaflán y M24 no lo realiza. |
| M24 | Chaflán al final de las roscas desactivado (G76/G92) | `08-codigos-m.md` | 472 | 466 | **[revisado a mano]**; Texto de la sección 8.1.12 (pág. 472): «M23 / M24 Chaflán fuera de rosca Activado/Desactivado»; M23 realiza el chaflán y M24 no lo realiza. |
| M30 | Fin del programa y reinicio | `08-codigos-m.md` | 472 | 466 |  |
| M31 | Barrena delantera para astillas (opcional) | `08-codigos-m.md` | 472 | 466 |  |
| M33 | Tope del sinfín de virutas (opcional) | `08-codigos-m.md` | 472 | 466 |  |
| M35 | Posición de separación del recolector de piezas | `08-codigos-m.md` | 472 | 466 |  |
| M36 | Recolector de piezas activado (opcional) | `08-codigos-m.md` | 473 | 466 |  |
| M37 | Desmontador de piezas (opcional) | `08-codigos-m.md` | 473 | 466 |  |
| M38 | Variación de velocidad del husillo activada | `08-codigos-m.md` | 473 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M39 (lista de códigos M y título de su sección). |
| M39 | Variación de velocidad del husillo desactivada | `08-codigos-m.md` | 473 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M38 (lista de códigos M y título de su sección). |
| M41 | Marcha baja (opcional) | `08-codigos-m.md` | 473 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M42 (lista de códigos M y título de su sección). |
| M42 | Marcha alta (opcional) | `08-codigos-m.md` | 473 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M41 (lista de códigos M y título de su sección). |
| M43 | Desbloqueo de torreta (solo para uso del servicio) | `08-codigos-m.md` | 473 | 466 |  |
| M44 | Bloqueo de torreta (solo para uso de servicio) | `08-codigos-m.md` | 473 | 466 |  |
| M51 | Activar el relé con código M integrado n.º 1 (de M51-M56) | `08-codigos-m.md` | 473 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M52, M53, M54, M55, M56 (rango M51-M56 de la lista; el manual no los distingue más). |
| M52 | Activar el relé con código M integrado n.º 2 (de M51-M56) | `08-codigos-m.md` | 473 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M51, M53, M54, M55, M56 (rango M51-M56 de la lista; el manual no los distingue más). |
| M53 | Activar el relé con código M integrado n.º 3 (de M51-M56) | `08-codigos-m.md` | 473 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M51, M52, M54, M55, M56 (rango M51-M56 de la lista; el manual no los distingue más). |
| M54 | Activar el relé con código M integrado n.º 4 (de M51-M56) | `08-codigos-m.md` | 473 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M51, M52, M53, M55, M56 (rango M51-M56 de la lista; el manual no los distingue más). |
| M55 | Activar el relé con código M integrado n.º 5 (de M51-M56) | `08-codigos-m.md` | 473 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M51, M52, M53, M54, M56 (rango M51-M56 de la lista; el manual no los distingue más). |
| M56 | Activar el relé con código M integrado n.º 6 (de M51-M56) | `08-codigos-m.md` | 473 | 466 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M51, M52, M53, M54, M55 (rango M51-M56 de la lista; el manual no los distingue más). |
| M59 | Activar relé de salida | `08-codigos-m.md` | 473 | 466 |  |
| M61 | Desactivar el relé con código M integrado n.º 1 (de M61-M66) | `08-codigos-m.md` | 474 | 466 | **[revisado a mano]**; la lista del manual apunta a la pág. PDF 41 (impresa 7 + 34); se usa la del título 8.1.22; Descripción propia del código: el manual la da junta con M62, M63, M64, M65, M66 (rango M61-M66 de la lista; el manual no los distingue más). |
| M62 | Desactivar el relé con código M integrado n.º 2 (de M61-M66) | `08-codigos-m.md` | 474 | 466 | **[revisado a mano]**; la lista del manual apunta a la pág. PDF 41 (impresa 7 + 34); se usa la del título 8.1.22; Descripción propia del código: el manual la da junta con M61, M63, M64, M65, M66 (rango M61-M66 de la lista; el manual no los distingue más). |
| M63 | Desactivar el relé con código M integrado n.º 3 (de M61-M66) | `08-codigos-m.md` | 474 | 466 | **[revisado a mano]**; la lista del manual apunta a la pág. PDF 41 (impresa 7 + 34); se usa la del título 8.1.22; Descripción propia del código: el manual la da junta con M61, M62, M64, M65, M66 (rango M61-M66 de la lista; el manual no los distingue más). |
| M64 | Desactivar el relé con código M integrado n.º 4 (de M61-M66) | `08-codigos-m.md` | 474 | 466 | **[revisado a mano]**; la lista del manual apunta a la pág. PDF 41 (impresa 7 + 34); se usa la del título 8.1.22; Descripción propia del código: el manual la da junta con M61, M62, M63, M65, M66 (rango M61-M66 de la lista; el manual no los distingue más). |
| M65 | Desactivar el relé con código M integrado n.º 5 (de M61-M66) | `08-codigos-m.md` | 474 | 466 | **[revisado a mano]**; la lista del manual apunta a la pág. PDF 41 (impresa 7 + 34); se usa la del título 8.1.22; Descripción propia del código: el manual la da junta con M61, M62, M63, M64, M66 (rango M61-M66 de la lista; el manual no los distingue más). |
| M66 | Desactivar el relé con código M integrado n.º 6 (de M61-M66) | `08-codigos-m.md` | 474 | 466 | **[revisado a mano]**; la lista del manual apunta a la pág. PDF 41 (impresa 7 + 34); se usa la del título 8.1.22; Descripción propia del código: el manual la da junta con M61, M62, M63, M64, M65 (rango M61-M66 de la lista; el manual no los distingue más). |
| M69 | Apague el relé de salida | `08-codigos-m.md` | 474 | 466 |  |
| M78 | Alarma si se detecta señal de salto. | `08-codigos-m.md` | 475 | 467 |  |
| M79 | Alarma si no se encuentra la señal de salto. | `08-codigos-m.md` | 475 | 467 |  |
| M85 | Apertura automática de la puerta (opcional) | `08-codigos-m.md` | 476 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M86 (lista de códigos M y título de su sección). |
| M86 | Cierre automático de la puerta (opcional) | `08-codigos-m.md` | 476 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M85 (lista de códigos M y título de su sección). |
| M88 | Refrigeración de alta presión activada (opcional) | `08-codigos-m.md` | 476 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M89 (lista de códigos M y título de su sección). |
| M89 | Refrigeración de alta presión desactivada (opcional) | `08-codigos-m.md` | 476 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M88 (lista de códigos M y título de su sección). |
| M90 | Entrada de abrazadera de fijación activada | `08-codigos-m.md` | 476 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M91 (lista de códigos M y título de su sección). |
| M91 | Entrada de abrazadera de fijación desactivada | `08-codigos-m.md` | 476 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M90 (lista de códigos M y título de su sección). |
| M95 | Modo de suspensión | `08-codigos-m.md` | 476 | 467 |  |
| M96 | Saltar si no hay señal | `08-codigos-m.md` | 477 | 467 |  |
| M97 | Llamada al subprograma local | `08-codigos-m.md` | 477 | 467 |  |
| M98 | Llamada al subprograma | `08-codigos-m.md` | 478 | 467 |  |
| M99 | Retorno o bucle del subprograma | `08-codigos-m.md` | 479 | 467 |  |
| M104 | Extensión del brazo de la sonda (opcional) | `08-codigos-m.md` | 479 | 467 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; Descripción propia del código: el manual la da junta con M105 (lista de códigos M y título de su sección). |
| M105 | Retracción del brazo de la sonda (opcional) | `08-codigos-m.md` | 479 | 467 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; Descripción propia del código: el manual la da junta con M104 (lista de códigos M y título de su sección). |
| M109 | Entrada interactiva del usuario | `08-codigos-m.md` | 480 | 467 |  |
| M110 | Abrazadera de mandril de husillo secundaria (opcional) | `08-codigos-m.md` | 482 | 467 | la lista del manual apunta a la pág. PDF 470 (impresa 436 + 34); se usa la del título 8.1.35 |
| M111 | Liberación del mandril del husillo secundario (opcional) | `08-codigos-m.md` | 482 | 467 | la lista del manual apunta a la pág. PDF 470 (impresa 436 + 34); se usa la del título 8.1.35 |
| M112 | Soplado de aire del husillo secundario activado (opcional) | `08-codigos-m.md` | 483 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M113 (lista de códigos M y título de su sección). |
| M113 | Soplado de aire del husillo secundario desactivado (opcional) | `08-codigos-m.md` | 483 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M112 (lista de códigos M y título de su sección). |
| M114 | Freno del husillo secundario activado (opcional) | `08-codigos-m.md` | 483 | 467 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; Descripción propia del código: el manual la da junta con M115 (lista de códigos M y título de su sección). |
| M115 | Freno del husillo secundario desactivado (opcional) | `08-codigos-m.md` | 483 | 467 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; Descripción propia del código: el manual la da junta con M114 (lista de códigos M y título de su sección). |
| M119 | Orientación del husillo secundario (opcional) | `08-codigos-m.md` | 483 | 467 |  |
| M121 | Relé con código M integrado y M-Fin n.º 1 (de M121-M126) | `08-codigos-m.md` | 483 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M122, M123, M124, M125, M126 (rango M121-M126 de la lista; el manual no los distingue más). |
| M122 | Relé con código M integrado y M-Fin n.º 2 (de M121-M126) | `08-codigos-m.md` | 483 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M121, M123, M124, M125, M126 (rango M121-M126 de la lista; el manual no los distingue más). |
| M123 | Relé con código M integrado y M-Fin n.º 3 (de M121-M126) | `08-codigos-m.md` | 483 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M121, M122, M124, M125, M126 (rango M121-M126 de la lista; el manual no los distingue más). |
| M124 | Relé con código M integrado y M-Fin n.º 4 (de M121-M126) | `08-codigos-m.md` | 483 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M121, M122, M123, M125, M126 (rango M121-M126 de la lista; el manual no los distingue más). |
| M125 | Relé con código M integrado y M-Fin n.º 5 (de M121-M126) | `08-codigos-m.md` | 483 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M121, M122, M123, M124, M126 (rango M121-M126 de la lista; el manual no los distingue más). |
| M126 | Relé con código M integrado y M-Fin n.º 6 (de M121-M126) | `08-codigos-m.md` | 483 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M121, M122, M123, M124, M125 (rango M121-M126 de la lista; el manual no los distingue más). |
| M129 | Activar relé M-Code con M-Fin | `08-codigos-m.md` | 483 | 467 |  |
| M130 | Mostrar medios de visualización | `08-codigos-m.md` | 484 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M131 (lista de códigos M y título de su sección). |
| M131 | Cancelar medios de visualización | `08-codigos-m.md` | 484 | 467 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M130 (lista de códigos M y título de su sección). |
| M133 | Avance de herramienta en vivo (opcional) | `08-codigos-m.md` | 485 | 467 |  |
| M134 | Revisión de la herramienta en vivo (opcional) | `08-codigos-m.md` | 485 | 467 |  |
| M135 | Parada de herramienta en vivo (opcional) | `08-codigos-m.md` | 485 | 467 |  |
| M138 | Variación de la velocidad del husillo activada | `08-codigos-m.md` | 486 | 468 | **[revisado a mano]** |
| M139 | Variación de velocidad del husillo desactivada | `08-codigos-m.md` | 486 | 468 |  |
| M143 | Husillo secundario hacia adelante (opcional) | `08-codigos-m.md` | 486 | 468 |  |
| M144 | Inversión del husillo secundario (opcional) | `08-codigos-m.md` | 486 | 468 |  |
| M145 | Tope secundario del husillo (opcional) | `08-codigos-m.md` | 486 | 468 |  |
| M146 | Abrazadera de apoyo fijo (opcional) | `08-codigos-m.md` | 486 | 468 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida |
| M147 | Desbloqueo de la abrazadera de apoyo fijo (opcional) | `08-codigos-m.md` | 486 | — | **[revisado a mano]**; Falta en el análisis automático: en la lista del manual el código sale partido («M146 / M1» y «47»). |
| M158 | Condensador de niebla encendido | `08-codigos-m.md` | 487 | 468 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M159 (lista de códigos M y título de su sección). |
| M159 | Condensador de niebla apagado | `08-codigos-m.md` | 487 | 468 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M158 (lista de códigos M y título de su sección). |
| M170 | Activar el freno del 4.º eje | `08-codigos-m.md` | 487 | 468 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida |
| M171 | Liberar el freno del 4.º eje | `08-codigos-m.md` | 487 | 468 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida |
| M174 | Ajuste programable de la presión del mandril principal | `08-codigos-m.md` | 487 | 468 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida |
| M175 | Ajuste programable de la presión del mandril del subhusillo | `08-codigos-m.md` | 487 | 468 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida |
| M183 | Chorro de aire automático activado | `08-codigos-m.md` | 488 | 468 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; Descripción propia del código: el manual la da junta con M184 (lista de códigos M y título de su sección). |
| M184 | Chorro de aire automático desactivado | `08-codigos-m.md` | 488 | 468 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; Descripción propia del código: el manual la da junta con M183 (lista de códigos M y título de su sección). |
| M214 | Freno de herramienta motorizada activado | `08-codigos-m.md` | 489 | 468 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; Descripción propia del código: el manual la da junta con M215 (lista de códigos M y título de su sección). |
| M215 | Freno de herramienta motorizada desactivado | `08-codigos-m.md` | 489 | 468 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; Descripción propia del código: el manual la da junta con M214 (lista de códigos M y título de su sección). |
| M219 | Orientación de herramientas en vivo (opcional) | `08-codigos-m.md` | 489 | 468 |  |
| M299 | APL / Carga parcial / o Fin del programa | `08-codigos-m.md` | 489 | 468 |  |
| M300 | Secuencia personalizada APL/Robot | `08-codigos-m.md` | 490 | 468 |  |
| M321 | Extensión del husillo del contrapunto | `08-codigos-m.md` | 490 | 468 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M322 (lista de códigos M y título de su sección). |
| M322 | Retracción del husillo del contrapunto | `08-codigos-m.md` | 490 | 468 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M321 (lista de códigos M y título de su sección). |
| M334 | Incremento de P-Cool | `08-codigos-m.md` | 491 | 468 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M335 (lista de códigos M y título de su sección). |
| M335 | Decremento de P-Cool | `08-codigos-m.md` | 491 | 468 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M334 (lista de códigos M y título de su sección). |
| M373 | Soplador de aire de la herramienta (TAB) activado | `08-codigos-m.md` | 492 | 468 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M374 (lista de códigos M y título de su sección). |
| M374 | Soplador de aire de la herramienta (TAB) desactivado | `08-codigos-m.md` | 492 | 468 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M373 (lista de códigos M y título de su sección). |
| M388 | Refrigeración a través del husillo activada | `08-codigos-m.md` | 492 | 468 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M389 (lista de códigos M y título de su sección). |
| M389 | Refrigeración a través del husillo desactivada | `08-codigos-m.md` | 492 | 468 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M388 (lista de códigos M y título de su sección). |

### Sentencias de macro de HAAS-TORNO (11)

Instrucciones del lenguaje macro (opción de macros): variables `#`, GOTO, IF, WHILE y G65. Los comentarios y bloques de los ejemplos están aplanados en el Markdown (ver CALIDAD.md).

| Sentencia | Descripción | Fichero | Pág. PDF | Notas |
|---|---|---|---|---|
| #n (variables macro) | Variables macro (#1-#33 locales, #100... globales, #1000... de sistema) | `06-programacion-de-opciones.md` | 301 |  |
| #n locales | Variables locales | `06-programacion-de-opciones.md` | 302 |  |
| #n globales | Variables globales | `06-programacion-de-opciones.md` | 303 |  |
| #n del sistema | Variables del sistema | `06-programacion-de-opciones.md` | 303 |  |
| Funciones y operadores | Funciones (SIN, COS, ...) y operadores en expresiones macro | `06-programacion-de-opciones.md` | 328 |  |
| GOTO nnn | Rama incondicional (GOTOnnn y M99 Pnnnn) | `06-programacion-de-opciones.md` | 334 |  |
| GOTO #n / [expr] | Rama calculada | `06-programacion-de-opciones.md` | 334 |  |
| IF | Rama condicional (IF ... THEN / GOTO) | `06-programacion-de-opciones.md` | 336 |  |
| WHILE DO END | Bucle WHILE ... DO ... END | `06-programacion-de-opciones.md` | 337 |  |
| DPRNT[ ] | Salida formateada de texto/valores a puerto o archivo | `06-programacion-de-opciones.md` | 339 |  |
| G65 | Llamada a subprograma macro (con argumentos) | `07-codigos-g.md` | 385 | ver también la fila G65 de las funciones G |

## HAAS-FRESA — Haas fresadora (2025)

Fuente de la lista: lista de códigos G (cap. 7) y M (cap. 8) del manual; la página del título de cada código se contrasta con la de la lista (impresa + 34). No se usan las tablas de índice de `00-preliminares.md`.

### Funciones G de HAAS-FRESA (111)

| Código | Descripción | Fichero | Pág. PDF | Pág. lista | Notas |
|---|---|---|---|---|---|
| G00 | Posicionamiento de movimiento rápido | `07-codigos-g.md` | 356 | 351 | Grupo 01; también en 2023: pág. 163 (lista) |
| G01 | Movimiento de interpolación lineal | `07-codigos-g.md` | 357 | 351 | Grupo 01; también en 2023: pág. 163 (lista) |
| G02 | Movimiento de interpolación circular en sentido horario | `07-codigos-g.md` | 359 | 351 | Grupo 01; también en 2023: pág. 163 (lista) |
| G03 | Movimiento de interpolación circular en sentido antihorario | `07-codigos-g.md` | 359 | 351 | Grupo 01; también en 2023: pág. 163 (lista) |
| G04 | Habitar | `07-codigos-g.md` | 366 | 351 | Grupo 00; también en 2023: pág. 163 (lista) |
| G09 | Parada exacta | `07-codigos-g.md` | 366 | 351 | Grupo 00; también en 2023: pág. 163 (lista) |
| G10 | Desplazamientos de configuración | `07-codigos-g.md` | 367 | 351 | Grupo 00; también en 2023: pág. 163 (lista) |
| G12 | Ciclo fijo: Fresado de cavidades circulares CW | `07-codigos-g.md` | 368 | 351 | **[revisado a mano]**; Grupo 00; la lista del manual apunta a la pág. PDF 39 (impresa 5 + 34); se usa la del título 7.1.7; también en 2023: pág. 163 (lista); Fresado de cavidad circular. La lista del manual da la página impresa «5» (error del manual). |
| G13 | Ciclo fijo: Fresado de cavidades circulares en sentido antihorario | `07-codigos-g.md` | 368 | 351 | **[revisado a mano]**; Grupo 00; la lista del manual apunta a la pág. PDF 39 (impresa 5 + 34); se usa la del título 7.1.7; también en 2023: pág. 163 (lista); Fresado de cavidad circular. La lista del manual da la página impresa «5» (error del manual). |
| G17 | Selección de planos XY | `07-codigos-g.md` | 371 | 351 | Grupo 02; también en 2023: pág. 163 (lista) |
| G18 | Selección del plano XZ | `07-codigos-g.md` | 371 | 352 | Grupo 02; también en 2023: pág. 163 (lista) |
| G19 | Selección del plano YZ | `07-codigos-g.md` | 371 | 352 | Grupo 02; también en 2023: pág. 163 (lista) |
| G20 | Seleccione pulgadas | `07-codigos-g.md` | 371 | 352 | Grupo 06; también en 2023: pág. 163 (lista) |
| G21 | Seleccione métrica | `07-codigos-g.md` | 371 | 352 | Grupo 06; también en 2023: pág. 163 (lista) |
| G28 | Regreso al punto cero de la máquina | `07-codigos-g.md` | 371 | 352 | Grupo 00; también en 2023: pág. 163 (lista) |
| G29 | Regreso desde el punto de referencia | `07-codigos-g.md` | 372 | 352 | Grupo 00; también en 2023: pág. 163 (lista) |
| G31 | Alimentar hasta saltar | `07-codigos-g.md` | 372 | 352 | Grupo 00; también en 2023: pág. 163 (lista) |
| G35 | Medición automática del diámetro de la herramienta | `07-codigos-g.md` | 374 | 352 | Grupo 00; también en 2023: pág. 163 (lista) |
| G36 | Medición automática de la compensación del trabajo | `07-codigos-g.md` | 376 | 352 | Grupo 00; también en 2023: pág. 163 (lista) |
| G37 | Medición automática de la compensación de herramientas | `07-codigos-g.md` | 378 | 352 | Grupo 00; también en 2023: pág. 163 (lista) |
| G40 | Cancelación de la compensación del cortador | `07-codigos-g.md` | 379 | 352 | Grupo 07; también en 2023: pág. 163 (lista) |
| G41 | Compensación de cortadora 2D izquierda | `07-codigos-g.md` | 379 | 352 | Grupo 07; también en 2023: pág. 163 (lista) |
| G42 | Compensación de cortadora 2D derecha | `07-codigos-g.md` | 379 | 352 | Grupo 07; también en 2023: pág. 163 (lista) |
| G43 | Compensación de longitud de herramienta + (Agregar) | `07-codigos-g.md` | 380 | 352 | Grupo 08; también en 2023: pág. 163 (lista) |
| G44 | Compensación de la longitud de la herramienta - (Restar) | `07-codigos-g.md` | 380 | 352 | Grupo 08; también en 2023: pág. 163 (lista) |
| G47 | Grabado de texto | `07-codigos-g.md` | 381 | 352 | Grupo 00; también en 2023: pág. 163 (lista) |
| G49 | G43/G44/G143 Cancel | `07-codigos-g.md` | 387 | 352 | Grupo 08; también en 2023: pág. 163 (lista) |
| G50 | Cancelar escalado | `07-codigos-g.md` | 387 | 352 | Grupo 11; también en 2023: pág. 163 (lista) |
| G51 | Escalada | `07-codigos-g.md` | 387 | 352 | Grupo 11; también en 2023: pág. 163 (lista) |
| G52 | Sistema de coordenadas de trabajo establecido | `07-codigos-g.md` | 392 | 352 | Grupo 00 o 12; también en 2023: pág. 163 (lista) |
| G53 | Selección de coordenadas de máquina no modal | `07-codigos-g.md` | 392 | 352 | Grupo 00; también en 2023: pág. 164 (lista) |
| G54 | Seleccione el sistema de coordenadas de trabajo n.° 1 | `07-codigos-g.md` | 393 | 352 | Grupo 12; también en 2023: pág. 164 (lista) |
| G55 | Seleccione el sistema de coordenadas de trabajo n.° 2 | `07-codigos-g.md` | 393 | 352 | Grupo 12; también en 2023: pág. 164 (lista) |
| G56 | Seleccione el sistema de coordenadas de trabajo n.° 3 | `07-codigos-g.md` | 393 | 353 | Grupo 12; también en 2023: pág. 164 (lista) |
| G57 | Seleccione el sistema de coordenadas de trabajo n.° 4 | `07-codigos-g.md` | 393 | 353 | Grupo 12; también en 2023: pág. 164 (lista) |
| G58 | Seleccione el sistema de coordenadas de trabajo n.° 5 | `07-codigos-g.md` | 393 | 353 | Grupo 12; también en 2023: pág. 164 (lista) |
| G59 | Seleccione el sistema de coordenadas de trabajo n.° 6 | `07-codigos-g.md` | 393 | 353 | Grupo 12; también en 2023: pág. 164 (lista) |
| G60 | Posicionamiento unidireccional | `07-codigos-g.md` | 393 | 353 | Grupo 00; también en 2023: pág. 164 (lista) |
| G61 | Modo de parada exacta | `07-codigos-g.md` | 393 | 353 | Grupo 15; también en 2023: pág. 164 (lista) |
| G64 | G61 Cancel | `07-codigos-g.md` | 393 | 353 | Grupo 15; también en 2023: pág. 164 (lista) |
| G65 | Opción de llamada a subprograma macro | `07-codigos-g.md` | 393 | 353 | Grupo 00; también en 2023: pág. 164 (lista) |
| G66 | Llamada a subprograma macro modal | `07-codigos-g.md` | 395 | 353 | **[revisado a mano]**; Grupo 00; Descripción propia del código: el manual la da junta con G67 (título «G66 ... modal / Modal G67 ... Cancelar»). |
| G67 | Cancelar la llamada modal a subprograma macro | `07-codigos-g.md` | 395 | 353 | **[revisado a mano]**; Grupo 00; Descripción propia del código: el manual la da junta con G66 (título «G66 ... modal / Modal G67 ... Cancelar»). |
| G68 | Rotación | `07-codigos-g.md` | 397 | 353 | Grupo 16; también en 2023: pág. 164 (lista) |
| G69 | Cancelar rotación G68 | `07-codigos-g.md` | 401 | 353 | Grupo 16; también en 2023: pág. 164 (lista) |
| G70 | Ciclo fijo: Círculo de agujeros para pernos | `07-codigos-g.md` | 401 | 353 | **[revisado a mano]**; Grupo 00; también en 2023: pág. 164 (lista); Círculo de agujeros: se combina con un ciclo fijo activo. |
| G71 | Ciclo fijo: Arco del orificio del perno | `07-codigos-g.md` | 402 | 353 | **[revisado a mano]**; Grupo 00; también en 2023: pág. 164 (lista); Arco de agujeros: se combina con un ciclo fijo activo. |
| G72 | Ciclo fijo: Agujeros para pernos a lo largo de un ángulo | `07-codigos-g.md` | 402 | 353 | **[revisado a mano]**; Grupo 00; también en 2023: pág. 164 (lista); Agujeros a lo largo de un ángulo: se combina con un ciclo fijo activo. |
| G73 | Ciclo fijo: Ciclo enlatado de perforación intermitente de alta velocidad | `07-codigos-g.md` | 403 | 353 | **[revisado a mano]**; Grupo 09; también en 2023: pág. 164 (lista); Los dibujos de G73 (I/J/K frente a Q, pág. 404) tienen rótulos mal traducidos: leer el PDF. |
| G74 | Ciclo fijo: Ciclo enlatado de grifo inverso | `07-codigos-g.md` | 405 | 353 | Grupo 09; también en 2023: pág. 164 (lista) |
| G76 | Ciclo fijo: Ciclo enlatado de aburrimiento fino | `07-codigos-g.md` | 405 | 353 | Grupo 09; también en 2023: pág. 164 (lista) |
| G77 | Ciclo fijo: Ciclo enlatado de perforación posterior | `07-codigos-g.md` | 407 | 353 | Grupo 09; también en 2023: pág. 164 (lista) |
| G80 | Cancelación de ciclo enlatado | `07-codigos-g.md` | 409 | 353 | **[revisado a mano]**; Grupo 09; también en 2023: pág. 164 (lista) |
| G81 | Ciclo fijo: Ciclo de perforación preprogramado | `07-codigos-g.md` | 409 | 353 | **[revisado a mano]**; Grupo 09; también en 2023: pág. 164 (lista); El programa de ejemplo (pág. 410) está aplanado en una línea: reconstruir los bloques con el PDF. |
| G82 | Ciclo fijo: Ciclo pregrabado de perforación puntual | `07-codigos-g.md` | 411 | 353 | Grupo 09; también en 2023: pág. 164 (lista) |
| G83 | Ciclo fijo: Ciclo de perforación enlatado de picoteo normal | `07-codigos-g.md` | 412 | 353 | **[revisado a mano]**; Grupo 09; también en 2023: pág. 164 (lista); En el Markdown la lista de parámetros F/I/J/K sale desordenada (pp. 412-413): leer el PDF. |
| G84 | Ciclo fijo: Ciclo de golpeo enlatado | `07-codigos-g.md` | 415 | 353 | **[revisado a mano]**; Grupo 09; también en 2023: pág. 164 (lista); La lista de parámetros tiene viñetas vacías y J partido, y el ejemplo está aplanado (pp. 415-416): leer el PDF. |
| G85 | Ciclo fijo: Ciclo enlatado aburrido | `07-codigos-g.md` | 416 | 354 | Grupo 09; también en 2023: pág. 164 (lista) |
| G86 | Ciclo fijo: Ciclo enlatado de aburrimiento y parada | `07-codigos-g.md` | 417 | 354 | Grupo 09; también en 2023: pág. 164 (lista) |
| G89 | Ciclo fijo: Ciclo enlatado de perforación de entrada, permanencia y salida | `07-codigos-g.md` | 418 | 354 | Grupo 09; también en 2023: pág. 164 (lista) |
| G90 | Comando de posición absoluta | `07-codigos-g.md` | 419 | 354 | Grupo 03; también en 2023: pág. 164 (lista) |
| G91 | Comando de posición incremental | `07-codigos-g.md` | 419 | 354 | Grupo 03; también en 2023: pág. 164 (lista) |
| G92 | Sistemas de coordenadas de trabajo establecidos Valor de cambio | `07-codigos-g.md` | 419 | 354 | Grupo 00; también en 2023: pág. 164 (lista) |
| G93 | Modo de alimentación de tiempo inverso | `07-codigos-g.md` | 420 | 354 | Grupo 05; también en 2023: pág. 164 (lista) |
| G94 | Modo de alimentación por minuto | `07-codigos-g.md` | 420 | 354 | Grupo 05; también en 2023: pág. 164 (lista) |
| G95 | Alimentación por revolución | `07-codigos-g.md` | 420 | 354 | Grupo 05; también en 2023: pág. 164 (lista) |
| G98 | Retorno al punto inicial del ciclo enlatado | `07-codigos-g.md` | 421 | 354 | **[revisado a mano]**; Grupo 10; la lista del manual apunta a la pág. PDF 416 (impresa 382 + 34); se usa la del título 7.1.53; también en 2023: pág. 164 (lista) |
| G99 | Ciclo enlatado R Retorno al avión | `07-codigos-g.md` | 422 | 354 | **[revisado a mano]**; Grupo 10; también en 2023: pág. 164 (lista) |
| G100 | Cancelar Imagen especular | `07-codigos-g.md` | 423 | 354 | Grupo 00; también en 2023: pág. 164 (lista) |
| G101 | Habilitar imagen especular | `07-codigos-g.md` | 423 | 354 | Grupo 00; también en 2023: pág. 164 (lista) |
| G103 | Limitar el almacenamiento en búfer de bloques | `07-codigos-g.md` | 424 | 354 | Grupo 00; también en 2023: pág. 164 (lista) |
| G107 | Mapeo cilíndrico | `07-codigos-g.md` | 425 | 354 | Grupo 00; también en 2023: pág. 164 (lista) |
| G110 | #7 Sistema de coordenadas | `07-codigos-g.md` | 426 | 354 | Grupo 12; también en 2023: pág. 164 (lista) |
| G111 | Sistema de coordenadas n.° 8 | `07-codigos-g.md` | 426 | 354 | Grupo 12; también en 2023: pág. 164 (lista) |
| G112 | #9 Sistema de coordenadas | `07-codigos-g.md` | 426 | 354 | Grupo 12; también en 2023: pág. 164 (lista) |
| G113 | #10 Sistema de coordenadas | `07-codigos-g.md` | 426 | 354 | Grupo 12; también en 2023: pág. 164 (lista) |
| G114 | #11 Sistema de coordenadas | `07-codigos-g.md` | 426 | 354 | Grupo 12; también en 2023: pág. 165 (lista) |
| G115 | #12 Sistema de coordenadas | `07-codigos-g.md` | 426 | 354 | Grupo 12; también en 2023: pág. 165 (lista) |
| G116 | #13 Sistema de coordenadas | `07-codigos-g.md` | 426 | 354 | Grupo 12; también en 2023: pág. 165 (lista) |
| G117 | #14 Sistema de coordenadas | `07-codigos-g.md` | 426 | 354 | Grupo 12; también en 2023: pág. 165 (lista) |
| G118 | #15 Sistema de coordenadas | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G119 | #16 Sistema de coordenadas | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G120 | #17 Sistema de coordenadas | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G121 | Sistema de coordenadas n.° 18 | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G122 | #19 Sistema de coordenadas | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G123 | Sistema de coordenadas n.° 20 | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G124 | Sistema de coordenadas n.° 21 | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G125 | Sistema de coordenadas n.° 22 | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G126 | #23 Sistema de coordenadas | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G127 | Sistema de coordenadas n.° 24 | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G128 | Sistema de coordenadas n.° 25 | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G129 | #26 Sistema de coordenadas | `07-codigos-g.md` | 426 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G136 | Medición automática del centro de compensación de trabajo | `07-codigos-g.md` | 426 | 355 | Grupo 00; también en 2023: pág. 165 (lista) |
| G141 | Compensación de corte 3D+ | `07-codigos-g.md` | 428 | 355 | Grupo 07; también en 2023: pág. 165 (lista) |
| G143 | Compensación de longitud de herramienta de 5 ejes + | `07-codigos-g.md` | 431 | 355 | Grupo 08; también en 2023: pág. 165 (lista) |
| G150 | Ciclo fijo: Fresado de cavidades de uso general | `07-codigos-g.md` | 433 | 355 | **[revisado a mano]**; Grupo 00; también en 2023: pág. 165 (lista); Fresado de cavidades de uso general. En el Markdown X/Y de posición inicial salen mezclados (pág. 433): leer el PDF. |
| G154 | Seleccione las coordenadas de trabajo P1-P99 | `07-codigos-g.md` | 441 | 355 | Grupo 12; también en 2023: pág. 165 (lista) |
| G156 | Ciclo fijo: Ciclo enlatado de brochado | `07-codigos-g.md` | 443 | 355 | Grupo 09; también en 2023: pág. 165 (lista) |
| G167 | Modificar configuración | `07-codigos-g.md` | 446 | 355 | Grupo 00; también en 2023: pág. 165 (lista) |
| G174 | Ciclo fijo: Grifo rígido no vertical en sentido antihorario | `07-codigos-g.md` | 447 | 355 | **[revisado a mano]**; Grupo 00; también en 2023: pág. 165 (lista); «Grifo rígido» = roscado rígido con macho. |
| G184 | Ciclo fijo: Grifo rígido no vertical CW | `07-codigos-g.md` | 447 | 355 | **[revisado a mano]**; Grupo 00; también en 2023: pág. 165 (lista); «Grifo rígido» = roscado rígido con macho. |
| G187 | Ajuste del nivel de suavidad | `07-codigos-g.md` | 447 | 355 | Grupo 00; también en 2023: pág. 165 (lista) |
| G234 | Control del punto central de la herramienta (TCPC) | `07-codigos-g.md` | 448 | 355 | Grupo 08; también en 2023: pág. 165 (lista) |
| G253 | G253 Orientar el husillo perpendicularmente al sistema de coordenadas de la característica | `07-codigos-g.md` | 453 | 356 | Grupo 00; también en 2023: pág. 165 (lista) |
| G254 | Compensación dinámica de trabajo (DWO) | `07-codigos-g.md` | 453 | 356 | Grupo 23; también en 2023: pág. 165 (lista) |
| G255 | Cancelar compensación de trabajo dinámica (DWO) | `07-codigos-g.md` | 457 | 356 | Grupo 23; también en 2023: pág. 165 (lista) |
| G266 | Ejes visibles Movimiento lineal rápido % | `07-codigos-g.md` | 458 | 356 | Grupo 00; también en 2023: pág. 165 (lista) |
| G268 | Habilitar sistema de coordenadas de funciones | `07-codigos-g.md` | 458 | 356 | Grupo 14; también en 2023: pág. 165 (lista) |
| G269 | Deshabilitar sistema de coordenadas de funciones | `07-codigos-g.md` | 458 | 356 | Grupo 14; también en 2023: pág. 165 (lista) |
| G280 | Desactivar el modo seguro. | `07-codigos-g.md` | 460 | 356 | Grupo 00 |
| G281 | Activa el modo de funcionamiento seguro. | `07-codigos-g.md` | 460 | 356 | Grupo 00 |

### Funciones M de HAAS-FRESA (94)

| Código | Descripción | Fichero | Pág. PDF | Pág. lista | Notas |
|---|---|---|---|---|---|
| M00 | Detener el programa | `08-codigos-m.md` | 470 | 467 | también en 2023: pág. 177 (lista) |
| M01 | Parada de programa opcional | `08-codigos-m.md` | 470 | 467 | también en 2023: pág. 177 (lista) |
| M02 | Fin del programa | `08-codigos-m.md` | 470 | 467 | también en 2023: pág. 177 (lista) |
| M03 | Husillo en avance (sentido de avance) | `08-codigos-m.md` | 470 | 467 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M04, M05 (lista de códigos M y título de su sección). |
| M04 | Husillo en retroceso (sentido inverso) | `08-codigos-m.md` | 470 | 467 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M03, M05 (lista de códigos M y título de su sección). |
| M05 | Parada del husillo | `08-codigos-m.md` | 470 | 467 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M03, M04 (lista de códigos M y título de su sección). |
| M06 | Cambio de herramienta | `08-codigos-m.md` | 471 | 468 | también en 2023: pág. 177 (lista) |
| M07 | Refrigerante de ducha encendido | `08-codigos-m.md` | 472 | 468 | también en 2023: pág. 177 (lista) |
| M08 | Refrigerante activado | `08-codigos-m.md` | 472 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M09 (lista de códigos M y título de su sección). |
| M09 | Refrigerante desactivado | `08-codigos-m.md` | 472 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M08 (lista de códigos M y título de su sección). |
| M10 | Activar el freno del 4.º eje | `08-codigos-m.md` | 473 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M11 (lista de códigos M y título de su sección). |
| M11 | Liberar el freno del 4.º eje | `08-codigos-m.md` | 473 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M10 (lista de códigos M y título de su sección). |
| M12 | Activar el freno del 5.º eje | `08-codigos-m.md` | 473 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M13 (lista de códigos M y título de su sección). |
| M13 | Liberar el freno del 5.º eje | `08-codigos-m.md` | 473 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M12 (lista de códigos M y título de su sección). |
| M16 | Cambio de herramienta | `08-codigos-m.md` | 473 | 468 | también en 2023: pág. 177 (lista) |
| M19 | Huso Orient | `08-codigos-m.md` | 473 | 468 | también en 2023: pág. 177 (lista) |
| M21 | Función M de usuario opcional con M-Fin n.º 1 (de M21-M25) | `08-codigos-m.md` | 474 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M22, M23, M24, M25 (rango M21-M25 de la lista; el manual no los distingue más). |
| M22 | Función M de usuario opcional con M-Fin n.º 2 (de M21-M25) | `08-codigos-m.md` | 474 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M21, M23, M24, M25 (rango M21-M25 de la lista; el manual no los distingue más). |
| M23 | Función M de usuario opcional con M-Fin n.º 3 (de M21-M25) | `08-codigos-m.md` | 474 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M21, M22, M24, M25 (rango M21-M25 de la lista; el manual no los distingue más). |
| M24 | Función M de usuario opcional con M-Fin n.º 4 (de M21-M25) | `08-codigos-m.md` | 474 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M21, M22, M23, M25 (rango M21-M25 de la lista; el manual no los distingue más). |
| M25 | Función M de usuario opcional con M-Fin n.º 5 (de M21-M25) | `08-codigos-m.md` | 474 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M21, M22, M23, M24 (rango M21-M25 de la lista; el manual no los distingue más). |
| M29 | Relés de salida con M-Fin | `08-codigos-m.md` | 476 | 468 | también en 2023: pág. 177 (lista) |
| M30 | Fin del programa y reinicio | `08-codigos-m.md` | 476 | 468 | también en 2023: pág. 177 (lista) |
| M31 | Transportador de virutas hacia adelante | `08-codigos-m.md` | 476 | 468 | también en 2023: pág. 177 (lista) |
| M33 | Parada de la cinta transportadora de virutas | `08-codigos-m.md` | 476 | 468 | también en 2023: pág. 177 (lista) |
| M34 | Incremento del refrigerante | `08-codigos-m.md` | 476 | 468 | también en 2023: pág. 177 (lista) |
| M35 | Disminución del refrigerante | `08-codigos-m.md` | 476 | 468 | también en 2023: pág. 177 (lista) |
| M36 | Pieza de palé lista | `08-codigos-m.md` | 477 | 468 | también en 2023: pág. 177 (lista) |
| M39 | Girar la torreta de herramientas | `08-codigos-m.md` | 478 | 468 | también en 2023: pág. 177 (lista) |
| M41 | Anulación de marcha baja | `08-codigos-m.md` | 478 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M42 (lista de códigos M y título de su sección). |
| M42 | Anulación de marcha alta | `08-codigos-m.md` | 478 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); Descripción propia del código: el manual la da junta con M41 (lista de códigos M y título de su sección). |
| M46 | Qn Pmm Saltar a la línea | `08-codigos-m.md` | 478 | 468 | también en 2023: pág. 177 (lista) |
| M48 | Validar que el programa actual sea apropiado para el palé cargado | `08-codigos-m.md` | 478 | 468 | **[revisado a mano]**; también en 2023: pág. 177 (lista); La lista del manual mezcla la página impresa (444) con la descripción. |
| M50 | Secuencia de cambio de paletas | `08-codigos-m.md` | 479 | 468 | también en 2023: pág. 177 (lista) |
| M51 | Activar el relé con código M incorporado n.º 1 (de M51-M56) | `08-codigos-m.md` | 479 | 468 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M52, M53, M54, M55, M56 (rango M51-M56 (título 8.1.23); el manual no los distingue más). |
| M52 | Activar el relé con código M incorporado n.º 2 (de M51-M56) | `08-codigos-m.md` | 479 | 468 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M51, M53, M54, M55, M56 (rango M51-M56 (título 8.1.23); el manual no los distingue más). |
| M53 | Activar el relé con código M incorporado n.º 3 (de M51-M56) | `08-codigos-m.md` | 479 | 468 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M51, M52, M54, M55, M56 (rango M51-M56 (título 8.1.23); el manual no los distingue más). |
| M54 | Activar el relé con código M incorporado n.º 4 (de M51-M56) | `08-codigos-m.md` | 479 | 468 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M51, M52, M53, M55, M56 (rango M51-M56 (título 8.1.23); el manual no los distingue más). |
| M55 | Activar el relé con código M incorporado n.º 5 (de M51-M56) | `08-codigos-m.md` | 479 | 468 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M51, M52, M53, M54, M56 (rango M51-M56 (título 8.1.23); el manual no los distingue más). |
| M56 | Activar el relé con código M incorporado n.º 6 (de M51-M56) | `08-codigos-m.md` | 479 | — | **[revisado a mano]**; Falta en el análisis automático: la lista solo recoge M51-M55 pero el título 8.1.23 cita M51-M56. Descripción propia del código: el manual la da junta con M51, M52, M53, M54, M55 (rango M51-M56 (título 8.1.23); el manual no los distingue más). |
| M59 | Relés de salida de ajuste | `08-codigos-m.md` | 479 | 468 | también en 2023: pág. 178 (lista) |
| M61 | Desactivar el relé con código M integrado n.º 1 (de M61-M66) | `08-codigos-m.md` | 480 | 468 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M62, M63, M64, M65, M66 (rango M61-M66 (título 8.1.25); el manual no los distingue más). |
| M62 | Desactivar el relé con código M integrado n.º 2 (de M61-M66) | `08-codigos-m.md` | 480 | 468 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M61, M63, M64, M65, M66 (rango M61-M66 (título 8.1.25); el manual no los distingue más). |
| M63 | Desactivar el relé con código M integrado n.º 3 (de M61-M66) | `08-codigos-m.md` | 480 | 468 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M61, M62, M64, M65, M66 (rango M61-M66 (título 8.1.25); el manual no los distingue más). |
| M64 | Desactivar el relé con código M integrado n.º 4 (de M61-M66) | `08-codigos-m.md` | 480 | 468 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M61, M62, M63, M65, M66 (rango M61-M66 (título 8.1.25); el manual no los distingue más). |
| M65 | Desactivar el relé con código M integrado n.º 5 (de M61-M66) | `08-codigos-m.md` | 480 | 468 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M61, M62, M63, M64, M66 (rango M61-M66 (título 8.1.25); el manual no los distingue más). |
| M66 | Desactivar el relé con código M integrado n.º 6 (de M61-M66) | `08-codigos-m.md` | 480 | — | **[revisado a mano]**; Falta en el análisis automático: la lista solo recoge M61-M65 pero el título 8.1.25 cita M61-M66. Descripción propia del código: el manual la da junta con M61, M62, M63, M64, M65 (rango M61-M66 (título 8.1.25); el manual no los distingue más). |
| M69 | Relé de salida de borrado | `08-codigos-m.md` | 480 | 469 | también en 2023: pág. 178 (lista) |
| M70 | Sujeción de la pieza (abrazadera de sujeción) | `08-codigos-m.md` | 481 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M71 (lista de códigos M y título de su sección). |
| M71 | Liberación de la sujeción de la pieza | `08-codigos-m.md` | 481 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M70 (lista de códigos M y título de su sección). |
| M73 | Chorro de aire de la herramienta (TAB) encendido | `08-codigos-m.md` | 481 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M74 (lista de códigos M y título de su sección). |
| M74 | Chorro de aire de la herramienta (TAB) apagado | `08-codigos-m.md` | 481 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M73 (lista de códigos M y título de su sección). |
| M75 | Establecer el punto de referencia G35 o G136. | `08-codigos-m.md` | 482 | 469 | también en 2023: pág. 178 (lista) |
| M78 | Alarma si se detecta señal de salto. | `08-codigos-m.md` | 482 | 469 | también en 2023: pág. 178 (lista) |
| M79 | Alarma si no se encuentra la señal de salto. | `08-codigos-m.md` | 482 | 469 | también en 2023: pág. 178 (lista) |
| M80 | Apertura automática de la puerta | `08-codigos-m.md` | 482 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M81 (lista de códigos M y título de su sección). |
| M81 | Cierre automático de la puerta | `08-codigos-m.md` | 482 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M80 (lista de códigos M y título de su sección). |
| M82 | Desmontar la herramienta | `08-codigos-m.md` | 482 | 469 | también en 2023: pág. 178 (lista) |
| M83 | Pistola de aire comprimido automática encendida | `08-codigos-m.md` | 483 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M84 (lista de códigos M y título de su sección). |
| M84 | Pistola de aire comprimido automática apagada | `08-codigos-m.md` | 483 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M83 (lista de códigos M y título de su sección). |
| M86 | Abrazadera para herramientas | `08-codigos-m.md` | 483 | 469 | también en 2023: pág. 178 (lista) |
| M88 | Refrigeración a través del husillo activada | `08-codigos-m.md` | 483 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M89 (lista de códigos M y título de su sección). |
| M89 | Refrigeración a través del husillo desactivada | `08-codigos-m.md` | 483 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M88 (lista de códigos M y título de su sección). |
| M90 | Entrada de abrazadera de fijación activada | `08-codigos-m.md` | 484 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M91 (lista de códigos M y título de su sección). |
| M91 | Entrada de abrazadera de fijación desactivada | `08-codigos-m.md` | 484 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M90 (lista de códigos M y título de su sección). |
| M95 | Modo de suspensión | `08-codigos-m.md` | 484 | 469 | también en 2023: pág. 178 (lista) |
| M96 | Saltar si no hay entrada | `08-codigos-m.md` | 484 | 469 | también en 2023: pág. 178 (lista) |
| M97 | Convocatoria del subprograma local | `08-codigos-m.md` | 486 | 469 | también en 2023: pág. 178 (lista) |
| M98 | Llamada al subprograma | `08-codigos-m.md` | 486 | 469 | también en 2023: pág. 178 (lista) |
| M99 | Retorno del subprograma o bucle | `08-codigos-m.md` | 487 | 469 | también en 2023: pág. 178 (lista) |
| M104 | Extensión del brazo de la sonda | `08-codigos-m.md` | 488 | 469 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; también en 2023: pág. 178 (lista) |
| M105 | Retracción del brazo de la sonda | `08-codigos-m.md` | 488 | 469 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; también en 2023: pág. 178 (lista) |
| M109 | Entrada interactiva del usuario | `08-codigos-m.md` | 488 | 469 | también en 2023: pág. 178 (lista) |
| M116 | Mordaza de aire con chorro de virutas encendido | `08-codigos-m.md` | 491 | 469 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M117 (lista de códigos M y título de su sección). |
| M117 | Mordaza de aire con chorro de virutas apagado | `08-codigos-m.md` | 491 | 469 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M116 (lista de códigos M y título de su sección). |
| M130 | Mostrar medios de visualización | `08-codigos-m.md` | 491 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M131 (lista de códigos M y título de su sección). |
| M131 | Cancelar medios de visualización | `08-codigos-m.md` | 491 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M130 (lista de códigos M y título de su sección). |
| M138 | Variación de velocidad del husillo activada | `08-codigos-m.md` | 492 | 469 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; también en 2023: pág. 178 (lista) |
| M139 | Variación de velocidad del husillo desactivada | `08-codigos-m.md` | 492 | 469 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; también en 2023: pág. 178 (lista) |
| M140 | MQL en modo continuo | `08-codigos-m.md` | 493 | — | **[revisado a mano]**; Falta en el análisis automático: no está en la lista de códigos M del manual, solo en el título 8.1.48. |
| M141 | MQL en modo de chorro único | `08-codigos-m.md` | 493 | — | **[revisado a mano]**; Falta en el análisis automático: no está en la lista de códigos M del manual, solo en el título 8.1.48. |
| M142 | Detener MQL | `08-codigos-m.md` | 493 | — | **[revisado a mano]**; Falta en el análisis automático: no está en la lista de códigos M del manual, solo en el título 8.1.48. |
| M158 | Condensador de niebla encendido | `08-codigos-m.md` | 493 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M159 (lista de códigos M y título de su sección). |
| M159 | Condensador de niebla apagado | `08-codigos-m.md` | 493 | 469 | **[revisado a mano]**; también en 2023: pág. 178 (lista); Descripción propia del código: el manual la da junta con M158 (lista de códigos M y título de su sección). |
| M160 | Cancelar PulseJet activo | `08-codigos-m.md` | 493 | 470 | también en 2023: pág. 178 (lista) |
| M161 | Modo continuo PulseJet | `08-codigos-m.md` | 494 | 470 | también en 2023: pág. 178 (lista) |
| M162 | Modo de evento único PulseJet | `08-codigos-m.md` | 494 | 470 | también en 2023: pág. 178 (lista) |
| M163 | Modo modal PulseJet | `08-codigos-m.md` | 494 | 470 | también en 2023: pág. 178 (lista) |
| M180 | Apertura automática de ventanas | `08-codigos-m.md` | 495 | 470 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; Descripción propia del código: el manual la da junta con M181 (lista de códigos M y título de su sección). |
| M181 | Cierre automático de ventanas | `08-codigos-m.md` | 495 | 470 | **[revisado a mano]**; fila de la lista con el código partido entre celdas; descripción reconstruida; Descripción propia del código: el manual la da junta con M180 (lista de códigos M y título de su sección). |
| M183 | Boquilla de aire automática encendida | `08-codigos-m.md` | 495 | 470 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M184 (lista de códigos M y título de su sección). |
| M184 | Boquilla de aire automática apagada | `08-codigos-m.md` | 495 | 470 | **[revisado a mano]**; Descripción propia del código: el manual la da junta con M183 (lista de códigos M y título de su sección). |
| M199 | Palé / Carga parcial o Fin del programa | `08-codigos-m.md` | 496 | 470 | también en 2023: pág. 178 (lista) |
| M300 | Secuencia personalizada APL/Robot | `08-codigos-m.md` | 496 | 470 | también en 2023: pág. 178 (lista) |

### Sentencias de macro de HAAS-FRESA (11)

Instrucciones del lenguaje macro (opción de macros): variables `#`, GOTO, IF, WHILE y G65. Los comentarios y bloques de los ejemplos están aplanados en el Markdown (ver CALIDAD.md).

| Sentencia | Descripción | Fichero | Pág. PDF | Notas |
|---|---|---|---|---|
| #n (variables macro) | Variables macro (#1-#33 locales, #100... globales, #1000... de sistema) | `06-programacion-de-opciones.md` | 307 |  |
| #n locales | Variables locales | `06-programacion-de-opciones.md` | 307 |  |
| #n globales | Variables globales | `06-programacion-de-opciones.md` | 308 |  |
| #n del sistema | Variables del sistema | `06-programacion-de-opciones.md` | 308 |  |
| Funciones y operadores | Funciones (SIN, COS, ...) y operadores en expresiones macro | `06-programacion-de-opciones.md` | 331 |  |
| GOTO nnn | Rama incondicional (GOTOnnn y M99 Pnnnn) | `06-programacion-de-opciones.md` | 337 |  |
| GOTO #n / [expr] | Rama calculada | `06-programacion-de-opciones.md` | 337 |  |
| IF | Rama condicional (IF ... THEN / GOTO) | `06-programacion-de-opciones.md` | 339 |  |
| WHILE DO END | Bucle WHILE ... DO ... END | `06-programacion-de-opciones.md` | 340 |  |
| DPRNT[ ] | Salida formateada de texto/valores a puerto o archivo | `06-programacion-de-opciones.md` | 342 |  |
| G65 | Llamada a subprograma macro (con argumentos) | `07-codigos-g.md` | 393 | ver también la fila G65 de las funciones G |

## Diferencias entre HAAS-FRESA (2025) y HAAS-FRESA-2023

Códigos de las listas que están solo en una de las dos ediciones (comprobación automática):

- G solo en 2025: G66, G67, G280, G281
- G solo en 2023: ninguno
- M solo en 2025: M56, M66, M140, M141, M142, M180, M181, M183, M184
- M solo en 2023: ninguno
