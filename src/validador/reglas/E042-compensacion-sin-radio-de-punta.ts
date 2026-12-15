import type { Referencia } from '../../dialectos/esquema';
import { ejemploSinErrores } from '../bloques';
import { rangoDelBloque } from '../mecanizado';
import type { Diagnostico, Regla } from '../regla';

/** Tabla de correctores (pág. 335): radio R y factor de forma F. */
const REF_TABLA: Referencia = { manual: '8055T', pagina: 335, seccion: '8. Compensación de herramientas' };

/**
 * Compensación de radio activa con una herramienta de la tabla del alumno a la que le falta el radio de punta
 * (R) o la orientación de la punta (factor de forma F). El manual dice que con G41/G42 «el CNC tiene en cuenta
 * el factor de forma F y aplica como valor de compensación de radio el valor R del corrector seleccionado» y que
 * esos valores deben estar en la tabla antes de mecanizar (págs. 335 y 338).
 *
 * Solo si `ctx.herramientas` no está vacío (si el alumno no ha descrito su tabla no hay nada que comprobar) y la
 * herramienta activa está en ella (si no está, es asunto de E032). Una vez por herramienta: la tabla no cambia
 * durante el programa.
 */
export const E042: Regla = {
  codigo: 'E042',
  titulo: 'Compensación de punta sin radio u orientación en la tabla',
  gravedad: 'aviso',
  controles: ['fagor-8055t'],
  tipos: ['torno'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    if (ctx.herramientas.length === 0) return ds;
    const avisadas = new Set<number>();
    for (const paso of ctx.traza.pasos) {
      const t = paso.despues.herramienta;
      if (paso.despues.compRadio === 'ninguna' || t === null || avisadas.has(t)) continue;
      const h = ctx.herramientas.find((x) => x.numero === t);
      if (!h) continue;
      const sinRadio = h.radioPunta === undefined || h.radioPunta <= 0;
      const sinOrientacion = h.orientacion === undefined;
      if (!sinRadio && !sinOrientacion) continue;
      avisadas.add(t);
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      const g = paso.despues.compRadio === 'izquierda' ? 'G41' : 'G42';
      const n = paso.despues.corrector ?? t;
      const faltan = [...(sinRadio ? ['el radio de punta (R)'] : []), ...(sinOrientacion ? ['la orientación de la punta (factor de forma F)'] : [])].join(sinRadio && sinOrientacion ? ' ni ' : '');
      const asignaciones = [...(sinRadio ? [`TOR${n}=0.4`] : []), ...(sinOrientacion ? [`TOF${n}=3`] : [])].join(',');
      const propuesto = `(${asignaciones})`;
      ds.push({
        codigo: 'E042',
        gravedad: 'aviso',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `Con ${g} activa, la herramienta T${t} de tu tabla no tiene ${sinRadio && sinOrientacion ? 'ni ' : ''}${faltan}.`,
        porque: `Con la compensación de radio (G41 o G42), el CNC tiene en cuenta el factor de forma F y aplica como valor de compensación el radio R del corrector seleccionado (pág. 335). ` +
          `Esos valores deben estar en la tabla de correctores antes de empezar a mecanizar, o cargarse al comienzo del programa con las variables TOF y TOR (pág. 338). ` +
          `Si faltan, el CNC no puede compensar bien la punta y la pieza saldría con las cotas cambiadas, sobre todo en chaflanes y arcos.`,
        como: 'Completa la tabla de herramientas con el radio de la plaquita y la orientación de la punta, o asígnalos al principio del programa. Los valores del ejemplo son solo orientativos: usa los de tu plaquita.',
        ...(propuesto && ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: REF_TABLA,
      });
    }
    return ds;
  },
};
