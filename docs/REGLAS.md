# Catálogo de reglas del validador

<!-- Generado por `npm run reglas`. No editar a mano. -->

## Reglas registradas

| Código | Título | Gravedad | Controles | Tipos |
|---|---|---|---|---|
| E001 | Código G/M no existe en el control elegido | error | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E002 | Dirección o palabra no válida en este control | error | fagor-8055t, fagor-8055m | torno, fresa |
| E003 | Error de sintaxis (incluida la coma decimal) | error | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E004 | Dos códigos incompatibles en el mismo bloque | error | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E010 | Interpolación sin avance programado | error | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E011 | Arco: punto final fuera de la circunferencia (tolerancia) | error | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E012 | Arco: radio menor que media cuerda o datos insuficientes | error | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E013 | Movimiento sin G00 ni G01 programado | aviso | fagor-8055t, fagor-8055m | torno, fresa |
| E020 | Mecanizado con el cabezal parado | error | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E021 | Cabezal en marcha sin velocidad S | error | fagor-8055t | torno |
| E022 | Velocidad de corte constante sin límite de rpm | aviso | fagor-8055t, haas-torno | torno |
| E030 | Mecanizado sin herramienta activa | error | fagor-8055t, fagor-8055m | torno, fresa |
| E031 | Herramienta sin corrector | aviso | fagor-8055t, fagor-8055m | torno, fresa |
| E032 | Herramienta que no está en la tabla de herramientas | aviso | fagor-8055t, fagor-8055m | torno, fresa |
| E040 | Compensación de radio activada sin movimiento de entrada, o en un arco | error (en arco) / aviso (sin movimiento) | fagor-8055t, haas-fresa | torno, fresa |
| E041 | Compensación de radio anulada sin movimiento de salida, o en un arco | error (en arco) / aviso (sin movimiento) | fagor-8055t, haas-fresa | torno, fresa |
| E042 | Compensación de punta sin radio u orientación en la tabla | aviso | fagor-8055t | torno |
| E050 | Ciclo fijo con parámetros obligatorios ausentes | error | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E051 | Parámetros de ciclo incoherentes | error | todos | torno, fresa |
| E052 | Ciclo modal no anulado antes de seguir mecanizando | aviso | fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E060 | Rápido que entra en el bruto o lo atraviesa | error | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E061 | Movimiento con X por debajo de 0 (torno) | aviso | fagor-8055t | torno |
| E062 | Movimiento dentro de la zona de amarre del plato | error | fagor-8055t | torno |
| E063 | Posición incierta: se omiten comprobaciones de posición | consejo | todos | torno, fresa |
| E070 | Mezcla peligrosa de absolutas e incrementales | aviso | fagor-8055t, fagor-8055m, haas-fresa | torno, fresa |
| E080 | Sin origen de pieza antes del primer movimiento | aviso | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E081 | Sin fin de programa (M30 o M02) | error | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E090 | Llamada a subrutina o salto a etiqueta inexistente | error | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E091 | Límite de ejecución superado (posible bucle infinito) | error | todos | torno, fresa |
| E100 | Sin cabecera de seguridad (estado modal al inicio) | consejo | todos | torno, fresa |
| E101 | Cambio de herramienta sin retirada previa | aviso | fagor-8055t | torno |
| E102 | Programa sin comentarios | consejo | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E110 | Código válido que la herramienta no simula | consejo | todos | torno, fresa |
| E111 | Variable sin valor conocido: la trayectoria se corta | aviso | fagor-8055t, fagor-8055m, haas-torno, haas-fresa | torno, fresa |
| E112 | Detalle pendiente de validar en la máquina | aviso | todos | torno, fresa |
| E113 | Mecanizado sin compensación de longitud de herramienta | aviso | fagor-8055m, haas-fresa | fresa |
| E114 | Ciclo con plano de referencia, profundidad o plano de partida incoherentes | aviso | fagor-8055m | fresa |
| E115 | Ciclo fijo definido con G02, G03, G33 o G34 activas | error | fagor-8055m | fresa |

## Cabecera de seguridad mínima (E100)

Para revisión del profesor. En clase no se usa una cabecera concreta (decisión del profesor, 2026-12-10): esta lista se deduce del manual del 8055T, elemento a elemento. E100 (consejo) dice qué elementos faltan antes del primer movimiento. Los que ya avisa otra regla no se repiten en E100. Si el profesor fija una cabecera, se sustituye la constante `CABECERA_MINIMA` (src/validador/cabecera-seguridad.ts).

| Elemento | Códigos | Propuesto | Cuándo | Qué hace el CNC si falta | El manual fija su valor al encender | Ejemplos del manual | Página | Lo avisa |
|---|---|---|---|---|---|---|---|---|
| Cotas absolutas o incrementales (G90 o G91) | G90, G91 | G90 | siempre | al encender y tras M02, M30, emergencia o reset, el CNC asume G90 o G91 según el parámetro máquina ISYSTEM (pág. 254) | no | Los ejemplos empiezan en G90 y pasan a G91 de forma explícita (págs. 254, 268 y 349). | 254 | E100 |
| Unidades en milímetros o pulgadas (G71 o G70) | G71, G70 | G71 | siempre | al encender y tras M02, M30, emergencia o reset, el CNC asume las unidades del parámetro máquina INCHES (pág. 253) | no | Los ejemplos trabajan en milímetros (págs. 293 y 311). | 253 | E100 |
| Avance en mm por vuelta o en mm por minuto (G95 o G94) | G95, G94 | G95 | siempre | al encender y tras M02, M30, emergencia o reset, el CNC asume G94 o G95 según el parámetro máquina IFEED (pág. 277) | no | El ejemplo de G01 da el avance en mm/min (F150, pág. 293). | 277 | E100 |
| Compensación de radio anulada (G40) | G40 | G40 | siempre | la compensación de radio se anula al encender y tras M02, M30, emergencia o reset (pág. 338), y la tabla de funciones G marca G40 como función por defecto (pág. 274) | sí | El ejemplo de compensación activa G42 en el contorno y la anula con G40 en la salida (pág. 349). | 338 | E100 |
| Origen de pieza (G54 a G57, o preselección G92 X Z) | G54, G55, G56, G57, G92 | G54 | siempre | no hay origen por defecto: el traslado de origen seleccionado sigue activo hasta que se seleccione otro o se busque la referencia máquina en modo MANUAL, incluso tras apagar y encender el CNC (pág. 269) | no | Los ejemplos de traslados aplican G54 antes de mecanizar (pág. 270) o preseleccionan el origen con G92 (pág. 268). | 269 | E080 |
| Límite de rpm (G92 S) antes de usar velocidad de corte constante (G96) | G92 | G92 S2000 | si se usa G96 | el único tope de las rpm es el de los parámetros máquina MAXGEAR de la gama (pág. 281); G92 S limita la velocidad por programa (pág. 268) | no | G92 S se programa solo en su bloque (pág. 268). | 268 | E022 |

## Incidencias del intérprete y su código

| Incidencia | Códigos | Nota |
|---|---|---|
| codigoDesconocido | E001 | Código G/M que no está en las tablas del dialecto. |
| noSimulado | E110 | Código, sentencia o efecto que la herramienta no simula. |
| arcoIncoherente | E011, E012 | E011 si el punto final no está en la circunferencia (fuera de la tolerancia); E012 si el radio es menor que media cuerda o faltan datos (I/K, R). Se decide por el campo `arco.motivo` de la incidencia (ver `codigoDeArcoIncoherente`). |
| variableDesconocida | E111 | Un valor usa un parámetro sin valor; la ejecución se detiene. |
| valorNoEvaluable | E111 | Un valor no se puede calcular (división por cero, función fuera de dominio…). |
| movimientoIndefinido | E013 | Código nuevo: se mueven ejes sin función de movimiento activa. |
| cicloIncompleto | E050 | Falta un parámetro obligatorio del ciclo fijo. |
| cicloInvalido | E051 | Parámetros o posición de partida con los que el CNC da error. |
| pendienteValidar | E112 | Código nuevo: el tramo aplica una lectura del manual pendiente de validar (idDuda). |
| posicionIncierta | E063 | Código nuevo: la posición de algún eje deja de conocerse. |
| destinoInexistente | E090 | GOTO, CALL o RPT a una etiqueta inexistente, o RET sin llamada. |
| limiteEjecucion | E091 | Se alcanzó el límite de bloques ejecutados (posible bucle infinito). |
