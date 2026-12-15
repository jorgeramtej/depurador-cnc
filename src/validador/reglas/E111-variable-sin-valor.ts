import { esFagor, manualDe, paginaDe, referenciaDe } from '../paginas';
import type { Dialecto } from '../../dialectos/esquema';
import { ejemploSinErrores } from '../bloques';
import { diagnosticosDeIncidencias, rangoDeIncidencia, type Regla } from '../regla';

/**
 * Valor que la herramienta no puede calcular (variable sin valor, división por cero…):
 * la ejecución se detiene en ese bloque y no se inventan posiciones. Es un aviso de la
 * herramienta, no de la máquina: por eso es `aviso` y no `error`.
 */
/** `#10100` → `#100`, según los alias de la sintaxis del dialecto. */
function quitarAlias(d: Dialecto, nombre: string): string {
  const n = /^#(\d+)$/.exec(nombre)?.[1];
  if (!n) return nombre;
  const a = d.sintaxis.macros?.alias?.find((x) => Number(n) - x.suma >= x.desde && Number(n) - x.suma <= x.hasta);
  return a ? `#${Number(n) - a.suma}` : nombre;
}

export const E111: Regla = {
  codigo: 'E111',
  titulo: 'Variable sin valor conocido: la trayectoria se corta',
  gravedad: 'aviso',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    return diagnosticosDeIncidencias(ctx, ['variableDesconocida', 'valorNoEvaluable'], (inc, paso) => {
      const sinValor = inc.tipo === 'variableDesconocida';
      const nombre = inc.nombre;
      // El nombre interno de las variables Haas lleva el desplazamiento de los alias (#100 es #10100): se vuelve a escribir como el alumno.
      const original = nombre && !esFagor(ctx.dialecto) ? quitarAlias(ctx.dialecto, nombre) : nombre;
      const propuesto = sinValor && original ? (esFagor(ctx.dialecto) ? `(${nombre}=10)` : `${original}=10`) : undefined;
      return {
        codigo: 'E111',
        gravedad: 'aviso',
        rango: rangoDeIncidencia(ctx, inc, paso),
        indiceBloque: paso.indiceBloque,
        que: inc.detalle,
        porque: (sinValor
          ? `Los parámetros del ${manualDe(ctx.dialecto)} se escriben con ${esFagor(ctx.dialecto) ? 'la letra P' : 'el signo #'} y un número (${paginaDe(ctx.dialecto, 'parametros')}). Para dibujar la trayectoria, esta herramienta necesita conocer el valor de cada parámetro que usa tu programa, y este no tiene ninguno asignado antes de usarse. `
          : 'Para dibujar la trayectoria, esta herramienta necesita poder calcular cada valor de tu programa, y este no se puede calcular (por ejemplo, una división por cero o una función fuera de su dominio). ') +
          'No inventa valores: se detiene en este bloque, así que el dibujo y el resto de comprobaciones quedan incompletos a partir de aquí. En la máquina real es posible que el parámetro tenga un valor guardado, pero un programa no debería depender de eso.',
        como: sinValor
          ? 'Asigna un valor al parámetro antes de usarlo, por ejemplo en una línea anterior del programa, o corrige el nombre si es una errata.'
          : 'Revisa la operación de ese bloque y los valores de los parámetros que intervienen, para que siempre se pueda calcular.',
        ...(propuesto && ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: referenciaDe(ctx.dialecto, 'parametros'),
      };
    });
  },
};
