import type { Referencia } from '../../dialectos/esquema';
import { ejemploSinErrores, numeroParaBloque } from '../bloques';
import { encoger, HOLGURA, segmentoCortaRectangulo } from '../geometria-zx';
import { rangoDelBloque } from '../mecanizado';
import { rectanguloBruto } from '../material-torno';
import { aCotaPrograma, posicionConocida } from '../recorrido';
import type { Diagnostico, Regla } from '../regla';

const REF_T: Referencia = { manual: '8055T', pagina: 283, seccion: '5.5.3 Número de herramienta (T)' };

/** Distancia de retirada que se propone en el ejemplo, en mm (orientativa). */
const RETIRADA_EJEMPLO = 10;

/**
 * Cambio de herramienta sin retirada previa (aviso). Solo con bruto: el manual no da una distancia
 * de seguridad ni un punto de cambio, y sin el bruto no se sabe dónde está la pieza, así que
 * cualquier distancia fija sería inventada.
 *
 * Criterio, guiado por los datos: una T que cambia de herramienta con la punta todavía dentro del
 * contorno del bruto ORIGINAL o sobre él (con la holgura de 0,01 mm). Después de cortar, la punta
 * queda dentro de ese contorno (ha quitado material); solo una retirada la saca. Si la T va en un
 * bloque con movimiento, cuentan la posición de antes y la de después: si alguna está fuera, no
 * se avisa. Se omite si la posición no se conoce (primera T del programa, tras G53, G74…) o con el
 * eje C activo.
 */
export const E101: Regla = {
  codigo: 'E101',
  titulo: 'Cambio de herramienta sin retirada previa',
  gravedad: 'aviso',
  controles: ['fagor-8055t'],
  tipos: ['torno'],
  comprobar(ctx) {
    const bruto = ctx.bruto;
    if (!bruto || bruto.tipo !== 'cilindro') return [];
    const zona = encoger(rectanguloBruto(bruto), -HOLGURA);
    const ds: Diagnostico[] = [];
    ctx.traza.pasos.forEach((paso) => {
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b || !b.palabras.some((p) => p.letra === 'T')) return;
      if (paso.despues.herramienta === paso.antes.herramienta) return;
      if (paso.antes.modalesActivos.has('ejeC')) return;
      // La posición la da el intérprete: al empezar no se conoce, y G53, G74… la vuelven a perder.
      if (!posicionConocida(paso.antes) || !posicionConocida(paso.despues)) return;
      const enBruto = (p: { z: number; x: number }): boolean => segmentoCortaRectangulo(p, p, zona);
      if (!enBruto(paso.antes.posicion) || !enBruto(paso.despues.posicion)) return;
      const e = paso.antes;
      const xRetirada = numeroParaBloque(aCotaPrograma(bruto.diametro / 2 + RETIRADA_EJEMPLO / 2, 'x', e));
      const zRetirada = numeroParaBloque(aCotaPrograma(bruto.zCara + RETIRADA_EJEMPLO, 'z', e));
      const propuesto = `G00 X${xRetirada}\nG00 Z${zRetirada}\n${b.texto.trim()}`;
      ds.push({
        codigo: 'E101',
        gravedad: 'aviso',
        rango: rangoDelBloque(b),
        indiceBloque: b.indice,
        que: `El bloque «${b.texto.trim()}» cambia de herramienta (de T${paso.antes.herramienta ?? '?'} a T${paso.despues.herramienta}) con la herramienta todavía junto a la pieza: no la has retirado después de cortar.`,
        porque: 'Con la función T el CNC selecciona la herramienta (pág. 283). ' +
          'Como consejo de taller (no es un dato del manual): en un torno con torreta, esta gira para poner la nueva herramienta en posición en el sitio donde esté. ' +
          'La punta sigue dentro del contorno del bruto que has indicado, o sobre él, así que al girar la torreta la herramienta que sale o la que entra pueden chocar con la pieza. ' +
          'El manual no da una distancia de seguridad ni un punto de cambio: el criterio de esta comprobación es solo que la punta siga dentro del contorno del bruto original (o lo toque).',
        como: 'Antes de la T, retira la herramienta en rápido a un punto alejado de la pieza (tu punto de cambio). En el ejemplo, primero sale en X por encima del bruto y luego se aleja en Z; si mecanizas por dentro, sal antes en Z. Las cotas del ejemplo son solo orientativas.',
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        referencia: REF_T,
      });
    });
    return ds;
  },
};
