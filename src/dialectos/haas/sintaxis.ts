import type { IdManual, Referencia, SintaxisConReferencia } from '../esquema';

/**
 * Sintaxis común de los controles Haas (fresa y torno): la comparten porque el capítulo de
 * macros y el de programación básica son los mismos en los dos manuales. Solo cambian las
 * páginas. Las tablas de códigos G y M no están aquí (van en cada dialecto).
 *
 * Las páginas son las de la marca `<!-- pág. N -->` de docs/manuales/md. Las palabras de las
 * macros salen en español en el texto extraído de los manuales (SI, IR A, MIENTRAS, FIN,
 * REDONDEAR…), traducción defectuosa: los programas Haas usan IF, GOTO, WHILE, END, ROUND…,
 * y así lo confirman los ejemplos con `WH`, `DO1`, `GOTO` y `ROUND` que quedan sin traducir.
 */

/** Páginas de cada apartado en cada manual. */
interface Paginas {
  bloqueBorrado: number; eob: number; programa: number; macros: number; variables: number; tabla: number;
  usoVariables: number; funciones: number; notas: number; booleanos: number; logicos: number;
  asignacion: number; gotoCalculado: number; condicional: number; entonces: number; mientras: number; dprnt: number;
  /** Página de G01 donde se explican ,R y ,C. */
  esquinas: number;
}

const PAGINAS: Record<'HAAS-FRESA' | 'HAAS-TORNO', Paginas> = {
  'HAAS-FRESA': {
    bloqueBorrado: 76, eob: 80, programa: 236, macros: 299, variables: 307, tabla: 308, usoVariables: 328, funciones: 331, notas: 332,
    booleanos: 333, logicos: 334, asignacion: 336, gotoCalculado: 337, condicional: 339, entonces: 339, mientras: 340, dprnt: 342, esquinas: 357,
  },
  'HAAS-TORNO': {
    bloqueBorrado: 73, eob: 76, programa: 215, macros: 294, variables: 302, tabla: 303, usoVariables: 326, funciones: 328, notas: 329,
    booleanos: 330, logicos: 331, asignacion: 333, gotoCalculado: 334, condicional: 336, entonces: 336, mientras: 337, dprnt: 339, esquinas: 356,
  },
};

const FUNCIONES = ['SIN', 'COS', 'TAN', 'ATAN', 'SQRT', 'ABS', 'ROUND', 'FIX', 'ACOS', 'ASIN'];
const OPERADORES = ['EQ', 'NE', 'GT', 'LT', 'GE', 'LE', 'AND', 'OR', 'XOR', 'MOD'];

export function sintaxisHaas(manual: 'HAAS-FRESA' | 'HAAS-TORNO'): SintaxisConReferencia {
  const pg = PAGINAS[manual];
  const ref = (pagina: number, seccion: string): Referencia => ({ manual: manual as IdManual, pagina, seccion });
  return {
    // Fresa pág. 236-237: «%» indica el inicio del programa; los comentarios van entre paréntesis.
    comentario: [{ inicio: '(', fin: ')' }],
    cabecera: '^%$',
    palabrasClave: [
      'GOTO', 'IF', 'THEN', 'WHILE', 'WH', 'DO', 'END', 'DPRNT',
      ...FUNCIONES, ...OPERADORES,
    ],
    prefijoParametro: '#',
    // Borrado de bloque: con él activado el control ignora lo que sigue a «/» (fresa pág. 76, torno pág. 73).
    borradoBloque: '/',
    // Redondeo y chaflán de esquina con «,R» y «,C»: torno pág. 356, fresa pág. 357 (G01).
    esquinasConComa: true,
    // Pág. 80 (EOB): el fin de bloque es «;» y no inicia un comentario.
    finBloque: ';',
    // Pág. 236: «O40001 … la letra “O” u “o” va seguida de un número de 5 dígitos».
    numeroPrograma: 'O',
    sentencias: {
      salto: ['GOTO'],
      condicional: ['IF'],
      sino: [],
      llamada: [],
      llamadaConLocales: [],
      repeticion: [],
      subInicio: [],
      subFin: [],
      mientras: ['WHILE', 'WH'],   // «WHILE se puede abreviar como WH» (pág. 340)
      hacer: ['DO'],
      fin: ['END'],
      sinSimular: ['DPRNT'],       // pág. 342: DPRNT envía texto al puerto serie
    },
    macros: {
      // Págs. 307-309 (tabla de variables macro): #1-#33 argumentos de llamada a macro (en el programa
      // principal son variables libres, pág. 307), #10000-#10999 globales (con los tres rangos heredados
      // #100-#199, #500-#699 y #800-#999, que son los mismos con 10000 más, pág. 308). Se descartan
      // #10700-#10799 (variables ocultas de uso interno) y todo lo demás: del sistema o sin documentar.
      variablesUsuario: [[1, 33], [10000, 10699], [10800, 10999]],
      alias: [
        { desde: 100, hasta: 199, suma: 10000 },
        { desde: 500, hasta: 699, suma: 10000 },
        { desde: 800, hasta: 999, suma: 10000 },
      ],
    },
    referencia: ref(pg.programa, 'Programación básica: %, Onnnnn y comentarios'),
    referencias: {
      comentario: [ref(pg.programa, 'Programación básica: comentarios entre paréntesis')],
      cabecera: [ref(pg.programa, 'Preparación: «%» inicia el programa')],
      palabrasClave: [
        ref(pg.funciones, 'Macros: funciones'),
        ref(pg.booleanos, 'Macros: operadores booleanos'),
        ref(pg.logicos, 'Macros: operadores aritméticos y lógicos (MOD, AND, OR, XOR)'),
        ref(pg.condicional, 'Macros: rama condicional IF GOTO'),
        ref(pg.entonces, 'Macros: ejecución condicional IF THEN'),
        ref(pg.mientras, 'Macros: iteración WHILE DO END'),
        ref(pg.dprnt, 'Macros: DPRNT'),
      ],
      prefijoParametro: [ref(pg.usoVariables, 'Macros: uso de variables (#n y #[expresión])')],
      esquinasConComa: [ref(pg.esquinas, 'G01: redondeo (,R) y chaflán (,C) de esquina entre dos movimientos lineales')],
      borradoBloque: [ref(pg.bloqueBorrado, 'Introducción: teclas de modo, eliminación de bloques')],
      finBloque: [ref(pg.eob, 'Introducción: fin de bloque (EOB)')],
      numeroPrograma: [ref(pg.programa, 'Preparación: número de programa Onnnnn')],
      sentencias: [
        ref(pg.gotoCalculado, 'Macros: GOTO y GOTO calculado'),
        ref(pg.condicional, 'Macros: IF GOTO'),
        ref(pg.mientras, 'Macros: WHILE DOn … ENDn (n de 1 a 3)'),
      ],
      macros: [
        ref(pg.variables, 'Macros: variables locales y globales'),
        ref(pg.tabla, 'Macros: tabla de variables macro'),
        ref(pg.usoVariables, 'Macros: uso de variables'),
      ],
    },
  };
}
