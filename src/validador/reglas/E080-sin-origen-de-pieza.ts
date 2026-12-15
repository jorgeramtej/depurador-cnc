import { esFagor, paginaDe, referenciaDe } from '../paginas';
import { texto } from '../textos';
import { codigosDelBloque, ejemploSinErrores } from '../bloques';
import { rangoDelBloque } from '../mecanizado';
import { primerMovimiento } from '../recorrido';
import type { Diagnostico, Regla } from '../regla';

/**
 * Sin origen de pieza antes del primer movimiento (aviso). Fijan el origen los traslados
 * absolutos G54-G57 (grupo `origen`, pág. 269) y la preselección G92 con cotas (pág. 268). G58 y
 * G59 no cuentan: se suman al traslado absoluto que ya esté activo (pág. 269). G92 S solo limita
 * las rpm. No hay origen por defecto al encender: el traslado seleccionado se conserva incluso
 * tras un apagado-encendido (pág. 269), así que el programa dependería del que dejó el anterior.
 * El primer movimiento no cuenta los bloques que mueven a cotas máquina (G53, G74).
 */
export const E080: Regla = {
  codigo: 'E080',
  titulo: 'Sin origen de pieza antes del primer movimiento',
  gravedad: 'aviso',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const fresa = ctx.dialecto.tipo === 'fresa';
    const ejes = fresa ? 'X Y Z' : 'X Z';
    const i = primerMovimiento(ctx);
    if (i < 0) return [];
    for (const paso of ctx.traza.pasos.slice(0, i + 1)) {
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      const { codigos } = codigosDelBloque(b, ctx.dialecto);
      const conCotas = b.palabras.some((p) => p.letra === 'X' || p.letra === 'Z' || (fresa && p.letra === 'Y'));
      if (codigos.some((c) => c.def?.grupoModal === 'origen' || (c.def?.usoCotas === 'preseleccion' && conCotas))) return [];
    }
    const b = ctx.programa.bloques[ctx.traza.pasos[i].indiceBloque];
    if (!b) return [];
    const propuesto = 'G54';
    const dx: Diagnostico = {
      codigo: 'E080',
      gravedad: 'aviso',
      rango: rangoDelBloque(b),
      indiceBloque: b.indice,
      que: `El primer movimiento del programa («${b.texto.trim()}») se hace sin haber elegido antes el origen de la pieza (G54 a G57, o una preselección G92 ${ejes}).`,
      porque: (fresa
        ? `Las cotas de tu programa se miden desde el cero pieza, que fijan los traslados de origen G54 a G57 (con los valores de la tabla de orígenes de la máquina, ${paginaDe(ctx.dialecto, 'traslados')}) o la preselección de cotas G92 (${paginaDe(ctx.dialecto, 'g92')}). ` +
          `Si el programa no elige ninguno, el CNC usa el que esté seleccionado: un traslado de origen se mantiene activo hasta que se seleccione otro o se haga una búsqueda de referencia máquina (G74) en modo manual, incluso tras apagar y encender el CNC (${paginaDe(ctx.dialecto, 'traslados')}). `
        : 'Las cotas de tu programa se miden desde el cero pieza, que fijan los traslados de origen G54 a G57 (con los valores de la tabla de orígenes de la máquina) o la preselección de cotas G92 (págs. 266, 268 y 269). ' +
          'Si el programa no elige ninguno, el CNC usa el que esté seleccionado: un traslado de origen se mantiene activo hasta que se seleccione otro o se haga una búsqueda de referencia máquina en modo MANUAL, incluso tras apagar y encender el CNC (pág. 269), y una búsqueda de referencia en modo manual hace perder el cero pieza (pág. 264). ') +
        `Es decir, tu programa trabajaría con el cero que dejó el último que usó la máquina, que puede no estar en tu pieza. G58 y G59 no bastan: se suman al traslado absoluto que ya esté activo (${paginaDe(ctx.dialecto, 'traslados')}).`,
      como: `Elige el origen de tu pieza al principio del programa, antes del primer movimiento: G54 (o G55 a G57) sola en su bloque (${paginaDe(ctx.dialecto, 'traslados')}), con el traslado medido en la tabla de orígenes, o una preselección G92 ${ejes} si así lo hacéis en clase.`,
      ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
      referencia: referenciaDe(ctx.dialecto, 'traslados'),
    };
    if (esFagor(ctx.dialecto)) return [dx];
    // Haas: el manual no dice qué sistema de coordenadas de trabajo está activo al encender (D-048 en el torno, D-049 en la fresa).
    const idDuda = fresa ? 'D-049' : 'D-048';
    return [{
      ...dx,
      que: `El primer movimiento del programa («${b.texto.trim()}») se hace sin haber elegido antes el sistema de coordenadas de trabajo (G54 a G59).`,
      porque: `Las cotas de tu programa se miden desde el origen de trabajo que elige G54 a G59 (${paginaDe(ctx.dialecto, 'traslados')}). El manual no dice cuál está activo al encender el control, así que tu programa podría trabajar con el origen que dejó el anterior. ${texto('pendiente')}`,
      como: `Elige el origen de tu pieza al principio del programa, antes del primer movimiento: G54 (o G55 a G59) en la línea de arranque seguro, como hacen los ejemplos del manual.`,
      pendiente: true,
      idDuda,
    }];
  },
};
