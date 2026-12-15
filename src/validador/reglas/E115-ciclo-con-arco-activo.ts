import type { Referencia } from '../../dialectos/esquema';
import { codigosDelBloque, ejemploSinErrores, sinFragmento } from '../bloques';
import { rangoDelBloque } from '../mecanizado';
import type { Diagnostico, Regla } from '../regla';

const REF_DEFINICION: Referencia = { manual: '8055M', pagina: 144, seccion: '9.1 Definición de ciclo fijo' };

/** Movimientos no lineales: con ellos activos, o en el bloque, no se puede definir un ciclo (pág. 144). */
const ACTIVAS = ['G02', 'G03', 'G33', 'G34'];
const EN_EL_BLOQUE = ['G02', 'G03', 'G08', 'G09', 'G33', 'G34'];

/**
 * Ciclo fijo definido con G02, G03, G33 o G34 activas, o en un bloque que contiene G02, G03, G08, G09, G33 o G34.
 * El manual lo da como error del CNC (pág. 144): «el CNC visualizará el error correspondiente». Una vez
 * definido el ciclo, en los bloques siguientes sí pueden programarse G02, G03, G08 o G09, así que solo se
 * mira el bloque que define el ciclo. Un diagnóstico por bloque.
 */
export const E115: Regla = {
  codigo: 'E115',
  titulo: 'Ciclo fijo definido con G02, G03, G33 o G34 activas',
  gravedad: 'error',
  controles: ['fagor-8055m'],
  tipos: ['fresa'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    for (const paso of ctx.traza.pasos) {
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      const { codigos, ciclo } = codigosDelBloque(b, ctx.dialecto);
      if (!ciclo) continue;
      const enBloque = codigos.find((c) => EN_EL_BLOQUE.includes(c.nombre));
      const activa = paso.despues.movimiento;
      const heredada = !enBloque && activa !== null && ACTIVAS.includes(activa) ? activa : undefined;
      if (!enBloque && !heredada) continue;
      const causa = enBloque ? enBloque.nombre : heredada!;
      const texto = b.texto.trim();
      const quitado = enBloque ? sinFragmento(b.texto, enBloque.palabra.rango) : b.texto.trim();
      const propuesto = `G01 ${quitado}`.trim();
      ds.push({
        codigo: 'E115',
        gravedad: 'error',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: enBloque
          ? `El bloque «${texto}» define el ciclo ${ciclo.codigo} y lleva ${causa}, un movimiento no lineal.`
          : `El bloque «${texto}» define el ciclo ${ciclo.codigo} con ${causa} todavía activa.`,
        porque: 'No se puede definir un ciclo fijo en un bloque que contenga movimientos no lineales (G02, G03, G08, G09, G33 o G34), ni ejecutarlo estando activas G02, G03, G33 o G34: el CNC muestra el error correspondiente (pág. 144). ' +
          (enBloque ? '' : `${causa} es modal y sigue activa mientras no programes otro movimiento (G00 o G01). `) +
          'Una vez definido el ciclo, en los bloques que siguen sí puedes programar G02, G03, G08 o G09.',
        como: 'Programa G00 o G01 antes del ciclo, en el mismo bloque o en uno anterior, y deja los arcos para después de definirlo. El ejemplo añade G01 al bloque.',
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: REF_DEFINICION,
      });
    }
    return ds;
  },
};
