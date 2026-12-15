import type { Bloque, Palabra } from '../nucleo/ast';
import { evaluar } from '../nucleo/evaluador';
import { nombreCodigo } from '../nucleo/interprete';
import type { DefCiclo, DefCodigo, Dialecto } from '../dialectos/esquema';
import { analizar } from '../nucleo/parser';

/** Un código G o M escrito en un bloque, con su definición si el dialecto la tiene. */
export interface CodigoEnBloque {
  letra: 'G' | 'M';
  /** Nombre normalizado: G1 → 'G01', M3 → 'M03', G999 → 'G999'. */
  nombre: string;
  /** Valor numérico escrito tras la letra. */
  valor: number;
  def?: DefCodigo;
  palabra: Palabra;
}

const LETRAS_CODIGO: ReadonlySet<string> = new Set(['G', 'M']);

/**
 * Códigos G y M de un bloque, con el mismo criterio que el intérprete: si el bloque
 * llama a un ciclo fijo, las letras que son parámetros del ciclo (la M de G81, pág. 376)
 * no son códigos. Las palabras cuyo valor depende de un parámetro sin valor no se
 * pueden nombrar y se omiten.
 */
export function codigosDelBloque(b: Bloque, d: Dialecto): { codigos: CodigoEnBloque[]; ciclo?: DefCiclo } {
  const sinParametros: ReadonlyMap<string, number> = new Map();
  const candidatos: { palabra: Palabra; valor: number; nombre: string }[] = [];
  for (const palabra of b.palabras) {
    if (!LETRAS_CODIGO.has(palabra.letra)) continue;
    const r = evaluar(palabra.valor, sinParametros);
    if (!r.ok) continue;
    candidatos.push({ palabra, valor: r.valor, nombre: nombreCodigo(palabra.letra, r.valor) });
  }
  let ciclo: DefCiclo | undefined;
  for (const c of candidatos) ciclo = d.ciclos.get(c.nombre) ?? ciclo;
  const letrasCiclo = new Set(ciclo?.parametros.map((x) => x.letra) ?? []);
  const codigos: CodigoEnBloque[] = [];
  for (const c of candidatos) {
    if (letrasCiclo.has(c.palabra.letra) && !d.ciclos.has(c.nombre)) continue;
    const def = d.codigos.get(c.nombre);
    codigos.push({ letra: c.palabra.letra as 'G' | 'M', nombre: c.nombre, valor: c.valor, palabra: c.palabra, ...(def ? { def } : {}) });
  }
  return { codigos, ...(ciclo ? { ciclo } : {}) };
}

/** Texto de un bloque sin los fragmentos [colIni, colFin) dados, con los espacios sobrantes recogidos. */
export function sinFragmento(texto: string, ...fragmentos: { colIni: number; colFin: number }[]): string {
  let r = texto;
  for (const f of [...fragmentos].sort((a, c) => c.colIni - a.colIni)) r = `${r.slice(0, f.colIni)} ${r.slice(f.colFin)}`;
  return r.replace(/\s{2,}/g, ' ').trim();
}

/** El texto es un programa que el analizador del dialecto lee sin ningún error y con contenido. */
export function ejemploSinErrores(ejemplo: string, d: Dialecto): boolean {
  if (ejemplo.trim() === '') return false;
  return analizar(ejemplo, d.sintaxis).bloques.every((b) => b.errores.length === 0);
}

/** Texto de un bloque con los fragmentos [colIni, colFin) sustituidos por otro texto (sin tocar el resto). */
export function conFragmentosCambiados(texto: string, cambios: { colIni: number; colFin: number; nuevo: string }[]): string {
  let r = texto;
  for (const c of [...cambios].sort((a, b) => b.colIni - a.colIni)) r = `${r.slice(0, c.colIni)}${c.nuevo}${r.slice(c.colFin)}`;
  return r;
}

/** Número para escribir en un bloque: hasta 3 decimales, sin ceros ni punto sobrantes. */
export function numeroParaBloque(n: number): string {
  const t = n.toFixed(3);
  return /\./.test(t) ? t.replace(/0+$/, '').replace(/\.$/, '') : t;
}
