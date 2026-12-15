import { calcularArco } from '../../nucleo/arcos';
import type { Bloque, Expresion, Programa } from '../../nucleo/ast';
import type { EstadoModal } from '../../nucleo/estado-modal';
import type { DatosArcoIncoherente, MotivoArco, TipoIncidencia } from '../../nucleo/trayectoria';
import { CONVENCION_ARCO_8055T, CONVENCION_ARCO_8055T_G06 } from './arcos';

/*
 * Lectura del perfil de los ciclos G66, G68 y G69 del 8055T, definido entre dos
 * etiquetas del programa (S y E). Reglas de la «Sintaxis de programación de perfiles»
 * (págs. 357, 365 y 374, iguales en los tres ciclos):
 * - El punto inicial no hace falta: son X, Z del ciclo.
 * - El primer bloque y el último llevan etiqueta (S y E).
 * - Cotas absolutas e incrementales; rectas, arcos, redondeos (G36) y chaflanes (G39).
 * - No se permiten imagen espejo, escala, giro ni traslados de origen (norma 2), bloques
 *   de alto nivel ni programación paramétrica (norma 3), ni otros ciclos fijos (norma 4).
 * - Funciones admitidas: G00, G01, G02, G03, G06, G08, G09, G36, G39, G53, G70, G71, G90,
 *   G91 y G93. G05, G07 y G50 se admiten y se ignoran; también F, S, T, D y M.
 * Lo que el manual prohíbe (normas 2, 3 y 4, etiquetas) da `cicloInvalido`. Una función que
 * no está en la lista de admitidas no tiene un error escrito en el manual: se ignora y el
 * ciclo lo avisa (`ignoradas`, D-025). Las funciones admitidas que la herramienta
 * no simula (G08, G09, G53, G93, cotas polares, G36/G39 con arcos) dan `noSimulado`: sin
 * perfil exacto no se dibuja el ciclo.
 */

/** Punto interno (mm; X en radio). */
export interface PuntoZX { z: number; x: number }
export type TramoPerfil =
  | { tipo: 'recta'; desde: PuntoZX; hasta: PuntoZX }
  | { tipo: 'arco'; desde: PuntoZX; hasta: PuntoZX; centro: PuntoZX; sentido: 'horario' | 'antihorario' };

export type LecturaPerfil =
  | {
    ok: true;
    tramos: TramoPerfil[];
    /** Índices del primer y del último bloque del perfil (etiquetas S y E). */
    bloques: { desde: number; hasta: number };
    /** Funciones que no están en la lista de la sintaxis de perfiles: se ignoran (D-025). */
    ignoradas: string[];
  }
  | { ok: false; tipo: TipoIncidencia; detalle: string; arco?: DatosArcoIncoherente };

const MM_POR_PULGADA = 25.4;
const ADMITIDAS = new Set(['G00', 'G01', 'G02', 'G03', 'G06', 'G08', 'G09', 'G36', 'G39', 'G53', 'G70', 'G71', 'G90', 'G91', 'G93']);
const IGNORADAS = new Set(['G05', 'G07', 'G50']);
const NO_SIMULADAS: Record<string, string> = {
  G08: 'la circunferencia tangente (G08)', G09: 'la circunferencia por tres puntos (G09)',
  G53: 'la programación respecto al cero máquina (G53)', G93: 'la preselección del origen polar (G93)',
};
const CICLOS = new Set(['G60', 'G61', 'G62', 'G63', 'G66', 'G68', 'G69', 'G81', 'G82', 'G83', 'G84', 'G85', 'G86', 'G87', 'G88', 'G89']);
const TRANSFORMACIONES: Record<string, string> = {
  G11: 'imagen espejo', G12: 'imagen espejo', G13: 'imagen espejo', G14: 'imagen espejo',
  G72: 'cambio de escala', G73: 'giro del sistema de coordenadas',
  G54: 'traslado de origen', G55: 'traslado de origen', G56: 'traslado de origen', G57: 'traslado de origen',
  G58: 'traslado de origen', G59: 'traslado de origen', G92: 'preselección de cotas (traslado de origen)',
};
/** Letras que el ciclo ignora dentro del perfil (pág. 357). */
const LETRAS_IGNORADAS = new Set(['F', 'S', 'T', 'D', 'M', 'N']);

const nombreG = (v: number): string => `G${Number.isInteger(v) && v >= 0 ? String(v).padStart(2, '0') : String(v)}`;

/** Valor literal de una palabra, o null si usa parámetros o expresiones (programación paramétrica). */
function literal(e: Expresion): number | null {
  if (e.tipo === 'numero') return e.valor;
  if (e.tipo === 'unaria' && e.op === '-' && e.arg.tipo === 'numero') return -e.arg.valor;
  return null;
}

/**
 * Lee el perfil entre las etiquetas `N<S>` y `N<E>`. `inicio` es el punto (X, Z) del ciclo
 * ya en unidades internas; `pag` es la página de la sintaxis de perfiles del ciclo.
 */
export function leerPerfil(
  programa: Programa, e: EstadoModal, S: number, E: number, inicio: PuntoZX, codigo: string, pag: number, tolerancia: number,
): LecturaPerfil {
  const invalido = (detalle: string): LecturaPerfil => ({ ok: false, tipo: 'cicloInvalido', detalle: `${codigo}: ${detalle}; el CNC no lo admite (pág. ${pag}).` });
  const noSimulado = (detalle: string): LecturaPerfil => ({ ok: false, tipo: 'noSimulado', detalle: `${codigo}: ${detalle}. No se dibuja el ciclo.` });
  const iS = programa.etiquetas.get(`N${S}`);
  const iE = programa.etiquetas.get(`N${E}`);
  if (iS === undefined) return invalido(`no existe el bloque con la etiqueta N${S} (S) donde empieza el perfil`);
  if (iE === undefined) return invalido(`no existe el bloque con la etiqueta N${E} (E) donde acaba el perfil`);
  if (iE < iS) return invalido(`el bloque N${E} (E, fin del perfil) está antes que el N${S} (S, inicio)`);

  let movimiento = e.movimiento;
  let incremental = e.cotas === 'incrementales';
  let pulgadas = e.unidades === 'pulgadas';
  const mm = (v: number): number => (pulgadas ? v * MM_POR_PULGADA : v);
  let pos: PuntoZX = inicio;
  const tramos: TramoPerfil[] = [];
  const ignoradas: string[] = [];
  /** Redondeo o chaflán pedido al final del último tramo (se hace al conocer el siguiente). */
  type Esquina = { tipo: 'G36' | 'G39'; r: number; linea: number };
  let esquina: Esquina | null = null;

  const aplicarEsquina = (siguiente: TramoPerfil): string | null => {
    if (!esquina) return null;
    const ant = tramos[tramos.length - 1];
    const que = esquina.tipo === 'G36' ? 'el redondeo G36' : 'el chaflán G39';
    if (!ant || ant.tipo !== 'recta' || siguiente.tipo !== 'recta') return `${que} entre tramos que no son rectas no se simula`;
    const v = ant.hasta;
    const l1 = Math.hypot(v.z - ant.desde.z, v.x - ant.desde.x);
    const l2 = Math.hypot(siguiente.hasta.z - v.z, siguiente.hasta.x - v.x);
    const u1 = { z: (v.z - ant.desde.z) / l1, x: (v.x - ant.desde.x) / l1 };
    const u2 = { z: (siguiente.hasta.z - v.z) / l2, x: (siguiente.hasta.x - v.x) / l2 };
    const giro = u1.z * u2.x - u1.x * u2.z;
    if (Math.abs(giro) < 1e-9) return `${que} en una esquina sin ángulo no se simula`;
    // G39: «distancia desde el final del desplazamiento programado hasta el punto en que se
    // quiere realizar el chaflán» (pág. 309), en las dos rectas. G36: arco de radio R tangente
    // a las dos (pág. 307).
    const angulo = Math.acos(Math.max(-1, Math.min(1, u1.z * u2.z + u1.x * u2.x)));
    const d = esquina.tipo === 'G39' ? esquina.r : esquina.r * Math.tan(angulo / 2);
    if (d > l1 + 1e-9 || d > l2 + 1e-9) return `${que} no cabe en los tramos de la esquina`;
    const t1 = { z: v.z - u1.z * d, x: v.x - u1.x * d };
    const t2 = { z: v.z + u2.z * d, x: v.x + u2.x * d };
    ant.hasta = t1;
    if (esquina.tipo === 'G39') tramos.push({ tipo: 'recta', desde: t1, hasta: t2 });
    else {
      // Centro hacia el lado del giro (izquierda en ZX = antihorario, como G03, pág. 294).
      const s = Math.sign(giro);
      const centro = { z: t1.z - s * u1.x * esquina.r, x: t1.x + s * u1.z * esquina.r };
      tramos.push({ tipo: 'arco', desde: t1, hasta: t2, centro, sentido: s > 0 ? 'antihorario' : 'horario' });
    }
    siguiente.desde = t2;
    esquina = null;
    return null;
  };

  for (let i = iS; i <= iE; i++) {
    const b: Bloque = programa.bloques[i];
    const donde = `bloque de la línea ${b.linea}`;
    if (b.errores.length > 0) return noSimulado(`el ${donde} del perfil tiene errores de sintaxis`);
    if (b.sentencia) return invalido(`el ${donde} del perfil es de lenguaje de alto nivel (saltos, llamadas, asignaciones), que no se permite en el perfil (norma 3)`);
    const valores = new Map<string, number>();
    const codigos: string[] = [];
    for (const w of b.palabras) {
      const v = literal(w.valor);
      if (v === null) return invalido(`el ${donde} usa programación paramétrica («${w.texto}»), que no se permite en el perfil (norma 3)`);
      if (w.letra === 'G') codigos.push(nombreG(v));
      else if (!LETRAS_IGNORADAS.has(w.letra)) valores.set(w.letra, v);
    }
    let g06 = false;
    let nuevaEsquina: Esquina | null = null;
    for (const c of codigos) {
      if (CICLOS.has(c)) return invalido(`el ${donde} programa el ciclo fijo ${c}: en el perfil no pueden programarse otros ciclos fijos (norma 4)`);
      if (TRANSFORMACIONES[c]) return invalido(`el ${donde} programa ${c} (${TRANSFORMACIONES[c]}), que no se permite en el perfil (norma 2)`);
      if (IGNORADAS.has(c)) continue;
      if (!ADMITIDAS.has(c)) {
        if (!ignoradas.includes(c)) ignoradas.push(c);
        continue;
      }
      if (NO_SIMULADAS[c]) return noSimulado(`${NO_SIMULADAS[c]} del ${donde} no se simula dentro del perfil`);
      if (c === 'G00' || c === 'G01' || c === 'G02' || c === 'G03') movimiento = c;
      else if (c === 'G90') incremental = false;
      else if (c === 'G91') incremental = true;
      else if (c === 'G70') pulgadas = true;
      else if (c === 'G71') pulgadas = false;
      else if (c === 'G06') g06 = true;
      else if (c === 'G36' || c === 'G39') {
        const r = valores.get('R');
        if (r === undefined || r <= 0) return invalido(`${c} del ${donde} necesita un valor R positivo (págs. 307 y 309)`);
        nuevaEsquina = { tipo: c, r: mm(r), linea: b.linea };
        valores.delete('R');
      }
    }
    const otras = [...valores.keys()].filter((l) => !['X', 'Z', 'I', 'K', 'R', 'Q'].includes(l));
    if (otras.length > 0) return noSimulado(`la letra ${otras.join(', ')} del ${donde} no se simula dentro del perfil`);
    if (valores.has('Q') || (valores.has('R') && (movimiento === 'G00' || movimiento === 'G01'))) {
      return noSimulado(`las cotas polares del ${donde} no se simulan dentro del perfil`);
    }
    const mueve = valores.has('X') || valores.has('Z');
    if (!mueve) {
      if (valores.has('I') || valores.has('K') || valores.has('R')) return noSimulado(`el arco del ${donde} no mueve los ejes (circunferencia completa) y no se simula en el perfil`);
      if (nuevaEsquina) esquina = nuevaEsquina;
      continue;
    }
    const cx = (v: number): number => mm(e.cotaX === 'diametro' ? v / 2 : v);
    const hasta: PuntoZX = {
      z: valores.has('Z') ? (incremental ? pos.z + mm(valores.get('Z')!) : mm(valores.get('Z')!)) : pos.z,
      x: valores.has('X') ? (incremental ? pos.x + cx(valores.get('X')!) : cx(valores.get('X')!)) : pos.x,
    };
    if (Math.hypot(hasta.z - pos.z, hasta.x - pos.x) < 1e-9) {
      // Bloque que repite el punto inicial (no hace falta programarlo, pág. 357).
      if (nuevaEsquina) esquina = nuevaEsquina;
      continue;
    }
    if (movimiento === null) return noSimulado(`el ${donde} mueve los ejes sin G00, G01, G02 ni G03 activa`);
    let tramo: TramoPerfil;
    if (movimiento === 'G00' || movimiento === 'G01') {
      tramo = { tipo: 'recta', desde: pos, hasta };
    } else {
      const sentido = movimiento === 'G02' ? 'horario' : 'antihorario';
      const conCentro = valores.has('I') || valores.has('K');
      if (conCentro && !(valores.has('I') && valores.has('K'))) {
        return { ok: false, tipo: 'arcoIncoherente', detalle: `${codigo}: el arco del ${donde} necesita I y K aunque valgan cero (pág. 295). No se dibuja el ciclo.`, arco: { motivo: 'centroIncompleto', faltan: ['I', 'K'].filter((l) => !valores.has(l)), plano: 'ZX' } };
      }
      if (!conCentro && !valores.has('R')) {
        return { ok: false, tipo: 'arcoIncoherente', detalle: `${codigo}: el arco del ${donde} no tiene centro (I, K) ni radio (R). No se dibuja el ciclo.`, arco: { motivo: 'sinCentroNiRadio', plano: 'ZX' } };
      }
      const r = calcularArco({
        desde: { x: pos.x, y: 0, z: pos.z }, hasta: { x: hasta.x, y: 0, z: hasta.z }, plano: 'ZX', sentido,
        convencion: g06 ? CONVENCION_ARCO_8055T_G06 : CONVENCION_ARCO_8055T,
        ...(conCentro ? { centro: { i: mm(valores.get('I')!), k: mm(valores.get('K')!) } } : { radio: mm(valores.get('R')!) }),
      }, tolerancia);
      if (!r.ok) {
        const motivo: MotivoArco = r.motivo === 'datosInsuficientes' && !conCentro ? 'circuloCompletoConR' : r.motivo;
        const arco: DatosArcoIncoherente = {
          motivo, plano: 'ZX', tolerancia,
          ...(r.radioInicio !== undefined ? { radioInicio: r.radioInicio } : {}),
          ...(r.radioFin !== undefined ? { radioFin: r.radioFin } : {}),
          ...(motivo === 'puntoFueraCircunferencia' && r.error !== undefined ? { diferencia: r.error } : {}),
        };
        return { ok: false, tipo: 'arcoIncoherente', detalle: `${codigo}: el arco del ${donde} no es coherente (${r.motivo}). No se dibuja el ciclo.`, arco };
      }
      tramo = { tipo: 'arco', desde: pos, hasta, centro: { z: r.centro.z, x: r.centro.x }, sentido };
    }
    const fallo = aplicarEsquina(tramo);
    if (fallo) return noSimulado(fallo);
    tramos.push(tramo);
    pos = hasta;
    if (nuevaEsquina) esquina = nuevaEsquina;
  }
  if (esquina) return noSimulado(`el redondeo o chaflán del último bloque del perfil no tiene tramo siguiente`);
  if (tramos.length === 0) return invalido('el perfil entre las etiquetas S y E no tiene ningún desplazamiento');
  return { ok: true, tramos, bloques: { desde: iS, hasta: iE }, ignoradas };
}
