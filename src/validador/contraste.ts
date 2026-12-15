import type { Dialecto, Referencia } from '../dialectos/esquema';
import { cargarDialecto } from '../dialectos/cargar';
import { REGISTRO } from '../dialectos/registro';
import type { IdDialecto } from '../nucleo/tipos';
import { manualDe, paginaDe } from './paginas';

/**
 * Diagnósticos de contraste: un mismo código (o una misma forma de escribir) significa cosas distintas en
 * cada control. Todo sale de las tablas de los dialectos registrados (código, descripción y página del
 * manual); no hay ninguna lista escrita a mano.
 */

interface Significado { dialecto: Dialecto; descripcion: string; referencia: Referencia }

const IDS: IdDialecto[] = ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'];
const cache = new Map<IdDialecto, Dialecto>();
function dialectoDe(id: IdDialecto): Dialecto | undefined {
  if (!REGISTRO[id]) return undefined;
  let d = cache.get(id);
  if (!d) { d = cargarDialecto(id); cache.set(id, d); }
  return d;
}

/** Los demás dialectos registrados. */
export function otrosDialectos(d: Dialecto): Dialecto[] {
  return IDS.filter((id) => id !== d.id).map(dialectoDe).filter((x): x is Dialecto => x !== undefined);
}

/** Qué es el código en el dialecto según su tabla (código o ciclo), o undefined si no existe. */
export function significadoEn(d: Dialecto, codigo: string): Significado | undefined {
  const c = d.codigos.get(codigo);
  if (c) return { dialecto: d, descripcion: c.descripcion, referencia: c.referencia };
  const y = d.ciclos.get(codigo);
  if (y) return { dialecto: d, descripcion: y.nombre, referencia: y.referencia };
  return undefined;
}

/**
 * Clase de un código en su tabla: ciclo fijo, o el grupo modal al que pertenece (`ninguno` si no tiene). Dos descripciones
 * escritas distinto (p. ej. «Selección de coordenadas de máquina» y «Movimiento en coordenadas de máquina» para G53) no
 * son significados distintos: lo son cuando el código es un ciclo en un control y otra cosa en el otro, o cuando
 * pertenece a grupos modales distintos (G98: tipo de avance en el torno Haas, retorno de ciclo en la fresa Haas).
 */
function claseDelCodigo(d: Dialecto, codigo: string): string {
  if (d.ciclos.has(codigo)) return 'ciclo';
  return d.codigos.get(codigo)?.grupoModal ?? 'ninguno';
}

const minuscula = (t: string): string => t.charAt(0).toLowerCase() + t.slice(1).replace(/\.$/, '');
const cita = (s: Significado): string => `en ${s.dialecto.nombre} es ${minuscula(s.descripcion)} (${s.referencia.manual}, pág. ${s.referencia.pagina})`;

/**
 * Frase de contraste de un código G o M: qué significa en los otros controles registrados donde existe. Si el
 * dialecto actual también lo tiene, solo cuentan los controles donde el código es de otra clase (ciclo frente a
 * no ciclo, u otro grupo modal; ver `claseDelCodigo`). Cadena vacía si en ninguno existe, o si todos coinciden.
 * La usan E001 (el código no existe aquí) y, en Haas, E050 (ciclo sin sus datos) y E110 (ciclo mezclado con otro
 * código G): solo donde hay indicios de que el código viene de otro control, para no sembrar dudas si es válido.
 */
export function contrasteDeCodigo(d: Dialecto, codigo: string): string {
  const propio = significadoEn(d, codigo);
  const otros = otrosDialectos(d)
    .map((o) => significadoEn(o, codigo))
    .filter((s): s is Significado => s !== undefined && (!propio || claseDelCodigo(s.dialecto, codigo) !== claseDelCodigo(d, codigo)));
  if (otros.length === 0) return '';
  const aqui = propio ? `En ${d.nombre} ${codigo} es ${minuscula(propio.descripcion)} (${propio.referencia.manual}, pág. ${propio.referencia.pagina}); pero ` : `En ${d.nombre} no existe ${codigo}, pero `;
  return `${aqui}${otros.map(cita).join('; ')}. ¿Has elegido la máquina correcta?`;
}

const escapar = (t: string): string => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const pagina = (d: Dialecto, clave: 'parametros' | 'comentario' | 'cabecera'): string => `${manualDeContraste(d)}, ${paginaDe(d, clave)}`;
const manualDeContraste = (d: Dialecto): string => manualDe(d);

/**
 * Frases de contraste de una línea de programa: formas de escribir de otro control que este no entiende o
 * entiende de otro modo (parámetros `P100=`, comentarios con «;», paréntesis). Salen de la sintaxis y de las
 * páginas de los dialectos registrados. Vacío si el fragmento que falla (`fallo`, columnas del bloque) no es él mismo
 * esa forma ajena: un «;» o un «P100=» en otra parte de la línea no explican una coma decimal.
 */
export function contrasteDeSintaxis(d: Dialecto, textoBloque: string, fallo: { colIni: number; colFin: number }): string {
  const frases: string[] = [];
  const s = d.sintaxis;
  /** Algún trozo de `textoBloque` que casa con `re` se solapa con el fragmento que falla. */
  const falla = (re: RegExp): boolean => [...textoBloque.matchAll(new RegExp(re.source, 'g'))].some((m) => m.index < fallo.colFin && m.index + m[0].length > fallo.colIni);
  for (const o of otrosDialectos(d)) {
    const so = o.sintaxis;
    const pref = so.prefijoParametro;
    if (pref && s.prefijoParametro && pref !== s.prefijoParametro && falla(new RegExp(`${escapar(pref)}\\d+\\s*=`))) {
      frases.push(`«${pref}100=…» es la forma de escribir un parámetro en ${o.nombre} (${pagina(o, 'parametros')}); en ${d.nombre} se escribe «${s.prefijoParametro}100=…» (${pagina(d, 'parametros')}).`);
    }
    // El «;» es la forma ajena si es el fragmento que falla o si lo que falla es lo que sigue a él (otro bloque en la línea).
    if (s.finBloque === ';' && (falla(/;/) || textoBloque.slice(0, fallo.colIni).trimEnd().endsWith(';')) && so.comentario.some((c) => c.inicio === ';')) {
      frases.push(`En ${o.nombre} «;» inicia un comentario (${pagina(o, 'comentario')}); en ${d.nombre} «;» es el fin de bloque, no un comentario (${pagina(d, 'comentario')}).`);
    }
    if (so.delimitadorSentencia && !s.delimitadorSentencia && falla(/\([^)]*\)?/) && s.comentario.some((c) => c.inicio === '(')) {
      frases.push(`En ${o.nombre} los paréntesis encierran sentencias (${pagina(o, 'parametros')}); en ${d.nombre} encierran comentarios (${pagina(d, 'comentario')}).`);
    }
    if (s.delimitadorSentencia && !so.delimitadorSentencia && falla(/\([^)]*\)?/) && so.comentario.some((c) => c.inicio === '(')) {
      frases.push(`En ${o.nombre} los paréntesis encierran comentarios (${pagina(o, 'comentario')}); en ${d.nombre} encierran sentencias (${pagina(d, 'parametros')}) y los comentarios empiezan por «;» (${pagina(d, 'comentario')}).`);
    }
  }
  return frases.length > 0 ? `${[...new Set(frases)].join(' ')} ¿Has elegido la máquina correcta?` : '';
}

/**
 * Palabras de sentencia de otro control que este no tiene (RPT, CALL, SUB…): si un comentario entre
 * paréntesis empieza por una de ellas, quien lo escribió pensaba en el otro control.
 */
export function palabraAjenaEnComentario(d: Dialecto, comentario: string): { palabra: string; control: Dialecto } | undefined {
  const primera = /^\s*[(;]?\s*([A-Za-z]+)/.exec(comentario)?.[1]?.toUpperCase();
  if (!primera || d.sintaxis.palabrasClave.includes(primera)) return undefined;
  for (const o of otrosDialectos(d)) {
    if (!o.sintaxis.delimitadorSentencia) continue;
    const mias = Object.values(o.sintaxis.sentencias ?? {}).flat();
    if (mias.includes(primera)) return { palabra: primera, control: o };
  }
  return undefined;
}
