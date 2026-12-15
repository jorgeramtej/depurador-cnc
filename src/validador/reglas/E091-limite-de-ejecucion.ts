import type { Referencia } from '../../dialectos/esquema';
import { diagnosticosDeIncidencias, rangoDeIncidencia, type Regla } from '../regla';
import { esFagor, paginaDe, referenciaDe } from '../paginas';

const REF_SALTOS: Referencia = { manual: '8055T', pagina: 476, seccion: '12.4 Sentencias de control de flujo' };

/**
 * Límite de ejecución superado (posible bucle infinito): la incidencia `limiteEjecucion` del
 * intérprete. El intérprete la anota en el último paso ejecutado con el rango del bloque en el
 * que se detuvo: el diagnóstico va a ese bloque.
 */
export const E091: Regla = {
  codigo: 'E091',
  titulo: 'Límite de ejecución superado (posible bucle infinito)',
  gravedad: 'error',
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    return diagnosticosDeIncidencias(ctx, ['limiteEjecucion'], (inc, paso) => {
      const rango = rangoDeIncidencia(ctx, inc, paso);
      const bloque = ctx.programa.bloques.find((b) => b.linea === rango.linea);
      return {
        codigo: 'E091',
        gravedad: 'error',
        rango,
        indiceBloque: bloque?.indice ?? paso.indiceBloque,
        que: inc.detalle,
        porque: !esFagor(ctx.dialecto)
          ? `Para no quedarse colgada, esta herramienta deja de simular cuando ha ejecutado ese número de bloques. Casi siempre es un bucle sin salida: GOTO es una rama incondicional, que siempre va a un bloque concreto (${paginaDe(ctx.dialecto, 'saltos')}), así que un GOTO hacia atrás sin una condición IF que acabe dejando de saltar, o un WHILE cuya condición nunca deja de cumplirse (${paginaDe(ctx.dialecto, 'sentencias')}), repite la misma parte del programa sin fin. ` +
            'En la máquina, un programa así no terminaría nunca: repetiría esos bloques hasta que lo pares.'
          : 'Para no quedarse colgada, esta herramienta deja de simular cuando ha ejecutado ese número de bloques. Casi siempre es un bucle sin salida: GOTO salta siempre que se ejecuta (pág. 476), así que un GOTO hacia atrás sin una condición (IF) que acabe dejando de saltar repite la misma parte del programa sin fin. ' +
          'En la máquina, un programa así no terminaría nunca: repetiría esos bloques hasta que lo pares.',
        como: !esFagor(ctx.dialecto)
          ? 'Revisa los saltos hacia atrás: pon el GOTO dentro de un IF con una condición que deje de cumplirse (por ejemplo, un contador en una variable # que cambia en cada vuelta) o usa WHILE … DO … END con una condición que acabe siendo falsa.'
          : 'Revisa los saltos hacia atrás: pon el GOTO dentro de un IF con una condición que deje de cumplirse (por ejemplo, un contador en un parámetro P que cambia en cada vuelta) o usa RPT con un número fijo de repeticiones.',
        referencia: esFagor(ctx.dialecto) ? REF_SALTOS : referenciaDe(ctx.dialecto, 'saltos'),
      };
    });
  },
};
