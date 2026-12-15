import { esFagor, manualDe, paginaDe, referenciaDe } from '../paginas';
import { texto } from '../textos';
import { codigosDelBloque, ejemploSinErrores } from '../bloques';
import type { Bloque } from '../../nucleo/ast';
import type { ContextoValidacion, Diagnostico, Regla } from '../regla';

/** Avances de ejemplo, solo orientativos y en las unidades activas: mm/min y mm/vuelta, o pulgadas/min y pulgadas/vuelta. */
const EJEMPLO_POR_MINUTO = { mm: 'F100', pulgadas: 'F4.' } as const;
const EJEMPLO_POR_VUELTA = { mm: 'F0.2', pulgadas: 'F0.008' } as const;

/** Código que el dialecto asigna a cada tipo de avance (Haas torno G98/G99, fresa Haas y Fagor G94/G95), a partir de su tabla. */
function codigoDeAvance(ctx: ContextoValidacion, tipo: 'porMinuto' | 'porVuelta'): string {
  const efectos = ctx.dialecto.estadoModal?.grupos?.tipoAvance?.efectos ?? {};
  return Object.entries(efectos).find(([, efecto]) => efecto.tipoAvance === tipo)?.[0] ?? (tipo === 'porMinuto' ? 'G94' : 'G95');
}

/** El acabado G70 usa las F, S y T de los bloques de P a Q (Haas torno, pág. 390): hay avance si alguno lleva una F distinta de cero. */
function fDelPerfil(ctx: ContextoValidacion, llamada: Bloque): boolean {
  const num = (letra: string): number | null => {
    const w = llamada.palabras.find((x) => x.letra === letra);
    return w && w.valor.tipo === 'numero' ? w.valor.valor : null;
  };
  const p = num('P');
  const q = num('Q');
  if (p === null || q === null) return false;
  const desde = ctx.programa.etiquetas.get(`N${p}`);
  const hasta = ctx.programa.etiquetas.get(`N${q}`);
  if (desde === undefined || hasta === undefined) return false;
  return ctx.programa.bloques.slice(desde, hasta + 1).some((b) => b.palabras.some((w) => w.letra === 'F' && !(w.valor.tipo === 'numero' && w.valor.valor === 0)));
}

/**
 * G70 cuyo perfil (P a Q) no lleva F pero cuya llamada G71 o G72 con los mismos P y Q sí la lleva: es el caso del
 * ejemplo O60722 del manual (pág. 395), que no dice qué avance usa entonces el acabado.
 */
function fSoloEnLaLlamada(ctx: ContextoValidacion, g70: Bloque): boolean {
  const num = (b: Bloque, letra: string): number | null => {
    const w = b.palabras.find((x) => x.letra === letra);
    return w && w.valor.tipo === 'numero' ? w.valor.valor : null;
  };
  const p = num(g70, 'P');
  const q = num(g70, 'Q');
  return ctx.programa.bloques.slice(0, g70.indice).some((b) => {
    const ciclo = codigosDelBloque(b, ctx.dialecto).ciclo?.codigo;
    return (ciclo === 'G71' || ciclo === 'G72') && num(b, 'P') === p && num(b, 'Q') === q
      && b.palabras.some((w) => w.letra === 'F' && !(w.valor.tipo === 'numero' && w.valor.valor === 0));
  });
}

/**
 * El bloque está entre P y Q de un G71 o G72 anterior (Haas torno, pág. 391): es la trayectoria del ciclo, que el
 * control lee como datos. Solo se ejecuta como bloque normal si el ciclo no se pudo dibujar (por ejemplo, por un arco
 * imposible, que ya se avisa en su bloque) y entonces la F que falta no es el fallo del programa.
 */
function enPerfilDeCiclo(ctx: ContextoValidacion, b: Bloque): boolean {
  if (esFagor(ctx.dialecto)) return false;
  return ctx.programa.bloques.slice(0, b.indice).some((llamada) => {
    const ciclo = codigosDelBloque(llamada, ctx.dialecto).ciclo?.codigo;
    if (ciclo !== 'G71' && ciclo !== 'G72') return false;
    const num = (letra: string): number | null => {
      const w = llamada.palabras.find((x) => x.letra === letra);
      return w && w.valor.tipo === 'numero' ? w.valor.valor : null;
    };
    const p = num('P');
    const q = num('Q');
    if (p === null || q === null) return false;
    const desde = ctx.programa.etiquetas.get(`N${p}`);
    const hasta = ctx.programa.etiquetas.get(`N${q}`);
    return desde !== undefined && hasta !== undefined && b.indice >= desde && b.indice <= hasta;
  });
}

/**
 * Interpolación (G01, G02, G03 o un ciclo que avanza en trabajo) sin un avance útil: sin F
 * programada o con F0.
 *
 * Es un error por criterio didáctico: el CNC sí se mueve (sin F asume F0, y F0 es el avance
 * máximo de la máquina, parámetro MAXFEED; 8055T pág. 280, 8055M pág. 65), pero cortar al avance máximo es un fallo
 * grave del programa. El texto sigue diciendo lo que hace el CNC.
 * Se avisa una vez por tramo: en el primer bloque que avanza sin F útil, y otra vez solo si
 * después de una F válida se vuelve a quedar sin ella. F es modal, así que el resto de bloques
 * del tramo están igual.
 */
export const E010: Regla = {
  codigo: 'E010',
  titulo: 'Interpolación sin avance programado',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    let avisado = false;
    for (const paso of ctx.traza.pasos) {
      const avance = paso.despues.avance;
      if (avance !== null && avance > 0) { avisado = false; continue; }
      const avanza = paso.segmentos.find((s) => s.tipo === 'lineal' || s.tipo === 'arco');
      if (!avanza || avisado) continue;
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      // La F de la propia llamada al ciclo es su avance (G71 y G72 de Haas, pág. 391): no es una F que falte.
      if (avanza.deCiclo && b.palabras.some((w) => w.letra === 'F' && !(w.valor.tipo === 'numero' && w.valor.valor === 0))) continue;
      if (avanza.deCiclo === 'G70' && fDelPerfil(ctx, b)) continue;
      if (enPerfilDeCiclo(ctx, b)) continue;
      avisado = true;
      const f0 = avance === 0;
      const porVuelta = paso.despues.tipoAvance === 'porVuelta';
      const pa = paginaDe(ctx.dialecto, 'avance');
      const m = manualDe(ctx.dialecto);
      const unidades = paso.despues.unidades === 'pulgadas' ? 'pulgadas' : 'mm';
      const f = (porVuelta ? EJEMPLO_POR_VUELTA : EJEMPLO_POR_MINUTO)[unidades];
      // Con F0 se sustituye la F del bloque o, si la F0 se programó antes, se añade una nueva.
      const palabraF = b.palabras.find((p) => p.letra === 'F');
      const propuesto = palabraF
        ? `${b.texto.slice(0, palabraF.rango.colIni)}${f}${b.texto.slice(palabraF.rango.colFin)}`.trim()
        : `${b.texto.trimEnd()} ${f}`;
      const quien = avanza.deCiclo ? `el ciclo ${avanza.deCiclo}` : (paso.despues.movimiento ?? 'el movimiento');
      const unidad = `${unidades === 'pulgadas' ? 'pulgadas' : 'mm'} ${porVuelta ? 'por vuelta' : 'por minuto'}`;
      const gAvance = codigoDeAvance(ctx, porVuelta ? 'porVuelta' : 'porMinuto');
      const dx: Diagnostico = {
        codigo: 'E010',
        gravedad: 'error',
        rango: { linea: b.linea, colIni: 0, colFin: Math.max(1, b.texto.length) },
        indiceBloque: b.indice,
        que: f0
          ? `El bloque «${b.texto.trim()}» avanza con ${quien} (${unidad}) y programaste F0, que en el ${m} es el avance máximo de la máquina (MAXFEED).`
          : `El bloque «${b.texto.trim()}» avanza con ${quien} (${unidad}) y todavía no has programado ninguna F.`,
        porque: (f0
          ? `Programaste F0, que en el ${m} no es parar: es el avance máximo de la máquina, el que fija el parámetro máquina MAXFEED (${pa}). `
          : `La F es el avance de mecanizado y es modal: se mantiene activa mientras no programes otra (${pa}). Si no programas F, el CNC asume F0, que no es parar sino el avance máximo de la máquina (parámetro máquina MAXFEED, ${pa}). `) +
          `Tu máquina cortaría al avance máximo, mucho más rápido de lo que querías. El rápido G00 no usa F: va a su propio avance (${pa}).`,
        como: `Programa la F antes del primer movimiento de mecanizado o en ese mismo bloque, en ${unidad} (estás en ${gAvance}). El valor del ejemplo es solo orientativo: usa el que corresponda a tu herramienta y tu material.`,
        ejemplo: ejemploSinErrores(propuesto, ctx.dialecto) ? propuesto : f,
        referencia: referenciaDe(ctx.dialecto, 'avance'),
      };
      // Haas: el manual no dice qué hace el control sin F ni con F0; se avisa como pendiente (D-057).
      // G70 con la F solo en la llamada G71/G72: el manual lo usa en su ejemplo (pág. 395) y no dice qué avance aplica.
      const soloEnLlamada = !esFagor(ctx.dialecto) && avanza.deCiclo === 'G70' && fSoloEnLaLlamada(ctx, b);
      ds.push(esFagor(ctx.dialecto) ? dx : {
        ...dx,
        gravedad: soloEnLlamada ? 'consejo' : 'aviso',
        que: `El bloque «${b.texto.trim()}» avanza con ${quien} (${porVuelta ? 'por vuelta' : 'por minuto'}) y ${f0 ? 'programaste F0' : 'todavía no has programado ninguna F'}.`,
        porque: soloEnLlamada
          ? `Los bloques de P a Q de este acabado no llevan F; la F está solo en la llamada a G71 o G72, que es el avance del desbaste. El propio manual lo hace así en su ejemplo O60722 (pág. 395), pero no dice qué avance usa G70 en ese caso (solo que cualquier F, S o T del bloque de P a Q es válida, pág. 390). ${texto('pendiente')}`
          : `La F es el avance de mecanizado (${pa}). El manual de ${m} no dice qué hace el control cuando falta la F o vale cero. ${texto('pendiente')}`,
        pendiente: true,
        idDuda: 'D-057',
      });
    }
    return ds;
  },
};
