/**
 * Número para la prosa de los diagnósticos y de las figuras, como se escribe en España:
 * `toFixed(dec)`, sin ceros sobrantes, coma decimal y sin separador de miles.
 * No usa `toLocaleString` (su salida cambia según el ICU del navegador o del entorno de tests).
 *
 * Los bloques de código (`ejemplo`, palabras como «X10.5» citadas del programa) conservan el
 * punto: es el separador que entiende el CNC. Para ellos está `numeroParaBloque` (bloques.ts).
 */
export function numeroEs(n: number, dec = 3): string {
  if (!Number.isFinite(n)) return String(n);
  let t = n.toFixed(dec);
  if (t.includes('.')) t = t.replace(/0+$/, '').replace(/\.$/, '');
  if (/^-0$/.test(t)) t = '0';
  return t.replace('.', ',');
}
