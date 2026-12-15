import type { DefCiclo, DefParametroCiclo } from '../dialectos/esquema';
import type { Programa } from './ast';
import type { EstadoModal, Posicion } from './estado-modal';
import type { Incidencia, Segmento } from './trayectoria';

/** Resultado de expandir un ciclo fijo en tramos de trayectoria. */
export interface ExpansionCiclo {
  /** Tramos en unidades internas (mm; en torno, X en radio). El intérprete pone `indiceBloque` y `deCiclo`. */
  segmentos: Segmento[];
  incidencias: Incidencia[];
  /** Posición interna de la herramienta al terminar el ciclo. */
  posicionFinal: Posicion;
  /**
   * Códigos del dialecto que el CNC asume al terminar el ciclo (p. ej. 8055T, G83: «se
   * anulará la compensación de radio», G40, pág. 385). El intérprete los aplica al estado
   * en este orden, como si estuvieran programados, y así `modalesActivos` queda coherente.
   */
  codigosFinales?: string[];
  /**
   * Palabras de estado (F, S, T, D) que el CNC deja activas al terminar el ciclo, con su
   * valor tal como se programa (p. ej. 8055T, G68: «el avance activo será el último avance
   * programado», pág. 366). El intérprete las aplica con `aplicarPalabras`, tras `codigosFinales`.
   */
  palabrasFinales?: { letra: string; valor: number }[];
  /**
   * Bloques del programa que el ciclo ha leído como datos (p. ej. el perfil entre etiquetas).
   * Si después el flujo normal ejecuta uno de esos bloques, el intérprete pone en ese bloque,
   * una sola vez, una incidencia `pendienteValidar` con `idDuda` y `detalle`.
   */
  /**
   * Índice del bloque tras el que sigue la ejecución: el ciclo ha leído un perfil (P a Q) que el
   * programa no ejecuta como movimientos normales (torno Haas, G71 y G72: se sigue en el bloque posterior a Q).
   */
  continuaTras?: number;
  bloquesLeidos?: { desde: number; hasta: number; idDuda: string; detalle: string }[];
}

/**
 * Expande un ciclo fijo. `estado` es el estado tras aplicar los códigos y
 * palabras del bloque (posición = punto de partida del ciclo). `parametros` son
 * los valores de las letras del ciclo TAL COMO SE PROGRAMAN (sin pasar X a radio
 * ni pulgadas a mm): el significado de cada letra depende del ciclo, así que la
 * conversión la hace el expansor con `estado.cotaX` y `estado.unidades`.
 * `programa` permite leer perfiles definidos entre etiquetas (G66, G68, G69).
 * `opciones` lleva las opciones del intérprete que afectan a la geometría (la
 * tolerancia de los arcos de G84/G85); si falta, el expansor usa la del proyecto (0,01 mm).
 */
export type ExpansorCiclo = (
  estado: EstadoModal,
  parametros: Record<string, number>,
  programa: Programa,
  def: DefCiclo,
  opciones?: OpcionesExpansor,
) => ExpansionCiclo;

/**
 * Parámetros obligatorios de un ciclo que faltan entre las letras `presentes`. Con letras incrementales de cota
 * (`cotasIncrementales` del dialecto; torno Haas: U es X y W es Z, pág. 219) una cota obligatoria se da por escrita si
 * está su letra incremental: los listados de G90, G92 y G94 piden «X» y «U» como alternativas (págs. 418-422).
 */
export function obligatoriosQueFaltan(
  ciclo: DefCiclo, presentes: ReadonlySet<string>, incrementales?: Readonly<Record<string, 'x' | 'y' | 'z'>>,
  avanceActivo = false,
): DefParametroCiclo[] {
  return ciclo.parametros.filter((x) => {
    if (!x.obligatorio || presentes.has(x.letra)) return false;
    // F es modal (torno Haas, pág. 356): vale la de un bloque anterior, salvo cuando es el paso de la rosca.
    if (x.letra === 'F' && avanceActivo && !ciclo.roscado) return false;
    return !Object.entries(incrementales ?? {}).some(([letra, eje]) => eje === x.letra.toLowerCase() && presentes.has(letra));
  });
}

/** Opciones del intérprete que recibe un expansor. */
export interface OpcionesExpansor {
  /** Diferencia de radios admitida en los arcos, en mm. */
  toleranciaArco: number;
  /** Configuración de máquina del proyecto (claves del dialecto y ajustes numéricos que el expansor necesite). */
  config?: Record<string, string>;
  /** Tabla de herramientas del alumno (diámetros en mm): la necesitan los ciclos de cajera. */
  herramientas?: readonly { numero: number; diametro?: number }[];
}
