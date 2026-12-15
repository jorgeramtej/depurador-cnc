import type { Dialecto, Referencia } from '../dialectos/esquema';

/**
 * Páginas del manual de programación que citan las reglas comunes a los dos controles Fagor.
 * Cada clave es un tema; cada control da la página (y el apartado) donde su manual lo explica.
 * Las páginas del 8055M están comprobadas en docs/manuales/md/8055M; las del 8055T, en docs/manuales/md/8055T.
 */
type Clave =
  | 'tablaG' | 'funcionM' | 'finPrograma' | 'letras' | 'parametros' | 'cabecera' | 'saltos' | 'subrutinas'
  | 'formatoNumerico' | 'sentencias' | 'centro' | 'radio' | 'traslados' | 'comentario' | 'etiqueta'
  | 'bloqueGM' | 'unaM' | 'avance' | 'cabezal' | 'velocidadS' | 'herramienta' | 'corrector' | 'cotas' | 'g92' | 'correctorVacio' | 'rapido' | 'movimientoInicial';

interface Entrada { pagina: number; texto: string; seccion: string }
const una = (n: number, seccion: string): Entrada => ({ pagina: n, texto: `pág. ${n}`, seccion });
const varias = (n: number, hasta: number, seccion: string): Entrada => ({ pagina: n, texto: `págs. ${n}-${hasta}`, seccion });

/** Manuales de los controles con páginas de reglas. Un control puede dejar sin página las claves que su manual no respalda. */
type NombreManual = '8055T' | '8055M' | 'HAAS-TORNO' | 'HAAS-FRESA';

const PAGINAS: Record<NombreManual, Partial<Record<Clave, Entrada>>> = {
  '8055T': {
    tablaG: varias(274, 275, '5.1 Funciones preparatorias (tabla de funciones G)'),
    funcionM: una(287, '5.5.5 Función auxiliar (M)'),
    finPrograma: una(288, '5.5.5.3 M02. Final de programa'),
    letras: una(273, '5. Programación según código ISO'),
    parametros: una(442, '11.2.1 Parámetros o variables de propósito general'),
    cabecera: una(244, '1.2 Protocolo de comunicación vía DNC o periférico'),
    saltos: una(476, '12.4 GOTO y RPT'),
    subrutinas: varias(478, 480, '12.5 Sentencias de subrutinas'),
    formatoNumerico: una(245, '2. Construcción de un programa'),
    sentencias: una(473, '12. Sentencias de control de los programas'),
    centro: una(295, '6.3 Interpolación circular (G02/G03)'),
    radio: una(296, '6.3 Interpolación circular (G02/G03), c) programación de radio'),
    traslados: una(269, '4.4.2 Traslados de origen'),
    comentario: una(248, '2.1.3 Final de bloque'),
    etiqueta: una(246, '2.1.1 Cabecera de bloque'),
    avance: una(280, '5.5.1 Velocidad de avance F'),
    cabezal: varias(288, 289, '5.5.5 Función auxiliar (M)'),
    velocidadS: una(281, '5.5.2 Velocidad de giro del cabezal y parada orientada del cabezal (S)'),
    herramienta: una(283, '5.5.3 Número de herramienta (T)'),
    corrector: una(284, '5.5.4 Número de corrector (D)'),
    cotas: una(254, '3.4 Programación absoluta/incremental (G90, G91)'),
    g92: una(268, '4.4.1 Preselección de cotas y limitación del valor de S (G92)'),
    correctorVacio: una(335, '8. Compensación de herramientas'),
    rapido: una(292, '6.1 Posicionamiento rápido (G00)'),
    movimientoInicial: varias(292, 293, '6.1 Posicionamiento rápido (G00) y 6.2 Interpolación lineal (G01)'),
  },
  '8055M': {
    tablaG: varias(62, 63, '5.1 Funciones preparatorias (tabla de funciones G)'),
    funcionM: una(74, '5.7 Función auxiliar (M)'),
    finPrograma: una(75, '5.7.3 M02. Final de programa'),
    letras: una(61, '5. Programación según código ISO'),
    parametros: una(336, '13.2.1 Parámetros o variables de propósito general'),
    cabecera: una(30, '1.1 Programas pieza (primera línea del programa)'),
    saltos: una(389, '14.4 Sentencias de control de flujo (GOTO, RPT, IF)'),
    subrutinas: varias(391, 394, '14.5 Sentencias de subrutinas (SUB, RET, CALL, PCALL)'),
    formatoNumerico: una(61, '5. Programación según código ISO'),
    sentencias: una(389, '14.4 Sentencias de control de flujo'),
    centro: una(83, '6.3 Interpolación circular (G02, G03)'),
    radio: una(84, '6.3 Interpolación circular (G02, G03), coordenadas cartesianas con programación de radio'),
    traslados: una(58, '4.4.2 Traslados de origen (G54..G59 y G159)'),
    comentario: una(36, '2.1.3 Final de bloque (comentario del bloque)'),
    etiqueta: una(34, '2.1.1 Cabecera de bloque (etiqueta o número de bloque)'),
    avance: una(65, '5.2 Velocidad de avance F'),
    cabezal: varias(75, 76, '5.7.5 M03, M04, M05. Arranque y parada de cabezal'),
    velocidadS: una(70, '5.3 Velocidad de giro del cabezal (S)'),
    herramienta: una(73, '5.6 Número de herramienta (T) y corrector (D)'),
    corrector: una(73, '5.6 Número de herramienta (T) y corrector (D)'),
    cotas: una(43, '3.4 Programación absoluta/incremental (G90, G91)'),
    g92: una(57, '4.4.1 Preselección de cotas y limitación del valor de S (G92)'),
    correctorVacio: una(140, '8.2 Compensación de longitud de herramienta (G43, G44, G15)'),
    rapido: una(81, '6.1 Posicionamiento rápido (G00)'),
    movimientoInicial: una(81, '6.1 Posicionamiento rápido (G00)'),
  },
  // Torno Haas (Tarea 4.1). Solo las claves que respalda el manual HAAS-TORNO; el resto queda sin definir
  // hasta la Tarea 4.5 (activación de reglas). Las páginas son las de la marca <!-- pág. N --> (PDF).
  'HAAS-TORNO': {
    tablaG: varias(349, 354, '7.1 Lista de códigos G'),
    bloqueGM: una(215, 'Programación básica: dos códigos G del mismo grupo y un solo código M por bloque'),
    unaM: una(465, '8.1 Códigos M: solo se permite un código M por línea'),
    funcionM: varias(465, 468, '8.1 Lista de códigos M'),
    finPrograma: una(472, '8.1.13 M30 Fin del programa y reinicio'),
    parametros: una(302, 'Macros: variables locales y globales'),
    cabecera: una(215, 'Programación básica: % y número de programa Onnnnn'),
    saltos: una(334, 'Macros: GOTO'),
    subrutinas: varias(477, 479, '8.1.30 M97, 8.1.31 M98 y 8.1.32 M99'),
    sentencias: una(336, 'Macros: IF, WHILE y DO END (págs. 336-337)'),
    centro: una(363, '7.1.3 G02/G03 Interpolación circular: centro con I y K'),
    radio: una(364, '7.1.3 G02/G03 Interpolación circular: signo de R'),
    traslados: una(384, 'G54 a G59 Sistemas de coordenadas de trabajo'),
    comentario: una(215, 'Programación básica: comentarios entre paréntesis'),
    avance: una(424, '7.1.51 G98 y 7.1.52 G99: significado de F'),
    cabezal: una(469, '8.1.4 M03, M04 y M05'),
    velocidadS: una(423, '7.1.49 G96 y 7.1.50 G97: significado de S'),
    herramienta: una(219, '5.28 Funciones de la herramienta (Tnnoo)'),
    corrector: una(219, '5.28 Funciones de la herramienta (Tnnoo)'),
    cotas: una(219, '5.26 Absoluto vs. Incremental (XYZ vs. UVW)'),
    correctorVacio: una(219, '5.28 Funciones de la herramienta (yy = 00 sin corrector)'),
    rapido: una(355, '7.1.1 G00 Posicionamiento de movimiento rápido'),
  },
  // Fresa Haas (Tarea 4.2). Solo las claves que respalda el manual HAAS-FRESA (2025); el resto queda sin
  // definir hasta la Tarea 4.5 (activación de reglas): letras, formatoNumerico, etiqueta y movimientoInicial (D-049).
  'HAAS-FRESA': {
    tablaG: varias(351, 355, '7.1 Lista de códigos G'),
    bloqueGM: una(236, 'Programación básica: dos códigos G del mismo grupo y un solo código M por bloque'),
    unaM: una(467, '8.1 Códigos M: solo se permite un código M por línea'),
    funcionM: varias(467, 469, '8.1 Lista de códigos M'),
    finPrograma: una(476, '8.1.14 M30 Fin del programa y reinicio'),
    parametros: una(307, 'Macros: variables locales y globales'),
    cabecera: una(236, 'Programación básica: % y número de programa Onnnnn'),
    saltos: una(337, 'Macros: GOTO'),
    subrutinas: varias(486, 487, '8.1.40 M97, 8.1.41 M98 y 8.1.42 M99'),
    sentencias: varias(339, 340, 'Macros: IF y WHILE DO END'),
    centro: una(359, '7.1.3 G02/G03 Interpolación circular: centro con I, J y K'),
    radio: una(359, '7.1.3 G02/G03 Interpolación circular: signo de R'),
    traslados: una(393, '7.1.25 G54-G59 Sistemas de coordenadas de trabajo'),
    comentario: una(236, 'Programación básica: comentarios entre paréntesis'),
    avance: una(420, '7.1.50 G93, 7.1.51 G94 y 7.1.52 G95: significado de F'),
    cabezal: una(470, '8.1.4 M03, M04 y M05'),
    velocidadS: una(471, '8.1.4 M03, M04 y M05: S es la velocidad del husillo'),
    herramienta: una(471, '8.1.5 M06 Cambio de herramienta (T)'),
    corrector: una(380, '7.1.18 G43 y G44: la dirección H elige la entrada de compensación'),
    cotas: una(419, '7.1.48 G90 / G91'),
    g92: una(419, '7.1.49 G92 Establecer valores de cambio de sistemas de coordenadas de trabajo'),
    correctorVacio: una(380, '7.1.18 G43 y G44: H distinto de cero'),
    rapido: una(356, '7.1.1 G00 Posicionamiento de movimiento rápido'),
  },
};

/** El control es de Fagor (8055T u 8055M); si no, es de Haas. */
export const esFagor = (d: Dialecto): boolean => d.id.startsWith('fagor');

/** Nombre del manual del control («8055T», «8055M», «HAAS-TORNO» o «HAAS-FRESA»). */
export const manualDe = (d: Dialecto): NombreManual => (d.id === 'fagor-8055m' ? '8055M' : d.id === 'haas-torno' ? 'HAAS-TORNO' : d.id === 'haas-fresa' ? 'HAAS-FRESA' : '8055T');

/** Entrada del tema en el manual del control; si el manual no lo respalda lanza un error (la validación lo recoge como E000). */
function entradaDe(d: Dialecto, clave: Clave): Entrada {
  const m = manualDe(d);
  const e = PAGINAS[m][clave];
  if (!e) throw new Error(`El manual ${m} no tiene página definida para «${clave}».`);
  return e;
}

/** Referencia del tema en el manual del control del dialecto. */
export function referenciaDe(d: Dialecto, clave: Clave): Referencia {
  const e = entradaDe(d, clave);
  return { manual: manualDe(d), pagina: e.pagina, seccion: e.seccion };
}

/** «pág. 287» o «págs. 274-275», para citar en el texto de un diagnóstico. */
export const paginaDe = (d: Dialecto, clave: Clave): string => entradaDe(d, clave).texto;
