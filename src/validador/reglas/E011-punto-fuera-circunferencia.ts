import type { Bloque } from '../../nucleo/ast';
import { evaluar } from '../../nucleo/evaluador';
import type { PasoTraza } from '../../nucleo/interprete';
import { esFagor, paginaDe, referenciaDe } from '../paginas';
import { texto } from '../textos';
import { codigosDelBloque, conFragmentosCambiados, ejemploSinErrores, numeroParaBloque } from '../bloques';
import { figuraArco } from '../figuras/arco';
import { codigoDeArcoIncoherente, diagnosticosDeIncidencias, rangoDeIncidencia, type ContextoValidacion, type Diagnostico, type Regla } from '../regla';
import { numeroEs } from '../../comun/formato';

/** Letras de las cotas del centro según el plano (8055M, pág. 83): I para X, J para Y y K para Z. */
const CENTRO_DEL_PLANO = { XY: ['I', 'J'], ZX: ['I', 'K'], YZ: ['J', 'K'] } as const;

/** Medidas del arco en la prosa: cuatro decimales, para comparar con la tolerancia (0,01 mm por defecto). */
const mm = (n: number | undefined): string => (n === undefined ? '?' : numeroEs(n, 4));

/**
 * Bloque corregido: se mantiene el centro (I, K) y se lleva el punto final sobre la circunferencia,
 * en la misma dirección en la que estaba. Solo para un G02/G03 en cotas absolutas, en mm y en el plano ZX
 * (el del torno) con I y K como números; en otro caso no se propone nada.
 */
function ejemploDelArco(ctx: ContextoValidacion, b: Bloque, paso: PasoTraza, radio: number): string | undefined {
  const antes = paso.antes;
  if (antes.cotas !== 'absolutas' || antes.unidades !== 'mm' || antes.plano !== 'ZX') return undefined;
  if (!codigosDelBloque(b, ctx.dialecto).codigos.some((c) => c.def?.trayectoria === 'arcoHorario' || c.def?.trayectoria === 'arcoAntihorario')) return undefined;
  const valor = (letra: string): number | undefined => {
    const w = b.palabras.find((p) => p.letra === letra);
    const r = w ? evaluar(w.valor, antes.parametros) : undefined;
    return r?.ok ? r.valor : undefined;
  };
  const i = valor('I');
  const k = valor('K');
  const palabraX = b.palabras.find((p) => p.letra === 'X');
  const palabraZ = b.palabras.find((p) => p.letra === 'Z');
  if (i === undefined || k === undefined || (!palabraX && !palabraZ)) return undefined;
  // Centro en coordenadas internas (X en radio); I y K ya vienen en radios y en mm.
  const cx = antes.posicion.x + i;
  const cz = antes.posicion.z + k;
  const fin = paso.despues.posicion;
  const d = Math.hypot(fin.x - cx, fin.z - cz);
  if (d < 1e-9) return undefined;
  const nuevo = { x: cx + ((fin.x - cx) * radio) / d, z: cz + ((fin.z - cz) * radio) / d };
  const factorX = antes.cotaX === 'diametro' ? 2 : 1;
  const cambios = [
    ...(palabraX ? [{ ...palabraX.rango, nuevo: `X${numeroParaBloque(nuevo.x * factorX)}` }] : []),
    ...(palabraZ ? [{ ...palabraZ.rango, nuevo: `Z${numeroParaBloque(nuevo.z)}` }] : []),
  ];
  const propuesto = conFragmentosCambiados(b.texto, cambios).trim();
  return ejemploSinErrores(propuesto, ctx.dialecto) ? propuesto : undefined;
}

/** Centro del arco (punto de partida + I, K) en coordenadas internas, o undefined si I o K no son números. */
function centroDelArco(b: Bloque, paso: PasoTraza): { x: number; z: number } | undefined {
  const valor = (letra: string): number | undefined => {
    const w = b.palabras.find((p) => p.letra === letra);
    const r = w ? evaluar(w.valor, paso.antes.parametros) : undefined;
    return r?.ok ? r.valor : undefined;
  };
  const i = valor('I');
  const k = valor('K');
  if (i === undefined || k === undefined || paso.antes.plano !== 'ZX') return undefined;
  return { x: paso.antes.posicion.x + i, z: paso.antes.posicion.z + k };
}

export const E011: Regla = {
  codigo: 'E011',
  titulo: 'Arco: punto final fuera de la circunferencia (tolerancia)',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    return diagnosticosDeIncidencias(ctx, ['arcoIncoherente'], (inc, paso) => {
      const a = inc.arco;
      if (!a || codigoDeArcoIncoherente(a.motivo) !== 'E011') return null;
      const b = ctx.programa.bloques[paso.indiceBloque];
      const ejemplo = b && a.radioInicio !== undefined ? ejemploDelArco(ctx, b, paso, a.radioInicio) : undefined;
      const centro = b ? centroDelArco(b, paso) : undefined;
      const { radioInicio, radioFin } = a;
      const figura = centro && radioInicio !== undefined && radioFin !== undefined
        ? () => figuraArco({
          desde: paso.antes.posicion, hasta: paso.despues.posicion, centro: { ...centro, y: 0 }, radioInicio, radioFin,
          sentido: paso.despues.movimiento === 'G02' ? 'horario' : 'antihorario', cotaX: paso.antes.cotaX,
        })
        : undefined;
      const fresa = ctx.dialecto.tipo === 'fresa';
      const [l1, l2] = CENTRO_DEL_PLANO[paso.antes.plano];
      const pc = paginaDe(ctx.dialecto, 'centro');
      const pr = paginaDe(ctx.dialecto, 'radio');
      const dx: Diagnostico = {
        codigo: 'E011',
        gravedad: 'error',
        rango: rangoDeIncidencia(ctx, inc, paso),
        indiceBloque: paso.indiceBloque,
        que: `El punto final del arco no está en la circunferencia: el radio al inicio es ${mm(a.radioInicio)} mm, el radio al final es ${mm(a.radioFin)} mm, ` +
          `la diferencia es ${mm(a.diferencia)} mm y la tolerancia es ${mm(a.tolerancia)} mm.`,
        porque: (fresa
          ? `En un arco con ${l1} y ${l2}, el centro se calcula desde el punto de partida: ${l1} y ${l2} son incrementales (se miden desde donde empieza el arco, no desde el cero de la pieza) y van en radio (${pc}); solo con G06 en el bloque se dan como cotas absolutas (pág. 88). `
          : `En un arco con I y K, el centro se calcula desde el punto de partida: I y K son incrementales (se miden desde donde empieza el arco, no desde el cero de la pieza) y van en radio, aunque X esté en diámetros (${pc}). `) +
          'Con ese centro, el punto de partida y el punto final tienen que estar a la misma distancia (el radio). Aquí no lo están: la diferencia supera la tolerancia, así que no hay ningún círculo que pase por los dos puntos con ese centro. ' +
          (fresa
            ? `Suele ser una ${l1} o una ${l2} mal calculada (por ejemplo, medida desde el cero de la pieza en vez de desde el punto de partida) o una cota final equivocada.`
            : 'Suele ser una I o una K mal calculada (por ejemplo, medida desde el cero de la pieza en vez de desde el punto de partida, o escrita en diámetro) o una cota final equivocada.'),
        como: (fresa
          ? `Calcula el centro restando el punto de partida: ${l1} = centro − inicio en el primer eje del plano y ${l2} = centro − inicio en el segundo. `
          : 'Calcula el centro restando el punto de partida: I = Xcentro − Xinicio (en radio, es decir, la mitad si trabajas en diámetros) y K = Zcentro − Zinicio. ') +
          'Después comprueba que la distancia del centro al punto final es igual al radio. ' +
          `Si prefieres no calcular el centro, programa el arco con R (${pr}).`,
        ...(ejemplo ? { ejemplo } : {}),
        ...(figura ? { figura } : {}),
        referencia: referenciaDe(ctx.dialecto, 'centro'),
      };
      // Haas: el manual no da la tolerancia del control ni dice qué hace si el punto final no cae en el círculo (D-057).
      return esFagor(ctx.dialecto) ? dx : {
        ...dx,
        gravedad: 'aviso',
        porque: `El centro se da con ${l1} y ${l2}, medidos desde el punto de partida (${pc}); con él, el punto de partida y el final deben estar a la misma distancia. Aquí no lo están: la diferencia supera la tolerancia de esta herramienta. El manual de Haas no da la tolerancia del control ni dice qué hace cuando no se cumple. ${texto('pendiente')}`,
        como: `Calcula ${l1} y ${l2} restando el punto de partida al centro y comprueba que la distancia del centro al punto final es igual al radio. Si prefieres no calcular el centro, programa el arco con R (${pr}).`,
        pendiente: true,
        idDuda: 'D-057',
      };
    });
  },
};
