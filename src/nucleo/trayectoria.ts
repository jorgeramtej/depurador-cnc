import type { EstadoModal, Posicion } from './estado-modal';
import type { Referencia } from '../dialectos/esquema';
import type { Rango } from './tipos';

/** Tipo de tramo de la trayectoria de la herramienta. */
export type TipoSegmento = 'rapido' | 'lineal' | 'arco';

/**
 * Tramo de la trayectoria. Posiciones en unidades internas: mm y, en torno,
 * X en RADIO. `centro`, `sentido` y `plano` solo existen en los arcos.
 */
export interface Segmento {
  tipo: TipoSegmento;
  desde: Posicion;
  hasta: Posicion;
  centro?: Posicion;
  sentido?: 'horario' | 'antihorario';
  plano?: EstadoModal['plano'];
  /** Herramienta activa (T) al ejecutar el bloque. */
  herramienta: number | null;
  /** Bloque del programa que lo genera. */
  indiceBloque: number;
  /** Código del ciclo fijo que lo genera (p. ej. 'G81'). */
  deCiclo?: string;
  /** Paso de la rosca en mm, si el tramo es una pasada de roscado. */
  pasoRosca?: number;
  /**
   * true si el tramo parte de un eje incierto del plano de trabajo o se mueve sobre un
   * eje incierto: las reglas deben omitirlo o rebajarlo.
   */
  posicionIncierta?: boolean;
  /**
   * Dudas de docs/DUDAS.md (p. ej. 'D-014') en las que se apoya la forma de este tramo:
   * la herramienta aplica una lectura del manual pendiente de validar en la máquina.
   * Puede haber varias a la vez (p. ej. disposición D-013 y unidades de D D-014). Sirve
   * para que la interfaz dibuje estos tramos de otra forma.
   */
  idsDuda?: readonly string[];
}

/**
 * Hechos que detecta el intérprete al ejecutar un bloque. No son diagnósticos:
 * los convierte en diagnósticos el validador (Tarea 1.13).
 * - `variableDesconocida`: un valor usa un parámetro sin valor. La ejecución se detiene.
 * - `valorNoEvaluable`: un valor no se puede calcular (división por cero, función fuera
 *   de dominio o no simulada…). La ejecución se detiene: no se inventan posiciones.
 * - `limiteEjecucion`: se alcanzó el límite de bloques ejecutados (bucle infinito).
 * - `destinoInexistente`: GOTO, CALL o RPT a una etiqueta/subrutina que no existe, o RET sin llamada.
 * - `codigoDesconocido`: código G/M que no está en las tablas del dialecto. La ejecución sigue.
 * - `noSimulado`: código, sentencia o efecto que la herramienta no simula. La ejecución sigue.
 * - `arcoIncoherente`: arco sin datos suficientes o fuera de tolerancia. No se dibuja.
 * - `cicloIncompleto`: falta un parámetro obligatorio del ciclo fijo. No se expande. Si el
 *   ciclo está pendiente de una duda, lleva su `idDuda` y el texto «Comportamiento pendiente
 *   de validar en la máquina.»; el validador lo da como mucho como aviso.
 * - `cicloInvalido`: los parámetros del ciclo o la posición de partida son de los que,
 *   según el manual, hacen que el CNC dé error (p. ej. 8055T: paso C igual a 0, pág. 376;
 *   punto de partida a menos de L o M del perfil, pág. 379). No se expande y la posición
 *   no cambia. Lo que el manual NO define se avisa con `noSimulado`.
 * - `pendienteValidar`: el tramo dibujado aplica una lectura del manual apuntada en
 *   docs/DUDAS.md (`idDuda`). El detalle incluye el id y el texto «Comportamiento pendiente
 *   de validar en la máquina.»; el validador lo da como aviso. Una por bloque y duda.
 * - `movimientoIndefinido`: el bloque mueve los ejes pero no hay función de movimiento
 *   activa (8055T, D-008: G00 o G01 al encender según IMOVE). No se dibuja el tramo,
 *   pero la posición sí se actualiza.
 * - `posicionIncierta`: desde este bloque la posición de algunos ejes no se conoce
 *   (código que mueve a un punto no calculable, G74 sola, o ciclo no simulado que acaba
 *   en un punto de aproximación con distancia de seguridad). Los tramos
 *   afectados llevan `posicionIncierta: true`.
 */
export type TipoIncidencia =
  | 'variableDesconocida'
  | 'valorNoEvaluable'
  | 'limiteEjecucion'
  | 'destinoInexistente'
  | 'codigoDesconocido'
  | 'noSimulado'
  | 'arcoIncoherente'
  | 'cicloIncompleto'
  | 'cicloInvalido'
  | 'pendienteValidar'
  | 'movimientoIndefinido'
  | 'posicionIncierta';

/** Por qué un arco no se puede dibujar. Lo rellena el intérprete (a partir de `calcularArco` o de sus propias comprobaciones). */
export type MotivoArco =
  | 'puntoFueraCircunferencia'
  | 'radioPequeno'
  | 'datosInsuficientes'
  | 'circuloCompletoConR'
  | 'centroIncompleto'
  | 'sinCentroNiRadio';

/**
 * Datos estructurados de un `arcoIncoherente` (mm; en torno, radios reales). Solo van los que
 * el motivo permite: así el validador no tiene que leer el texto del `detalle`.
 */
export interface DatosArcoIncoherente {
  motivo: MotivoArco;
  radioInicio?: number;
  radioFin?: number;
  /** Diferencia entre radioInicio y radioFin. */
  diferencia?: number;
  tolerancia?: number;
  /** R programado, en valor absoluto (motivo radioPequeno con R). */
  radioProgramado?: number;
  /** Mitad de la cuerda entre el punto inicial y el final (motivo radioPequeno con R). */
  mediaCuerda?: number;
  /** Cotas del centro que faltan (motivo centroIncompleto), p. ej. ['K']. */
  faltan?: string[];
  plano?: EstadoModal['plano'];
}

export interface Incidencia {
  tipo: TipoIncidencia;
  detalle: string;
  rango?: Rango;
  /** Solo en `variableDesconocida`: el parámetro sin valor (p. ej. 'P100'). */
  nombre?: string;
  /** Solo en `arcoIncoherente`: el motivo y los números del arco. */
  arco?: DatosArcoIncoherente;
  /**
   * Duda de docs/DUDAS.md en la que se apoya el hecho. Obligatoria en `pendienteValidar`;
   * también la llevan los `noSimulado` que se deben a una duda y los `cicloIncompleto` de un
   * ciclo pendiente.
   */
  idDuda?: string;
  /**
   * Página del manual donde está la duda (el «Dónde» de su entrada en docs/DUDAS.md), cuando el
   * hecho no sale de un ciclo, que ya tiene la suya (p. ej. GOTO al final de un RPT, D-028).
   */
  referencia?: Referencia;
}
