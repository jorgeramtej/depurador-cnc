import type { SintaxisDialecto, Token, TipoToken } from './tipos';

const esLetra = (c: string): boolean => /^[A-Za-z]$/.test(c);
const esDigito = (c: string): boolean => c >= '0' && c <= '9';
const OPERADORES_DOBLES = ['<=', '>=', '<>', '==', '!='];
const OPERADORES_SIMPLES = '+-*/=<>^%';

/**
 * Convierte el texto fuente en tokens, un array por línea (las líneas vacías
 * dan un array vacío). Los saltos de línea CRLF, CR y LF se admiten.
 * Líneas base 1; columnas base 0 con `colFin` exclusivo.
 * El texto de los tokens se normaliza a mayúsculas, salvo `comentario` y
 * `cadena`, que conservan el original. La sintaxis del dialecto llega por
 * parámetro: el lexer no conoce ningún dialecto concreto.
 */
export function tokenizar(fuente: string, sintaxis: SintaxisDialecto): Token[][] {
  // Se calculan una sola vez por llamada, no por línea.
  // Palabras clave de mayor a menor longitud para preferir la coincidencia más larga.
  const claves = sintaxis.palabrasClave.map((k) => k.toUpperCase()).sort((a, b) => b.length - a.length);
  const prefijo = sintaxis.prefijoParametro?.toUpperCase();
  return fuente
    .split(/\r\n|\r|\n/)
    .map((texto, i) => tokenizarLinea(texto, i + 1, sintaxis, claves, prefijo));
}

function tokenizarLinea(
  linea: string,
  numLinea: number,
  sintaxis: SintaxisDialecto,
  claves: string[],
  prefijo: string | undefined,
): Token[] {
  const tokens: Token[] = [];
  let pos = 0;

  const agregar = (tipo: TipoToken, ini: number, fin: number, conservar = false): void => {
    const original = linea.slice(ini, fin);
    tokens.push({
      tipo,
      texto: conservar ? original : original.toUpperCase(),
      rango: { linea: numLinea, colIni: ini, colFin: fin },
    });
  };

  /** ¿La posición actual está en posición de valor (tras él, un signo es de signo y no de resta)? */
  const esperaValor = (): boolean => {
    const ult = tokens[tokens.length - 1];
    return !ult || !['numero', 'parametro', 'parenCierra'].includes(ult.tipo);
  };

  /** Longitud del número que empieza en `ini` (con signo opcional), o 0 si no hay. */
  const longitudNumero = (ini: number, conSigno: boolean): number => {
    let p = ini;
    if (conSigno && (linea[p] === '-' || linea[p] === '+')) p++;
    const iniDigitos = p;
    while (p < linea.length && esDigito(linea[p])) p++;
    const enteros = p - iniDigitos;
    let decimales = 0;
    if (linea[p] === '.') {
      const iniDec = p + 1;
      let q = iniDec;
      while (q < linea.length && esDigito(linea[q])) q++;
      decimales = q - iniDec;
      if (enteros > 0 || decimales > 0) p = q;
    }
    return enteros + decimales > 0 ? p - ini : 0;
  };

  while (pos < linea.length) {
    const c = linea[pos];

    // Cualquier espacio en blanco separa (tabulador, NBSP, etc.).
    if (/\s/.test(c)) { pos++; continue; }

    // Comentarios (tienen prioridad sobre paréntesis y demás).
    const com = sintaxis.comentario.find((d) => d.inicio !== '' && linea.startsWith(d.inicio, pos));
    if (com) {
      let fin = linea.length;
      if (com.fin) {
        const cierre = linea.indexOf(com.fin, pos + com.inicio.length);
        if (cierre >= 0) fin = cierre + com.fin.length;
      }
      agregar('comentario', pos, fin, true);
      pos = fin;
      continue;
    }

    // Fin de bloque (Haas: «;», fresa pág. 80): no es comentario ni forma parte del bloque.
    const fin = sintaxis.finBloque;
    if (fin && linea.startsWith(fin, pos)) {
      agregar('finBloque', pos, pos + fin.length);
      pos += fin.length;
      continue;
    }

    // Borrado de bloque: solo si es lo primero de la línea.
    const borrado = sintaxis.borradoBloque;
    if (borrado && tokens.length === 0 && linea.startsWith(borrado, pos)) {
      agregar('borrado', pos, pos + borrado.length);
      pos += borrado.length;
      continue;
    }

    // Cadenas entre comillas dobles (sin cerrar: hasta fin de línea).
    if (c === '"') {
      const cierre = linea.indexOf('"', pos + 1);
      const fin = cierre >= 0 ? cierre + 1 : linea.length;
      agregar('cadena', pos, fin, true);
      pos = fin;
      continue;
    }

    // Palabras clave: coincidencia completa de palabra, sin letra pegada delante ni detrás.
    if (esLetra(c) && (pos === 0 || !esLetra(linea[pos - 1]))) {
      const clave = claves.find((k) => {
        if (k.length === 0 || linea.slice(pos, pos + k.length).toUpperCase() !== k) return false;
        const sig = linea[pos + k.length];
        return sig === undefined || !esLetra(sig);
      });
      if (clave) {
        agregar('palabraClave', pos, pos + clave.length);
        pos += clave.length;
        continue;
      }
    }

    // Parámetro: prefijo seguido de dígitos.
    if (prefijo && linea.slice(pos, pos + prefijo.length).toUpperCase() === prefijo) {
      let p = pos + prefijo.length;
      const iniDig = p;
      while (p < linea.length && esDigito(linea[p])) p++;
      if (p > iniDig) {
        agregar('parametro', pos, p);
        pos = p;
        continue;
      }
      // Referencia indirecta `#[expresión]` (Haas, fresa pág. 329): el prefijo solo, seguido de «[».
      if (sintaxis.macros && linea[p] === '[') {
        agregar('parametro', pos, p);
        pos = p;
        continue;
      }
    }

    if (esLetra(c)) { agregar('letra', pos, pos + 1); pos++; continue; }

    // Números (el signo se une al número solo en posición de valor).
    const lonNum = longitudNumero(pos, esperaValor());
    if (lonNum > 0) { agregar('numero', pos, pos + lonNum); pos += lonNum; continue; }

    if (c === '(') { agregar('parenAbre', pos, pos + 1); pos++; continue; }
    if (c === ')') { agregar('parenCierra', pos, pos + 1); pos++; continue; }
    if (c === ',') { agregar('coma', pos, pos + 1); pos++; continue; }

    const doble = linea.slice(pos, pos + 2);
    if (OPERADORES_DOBLES.includes(doble)) { agregar('operador', pos, pos + 2); pos += 2; continue; }
    if (OPERADORES_SIMPLES.includes(c)) { agregar('operador', pos, pos + 1); pos++; continue; }

    agregar('desconocido', pos, pos + 1);
    pos++;
  }
  return tokens;
}
