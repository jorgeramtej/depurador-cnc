import type { Bloque } from '../../nucleo/ast';
import type { Dialecto } from '../../dialectos/esquema';
import { paginaDe, referenciaDe } from '../paginas';
import { codigosDelBloque, conFragmentosCambiados, ejemploSinErrores } from '../bloques';
import type { Diagnostico, Regla } from '../regla';


/** Grupos modales de los traslados de origen (G54-G57 y los aditivos G58-G59). */
const GRUPOS_ORIGEN: ReadonlySet<string> = new Set(['origen', 'origenAditivo']);

/**
 * ¿El bloque cambia el origen? Sí si lleva un código de los grupos de traslado de origen, o un
 * código que es incompatible con ellos y lleva cotas (el G92 de preselección de cotas; G92 S solo
 * limita las rpm y no cuenta). Así se deduce de las tablas del dialecto y no de nombres de código.
 */
function cambiaElOrigen(b: Bloque, d: Dialecto): boolean {
  return codigosDelBloque(b, d).codigos.some((c) => {
    const def = c.def;
    if (!def) return false;
    if (def.grupoModal && GRUPOS_ORIGEN.has(def.grupoModal)) return true;
    const preseleccion = def.incompatibleCon?.some((otro) => {
      const g = d.codigos.get(otro)?.grupoModal;
      return g !== null && g !== undefined && GRUPOS_ORIGEN.has(g);
    });
    if (!preseleccion) return false;
    const cotas = def.parametros.opcionales.filter((l) => l !== 'S');
    return b.palabras.some((p) => cotas.includes(p.letra));
  });
}

const cambiaLaHerramienta = (b: Bloque): boolean => b.palabras.some((p) => p.letra === 'T');

interface Causa { que: 'herramienta' | 'origen'; linea: number }

/** Cambio que hace el bloque, si hace alguno (la herramienta tiene prioridad si hace los dos). */
function causaDelBloque(b: Bloque, d: Dialecto): Causa | undefined {
  if (cambiaLaHerramienta(b)) return { que: 'herramienta', linea: b.linea };
  if (cambiaElOrigen(b, d)) return { que: 'origen', linea: b.linea };
  return undefined;
}

export const E070: Regla = {
  codigo: 'E070',
  titulo: 'Mezcla peligrosa de absolutas e incrementales',
  gravedad: 'aviso',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    // Último cambio de herramienta u origen que aún no ha tenido su primer rápido, sin límite de bloques.
    let pendiente: Causa | undefined;
    for (const paso of ctx.traza.pasos) {
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      pendiente = causaDelBloque(b, ctx.dialecto) ?? pendiente;
      if (!pendiente || !paso.segmentos.some((s) => s.tipo === 'rapido')) continue;
      const causa = pendiente;
      pendiente = undefined; // el primer rápido tras el cambio lo consume, avise o no
      if (paso.despues.cotas !== 'incrementales') continue;
      const g91 = b.palabras.find((p) => p.letra === 'G' && p.valor.tipo === 'numero' && p.valor.valor === 91);
      const propuesto = g91
        ? conFragmentosCambiados(b.texto, [{ ...g91.rango, nuevo: 'G90' }]).trim()
        : `G90 ${b.texto.trim()}`;
      const cambio = causa.que === 'herramienta' ? `un cambio de herramienta (línea ${causa.linea})` : `un cambio de origen (línea ${causa.linea})`;
      ds.push({
        codigo: 'E070',
        gravedad: 'aviso',
        rango: { linea: b.linea, colIni: 0, colFin: Math.max(1, b.texto.length) },
        indiceBloque: b.indice,
        que: `Este movimiento rápido se hace en cotas incrementales (G91), justo después de ${cambio}.`,
        porque: `G91 es modal: se queda activa hasta que programes G90 (${paginaDe(ctx.dialecto, 'cotas')}). En incremental, las cotas son el camino a recorrer desde el punto donde está la herramienta en ese momento (${paginaDe(ctx.dialecto, 'cotas')}), no un punto de la pieza. ` +
          'Después de cambiar de herramienta o de origen se suele programar una aproximación a un punto fijo, que se escribe en absolutas. Con G91 todavía activa, el CNC suma esa cota a la posición actual y, además, en rápido: es fácil que la herramienta vaya a un sitio inesperado y choque.',
        como: causa.que === 'herramienta'
          ? 'Programa G90 antes del rápido que sigue al cambio de herramienta. Si de verdad quieres un movimiento incremental, hazlo a propósito: escribe G91 en ese mismo bloque y vuelve a G90 después.'
          : 'Programa G90 antes del rápido que sigue al cambio de origen. Si de verdad quieres un movimiento incremental, hazlo a propósito: escribe G91 en ese mismo bloque y vuelve a G90 después.',
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: referenciaDe(ctx.dialecto, 'cotas'),
      });
    }
    return ds;
  },
};
