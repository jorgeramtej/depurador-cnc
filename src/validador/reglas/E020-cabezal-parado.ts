import { esFagor, paginaDe, referenciaDe } from '../paginas';
import { codigosDelBloque, ejemploSinErrores } from '../bloques';
import { rangoDelBloque } from '../mecanizado';
import type { PasoTraza } from '../../nucleo/interprete';
import type { ContextoValidacion, Diagnostico, Regla } from '../regla';

/**
 * ¿El paso corta (lineal, arco o ciclo que corta)? En la fresa, con el cabezal parado no cuentan los ciclos fijos:
 * si el cabezal estaba parado, el ciclo lo arranca a derechas (M03) por sí solo (8055M, pág. 150).
 */
const corta = (paso: PasoTraza, ignorarCiclo: (ciclo: string) => boolean): boolean =>
  paso.segmentos.some((s) => (s.tipo === 'lineal' || s.tipo === 'arco') && !(s.deCiclo && ignorarCiclo(s.deCiclo)));

/**
 * Haas: G84 (macho) arranca y para el cabezal por sí solo (fresa, pág. 415: «No es necesario ordenar el arranque del
 * husillo (M03 / M04) antes de G84»; torno, pág. 413: «El control lo hace automáticamente»).
 */
const CICLO_QUE_ARRANCA_EL_CABEZAL = 'G84';
/**
 * Haas, fresa: los ciclos de taladrado usan «la dirección del husillo más reciente (M03, M04 o M05); si el programa no
 * especificó una dirección antes de ejecutar este ciclo, la predeterminada es M03» (págs. 406, 407, 409, 411, 417 y 418).
 * Tras un M05 explícito el cabezal sí está parado. G83 y G85 (págs. 412-414 y 416) no repiten la frase: el manual
 * no dice nada y, por prudencia, tampoco se da un error por ellos (un error exige que el manual lo respalde).
 */
const direccionPredeterminadaM03 = (ctx: ContextoValidacion): boolean => ctx.dialecto.id === 'haas-fresa';
/** Haas, torno: M133/M134 hacen girar la herramienta motorizada hasta M135 (pág. 451); el cabezal principal no cuenta. */
const GIRO_HERRAMIENTA_VIVA = new Set(['M133', 'M134']);

/**
 * Mecanizado (G01, G02, G03 o un ciclo que corta) con el cabezal parado, o girando pero con S0.
 *
 * El manual no dice que el CNC lo impida: ejecuta el movimiento. Es un error por criterio
 * didáctico, porque la herramienta avanzaría contra una pieza que no gira. Un rápido no cuenta.
 * Se avisa una vez por tramo: en el primer bloque que corta así; se rearma cuando el cabezal
 * vuelve a girar con una velocidad y después se vuelve a quedar parado.
 */
export const E020: Regla = {
  codigo: 'E020',
  titulo: 'Mecanizado con el cabezal parado',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    let avisado = false;
    const haas = !esFagor(ctx.dialecto);
    let direccionProgramada = false;
    let herramientaViva = false;
    for (const paso of ctx.traza.pasos) {
      const e = paso.despues;
      if (haas) {
        const bloque = ctx.programa.bloques[paso.indiceBloque];
        for (const c of bloque ? codigosDelBloque(bloque, ctx.dialecto).codigos : []) {
          if (c.nombre === 'M03' || c.nombre === 'M04' || c.nombre === 'M05') direccionProgramada = true;
          if (GIRO_HERRAMIENTA_VIVA.has(c.nombre)) herramientaViva = true;
          if (c.nombre === 'M135') herramientaViva = false;
        }
        if (herramientaViva) continue;
      }
      const parado = e.cabezal === 'parado';
      const sinVelocidad = !parado && e.velocidad === 0;
      if (!parado && !sinVelocidad) {
        // Girando sin S conocida es asunto de E021; aquí solo se rearma si hay giro con velocidad.
        if (e.velocidad !== null) avisado = false;
        continue;
      }
      const ignorarCiclo = (ciclo: string): boolean =>
        (parado && ctx.dialecto.tipo === 'fresa' && esFagor(ctx.dialecto)) ||
        (haas && ciclo === CICLO_QUE_ARRANCA_EL_CABEZAL) ||
        (haas && parado && !direccionProgramada && direccionPredeterminadaM03(ctx));
      if (avisado || !corta(paso, ignorarCiclo)) continue;
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      avisado = true;
      const corte = paso.segmentos.find((x) => x.tipo === 'lineal' || x.tipo === 'arco');
      const quien = corte?.deCiclo ? `el ciclo ${corte.deCiclo}` : (e.movimiento ?? 'el movimiento');
      const m = paginaDe(ctx.dialecto, 'cabezal');
      const fin = paginaDe(ctx.dialecto, 'finPrograma');
      const fagor = esFagor(ctx.dialecto);
      const sv = paginaDe(ctx.dialecto, 'velocidadS');
      const fresa = ctx.dialecto.tipo === 'fresa';
      // Con G96, S son m/min (o pies/min si las unidades activas son pulgadas, torno Haas pág. 423): ejemplo en esas unidades.
      const velocidadEjemplo = e.velocidadConstante ? (!fagor && e.unidades === 'pulgadas' ? 'S600' : 'S180') : 'S1000';
      const propuesto = parado && e.velocidad !== null ? 'M03' : `${velocidadEjemplo} M03`;
      ds.push({
        codigo: 'E020',
        gravedad: 'error',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: parado
          ? `El bloque «${b.texto.trim()}» mecaniza con ${quien} y el cabezal está parado.`
          : `El bloque «${b.texto.trim()}» mecaniza con ${quien} y la velocidad del cabezal es S0.`,
        porque: (parado
          ? `El cabezal solo gira después de M03 (a derechas) o M04 (a izquierdas), y M05 lo para (${m}). ${fagor ? `Al encender el CNC el cabezal está parado, y M02 y M30 también hacen la función de M05 (${fin}). ` : ''}Aquí no hay ningún M03 o M04 activo. `
          : `S0 programa 0 revoluciones por minuto (${sv}): aunque hayas puesto M03 o M04, el cabezal no gira. `) +
          (fresa
            ? 'El manual no dice que el CNC se niegue a mover los ejes en esa situación: ejecutaría el avance igualmente, y la fresa empujaría contra la pieza sin girar. Eso rompe la herramienta y puede dañar la pieza o la máquina.'
            : 'El manual no dice que el CNC se niegue a mover los ejes en esa situación: ejecutaría el avance igualmente, y la herramienta empujaría contra una pieza que no gira. Eso rompe la plaquita y puede soltar la pieza.'),
        como: parado
          ? 'Arranca el cabezal antes del primer movimiento de mecanizado, con M03 (o M04) y la velocidad S. Si lo paraste con M05 para hacer otra cosa, vuelve a arrancarlo antes de seguir cortando. El valor de S del ejemplo es solo orientativo.'
          : 'Programa una S mayor que cero antes del primer movimiento de mecanizado. El valor del ejemplo es solo orientativo: usa el que corresponda a tu herramienta y tu material.',
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: referenciaDe(ctx.dialecto, 'cabezal'),
      });
    }
    return ds;
  },
};
