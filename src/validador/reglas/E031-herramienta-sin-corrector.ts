import type { Palabra } from '../../nucleo/ast';
import { paginaDe, referenciaDe } from '../paginas';
import { codigosDelBloque, conFragmentosCambiados, ejemploSinErrores } from '../bloques';
import { rangoDelBloque } from '../mecanizado';
import type { Diagnostico, Regla } from '../regla';

const numeroDe = (p: Palabra): number | null => (p.valor.tipo === 'numero' ? p.valor.valor : null);

/**
 * Herramienta seleccionada con D0 explícito: el corrector vacío.
 *
 * En el 8055T se programa T4 D4 (págs. 283-284). T sola es correcta: el CNC toma el corrector
 * indicado para esa herramienta en la tabla de herramientas (pág. 284), así que no se avisa.
 * D0 es el corrector con todo a cero (X=0, Z=0, F=0, R=0, I=0, K=0; págs. 284 y 335).
 * `Herramienta` (tabla del alumno) no tiene campo de corrector, así que no se puede comprobar
 * que la herramienta tenga uno en la tabla.
 * Una vez por herramienta; se rearma si esa herramienta se selecciona con otro D y luego otra vez con D0.
 */
export const E031: Regla = {
  codigo: 'E031',
  titulo: 'Herramienta sin corrector',
  gravedad: 'aviso',
  controles: ['fagor-8055t', 'fagor-8055m'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    const avisadas = new Set<number>();
    for (const paso of ctx.traza.pasos) {
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b || codigosDelBloque(b, ctx.dialecto).ciclo) continue;
      const t = b.palabras.find((p) => p.letra === 'T');
      const herramienta = paso.despues.herramienta;
      if (!t || herramienta === null) continue;
      const d = b.palabras.find((p) => p.letra === 'D');
      if (!d || numeroDe(d) !== 0) { if (d) avisadas.delete(herramienta); continue; }
      if (avisadas.has(herramienta)) continue;
      avisadas.add(herramienta);
      const propuesto = conFragmentosCambiados(b.texto, [{ ...d.rango, nuevo: `D${herramienta}` }]).trim();
      ds.push({
        codigo: 'E031',
        gravedad: 'aviso',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `El bloque «${b.texto.trim()}» selecciona la herramienta T${herramienta} con D0, que es un corrector vacío.`,
        porque: ctx.dialecto.tipo === 'fresa'
          ? `D0 es el corrector que el CNC asume cuando no se selecciona ninguno: R0, L0, I0 y K0 (${paginaDe(ctx.dialecto, 'correctorVacio')}); con D0 no se aplica compensación longitudinal ni radial (${paginaDe(ctx.dialecto, 'corrector')}). La herramienta se trataría como si no tuviera longitud ni radio, y las cotas de la pieza saldrían mal.`
          : 'D0 es el corrector que el CNC aplica cuando no hay ninguno definido: X=0, Z=0, F=0, R=0, I=0 y K=0 (págs. 284 y 335). La herramienta se trataría como si no tuviera longitud ni radio de punta, y las cotas de la pieza saldrían mal.',
        como: `Usa un corrector que tenga las dimensiones de la herramienta cargadas en la tabla de correctores (${ctx.dialecto.tipo === 'fresa' ? 'T y D' : 'T4 D4'}, ${paginaDe(ctx.dialecto, 'corrector')}), o programa solo T para que el CNC tome el corrector de la tabla de herramientas. El número de D del ejemplo es solo orientativo.`,
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: referenciaDe(ctx.dialecto, 'corrector'),
      });
    }
    return ds;
  },
};
