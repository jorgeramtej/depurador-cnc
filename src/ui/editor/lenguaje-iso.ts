import { HighlightStyle, StreamLanguage, syntaxHighlighting, type StreamParser } from '@codemirror/language';
import { tags as t } from '@lezer/highlight';
import type { SintaxisDialecto } from '../../nucleo/tipos';

/**
 * Resaltado de programas ISO con `StreamLanguage`. Es solo para leer mejor: el análisis de
 * verdad lo hace el lexer del núcleo. Distingue comentarios, funciones G y M, letras de
 * tecnología (T, D, S, F), etiquetas N, letras de cota, números, parámetros y las palabras
 * clave de alto nivel del dialecto (GOTO, CALL, RPT…).
 */
export function lenguajeIso(sintaxis: SintaxisDialecto): StreamLanguage<{ enSentencia: number }> {
  const claves = new Set(sintaxis.palabrasClave.map((p) => p.toUpperCase()));
  const inicioComentario = sintaxis.comentario.map((c) => c.inicio);
  const prefijo = sintaxis.prefijoParametro ?? '';

  const parser: StreamParser<{ enSentencia: number }> = {
    name: 'iso',
    startState: () => ({ enSentencia: 0 }),
    token(s, estado) {
      if (s.sol()) estado.enSentencia = 0;
      if (s.eatSpace()) return null;
      for (const ini of inicioComentario) {
        if (s.match(ini)) {
          const c = sintaxis.comentario.find((x) => x.inicio === ini);
          if (c?.fin) { s.skipTo(c.fin) ? s.next() : s.skipToEnd(); } else s.skipToEnd();
          return 'comment';
        }
      }
      if (s.sol() && sintaxis.cabecera && s.match(new RegExp(sintaxis.cabecera))) { s.skipToEnd(); return 'meta'; }
      if (sintaxis.borradoBloque && s.sol() && s.eat(sintaxis.borradoBloque)) return 'meta';
      if (s.match(/^[+-]?(\d+([.,]\d*)?|[.,]\d+)/)) return s.current().includes(',') ? 'invalid' : 'number';
      if (s.match(/^[A-Za-z]{2,}/)) {
        const palabra = s.current().toUpperCase();
        if (claves.has(palabra)) return 'keyword';
        // Puede ser una dirección pegada a otra (p. ej. «GOTON10»): se pinta letra a letra.
        s.backUp(s.current().length - 1);
      } else if (!s.match(/^[A-Za-z]/)) {
        const c = s.next();
        if (c === '(' || c === ')') { estado.enSentencia += c === '(' ? 1 : -1; return 'bracket'; }
        return /[=+\-*/<>&|!]/.test(c ?? '') ? 'operator' : null;
      }
      const letra = s.current().toUpperCase();
      if (prefijo && letra === prefijo.toUpperCase() && s.match(/^\d+/, false)) { s.match(/^\d+/); return 'variableName'; }
      if (letra === 'G' || letra === 'M') { s.match(/^\d+/); return 'keyword2'; }
      if (letra === 'N') { s.match(/^\d+/); return 'labelName'; }
      if ('TDSF'.includes(letra)) return 'atom';
      return 'propertyName';
    },
    languageData: { commentTokens: { line: inicioComentario[0] ?? ';' } },
    tokenTable: { keyword2: t.definitionKeyword, invalid: t.invalid },
  };
  return StreamLanguage.define(parser);
}

/** Colores del resaltado: variables CSS, para que el modo proyector las cambie sin tocar el editor. */
export const resaltadoIso = syntaxHighlighting(HighlightStyle.define([
  { tag: t.comment, color: 'var(--cod-comentario)', fontStyle: 'italic' },
  { tag: t.definitionKeyword, color: 'var(--cod-funcion)', fontWeight: '700' },
  { tag: t.keyword, color: 'var(--cod-clave)', fontWeight: '700' },
  { tag: t.atom, color: 'var(--cod-tecnologia)', fontWeight: '600' },
  { tag: t.labelName, color: 'var(--cod-etiqueta)' },
  { tag: t.propertyName, color: 'var(--cod-cota)', fontWeight: '600' },
  { tag: t.number, color: 'var(--cod-numero)' },
  { tag: t.variableName, color: 'var(--cod-parametro)' },
  { tag: t.invalid, color: 'var(--cod-invalido)', textDecoration: 'underline wavy' },
  { tag: t.meta, color: 'var(--cod-comentario)' },
  { tag: [t.operator, t.bracket], color: 'var(--cod-operador)' },
]));
