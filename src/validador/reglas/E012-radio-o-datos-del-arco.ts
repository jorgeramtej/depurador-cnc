import type { Referencia } from '../../dialectos/esquema';
import type { Bloque } from '../../nucleo/ast';
import type { DatosArcoIncoherente } from '../../nucleo/trayectoria';
import { esFagor, manualDe, paginaDe, referenciaDe } from '../paginas';
import { texto } from '../textos';
import { conFragmentosCambiados, ejemploSinErrores, numeroParaBloque } from '../bloques';
import { codigoDeArcoIncoherente, diagnosticosDeIncidencias, rangoDeIncidencia, type ContextoValidacion, type Diagnostico, type Regla } from '../regla';
import { numeroEs } from '../../comun/formato';

/** Letras de las cotas del centro según el plano (I para X, J para Y y K para Z). */
const CENTRO_DEL_PLANO = { XY: 'I y J', ZX: 'I y K', YZ: 'J y K' } as const;

const valido = (ctx: ContextoValidacion, t: string): string | undefined => (ejemploSinErrores(t, ctx.dialecto) ? t : undefined);
const mm = (n: number): string => numeroParaBloque(n);

/** R del bloque: su palabra y su valor numérico si es un número escrito. */
function palabraR(b: Bloque | undefined): { rango: { colIni: number; colFin: number }; valor: number } | undefined {
  const w = b?.palabras.find((p) => p.letra === 'R');
  return w && w.valor.tipo === 'numero' ? { rango: w.rango, valor: w.valor.valor } : undefined;
}

/** Páginas del manual de Haas donde se explican el centro (I, J, K) y el radio (R) de G02 y G03. */
const ARCOS_HAAS = {
  'HAAS-TORNO': { paginas: 'págs. 363-365', pagina: 363 },
  'HAAS-FRESA': { paginas: 'págs. 359-360', pagina: 359 },
} as const;

/**
 * Arco imposible en un control Haas. El manual no dice que el control dé alarma en ninguno de estos casos, así que
 * es un aviso pendiente de validar (D-057). Lo único que sí dice: si solo se da I o K, la otra vale cero (torno,
 * pág. 365); y en la fresa, un círculo completo no se puede hacer con R (pág. 359). No se reutiliza el texto de Fagor,
 * donde las dos cotas del centro son obligatorias.
 */
function diagnosticoHaas(ctx: ContextoValidacion, a: DatosArcoIncoherente, b: Bloque | undefined, base: Pick<Diagnostico, 'rango' | 'indiceBloque'>): Diagnostico {
  const d = ctx.dialecto;
  const manual = manualDe(d) === 'HAAS-TORNO' ? 'HAAS-TORNO' : 'HAAS-FRESA';
  const { paginas, pagina } = ARCOS_HAAS[manual];
  const fresa = manual === 'HAAS-FRESA';
  const ik = CENTRO_DEL_PLANO[a.plano ?? (fresa ? 'XY' : 'ZX')];
  const textoBloque = b?.texto.trimEnd() ?? '';
  const noDice = `El manual de Haas no dice que el control dé una alarma en este caso ni qué hace con el arco. ${texto('pendiente')}`;
  const comun = {
    codigo: 'E012', gravedad: 'aviso' as const, ...base, pendiente: true, idDuda: 'D-057',
    referencia: { manual, pagina, seccion: '7.1.3 G02/G03 Interpolación circular' } as Referencia,
  };
  switch (a.motivo) {
    case 'radioPequeno': {
      if (a.radioProgramado !== undefined && a.mediaCuerda !== undefined) {
        const r = palabraR(b);
        const propuesto = r ? valido(ctx, conFragmentosCambiados(textoBloque, [{ ...r.rango, nuevo: `R${r.valor < 0 ? '-' : ''}${mm(Math.ceil(a.mediaCuerda * 1000) / 1000)}` }])) : undefined;
        return {
          ...comun,
          que: `El radio R${mm(a.radioProgramado)} es menor que la mitad de la cuerda (${numeroEs(a.mediaCuerda)} mm): no hay ningún arco de ese radio entre el punto inicial y el final.`,
          porque: `Con R, el control calcula el centro a partir de los dos puntos y del radio (${paginas}). La cuerda mide ${numeroEs(a.mediaCuerda * 2)} mm, así que el radio tiene que ser como mínimo la mitad, ${numeroEs(a.mediaCuerda)} mm. ${noDice}`,
          como: `Aumenta R hasta media cuerda o más, o revisa las cotas del punto final por si hay una errata. El signo de R elige entre el arco de 180º o menos (positivo) y el mayor (negativo), ${paginas}.`,
          ...(propuesto ? { ejemplo: propuesto } : {}),
        };
      }
      return {
        ...comun,
        que: `El radio del arco es nulo: el centro (${ik}) coincide con el punto de partida.`,
        porque: `${ik} son la distancia desde el punto de inicio hasta el centro del arco (${paginas}). En el torno, si solo se da I o K, la otra se toma como cero (pág. 365); pero con todas a cero el centro está en el propio punto de partida y no hay circunferencia que dibujar. ${noDice}`,
        como: `Escribe en ${ik} la distancia, medida desde el punto de partida, hasta el centro del arco.`,
      };
    }
    case 'circuloCompletoConR': {
      const r = palabraR(b);
      const propuesto = r ? valido(ctx, conFragmentosCambiados(textoBloque, [{ ...r.rango, nuevo: `${ik[0]}${mm(Math.abs(r.valor))} ${ik[4]}0` }])) : undefined;
      return {
        ...comun,
        que: 'Una circunferencia completa no se puede programar con R: el punto final es el mismo que el de partida.',
        porque: fresa
          ? `El manual de la fresa Haas lo dice así: para cortar un círculo completo hay que usar I, J o K, y con R «no funcionará» (${paginas}). Con R el control calcula el centro a partir de los dos puntos, y si coinciden no hay una solución única. ${noDice}`
          : `Con R el control calcula el centro a partir de los dos puntos y del radio (${paginas}); si el punto final coincide con el de partida no hay una solución única. El manual del torno Haas no trata la circunferencia completa. ${noDice}`,
        como: `Sustituye R por el centro del círculo con ${ik}, medidos desde el punto de partida (${paginas}). Si solo quieres un arco, cambia el punto final para que sea distinto del de partida.`,
        ...(propuesto ? { ejemplo: propuesto } : {}),
      };
    }
    default:
      return {
        ...comun,
        que: 'El arco no lleva ni centro (I, J, K) ni radio (R): no hay datos para calcularlo.',
        porque: `Con solo el punto final hay infinitos arcos posibles. Hay que dar el centro con ${ik} (desde el punto de partida; si solo escribes una de las dos, la otra vale cero) o el radio con R (${paginas}). ${noDice}`,
        como: `Programa el centro con ${ik} o el radio con R. Con R, el signo positivo elige el arco de 180º o menos y el negativo el mayor.`,
      };
  }
}

function diagnostico(ctx: ContextoValidacion, a: DatosArcoIncoherente, b: Bloque | undefined, base: Pick<Diagnostico, 'rango' | 'indiceBloque'>): Diagnostico {
  if (!esFagor(ctx.dialecto)) return diagnosticoHaas(ctx, a, b, base);
  const comun = { codigo: 'E012', gravedad: 'error' as const, ...base };
  const texto = b?.texto.trimEnd() ?? '';
  const d = ctx.dialecto;
  const fresa = d.tipo === 'fresa';
  const pc = paginaDe(d, 'centro');
  const pr = paginaDe(d, 'radio');
  const REF_CENTRO = referenciaDe(d, 'centro');
  const REF_RADIO = referenciaDe(d, 'radio');
  const ik = CENTRO_DEL_PLANO[a.plano ?? (fresa ? 'XY' : 'ZX')];
  switch (a.motivo) {
    case 'radioPequeno': {
      if (a.radioProgramado !== undefined && a.mediaCuerda !== undefined) {
        const r = palabraR(b);
        // Con media cuerda como radio el arco es una semicircunferencia: la solución mínima. Se conserva el signo de R.
        const propuesto = r ? valido(ctx, conFragmentosCambiados(texto, [{ ...r.rango, nuevo: `R${r.valor < 0 ? '-' : ''}${mm(Math.ceil(a.mediaCuerda * 1000) / 1000)}` }])) : undefined;
        return {
          ...comun,
          que: `El radio R${mm(a.radioProgramado)} es menor que la mitad de la cuerda (${numeroEs(a.mediaCuerda)} mm): no hay ningún arco de ese radio entre el punto inicial y el final.`,
          porque: `Con R, el CNC calcula el centro a partir de los dos puntos y del radio (${pr}). La distancia en línea recta entre el punto inicial y el final (la cuerda) mide ${numeroEs(a.mediaCuerda * 2)} mm, así que el radio tiene que ser como mínimo la mitad de esa distancia, ${numeroEs(a.mediaCuerda)} mm (con justo la mitad, el arco es una semicircunferencia). ` +
            `Con R${mm(a.radioProgramado)} el círculo es demasiado pequeño para llegar al punto final.`,
          como: `Aumenta R hasta media cuerda o más, o revisa las cotas del punto final por si hay una errata. Recuerda que el signo de R elige entre el arco menor y el mayor de 180º (${pr}).`,
          ...(propuesto ? { ejemplo: propuesto } : {}),
          referencia: REF_RADIO,
        };
      }
      return {
        ...comun,
        que: `El radio del arco es nulo: el centro (${ik}) coincide con el punto de partida.`,
        porque: `${ik} son incrementales desde el punto de partida (${pc}). ${fresa ? `Si no se programan, el CNC les da el valor cero (${pc}). ` : ''}Con ${ik} a cero el centro está en el propio punto de partida, el radio vale cero y no hay circunferencia que dibujar.`,
        como: `Escribe en ${ik} la distancia (en radio) desde el punto de partida hasta el centro del arco.`,
        referencia: REF_CENTRO,
      };
    }
    case 'centroIncompleto': {
      const faltan = a.faltan ?? [];
      const lista = faltan.join(' y ');
      const propuesto = valido(ctx, `${texto} ${faltan.map((l) => `${l}0`).join(' ')}`.trim());
      return {
        ...comun,
        que: `Al arco le falta ${lista}: en el plano ${a.plano ?? 'de trabajo'} las dos cotas del centro (I y K) son obligatorias.`,
        porque: `En el ${manualDe(d)} las cotas del centro se programan siempre, aunque valgan cero (${pc}). El manual exige las dos cotas del centro del plano. ` +
          'I y K son incrementales desde el punto de partida y van en radio.',
        como: `Añade ${lista} al bloque; si el centro está alineado con el punto de partida, escribe ${faltan.map((l) => `${l}0`).join(' ')} (aunque valga cero).`,
        ...(propuesto ? { ejemplo: propuesto } : {}),
        referencia: REF_CENTRO,
      };
    }
    case 'sinCentroNiRadio':
      return {
        ...comun,
        que: 'El arco no tiene datos suficientes: no lleva ni centro (I y K) ni radio (R).',
        porque: `Con solo el punto final hay infinitos arcos posibles. Hay que dar el centro con ${ik} (${fresa ? 'desde el punto de partida' : 'obligatorias aunque valgan cero'}, ${pc}) o el radio con R (${pr}).`,
        como: `Programa el centro con ${ik} (desde el punto de partida y en radio) o el radio con R. Con R, el signo positivo elige el arco menor de 180º y el negativo el mayor.`,
        referencia: REF_CENTRO,
      };
    case 'circuloCompletoConR': {
      const r = palabraR(b);
      const propuesto = r ? valido(ctx, conFragmentosCambiados(texto, [{ ...r.rango, nuevo: `${ik[0]}${mm(Math.abs(r.valor))} ${ik[4]}0` }])) : undefined;
      return {
        ...comun,
        que: 'Una circunferencia completa no se puede programar con R: el punto final es el mismo que el de partida.',
        porque: `Con R el CNC calcula el centro a partir de los dos puntos. Si coinciden, hay infinitas soluciones y el CNC da error (${pr}). Por eso las circunferencias completas se programan con el centro (${ik}).`,
        como: `Sustituye R por el centro del círculo con ${ik}, medidos desde el punto de partida y en radio (${pc}). Si solo quieres un arco, cambia el punto final para que sea distinto del de partida.`,
        ...(propuesto ? { ejemplo: propuesto } : {}),
        referencia: REF_RADIO,
      };
    }
    default:
      return {
        ...comun,
        que: 'El arco no tiene datos suficientes para calcular su centro y su radio.',
        porque: `Un arco necesita el centro (${ik}${fresa ? '' : ', obligatorias aunque valgan cero'}, ${pc}) o el radio R con un punto final distinto del de partida (${pr}).`,
        como: `Revisa que el arco tiene ${ik}, o R, y que el punto final no coincide con el de partida.`,
        referencia: REF_CENTRO,
      };
  }
}

export const E012: Regla = {
  codigo: 'E012',
  titulo: 'Arco: radio menor que media cuerda o datos insuficientes',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const ds = diagnosticosDeIncidencias(ctx, ['arcoIncoherente'], (inc, paso) => {
      const a = inc.arco;
      if (!a || codigoDeArcoIncoherente(a.motivo) !== 'E012') return null;
      return diagnostico(ctx, a, ctx.programa.bloques[paso.indiceBloque], { rango: rangoDeIncidencia(ctx, inc, paso), indiceBloque: paso.indiceBloque });
    });
    // Un arco imposible dentro del perfil de G71/G72 lo notan el ciclo (G71 y G70) y el propio bloque: se avisa una vez, en el arco.
    const vistos = new Set<string>();
    return ds.filter((d) => {
      const clave = `${d.rango.linea}|${d.que}`;
      if (vistos.has(clave)) return false;
      vistos.add(clave);
      return true;
    });
  },
};
