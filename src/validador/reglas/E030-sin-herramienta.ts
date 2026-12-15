import { manualDe, paginaDe, referenciaDe } from '../paginas';
import { ejemploSinErrores } from '../bloques';
import { mecaniza, rangoDelBloque } from '../mecanizado';
import type { Diagnostico, Regla } from '../regla';

/**
 * Mecanizado (G01, G02, G03 o un ciclo que corta) sin que el programa haya seleccionado
 * ninguna herramienta con T. Se avisa una vez, en el primer bloque que corta: la herramienta
 * activa no se pierde hasta que se programa otra.
 */
export const E030: Regla = {
  codigo: 'E030',
  titulo: 'Mecanizado sin herramienta activa',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    let avisado = false;
    for (const paso of ctx.traza.pasos) {
      if (paso.despues.herramienta !== null) { avisado = false; continue; }
      if (avisado || !mecaniza(paso)) continue;
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      avisado = true;
      const propuesto = 'T1 D1';
      const fresa = ctx.dialecto.tipo === 'fresa';
      ds.push({
        codigo: 'E030',
        gravedad: 'error',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `El bloque «${b.texto.trim()}» mecaniza y el programa todavía no ha seleccionado ninguna herramienta con T.`,
        porque: (fresa
          ? `En el 8055M la herramienta se selecciona con la función T y su corrector con D (${paginaDe(ctx.dialecto, 'herramienta')}). Si no hay ninguna herramienta seleccionada, el CNC no aplica ni compensación longitudinal ni compensación radial (${paginaDe(ctx.dialecto, 'herramienta')}). `
          : `En el ${manualDe(ctx.dialecto)} la herramienta se selecciona con la función T (${paginaDe(ctx.dialecto, 'herramienta')}). Cada vez que se selecciona una, el CNC aplica automáticamente la compensación de longitud de su corrector, y si no hay ninguna herramienta activa, el CNC no aplica compensación longitudinal (${paginaDe(ctx.dialecto, 'corrector')}). `) +
          `Sin T, el CNC no sabe qué herramienta usas ni cuánto mide: las cotas de tu programa se referirían a un punto de ${fresa ? 'la nariz del cabezal' : 'la torreta'} sin sus dimensiones, y la pieza saldría con las cotas cambiadas o la herramienta podría chocar.`,
        como: fresa
          ? `Selecciona la herramienta con T, y su corrector con D, antes del primer movimiento de mecanizado (T y D, en ese orden, ${paginaDe(ctx.dialecto, 'herramienta')}). Los números del ejemplo son solo orientativos: usa los de tu almacén de herramientas.`
          : `Selecciona la herramienta con T, y su corrector con D, antes del primer movimiento de mecanizado (T4 D4, págs. 283-284). Los números del ejemplo son solo orientativos: usa los de tu torreta.`,
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: referenciaDe(ctx.dialecto, fresa ? 'herramienta' : 'corrector'),
      });
    }
    return ds;
  },
};
