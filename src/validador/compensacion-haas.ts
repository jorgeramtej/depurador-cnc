import type { Referencia } from '../dialectos/esquema';
import { codigosDelBloque, ejemploSinErrores } from './bloques';
import { bloqueConTramoRecto, compensacionEscrita, esArco } from './compensacion';
import { rangoDelBloque } from './mecanizado';
import type { ContextoValidacion, Diagnostico } from './regla';

/**
 * Compensación de la herramienta de corte de la fresa Haas (manual HAAS-FRESA, apartado 5.33, pág. 252):
 * «Si se finaliza un programa con la compensación de la herramienta de corte activada, se generará una alarma.
 * Además, no puede activar ni desactivar la compensación de la herramienta de corte durante un movimiento circular
 * (G02 o G03); de lo contrario, se generará una alarma.» Lo repiten la pág. 249 (no se puede acabar un programa con
 * compensación), la 256 (punto 4) y la 362 (hace falta un movimiento lineal en X o en Y para entrar y salir).
 *
 * Son alarmas del control, así que son errores. Lo que el manual no dice (activar la compensación sin movimiento XY)
 * no se avisa: la pág. 252 solo dice que no tiene efecto hasta el siguiente movimiento X o Y.
 */
const REF: Referencia = { manual: 'HAAS-FRESA', pagina: 252, seccion: '5.33 Entrada y salida de la compensación por corte' };
const PAGINAS = 'págs. 252, 256 y 362';

export const esFresaHaas = (ctx: ContextoValidacion): boolean => ctx.dialecto.id === 'haas-fresa';

/** G41/G42 (activar) o G40 (desactivar) escrito en un bloque con G02 o G03 activa. */
export function compensacionEnArcoHaas(ctx: ContextoValidacion, codigo: 'E040' | 'E041'): Diagnostico[] {
  const ds: Diagnostico[] = [];
  const dados = new Set<number>();
  for (const paso of ctx.traza.pasos) {
    const b = ctx.programa.bloques[paso.indiceBloque];
    if (!b || dados.has(b.indice) || !esArco(paso.despues.movimiento)) continue;
    const escrita = compensacionEscrita(b, ctx.dialecto);
    if (!escrita) continue;
    const activa = escrita.nombre !== 'G40';
    if (activa !== (codigo === 'E040')) continue;
    // Solo si el bloque cambia de verdad el estado: activa con la compensación anulada, o anula la que estaba activa.
    if (activa ? paso.antes.compRadio !== 'ninguna' : paso.antes.compRadio === 'ninguna') continue;
    dados.add(b.indice);
    const propuesto = bloqueConTramoRecto(b, ctx.dialecto);
    ds.push({
      codigo,
      gravedad: 'error',
      rango: rangoDelBloque(b),
      indiceBloque: b.indice,
      que: `El bloque «${b.texto.trim()}» ${activa ? 'activa' : 'anula'} la compensación de la herramienta de corte (${escrita.nombre}) con ${paso.despues.movimiento} activa, es decir, en un arco.`,
      porque: `En la fresa Haas no se puede activar ni desactivar la compensación de la herramienta de corte durante un movimiento circular (G02 o G03): el control genera una alarma (${PAGINAS}). ` +
        'Para entrar y salir de la compensación hace falta un movimiento lineal, en el eje X o en el eje Y, que lleve la herramienta hacia el diámetro a cortar y la aleje de él (pág. 362).',
      como: `${activa ? 'Activa' : 'Anula'} la compensación en un bloque con un movimiento lineal (G00 o G01 con X o Y) y haz el arco antes o después, con la compensación ya ${activa ? 'activa' : 'anulada'}. En el ejemplo el arco de tu bloque se ha cambiado por un tramo recto: pon las cotas de tu entrada o salida.`,
      ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
      referencia: REF,
    });
  }
  return ds;
}

/** M30 o M02 (fin de programa) con la compensación de la herramienta de corte todavía activa. */
export function finConCompensacionHaas(ctx: ContextoValidacion): Diagnostico[] {
  const ds: Diagnostico[] = [];
  for (const paso of ctx.traza.pasos) {
    const b = ctx.programa.bloques[paso.indiceBloque];
    if (!b || paso.despues.compRadio === 'ninguna') continue;
    const fin = codigosDelBloque(b, ctx.dialecto).codigos.find((c) => c.def?.finPrograma);
    if (!fin) continue;
    const lado = paso.despues.compRadio === 'izquierda' ? 'G41' : 'G42';
    ds.push({
      codigo: 'E041',
      gravedad: 'error',
      rango: rangoDelBloque(b),
      indiceBloque: b.indice,
      que: `El programa acaba en «${b.texto.trim()}» con la compensación de la herramienta de corte (${lado}) todavía activa.`,
      porque: `La compensación se desactiva con G40 y no se puede acabar un programa con ella activada: si se finaliza con la compensación activa, el control genera una alarma (págs. 249 y 252). Siempre hay que desactivarla al alejar la herramienta de la pieza.`,
      como: `Antes de ${fin.nombre} programa G40 en un movimiento lineal que aleje la herramienta del contorno (G00 o G01 con X o Y).`,
      ejemplo: 'G40 G00 X0 Y0',
      referencia: REF,
    });
  }
  return ds;
}
