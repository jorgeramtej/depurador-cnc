import type { Rango } from './tipos';

/**
 * Operadores binarios. Los símbolos aritméticos de uso común más los
 * operadores con nombre de los manuales (Fagor: MOD, EXP, EQ, AND…; Haas: EQ,
 * NE, AND…). `EXP` de Fagor se normaliza a `^`.
 */
export type OperadorBinario =
  | '+' | '-' | '*' | '/' | '^' | 'MOD'
  | 'EQ' | 'NE' | 'GT' | 'GE' | 'LT' | 'LE'
  | 'AND' | 'OR' | 'XOR';

export type Expresion =
  | { tipo: 'numero'; valor: number }
  | { tipo: 'parametro'; nombre: string }                 // 'P100', '#101'; también 'A'..'Z' en alto nivel
  | { tipo: 'binaria'; op: OperadorBinario; izq: Expresion; der: Expresion; entreCorchetes?: true } // `entreCorchetes`: solo Haas, para avisar de AND/OR/XOR mezclados con relacionales (D-058)
  | { tipo: 'unaria'; op: '-' | 'NOT'; arg: Expresion }
  | { tipo: 'funcion'; nombre: string; args: Expresion[] }; // SIN, ABS…, variables del sistema (POSX, ORGX 55…) y constantes (PI)

export interface Palabra { letra: string; valor: Expresion; texto: string; rango: Rango }

export type Sentencia =                                     // lenguaje de alto nivel
  | { tipo: 'asignacion'; destino: string; valor: Expresion; destinoIndirecto?: Expresion } // `#[expr] = …`: la variable es la que resulte de `destinoIndirecto`
  | { tipo: 'salto'; destino: string; condicion?: Expresion; destinoExpr?: Expresion }        // GOTO / IF … GOTO; con `destinoExpr` (GOTO#n, GOTO[expr]) el bloque se calcula y se redondea
  | { tipo: 'llamada'; destino: string; argumentos: Record<string, Expresion>; palabraClave: string } // CALL / PCALL (palabra con que se escribió)
  | { tipo: 'repeticion'; desde: string; hasta: string; veces: Expresion }     // RPT
  | { tipo: 'subInicio'; nombre: string } | { tipo: 'subFin' }
  | { tipo: 'condicional'; condicion: Expresion; entonces: Sentencia; sino?: Sentencia } // IF cond acción [ELSE acción]
  | { tipo: 'secuencia'; sentencias: Sentencia[] }                   // varias asignaciones separadas por comas en un bloque
  | { tipo: 'mientras'; condicion?: Expresion; n: number }           // WHILE [cond] DOn; sin condición es `DOn` solo (bucle sin fin)
  | { tipo: 'finBucle'; n: number }                                   // ENDn
  | { tipo: 'otra'; palabraClave: string; texto: string };            // reconocida pero no simulada

export interface ErrorSintaxis { mensaje: string; rango: Rango; sugerencia?: string }

export interface Bloque {
  indice: number; linea: number; numeroN?: number; borrable: boolean;
  palabras: Palabra[]; sentencia?: Sentencia; comentario?: string; etiqueta?: string;
  errores: ErrorSintaxis[]; texto: string;
}

export interface Programa {
  cabecera?: { texto: string; linea: number };
  numeroPrograma?: { numero: number; linea: number };
  bloques: Bloque[];
  etiquetas: Map<string, number>;   // etiqueta → índice de bloque
  subrutinas: Map<string, number>;  // nombre → índice del bloque de inicio
  cierresBucle: Map<number, number>;   // índice del WHILE/DOn → índice de su ENDn
  aperturasBucle: Map<number, number>; // índice del ENDn → índice de su WHILE/DOn
}
