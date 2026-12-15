import type { ConvencionArco } from '../nucleo/arcos';
import type { ExpansorCiclo } from '../nucleo/ciclos-tipos';
import type { EstadoModal } from '../nucleo/estado-modal';
import type { IdDialecto, SintaxisDialecto, TipoMaquina } from '../nucleo/tipos';

export type IdManual = '8055T' | '8055M' | 'HAAS-FRESA' | 'HAAS-FRESA-2023' | 'HAAS-TORNO';

/** Dónde se documenta un dato en los manuales. */
export interface Referencia {
  manual: IdManual;
  pagina: number;
  seccion?: string;
}

/**
 * `verificado`: el manual lo dice. `pendiente`: el manual no lo aclara (lleva una duda).
 * `supuesto`: solo para la configuración de máquina; el manual deja el valor a un parámetro
 * máquina y se asume uno hasta adaptarlo a la máquina del aula (F7); lleva la duda que lo recoge.
 */
export type EstadoDato = 'verificado' | 'pendiente' | 'supuesto';

/**
 * Lista cerrada de grupos modales. Un código con `grupoModal` distinto de null
 * debe usar uno de estos nombres. Dentro de un grupo solo puede haber una
 * función activa a la vez (programar otra desactiva la anterior).
 *
 * Basada en las funciones G modales del 8055T (docs/manuales/md/8055T/
 * 08-programacion-segun-codigo-iso.md, tabla de funciones G, págs. 274-275,
 * columna M) y en las M de cabezal/refrigerante; los grupos de Haas coinciden
 * con ellos salvo compLongitud (G43/G44/G49).
 */
export const GRUPOS_MODALES = [
  'movimiento',      // G00, G01, G02, G03, G33 (pág. 274)
  'plano',           // G16, G17, G18, G19 (pág. 274)
  'cotas',           // G90 / G91 (pág. 275)
  'unidades',        // G70 / G71 (pág. 275)
  'compRadio',       // G40, G41, G42 (pág. 274)
  'compLongitud',    // Haas G43, G44, G49 (no existe en el 8055)
  'origen',          // G54-G59 traslados de origen (pág. 274)
  'tipoAvance',      // G94 / G95 (pág. 275)
  'velocidad',       // G96 (velocidad de corte constante) / G97 (rpm) (pág. 275)
  'cabezal',         // M03, M04, M05 (giro y parada del cabezal); M19 en el 8055T (lazo cerrado, pág. 289)
  'refrigerante',    // M07, M08, M09
  'ciclo',           // ciclos fijos modales y su cancelación (G80, G81…). En el 8055T los ciclos no son modales (sin marca M, pág. 275) y no lo usan
  'imagenEspejo',    // G10-G14 (pág. 274). En el 8055T G11, G12 y G13 se combinan entre sí (pág. 326): sus códigos llevan null e incompatibleCon
  'arista',          // G05 (arista matada), G07 (arista viva), G50 (pág. 274); G51 look-ahead en el 8055T (págs. 324-325)
  'cabezalActivo',   // G28 (segundo cabezal) / G29 (principal) (pág. 274)
  'acopleEjes',      // G77 / G78 acoplo electrónico de ejes (pág. 275)
  'escala',          // G72 factor de escala (pág. 275)
  'origenAditivo',   // 8055T G58 / G59: traslados aditivos que se suman a G54-G57 (pág. 269)
  'ejeC',            // 8055T G15 activación del eje C; se desactiva con M03, M04, M05 (pág. 313)
  'gamaCabezal',     // 8055T M41-M44 gamas del cabezal (pág. 290)
  'planoRetroceso',  // 8055M G98 / G99: plano al que vuelve el eje longitudinal al acabar un ciclo fijo (pág. 150)
  'modoDiametro',    // Haas torno G170 / G171 / G172 (grupo 20): programación de X en radios o en diámetros (HAAS-TORNO, pág. 439)
  'chaflanRosca',    // Haas torno M23 / M24: chaflán de salida de rosca en G76 y G92, activo al encender (HAAS-TORNO, pág. 472)
] as const;

export type GrupoModal = (typeof GRUPOS_MODALES)[number];

export interface DefCodigo {
  /** 'G01', 'M03'… */
  codigo: string;
  descripcion: string;
  /** Grupo de la lista cerrada `GRUPOS_MODALES`; null si no pertenece a ninguno. */
  grupoModal: string | null;
  modal: boolean;
  tipos: TipoMaquina[];
  parametros: { obligatorios: string[]; opcionales: string[] };
  incompatibleCon?: string[];
  /** Estado al encender según el manual. */
  porDefecto?: boolean;
  /** false → la herramienta no lo simula (diagnóstico E110). */
  simulado: boolean;
  referencia: Referencia;
  estado: EstadoDato;
  idDuda?: string;
  notas?: string;
  /**
   * Trayectoria que describe el código cuando es el movimiento activo (grupo
   * `movimiento`). Sin este campo el intérprete no sabe dibujar el movimiento.
   */
  trayectoria?: 'rapido' | 'lineal' | 'arcoHorario' | 'arcoAntihorario';
  /** El código, en un bloque de arco, hace que I/J/K sean cotas absolutas del centro (8055T: G06, pág. 299). */
  centroArcoAbsoluto?: boolean;
  /**
   * Qué significan las cotas X, Y, Z del bloque cuando lleva este código.
   * Sin el campo son el punto final del movimiento activo.
   * - `preseleccion`: el punto actual pasa a tener esas cotas, sin movimiento (8055T: G92, pág. 268).
   * - `parametros`: son datos de la función, no un movimiento (p. ej. G77/G78 del 8055T, págs. 333-334).
   */
  usoCotas?: 'preseleccion' | 'parametros';
  /**
   * El código (no simulado) cambia el movimiento del bloque de forma que el
   * tramo programado no se puede dibujar:
   * - `destinoDesconocido`: el punto final no se conoce en cotas de pieza (8055T:
   *   G53 cero máquina pág. 265, G74 referencia pág. 264, G52 contra tope pág. 316,
   *   G75/G76 palpador pág. 419, G62/G63 chaveteros pág. 415 y 417, cuyo «punto inicial»
   *   de vuelta no está claro). Los ejes programados quedan con posición incierta.
   * - `soloTrayectoria`: el punto final es el programado, pero el camino no se
   *   simula (8055T: G08 arco tangente pág. 300, G09 arco por tres puntos pág. 301).
   * - `aproximacion`: el código acaba en su punto de aproximación (ver `aproximacion`;
   *   8055T: G60 pág. 409, G61 pág. 412).
   * Sin el campo, un código no simulado deja dibujar el movimiento programado (p. ej.
   * G36-G39, que solo modifican la esquina, págs. 303-309) con una incidencia.
   */
  suprimeMovimiento?: 'destinoDesconocido' | 'soloTrayectoria' | 'aproximacion';
  /** Punto de aproximación, obligatorio con `suprimeMovimiento: 'aproximacion'`. */
  aproximacion?: PuntoAproximacion;
  /**
   * Con `destinoDesconocido` y SIN cotas en el bloque: `todos` = todos los ejes quedan
   * inciertos (8055T: G74 sola busca la referencia con la subrutina REFPSUB, pág. 264).
   * Sin el campo, el código sin cotas no mueve.
   */
  sinEjes?: 'todos';
  /** El código termina el programa (8055T: M02 y M30, pág. 288). */
  finPrograma?: boolean;
  /**
   * Letra del paso de rosca en un código de movimiento que ya es roscado (8055T: L de G33, pág. 310): los tramos que
   * dibuja el bloque llevan `pasoRosca` (en mm). Sin el campo, el tramo no es de roscado o no se conoce el paso.
   */
  letraPasoRosca?: string;
}

export interface DefParametroCiclo {
  letra: string;
  significado: string;
  obligatorio: boolean;
  /** 'cs' = centésimas de segundo (p. ej. K de G83, G88 y G89 del 8055T, págs. 384 y 403). */
  unidad?: 'mm' | 'mm/rev' | 'grados' | 'veces' | 's' | 'cs';
  minimo?: number;
  maximo?: number;
  /**
   * Duda (D-NNN) en la que se apoya que el parámetro sea obligatorio: el manual no lo deja claro (p. ej. R en los
   * ciclos de la fresa Haas, D-051). Si es lo único que falta en un ciclo, el hecho se avisa como pendiente.
   */
  idDuda?: string;
}

/**
 * Punto de aproximación de un ciclo: el punto (X, Y, Z) que el propio ciclo programa en
 * cotas absolutas, separado por la distancia de seguridad (letra `distancia`) a lo largo
 * de `eje`. El sentido de esa separación no se modela: si la distancia no es cero,
 * ese eje queda con posición incierta.
 */
export interface PuntoAproximacion { eje: 'X' | 'Y' | 'Z'; distancia: string }

export interface DefCiclo {
  codigo: string;
  nombre: string;
  tipos: TipoMaquina[];
  parametros: DefParametroCiclo[];
  reglasCoherencia: { id: string; descripcion: string }[];
  referencia: Referencia;
  estado: EstadoDato;
  idDuda?: string;
  /**
   * Dónde acaba la herramienta según el manual: en el punto de llamada al ciclo o en
   * su punto de aproximación (`aproximacion` obligatorio). Lo usa el intérprete
   * cuando el ciclo no tiene expansor.
   */
  terminaEn: 'puntoLlamada' | 'aproximacion';
  /** Página del manual que dice dónde termina el ciclo. */
  referenciaFin: Referencia;
  /**
   * El ciclo es modal: queda activo y repite el mecanizado en cada bloque posterior con movimiento
   * hasta que lo anula G80 u otra causa (8055M, zona de influencia, pág. 145). Sin el campo, el ciclo
   * no es modal (8055T). Aquí solo se declara el dato; la lógica es del intérprete.
   */
  modal?: boolean;
  /** Ciclo de roscado a cuchilla: su F es el paso de la rosca y no vale la de un bloque anterior. */
  roscado?: boolean;
  /** Página del manual que dice que el ciclo es modal; obligatoria con `modal: true`. */
  referenciaModal?: Referencia;
  aproximacion?: PuntoAproximacion;
}

export interface DefConfiguracionMaquina {
  clave: string;
  descripcion: string;
  valores: string[];
  porDefecto: string;
  referencia: Referencia;
  estado: EstadoDato;
  idDuda?: string;
  notas?: string;
}

/** Sintaxis tal como se guarda en el dialecto: referencia principal y, opcionalmente, una lista por campo. */
export type SintaxisConReferencia = SintaxisDialecto & {
  referencia: Referencia;
  referencias?: Partial<Record<keyof SintaxisDialecto, Referencia[]>>;
};

/** Efecto de un código sobre los campos de `EstadoModal` (lo que se escribe en el JSON del dialecto). */
export type EfectoEstado = Partial<Omit<EstadoModal, 'modalesActivos'>>;

/**
 * Qué hace cada código de un grupo modal sobre el estado. Un código del grupo que no figure
 * en `efectos` produce un aviso (efecto vacío `{}` = «sin campo asociado, a propósito»).
 * `guardaCodigoEn`: el campo guarda el propio código del grupo (movimiento, origen).
 */
export interface ReglaGrupoEstado {
  guardaCodigoEn?: 'movimiento' | 'origen';
  efectos?: Record<string, EfectoEstado>;
  referencia: Referencia;
}

/** Grupos que se anulan al aplicar ciertos códigos de otro grupo (8055T: G15 con M03, M04 y M05). */
export interface CancelacionGrupo {
  grupo: string;
  codigos: string[];
  anula: string[];
  referencia: Referencia;
}

/** Reglas con que el estado modal interpreta los códigos y palabras del dialecto. */
export interface ReglasEstadoModal {
  grupos: Record<string, ReglaGrupoEstado>;
  cancelaciones: CancelacionGrupo[];
  /** Códigos del grupo `ciclo` que cancelan el ciclo modal (Haas y 8055M: G80). */
  cancelanCiclo: { codigos: string[]; referencia: Referencia };
  /**
   * Ciclos que son del grupo de movimiento y modales (torno Haas: G90, G92 y G94 son del grupo 01, págs. 418-422): al
   * programarlos quedan como `EstadoModal.ciclo` y los bloques siguientes con alguna de `letrasQueEjecutan` (X, Z, U o W)
   * los repiten desde la misma posición de partida; otro código del grupo de movimiento los anula. Sin este dato
   * (Fagor, fresa Haas) ningún código del grupo de movimiento deja un ciclo activo.
   */
  ciclosDeMovimiento?: { codigos: string[]; letrasQueEjecutan: string[]; referencia: Referencia };
  /**
   * Códigos que devuelven campos del estado al valor del ajuste de máquina (torno Haas: G170, M02 y M30
   * devuelven la programación de X al ajuste 285, pág. 439).
   */
  restablecimientos?: { codigos: string[]; campos: 'cotaX'[]; referencia: Referencia }[];
  /**
   * Corrector de longitud de herramienta con su propia letra (fresa Haas: G43 y G44 con H, pág. 380; G49 lo
   * cancela, pág. 387). Es distinto del corrector D de radio. Sin este dato (Fagor) `correctorLongitud` no cambia.
   */
  correctorLongitud?: { letra: string; codigos: string[]; cancelan: string[]; referencia: Referencia };
  /** La T lleva la herramienta y el corrector juntos, Tnnoo (torno Haas, pág. 219): T202 es la herramienta 2 con el 02. */
  herramientaConCorrector?: { referencia: Referencia };
  /** La T solo prepara la herramienta y este código la pone en el husillo (fresa Haas: M06, pág. 245). Sin este dato, la T la activa. */
  cambioDeHerramienta?: { codigo: string; referencia: Referencia };
  /** Destino de la palabra S según el código del bloque; sin ninguno, S es la velocidad. */
  destinoS: Record<string, { destino: 'limiteRpm' | 'ninguno'; referencia: Referencia }>;
}

/** Datos del dialecto que usa el intérprete en las sentencias de control de flujo. */
export interface DatosInterprete {
  /** Dónde documenta el manual GOTO y RPT. */
  referenciaRpt: Referencia;
  /** Aviso pendiente cuando el último bloque de un RPT es un GOTO. */
  gotoFinDeRpt: { idDuda: string; detalle: string };
  /**
   * Letras que son cotas incrementales de un eje (torno Haas: U es X incremental y W es Z incremental,
   * pág. 219). Sin este dato, esas letras no mueven nada. U sigue la programación de X (diámetro o radio).
   */
  cotasIncrementales?: { letras: Record<string, 'x' | 'y' | 'z'>; referencia: Referencia };
  /**
   * Ciclos modales al estilo Haas (fresa, págs. 461-463): el posicionamiento entre agujeros es siempre en rápido; las
   * letras del ciclo (Z, R, Q...) escritas en un bloque posterior cambian sus parámetros y no mueven ningún eje; la
   * letra de repetición (L) repite el movimiento y el ciclo, y L0 impide ejecutarlo en ese bloque. Sin este dato
   * (Fagor) cada bloque se mueve con el movimiento modal y la repetición es N.
   */
  ciclosModales?: {
    letraRepeticion: string;
    /**
     * Letras que sitúan el ciclo (el agujero) y se mueven en rápido antes de ejecutarlo. Sin este dato, X e Y (fresa); en
     * el torno solo X: Z es la profundidad y C e Y son de herramienta motorizada (págs. 409-413).
     */
    letrasPosicion?: string[];
    /**
     * Letras de eje con las que el ciclo es de herramienta motorizada y no se simula (torno Haas: C e Y, págs. 409-413):
     * el ciclo no se dibuja y se dice el motivo.
     */
    sinSimular?: { letras: string[]; motivo: string };
    referencia: Referencia;
  };
}

/** Elemento de la cabecera de seguridad mínima de un dialecto (regla E100). */
export interface ElementoCabecera {
  id: string;
  /** Nombre para el alumno, con los códigos. */
  nombre: string;
  /** Códigos que fijan el elemento: basta uno de ellos antes del primer movimiento. */
  codigos: string[];
  /** Lo que se propone en el ejemplo. */
  propuesto: string;
  /** Cuándo hace falta: siempre, o solo si el programa usa velocidad de corte constante (G96). */
  cuando: 'siempre' | 'velocidadConstante';
  /** Qué hace el CNC si el programa no lo fija, con su página. */
  siFalta: string;
  /** true si el manual fija el valor al encender (no depende de un parámetro máquina). */
  porDefectoFijo: boolean;
  /** Qué hacen los ejemplos del manual. */
  ejemplosDelManual: string;
  /** Otra regla que ya avisa de este elemento: E100 no lo repite. */
  avisaOtraRegla?: string;
  referencia: Referencia;
}

export interface Dialecto {
  /** Convención de los arcos del control (centro incremental/absoluto y signo de R). */
  convencionArco: ConvencionArco;
  /** Convención con el centro en cotas absolutas, para bloques con un código `centroArcoAbsoluto` (8055T: G06). */
  convencionArcoCentroAbsoluto?: ConvencionArco;
  id: IdDialecto;
  nombre: string;
  tipo: TipoMaquina;
  sintaxis: SintaxisConReferencia;
  codigos: Map<string, DefCodigo>;
  ciclos: Map<string, DefCiclo>;
  configuracionMaquina: DefConfiguracionMaquina[];
  /** Reglas del estado modal (efecto de cada código, cancelaciones, destino de S). */
  estadoModal: ReglasEstadoModal;
  /** Datos del intérprete (control de flujo). */
  interprete: DatosInterprete;
  /** Cabecera de seguridad mínima (E100); sin ella la regla no comprueba nada. */
  cabeceraSeguridad?: ElementoCabecera[];
  /**
   * Expansores de los ciclos fijos del dialecto, por código ('G81'…). Los aporta el propio
   * dialecto (8055T: `fagor-8055t/ciclos.ts`); el intérprete los usa si sus opciones no
   * traen otros. Un ciclo sin expansor no se simula.
   */
  expansores?: Record<string, ExpansorCiclo>;
}

/** Forma de un dialecto tal como se guarda en JSON (listas en vez de `Map`). */
export interface DialectoJSON {
  /** Convención de los arcos del control (centro incremental/absoluto y signo de R). */
  convencionArco: ConvencionArco;
  /** Convención con el centro en cotas absolutas, para bloques con un código `centroArcoAbsoluto` (8055T: G06). */
  convencionArcoCentroAbsoluto?: ConvencionArco;
  id: IdDialecto;
  nombre: string;
  tipo: TipoMaquina;
  sintaxis: SintaxisConReferencia;
  codigos: DefCodigo[];
  ciclos: DefCiclo[];
  configuracionMaquina: DefConfiguracionMaquina[];
  /** Reglas del estado modal (efecto de cada código, cancelaciones, destino de S). */
  estadoModal: ReglasEstadoModal;
  /** Datos del intérprete (control de flujo). */
  interprete: DatosInterprete;
  /** Cabecera de seguridad mínima (E100); sin ella la regla no comprueba nada. */
  cabeceraSeguridad?: ElementoCabecera[];
  /** Expansores de los ciclos (código TypeScript, no JSON): ver `Dialecto.expansores`. */
  expansores?: Record<string, ExpansorCiclo>;
}

/** Extrae los identificadores `D-NNN` de los títulos `## D-NNN · …` de DUDAS.md. */
export function extraerIdsDudas(textoDudas: string): Set<string> {
  const ids = new Set<string>();
  for (const m of textoDudas.matchAll(/^## (D-\d{3,})\b/gm)) ids.add(m[1]);
  return ids;
}

const TRAYECTORIAS: readonly string[] = ['rapido', 'lineal', 'arcoHorario', 'arcoAntihorario'];
const SUPRESIONES: readonly string[] = ['destinoDesconocido', 'soloTrayectoria', 'aproximacion'];
const FINES_CICLO: readonly string[] = ['puntoLlamada', 'aproximacion'];
const EJES_APROXIMACION: readonly string[] = ['X', 'Y', 'Z'];

/**
 * Valida un dialecto contra el esquema. Devuelve la lista de problemas
 * (vacía si es correcto); no lanza excepciones.
 */
export function validarDialecto(d: DialectoJSON, idsDudas: ReadonlySet<string>): string[] {
  const errores: string[] = [];
  const grupos: readonly string[] = GRUPOS_MODALES;

  const revisaDato = (donde: string, ref: Referencia | undefined, estado: EstadoDato, idDuda?: string, permiteSupuesto = false): void => {
    if (!ref) errores.push(`${donde}: falta la referencia al manual.`);
    else if (!(ref.pagina > 0)) errores.push(`${donde}: la referencia debe tener página mayor que 0.`);
    if (estado === 'supuesto' && !permiteSupuesto) errores.push(`${donde}: «supuesto» solo se admite en la configuración de máquina.`);
    if (estado === 'pendiente' || estado === 'supuesto') {
      if (!idDuda) errores.push(`${donde}: es ${estado} y no indica idDuda.`);
      else if (!idsDudas.has(idDuda)) errores.push(`${donde}: la duda ${idDuda} no existe en docs/DUDAS.md.`);
    }
  };

  revisaDato('sintaxis', d.sintaxis?.referencia, 'verificado');
  for (const [campo, refs] of Object.entries(d.sintaxis?.referencias ?? {})) {
    for (const r of refs ?? []) revisaDato(`sintaxis.${campo}`, r, 'verificado');
  }

  /** `aproximacion` es obligatoria si `requerida`, y solo se admite entonces. */
  const revisaAproximacion = (donde: string, requerida: boolean, a: PuntoAproximacion | undefined): void => {
    if (requerida && !a) errores.push(`${donde}: falta aproximacion (eje y letra de la distancia).`);
    if (!requerida && a) errores.push(`${donde}: aproximacion solo con terminaEn aproximacion.`);
    if (a && !EJES_APROXIMACION.includes(a.eje)) errores.push(`${donde}: eje de aproximacion no válido «${a.eje}».`);
  };

  const vistos = new Set<string>();
  for (const c of d.codigos) {
    const donde = `código ${c.codigo}`;
    if (vistos.has(c.codigo)) errores.push(`${donde}: código repetido.`);
    vistos.add(c.codigo);
    revisaDato(donde, c.referencia, c.estado, c.idDuda);
    if (c.grupoModal !== null && !grupos.includes(c.grupoModal)) {
      errores.push(`${donde}: grupoModal desconocido «${c.grupoModal}».`);
    }
    if (c.trayectoria !== undefined && !TRAYECTORIAS.includes(c.trayectoria)) {
      errores.push(`${donde}: trayectoria no válida «${c.trayectoria}».`);
    } else if (c.trayectoria !== undefined && c.grupoModal !== 'movimiento') {
      errores.push(`${donde}: trayectoria fuera del grupo movimiento.`);
    }
    if (c.usoCotas !== undefined && c.trayectoria !== undefined) {
      errores.push(`${donde}: usoCotas y trayectoria no pueden ir juntos.`);
    }
    if (c.grupoModal === 'movimiento' && c.simulado && c.trayectoria === undefined && !d.estadoModal?.ciclosDeMovimiento?.codigos.includes(c.codigo)) {
      errores.push(`${donde}: código de movimiento simulado sin trayectoria.`);
    }
    if (c.suprimeMovimiento !== undefined) {
      if (!SUPRESIONES.includes(c.suprimeMovimiento)) {
        errores.push(`${donde}: suprimeMovimiento no válido «${c.suprimeMovimiento}».`);
      } else if (c.usoCotas !== undefined || c.trayectoria !== undefined) {
        errores.push(`${donde}: suprimeMovimiento no puede ir con usoCotas ni con trayectoria.`);
      }
    }
    revisaAproximacion(donde, c.suprimeMovimiento === 'aproximacion', c.aproximacion);
    if (c.sinEjes !== undefined && c.sinEjes !== 'todos') errores.push(`${donde}: sinEjes no válido «${c.sinEjes}».`);
    if (c.letraPasoRosca !== undefined && ![...c.parametros.obligatorios, ...c.parametros.opcionales].includes(c.letraPasoRosca)) {
      errores.push(`${donde}: letraPasoRosca «${c.letraPasoRosca}» no es un parámetro del código.`);
    }
  }

  const ciclos = new Set<string>();
  for (const c of d.ciclos) {
    const donde = `ciclo ${c.codigo}`;
    if (ciclos.has(c.codigo)) errores.push(`${donde}: ciclo repetido.`);
    ciclos.add(c.codigo);
    revisaDato(donde, c.referencia, c.estado, c.idDuda);
    for (const p of c.parametros) {
      if (p.idDuda && !idsDudas.has(p.idDuda)) errores.push(`${donde}, parámetro ${p.letra}: la duda ${p.idDuda} no existe en docs/DUDAS.md.`);
    }
    if (!FINES_CICLO.includes(c.terminaEn)) errores.push(`${donde}: terminaEn no válido «${c.terminaEn}».`);
    revisaDato(`${donde} (fin)`, c.referenciaFin, 'verificado');
    revisaAproximacion(donde, c.terminaEn === 'aproximacion', c.aproximacion);
    if (c.modal) revisaDato(`${donde} (modal)`, c.referenciaModal, 'verificado');
    else if (c.referenciaModal) errores.push(`${donde}: referenciaModal solo con modal.`);
  }

  for (const k of d.configuracionMaquina) {
    revisaDato(`configuración ${k.clave}`, k.referencia, k.estado, k.idDuda, true);
  }
  const em = d.estadoModal;
  for (const [g, r] of Object.entries(em?.grupos ?? {})) {
    revisaDato(`estadoModal.grupos.${g}`, r.referencia, 'verificado');
    if (!grupos.includes(g)) errores.push(`estadoModal.grupos.${g}: grupo modal desconocido.`);
    if (!r.guardaCodigoEn && !r.efectos) errores.push(`estadoModal.grupos.${g}: sin efectos ni guardaCodigoEn.`);
  }
  for (const c of em?.cancelaciones ?? []) {
    revisaDato(`estadoModal.cancelaciones.${c.grupo}`, c.referencia, 'verificado');
    for (const g of [c.grupo, ...c.anula]) if (!grupos.includes(g)) errores.push(`estadoModal.cancelaciones.${c.grupo}: grupo modal desconocido «${g}».`);
  }
  if (em) revisaDato('estadoModal.cancelanCiclo', em.cancelanCiclo?.referencia, 'verificado');
  if (em?.ciclosDeMovimiento) {
    revisaDato('estadoModal.ciclosDeMovimiento', em.ciclosDeMovimiento.referencia, 'verificado');
    for (const c of em.ciclosDeMovimiento.codigos) {
      if (!d.ciclos.some((x) => x.codigo === c)) errores.push(`estadoModal.ciclosDeMovimiento: ${c} no es un ciclo del dialecto.`);
      if (d.codigos.find((x) => x.codigo === c)?.grupoModal !== 'movimiento') errores.push(`estadoModal.ciclosDeMovimiento: ${c} no es del grupo movimiento.`);
    }
  }
  for (const [c, r] of Object.entries(em?.destinoS ?? {})) revisaDato(`estadoModal.destinoS.${c}`, r.referencia, 'verificado');
  if (d.interprete?.ciclosModales) revisaDato('interprete.ciclosModales', d.interprete.ciclosModales.referencia, 'verificado');
  if (d.interprete) {
    revisaDato('interprete.referenciaRpt', d.interprete.referenciaRpt, 'verificado');
    if (!idsDudas.has(d.interprete.gotoFinDeRpt.idDuda)) errores.push(`interprete.gotoFinDeRpt: la duda ${d.interprete.gotoFinDeRpt.idDuda} no existe en docs/DUDAS.md.`);
  }
  for (const e of d.cabeceraSeguridad ?? []) revisaDato(`cabecera ${e.id}`, e.referencia, 'verificado');
  return errores;
}
