/** Tipo de máquina soportada por el depurador. */
export type TipoMaquina = 'torno' | 'fresa';

/** Identificador de cada dialecto de programación soportado. */
export type IdDialecto = 'fagor-8055t' | 'fagor-8055m' | 'haas-torno' | 'haas-fresa';

/**
 * Posición de un fragmento en el código fuente.
 * `linea` es base 1; `colIni` y `colFin` son base 0 y `colFin` es EXCLUSIVO
 * (el rango cubre las columnas `colIni` … `colFin - 1`).
 */
export interface Rango {
  linea: number;
  colIni: number;
  colFin: number;
}

export type TipoToken =
  | 'letra'
  | 'numero'
  | 'comentario'
  | 'palabraClave'
  | 'parametro'
  | 'operador'
  | 'parenAbre'
  | 'parenCierra'
  | 'coma'
  | 'cadena'
  | 'borrado'
  | 'finBloque'
  | 'finLinea'
  | 'desconocido';

export interface Token {
  tipo: TipoToken;
  texto: string;
  rango: Rango;
}

/** Sintaxis léxica de un dialecto (se carga desde sintaxis.json en la Tarea 1.5). */
export interface SintaxisDialecto {
  /** Delimitadores de comentario, p. ej. `[{inicio:';'}]` o `[{inicio:'(',fin:')'}]`. */
  comentario: { inicio: string; fin?: string }[];
  /** Expresión regular de la línea de cabecera (la usa el parser, no el lexer). */
  cabecera?: string;
  /** Palabras clave de varias letras: GOTO, IF, CALL, SUB, RET, RPT… */
  palabrasClave: string[];
  /** Prefijo de los parámetros aritméticos: 'P' en Fagor, '#' en Haas. */
  prefijoParametro?: string;
  /** Carácter de borrado de bloque, p. ej. '/'. */
  borradoBloque?: string;
  /**
   * Redondeo (`,R`) y chaflán (`,C`) de esquina con una coma delante de la letra (Haas: torno pág. 356, fresa pág. 357).
   * Si está activo, `,R1.` y `,C1.` son palabras del bloque con letra `,R` y `,C`; si no, la coma es un error de sintaxis.
   */
  esquinasConComa?: boolean;
  /**
   * Delimitadores que encierran una sentencia de alto nivel dentro del bloque
   * (Fagor 8055: `(IF ...)`, `(P1=3)`; manual cap. 11-12, págs. 437 y 473).
   * Si falta, las sentencias de alto nivel no llevan delimitadores y se
   * reconocen porque el bloque empieza por una palabra clave o por `parámetro =`
   * (estilo macro de Haas).
   */
  delimitadorSentencia?: { abre: string; cierra: string };
  /**
   * Palabras clave que introducen cada tipo de sentencia de alto nivel. Todas
   * son opcionales; lo que falte toma el valor por defecto indicado en cada
   * campo. Han de estar también en `palabrasClave` para que el lexer las emita.
   */
  sentencias?: SentenciasDialecto;
  /**
   * Parámetros locales: números `primero`…`ultimo` con el prefijo de parámetro.
   * Cada llamada con parámetros (PCALL) abre un nivel nuevo de locales. Con
   * `letras`, las letras A-Z nombran los locales en orden (8055T: A = P0 … Z = P25,
   * págs. 442-443). Sin el campo no hay parámetros locales.
   */
  parametrosLocales?: { primero: number; ultimo: number; letras?: boolean };
  /**
   * Carácter de fin de bloque (EOB). En Haas es `;` (manual de la fresa, págs. 80 y 236):
   * cada bloque termina con él y no inicia un comentario. Lo que haya tras él en la misma
   * línea (salvo comentarios) sería otro bloque, y el modelo es de un bloque por línea.
   */
  finBloque?: string;
  /**
   * Letra del número de programa (`O40001`, Haas: fresa pág. 236). Si la primera línea no
   * vacía tras la cabecera lo lleva, se guarda en `Programa.numeroPrograma` y no es bloque.
   */
  numeroPrograma?: string;
  /**
   * Macros estilo Haas. Su presencia activa: parámetros `#[expresión]`, la semántica de
   * expresiones de las macros (relacionales con valor 1.0/0.0, AND/OR sobre la parte entera…,
   * ver `evaluador-macros.ts`) y el carácter de variable del sistema de los números fuera de
   * `variablesUsuario`. Sin este campo el dialecto sigue la semántica de Fagor, sin cambios.
   */
  macros?: ConfigMacros;
}

/** Reglas de las variables macro (Haas). */
export interface ConfigMacros {
  /**
   * Rangos de números de variable que el programa puede leer y escribir, con la numeración
   * NGC (tras aplicar `alias`). Cualquier otro número (`#1000` en adelante, `#0`, los
   * números sin documentar) se trata como del sistema: su valor no se conoce.
   */
  variablesUsuario: [number, number][];
  /** Números heredados que equivalen a otros: `#100` es `#10100` (fresa pág. 308). */
  alias?: { desde: number; hasta: number; suma: number }[];
}

/** Palabras que introducen las sentencias de alto nivel reconocidas por el parser. */
export interface SentenciasDialecto {
  /** Salto incondicional. Por defecto `['GOTO']`. */
  salto?: string[];
  /** Condicional. Por defecto `['IF']`. */
  condicional?: string[];
  /** Rama alternativa de un condicional. Por defecto `['ELSE']`. */
  sino?: string[];
  /** Llamada a subrutina (con argumentos opcionales). Por defecto `['CALL', 'PCALL']`. */
  llamada?: string[];
  /**
   * Llamadas que abren un nivel nuevo de parámetros locales (las demás comparten
   * los del llamante). Por defecto `['PCALL']` (8055T, pág. 480). La usa el intérprete.
   */
  llamadaConLocales?: string[];
  /** Repetición de un tramo entre dos etiquetas. Por defecto `['RPT']`. */
  repeticion?: string[];
  /** Inicio de subrutina. Por defecto `['SUB']`. */
  subInicio?: string[];
  /** Fin de subrutina. Por defecto `['RET']`. */
  subFin?: string[];
  /** Inicio de bucle `WHILE [cond] DOn` (Haas, también `WH`). Por defecto, ninguna. */
  mientras?: string[];
  /** `DOn` solo, sin condición: bucle sin fin (Haas, fresa pág. 341). Por defecto, ninguna. */
  hacer?: string[];
  /** Cierre de bucle `ENDn`. Por defecto, ninguna. */
  fin?: string[];
  /** Sentencias reconocidas pero no simuladas, sin analizar su contenido (Haas: DPRNT). Por defecto, ninguna. */
  sinSimular?: string[];
}
