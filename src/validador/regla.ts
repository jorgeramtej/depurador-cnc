import type { Programa } from '../nucleo/ast';
import type { Posicion } from '../nucleo/estado-modal';
import type { PasoTraza, Traza } from '../nucleo/interprete';
import type { Incidencia, MotivoArco, TipoIncidencia } from '../nucleo/trayectoria';
import type { IdDialecto, Rango, TipoMaquina } from '../nucleo/tipos';
import type { Dialecto, Referencia } from '../dialectos/esquema';

export type Gravedad = 'error' | 'aviso' | 'consejo';

/**
 * Hallazgo del validador, explicado para el alumno: qué pasa, por qué es un
 * problema, cómo se corrige y un ejemplo del bloque corregido.
 */
export interface Diagnostico {
  codigo: string;
  gravedad: Gravedad;
  rango: Rango;
  indiceBloque: number;
  que: string;
  porque: string;
  como: string;
  ejemplo?: string;
  figura?: () => SVGSVGElement;
  referencia?: Referencia;
  /** Se apoya en un dato pendiente de validar: `validar` lo limita a aviso. */
  pendiente?: boolean;
  /**
   * Duda de docs/DUDAS.md (D-NNN) en la que se apoya un diagnóstico `pendiente`. Toda regla que
   * marca `pendiente` la rellena; si el tramo se apoya en varias, la primera (el texto las nombra todas).
   */
  idDuda?: string;
}

export type Bruto =
  | { tipo: 'cilindro'; diametro: number; longitud: number; zCara: number; zAmarre: number } // torno: zCara = Z de la cara frontal; zAmarre = Z donde empieza el plato
  | { tipo: 'prisma'; min: Posicion; max: Posicion };                                        // fresa: esquinas en coordenadas de pieza

/** Forma de la herramienta de torno, para saber qué material quita. Sin tipo se toma 'exterior'. */
export type TipoHerramientaTorno = 'exterior' | 'interior' | 'ranurar' | 'roscar' | 'broca';

/** `ancho`: anchura de la plaquita de ranurar o tronzar, en mm. */
export interface Herramienta { numero: number; diametro?: number; radioPunta?: number; longitud?: number; orientacion?: number; tipo?: TipoHerramientaTorno; ancho?: number }

export interface ContextoValidacion {
  programa: Programa;
  dialecto: Dialecto;
  traza: Traza;
  bruto?: Bruto;
  herramientas: Herramienta[];
  toleranciaArco: number;
}

export interface Regla {
  codigo: string;
  titulo: string;
  gravedad: Gravedad;
  /** Texto del catálogo cuando la gravedad depende del caso (p. ej. «error (en arco) / aviso (sin movimiento)»). */
  notaGravedad?: string;
  /**
   * Controles a los que se limita la regla. Solo se rellena cuando depende de un dato del manual
   * de un control concreto (p. ej. de un código exclusivo del torno); sin el campo, la regla se
   * aplica a todo control de los `tipos` indicados.
   */
  controles?: IdDialecto[];
  /** Tipos de máquina a los que se aplica. */
  tipos: TipoMaquina[];
  comprobar(ctx: ContextoValidacion): Diagnostico[];
}

/**
 * Código de diagnóstico que corresponde a cada tipo de incidencia del
 * intérprete. Es documentación y dato: las reglas que los emiten llegan en las
 * tareas 1.14 a 1.18. Un tipo nuevo en `TipoIncidencia` no compila hasta que
 * se añade aquí (y un test lo comprueba también contra trayectoria.ts).
 */
export const CODIGOS_DE_INCIDENCIA: Record<TipoIncidencia, { codigos: string[]; nota: string }> = {
  codigoDesconocido: { codigos: ['E001'], nota: 'Código G/M que no está en las tablas del dialecto.' },
  noSimulado: { codigos: ['E110'], nota: 'Código, sentencia o efecto que la herramienta no simula.' },
  arcoIncoherente: { codigos: ['E011', 'E012'], nota: 'E011 si el punto final no está en la circunferencia (fuera de la tolerancia); E012 si el radio es menor que media cuerda o faltan datos (I/K, R). Se decide por el campo `arco.motivo` de la incidencia (ver `codigoDeArcoIncoherente`).' },
  variableDesconocida: { codigos: ['E111'], nota: 'Un valor usa un parámetro sin valor; la ejecución se detiene.' },
  valorNoEvaluable: { codigos: ['E111'], nota: 'Un valor no se puede calcular (división por cero, función fuera de dominio…).' },
  movimientoIndefinido: { codigos: ['E013'], nota: 'Código nuevo: se mueven ejes sin función de movimiento activa.' },
  cicloIncompleto: { codigos: ['E050'], nota: 'Falta un parámetro obligatorio del ciclo fijo.' },
  cicloInvalido: { codigos: ['E051'], nota: 'Parámetros o posición de partida con los que el CNC da error.' },
  pendienteValidar: { codigos: ['E112'], nota: 'Código nuevo: el tramo aplica una lectura del manual pendiente de validar (idDuda).' },
  posicionIncierta: { codigos: ['E063'], nota: 'Código nuevo: la posición de algún eje deja de conocerse.' },
  destinoInexistente: { codigos: ['E090'], nota: 'GOTO, CALL o RPT a una etiqueta inexistente, o RET sin llamada.' },
  limiteEjecucion: { codigos: ['E091'], nota: 'Se alcanzó el límite de bloques ejecutados (posible bucle infinito).' },
};

/**
 * Elige E011 o E012 según el `motivo` estructurado que escribe el intérprete en un `arcoIncoherente`:
 * E011 si el punto final no cae en la circunferencia; E012 en cualquier otro caso (radio pequeño o datos que faltan).
 */
export function codigoDeArcoIncoherente(motivo: MotivoArco): 'E011' | 'E012' {
  return motivo === 'puntoFueraCircunferencia' ? 'E011' : 'E012';
}

/** Rango de una incidencia; si el intérprete no lo dio, el del bloque de su paso. */
export function rangoDeIncidencia(ctx: ContextoValidacion, inc: Incidencia, paso: PasoTraza): Rango {
  if (inc.rango) return inc.rango;
  const b = ctx.programa.bloques[paso.indiceBloque];
  return { linea: b?.linea ?? 1, colIni: 0, colFin: Math.max(1, b?.texto.length ?? 1) };
}

/**
 * Ayuda común de las reglas: recorre las incidencias de la traza de los tipos
 * indicados y convierte cada una en un diagnóstico (o en nada si `construir`
 * devuelve null). Un mismo bloque ejecutado varias veces (bucles) da un solo
 * diagnóstico por incidencia y bloque.
 */
export function diagnosticosDeIncidencias(
  ctx: ContextoValidacion,
  tipos: TipoIncidencia[],
  construir: (inc: Incidencia, paso: PasoTraza) => Diagnostico | null,
): Diagnostico[] {
  const salida: Diagnostico[] = [];
  const vistos = new Set<string>();
  for (const paso of ctx.traza.pasos) {
    for (const inc of paso.incidencias) {
      if (!tipos.includes(inc.tipo)) continue;
      const clave = `${paso.indiceBloque}|${inc.tipo}|${inc.detalle}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      const d = construir(inc, paso);
      if (d) salida.push(d);
    }
  }
  return salida;
}
