import { esFagor, manualDe, paginaDe, referenciaDe } from '../paginas';
import { ejemploSinErrores } from '../bloques';
import { rangoDelBloque } from '../mecanizado';
import type { Regla } from '../regla';

/** Programa sin ningún comentario (consejo, una vez por programa, en la primera línea). */
export const E102: Regla = {
  codigo: 'E102',
  titulo: 'Programa sin comentarios',
  gravedad: 'consejo',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const bloques = ctx.programa.bloques;
    if (!bloques.some((b) => b.palabras.length > 0 || b.sentencia !== undefined)) return [];
    if (bloques.some((b) => b.comentario !== undefined && b.comentario.trim() !== '')) return [];
    const primero = bloques[0];
    const fresa = ctx.dialecto.tipo === 'fresa';
    const nombre = fresa ? 'PIEZA: PLACA CON TALADROS - PRACTICA 1' : 'PIEZA: EJE ESCALONADO - PRACTICA 1';
    const propuesto = esFagor(ctx.dialecto) ? `; ${nombre}` : `(${nombre})`;
    return [{
      codigo: 'E102',
      gravedad: 'consejo',
      rango: rangoDelBloque(primero),
      indiceBloque: primero.indice,
      que: 'Tu programa no tiene ningún comentario.',
      porque: (esFagor(ctx.dialecto)
        ? `En el ${manualDe(ctx.dialecto)} un comentario empieza por «;»: puede ir al final de un bloque, y una línea que empieza por «;» es entera un comentario y no se ejecuta (${paginaDe(ctx.dialecto, 'comentario')}). `
        : `En ${ctx.dialecto.nombre} los comentarios van entre paréntesis (${paginaDe(ctx.dialecto, 'comentario')}). `) +
        'Un programa sin comentarios es difícil de revisar: ni tu profesor ni tú dentro de un mes sabréis de un vistazo qué pieza es, qué herramienta se usa en cada parte o qué es desbaste y qué acabado.',
      como: `Añade al principio una línea con el nombre de la pieza y comenta al menos los cambios de herramienta y cada operación ${fresa ? '(planeado, contorneado, taladrados…)' : '(refrentado, cilindrado, ciclos…)'}. El texto del ejemplo es solo una muestra.`,
      ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
      referencia: referenciaDe(ctx.dialecto, 'comentario'),
    }];
  },
};
