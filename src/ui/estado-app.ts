import { cargarDialecto, dialectoDisponible } from '../dialectos/cargar';
import type { Programa } from '../nucleo/ast';
import type { Traza } from '../nucleo/interprete';
import type { IdDialecto } from '../nucleo/tipos';
import { depurar } from '../validador/depurar';
import type { Bruto, Diagnostico, Herramienta, TipoHerramientaTorno } from '../validador/regla';
import { EJEMPLOS } from './ficheros/ejemplos';
import { FIN_LINEA_POR_DEFECTO, type FinLinea } from './ficheros/cargar-guardar';

/** Estado único de la interfaz. Lo guarda `localStorage` salvo el diagnóstico y el bloque seleccionados. */
export interface EstadoApp {
  dialecto: IdDialecto;
  fuente: string;
  /** Fin de línea del fichero abierto, para guardarlo igual (el editor trabaja siempre con LF). */
  finLinea: FinLinea;
  /** Configuración de la máquina (claves de `configuracion.json`); lo que falta toma el valor por defecto. */
  config: Record<string, string>;
  bruto?: Bruto;
  herramientas: Herramienta[];
  toleranciaArco: number;
  modoProyector: boolean;
  /** Enseñar la pieza mecanizada (material que queda) en la trayectoria 2D y 3D. Común a las dos vistas. */
  mostrarMaterial: boolean;
  diagnosticoSeleccionado: number | null;
  /** Índice del bloque resaltado en el editor, la lista y la trayectoria (null: ninguno). No se guarda. */
  bloqueSeleccionado: number | null;
}

export const CLAVE_ALMACENAMIENTO = 'depuradorCNC.v1';

export const TOLERANCIA_POR_DEFECTO = 0.01;

export function estadoPorDefecto(): EstadoApp {
  return {
    dialecto: 'fagor-8055t',
    fuente: EJEMPLOS[0]?.fuente ?? '',
    finLinea: FIN_LINEA_POR_DEFECTO,
    config: {},
    herramientas: [],
    toleranciaArco: TOLERANCIA_POR_DEFECTO,
    modoProyector: false,
    mostrarMaterial: true,
    diagnosticoSeleccionado: null,
    bloqueSeleccionado: null,
  };
}

export interface Almacen {
  obtener(): EstadoApp;
  cambiar(p: Partial<EstadoApp>): void;
  suscribir(f: (e: EstadoApp) => void): () => void;
}

/** Almacén mínimo: cada cambio crea un objeto nuevo, persiste y avisa a los suscriptores. */
export function crearAlmacen(inicial: EstadoApp, persistir: (e: EstadoApp) => void): Almacen {
  let estado = inicial;
  const oyentes = new Set<(e: EstadoApp) => void>();
  return {
    obtener: () => estado,
    cambiar(p) {
      estado = { ...estado, ...p };
      persistir(estado);
      for (const f of [...oyentes]) f(estado);
    },
    suscribir(f) {
      oyentes.add(f);
      return () => { oyentes.delete(f); };
    },
  };
}

/**
 * Analiza el programa del estado: analizar → interpretar → validar. Pura: no toca el
 * estado ni el DOM (las figuras de los diagnósticos se crean más tarde, al pintarlas).
 */
export function analizarTodo(e: EstadoApp): { programa: Programa; traza: Traza; diagnosticos: Diagnostico[] } {
  const { contexto, diagnosticos } = depurar(e.fuente, e.dialecto, {
    config: configCompleta(e),
    toleranciaArco: e.toleranciaArco,
    herramientas: e.herramientas,
    ...(e.bruto ? { bruto: e.bruto } : {}),
  });
  return { programa: contexto.programa, traza: contexto.traza, diagnosticos };
}

/**
 * Configuración con los valores por defecto del dialecto para las claves que el alumno no ha tocado.
 * Las claves `pendiente` (p. ej. movimientoInicial, D-008) no se rellenan: sin valor del alumno
 * quedan sin definir, como en `depurar` con `config` vacío; si no, un valor provisional daría errores.
 */
export function configCompleta(e: Pick<EstadoApp, 'dialecto' | 'config'>): Record<string, string> {
  const salida: Record<string, string> = {};
  for (const def of cargarDialecto(e.dialecto).configuracionMaquina) {
    const v = e.config[def.clave];
    if (v !== undefined && def.valores.includes(v)) salida[def.clave] = v;
    else if (def.estado !== 'pendiente') salida[def.clave] = def.porDefecto;
  }
  return salida;
}

// ------------------------------------------------------------------ persistencia

type Almacenamiento = Pick<Storage, 'getItem' | 'setItem'>;

/** Lo que se guarda: todo menos la selección (diagnóstico y bloque). */
export function guardarEstado(e: EstadoApp, almacen: Almacenamiento | null = almacenamientoDelNavegador()): void {
  if (!almacen) return;
  const { diagnosticoSeleccionado: _diagnostico, bloqueSeleccionado: _bloque, ...guardable } = e;
  try {
    almacen.setItem(CLAVE_ALMACENAMIENTO, JSON.stringify(guardable));
  } catch {
    // Almacenamiento lleno o bloqueado (navegación privada): se sigue sin guardar.
  }
}

/**
 * Lee el estado guardado. Nunca lanza: si no hay nada, si el JSON está roto o si un campo
 * no tiene la forma esperada, se usa el valor por defecto (de todo o de ese campo).
 */
export function leerEstado(almacen: Almacenamiento | null = almacenamientoDelNavegador()): EstadoApp {
  const base = estadoPorDefecto();
  let crudo: unknown;
  try {
    const texto = almacen?.getItem(CLAVE_ALMACENAMIENTO);
    if (!texto) return base;
    crudo = JSON.parse(texto);
  } catch {
    return base;
  }
  if (!esObjeto(crudo)) return base;
  const c = crudo;
  if (c.dialecto !== undefined && !(typeof c.dialecto === 'string' && esDialectoUsable(c.dialecto))) return base;
  if (c.fuente !== undefined && typeof c.fuente !== 'string') return base;

  const estado: EstadoApp = { ...base };
  if (typeof c.dialecto === 'string') estado.dialecto = c.dialecto as IdDialecto;
  if (typeof c.fuente === 'string') estado.fuente = c.fuente;
  if (c.finLinea === 'crlf' || c.finLinea === 'lf') estado.finLinea = c.finLinea;
  if (esObjeto(c.config) && Object.values(c.config).every((v) => typeof v === 'string')) estado.config = { ...(c.config as Record<string, string>) };
  if (Array.isArray(c.herramientas) && c.herramientas.every(esHerramienta)) estado.herramientas = (c.herramientas as Herramienta[]).map(limpiarHerramienta);
  if (typeof c.toleranciaArco === 'number' && Number.isFinite(c.toleranciaArco) && c.toleranciaArco > 0 && c.toleranciaArco <= 1) estado.toleranciaArco = c.toleranciaArco;
  if (typeof c.modoProyector === 'boolean') estado.modoProyector = c.modoProyector;
  if (typeof c.mostrarMaterial === 'boolean') estado.mostrarMaterial = c.mostrarMaterial; // sin el campo (estado antiguo): activado
  if (esBruto(c.bruto)) estado.bruto = c.bruto;
  return estado;
}

function almacenamientoDelNavegador(): Almacenamiento | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const numeroFinito = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const opcional = (x: unknown): boolean => x === undefined || numeroFinito(x);

function esDialectoUsable(id: string): boolean {
  try {
    return dialectoDisponible(id as IdDialecto);
  } catch {
    return false;
  }
}

function esHerramienta(x: unknown): x is Herramienta {
  return esObjeto(x) && Number.isInteger(x.numero) && (x.numero as number) >= 0
    && opcional(x.diametro) && opcional(x.radioPunta) && opcional(x.longitud) && opcional(x.orientacion);
}

/** Los cinco tipos de herramienta de torno (ver `TipoHerramientaTorno`). */
export const TIPOS_HERRAMIENTA: readonly TipoHerramientaTorno[] = ['exterior', 'interior', 'ranurar', 'roscar', 'broca'];

/**
 * El `tipo` y el `ancho` de una herramienta guardada: si no valen (otro tipo, ancho no positivo o no numérico) se
 * ignoran y se conserva el resto de la herramienta y de la tabla.
 */
function limpiarHerramienta(h: Herramienta): Herramienta {
  const { tipo, ancho, ...resto } = h as Herramienta & Record<string, unknown>;
  const limpia: Herramienta = { ...resto };
  if (typeof tipo === 'string' && (TIPOS_HERRAMIENTA as readonly string[]).includes(tipo)) limpia.tipo = tipo as TipoHerramientaTorno;
  if (numeroFinito(ancho) && ancho > 0) limpia.ancho = ancho;
  return limpia;
}

function esBruto(x: unknown): x is Bruto {
  if (!esObjeto(x)) return false;
  if (x.tipo === 'cilindro') return [x.diametro, x.longitud, x.zCara, x.zAmarre].every(numeroFinito) && (x.diametro as number) > 0 && (x.longitud as number) > 0;
  const punto = (p: unknown) => esObjeto(p) && [p.x, p.y, p.z].every(numeroFinito);
  return x.tipo === 'prisma' && punto(x.min) && punto(x.max);
}
