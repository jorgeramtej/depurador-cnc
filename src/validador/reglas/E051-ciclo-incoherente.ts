import type { DefCiclo } from '../../dialectos/esquema';
import { codigosDelBloque, conFragmentosCambiados, ejemploSinErrores } from '../bloques';
import { diagnosticosDeIncidencias, rangoDeIncidencia, type Regla } from '../regla';

/** Números de página que cita un texto: «pág. 352», «págs. 358, 366 y 375», «págs. 352-353». */
function paginasCitadas(texto: string): Set<number> {
  const r = new Set<number>();
  for (const m of texto.matchAll(/págs?\.\s*([\d\s,\-y]+)/g)) {
    for (const n of m[1].matchAll(/\d+/g)) r.add(Number(n[0]));
  }
  return r;
}

const palabras = (t: string): Set<string> => new Set(t.toLowerCase().replace(/[^a-záéíóúñ0-9 ]/g, ' ').split(/\s+/).filter((w) => w.length > 2));

/** ¿Dicen casi lo mismo? (Para no repetir la regla de coherencia cuando ya está en el detalle del intérprete.) */
function parecidos(a: string, b: string): boolean {
  const pa = palabras(a);
  const pb = palabras(b);
  const comunes = [...pa].filter((w) => pb.has(w)).length;
  return comunes / Math.max(1, Math.min(pa.size, pb.size)) >= 0.6;
}

/**
 * Regla de la tabla del ciclo (`reglasCoherencia`) que habla de lo mismo que el detalle del intérprete: la que
 * cita alguna de sus páginas. Es solo texto (no hay condiciones que se puedan evaluar): el intérprete es quien
 * detecta el problema (incidencia `cicloInvalido`) y la tabla aporta el criterio del manual. Si ya dicen lo
 * mismo, no se repite.
 */
function reglaRelacionada(ciclo: DefCiclo, detalle: string): string | undefined {
  const paginas = paginasCitadas(detalle);
  const r = ciclo.reglasCoherencia.find((x) => [...paginasCitadas(x.descripcion)].some((p) => paginas.has(p)) && !parecidos(x.descripcion, detalle));
  return r?.descripcion;
}

/**
 * Ciclo fijo cuyos parámetros o posición de partida son de los que, según el manual, hacen que el CNC dé error
 * (incidencia `cicloInvalido` del intérprete: no se expande ni se mueve). Un solo diagnóstico por bloque e
 * incidencia, también si el bloque se ejecuta en un bucle.
 */
export const E051: Regla = {
  codigo: 'E051',
  titulo: 'Parámetros de ciclo incoherentes',
  gravedad: 'error',
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    return diagnosticosDeIncidencias(ctx, ['cicloInvalido'], (inc, paso) => {
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) return null;
      const ciclo = codigosDelBloque(b, ctx.dialecto).ciclo;
      const detalle = inc.detalle.trim();
      const extra = ciclo ? reglaRelacionada(ciclo, detalle) : undefined;
      // «G83: la profundidad I no puede valer 0; el CNC da error (pág. 384).» → ejemplo con otro valor.
      const cero = /\b([A-Z]) no puede valer 0\b/.exec(detalle)?.[1];
      const palabra = cero ? b.palabras.find((p) => p.letra === cero) : undefined;
      const propuesto = palabra ? conFragmentosCambiados(b.texto, [{ ...palabra.rango, nuevo: `${cero}1` }]).trim() : undefined;
      return {
        codigo: 'E051',
        gravedad: 'error',
        rango: rangoDeIncidencia(ctx, inc, paso),
        indiceBloque: paso.indiceBloque,
        que: `El bloque «${b.texto.trim()}» llama ${ciclo ? `al ciclo ${ciclo.codigo} (${ciclo.nombre})` : 'a un ciclo fijo'} con parámetros incoherentes.`,
        porque: `${detalle}${/[.)]$/.test(detalle) ? '' : '.'}${extra ? ` El manual lo recoge así para este ciclo: ${extra}` : ''} El ciclo no se ejecuta y la herramienta no lo dibuja.`,
        como: 'Corrige el parámetro o la posición de partida que indica el texto de arriba antes de llamar al ciclo. ' +
          (propuesto ? 'El valor del ejemplo es solo orientativo: calcula el de tu pieza.' : 'Revisa también los parámetros que se relacionan con él en la descripción del ciclo.'),
        ...(propuesto && ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        ...(ciclo ? { referencia: ciclo.referencia } : {}),
      };
    });
  },
};
