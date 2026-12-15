import type { Bloque, ErrorSintaxis } from '../nucleo/ast';
import type { Dialecto } from '../dialectos/esquema';

/**
 * Prefijos de variable de otros controles (Haas: `#100`) que el analizador no reconoce
 * en el dialecto activo. Solo cuentan si no son el prefijo de parámetro del propio dialecto
 * (`sintaxis.prefijoParametro`, que en el 8055T es la P, pág. 442).
 */
const PREFIJOS_AJENOS = ['#'];

/** Una variable de otro control en un bloque, con los errores del analizador que ella provoca. */
export interface VariableAjena {
  /** Texto de la variable tal como está escrita (`#100`). */
  texto: string;
  colIni: number;
  /** Fin del último error del analizador que provoca (la variable y lo que la acompaña). */
  colFin: number;
  errores: ErrorSintaxis[];
}

/**
 * Busca las variables de otro control. Tras el prefijo desconocido el analizador da varios
 * errores en cadena (`#`, `100`, `=`, `1`…); todos se atribuyen a la variable para que
 * E002 los cuente una sola vez y E003 no los repita.
 */
export function variablesAjenas(b: Bloque, d: Dialecto): VariableAjena[] {
  const prefijoPropio = d.sintaxis.prefijoParametro;
  const salida: VariableAjena[] = [];
  let actual: VariableAjena | undefined;
  for (const e of [...b.errores].sort((x, y) => x.rango.colIni - y.rango.colIni)) {
    const ajeno = PREFIJOS_AJENOS.find((p) => p !== prefijoPropio && e.mensaje.includes(`«${p}»`));
    if (ajeno) {
      const resto = b.texto.slice(e.rango.colIni);
      actual = { texto: /^#\d*/.exec(resto)?.[0] ?? ajeno, colIni: e.rango.colIni, colFin: e.rango.colFin, errores: [e] };
      salida.push(actual);
    } else if (actual && /no reconocido|no lleva letra/.test(e.mensaje)) {
      actual.errores.push(e);
      actual.colFin = Math.max(actual.colFin, e.rango.colFin);
    }
  }
  return salida;
}
