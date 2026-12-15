import type { Referencia } from '../../dialectos/esquema';
import { ejemploSinErrores } from '../bloques';
import { mecaniza, rangoDelBloque } from '../mecanizado';
import { esFagor } from '../paginas';
import type { Diagnostico, Regla } from '../regla';

/** G92 S limita la velocidad del cabezal por programa (pág. 268); el máximo de la máquina son los MAXGEAR (pág. 281). */
const REF_LIMITE: Referencia = { manual: '8055T', pagina: 268, seccion: '4.4.1 Preselección de cotas y limitación del valor de S (G92)' };

/** Torno Haas: G50 S limita las rpm (pág. 383) y la ADVERTENCIA de G96 recomienda ponerlo (pág. 423). */
const REF_LIMITE_HAAS: Referencia = { manual: 'HAAS-TORNO', pagina: 423, seccion: '7.1.49 G96 Velocidad de superficie constante ACTIVADA (ADVERTENCIA)' };

/**
 * Velocidad de corte constante (G96) sin límite de rpm por programa (G92 S) antes de mecanizar.
 *
 * Con G96 la S son metros por minuto (pág. 279) y el CNC varía las rpm para mantener esa
 * velocidad de corte: cuanto más cerca del eje (X hacia 0), más rpm hacen falta. El manual
 * (pág. 281) dice que el máximo lo limitan los parámetros máquina MAXGEAR de la gama
 * seleccionada y que también se puede limitar por programa con G92 S (págs. 268 y 281).
 * Se avisa en el bloque que activa G96, una vez por tramo, si al llegar a mecanizar sigue sin
 * haber límite; se rearma cuando se programa G97 o el límite y se vuelve a activar G96.
 */
export const E022: Regla = {
  codigo: 'E022',
  titulo: 'Velocidad de corte constante sin límite de rpm',
  gravedad: 'aviso',
  controles: ['fagor-8055t', 'haas-torno'],
  tipos: ['torno'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    let candidato: number | undefined; // bloque que activó G96 sin límite
    let avisado = false;
    for (const paso of ctx.traza.pasos) {
      const e = paso.despues;
      if (!e.velocidadConstante || e.limiteRpm !== null) { candidato = undefined; avisado = false; continue; }
      if (avisado) continue;
      if (candidato === undefined) candidato = paso.indiceBloque;
      if (!mecaniza(paso)) continue;
      const b = ctx.programa.bloques[candidato];
      if (!b) continue;
      avisado = true;
      if (!esFagor(ctx.dialecto)) {
        const propuestoHaas = 'G50 S2000';
        ds.push({
          codigo: 'E022',
          gravedad: 'aviso',
          rango: rangoDelBloque(b),
          indiceBloque: b.indice,
          que: `El bloque «${b.texto.trim()}» activa la velocidad de superficie constante (G96) y el programa mecaniza sin haber limitado antes las rpm con G50 S.`,
          porque: 'Con G96 las RPM del husillo se calculan a partir del diámetro de corte y del valor S, así que la velocidad aumenta a medida que la herramienta se acerca a X0 (pág. 423). ' +
            'El manual lo advierte: lo mejor es especificar una velocidad máxima del husillo con G50 para la velocidad superficial constante; si no se establece un límite, el husillo se acelera al acercarse al centro de la pieza, y una velocidad excesiva puede desplazar las piezas y dañar las herramientas (pág. 423; G50 S, pág. 383).',
          como: 'Programa G50 S con las rpm máximas que admite tu pieza, en un bloque propio, antes de activar G96. El valor del ejemplo es solo orientativo: calcúlalo para tu pieza y tu plato.',
          ...(ejemploSinErrores(propuestoHaas, ctx.dialecto) ? { ejemplo: propuestoHaas } : {}),
          referencia: REF_LIMITE_HAAS,
        });
        continue;
      }
      const propuesto = 'G92 S2000';
      ds.push({
        codigo: 'E022',
        gravedad: 'aviso',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `El bloque «${b.texto.trim()}» activa la velocidad de corte constante (G96) y el programa mecaniza sin haber limitado antes las rpm con G92 S.`,
        porque: 'Con G96 la S son metros por minuto (pág. 279) y el CNC cambia las rpm del cabezal para mantener esa velocidad de corte: cuanto más cerca del eje de giro estás (X hacia 0), más rpm hacen falta, y en X0 serían infinitas. ' +
          'El único tope que hay entonces es el máximo de la máquina, que fijan los parámetros máquina MAXGEAR de la gama seleccionada (pág. 281), y ese máximo no tiene en cuenta tu pieza ni cómo la sujeta el plato. ' +
          'G92 S limita la velocidad del cabezal por programa: el CNC no acepta, a partir de ese bloque, valores de S superiores (págs. 268 y 281). Sin ese límite, al refrentar o al acercarte al centro el cabezal puede acelerar hasta el máximo de la máquina, y una pieza mal sujeta puede salir despedida.',
        como: 'Programa G92 S con las rpm máximas que admite tu pieza, en un bloque propio, antes de empezar a mecanizar con G96. El valor del ejemplo es solo orientativo: calcúlalo para tu pieza y tu plato.',
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: REF_LIMITE,
      });
    }
    return ds;
  },
};
