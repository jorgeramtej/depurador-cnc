import type { Bloque, Expresion, Palabra, Programa, Sentencia } from './ast';
import type { DefCiclo, DefCodigo, Dialecto, PuntoAproximacion, Referencia } from '../dialectos/esquema';
import { calcularArco, type ConvencionArco } from './arcos';
import { obligatoriosQueFaltan, type ExpansionCiclo, type ExpansorCiclo } from './ciclos-tipos';
import { aplicarCodigo, aplicarPalabras, ejeLongitudinal, estadoInicial, type EstadoModal, type Posicion } from './estado-modal';
import { evaluar, evaluarCondicion, type ResultadoCondicion, type ResultadoEval } from './evaluador';
import { mezclaLogicaYRelacional, type ReglasMacros } from './evaluador-macros';
import type { Rango } from './tipos';
import type { DatosArcoIncoherente, Incidencia, MotivoArco, Segmento, TipoIncidencia } from './trayectoria';
import { numeroEs } from '../comun/formato';

/** Medida de un arco en un texto: cuatro decimales y coma decimal. */
const mm4 = (n: number | undefined): string => (n === undefined ? '?' : numeroEs(n, 4));

export type { Incidencia, Segmento, TipoIncidencia, TipoSegmento } from './trayectoria';

/**
 * Un paso por bloque EJECUTADO: un bloque dentro de un bucle aparece varias
 * veces, con `ordenEjecucion` creciente. `antes` del paso i es el mismo objeto
 * que `despues` del paso i-1 (los estados son inmutables y se comparten).
 */
export interface PasoTraza {
  /** Bloque del programa. */
  indiceBloque: number;
  /** Posición del paso en la ejecución (0, 1, 2…). */
  ordenEjecucion: number;
  antes: EstadoModal;
  despues: EstadoModal;
  segmentos: Segmento[];
  /** Hechos que detecta el intérprete en este bloque (variable desconocida, límite…). */
  incidencias: Incidencia[];
}

/** `completa` es false si la ejecución se detuvo antes del final (límite, variable desconocida…). */
export interface Traza { pasos: PasoTraza[]; completa: boolean }

/** Límite de bloques ejecutados por defecto del proyecto (protege de bucles infinitos). */
export const LIMITE_BLOQUES_POR_DEFECTO = 100000;

export interface OpcionesInterprete {
  /** Configuración de máquina (claves de `configuracionMaquina` del dialecto). */
  config: Record<string, string>;
  /** Diferencia de radios admitida en los arcos, en mm (por defecto del proyecto: 0.01). */
  toleranciaArco: number;
  /** Bloques ejecutados como máximo (protege de bucles infinitos; por defecto `LIMITE_BLOQUES_POR_DEFECTO`). */
  limiteBloques: number;
  /**
   * Expansor de cada ciclo fijo, por código ('G81'…). Si no se da, se usan los del
   * dialecto (`Dialecto.expansores`). Sin expansor el ciclo no se simula.
   */
  expansores?: Record<string, ExpansorCiclo>;
  /** Tabla de herramientas del alumno (diámetros en mm), para los ciclos que dependen de ella. */
  herramientas?: readonly { numero: number; diametro?: number }[];
}

type Eje = 'x' | 'y' | 'z';
/** Función que modifica los parámetros del ciclo modal activo (8055M, pág. 146). */
const MODIFICA_CICLO = 'G79';
const EJES: readonly Eje[] = ['x', 'y', 'z'];
const LETRA_EJE: Record<Eje, string> = { x: 'X', y: 'Y', z: 'Z' };
/** Letras del centro que corresponden a cada plano (I = X, J = Y, K = Z). */
/** Ejes de cada plano de trabajo. */
const EJES_DEL_PLANO: Record<EstadoModal['plano'], readonly Eje[]> = { XY: ['x', 'y'], ZX: ['z', 'x'], YZ: ['y', 'z'] };
const CENTRO_PLANO: Record<EstadoModal['plano'], readonly ['I' | 'J' | 'K', 'I' | 'J' | 'K']> = {
  XY: ['I', 'J'], ZX: ['K', 'I'], YZ: ['J', 'K'],
};
/** Letras que nombran funciones G y M. */
const LETRAS_CODIGO: ReadonlySet<string> = new Set(['G', 'M']);
const MM_POR_PULGADA = 25.4;

/** Marco de la pila de control: llamada a subrutina o repetición RPT en curso. */
type Marco =
  | { tipo: 'llamada'; llamante: number; localesGuardados: Map<string, number> | null }
  | { tipo: 'rpt'; inicio: number; fin: number; restantes: number; retorno: number };

/**
 * Qué hacer tras un bloque. `tras`: seguir como si acabara de terminar el bloque
 * `indice` (vuelta de una subrutina: el bloque llamante puede cerrar un tramo de RPT).
 */
type Flujo =
  | { tipo: 'seguir' } | { tipo: 'ir'; indice: number } | { tipo: 'tras'; indice: number }
  | { tipo: 'fin' } | { tipo: 'detener' };

/** Fallo que detiene la ejecución del bloque y del programa. */
class Parada {
  constructor(readonly incidencia: Incidencia) {}
}

/** Nombre del código de una palabra G/M: G1 → 'G01', M3 → 'M03', G999 → 'G999'. */
export function nombreCodigo(letra: string, v: number): string {
  return letra + (Number.isInteger(v) && v >= 0 ? String(v).padStart(2, '0') : String(v));
}

function rangoBloque(b: Bloque): Rango {
  return { linea: b.linea, colIni: 0, colFin: Math.max(1, b.texto.length) };
}

function textoFallo(r: { motivo: string; nombre?: string }): string {
  switch (r.motivo) {
    case 'division0': return 'división por cero';
    case 'funcionNoSoportada': return r.nombre ? `operación o función no simulada o fuera de dominio (${r.nombre})` : 'operación no simulada';
    default: return r.motivo;
  }
}

/** Máximo de repeticiones L de un ciclo modal; el manual no da límite (mismo valor que el máximo de picoteos). */
const MAX_REPETICIONES = 10000;
const PENDIENTE_MAQUINA = 'Comportamiento pendiente de validar en la máquina.';

/** ¿Alguna expresión de la sentencia mezcla AND/OR/XOR con un relacional sin corchetes (D-058)? */
function hayMezclaLogica(x: unknown): boolean {
  if (Array.isArray(x)) return x.some(hayMezclaLogica);
  if (typeof x !== 'object' || x === null) return false;
  const o = x as { tipo?: string };
  if (o.tipo === 'binaria' || o.tipo === 'unaria' || o.tipo === 'funcion') return mezclaLogicaYRelacional(x as Expresion);
  return Object.values(x).some(hayMezclaLogica);
}

/** Texto que se añade cuando el caso está pendiente de validar (docs/DUDAS.md). */
const pendienteDe = (idDuda: string | undefined): string => (idDuda ? ` Comportamiento pendiente de validar en la máquina (${idDuda}).` : '');

/**
 * Interpreta un programa y devuelve la traza de ejecución. No lanza
 * excepciones por el contenido del programa: los problemas son incidencias.
 *
 * Decisiones (ver informe de la Tarea 1.8):
 * - Los bloques con borrado «/» se EJECUTAN, como con el conmutador de borrado
 *   desactivado: activarlo es decisión del operador en la máquina (8055T, pág. 246).
 * - Orden en un bloque: códigos G/M (en el orden escrito), palabras F, S, T, D,
 *   movimiento o ciclo, y por último la sentencia de alto nivel.
 * - Posiciones internas: mm y, con `cotaX = diametro`, X en radio.
 */
export function interpretar(p: Programa, d: Dialecto, o: OpcionesInterprete): Traza {
  const pasos: PasoTraza[] = [];
  /** Bloques leídos como datos por los ciclos ejecutados hasta ahora, y los que ya tienen su aviso. */
  const bloquesLeidos: NonNullable<ExpansionCiclo['bloquesLeidos']> = [];
  const avisados = new Set<number>();
  /** Bloque tras el que sigue la ejecución cuando el ciclo recién expandido lo pide (G71 y G72 del torno Haas). */
  let continuaTras: number | null = null;
  const pila: Marco[] = [];
  const sint = d.sintaxis;
  const prefijo = sint.prefijoParametro ?? 'P';
  const locales = sint.parametrosLocales;
  const conLocales = new Set(sint.sentencias?.llamadaConLocales ?? ['PCALL']);
  // Macros Haas: números de variable de uso general; el resto son del sistema y su valor no se conoce.
  const macros = sint.macros;
  const reglas: ReglasMacros | undefined = macros && {
    prefijo,
    esVariableDeUsuario: (nombre) => {
      const n = numeroParametro(nombre);
      return n !== null && macros.variablesUsuario.some(([desde, hasta]) => n >= desde && n <= hasta);
    },
  };
  let estado = estadoInicial(d, o.config);
  let pc = 0;
  let completa = true;

  // ---------- parámetros ----------
  /** Nombre canónico: con `letras`, A → P0 … Z → P25 (8055T, pág. 443). */
  const canonico = (nombre: string): string => {
    if (locales?.letras && /^[A-Z]$/.test(nombre)) {
      const n = locales.primero + nombre.charCodeAt(0) - 65;
      if (n <= locales.ultimo) return `${prefijo}${n}`;
    }
    return nombre;
  };
  const numeroParametro = (nombre: string): number | null => {
    if (!nombre.startsWith(prefijo)) return null;
    const resto = nombre.slice(prefijo.length);
    return /^\d+$/.test(resto) ? Number(resto) : null;
  };
  const esLocal = (canon: string): boolean => {
    const n = numeroParametro(canon);
    return locales !== undefined && n !== null && n >= locales.primero && n <= locales.ultimo;
  };
  /** Alias de letra de un local (P0 → 'A'), para que el evaluador lo encuentre por cualquiera de los dos nombres. */
  const aliasLetra = (canon: string): string | null => {
    if (!locales?.letras || !esLocal(canon)) return null;
    const i = numeroParametro(canon)! - locales.primero;
    return i < 26 ? String.fromCharCode(65 + i) : null;
  };
  const poner = (m: Map<string, number>, canon: string, v: number): void => {
    m.set(canon, v);
    const a = aliasLetra(canon);
    if (a) m.set(a, v);
  };
  const quitarLocales = (m: Map<string, number>): Map<string, number> => {
    const quitados = new Map<string, number>();
    for (const [k, v] of m) {
      if (esLocal(k)) quitados.set(k, v);
    }
    for (const k of [...m.keys()]) if (esLocal(k) || (locales?.letras && /^[A-Z]$/.test(k))) m.delete(k);
    return quitados;
  };

  // ---------- evaluación ----------
  const fallo = (r: Extract<ResultadoEval | ResultadoCondicion, { ok: false }>, que: string, rango: Rango): Parada => {
    if (r.motivo === 'desconocido') {
      // Variable del sistema (Haas): su valor depende de la máquina y no se simula; la trayectoria se corta aquí.
      const causa = r.sistema ? `la variable ${r.nombre ?? ''} es del sistema (o no está documentada) y su valor no se conoce` : `el parámetro ${r.nombre ?? ''} no tiene valor`;
      // Haas: el manual dice que #0 es «indefinido o 0.0 según el contexto» (pág. 328): no se sabe qué valdría una variable sin asignar (D-059).
      const dudaHaas = reglas && !r.sistema;
      return new Parada({
        tipo: 'variableDesconocida',
        detalle: `${que}: ${causa}. La ejecución se detiene aquí.${dudaHaas ? ` El manual no dice qué valor tendría una variable sin asignar (pág. 328). ${PENDIENTE_MAQUINA}` : ''}`,
        rango,
        ...(r.nombre ? { nombre: r.nombre } : {}),
        ...(dudaHaas ? { idDuda: 'D-059' } : {}),
      });
    }
    return new Parada({
      tipo: 'valorNoEvaluable',
      detalle: `${que}: no se puede calcular (${textoFallo(r)}). La ejecución se detiene aquí.${pendienteDe(r.idDuda)}`,
      rango,
      ...(r.idDuda ? { idDuda: r.idDuda } : {}),
    });
  };
  const valor = (e: Expresion, params: ReadonlyMap<string, number>, que: string, rango: Rango): number => {
    const r = evaluar(e, params, reglas);
    if (!r.ok) throw fallo(r, que, rango);
    return r.valor;
  };

  // ---------- un bloque ----------
  const ejecutarBloque = (b: Bloque, antes: EstadoModal): { despues: EstadoModal; segmentos: Segmento[]; incidencias: Incidencia[]; flujo: Flujo } => {
    const incidencias: Incidencia[] = [];
    const segmentos: Segmento[] = [];
    const rb = rangoBloque(b);
    const nota = (tipo: TipoIncidencia, detalle: string, rango: Rango = rb, idDuda?: string, arco?: DatosArcoIncoherente, referencia?: Referencia): void => {
      incidencias.push({ tipo, detalle, rango, ...(idDuda ? { idDuda } : {}), ...(arco ? { arco } : {}), ...(referencia ? { referencia } : {}) });
    };
    let e = antes;
    let flujo: Flujo = { tipo: 'seguir' };

    try {
      // 1. Códigos y valores de las palabras (todos se evalúan antes de cambiar nada).
      const defs: DefCodigo[] = [];
      const valores = new Map<string, number>();
      const palabrasRango = new Map<string, Rango>();
      let repeticion = false;
      let veces: number | null = null;
      const evaluadas = b.palabras.map((w) => valor(w.valor, e.parametros, `Valor de ${w.letra} («${w.texto}»)`, w.rango));
      // Primero el ciclo fijo: sus letras son parámetros aunque coincidan con G o M (M de G81, 8055T pág. 376).
      // Un ciclo del grupo de movimiento (torno Haas: G90, G92, G94) con otro código de su grupo u otro ciclo en el mismo
      // bloque (p. ej. `G90 G00 X20.`, la costumbre de Fagor): no se simula el ciclo y se dibuja lo demás.
      const escritos = b.palabras.map((w, i) => (LETRAS_CODIGO.has(w.letra) ? nombreCodigo(w.letra, evaluadas[i]) : null));
      const enChoque = new Map<string, string>();
      for (const c of d.estadoModal.ciclosDeMovimiento?.codigos ?? []) {
        if (!escritos.includes(c)) continue;
        const grupo = d.codigos.get(c)?.grupoModal;
        const otro = escritos.find((o) => o !== null && o !== c && (d.ciclos.has(o) || (grupo && d.codigos.get(o)?.grupoModal === grupo)));
        if (otro) enChoque.set(c, otro);
      }
      let ciclo: DefCiclo | undefined;
      for (const [i, w] of b.palabras.entries()) {
        const c = LETRAS_CODIGO.has(w.letra) ? d.ciclos.get(nombreCodigo(w.letra, evaluadas[i])) : undefined;
        if (c && !enChoque.has(c.codigo)) ciclo = c;
      }
      const letrasCiclo = new Set(ciclo?.parametros.map((x) => x.letra) ?? []);
      for (const [i, w] of b.palabras.entries()) {
        const v = evaluadas[i];
        const esCodigo = LETRAS_CODIGO.has(w.letra) && (!letrasCiclo.has(w.letra) || d.ciclos.has(nombreCodigo(w.letra, v)));
        if (esCodigo) {
          const nombre = nombreCodigo(w.letra, v);
          const def = d.codigos.get(nombre);
          const choca = enChoque.get(nombre);
          if (def && choca) {
            nota('noSimulado', `${nombre} (${def.descripcion}) no se simula junto a ${choca} en el mismo bloque: ${nombre} es un ciclo del grupo 01, que sigue activo hasta que otro código del grupo lo cambia (pág. 463), y el manual no dice qué hace el control con dos en un bloque. Se dibuja el resto del bloque sin ${nombre}.`, w.rango);
            continue;
          }
          if (!def) { nota('codigoDesconocido', `El código ${nombre} no existe en las tablas de ${d.nombre}; se ignora.`, w.rango); continue; }
          defs.push(def);
        } else if (w.letra === 'N') {
          repeticion = true; // número de repeticiones al final del bloque (8055T, pág. 248; 8055M, pág. 145)
          veces = v;
        } else {
          valores.set(w.letra, v);
          palabrasRango.set(w.letra, w.rango);
        }
      }
      // Ciclo modal (8055M): el bloque de definición sustituye al ciclo activo (pág. 148), sin heredar sus parámetros.
      const defineModal = ciclo?.modal === true;
      if (defineModal) e = { ...e, ciclo: null };
      const modificaCiclo = defs.some((x) => x.codigo === MODIFICA_CICLO);

      if (repeticion && !defineModal && !(antes.ciclo && d.ciclos.get(antes.ciclo.codigo)?.modal)) {
        // 8055T: pág. 248 (solo con subrutina modal); 8055M: pág. 36 (con un ciclo fijo o una subrutina modal).
        const donde = d.id === 'fagor-8055m' ? '8055M, pág. 36' : '8055T, pág. 248';
        const con = d.id === 'fagor-8055m' ? 'un ciclo fijo o una subrutina modal activos' : 'una subrutina modal activa';
        nota('noSimulado', `La repetición de bloque (N al final) solo actúa con ${con} (${donde}); no se simula y el bloque se ejecuta una vez.`);
      }

      // 2. Estado modal: códigos en orden, después F, S, T, D.
      for (const def of defs) {
        if (!def.simulado) {
          const efecto = def.suprimeMovimiento ? '' : ' Si el bloque mueve los ejes, se dibuja el movimiento programado sin su efecto.';
          nota('noSimulado', `${def.codigo} (${def.descripcion}) no se simula.${efecto}`);
        }
        const r = aplicarCodigo(e, def, b.palabras);
        e = r.estado;
        for (const a of r.avisos) nota('noSimulado', a);
      }
      const palabrasEstado: Palabra[] = b.palabras.filter((w) => !LETRAS_CODIGO.has(w.letra) && !letrasCiclo.has(w.letra));
      const letraLongitud = e.reglas.correctorLongitud?.letra;
      if (palabrasEstado.some((w) => w.letra === 'F' || w.letra === 'S' || w.letra === 'T' || w.letra === 'D' || w.letra === letraLongitud)
        || defs.some((x) => x.codigo === e.reglas.cambioDeHerramienta?.codigo)) {
        const r = aplicarPalabras(e, palabrasEstado, defs);
        e = r.estado;
        for (const a of r.avisos) nota('noSimulado', a);
      }

      if (defineModal && e.ciclo) {
        // Cada parámetro guarda el modo G90/G91 vigente al programarlo (págs. 146 y 147).
        const modos: Record<string, 'absolutas' | 'incrementales'> = {};
        for (const l of Object.keys(e.ciclo.parametros)) modos[l] = e.cotas;
        e = { ...e, ciclo: { ...e.ciclo, partida: e.posicion[ejeLongitudinal(e)], modos } };
      }

      // 3. Ciclo fijo o movimiento.
      const cicloActivo = e.ciclo ? d.ciclos.get(e.ciclo.codigo) : undefined;
      if (modificaCiclo) {
        // Pág. 146: en el bloque de G79 no se pueden definir más funciones; el manual no dice qué hace el CNC si se hace (D-039).
        const otras = [...defs.filter((x) => x.codigo !== MODIFICA_CICLO).map((x) => x.codigo), ...(e.ciclo ? [...valores.keys()].filter((l) => !d.ciclos.get(e.ciclo!.codigo)?.parametros.some((x) => x.letra === l)) : [])];
        if (otras.length > 0) nota('pendienteValidar', `${MODIFICA_CICLO} lleva otras funciones en su bloque (${otras.join(', ')}); el manual dice que no se pueden definir (pág. 146) pero no dice si es un error. Se aplica G79 y se mantiene el resto como se programó. Comportamiento pendiente de validar en la máquina.`, undefined, 'D-039');
        e = modificarCiclo(valores, e, nota);
      } else if (cicloActivo?.modal && !defineModal && defs.some((x) => x.usoCotas || x.suprimeMovimiento)) {
        // Las cotas son de ese código (G28, G53, G04, G10…), no una posición en la que repetir el ciclo.
        e = mover(valores, palabrasRango, defs, e, b, nota, segmentos);
      } else if (cicloActivo?.modal) {
        e = ejecutarModal(cicloActivo, defineModal, valores, palabrasRango, defs, veces, e, b, nota, segmentos);
      } else if (ciclo) {
        e = ejecutarCiclo(ciclo, valores, e, b, nota, segmentos);
      } else {
        e = mover(valores, palabrasRango, defs, e, b, nota, segmentos);
      }
      if (continuaTras !== null) {
        // El ciclo ha leído un perfil que no se ejecuta como movimientos (G71 y G72 del torno Haas, pág. 390).
        flujo = { tipo: 'tras', indice: continuaTras };
        continuaTras = null;
      }
      if (defs.some((x) => x.finPrograma)) flujo = { tipo: 'fin' };

      // 4. Sentencia de alto nivel.
      if (b.sentencia) {
        if (reglas && hayMezclaLogica(b.sentencia)) {
          nota('pendienteValidar', 'La expresión mezcla AND, OR o XOR con EQ, NE, GT, LT, GE o LE sin corchetes que los separen. El manual de Haas no da una tabla de precedencia (págs. 333-335) y esta herramienta evalúa los relacionales antes que AND, OR y XOR; para no depender de ello, añade corchetes, por ejemplo [[#1 AND #2] EQ #3] o [#1 AND [#2 EQ #3]]. '+PENDIENTE_MAQUINA, undefined, 'D-058');
        }
        const r = ejecutarSentencia(b.sentencia, e, b, nota);
        e = r.estado;
        if (r.flujo.tipo !== 'seguir') flujo = r.flujo;
      }
    } catch (err) {
      if (!(err instanceof Parada)) throw err;
      incidencias.push(err.incidencia);
      return { despues: antes, segmentos: [], incidencias, flujo: { tipo: 'detener' } };
    }
    return { despues: e, segmentos, incidencias, flujo };
  };

  type Nota = (tipo: TipoIncidencia, detalle: string, rango?: Rango, idDuda?: string, arco?: DatosArcoIncoherente, referencia?: Referencia) => void;

  /** Pasa una cota programada a unidades internas (mm; X en radio si cotaX = diametro). */
  const aInterna = (v: number, e: EstadoModal, eje: Eje | null): number => {
    let r = e.unidades === 'pulgadas' ? v * MM_POR_PULGADA : v;
    if (eje === 'x' && e.cotaX === 'diametro') r /= 2;
    return r;
  };

  const destino = (valores: ReadonlyMap<string, number>, e: EstadoModal, incremental: boolean): Posicion => {
    const p = { ...e.posicion };
    for (const eje of EJES) {
      const v = valores.get(LETRA_EJE[eje]);
      if (v === undefined) continue;
      const interna = aInterna(v, e, eje);
      p[eje] = incremental ? e.posicion[eje] + interna : interna;
    }
    // Letras que son cotas incrementales de un eje (Haas torno: U y W, pág. 219). Si el eje ya lleva su cota en el bloque, no cuentan.
    for (const [letra, eje] of Object.entries(d.interprete.cotasIncrementales?.letras ?? {})) {
      const v = valores.get(letra);
      if (v !== undefined && !valores.has(LETRA_EJE[eje])) p[eje] = e.posicion[eje] + aInterna(v, e, eje);
    }
    return p;
  };

  /** Ejes inciertos sin los `aclarados` (misma referencia si no cambia). */
  const aclarar = (inciertos: ReadonlySet<Eje>, aclarados: readonly Eje[]): ReadonlySet<Eje> => {
    if (!aclarados.some((x) => inciertos.has(x))) return inciertos;
    const n = new Set(inciertos);
    for (const x of aclarados) n.delete(x);
    return n;
  };
  /** Marca los ejes como inciertos y lo anota en el paso. */
  const volverInciertos = (e: EstadoModal, ejes: readonly Eje[], motivo: string, nota: Nota): EstadoModal => {
    if (ejes.length === 0) return e;
    // En el texto se nombran los ejes del plano de trabajo (en el torno, X y Z); si no hay ninguno del plano, todos.
    const delPlano = ejes.filter((x) => EJES_DEL_PLANO[e.plano].includes(x));
    const nombrados = EJES.filter((x) => (delPlano.length > 0 ? delPlano : ejes).includes(x)).map((x) => LETRA_EJE[x]);
    const lista = nombrados.length > 1 ? `${nombrados.slice(0, -1).join(', ')} y ${nombrados[nombrados.length - 1]}` : nombrados[0];
    nota('posicionIncierta', `${motivo}: la posición de ${lista} queda incierta. Los tramos siguientes que dependan de ella se marcan; un movimiento absoluto (G90) o una preselección de esos ejes la vuelve a fijar.`);
    const n = new Set(e.posicionIncierta);
    for (const x of ejes) n.add(x);
    return { ...e, posicionIncierta: n };
  };
  /**
   * Tramo con la marca de posición incierta si parte de un eje incierto o se mueve
   * sobre él. Cuentan los ejes del plano de trabajo (de los que parte el tramo) y los
   * que el tramo mueve: una Y incierta en un torno (plano ZX) no marca un tramo en ZX.
   */
  const tramo = (s: Segmento, e: EstadoModal): Segmento => {
    if (e.posicionIncierta.size === 0) return s;
    const delPlano = EJES_DEL_PLANO[e.plano];
    const afectado = EJES.some((x) => e.posicionIncierta.has(x) && (delPlano.includes(x) || s.desde[x] !== s.hasta[x]));
    return afectado ? { ...s, posicionIncierta: true } : s;
  };

  /**
   * Fin en el punto de aproximación: el punto (X, Y, Z) que programa el ciclo o el
   * código (cotas absolutas), separado por la distancia de seguridad a lo largo de
   * `apx.eje`. Si la distancia vale 0 (o no se programa) el punto se conoce; si no,
   * ese eje queda incierto (el sentido de la separación no se calcula). Un eje de la
   * función que no se programa también queda incierto.
   */
  const finAproximacion = (
    e: EstadoModal, valores: ReadonlyMap<string, number>, apx: PuntoAproximacion,
    letras: readonly string[], que: string, ref: Referencia, nota: Nota,
  ): EstadoModal => {
    const posicion = { ...e.posicion };
    const fijados: Eje[] = [];
    const inciertos: Eje[] = [];
    for (const eje of EJES) {
      const l = LETRA_EJE[eje];
      if (!letras.includes(l)) continue;
      const v = valores.get(l);
      if (v === undefined) { inciertos.push(eje); continue; }
      posicion[eje] = aInterna(v, e, eje);
      const distancia = apx.eje === l ? (valores.get(apx.distancia) ?? 0) : 0;
      if (distancia !== 0) inciertos.push(eje); else fijados.push(eje);
    }
    const r: EstadoModal = { ...e, posicion, posicionIncierta: aclarar(e.posicionIncierta, fijados) };
    return volverInciertos(r, inciertos, `${que} termina en su punto de aproximación (pág. ${ref.pagina}), separado ${apx.distancia} según ${apx.eje} en un sentido que no se calcula`, nota);
  };

  const mover = (
    valores: ReadonlyMap<string, number>, rangos: ReadonlyMap<string, Rango>, defs: readonly DefCodigo[],
    e: EstadoModal, b: Bloque, nota: Nota, segmentos: Segmento[],
  ): EstadoModal => {
    const programados = EJES.filter((x) => valores.has(LETRA_EJE[x]));
    const incrementales = Object.entries(d.interprete.cotasIncrementales?.letras ?? {}).filter(([l, eje]) => valores.has(l) && !valores.has(LETRA_EJE[eje]));
    const hayEjes = programados.length > 0 || incrementales.length > 0;
    const uso = defs.find((x) => x.usoCotas)?.usoCotas;
    if (uso === 'parametros') return e;
    if (uso === 'preseleccion') {
      // Las cotas pasan a ser las del punto actual; son absolutas aunque esté G91. Aclaran los ejes inciertos.
      return hayEjes ? { ...e, posicion: destino(valores, e, false), posicionIncierta: aclarar(e.posicionIncierta, programados) } : e;
    }
    const supresor = defs.find((x) => x.suprimeMovimiento);
    if (supresor && hayEjes) {
      if (supresor.suprimeMovimiento === 'soloTrayectoria') {
        // El punto final es el programado; el camino no se dibuja.
        nota('noSimulado', `La trayectoria de ${supresor.codigo} no se dibuja; la herramienta pasa al punto final programado.`);
        const absolutas = e.cotas === 'absolutas';
        return { ...e, posicion: destino(valores, e, !absolutas), posicionIncierta: absolutas ? aclarar(e.posicionIncierta, programados) : e.posicionIncierta };
      }
      if (supresor.suprimeMovimiento === 'aproximacion' && supresor.aproximacion) {
        const letras = [...supresor.parametros.obligatorios, ...supresor.parametros.opcionales];
        return finAproximacion(e, valores, supresor.aproximacion, letras, supresor.codigo, supresor.referencia, nota);
      }
      return volverInciertos(e, [...programados, ...incrementales.map(([, eje]) => eje)], `${supresor.codigo} (${supresor.descripcion}) mueve a un punto que la simulación no conoce`, nota);
    }
    if (supresor) {
      // Sin cotas: solo se mueve si la tabla lo dice (8055T: G74 sola busca la referencia de todos los ejes, pág. 264).
      return supresor.sinEjes === 'todos'
        ? volverInciertos(e, EJES, `${supresor.codigo} (${supresor.descripcion}) sin ejes mueve todos los ejes`, nota)
        : e;
    }
    const mov = e.movimiento === null ? undefined : d.codigos.get(e.movimiento);
    const tray = mov?.trayectoria;
    // R y Q son cotas polares del movimiento salvo que pertenezcan a otro código del bloque (p. ej. G36 R, pág. 307).
    const deOtros = new Set(defs.filter((x) => x.grupoModal !== 'movimiento').flatMap((x) => [...x.parametros.obligatorios, ...x.parametros.opcionales]));
    const polar = (['R', 'Q'] as const).some((l) => valores.has(l) && !deOtros.has(l)) && mov?.parametros.opcionales.includes('R') === true;
    const esArco = tray === 'arcoHorario' || tray === 'arcoAntihorario';
    // Un arco puede no mover ningún eje (circunferencia completa con I/J/K).
    const hayCentro = esArco && ['I', 'J', 'K'].some((l) => valores.has(l));
    if (!hayEjes && !hayCentro && !(esArco && valores.has('R'))) {
      if ((tray === 'rapido' || tray === 'lineal') && polar) {
        nota('noSimulado', 'Cotas polares (R, Q) o redondeo en un movimiento lineal: no se simulan; la posición no cambia.');
      }
      return e;
    }
    const hasta = destino(valores, e, e.cotas === 'incrementales');
    // Un movimiento absoluto fija los ejes que programa; uno incremental no.
    const conPosicion = (): EstadoModal => ({
      ...e, posicion: hasta,
      posicionIncierta: e.cotas === 'absolutas' ? aclarar(e.posicionIncierta, programados) : e.posicionIncierta,
    });
    if (e.movimiento === null) {
      nota('movimientoIndefinido', 'El bloque mueve los ejes sin función de movimiento activa. Al encender, el movimiento (G00 o G01) depende del parámetro máquina IMOVE (D-008): programe G00 o G01. No se dibuja el tramo.');
      return conPosicion();
    }
    if (!tray) {
      // Torno Haas: tras G80 el grupo 01 se queda en G90, G92 o G94 sin ciclo, y el manual no dice cómo se mueve una cota suelta (D-061).
      if (e.movimiento && d.estadoModal.ciclosDeMovimiento?.codigos.includes(e.movimiento)) nota('noSimulado', `G80 ha anulado el ciclo ${e.movimiento} y no hay otro movimiento activo: escribe G00 o G01 en el bloque. El manual no dice qué haría la máquina (D-061), así que no se dibuja el tramo.`);
      else nota('noSimulado', `La trayectoria de ${e.movimiento} no se simula; no se dibuja el tramo.`);
      return conPosicion();
    }
    if (tray === 'rapido' || tray === 'lineal') {
      for (const l of [',R', ',C'] as const) {
        if (!valores.has(l)) continue;
        nota('noSimulado', `${l === ',R' ? 'Redondeo de esquina (,R)' : 'Chaflán de esquina (,C)'} entre dos movimientos lineales: no se simula; la herramienta sigue por las rectas programadas, sin el tramo que el control insertaría en la esquina.`, rangos.get(l));
      }
      if (polar) {
        nota('noSimulado', 'Cotas polares (R, Q) o redondeo en un movimiento lineal: no se simulan; la posición no cambia.');
        return e;
      }
      // Paso de la rosca si el código lo da con una letra (8055T: L de G33, pág. 310).
      const paso = tray === 'lineal' && mov?.letraPasoRosca ? valores.get(mov.letraPasoRosca) : undefined;
      segmentos.push(tramo({
        tipo: tray, desde: e.posicion, hasta, herramienta: e.herramienta, indiceBloque: b.indice,
        ...(paso !== undefined && paso !== 0 ? { pasoRosca: Math.abs(aInterna(paso, e, null)) } : {}),
      }, e));
      return conPosicion();
    }
    // Arco.
    if (valores.has('Q')) {
      nota('noSimulado', 'Arco en cotas polares (Q): no se simula; la posición no cambia.');
      return e;
    }
    const absoluto = defs.some((x) => x.centroArcoAbsoluto);
    const conv: ConvencionArco = (absoluto ? d.convencionArcoCentroAbsoluto : undefined) ?? d.convencionArco;
    const [l1, l2] = CENTRO_PLANO[e.plano];
    const presentes = (['I', 'J', 'K'] as const).filter((l) => valores.has(l));
    const rangoArco = rangos.get(presentes[0] ?? 'R') ?? rangoBloque(b);
    const sentido = tray === 'arcoHorario' ? 'horario' : 'antihorario';
    let centro: { i?: number; j?: number; k?: number } | undefined;
    if (presentes.length > 0) {
      const faltan = [l1, l2].filter((l) => !valores.has(l));
      if (faltan.length > 0 && conv.centroCompleto) {
        nota('arcoIncoherente', `Falta ${faltan.join(' y ')}: en el plano ${e.plano} hay que programar ${l1} y ${l2} aunque valgan cero (8055T, pág. 295). No se dibuja el arco.`, rangoArco, undefined, { motivo: 'centroIncompleto', faltan, plano: e.plano });
        return conPosicion();
      }
      centro = {};
      // I/J/K: solo se pasan a mm; no a radio (8055T: en radios, pág. 295; con G06 se suponen radios, D-012).
      for (const l of presentes) centro[l.toLowerCase() as 'i' | 'j' | 'k'] = aInterna(valores.get(l)!, e, null);
    } else if (!valores.has('R')) {
      nota('arcoIncoherente', `Arco sin centro ni radio: programe ${l1} y ${l2} (centro) o R (radio). En el 8055T las cotas del centro son obligatorias aunque valgan cero (pág. 295). No se dibuja el arco.`, undefined, undefined, { motivo: 'sinCentroNiRadio', plano: e.plano });
      return conPosicion();
    }
    const radioProg = valores.get('R');
    const r = calcularArco({
      desde: e.posicion, hasta, plano: e.plano, sentido, convencion: conv,
      ...(centro ? { centro } : { radio: aInterna(radioProg!, e, null) }),
    }, o.toleranciaArco);
    if (!r.ok) {
      const detalle = r.motivo === 'puntoFueraCircunferencia'
        ? `El punto final no está en la circunferencia: radio inicial ${mm4(r.radioInicio)} mm, radio final ${mm4(r.radioFin)} mm (diferencia ${mm4(r.error)} mm, tolerancia ${mm4(o.toleranciaArco)} mm).`
        : r.motivo === 'radioPequeno'
          ? 'El radio es demasiado pequeño para unir el punto inicial y el final.'
          : 'Datos insuficientes para el arco (con R, el punto inicial y el final no pueden coincidir).';
      // Aquí no hay centro ni radio sin dar (se comprobó antes): sin centro, `datosInsuficientes` es la circunferencia completa con R (pág. 296).
      const motivo: MotivoArco = r.motivo === 'datosInsuficientes' ? 'circuloCompletoConR' : r.motivo;
      const datos: DatosArcoIncoherente = {
        motivo, plano: e.plano, tolerancia: o.toleranciaArco,
        ...(r.radioInicio !== undefined ? { radioInicio: r.radioInicio } : {}),
        ...(r.radioFin !== undefined ? { radioFin: r.radioFin } : {}),
        ...(motivo === 'puntoFueraCircunferencia' && r.error !== undefined ? { diferencia: r.error } : {}),
        // Con R, `error` es lo que le falta al radio para llegar a media cuerda.
        ...(motivo === 'radioPequeno' && !centro && r.error !== undefined && radioProg !== undefined
          ? { radioProgramado: Math.abs(aInterna(radioProg, e, null)), mediaCuerda: Math.abs(aInterna(radioProg, e, null)) + r.error } : {}),
      };
      nota('arcoIncoherente', `${detalle} No se dibuja el arco.`, rangoArco, undefined, datos);
      return conPosicion();
    }
    segmentos.push(tramo({ tipo: 'arco', desde: e.posicion, hasta, centro: r.centro, sentido, plano: e.plano, herramienta: e.herramienta, indiceBloque: b.indice }, e));
    return conPosicion();
  };

  /** G79: cambia parámetros del ciclo activo sin moverse ni mecanizar (8055M, pág. 146). */
  const modificarCiclo = (valores: ReadonlyMap<string, number>, e: EstadoModal, nota: Nota): EstadoModal => {
    const def = e.ciclo ? d.ciclos.get(e.ciclo.codigo) : undefined;
    if (!e.ciclo || !def) {
      nota('pendienteValidar', `${MODIFICA_CICLO} sin ciclo fijo activo: el manual solo lo describe dentro de la zona de influencia de un ciclo (pág. 146); no hace nada. Comportamiento pendiente de validar en la máquina.`, undefined, 'D-036');
      return e;
    }
    const letras = new Set(def.parametros.map((x) => x.letra));
    const parametros = { ...e.ciclo.parametros };
    const modos = { ...e.ciclo.modos };
    for (const [l, v] of valores) if (letras.has(l)) { parametros[l] = v; modos[l] = e.cotas; }
    return { ...e, ciclo: { ...e.ciclo, parametros, modos } };
  };

  /**
   * Ciclo modal (8055M, págs. 145 y 150): en el bloque de definición se mueve al punto (si lo hay) y se
   * mecaniza; después, cada bloque con movimiento se mueve y mecaniza en el punto alcanzado. `N` repite
   * movimiento y mecanizado; `N0` solo mueve. Un bloque sin movimiento no mecaniza. El expansor recibe el
   * estado con la herramienta en el punto y los parámetros del ciclo sin las cotas del plano.
   */
  const ejecutarModal = (
    ciclo: DefCiclo, definicion: boolean, valores: ReadonlyMap<string, number>, rangos: ReadonlyMap<string, Rango>,
    defs: readonly DefCodigo[], veces: number | null, e: EstadoModal, b: Bloque, nota: Nota, segmentos: Segmento[],
  ): EstadoModal => {
    if (d.estadoModal.ciclosDeMovimiento?.codigos.includes(ciclo.codigo)) return ejecutarCicloDeMovimiento(ciclo, definicion, valores, e, b, nota, segmentos);
    const longitudinal = ejeLongitudinal(e);
    const delPlano = EJES_DEL_PLANO[e.plano];
    // En el bloque de definición la cota del eje longitudinal es el plano de referencia, no un movimiento (pág. 149).
    const moviendo = new Map(valores);
    if (definicion) moviendo.delete(LETRA_EJE[longitudinal]);
    const letrasPlano = new Set(delPlano.map((x) => LETRA_EJE[x]));
    // Ciclos modales Haas (págs. 461-463): L repite, y las letras del ciclo de un bloque posterior cambian sus parámetros.
    const modal = d.interprete.ciclosModales;
    // Con ciclos modales Haas, solo X e Y sitúan el agujero (Z es siempre la profundidad, también con G18 o G19); en el torno, solo X.
    const posicionan = modal ? new Set(modal.letrasPosicion ?? ['X', 'Y']) : letrasPlano;
    if (modal) {
      const l = moviendo.get(modal.letraRepeticion);
      moviendo.delete(modal.letraRepeticion);
      if (l !== undefined) veces = l;
      const cambios = ciclo.parametros.map((x) => x.letra).filter((x) => !posicionan.has(x) && x !== modal.letraRepeticion && moviendo.has(x));
      if (!definicion && e.ciclo && cambios.length > 0) {
        const parametros = { ...e.ciclo.parametros };
        const modos = { ...e.ciclo.modos };
        for (const x of cambios) { parametros[x] = moviendo.get(x)!; modos[x] = e.cotas; }
        e = { ...e, ciclo: { ...e.ciclo, parametros, modos } };
      }
      for (const x of cambios) moviendo.delete(x);
    }
    // Herramienta motorizada (torno Haas, C e Y): el ciclo no se simula, ni en este bloque ni en los siguientes mientras siga activo.
    const letrasNoSimuladas = (modal?.sinSimular?.letras ?? []).filter((l) => valores.has(l) || e.ciclo?.parametros[l] !== undefined);
    // U, W: movimiento incremental entre repeticiones (torno Haas, pág. 463); cuentan los de los ejes que sitúan el ciclo.
    const incrementalesDePosicion = modal ? Object.entries(d.interprete.cotasIncrementales?.letras ?? {}).filter(([l, eje]) => posicionan.has(LETRA_EJE[eje]) && moviendo.has(l)) : [];
    const hayMovimiento = EJES.some((x) => moviendo.has(LETRA_EJE[x])) || incrementalesDePosicion.length > 0;
    if (letrasNoSimuladas.length > 0 && (definicion || hayMovimiento || letrasNoSimuladas.some((l) => valores.has(l)))) {
      nota('noSimulado', `${ciclo.codigo} (${ciclo.nombre}) con ${letrasNoSimuladas.join(' y ')}: ${modal!.sinSimular!.motivo}. No se dibuja el ciclo${hayMovimiento ? ' (sí el posicionamiento en rápido)' : ''}.`);
    }
    if (!definicion && !hayMovimiento) return e;
    if (!modal && !definicion && !delPlano.some((x) => moviendo.has(LETRA_EJE[x]))) {
      nota('pendienteValidar', `El bloque solo mueve el eje longitudinal ${LETRA_EJE[longitudinal]}; se mecaniza como cualquier otro movimiento (pág. 145), pero el manual no lo dice expresamente. Comportamiento pendiente de validar en la máquina.`, undefined, 'D-032');
    }
    if (veces !== null && (!Number.isInteger(veces) || veces < 0 || veces > MAX_REPETICIONES)) {
      nota('cicloInvalido', `En ${ciclo.codigo}, ${modal?.letraRepeticion ?? 'L'}${veces} no es válido: debe ser un número entero de 0 a ${MAX_REPETICIONES} (el manual no da otro límite; este es el de la herramienta). No se dibuja el ciclo.`);
      return e;
    }
    const n = veces === null ? 1 : veces;
    const parametros = new Map<string, number>();
    const activo = e.ciclo?.parametros ?? {};
    for (const [l, v] of Object.entries(activo)) if (!posicionan.has(l)) parametros.set(l, v);
    const incompleto = ciclo.parametros.some((x) => x.obligatorio && !parametros.has(x.letra));
    let mecanizado = false;
    for (let i = 0; i < Math.max(n, 1); i++) {
      if (modal) {
        // El posicionamiento entre agujeros es siempre en rápido (pág. 462); el movimiento modal no cambia.
        const rapido = [...d.codigos.values()].find((x) => x.grupoModal === 'movimiento' && x.trayectoria === 'rapido');
        e = { ...mover(moviendo, rangos, defs, rapido ? { ...e, movimiento: rapido.codigo } : e, b, nota, segmentos), movimiento: e.movimiento };
      } else {
        e = mover(moviendo, rangos, defs, e, b, nota, segmentos);
      }
      if (n === 0 || (incompleto && mecanizado) || letrasNoSimuladas.length > 0) continue;
      mecanizado = true;
      e = ejecutarCiclo(ciclo, parametros, e, b, nota, segmentos);
    }
    return e;
  };

  /**
   * Ciclo del grupo de movimiento activo (torno Haas: G90, G92 y G94, págs. 418-422). En el bloque que lo programa se
   * ejecuta con sus parámetros (si faltan, `cicloIncompleto`); en los siguientes, las letras del ciclo cambian sus
   * parámetros y un bloque con X, Z, U o W (`letrasQueEjecutan`) lo vuelve a ejecutar desde la misma posición de partida,
   * pues el ciclo acaba donde empezó. Una cota nueva anula la alternativa incremental de su eje (X frente a U, Z frente a W).
   */
  const ejecutarCicloDeMovimiento = (
    ciclo: DefCiclo, definicion: boolean, valores: ReadonlyMap<string, number>, e: EstadoModal, b: Bloque, nota: Nota, segmentos: Segmento[],
  ): EstadoModal => {
    const datos = d.estadoModal.ciclosDeMovimiento!;
    const letras = new Set(ciclo.parametros.map((x) => x.letra));
    const incrementales = Object.entries(d.interprete.cotasIncrementales?.letras ?? {});
    const parametros: Record<string, number> = { ...(e.ciclo?.parametros ?? {}) };
    if (!definicion) {
      for (const [l, v] of valores) {
        if (!letras.has(l)) continue;
        parametros[l] = v;
        for (const [inc, eje] of incrementales) {
          if (l === LETRA_EJE[eje]) delete parametros[inc];
          else if (l === inc) delete parametros[LETRA_EJE[eje]];
        }
      }
      if (e.ciclo) e = { ...e, ciclo: { ...e.ciclo, parametros } };
      if (!datos.letrasQueEjecutan.some((l) => valores.has(l))) return e;
    }
    return ejecutarCiclo(ciclo, new Map(Object.entries(parametros)), e, b, nota, segmentos);
  };

  const ejecutarCiclo = (
    ciclo: DefCiclo, valores: ReadonlyMap<string, number>, e: EstadoModal, b: Bloque, nota: Nota, segmentos: Segmento[],
  ): EstadoModal => {
    const parametros: Record<string, number> = {};
    for (const par of ciclo.parametros) {
      const v = valores.get(par.letra);
      if (v !== undefined) parametros[par.letra] = v;
    }
    const faltan = obligatoriosQueFaltan(ciclo, new Set(Object.keys(parametros)), d.interprete.cotasIncrementales?.letras, e.avance !== null).map((x) => x.letra);
    if (faltan.length > 0) {
      // En un ciclo pendiente (p. ej. G88, D-009) que un parámetro sea obligatorio es una
      // lectura del manual: el hecho lleva la duda y el texto de pendiente, y el validador lo
      // deja como mucho en aviso.
      // Lo mismo si lo único que falta son parámetros cuya obligatoriedad es dudosa (R de la fresa Haas, D-051).
      const dudaDelCiclo = ciclo.estado === 'pendiente' ? ciclo.idDuda : undefined;
      const dudasDeLoQueFalta = faltan.map((l) => ciclo.parametros.find((x) => x.letra === l)?.idDuda);
      const dudaDeParametros = dudasDeLoQueFalta.every((x) => x !== undefined) ? dudasDeLoQueFalta[0] : undefined;
      const duda = dudaDelCiclo ?? dudaDeParametros;
      const pendiente = duda ? ` Lectura del manual apuntada en ${duda}. Comportamiento pendiente de validar en la máquina.` : '';
      nota('cicloIncompleto', `Al ciclo ${ciclo.codigo} (${ciclo.nombre}) le falta ${faltan.join(', ')} (manual, pág. ${ciclo.referencia.pagina}). No se ejecuta.${pendiente}`, undefined, duda);
      return e;
    }
    const expansor = (o.expansores ?? d.expansores)?.[ciclo.codigo];
    if (!expansor) {
      const fin = ciclo.terminaEn === 'puntoLlamada'
        ? ` Termina en el punto de llamada (pág. ${ciclo.referenciaFin.pagina}): la posición no cambia.`
        : '';
      nota('noSimulado', `El ciclo ${ciclo.codigo} (${ciclo.nombre}) todavía no se simula: no se dibuja.${fin}`);
      if (ciclo.terminaEn === 'aproximacion' && ciclo.aproximacion) {
        return finAproximacion(e, valores, ciclo.aproximacion, ciclo.parametros.map((x) => x.letra), `El ciclo ${ciclo.codigo}`, ciclo.referenciaFin, nota);
      }
      return e;
    }
    const x = expansor(e, parametros, p, ciclo, { toleranciaArco: o.toleranciaArco, config: o.config, ...(o.herramientas ? { herramientas: o.herramientas } : {}) });
    for (const s of x.segmentos) segmentos.push(tramo({ ...s, indiceBloque: b.indice, deCiclo: ciclo.codigo }, e));
    for (const i of x.incidencias) nota(i.tipo, i.detalle, i.rango, i.idDuda, i.arco);
    let final: EstadoModal = { ...e, posicion: x.posicionFinal };
    // Funciones que el CNC asume al acabar el ciclo (8055T: G40 tras G83, pág. 385).
    for (const codigo of x.codigosFinales ?? []) {
      const def = d.codigos.get(codigo);
      if (!def) { nota('codigoDesconocido', `El ciclo ${ciclo.codigo} termina con ${codigo}, que no está en las tablas del dialecto.`); continue; }
      final = aplicarCodigo(final, def, []).estado;
    }
    // Palabras que el CNC deja activas (8055T: avance tras G66, G68 y G69, págs. 358, 366 y 375).
    if (x.palabrasFinales && x.palabrasFinales.length > 0) {
      const palabras: Palabra[] = x.palabrasFinales.map((w) => ({
        letra: w.letra, valor: { tipo: 'numero', valor: w.valor }, texto: `${w.letra}${w.valor}`, rango: rangoBloque(b),
      }));
      const r = aplicarPalabras(final, palabras, []);
      final = r.estado;
      for (const a of r.avisos) nota('noSimulado', a);
    }
    for (const l of x.bloquesLeidos ?? []) bloquesLeidos.push(l);
    if (x.continuaTras !== undefined) continuaTras = x.continuaTras;
    return final;
  };

  // ---------- sentencias ----------
  const ejecutarSentencia = (s: Sentencia, e: EstadoModal, b: Bloque, nota: Nota): { estado: EstadoModal; flujo: Flujo } => {
    const rb = rangoBloque(b);
    const seguir: Flujo = { tipo: 'seguir' };
    const parada = (tipo: TipoIncidencia, detalle: string): Parada => new Parada({ tipo, detalle, rango: rb });
    const etiqueta = (nombre: string): number => {
      const i = p.etiquetas.get(nombre);
      if (i === undefined) throw parada('destinoInexistente', `No existe el bloque con la etiqueta ${nombre}.`);
      return i;
    };
    switch (s.tipo) {
      case 'asignacion': {
        const v = valor(s.valor, e.parametros, `Asignación a ${s.destino}`, rb);
        // `#[expr] = …`: la variable se calcula (fresa pág. 329).
        let destinoFinal = s.destino;
        if (s.destinoIndirecto) {
          const n = valor(s.destinoIndirecto, e.parametros, `Número de la variable de ${s.destino}`, rb);
          if (!Number.isInteger(n) || n < 0) throw parada('valorNoEvaluable', `Número de la variable de ${s.destino}: ${n} no es un número de variable. La ejecución se detiene aquí.`);
          destinoFinal = `${prefijo}${n}`;
        }
        const canon = canonico(destinoFinal);
        if (numeroParametro(canon) === null) {
          nota('noSimulado', `La asignación a la variable ${destinoFinal} no se simula.`);
          return { estado: e, flujo: seguir };
        }
        if (reglas && !reglas.esVariableDeUsuario(canon)) {
          nota('noSimulado', `La asignación a la variable ${canon} no se simula: es una variable del sistema (o no está documentada) y su valor no se conoce.`);
          return { estado: e, flujo: seguir };
        }
        const m = new Map(e.parametros);
        poner(m, canon, v);
        return { estado: { ...e, parametros: m }, flujo: seguir };
      }
      case 'secuencia': {
        let x = e;
        for (const t of s.sentencias) x = ejecutarSentencia(t, x, b, nota).estado;
        return { estado: x, flujo: seguir };
      }
      case 'salto': {
        // GOTO como último bloque del tramo de un RPT: el manual (véase `Dialecto.interprete`) no dice
        // qué pasa (D-028). Se sigue el salto y el RPT queda abierto: solo se cierra o repite si la
        // ejecución vuelve a terminar su bloque final (y el límite de bloques protege de bucles).
        if (s.condicion && !condicion(s.condicion, e, rb)) return { estado: e, flujo: seguir };
        // GOTO#n y GOTO[expr] (Haas): el resultado se redondea («4.49 → N4, 4.5 → N5», fresa pág. 337).
        const destinoSalto = s.destinoExpr ? `N${Math.round(valor(s.destinoExpr, e.parametros, 'Destino de GOTO', rb))}` : s.destino;
        const indice = etiqueta(destinoSalto);
        if (pila.some((m) => m.tipo === 'rpt' && m.fin === b.indice)) {
          const pendiente = d.interprete.gotoFinDeRpt;
          nota('pendienteValidar', pendiente.detalle, rb, pendiente.idDuda, undefined, d.interprete.referenciaRpt);
        }
        return { estado: e, flujo: { tipo: 'ir', indice } };
      }
      case 'condicional': {
        const rama = condicion(s.condicion, e, rb) ? s.entonces : s.sino;
        return rama ? ejecutarSentencia(rama, e, b, nota) : { estado: e, flujo: seguir };
      }
      case 'llamada': {
        const inicio = p.subrutinas.get(s.destino);
        if (inicio === undefined) throw parada('destinoInexistente', `No existe la subrutina ${s.destino}.`);
        if (!conLocales.has(s.palabraClave)) {
          if (Object.keys(s.argumentos).length > 0) nota('noSimulado', `Los argumentos de ${s.palabraClave} no se simulan.`);
          pila.push({ tipo: 'llamada', llamante: b.indice, localesGuardados: null });
          return { estado: e, flujo: { tipo: 'ir', indice: inicio + 1 } };
        }
        // Nuevo nivel de locales (8055T, pág. 480): los argumentos se evalúan con los del llamante.
        const args: [string, number][] = Object.entries(s.argumentos).map(([k, x]) => [canonico(k), valor(x, e.parametros, `Argumento ${k} de ${s.palabraClave}`, rb)]);
        const m = new Map(e.parametros);
        const guardados = quitarLocales(m);
        for (const [k, v] of args) poner(m, k, v);
        pila.push({ tipo: 'llamada', llamante: b.indice, localesGuardados: guardados });
        return { estado: { ...e, parametros: m }, flujo: { tipo: 'ir', indice: inicio + 1 } };
      }
      case 'repeticion': {
        const desde = etiqueta(s.desde);
        const hasta = etiqueta(s.hasta);
        if (hasta < desde) throw parada('destinoInexistente', `En RPT el bloque ${s.desde} debe ir antes que ${s.hasta} (8055T, pág. 476).`);
        const veces = Math.round(valor(s.veces, e.parametros, 'Número de repeticiones de RPT', rb));
        if (veces < 1) return { estado: e, flujo: seguir };
        pila.push({ tipo: 'rpt', inicio: desde, fin: hasta, restantes: veces, retorno: b.indice + 1 });
        return { estado: e, flujo: { tipo: 'ir', indice: desde } };
      }
      // WHILE [cond] DOn … ENDn (Haas, fresa pág. 340): con la condición falsa se sigue tras el ENDn;
      // al llegar al ENDn se vuelve al WHILE, que la evalúa de nuevo. `DOn` solo no tiene condición.
      case 'mientras': {
        // Sin su END el bucle no se puede ejecutar ni saltar: la ejecución se corta aquí, también con la condición verdadera.
        const cierre = p.cierresBucle.get(b.indice);
        if (cierre === undefined) throw parada('destinoInexistente', `El bucle DO${s.n} no tiene su END${s.n}. La ejecución se detiene aquí.`);
        if (!s.condicion || condicion(s.condicion, e, rb, 'Condición del WHILE')) return { estado: e, flujo: seguir };
        return { estado: e, flujo: { tipo: 'ir', indice: cierre + 1 } };
      }
      case 'finBucle': {
        const apertura = p.aperturasBucle.get(b.indice);
        if (apertura === undefined) throw parada('destinoInexistente', `END${s.n} no tiene su DO${s.n}.`);
        return { estado: e, flujo: { tipo: 'ir', indice: apertura } };
      }
      case 'subInicio':
        return { estado: e, flujo: seguir };
      case 'subFin': {
        // Se descartan las repeticiones RPT abiertas dentro de la subrutina.
        while (pila.length > 0 && pila[pila.length - 1].tipo !== 'llamada') pila.pop();
        const m = pila.pop();
        if (!m || m.tipo !== 'llamada') throw parada('destinoInexistente', 'RET sin llamada (CALL/PCALL) previa: no hay a dónde volver.');
        // Se sigue como si acabara el bloque llamante: si cierra un tramo de RPT, el RPT continúa.
        if (!m.localesGuardados) return { estado: e, flujo: { tipo: 'tras', indice: m.llamante } };
        const params = new Map(e.parametros);
        quitarLocales(params);
        for (const [k, v] of m.localesGuardados) poner(params, k, v);
        return { estado: { ...e, parametros: params }, flujo: { tipo: 'tras', indice: m.llamante } };
      }
      case 'otra':
        nota('noSimulado', `La sentencia ${s.palabraClave} no se simula.`);
        return { estado: e, flujo: seguir };
    }
  };

  const condicion = (x: Expresion, e: EstadoModal, rango: Rango, que = 'Condición del IF'): boolean => {
    const r = evaluarCondicion(x, e.parametros, reglas);
    if (!r.ok) throw fallo(r, que, rango);
    return r.verdadero;
  };

  /**
   * Bloque que sigue a `hecho`. Si `hecho` cierra el tramo de un RPT, el tramo se
   * repite o se vuelve tras el RPT (pág. 476); al terminar un RPT es como si
   * acabara el propio bloque RPT, que puede cerrar a su vez un RPT exterior.
   */
  const siguienteBloque = (hecho: number): number => {
    for (;;) {
      const tope = pila[pila.length - 1];
      if (tope?.tipo !== 'rpt' || tope.fin !== hecho) return hecho + 1;
      if (tope.restantes > 1) { tope.restantes--; return tope.inicio; }
      pila.pop();
      hecho = tope.retorno - 1;
    }
  };

  // ---------- bucle principal ----------
  while (pc >= 0 && pc < p.bloques.length) {
    if (pasos.length >= o.limiteBloques) {
      const ultimo = pasos[pasos.length - 1];
      const b = p.bloques[pc];
      const inc: Incidencia = {
        tipo: 'limiteEjecucion',
        detalle: `Se han ejecutado ${o.limiteBloques} bloques: probablemente hay un bucle infinito (${d.sintaxis.sentencias?.repeticion?.length === 0 ? 'GOTO o WHILE' : 'GOTO o RPT'} sin salida). La ejecución se detiene.`,
        rango: rangoBloque(b),
      };
      if (ultimo) ultimo.incidencias.push(inc);
      completa = false;
      break;
    }
    const b = p.bloques[pc];
    const r = ejecutarBloque(b, estado);
    // Bloque que un ciclo ya leyó como datos (perfil) y que ahora ejecuta el flujo normal.
    if (!avisados.has(b.indice)) {
      const l = bloquesLeidos.find((x) => b.indice >= x.desde && b.indice <= x.hasta);
      if (l) {
        avisados.add(b.indice);
        r.incidencias.push({ tipo: 'pendienteValidar', detalle: l.detalle, rango: rangoBloque(b), idDuda: l.idDuda });
      }
    }
    pasos.push({ indiceBloque: b.indice, ordenEjecucion: pasos.length, antes: estado, despues: r.despues, segmentos: r.segmentos, incidencias: r.incidencias });
    estado = r.despues;
    if (r.flujo.tipo === 'detener') { completa = false; break; }
    if (r.flujo.tipo === 'fin') break;
    if (r.flujo.tipo === 'ir') { pc = r.flujo.indice; continue; }
    pc = siguienteBloque(r.flujo.tipo === 'tras' ? r.flujo.indice : pc);
  }
  return { pasos, completa };
}
