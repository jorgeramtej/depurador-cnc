import { codigosDelBloque, ejemploSinErrores } from '../bloques';
import type { Bloque } from '../../nucleo/ast';
import { diagnosticosDeIncidencias, rangoDeIncidencia, type ContextoValidacion, type Regla } from '../regla';
import { resumenDeDuda } from '../dudas';
import { esFagor, paginaDe } from '../paginas';
import { contrasteDeCodigo } from '../contraste';
import { texto } from '../textos';
import { obligatoriosQueFaltan } from '../../nucleo/ciclos-tipos';

const quitarPunto = (s: string): string => s.replace(/\.+\s*$/, '');

/** Torno Haas: G71 o G72 sin P ni Q, con R, seguido de otro bloque del mismo ciclo con P y Q (pág. 393, D-045). */
function primeroDeDosBloques(ctx: ContextoValidacion, b: Bloque, codigo: string, escritas: Set<string>): boolean {
  if (ctx.dialecto.id !== 'haas-torno' || (codigo !== 'G71' && codigo !== 'G72')) return false;
  if (escritas.has('P') || escritas.has('Q') || !escritas.has('R')) return false;
  const siguiente = ctx.programa.bloques.slice(b.indice + 1).find((x) => x.palabras.length > 0);
  if (!siguiente || codigosDelBloque(siguiente, ctx.dialecto).ciclo?.codigo !== codigo) return false;
  const letras = new Set(siguiente.palabras.map((w) => w.letra));
  return letras.has('P') && letras.has('Q');
}

/** El ciclo es del grupo de movimiento (G90, G92 y G94 del torno Haas): lo cambia otro código del grupo 01, no G80 (D-061). */
const esDeMovimiento = (ctx: ContextoValidacion, codigo: string): boolean => ctx.dialecto.codigos.get(codigo)?.grupoModal === 'movimiento';

/**
 * Torno Haas: G90 y G92 sin ninguna cota son casi siempre la costumbre de otro control (cotas absolutas y límite de
 * rpm en Fagor). Completar el ciclo no arreglaría nada: se dice cómo se escribe aquí lo que se quería hacer.
 */
function intencionAjena(ctx: ContextoValidacion, b: Bloque, codigo: string, escritas: Set<string>): { como: string; ejemplo?: string } | null {
  if (ctx.dialecto.id !== 'haas-torno' || ['X', 'Z', 'U', 'W'].some((l) => escritas.has(l))) return null;
  if (codigo === 'G90') {
    return { como: 'Si querías cotas absolutas, quita G90: en este control X y Z ya son absolutas, y U y W incrementales (pág. 219). Si querías el ciclo de torneado, añade X, Z y F.' };
  }
  const s = b.palabras.find((p) => p.letra === 'S');
  if (codigo === 'G92' && s) {
    return { como: 'Si querías limitar las rpm del husillo, en este control se escribe con G50 S (pág. 383). Si querías el ciclo de roscado, añade X, Z y F (el paso).', ejemplo: `G50 ${s.texto.trim()}` };
  }
  return null;
}

/**
 * Ciclo fijo al que le faltan parámetros obligatorios (incidencia `cicloIncompleto` del intérprete: el ciclo
 * no se ejecuta). Los parámetros que faltan se calculan con la tabla del ciclo (letra, significado y si es
 * obligatorio) y las letras escritas en el bloque, que son las que el intérprete mira. El texto de cada
 * control cita su propio manual: en el 8055T los ciclos no son modales (tabla de G, págs. 274-275); en el
 * 8055M el ciclo queda activo hasta G80 (pág. 145).
 *
 * Si el ciclo está pendiente de una duda (G88: D-009, G87: D-010) la incidencia lleva `idDuda`: el diagnóstico
 * es `pendiente` y el marco lo deja como mucho en aviso.
 */
export const E050: Regla = {
  codigo: 'E050',
  titulo: 'Ciclo fijo con parámetros obligatorios ausentes',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    return diagnosticosDeIncidencias(ctx, ['cicloIncompleto'], (inc, paso) => {
      const b = ctx.programa.bloques[paso.indiceBloque];
      const ciclo = b ? codigosDelBloque(b, ctx.dialecto).ciclo : undefined;
      if (!b || !ciclo) return null;
      const escritas = new Set(b.palabras.map((p) => p.letra));
      // U y W (torno Haas) valen por X y Z: los ciclos G90, G92 y G94 los aceptan como alternativas (págs. 418-422).
      const faltan = obligatoriosQueFaltan(ciclo, escritas, ctx.dialecto.interprete.cotasIncrementales?.letras, paso.antes.avance !== null);
      if (faltan.length === 0) return null;
      if (primeroDeDosBloques(ctx, b, ciclo.codigo, escritas)) {
        return {
          codigo: 'E050',
          gravedad: 'aviso',
          rango: rangoDeIncidencia(ctx, inc, paso),
          indiceBloque: paso.indiceBloque,
          que: `«${b.texto.trim()}» es el primer bloque de un ${ciclo.codigo} escrito en dos bloques, una forma que la herramienta no simula.`,
          porque: (ciclo.codigo === 'G72'
            ? 'El manual recoge el G72 en dos bloques: el primero lleva W (profundidad de pasada) y R (retirada), y el segundo, P, Q y las demás letras (pág. 393). '
            : 'El manual solo detalla el G71 de un bloque, aunque da a entender que existe otra forma de dos: dice que D se usa «cuando se utiliza la notación G71 de un solo bloque» (pág. 391). ') +
            `La herramienta no tiene en cuenta los datos de este bloque: dibuja el siguiente con la profundidad de pasada del ajuste 286 (pág. 534) (D-045 en docs/DUDAS.md). ${texto('pendiente')}`,
          como: `Si quieres ver aquí las pasadas con tu profundidad, escribe el ciclo en un solo bloque, con D en el bloque que lleva P y Q. Si tu máquina acepta los dos bloques, puedes dejarlo como está.`,
          referencia: ciclo.referencia,
          pendiente: true,
          idDuda: 'D-045',
        };
      }
      const lista = faltan.map((p) => p.letra).join(', ');
      const significados = faltan.map((p) => `${p.letra}: ${quitarPunto(p.significado)}`).join('. ');
      const propuesto = `${b.texto.trim()} ${faltan.map((p) => `${p.letra}1`).join(' ')}`;
      const duda = inc.idDuda;
      const modalidad = !esFagor(ctx.dialecto)
        ? (ciclo.modal && ciclo.referenciaModal ? `el ciclo es modal y sigue activo hasta ${esDeMovimiento(ctx, ciclo.codigo) ? 'otro código del grupo 01' : 'G80'}, pág. ${ciclo.referenciaModal.pagina}` : `el manual lo describe en ${paginaDe(ctx.dialecto, 'tablaG')}`)
        : ctx.dialecto.id === 'fagor-8055m'
        ? `en el 8055M el ciclo queda activo en los bloques siguientes hasta G80, pág. 145`
        : `los ciclos no son modales (${paginaDe(ctx.dialecto, 'tablaG')})`;
      const una = faltan.length === 1;
      const otraIdea = intencionAjena(ctx, b, ciclo.codigo, escritas);
      return {
        codigo: 'E050',
        gravedad: 'error',
        rango: rangoDeIncidencia(ctx, inc, paso),
        indiceBloque: paso.indiceBloque,
        que: `Al ciclo ${ciclo.codigo} (${ciclo.nombre}) de «${b.texto.trim()}» le ${una ? 'falta el parámetro obligatorio' : 'faltan los parámetros obligatorios'} ${lista}.`,
        porque: `Un ciclo fijo necesita todos sus parámetros obligatorios en el mismo bloque que lo llama (págs. ${ciclo.referencia.pagina} y siguientes; ${modalidad}). ` +
          `Qué significa lo que falta: ${significados}. Sin ${una ? 'él' : 'ellos'}, el ciclo no se ejecuta y la herramienta no dibuja nada de ese ciclo.` +
          (duda ? ` Que ${lista} sea obligatorio es la lectura del manual que se sigue aquí, pero ${resumenDeDuda(duda)} (${duda} en docs/DUDAS.md).` : '') +
          // Un ciclo sin sus datos puede ser un código de otro control (`G71` de milímetros en Fagor).
          (!esFagor(ctx.dialecto) && !duda && contrasteDeCodigo(ctx.dialecto, ciclo.codigo) ? ` ${contrasteDeCodigo(ctx.dialecto, ciclo.codigo)}` : ''),
        como: otraIdea ? otraIdea.como : `Añade al bloque ${una ? 'el parámetro que falta' : 'los parámetros que faltan'} con su valor. ${una ? 'El valor del ejemplo es solo orientativo' : 'Los valores del ejemplo son solo orientativos'}: calcula los de tu pieza.`,
        ...(otraIdea ? (otraIdea.ejemplo ? { ejemplo: otraIdea.ejemplo } : {}) : ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: ciclo.referencia,
        ...(duda ? { pendiente: true, idDuda: duda } : {}),
      };
    });
  },
};
