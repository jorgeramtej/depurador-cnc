import { codigosDelBloque, ejemploSinErrores } from '../bloques';
import { mecaniza, rangoDelBloque } from '../mecanizado';
import type { Diagnostico, Regla } from '../regla';

/**
 * Ciclo modal que sigue activo cuando el programa continúa mecanizando con un movimiento normal.
 *
 * Es una regla de los controles cuyos ciclos son modales (los marca la tabla de códigos: `modal: true` en el
 * grupo `ciclo`; la herramienta sigue el ciclo en `EstadoModal.ciclo` hasta G80). NO se aplica al 8055T: sus
 * ciclos fijos no son modales (sin marca M en la tabla de funciones G, pág. 275), así que `controles` no lo
 * incluye y, aunque se ejecutara, su estado `ciclo` es siempre null y nunca se dispara.
 *
 * Una vez por ciclo activado: se rearma cuando se anula (G80) y se vuelve a activar.
 */
export const E052: Regla = {
  codigo: 'E052',
  titulo: 'Ciclo modal no anulado antes de seguir mecanizando',
  gravedad: 'aviso',
  controles: ['fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    let avisado: string | null = null; // código del ciclo ya avisado en este tramo
    for (const paso of ctx.traza.pasos) {
      const activo = paso.antes.ciclo;
      if (paso.despues.ciclo === null) avisado = null;
      if (!activo || avisado === activo.codigo || !mecaniza(paso)) continue;
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      const { codigos } = codigosDelBloque(b, ctx.dialecto);
      // Un bloque que llama a un ciclo (o lo anula) no es «seguir mecanizando».
      if (codigos.some((c) => c.def?.grupoModal === 'ciclo')) continue;
      // Un bloque solo con cotas (sin G00, G01, G02 ni G03) dentro de la zona de influencia repite el ciclo en el punto nuevo:
      // es el uso normal de un ciclo modal (8055M, pág. 145: «G91 X10 N3»), no un movimiento de mecanizado normal.
      if (paso.segmentos.some((s) => s.deCiclo === activo.codigo) && !codigos.some((c) => c.def?.grupoModal === 'movimiento')) continue;
      const def = ctx.dialecto.codigos.get(activo.codigo);
      // G90, G92 y G94 (torno Haas) son del grupo 01: los anula cualquier otro código del grupo, no hace falta G80.
      if (!def?.modal || def.grupoModal !== 'ciclo') continue;
      avisado = activo.codigo;
      const propuesto = `G80\n${b.texto.trim()}`;
      ds.push({
        codigo: 'E052',
        gravedad: 'aviso',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `El bloque «${b.texto.trim()}» sigue mecanizando y el ciclo ${activo.codigo}${def.descripcion !== activo.codigo ? ` (${def.descripcion})` : ''} no se ha anulado.`,
        porque: `En este control los ciclos fijos son modales: ${activo.codigo} sigue activo hasta que lo anulas con G80 (según la tabla de códigos del control, que marca ${activo.codigo} como modal). ` +
          'Si pasas a mecanizar con movimientos normales sin anularlo, el ciclo puede seguir actuando donde no lo esperas.',
        como: 'Anula el ciclo con G80 en cuanto acabes de usarlo, antes de seguir con movimientos de mecanizado normales.',
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: def.referencia,
      });
    }
    return ds;
  },
};
