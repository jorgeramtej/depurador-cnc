import type { Referencia } from '../../dialectos/esquema';
import { conFragmentosCambiados, ejemploSinErrores } from '../bloques';
import { mecaniza, rangoDelBloque } from '../mecanizado';
import type { Diagnostico, Regla } from '../regla';

/** S es la velocidad de giro: rpm con G97, m/min con G96 (pág. 281); G96 sin S previa da error (pág. 279). */
const REF_VELOCIDAD: Referencia = { manual: '8055T', pagina: 281, seccion: '5.5.2 Velocidad de giro del cabezal y parada orientada del cabezal (S)' };
const REF_G96: Referencia = { manual: '8055T', pagina: 279, seccion: '5.4.1 Velocidad de corte constante (G96)' };

/**
 * Cabezal en marcha (M03 o M04) sin ninguna velocidad S programada antes. G92 S es un límite y
 * M19 S una posición, así que no cuentan como velocidad (págs. 268, 281 y 289).
 *
 * Se avisa en el bloque del M03/M04, una vez por tramo, pero solo si la velocidad sigue sin
 * conocerse cuando el programa llega a mecanizar o cuando el cabezal se para o el programa
 * acaba: una S en el bloque siguiente a M03 es válida (el orden entre bloques es libre).
 * Con G96 el manual dice que el CNC muestra un error (pág. 279): sale como error. Con G97 el
 * manual no dice a qué velocidad arranca el cabezal sin S (duda D-026): sale como aviso pendiente.
 */
export const E021: Regla = {
  codigo: 'E021',
  titulo: 'Cabezal en marcha sin velocidad S',
  gravedad: 'error',
  controles: ['fagor-8055t'],
  tipos: ['torno'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    // Bloque que arrancó el cabezal sin S, a la espera de ver si llega una S antes de cortar.
    let candidato: { indice: number; g96: boolean; sentido: 'horario' | 'antihorario' } | undefined;
    const avisar = () => {
      if (!candidato) return;
      const c = candidato;
      candidato = undefined;
      const b = ctx.programa.bloques[c.indice];
      if (!b) return;
      const m = b.palabras.find((p) => p.letra === 'M' && p.valor.tipo === 'numero' && (p.valor.valor === 3 || p.valor.valor === 4));
      const s = c.g96 ? 'S180' : 'S1000';
      const propuesto = m
        ? conFragmentosCambiados(b.texto, [{ ...m.rango, nuevo: `${s} ${b.texto.slice(m.rango.colIni, m.rango.colFin)}` }]).trim()
        : `${s} ${b.texto.trim()}`;
      const codigoM = c.sentido === 'horario' ? 'M03' : 'M04';
      ds.push({
        codigo: 'E021',
        gravedad: 'error',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `El bloque «${b.texto.trim()}» arranca el cabezal con ${codigoM} y todavía no has programado ninguna velocidad S.`,
        porque: c.g96
          ? 'Con G96 (velocidad de corte constante) la S se mide en metros por minuto (pág. 279). El manual dice que, si no programas la S y no hay ninguna previa, el CNC muestra un error (pág. 279): no sabe a qué velocidad cortar. Fíjate en que G92 S no sirve como velocidad: solo pone un límite de rpm (págs. 268 y 281).'
          : 'La S es la velocidad de giro del cabezal, en revoluciones por minuto con G97 (pág. 281). Tu programa no ha dado ninguna S antes de arrancar el cabezal. El manual no dice a qué velocidad gira el cabezal en ese caso, así que el resultado depende de cómo esté la máquina. G92 S no sirve como velocidad: solo limita las rpm (págs. 268 y 281), y la S de M19 S es una posición en grados, no una velocidad (pág. 289).',
        como: 'Programa la S antes de arrancar el cabezal o en el mismo bloque que M03 o M04 (el orden dentro del bloque es F, S, T, D, M, pág. 280). El valor del ejemplo es solo orientativo: usa el que corresponda a tu herramienta y tu material.',
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: c.g96 ? REF_G96 : REF_VELOCIDAD,
        ...(c.g96 ? {} : { pendiente: true, idDuda: 'D-026' }),
      });
    };
    for (const paso of ctx.traza.pasos) {
      const e = paso.despues;
      if (e.cabezal === 'parado' || e.velocidad !== null) {
        // Cabezal parado con una S pendiente de aclarar: giró sin velocidad y se paró sin que llegara ninguna.
        if (e.cabezal === 'parado' && paso.antes.cabezal !== 'parado') avisar();
        candidato = undefined;
        continue;
      }
      if (!candidato && paso.antes.cabezal === 'parado') {
        candidato = { indice: paso.indiceBloque, g96: e.velocidadConstante, sentido: e.cabezal };
      }
      if (candidato && mecaniza(paso)) avisar();
    }
    // Programa que acaba con el cabezal girando sin haber recibido nunca una S.
    avisar();
    return ds;
  },
};
