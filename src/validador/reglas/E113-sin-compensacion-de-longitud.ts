import type { Referencia } from '../../dialectos/esquema';
import { codigosDelBloque, ejemploSinErrores } from '../bloques';
import { esFagor, referenciaDe } from '../paginas';
import { texto as textoComun } from '../textos';
import { mecaniza, rangoDelBloque } from '../mecanizado';
import type { Diagnostico, Regla } from '../regla';

const REF_LONGITUD: Referencia = { manual: '8055M', pagina: 140, seccion: '8.2 Compensación de longitud de herramienta (G43, G44, G15)' };

/**
 * Mecanizado (G01, G02, G03 o un ciclo que corta) con una herramienta seleccionada y sin compensación de
 * longitud activa: o no se ha programado G43 en todo el programa, o se anuló con G44.
 *
 * El manual NO dice que G43 sea obligatoria ni que el CNC dé error sin ella (pág. 140): solo que G43 indica
 * que se desea compensar y que el CNC la aplica desde el primer desplazamiento del eje longitudinal. Por eso es
 * un aviso, redactado como buena práctica. Si G43 no se ha programado nunca, el estado al encender depende del
 * parámetro general ILCOMP (pág. 140), que la herramienta no conoce: ese caso es pendiente (D-040). Tras un
 * G44 el manual sí dice que la compensación queda anulada, y no hay duda.
 * Sin herramienta seleccionada no se avisa (lo hace E030). Una vez por tramo: se rearma al activar G43.
 */
export const E113: Regla = {
  codigo: 'E113',
  titulo: 'Mecanizado sin compensación de longitud de herramienta',
  gravedad: 'aviso',
  controles: ['fagor-8055m', 'haas-fresa'],
  tipos: ['fresa'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    let anulada = false; // hubo G43 y después se anuló
    let avisado = false;
    let g43SinH: number | null = null; // Haas: línea del último G43 o G44 sin H distinta de cero
    let canceladaEn: number | null = null; // Haas: línea del último G49 (o H00) sin un G43 con H después
    for (const paso of ctx.traza.pasos) {
      const bp = ctx.programa.bloques[paso.indiceBloque];
      if (!esFagor(ctx.dialecto) && bp) {
        const numero = (w: { valor: { tipo: string; valor?: number } }): number | null => (w.valor.tipo === 'numero' ? (w.valor.valor ?? null) : null);
        if (bp.palabras.some((w) => (w.letra === 'G' && numero(w) === 49) || (w.letra === 'H' && numero(w) === 0))) { canceladaEn = bp.linea; avisado = false; }
        const activa = bp.palabras.some((w) => w.letra === 'G' && (numero(w) === 43 || numero(w) === 44));
        if (activa) {
          const conH = bp.palabras.some((w) => w.letra === 'H' && numero(w) !== 0);
          if (conH) { g43SinH = null; canceladaEn = null; avisado = false; } else if (!bp.palabras.some((w) => w.letra === 'H')) { g43SinH = bp.linea; avisado = false; }
        }
        if (!paso.despues.compLongitud) g43SinH = null;
      }
      if (paso.despues.compLongitud && g43SinH === null && canceladaEn === null) { anulada = true; avisado = false; continue; }
      if (avisado || paso.despues.herramienta === null || !mecaniza(paso)) continue;
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      avisado = true;
      const nunca = !anulada || g43SinH !== null;
      const texto = b.texto.trim();
      const conCiclo = codigosDelBloque(b, ctx.dialecto).ciclo !== undefined;
      const propuesto = conCiclo ? `G43\n${texto}` : `G43 ${texto}`;
      const dx: Diagnostico = {
        codigo: 'E113',
        gravedad: 'aviso',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: nunca
          ? `El bloque «${texto}» mecaniza con la herramienta T${paso.despues.herramienta} y el programa no ha activado la compensación de longitud (G43).`
          : `El bloque «${texto}» mecaniza con la herramienta T${paso.despues.herramienta} después de anular la compensación de longitud con G44.`,
        porque: 'La compensación de longitud sirve para corregir la diferencia entre la longitud de la herramienta programada y la de la herramienta que se usa. ' +
          'G43 solo indica que se desea aplicarla: el CNC toma la longitud del corrector D y la aplica en el eje longitudinal a partir del primer desplazamiento de ese eje; G44 la anula (pág. 140). ' +
          'Con los ciclos fijos hay que activarla antes de empezar el ciclo (pág. 140). ' +
          'El manual no dice que G43 sea obligatoria ni que el CNC dé un error si no se programa: es una buena práctica activarla antes de mecanizar, para que las cotas Z sean las de la pieza y no las de la punta de una herramienta cualquiera. ' +
          (nunca ? 'Si no la programas, tampoco puede darse por hecho que esté activa: al encender, el CNC la anula o no según el parámetro general ILCOMP (pág. 140).' : 'Con G44 la compensación queda anulada y el eje se mueve sin tener en cuenta la longitud del corrector.'),
        como: 'Programa G43 antes del primer movimiento de mecanizado, con la herramienta y el corrector ya seleccionados (T y D), por ejemplo en el desplazamiento del eje longitudinal con el que te acercas a la pieza. ' +
          'Comprueba que el corrector tiene la longitud cargada en la tabla de correctores. Si trabajas a propósito sin compensar (por ejemplo, con herramientas ya medidas contra el origen), puedes dejarlo como está.',
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: REF_LONGITUD,
        ...(nunca ? { pendiente: true, idDuda: 'D-040' } : {}),
      };
      if (esFagor(ctx.dialecto)) { ds.push(dx); continue; }
      // Haas: G43 con H elige la longitud y G49 la cancela. Sin ellas, desde la versión 100.21.000.1100 el control la
      // aplica siempre, salvo G49 o H00 (pág. 380); de las versiones anteriores el manual no dice nada.
      const p49 = ctx.dialecto.codigos.get('G49')?.referencia.pagina;
      const refH = referenciaDe(ctx.dialecto, 'corrector');
      // G43 actúa en el primer movimiento del eje Z (pág. 380): se activa en la aproximación en Z, nunca en un corte en X o en Y.
      const conZ = b.palabras.some((w) => w.letra === 'Z');
      const aproximacion = `G43 H${String(paso.despues.herramienta).padStart(2, '0')} Z${paso.despues.unidades === 'pulgadas' ? '2.' : '50.'}`;
      const propHaas = conZ && !conCiclo ? `G43 H${String(paso.despues.herramienta).padStart(2, '0')} ${texto}` : `${aproximacion}\n${texto}`;
      ds.push({
        ...dx,
        que: canceladaEn !== null
          ? `El bloque «${texto}» mecaniza con la herramienta T${paso.despues.herramienta} y la compensación de longitud está cancelada desde la línea ${canceladaEn} (G49 o H00).`
          : `El bloque «${texto}» mecaniza con la herramienta T${paso.despues.herramienta} y el programa no ha activado la compensación de longitud (G43 con H).`,
        porque: `G43 con una H distinta de cero aplica la longitud de la herramienta guardada en la entrada H de la tabla de compensaciones (pág. ${refH.pagina})${p49 ? `, y G49 la cancela (pág. ${p49})` : ''}. ` +
          (canceladaEn !== null
            ? 'Con la compensación cancelada, el eje Z se mueve sin tener en cuenta la longitud de la herramienta: la punta no queda en la cota que has escrito y puede chocar con la pieza.'
            : 'Desde la versión 100.21.000.1100 del control, la longitud se aplica siempre, salvo que el programa lleve G49 o H00 (pág. 380). En un control con una versión anterior no puedes contar con ello, y el programa depende de la máquina en la que lo ejecutes.'),
        como: 'Programa G43 con la H de tu herramienta antes del primer movimiento de mecanizado, junto al movimiento en Z con el que te acercas a la pieza (no en un corte en X o en Y). Comprueba que esa entrada de la tabla tiene la longitud cargada.',
        ...(ejemploSinErrores(propHaas, ctx.dialecto) ? { ejemplo: propHaas } : {}),
        referencia: refH,
        pendiente: undefined,
        idDuda: undefined,
        ...(g43SinH !== null ? {
          que: `El bloque «${texto}» mecaniza con la herramienta T${paso.despues.herramienta} después de un G43 sin H en la línea ${g43SinH}.`,
          porque: `G43 necesita una dirección H distinta de cero para elegir la entrada de la tabla de compensaciones (pág. ${refH.pagina}). El manual no dice qué longitud usa el control si falta. ${textoComun('pendiente')}`,
          pendiente: true,
          idDuda: 'D-057',
          como: `Escribe la H de tu herramienta en el mismo bloque que G43, por ejemplo G43 H${paso.despues.herramienta} Z50.`,
        } : {}),
      });
    }
    return ds;
  },
};
