import { EJES_DE_MAQUINA, type EstadoModal } from '../nucleo/estado-modal';
import type { PasoTraza, Segmento } from '../nucleo/interprete';
import { codigosDelBloque } from './bloques';
import type { ContextoValidacion } from './regla';

/*
 * Qué se sabe de la posición de la herramienta en cada tramo de la traza. Lo decide el
 * intérprete: al empezar el programa todos los ejes de la máquina son inciertos (la
 * herramienta puede estar en cualquier sitio; el (0, 0, 0) de la simulación es un convenio),
 * y un movimiento absoluto o una preselección (G92 X Z) los fija. También vuelven a ser
 * inciertos tras G53, G74, un ciclo sin simular… El intérprete marca `posicionIncierta` en los
 * tramos que parten de un eje incierto y deja en `EstadoModal.posicionIncierta` los ejes que
 * siguen sin conocerse. Las reglas de posición (E060, E061, E062, E101) leen solo esas marcas
 * para no dar nunca un error sobre una posición que no se conoce.
 */

/** Un tramo de la traza con lo que se sabe de sus extremos. */
export interface TramoRecorrido {
  paso: PasoTraza;
  seg: Segmento;
  /** Se conocen los ejes de la máquina (X y Z en el torno) del punto de partida: el intérprete no marca el tramo como incierto. */
  partidaConocida: boolean;
  /** Se conocen los ejes de la máquina del punto final (también en un tramo incierto, si el bloque las fija con cotas absolutas). */
  finalConocido: boolean;
  /** El eje C está activo (G15, pág. 313): se mecaniza con herramienta motorizada y X puede ser negativa (pág. 315). */
  ejeC: boolean;
}

/** ¿Se conocen los ejes de la máquina (X y Z en el torno; X, Y y Z en la fresa) en este estado? */
export function posicionConocida(e: EstadoModal): boolean {
  return EJES_DE_MAQUINA[e.tipo].every((x) => !e.posicionIncierta.has(x));
}

/** Todos los tramos de la traza, en orden de ejecución, con lo que se sabe de su posición. */
export function recorrerTramos(ctx: ContextoValidacion): TramoRecorrido[] {
  const salida: TramoRecorrido[] = [];
  for (const paso of ctx.traza.pasos) {
    const finalPaso = posicionConocida(paso.despues);
    const ejeC = paso.antes.modalesActivos.has('ejeC') || paso.despues.modalesActivos.has('ejeC');
    paso.segmentos.forEach((seg, j) => {
      const partidaConocida = !seg.posicionIncierta;
      const ultimo = j === paso.segmentos.length - 1;
      const finalConocido = partidaConocida || (ultimo && finalPaso);
      salida.push({ paso, seg, partidaConocida, finalConocido, ejeC });
    });
  }
  return salida;
}

/**
 * Índice (en `traza.pasos`) del primer paso que mueve la herramienta en coordenadas de pieza:
 * con tramos o con cambio de posición. No cuentan los bloques con códigos que mueven a puntos
 * de la máquina (G53, cotas respecto al cero máquina, pág. 265; G74, búsqueda de referencia,
 * pág. 264): no dependen del origen de pieza ni de la cabecera. -1 si el programa no se mueve.
 */
export function primerMovimiento(ctx: ContextoValidacion): number {
  return ctx.traza.pasos.findIndex((paso) => {
    const b = ctx.programa.bloques[paso.indiceBloque];
    if (b && codigosDelBloque(b, ctx.dialecto).codigos.some((c) => c.def?.suprimeMovimiento === 'destinoDesconocido')) return false;
    return paso.segmentos.length > 0 || paso.incidencias.some((i) => i.tipo === 'movimientoIndefinido')
      || (['x', 'y', 'z'] as const).some((x) => paso.antes.posicion[x] !== paso.despues.posicion[x]);
  });
}

/** Cota interna (mm; X en radio) pasada a las unidades del programa (pulgadas con G70; X en diámetro si DFORMAT lo dice). */
export function aCotaPrograma(v: number, eje: 'x' | 'y' | 'z', e: EstadoModal): number {
  let r = e.unidades === 'pulgadas' ? v / 25.4 : v;
  if (eje === 'x' && e.cotaX === 'diametro') r *= 2;
  return r;
}

/** Tramos de la traza agrupados por paso, en orden de ejecución. */
export function tramosPorPaso(ctx: ContextoValidacion): Map<PasoTraza, TramoRecorrido[]> {
  const m = new Map<PasoTraza, TramoRecorrido[]>();
  for (const paso of ctx.traza.pasos) m.set(paso, []);
  for (const t of recorrerTramos(ctx)) m.get(t.paso)!.push(t);
  return m;
}
