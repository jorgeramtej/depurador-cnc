import { esFagor, paginaDe, referenciaDe } from '../paginas';
import { texto } from '../textos';
import { codigosDelBloque, ejemploSinErrores } from '../bloques';
import { rangoDelBloque } from '../mecanizado';
import type { Regla } from '../regla';


/**
 * Sin fin de programa: la ejecución acaba (se sale por el último bloque) sin ejecutar un código
 * con `finPrograma` (M02 y M30: 8055T pág. 288, 8055M pág. 75). Solo si la traza está completa: si la
 * ejecución se detuvo antes (variable sin valor, bucle…), no se sabe cómo acabaría.
 *
 * Gravedad: error como criterio didáctico (todo programa termina con M30 o M02). El manual no
 * dice que el CNC dé un error sin ellos; el texto dice lo que no ocurre: el «reset general» y la
 * parada del cabezal de M02/M30 (pág. 288).
 */
export const E081: Regla = {
  codigo: 'E081',
  titulo: 'Sin fin de programa (M30 o M02)',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    if (!ctx.traza.completa || ctx.traza.pasos.length === 0) return [];
    for (const paso of ctx.traza.pasos) {
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (b && codigosDelBloque(b, ctx.dialecto).codigos.some((c) => c.def?.finPrograma)) return [];
    }
    const ultimo = [...ctx.programa.bloques].reverse().find((b) => b.palabras.length > 0 || b.sentencia !== undefined);
    if (!ultimo) return [];
    if (!esFagor(ctx.dialecto)) {
      // Haas: el manual da M30 como «fin del programa y reinicio», pero no dice qué hace el control si falta (D-057).
      const fines = [...ctx.dialecto.codigos.values()].filter((c) => c.finPrograma).map((c) => c.codigo);
      const lista = fines.join(' ni ');
      return [{
        codigo: 'E081',
        gravedad: 'aviso',
        rango: rangoDelBloque(ultimo),
        indiceBloque: ultimo.indice,
        que: `El programa se acaba sin ejecutar ${lista}: no tiene fin de programa.`,
        porque: `${fines.join(' y ')} terminan el programa (${paginaDe(ctx.dialecto, 'finPrograma')}). El manual no dice qué hace el control cuando el programa se acaba sin ellos. ${texto('pendiente')}`,
        como: 'Termina el programa con M30 en su propio bloque, después de retirar la herramienta.',
        ejemplo: 'M30',
        referencia: referenciaDe(ctx.dialecto, 'finPrograma'),
        pendiente: true,
        idDuda: 'D-057',
      }];
    }
    const propuesto = 'M30';
    const fin = paginaDe(ctx.dialecto, 'finPrograma');
    const m = ctx.dialecto.id === 'fagor-8055m';
    const g90 = m ? 'pág. 43' : 'pág. 254';
    const comp = m ? 'pág. 128' : 'pág. 338';
    return [{
      codigo: 'E081',
      gravedad: 'error',
      rango: rangoDelBloque(ultimo),
      indiceBloque: ultimo.indice,
      que: 'El programa se acaba sin ejecutar M30 ni M02: no tiene fin de programa.',
      porque: `M02 indica el final del programa y hace un «reset general» del CNC (lo pone en sus condiciones iniciales); además ejerce la función de M05, es decir, para el cabezal. M30 es igual, pero el CNC vuelve al primer bloque del programa (${fin}). ` +
        `Sin ninguno de los dos, ese final no ocurre: el cabezal no se para con él y las funciones que dejaste activas no vuelven a sus valores iniciales, porque el CNC solo las repone al encender, con M02 o M30, o con emergencia o reset (por ejemplo G90/G91, ${g90}, y la compensación de radio, ${comp}). ` +
        'El manual no dice que el CNC dé un error, pero un programa sin final es un programa incompleto.',
      como: 'Termina el programa con M30 (o M02) en su propio bloque, después de retirar la herramienta.',
      ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
      referencia: referenciaDe(ctx.dialecto, 'finPrograma'),
    }];
  },
};
