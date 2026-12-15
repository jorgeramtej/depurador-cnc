import type { Bloque, ErrorSintaxis } from '../../nucleo/ast';
import type { Dialecto } from '../../dialectos/esquema';
import { esFagor, manualDe, paginaDe, referenciaDe } from '../paginas';
import { contrasteDeSintaxis, palabraAjenaEnComentario } from '../contraste';
import { texto } from '../textos';
import { ejemploSinErrores, sinFragmento } from '../bloques';
import type { Diagnostico, Regla } from '../regla';
import { variablesAjenas } from '../sintaxis';

/** Primer bloque corregido que el analizador lee sin errores: lo sugerido, quitar el fragmento o cerrar el paréntesis. */
function ejemploDe(b: Bloque, e: ErrorSintaxis, d: Dialecto): string | undefined {
  const { colIni, colFin } = e.rango;
  const candidatos: string[] = [];
  if (e.sugerencia) candidatos.push(`${b.texto.slice(0, colIni)}${e.sugerencia}${b.texto.slice(colFin)}`.trim());
  if (e.mensaje.startsWith('Falta cerrar')) candidatos.push(`${b.texto.trimEnd()}${d.sintaxis.delimitadorSentencia?.cierra ?? ')'}`);
  candidatos.push(sinFragmento(b.texto, e.rango));
  return candidatos.find((c) => ejemploSinErrores(c, d));
}

/**
 * Haas: el manual no da el formato numérico ni dice qué hace el control con un fragmento que no encaja, así que
 * lo que no entiende el analizador es un aviso pendiente (D-057), con el contraste con el otro control si lo hay.
 */
function diagnosticarHaas(b: Bloque, e: ErrorSintaxis, d: Dialecto): Diagnostico {
  const fragmento = b.texto.slice(e.rango.colIni, e.rango.colFin).trim();
  const contraste = contrasteDeSintaxis(d, b.texto, e.rango);
  return {
    codigo: 'E003',
    gravedad: 'aviso',
    rango: e.rango,
    indiceBloque: b.indice,
    que: e.mensaje,
    porque: `El analizador se detuvo${fragmento ? ` en «${fragmento}»` : ''}: ${e.mensaje.replace(/\.$/, '')}. El manual de Haas describe cómo se escribe un programa (${paginaDe(d, 'cabecera')}) y las macros (${paginaDe(d, 'parametros')}), pero no dice qué hace el control con un fragmento que no encaja en esas formas. ${contraste} ${texto('pendiente')}`.replace(/\s+/g, ' ').trim(),
    como: e.sugerencia ? `Prueba con ${e.sugerencia}.` : 'Mira el punto que señala el mensaje y corrige o borra lo que sobra o lo que falta.',
    referencia: referenciaDe(d, 'cabecera'),
    pendiente: true,
    idDuda: 'D-057',
  };
}

function diagnosticar(b: Bloque, e: ErrorSintaxis, d: Dialecto): Diagnostico {
  if (!esFagor(d)) return diagnosticarHaas(b, e, d);
  const ejemplo = ejemploDe(b, e, d);
  const esComa = e.mensaje.startsWith('Coma decimal');
  const base = { codigo: 'E003', gravedad: 'error' as const, rango: e.rango, indiceBloque: b.indice, que: e.mensaje, referencia: referenciaDe(d, 'formatoNumerico') };
  if (esComa) {
    return {
      ...base,
      porque: `En España escribimos los decimales con coma (10,5), pero el CNC solo entiende el punto decimal: el formato numérico del ${manualDe(d)} usa las cifras y los signos «. + -» (${paginaDe(d, 'formatoNumerico')}). ` +
        'Con una coma, el CNC no lee 10,5 como un número, y el bloque no se puede interpretar.',
      como: `Cambia la coma por un punto en todos los números decimales${e.sugerencia ? `: escribe ${e.sugerencia}` : ''}.`,
      ...(ejemplo ? { ejemplo } : {}),
    };
  }
  if (e.mensaje.startsWith('Falta cerrar')) {
    return {
      ...base,
      porque: `Las sentencias de alto nivel, como una asignación o un IF, van entre paréntesis. Si falta el que cierra, el CNC no sabe dónde termina la sentencia y no puede leer el bloque (${paginaDe(d, 'sentencias')}).`,
      como: 'Añade el paréntesis que falta al final de la sentencia.',
      ...(ejemplo ? { ejemplo } : {}),
      referencia: referenciaDe(d, 'sentencias'),
    };
  }
  // Caso general: se dice qué encontró el analizador (el fragmento y su motivo) y cómo leer un bloque.
  const fragmento = b.texto.slice(e.rango.colIni, e.rango.colFin).trim();
  const encontrado = fragmento
    ? `El analizador se detuvo en «${fragmento}» (columna ${e.rango.colIni + 1}): ${e.mensaje.replace(/\.$/, '')}. `
    : `El analizador se detuvo en la columna ${e.rango.colIni + 1}: ${e.mensaje.replace(/\.$/, '')}. `;
  return {
    ...base,
    porque: `${encontrado}Cada bloque se compone de palabras: una letra seguida de un número (X10.5, F0.2…) o sentencias como IF o GOTO. El número solo admite cifras y los signos «. + -» (${paginaDe(d, 'formatoNumerico')}). ` +
      'Lo que no encaja con esa forma, el CNC no puede leerlo, y el bloque no se interpreta.' + (contrasteDeSintaxis(d, b.texto, e.rango) ? ` ${contrasteDeSintaxis(d, b.texto, e.rango)}` : ''),
    como: (e.sugerencia
      ? `Prueba con ${e.sugerencia}. `
      : 'Mira el punto que señala el mensaje y corrige o borra lo que sobra o lo que falta. ') +
      'Para revisar un bloque, léelo de izquierda a derecha y comprueba que cada trozo es una letra con su número (G01, X10.5, F100…), sin símbolos raros ni espacios dentro del número.',
    ...(ejemplo ? { ejemplo } : {}),
  };
}

export const E003: Regla = {
  codigo: 'E003',
  titulo: 'Error de sintaxis (incluida la coma decimal)',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    for (const b of ctx.programa.bloques) {
      // Las variables de otros controles (#100) son del E002: sus errores no se repiten aquí.
      const de002 = new Set(variablesAjenas(b, ctx.dialecto).flatMap((v) => v.errores));
      // Haas: un solo aviso por bloque, el del primer fragmento que no se entiende (los demás son consecuencia).
      const errores = b.errores.filter((e) => !de002.has(e));
      for (const e of esFagor(ctx.dialecto) ? errores : errores.slice(0, 1)) ds.push(diagnosticar(b, e, ctx.dialecto));
      // Haas: un comentario entre paréntesis que empieza como una sentencia de Fagor (RPT, CALL…) no se ejecuta.
      const ajena = !esFagor(ctx.dialecto) && b.comentario !== undefined ? palabraAjenaEnComentario(ctx.dialecto, b.comentario) : undefined;
      if (ajena) {
        const d = ctx.dialecto;
        ds.push({
          codigo: 'E003', gravedad: 'aviso', rango: { linea: b.linea, colIni: 0, colFin: Math.max(1, b.texto.length) }, indiceBloque: b.indice,
          que: `«${b.texto.trim()}» es un comentario en ${d.nombre}: no ejecuta ${ajena.palabra}.`,
          porque: `En ${d.nombre} lo que va entre paréntesis es un comentario (${paginaDe(d, 'comentario')}) y el control lo ignora. ${ajena.palabra} es una sentencia de ${ajena.control.nombre}, donde los paréntesis encierran sentencias (${manualDe(ajena.control)}, ${paginaDe(ajena.control, 'sentencias')}). ¿Has elegido la máquina correcta?`,
          como: `Si querías ${ajena.palabra}, usa las sentencias de ${d.nombre} (macros: ${paginaDe(d, 'saltos')}). Si es un comentario, déjalo como está.`,
          referencia: referenciaDe(d, 'comentario'),
        });
      }
    }
    return ds;
  },
};
