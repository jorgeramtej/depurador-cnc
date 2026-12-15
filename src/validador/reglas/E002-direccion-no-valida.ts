import type { Bloque, Palabra } from '../../nucleo/ast';
import type { Dialecto } from '../../dialectos/esquema';
import { manualDe, paginaDe, referenciaDe } from '../paginas';
import { conFragmentosCambiados, ejemploSinErrores, sinFragmento } from '../bloques';
import type { Diagnostico, Regla } from '../regla';
import { variablesAjenas, type VariableAjena } from '../sintaxis';

/**
 * Letras que un bloque ISO puede llevar según el manual (pág. 273): G funciones preparatorias,
 * cotas de los ejes (X..C), F avance, S velocidad del cabezal, T herramienta, D corrector y
 * M funciones auxiliares; la N de la etiqueta de bloque o número de repeticiones (pág. 246 y 248).
 * A ellas se suman las letras de los parámetros de cada código y de cada ciclo del dialecto
 * (I, J, K, R, Q, E, H, L…), que salen de sus tablas.
 */
const LETRAS_DEL_BLOQUE = ['G', 'M', 'N', 'F', 'S', 'T', 'D'];

const cacheLetras = new WeakMap<Dialecto, Set<string>>();
function letrasValidas(d: Dialecto): Set<string> {
  let s = cacheLetras.get(d);
  if (!s) {
    s = new Set(LETRAS_DEL_BLOQUE);
    for (const c of d.codigos.values()) for (const l of [...c.parametros.obligatorios, ...c.parametros.opcionales]) s.add(l);
    for (const c of d.ciclos.values()) for (const p of c.parametros) s.add(p.letra);
    cacheLetras.set(d, s);
  }
  return s;
}

/** Palabras sueltas de varias letras seguidas (WHILE, DO1…): el analizador las lee como letras sin valor. */
interface PalabraLarga { texto: string; colIni: number; colFin: number; palabras: Palabra[] }
function palabrasLargas(b: Bloque): PalabraLarga[] {
  const salida: PalabraLarga[] = [];
  const ps = b.palabras;
  let i = 0;
  while (i < ps.length) {
    let j = i;
    while (j + 1 < ps.length && ps[j].texto.length === 1 && ps[j + 1].rango.colIni === ps[j].rango.colFin) j++;
    if (j > i) {
      const ultima = ps[j];
      const digitos = /^[A-Z](\d+)$/.exec(ultima.texto)?.[1] ?? '';
      const palabras = ps.slice(i, j + 1);
      const texto = palabras.map((p) => p.letra).join('') + digitos;
      salida.push({ texto, colIni: ps[i].rango.colIni, colFin: ultima.rango.colIni + 1 + digitos.length, palabras });
    }
    i = j + 1;
  }
  return salida;
}

function diagnosticoVariable(b: Bloque, v: VariableAjena, d: Dialecto): Diagnostico {
  const prefijo = d.sintaxis.prefijoParametro ?? 'P';
  const sustituido = b.texto.replace(/#(\d+)/g, `${prefijo}$1`);
  const envuelto = d.sintaxis.delimitadorSentencia && new RegExp(`^${prefijo}\\d+\\s*=`).test(sustituido.trim())
    ? `${d.sintaxis.delimitadorSentencia.abre}${sustituido.trim()}${d.sintaxis.delimitadorSentencia.cierra}`
    : undefined;
  const ejemplo = [envuelto, sustituido].find((x) => x !== undefined && ejemploSinErrores(x, d));
  return {
    codigo: 'E002',
    gravedad: 'error',
    rango: { linea: b.linea, colIni: v.colIni, colFin: v.colFin },
    indiceBloque: b.indice,
    que: `La variable «${v.texto}» no existe en el ${manualDe(d)}: el símbolo # no se usa aquí.`,
    porque: `El símbolo # para escribir variables es de otros controles (por ejemplo Haas). En el ${manualDe(d)} los parámetros se escriben con la letra ${prefijo} y un número: ${prefijo}100 es un parámetro global y ${prefijo}0 a ${prefijo}25 son locales (${paginaDe(d, 'parametros')}). ` +
      'Además, una asignación se escribe entre paréntesis. Con # el CNC no reconoce el carácter y no puede leer el bloque.',
    como: `Cambia # por ${prefijo} en todas las variables (${v.texto.replace('#', prefijo)} en lugar de ${v.texto}) y escribe las asignaciones entre paréntesis.`,
    ...(ejemplo ? { ejemplo } : {}),
    referencia: referenciaDe(d, 'parametros'),
  };
}

function diagnosticoPalabraLarga(b: Bloque, p: PalabraLarga, d: Dialecto): Diagnostico {
  const esBucle = /^(WHILE|DO\d*|END\d*|THEN)$/.test(p.texto);
  return {
    codigo: 'E002',
    gravedad: 'error',
    rango: { linea: b.linea, colIni: p.colIni, colFin: p.colFin },
    indiceBloque: b.indice,
    que: `La palabra «${p.texto}» no existe en el ${manualDe(d)}.`,
    porque: `En un bloque, cada palabra es una sola letra seguida de su número (X10, F0.2…) o una palabra reservada del control (IF, GOTO, RPT…). «${p.texto}» no es ninguna de ellas, así que el CNC la lee como una fila de letras sueltas sin sentido.` +
      (esBucle ? ` WHILE, DO y END son de la programación con macros de otros controles; en el ${manualDe(d)} los saltos condicionales se hacen con IF … GOTO y las repeticiones con RPT (${paginaDe(d, 'saltos')}).` : ''),
    como: esBucle
      ? `Reescribe la repetición con las sentencias del ${manualDe(d)}: una etiqueta N, un salto GOTO (con IF si es condicional) o RPT para repetir un tramo.`
      : `Escribe una palabra válida (una letra y su número, o una palabra reservada del ${manualDe(d)}) o borra «${p.texto}».`,
    referencia: referenciaDe(d, esBucle ? 'saltos' : 'letras'),
  };
}

function diagnosticoLetra(b: Bloque, w: Palabra, d: Dialecto): Diagnostico {
  const sin = sinFragmento(b.texto, w.rango);
  let ejemplo: string | undefined = ejemploSinErrores(sin, d) ? sin : undefined;
  let extra = '';
  let como = `Mira las letras que admite el ${manualDe(d)} (${paginaDe(d, 'letras')}) y escribe la que corresponda a lo que quieres programar; si la palabra sobra, bórrala.`;
  let referencia = referenciaDe(d, 'letras');
  const numero = /^O\s*(\d+)$/.exec(w.texto)?.[1];
  if (w.letra === 'O' && numero && b.palabras.length === 1) {
    extra = ` La O se usa en otros controles (como Haas) para el número de programa. En el ${manualDe(d)} el programa empieza con una línea que comienza por %, que puede llevar un comentario de hasta 20 caracteres (${paginaDe(d, 'cabecera')}).`;
    como = `Borra esa línea. Si quieres darle nombre al programa, escribe en la primera línea % y su nombre (por ejemplo %${numero}).`;
    ejemplo = `%${numero}`;
    referencia = referenciaDe(d, 'cabecera');
  }
  return {
    codigo: 'E002',
    gravedad: 'error',
    rango: w.rango,
    indiceBloque: b.indice,
    que: `La letra «${w.letra}» (en «${w.texto}») no es una dirección válida en el ${manualDe(d)}.`,
    porque: `Cada palabra de un bloque empieza por una letra que dice qué es el número que sigue: G función preparatoria, X a C cotas de los ejes, F avance, S velocidad del cabezal, T herramienta, D corrector y M función auxiliar (${paginaDe(d, 'letras')}); además, N numera o etiqueta el bloque (${d.id === 'fagor-8055m' ? 'págs. 34 y 36' : 'págs. 246 y 248'}). ` +
      `La ${w.letra} no es ninguna de ellas, así que el control no sabría qué hacer con «${w.texto}».${extra}`,
    como,
    ...(ejemplo ? { ejemplo } : {}),
    referencia,
  };
}

/**
 * T o D con decimales (T1.1, D1.5): el 8055T define T4 y D4, números enteros de hasta cuatro
 * cifras (págs. 283-284; 8055M, pág. 73); T1.1 (herramienta 1, corrector 1) es de otros controles o apuntes.
 * Va en E002 porque la palabra es una dirección que existe, pero escrita en un formato que el
 * 8055T no define. Si T es la decimal y no hay D, el ejemplo reparte parte entera y decimal.
 */
function diagnosticosTD(b: Bloque, d: Dialecto): Diagnostico[] {
  const malas = b.palabras.filter((w) => (w.letra === 'T' || w.letra === 'D') && w.valor.tipo === 'numero' && !Number.isInteger(w.valor.valor));
  if (malas.length === 0) return [];
  const hayD = b.palabras.some((w) => w.letra === 'D');
  const cambios = malas.map((w) => {
    const [ent, dec = '0'] = w.texto.slice(1).split('.');
    const nuevo = w.letra === 'T' && !hayD ? `T${parseInt(ent, 10)} D${parseInt(dec, 10)}` : `${w.letra}${parseInt(ent, 10)}`;
    return { ...w.rango, nuevo };
  });
  const propuesto = conFragmentosCambiados(b.texto, cambios).trim();
  return malas.map((w) => ({
    codigo: 'E002',
    gravedad: 'error' as const,
    rango: w.rango,
    indiceBloque: b.indice,
    que: `«${w.texto}» no tiene el formato de ${w.letra} del ${manualDe(d)}: lleva decimales.`,
    porque: (d.id === 'fagor-8055m'
      ? 'En el 8055M la herramienta y el corrector se programan con T y D, en ese orden: son números enteros, como T6 D17 (pág. 73). '
      : 'En el torno 8055T la herramienta y el corrector se programan con T4 D4: son números enteros de hasta cuatro cifras, y se escriben en el mismo bloque, como T1 D1 (págs. 283-284 y ejemplo de la pág. 349). ') +
      `Escribir la herramienta y el corrector con un punto (T1.1) es de otros controles o de apuntes de otras máquinas: el manual del ${manualDe(d)} no define esa forma, así que el CNC no la leería como herramienta 1 con corrector 1.`,
    como: 'Escribe la herramienta y el corrector como dos números enteros: T con el número de herramienta y D con el del corrector. Los números del ejemplo son solo orientativos.',
    ...(ejemploSinErrores(propuesto, d) ? { ejemplo: propuesto } : {}),
    referencia: d.id === 'fagor-8055m' ? { manual: '8055M', pagina: 73, seccion: '5.6 Número de herramienta (T) y corrector (D)' } : { manual: '8055T', pagina: 283, seccion: '5.5.3 Número de herramienta (T)' },
  }));
}

export const E002: Regla = {
  codigo: 'E002',
  titulo: 'Dirección o palabra no válida en este control',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const d = ctx.dialecto;
    const validas = letrasValidas(d);
    const ds: Diagnostico[] = [];
    for (const b of ctx.programa.bloques) {
      for (const v of variablesAjenas(b, d)) ds.push(diagnosticoVariable(b, v, d));
      ds.push(...diagnosticosTD(b, d));
      const largas = palabrasLargas(b);
      for (const p of largas) ds.push(diagnosticoPalabraLarga(b, p, d));
      const enLargas = new Set(largas.flatMap((p) => p.palabras));
      for (const w of b.palabras) {
        if (!validas.has(w.letra) && !enLargas.has(w)) ds.push(diagnosticoLetra(b, w, d));
      }
    }
    return ds;
  },
};
