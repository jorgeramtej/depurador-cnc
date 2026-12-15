import { codigosDelBloque, ejemploSinErrores } from '../bloques';
import { cabeceraDe } from '../cabecera-seguridad';
import { rangoDelBloque } from '../mecanizado';
import { primerMovimiento } from '../recorrido';
import type { Regla } from '../regla';

/**
 * Sin cabecera de seguridad (consejo, una vez por programa). Mira qué elementos de
 * la cabecera del dialecto (lista sacada del manual, con su página; documentada en docs/REGLAS.md para
 * el profesor) no se han programado antes del primer movimiento o en su mismo bloque. No repite
 * los que avisa otra regla (origen de pieza: E080; límite de rpm con G96: E022). Va en la primera
 * línea del programa, donde se escribe la cabecera.
 */
export const E100: Regla = {
  codigo: 'E100',
  titulo: 'Sin cabecera de seguridad (estado modal al inicio)',
  gravedad: 'consejo',
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const i = primerMovimiento(ctx);
    if (i < 0) return [];
    const presentes = new Set<string>();
    for (const paso of ctx.traza.pasos.slice(0, i + 1)) {
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (b) for (const c of codigosDelBloque(b, ctx.dialecto).codigos) presentes.add(c.nombre);
    }
    const faltan = cabeceraDe(ctx.dialecto).filter((e) => !e.avisaOtraRegla && e.cuando === 'siempre' && !e.codigos.some((c) => presentes.has(c)));
    if (faltan.length === 0) return [];
    const primero = ctx.programa.bloques[0];
    const bloqueMov = ctx.programa.bloques[ctx.traza.pasos[i].indiceBloque];
    if (!primero || !bloqueMov) return [];
    const propuesto = `${faltan.map((e) => e.propuesto).join(' ')} ; cabecera de seguridad`;
    const explicacion = faltan.map((e) => `${e.nombre}: ${e.siFalta}` + (e.porDefectoFijo
      ? '; el CNC ya empieza así, pero escribirlo deja el programa seguro sea lo que sea lo que se ejecutó antes.'
      : '; depende de cómo esté configurada la máquina.')).join(' ');
    const faltaAvance = faltan.some((e) => e.id === 'tipoAvance');
    return [{
      codigo: 'E100',
      gravedad: 'consejo',
      rango: rangoDelBloque(primero),
      indiceBloque: primero.indice,
      que: `Antes del primer movimiento (línea ${bloqueMov.linea}) tu programa no fija: ${faltan.map((e) => e.nombre).join('; ')}.`,
      porque: 'Una cabecera de seguridad deja claro, al principio del programa, en qué modo trabaja el CNC. El manual no obliga a escribirla, pero dice qué hace el CNC con lo que no fijes. ' +
        `${explicacion} ` +
        'Si tu programa supone un modo y la máquina está en otro, las cotas o los avances no significan lo que crees. En clase no se usa una cabecera concreta: esta lista mínima se ha sacado del manual y tu profesor la puede revisar en docs/REGLAS.md.',
      como: 'Escribe al principio del programa, antes de mover la herramienta, un bloque con lo que falta.' +
        (faltaAvance ? ' En el ejemplo, G95 es avance en mm por vuelta; si das el avance F en mm por minuto, pon G94.' : ''),
      ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
      referencia: faltan[0].referencia,
    }];
  },
};
