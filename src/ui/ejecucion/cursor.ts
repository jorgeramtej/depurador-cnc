/**
 * Cursor de la ejecución bloque a bloque (puro, sin DOM). Recorre los pasos de la traza, que ya
 * están en orden de ejecución: los de una subrutina o un RPT aparecen donde se ejecutan.
 */
import type { Bloque, Programa, Sentencia } from '../../nucleo/ast';
import type { Dialecto } from '../../dialectos/esquema';
import { nombreCodigo, type PasoTraza } from '../../nucleo/interprete';
import type { Diagnostico } from '../../validador/regla';

/** Paso que se está mirando (índice en `traza.pasos`); null = programa completo, sin ejecución. */
export interface CursorEjecucion { paso: number | null }

export type AccionCursor = 'inicio' | 'atras' | 'adelante' | 'fin' | { ir: number };

const acotar = (n: number, total: number) => Math.min(Math.max(0, n), total - 1);

/**
 * Mueve el cursor sin salirse de los pasos. Desde el programa completo, «adelante» empieza por el
 * primer paso y «atrás» por el último (como si se retrocediera desde el final). Sin pasos, null.
 */
export function mover(c: CursorEjecucion, accion: AccionCursor, total: number): CursorEjecucion {
  if (!(total > 0)) return { paso: null };
  const actual = c.paso;
  if (typeof accion === 'object') {
    if (!Number.isFinite(accion.ir)) return ajustar(c, total);
    return { paso: acotar(Math.round(accion.ir), total) };
  }
  switch (accion) {
    case 'inicio': return { paso: 0 };
    case 'fin': return { paso: total - 1 };
    case 'adelante': return { paso: actual === null ? 0 : acotar(actual + 1, total) };
    case 'atras': return { paso: actual === null ? total - 1 : acotar(actual - 1, total) };
  }
}

/** Tras un nuevo análisis: el cursor se recoloca dentro de los pasos que hay; sin pasos, sale de la ejecución. */
export function ajustar(c: CursorEjecucion, total: number): CursorEjecucion {
  if (c.paso === null) return c;
  if (!(total > 0)) return { paso: null };
  return { paso: acotar(Math.trunc(c.paso), total) };
}

/** «paso 3 de 40 · línea 12», con «(dentro de la subrutina 5)» si el bloque está en una. */
export function textoPaso(paso: number, total: number, linea: number, subrutina?: string | null): string {
  const dentro = subrutina ? ` (dentro de la subrutina ${subrutina})` : '';
  return `paso ${paso + 1} de ${total} · línea ${linea}${dentro}`;
}

/**
 * Subrutina en la que está cada paso de la traza, o null si va por el flujo principal. Se sigue la
 * ejecución con una pila de llamadas: un paso entra en la subrutina N si es un CALL/PCALL/MCALL (o un IF
 * con uno) a N y el paso siguiente es el primer bloque de N, es decir, si la llamada se hizo de verdad;
 * el RET de N todavía va dentro y, tras él, se vuelve al nivel anterior. Así, el flujo principal que cae
 * en un SUB sin M30 delante NO está «dentro de la subrutina» (no hay llamada), y en llamadas anidadas
 * cada paso lleva la más interior.
 */
export function subrutinaDeCadaPaso(pasos: readonly PasoTraza[], p: Programa): (string | null)[] {
  const pila: string[] = [];
  const salida: (string | null)[] = [];
  pasos.forEach((paso, i) => {
    const b = p.bloques[paso.indiceBloque];
    salida.push(pila[pila.length - 1] ?? null);
    const s = b?.sentencia;
    if (!s) return;
    if (s.tipo === 'subFin') { if (pila.length > 0) pila.pop(); return; }
    const siguiente = pasos[i + 1]?.indiceBloque;
    const llamada = llamadasDe(s).find((ll) => {
      const inicio = p.subrutinas.get(ll.destino);
      return inicio !== undefined && siguiente === inicio + 1;
    });
    if (llamada) pila.push(llamada.destino);
  });
  return salida;
}

type Llamada = Extract<Sentencia, { tipo: 'llamada' }>;
/** Llamadas que puede hacer una sentencia (también dentro de un IF o de una secuencia). */
function llamadasDe(s: Sentencia): Llamada[] {
  switch (s.tipo) {
    case 'llamada': return [s];
    case 'condicional': return [...llamadasDe(s.entonces), ...(s.sino ? llamadasDe(s.sino) : [])];
    case 'secuencia': return s.sentencias.flatMap(llamadasDe);
    default: return [];
  }
}

/** Lo que hace falta saber del dialecto para decidir si un bloque debía mover la herramienta. */
export interface InfoMovimiento {
  /** Letras de eje: las cotas que admiten los códigos de trayectoria rápida y lineal (codigos.json). */
  letrasEje: ReadonlySet<string>;
  /** Códigos que mueven: los que tienen `trayectoria` o son del grupo de movimiento, y los ciclos fijos. */
  mueven: ReadonlySet<string>;
  /**
   * Códigos con los que las cotas del bloque no piden un tramo dibujable: datos o preselección
   * (`usoCotas`, p. ej. G92) o destino que no se conoce (`suprimeMovimiento: 'destinoDesconocido'`, p. ej. G53).
   */
  cotasSinTramo: ReadonlySet<string>;
}

/** Saca de las tablas del dialecto (codigos.json, ciclos.json) las letras de eje y los códigos que mueven o no. */
export function infoMovimiento(d: Pick<Dialecto, 'codigos' | 'ciclos'>): InfoMovimiento {
  const letrasEje = new Set<string>();
  const mueven = new Set<string>();
  const cotasSinTramo = new Set<string>();
  for (const c of d.codigos.values()) {
    if (c.grupoModal === 'movimiento' || c.trayectoria) mueven.add(c.codigo);
    if (c.trayectoria === 'rapido' || c.trayectoria === 'lineal') {
      for (const l of [...c.parametros.obligatorios, ...c.parametros.opcionales]) letrasEje.add(l);
    }
    if (c.usoCotas || c.suprimeMovimiento === 'destinoDesconocido') cotasSinTramo.add(c.codigo);
  }
  for (const c of d.ciclos.keys()) mueven.add(c);
  return { letrasEje, mueven, cotasSinTramo };
}

/**
 * ¿Se esperaba que el bloque dibujara un tramo? Sí si lleva un código de movimiento o un ciclo, o cotas
 * (salvo con un código que las usa como datos o preselección, como G92, o que va a un destino desconocido,
 * como G53), o si tiene diagnósticos (hay algo que mirar). Sirve para avisar «La línea N no genera
 * trayectoria» solo cuando enseña algo: en un `G96 S180 M03` o un `G92 X0 Z0` el aviso sería ruido.
 */
export function bloqueDeberiaMover(b: Bloque, diagnosticos: readonly Pick<Diagnostico, 'indiceBloque'>[], info: InfoMovimiento): boolean {
  if (diagnosticos.some((d) => d.indiceBloque === b.indice)) return true;
  const codigos = b.palabras
    .filter((p) => (p.letra === 'G' || p.letra === 'M') && p.valor.tipo === 'numero')
    .map((p) => nombreCodigo(p.letra, (p.valor as { valor: number }).valor));
  if (codigos.some((c) => info.mueven.has(c))) return true;
  if (codigos.some((c) => info.cotasSinTramo.has(c))) return false;
  return b.palabras.some((p) => info.letrasEje.has(p.letra));
}
