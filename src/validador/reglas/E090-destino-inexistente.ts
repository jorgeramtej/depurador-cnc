import { esFagor, paginaDe, referenciaDe } from '../paginas';
import { diagnosticosDeIncidencias, rangoDeIncidencia, type Regla } from '../regla';

/**
 * Salto (GOTO, RPT) o llamada (CALL, PCALL) a un destino que no existe, o RET sin llamada: la
 * incidencia `destinoInexistente` del intérprete, que detiene la ejecución. Error como criterio
 * didáctico; el manual no dice qué mensaje da el CNC, solo a dónde salta cada sentencia.
 */
export const E090: Regla = {
  codigo: 'E090',
  titulo: 'Llamada a subrutina o salto a etiqueta inexistente',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    return diagnosticosDeIncidencias(ctx, ['destinoInexistente'], (inc, paso) => {
      const subrutina = /subrutina|RET/.test(inc.detalle);
      return {
        codigo: 'E090',
        gravedad: 'error',
        rango: rangoDeIncidencia(ctx, inc, paso),
        indiceBloque: paso.indiceBloque,
        que: inc.detalle,
        porque: !esFagor(ctx.dialecto)
          ? (subrutina
            ? `M97 y M98 llaman a una subrutina y M99 vuelve al bloque siguiente al de la llamada (${paginaDe(ctx.dialecto, 'subrutinas')}). Si la subrutina no existe, o hay un M99 sin llamada, no hay a dónde ir. `
            : `GOTO salta al bloque que lleva el número N indicado (${paginaDe(ctx.dialecto, 'saltos')}). Si ese número no está en el programa, el salto no tiene a dónde ir. `) +
            'El manual no dice qué alarma da el control en este caso, pero el programa no puede seguir como lo has escrito. Esta herramienta detiene la simulación en este bloque, así que el dibujo y el resto de comprobaciones quedan incompletos a partir de aquí.'
          : (subrutina
          ? `CALL y PCALL llaman a una subrutina definida en el programa con (SUB número), que termina con (RET); RET vuelve al bloque siguiente al de la llamada (${paginaDe(ctx.dialecto, 'subrutinas')}). Si la subrutina no está definida, o hay un RET sin llamada, no hay a dónde ir. `
          : `GOTO salta, dentro del mismo programa, al bloque que lleva la etiqueta N indicada, y RPT repite la parte del programa que hay entre dos etiquetas (${paginaDe(ctx.dialecto, 'saltos')}). Si la etiqueta no está en el programa, el salto no tiene a dónde ir. `) +
          'El manual no dice qué mensaje muestra el CNC en este caso, pero el programa no puede seguir como lo has escrito. Esta herramienta detiene la simulación en este bloque, así que el dibujo y el resto de comprobaciones quedan incompletos a partir de aquí.',
        como: !esFagor(ctx.dialecto) ? 'Comprueba el número de la etiqueta o de la subrutina: que exista en el programa y que esté escrito igual (por ejemplo, N22 y GOTO22).' : 'Comprueba el número de la etiqueta o de la subrutina: que exista en el programa y que esté escrito igual (por ejemplo, N22 y (GOTO N22), o (SUB 10) y (CALL 10)). En un RPT, la primera etiqueta debe ir antes que la segunda. Un RET solo cierra una subrutina a la que se ha llamado.',
        referencia: referenciaDe(ctx.dialecto, subrutina ? 'subrutinas' : 'saltos'),
      };
    });
  },
};
