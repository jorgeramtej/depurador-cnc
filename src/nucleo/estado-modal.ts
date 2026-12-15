import type { DefCodigo, Dialecto, EfectoEstado, ReglasEstadoModal } from '../dialectos/esquema';
import type { Palabra } from './ast';
import { evaluar } from './evaluador';
import type { TipoMaquina } from './tipos';

/** Posición en mm en coordenadas de pieza; en torno, x en radio. */
export interface Posicion { x: number; y: number; z: number }

export interface EstadoModal {
  tipo: TipoMaquina;
  plano: 'XY' | 'ZX' | 'YZ';
  cotas: 'absolutas' | 'incrementales';
  unidades: 'mm' | 'pulgadas';
  cotaX: 'diametro' | 'radio';
  /** Valor de `cotaX` del ajuste de máquina, al que vuelven los códigos de `restablecimientos` del dialecto. */
  cotaXAjuste?: 'diametro' | 'radio';
  /** Código G activo del grupo `movimiento` (null si el manual no fija el inicial). */
  movimiento: string | null;
  compRadio: 'ninguna' | 'izquierda' | 'derecha';
  compLongitud: boolean;
  /** Código del traslado de origen activo (G54-G57…). */
  origen: string | null;
  herramienta: number | null;
  /** T preparada a la espera del cambio (`cambioDeHerramienta`, fresa Haas: M06); null si no hay. */
  herramientaPreparada: number | null;
  corrector: number | null;
  /** Corrector de longitud activo (H de G43/G44 en la fresa Haas, pág. 380); null sin compensación o sin la regla del dialecto. */
  correctorLongitud: number | null;
  avance: number | null;
  tipoAvance: 'porMinuto' | 'porVuelta';
  /** Valor de S: rpm con G97, m/min (pies/min) con G96. */
  velocidad: number | null;
  velocidadConstante: boolean;
  /** Límite de rpm fijado por programa (G92 S en el 8055T). */
  limiteRpm: number | null;
  cabezal: 'parado' | 'horario' | 'antihorario';
  /** Ciclo modal activo. Solo lo usan los dialectos con ciclos modales; el 8055T lo deja siempre en null. */
  ciclo: {
    codigo: string;
    /** Parámetros tal como se programaron (X, Y y Z incluidos), con los cambios de G79. */
    parametros: Record<string, number>;
    /** Cota (mm, internas) del eje longitudinal al definir el ciclo: el plano de partida (8055M, pág. 150). */
    partida?: number;
    /**
     * Modo G90/G91 vigente cuando se programó cada parámetro. Los ejemplos de las págs. 146 y 147 son
     * equivalentes (G91 Z-28 I-14 desde Z60 = Z32 I18) aunque el bloque que ejecuta el ciclo cambie a G90,
     * y el 146 dice que G79 Z52 «modifica referencia y profundidad» (I incremental sigue a la referencia):
     * cada cota se interpreta con el modo en que se programó.
     */
    modos?: Record<string, 'absolutas' | 'incrementales'>;
  } | null;
  /** grupoModal → código activo. */
  modalesActivos: Map<string, string>;
  posicion: Posicion;
  /**
   * Ejes cuya posición no se conoce. Al empezar, todos los del tipo de máquina
   * (`EJES_DE_MAQUINA`): la herramienta puede estar en cualquier sitio y la posición
   * (0, 0, 0) es solo un convenio de la simulación. Después, los que deja así un código
   * que mueve a un punto que la simulación no puede calcular (`suprimeMovimiento:
   * 'destinoDesconocido'`) o un ciclo sin simular que no acaba en un punto conocido
   * (`DefCiclo.terminaEn`). Un movimiento absoluto o una preselección del eje lo aclaran.
   */
  posicionIncierta: ReadonlySet<keyof Posicion>;
  parametros: ReadonlyMap<string, number>;
  /** Reglas del dialecto con que se aplican los códigos y palabras (efecto por grupo, cancelaciones, destino de S). */
  reglas: ReglasEstadoModal;
}

/**
 * Resultado de aplicar un código o unas palabras. Nunca se lanzan excepciones:
 * lo que no se pudo aplicar (valor no evaluable, código sin efecto simulado)
 * queda en `avisos` y el campo afectado no cambia.
 */
export interface ResultadoAplicacion { estado: EstadoModal; avisos: string[] }

/**
 * Claves de configuración de máquina cuyo valor es un código G que se aplica al
 * encender (el valor de configuración es el código; p. ej. plano → «G18»).
 */
const CONFIG_CON_CODIGO: readonly string[] = ['plano', 'unidades', 'cotas', 'tipoAvance', 'movimientoInicial'];

/** Eje perpendicular al plano de trabajo: el longitudinal de los ciclos y el de la compensación de longitud (8055M, págs. 140 y 149). */
export function ejeLongitudinal(e: Pick<EstadoModal, 'plano'>): keyof Posicion {
  return e.plano === 'XY' ? 'z' : e.plano === 'ZX' ? 'y' : 'x';
}

/** Plano de retroceso de los ciclos activo: G98 (plano de partida) o G99 (plano de referencia); null si no se ha programado (pág. 150). */
export function retrocesoCiclo(e: Pick<EstadoModal, 'modalesActivos'>): 'G98' | 'G99' | null {
  const g = e.modalesActivos.get('planoRetroceso');
  return g === 'G98' || g === 'G99' ? g : null;
}

/** Palabras que se guardan tal cual en un campo. 8055T: F pág. 280, T pág. 283, D pág. 284. */
const PALABRA_A_CAMPO: Readonly<Record<string, 'avance' | 'herramienta' | 'corrector'>> = {
  F: 'avance', T: 'herramienta', D: 'corrector',
};

/** Ejes de cada tipo de máquina: su posición se desconoce al empezar el programa. */
export const EJES_DE_MAQUINA: Readonly<Record<TipoMaquina, readonly (keyof Posicion)[]>> = {
  torno: ['x', 'z'],
  fresa: ['x', 'y', 'z'],
};

function copiar(e: EstadoModal): EstadoModal {
  return { ...e, posicion: { ...e.posicion }, modalesActivos: new Map(e.modalesActivos), ciclo: e.ciclo && { ...e.ciclo, parametros: { ...e.ciclo.parametros } } };
}

function motivoTexto(r: { motivo: string; nombre?: string }): string {
  return r.nombre ? `${r.motivo} (${r.nombre})` : r.motivo;
}

/** Evalúa una palabra con los parámetros del estado; si falla, devuelve null y añade un aviso. */
function valorDe(p: Palabra, e: EstadoModal, avisos: string[]): number | null {
  const r = evaluar(p.valor, e.parametros);
  if (r.ok) return r.valor;
  avisos.push(`No se pudo evaluar el valor de ${p.letra} («${p.texto}»): ${motivoTexto(r)}. El campo no cambia.`);
  return null;
}

/**
 * Aplica un código al estado y devuelve un estado nuevo (la entrada no se muta).
 * Solo cambia campos modales; la posición la mueve el intérprete (Tarea 1.8).
 * `palabras` solo se usa para los parámetros de un ciclo modal; F, S, T y D van
 * por `aplicarPalabras`.
 */
export function aplicarCodigo(e: EstadoModal, def: DefCodigo, palabras: readonly Palabra[]): ResultadoAplicacion {
  const r = aplicarCodigoBase(e, def, palabras);
  // Códigos que devuelven un campo al valor del ajuste de máquina (torno Haas: G170, M02 y M30, pág. 439).
  const ajuste = e.cotaXAjuste;
  const vuelve = e.reglas.restablecimientos?.some((x) => x.codigos.includes(def.codigo) && x.campos.includes('cotaX'));
  if (vuelve && ajuste && r.estado.cotaX !== ajuste) return { ...r, estado: { ...r.estado, cotaX: ajuste } };
  return r;
}

function aplicarCodigoBase(e: EstadoModal, def: DefCodigo, palabras: readonly Palabra[]): ResultadoAplicacion {
  // Un código no modal (p. ej. los ciclos del 8055T, pág. 275) no deja rastro en el estado.
  if (e.reglas.correctorLongitud?.cancelan.includes(def.codigo) && e.correctorLongitud !== null) {
    const r = aplicarCodigoBase({ ...e, correctorLongitud: null }, def, palabras);
    return r;
  }
  if (!def.modal || def.grupoModal === null) {
    // Un código sin grupo puede anular el ciclo modal (8055M: G74, pág. 148).
    if (e.ciclo && e.reglas.cancelanCiclo.codigos.includes(def.codigo)) {
      const n = copiar(e);
      n.ciclo = null;
      n.modalesActivos.delete('ciclo');
      return { estado: n, avisos: [] };
    }
    return { estado: e, avisos: [] };
  }

  const nuevo = copiar(e);
  const avisos: string[] = [];
  const grupo = def.grupoModal;
  nuevo.modalesActivos.set(grupo, def.codigo);

  for (const c of e.reglas.cancelaciones) {
    if (c.grupo !== grupo || !c.codigos.includes(def.codigo)) continue;
    for (const a of c.anula) nuevo.modalesActivos.delete(a);
    // Cambiar de plano anula el ciclo modal (8055M, pág. 148): el estado deja de tenerlo activo.
    if (c.anula.includes('ciclo')) nuevo.ciclo = null;
  }
  // Un código de otro grupo que cancela el ciclo modal (torno Haas: G00 y G01, pág. 463).
  if (grupo !== 'ciclo' && e.ciclo && e.reglas.cancelanCiclo.codigos.includes(def.codigo)) {
    nuevo.ciclo = null;
    nuevo.modalesActivos.delete('ciclo');
  }

  // Ciclos del grupo de movimiento (torno Haas: G90, G92 y G94): el propio código queda como ciclo activo con los
  // parámetros del bloque; cualquier otro código del grupo lo anula (págs. 418-422).
  const deMovimiento = e.reglas.ciclosDeMovimiento;
  if (deMovimiento && grupo === 'movimiento') {
    if (deMovimiento.codigos.includes(def.codigo)) {
      const letras = new Set([...def.parametros.obligatorios, ...def.parametros.opcionales]);
      const parametros: Record<string, number> = {};
      for (const p of palabras) {
        if (!letras.has(p.letra)) continue;
        const v = valorDe(p, e, avisos);
        if (v !== null) parametros[p.letra] = v;
      }
      nuevo.ciclo = { codigo: def.codigo, parametros };
    } else if (e.ciclo && deMovimiento.codigos.includes(e.ciclo.codigo)) {
      nuevo.ciclo = null;
    }
  }

  if (grupo === 'ciclo') {
    if (e.reglas.cancelanCiclo.codigos.includes(def.codigo)) {
      nuevo.ciclo = null;
    } else {
      const previos = e.ciclo?.codigo === def.codigo ? e.ciclo.parametros : {};
      const parametros: Record<string, number> = { ...previos };
      const letras = new Set([...def.parametros.obligatorios, ...def.parametros.opcionales]);
      for (const p of palabras) {
        if (!letras.has(p.letra)) continue;
        const v = valorDe(p, e, avisos);
        if (v !== null) parametros[p.letra] = v;
      }
      nuevo.ciclo = { codigo: def.codigo, parametros };
    }
    return { estado: nuevo, avisos };
  }

  const regla = e.reglas.grupos[grupo];
  if (regla) {
    const efecto: EfectoEstado | undefined = regla.guardaCodigoEn ? { [regla.guardaCodigoEn]: def.codigo } : regla.efectos?.[def.codigo];
    if (efecto) Object.assign(nuevo, efecto);
    else avisos.push(`El código ${def.codigo} (grupo ${grupo}) no tiene efecto simulado en el estado modal.`);
  }
  return { estado: nuevo, avisos };
}

/**
 * Aplica las palabras F, S, T y D de un bloque. `codigos` son los códigos del
 * bloque, para decidir el destino de S (ver `estadoModal.destinoS` del dialecto). Un valor que no se
 * puede evaluar deja el campo como estaba y añade un aviso.
 */
export function aplicarPalabras(e: EstadoModal, palabras: readonly Palabra[], codigos: readonly DefCodigo[]): ResultadoAplicacion {
  const nuevo = copiar(e);
  const avisos: string[] = [];
  const destinoS = codigos.map((c) => e.reglas.destinoS[c.codigo]?.destino).find((x) => x !== undefined);
  const longitud = e.reglas.correctorLongitud;
  for (const p of palabras) {
    if (longitud && p.letra === longitud.letra) {
      // La letra del corrector de longitud solo vale con G43 o G44 en el bloque (Haas, pág. 380).
      if (codigos.some((c) => longitud.codigos.includes(c.codigo))) {
        const v = valorDe(p, e, avisos);
        if (v !== null) nuevo.correctorLongitud = v;
      }
      continue;
    }
    const campo = PALABRA_A_CAMPO[p.letra];
    if (campo) {
      const v = valorDe(p, e, avisos);
      if (v !== null && campo === 'herramienta' && e.reglas.cambioDeHerramienta) nuevo.herramientaPreparada = v;
      else if (v !== null && campo === 'herramienta' && e.reglas.herramientaConCorrector && v >= 100) {
        // Tnnoo: herramienta nn y corrector oo. Con una o dos cifras el manual no dice qué es: se deja como herramienta (D-072).
        nuevo.herramienta = Math.floor(v / 100);
        nuevo.corrector = v % 100;
      } else if (v !== null) nuevo[campo] = v;
    } else if (p.letra === 'S') {
      if (destinoS === 'ninguno') continue;
      const v = valorDe(p, e, avisos);
      if (v === null) continue;
      if (destinoS === 'limiteRpm') nuevo.limiteRpm = v;
      else nuevo.velocidad = v;
    }
  }
  const cambio = e.reglas.cambioDeHerramienta;
  if (cambio && nuevo.herramientaPreparada !== null && codigos.some((c) => c.codigo === cambio.codigo)) {
    nuevo.herramienta = nuevo.herramientaPreparada;
    nuevo.herramientaPreparada = null;
  }
  return { estado: nuevo, avisos };
}

/**
 * Estado al encender: parte de valores neutros y aplica (1) los códigos con
 * `porDefecto` y (2) las claves de configuración de máquina (`config` pisa el
 * `porDefecto` de la clave). Una clave `pendiente` sin valor en `config` no se
 * aplica (no se inventa un inicial; p. ej. movimientoInicial, D-008).
 * Si ninguna fuente fija el plano, se usa el natural del tipo de máquina.
 * La posición es (0, 0, 0) por convenio, pero todos los ejes de la máquina empiezan inciertos.
 */
export function estadoInicial(d: Dialecto, config: Record<string, string>): EstadoModal {
  const cotaX = d.configuracionMaquina.find((k) => k.clave === 'cotaX');
  const valorCotaX = config.cotaX ?? cotaX?.porDefecto;
  let e: EstadoModal = {
    tipo: d.tipo,
    plano: d.tipo === 'torno' ? 'ZX' : 'XY',
    cotas: 'absolutas',
    unidades: 'mm',
    cotaX: valorCotaX === 'diametro' ? 'diametro' : 'radio',
    ...(d.estadoModal.restablecimientos ? { cotaXAjuste: valorCotaX === 'diametro' ? 'diametro' as const : 'radio' as const } : {}),
    movimiento: null,
    compRadio: 'ninguna',
    compLongitud: false,
    origen: null,
    herramienta: null,
    herramientaPreparada: null,
    corrector: null,
    correctorLongitud: null,
    avance: null,
    tipoAvance: 'porMinuto',
    velocidad: null,
    velocidadConstante: false,
    limiteRpm: null,
    cabezal: 'parado',
    ciclo: null,
    modalesActivos: new Map(),
    posicion: { x: 0, y: 0, z: 0 },
    // Al encender no se sabe dónde está la herramienta (no es una incidencia: les pasa a todos los programas).
    posicionIncierta: new Set(EJES_DE_MAQUINA[d.tipo]),
    parametros: new Map(),
    reglas: d.estadoModal,
  };
  for (const c of d.codigos.values()) {
    if (c.porDefecto) e = aplicarCodigo(e, c, []).estado;
  }
  for (const clave of CONFIG_CON_CODIGO) {
    const k = d.configuracionMaquina.find((x) => x.clave === clave);
    const valor = config[clave] ?? (k && k.estado !== 'pendiente' ? k.porDefecto : undefined);
    const c = valor === undefined ? undefined : d.codigos.get(valor);
    if (c) e = aplicarCodigo(e, c, []).estado;
  }
  return e;
}
