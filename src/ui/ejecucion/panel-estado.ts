/**
 * Panel del estado modal en la ejecución bloque a bloque. La primera parte es pura (textos en
 * español a partir de EstadoModal); la segunda pinta el panel. No imita la pantalla de ningún
 * control: es una hoja de proceso con los campos en lenguaje llano, el código entre paréntesis y
 * los cambios marcados con la palabra «cambia» y «antes → después», no solo con color.
 */
import { numeroEs } from '../../comun/formato';
import type { Dialecto } from '../../dialectos/esquema';
import type { Programa } from '../../nucleo/ast';
import type { EstadoModal, Posicion } from '../../nucleo/estado-modal';
import { nombreCodigo, type PasoTraza } from '../../nucleo/interprete';
import type { Incidencia, TipoIncidencia } from '../../nucleo/trayectoria';
import { el, nuevoId } from '../dom';

export interface CampoEstado { clave: string; etiqueta: string; antes: string; despues: string; cambia: boolean }

/** Lo que el panel toma del dialecto y de la configuración: significados y valores pendientes. */
export interface ContextoEstado {
  /** Descripción del código en las tablas del dialecto (codigos.json). */
  descripcion?(codigo: string): string | undefined;
  /** Campo del estado → duda de docs/DUDAS.md, si su valor inicial está pendiente de validar (p. ej. movimiento → D-008). */
  pendientes?: Readonly<Record<string, string>>;
  /**
   * Campo del estado → duda, si su valor sale de un supuesto (p. ej. unidades → D-027) y el alumno no lo
   * ha elegido. Con `contextoDelPaso` se quita en cuanto el programa escribe el código.
   */
  supuestos?: Readonly<Record<string, string>>;
}

const SIN_DEFINIR = 'sin definir';
const MM_POR_PULGADA = 25.4;

/** Claves de configuración de máquina → campo del estado que fijan al encender. */
const CLAVE_CONFIG_A_CAMPO: Readonly<Record<string, string>> = {
  movimientoInicial: 'movimiento', plano: 'plano', unidades: 'unidades', cotas: 'cotas', tipoAvance: 'avance', cotaX: 'cotaX',
};

/** Grupo modal de los códigos que fijan cada campo supuesto (codigos.json: G70/G71, G90/G91, G94/G95). */
const GRUPO_DEL_CAMPO: Readonly<Record<string, string>> = { unidades: 'unidades', cotas: 'cotas', avance: 'tipoAvance' };

/**
 * Contexto a partir del dialecto y de la configuración que ha elegido el alumno (sin rellenar con los
 * valores por defecto: un valor por defecto «supuesto» es justo lo que hay que avisar).
 */
export function contextoEstado(d: Dialecto, config: Record<string, string>): ContextoEstado {
  const pendientes: Record<string, string> = {};
  const supuestos: Record<string, string> = {};
  for (const k of d.configuracionMaquina) {
    const campo = CLAVE_CONFIG_A_CAMPO[k.clave];
    if (!campo || !k.idDuda) continue;
    const v = config[k.clave];
    if (v !== undefined && k.valores.includes(v)) continue;
    if (k.estado === 'pendiente') pendientes[campo] = k.idDuda;
    else if (k.estado === 'supuesto') supuestos[campo] = k.idDuda;
  }
  return { descripcion: (c) => d.codigos.get(c)?.descripcion, pendientes, supuestos };
}

/**
 * Para cada campo supuesto, el primer paso de la traza cuyo bloque escribe un código de su grupo modal
 * (p. ej. G71 para las unidades). Los campos que el programa no fija nunca no aparecen.
 */
export function primerPasoQueFija(
  pasos: readonly PasoTraza[], p: Programa, d: Pick<Dialecto, 'codigos'>, ctx: ContextoEstado,
): Record<string, number> {
  const salida: Record<string, number> = {};
  const campos = Object.keys(ctx.supuestos ?? {}).filter((c) => GRUPO_DEL_CAMPO[c]);
  if (campos.length === 0) return salida;
  pasos.forEach((paso, i) => {
    for (const w of p.bloques[paso.indiceBloque]?.palabras ?? []) {
      if (w.letra !== 'G' || w.valor.tipo !== 'numero') continue;
      const grupo = d.codigos.get(nombreCodigo('G', w.valor.valor))?.grupoModal;
      for (const c of campos) if (grupo === GRUPO_DEL_CAMPO[c] && salida[c] === undefined) salida[c] = i;
    }
  });
  return salida;
}

/** Contexto del estado antes y después del paso `i`: un supuesto deja de serlo en el paso que lo fija. */
export function contextoDelPaso(ctx: ContextoEstado, primero: Readonly<Record<string, number>>, i: number): { antes: ContextoEstado; despues: ContextoEstado } {
  const quedan = (hasta: number): Record<string, string> =>
    Object.fromEntries(Object.entries(ctx.supuestos ?? {}).filter(([c]) => primero[c] === undefined || primero[c]! > hasta));
  return { antes: { ...ctx, supuestos: quedan(i - 1) }, despues: { ...ctx, supuestos: quedan(i) } };
}

function conSupuesto(clave: string, texto: string, ctx: ContextoEstado): string {
  const duda = ctx.supuestos?.[clave];
  return duda ? `${texto} — supuesto, el programa no lo fija (${duda})` : texto;
}

/**
 * Significado en palabras del alumno de los códigos de movimiento. El resto de códigos toman la
 * descripción de las tablas del dialecto; estos no, porque las de codigos.json son los nombres formales
 * del manual («Interpolación circular a derechas», «Posicionamiento rápido»), que en una fila del panel
 * que el alumno mira a cada paso dicen menos que «arco en sentido horario» o «rápido, sin mecanizar».
 */
const MOVIMIENTO_LLANO: Readonly<Record<string, string>> = {
  G00: 'rápido, sin mecanizar',
  G01: 'avance en línea recta',
  G02: 'arco en sentido horario',
  G03: 'arco en sentido antihorario',
};

const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

function codigoConSignificado(codigo: string, ctx: ContextoEstado, llano: Readonly<Record<string, string>> = {}): string {
  const s = llano[codigo] ?? ctx.descripcion?.(codigo);
  return s ? `${codigo} (${minuscula(s)})` : codigo;
}

function sinDefinir(clave: string, ctx: ContextoEstado): string {
  const duda = ctx.pendientes?.[clave];
  return duda ? `${SIN_DEFINIR} (pendiente de validar, ${duda})` : SIN_DEFINIR;
}

const cod = (e: EstadoModal, grupo: string, porDefecto: string): string => e.modalesActivos.get(grupo) ?? porDefecto;

/** Un campo del estado: etiqueta y texto de su valor. `solo` limita el campo a un tipo de máquina o a cuando tiene valor. */
interface DefCampo {
  clave: string;
  etiqueta: string;
  texto(e: EstadoModal, ctx: ContextoEstado): string;
  mostrar?(antes: EstadoModal, despues: EstadoModal): boolean;
}

const CAMPOS: readonly DefCampo[] = [
  {
    clave: 'movimiento', etiqueta: 'Movimiento',
    texto: (e, ctx) => (e.movimiento ? codigoConSignificado(e.movimiento, ctx, MOVIMIENTO_LLANO) : sinDefinir('movimiento', ctx)),
  },
  {
    clave: 'compRadio', etiqueta: 'Compensación de radio',
    texto: (e) => {
      switch (e.compRadio) {
        case 'izquierda': return `${cod(e, 'compRadio', 'G41')} (a la izquierda)`;
        case 'derecha': return `${cod(e, 'compRadio', 'G42')} (a la derecha)`;
        default: return `${cod(e, 'compRadio', 'G40')} (sin compensación)`;
      }
    },
  },
  {
    clave: 'herramienta', etiqueta: 'Herramienta',
    texto: (e) => {
      // Fresa Haas: la T espera al M06.
      if (e.reglas.cambioDeHerramienta && e.herramientaPreparada !== null) return `${e.herramienta === null ? 'ninguna en el husillo' : `T${numeroEs(e.herramienta)}`}; T${numeroEs(e.herramientaPreparada)} preparada, a falta de ${e.reglas.cambioDeHerramienta.codigo}`;
      if (e.herramienta === null) return e.corrector === null ? SIN_DEFINIR : `sin definir, corrector D${numeroEs(e.corrector)}`;
      // Torno Haas: el corrector va dentro de la T (T101), sin letra propia.
      if (e.reglas.herramientaConCorrector) return `T${numeroEs(e.herramienta)}, ${e.corrector ? `corrector ${numeroEs(e.corrector)}` : 'sin corrector'}`;
      return `T${numeroEs(e.herramienta)}, ${e.corrector === null ? 'sin corrector' : `corrector D${numeroEs(e.corrector)}`}`;
    },
  },
  {
    clave: 'avance', etiqueta: 'Avance',
    texto: (e, ctx) => {
      const unidad = e.unidades === 'pulgadas' ? 'pulgadas' : 'mm';
      const tipo = e.tipoAvance === 'porVuelta' ? `${unidad}/vuelta` : `${unidad}/min`;
      const codigo = cod(e, 'tipoAvance', e.tipoAvance === 'porVuelta' ? 'G95' : 'G94');
      return e.avance === null ? sinDefinir('avance', ctx) : conSupuesto('avance', `${numeroEs(e.avance)} ${tipo} (${codigo})`, ctx);
    },
  },
  { clave: 'cabezal', etiqueta: 'Cabezal', texto: (e) => textoCabezal(e) },
  {
    clave: 'cotas', etiqueta: 'Cotas',
    texto: (e, ctx) => conSupuesto('cotas', e.cotas === 'incrementales' ? `incrementales (${cod(e, 'cotas', 'G91')})` : `absolutas (${cod(e, 'cotas', 'G90')})`, ctx),
  },
  {
    clave: 'unidades', etiqueta: 'Unidades',
    texto: (e, ctx) => conSupuesto('unidades', e.unidades === 'pulgadas' ? `pulgadas (${cod(e, 'unidades', 'G70')})` : `mm (${cod(e, 'unidades', 'G71')})`, ctx),
  },
  {
    clave: 'cotaX', etiqueta: 'Cota X',
    texto: (e) => (e.cotaX === 'diametro' ? 'en diámetro (Ø)' : 'en radio'),
    mostrar: (a, d) => a.tipo === 'torno' || d.tipo === 'torno',
  },
  {
    clave: 'plano', etiqueta: 'Plano',
    texto: (e) => {
      const g = e.modalesActivos.get('plano');
      return g ? `${e.plano} (${g})` : e.plano;
    },
  },
  { clave: 'origen', etiqueta: 'Origen', texto: (e, ctx) => e.origen ?? sinDefinir('origen', ctx) },
  {
    clave: 'ciclo', etiqueta: 'Ciclo fijo activo',
    texto: (e, ctx) => (e.ciclo ? codigoConSignificado(e.ciclo.codigo, ctx) : 'ninguno'),
    mostrar: (a, d) => a.ciclo !== null || d.ciclo !== null,
  },
  {
    clave: 'compLongitud', etiqueta: 'Compensación de longitud',
    texto: (e) => (e.compLongitud ? `activa (${cod(e, 'compLongitud', 'G43')})` : `sin compensación (${cod(e, 'compLongitud', 'G49')})`),
    mostrar: (a, d) => a.tipo === 'fresa' || d.tipo === 'fresa',
  },
];

const CODIGO_SENTIDO: Readonly<Record<EstadoModal['cabezal'], string>> = { horario: 'M03', antihorario: 'M04', parado: 'M05' };

/** «horario (M03) a 180 m/min, máx. 2500 rpm», «parado (M05)», «parado; preparado a 800 rpm». */
function textoCabezal(e: EstadoModal): string {
  const unidadCorte = e.unidades === 'pulgadas' ? 'pies/min' : 'm/min';
  const velocidad = e.velocidad === null ? null : `${numeroEs(e.velocidad)} ${e.velocidadConstante ? unidadCorte : 'rpm'}`;
  const limite = e.limiteRpm === null ? '' : `, máx. ${numeroEs(e.limiteRpm)} rpm`;
  // M05 solo si el programa lo ha escrito: al encender el cabezal está parado sin código.
  const codigo = e.cabezal === 'parado' && !e.modalesActivos.has('cabezal') ? '' : ` (${CODIGO_SENTIDO[e.cabezal]})`;
  if (e.cabezal === 'parado') return `parado${codigo}${velocidad ? `; preparado a ${velocidad}` : ''}${limite}`;
  return `${e.cabezal}${codigo}${velocidad ? ` a ${velocidad}` : ', sin velocidad'}${limite}`;
}

/**
 * Campos del estado antes y después de un paso, en el orden fijo del panel (el alumno aprende dónde
 * mirar). `cambia` compara los textos: lo que el alumno lee es lo que se marca (también que un valor
 * supuesto pase a fijarlo el programa). `ctxAntes` es el contexto del estado de antes, si difiere.
 */
export function cambiosDeEstado(antes: EstadoModal, despues: EstadoModal, ctx: ContextoEstado = {}, ctxAntes: ContextoEstado = ctx): CampoEstado[] {
  const salida: CampoEstado[] = [];
  for (const c of CAMPOS) {
    if (c.mostrar && !c.mostrar(antes, despues)) continue;
    const a = c.texto(antes, ctxAntes);
    const d = c.texto(despues, ctx);
    salida.push({ clave: c.clave, etiqueta: c.etiqueta, antes: a, despues: d, cambia: a !== d });
  }
  return salida;
}

/**
 * Posición como la programó el alumno: unidades del programa y, en torno, X en diámetro («40 (Ø)»)
 * si `cotaX` es diámetro (internamente X va en radio). Los ejes inciertos, «desconocida».
 */
/** Unidad en que se leen las cotas de la posición. */
export function unidadPosicion(e: Pick<EstadoModal, 'unidades'>): string {
  return e.unidades === 'pulgadas' ? 'pulgadas' : 'mm';
}

/**
 * ¿Ha cambiado la posición de verdad? Se comparan los números (con una tolerancia de redondeo), no los
 * textos: dos cotas distintas pueden escribirse igual con tres decimales, y un cambio de G71 a G70 cambia
 * el texto sin mover la herramienta. Un eje que pasa a ser (o deja de ser) desconocido cuenta como cambio.
 */
export function posicionCambia(antes: EstadoModal, despues: EstadoModal): boolean {
  const ejes: (keyof Posicion)[] = despues.tipo === 'torno' ? ['x', 'z'] : ['x', 'y', 'z'];
  return ejes.some((eje) => {
    const ia = antes.posicionIncierta.has(eje);
    const id = despues.posicionIncierta.has(eje);
    if (ia || id) return ia !== id;
    return Math.abs(antes.posicion[eje] - despues.posicion[eje]) > 1e-9;
  });
}

export function posicionComoProgramada(p: Posicion, e: EstadoModal): { etiqueta: string; valor: string }[] {
  const ejes: (keyof Posicion)[] = e.tipo === 'torno' ? ['x', 'z'] : ['x', 'y', 'z'];
  const factor = e.unidades === 'pulgadas' ? 1 / MM_POR_PULGADA : 1;
  const dec = e.unidades === 'pulgadas' ? 4 : 3;
  return ejes.map((eje) => {
    const etiqueta = eje.toUpperCase();
    if (e.posicionIncierta.has(eje)) return { etiqueta, valor: 'desconocida' };
    const diametro = e.tipo === 'torno' && eje === 'x' && e.cotaX === 'diametro';
    const v = numeroEs((diametro ? 2 : 1) * p[eje] * factor, dec);
    return { etiqueta, valor: diametro ? `${v} (Ø)` : v };
  });
}

const TITULO_INCIDENCIA: Readonly<Record<TipoIncidencia, string>> = {
  variableDesconocida: 'Parámetro sin valor',
  valorNoEvaluable: 'Valor que no se puede calcular',
  limiteEjecucion: 'Límite de bloques ejecutados',
  destinoInexistente: 'Salto o llamada sin destino',
  codigoDesconocido: 'Código desconocido',
  noSimulado: 'No se simula',
  arcoIncoherente: 'El arco no cuadra',
  cicloIncompleto: 'Ciclo incompleto',
  cicloInvalido: 'Ciclo no válido',
  pendienteValidar: 'Pendiente de validar',
  movimientoIndefinido: 'Movimiento sin definir',
  posicionIncierta: 'Posición desconocida',
};

/** Incidencia del intérprete en texto llano: un título corto y el detalle tal como lo escribe el intérprete. */
export function textoIncidencia(i: Pick<Incidencia, 'tipo' | 'detalle'>): { titulo: string; detalle: string } {
  return { titulo: TITULO_INCIDENCIA[i.tipo] ?? 'Aviso', detalle: i.detalle };
}

// ------------------------------------------------------------------ DOM

export interface DatosPanel {
  antes: EstadoModal;
  despues: EstadoModal;
  incidencias: readonly Incidencia[];
  /** Tramos que dibuja el paso: sin tramos, se dice. */
  tramos: number;
}

export interface PanelEstado {
  raiz: HTMLElement;
  /** Pinta el estado de un paso; null deja el panel vacío (fuera de la ejecución bloque a bloque). */
  pintar(datos: DatosPanel | null, ctx: ContextoEstado, ctxAntes?: ContextoEstado): void;
}

export function crearPanelEstado(): PanelEstado {
  const idTitulo = nuevoId('estado-titulo');
  const resumen = el('p', { class: 'estado-resumen' });
  const posicion = el('dl', { class: 'estado-posicion' });
  const desde = el('p', { class: 'estado-desde' });
  const tituloPosicion = el('h4', { class: 'estado-subtitulo' }, 'Posición');
  const cuerpo = el('tbody');
  const tabla = el('table', { class: 'estado-tabla' },
    el('caption', { class: 'solo-lectores' }, 'Estado modal tras el paso; las filas que cambian dicen el valor de antes y el de después'),
    cuerpo);
  const listaIncidencias = el('ul', { class: 'estado-incidencias-lista' });
  const incidencias = el('div', { class: 'estado-incidencias' }, el('h4', { class: 'estado-subtitulo' }, 'Incidencias del paso'), listaIncidencias);
  const raiz = el('section', { class: 'estado', 'aria-labelledby': idTitulo },
    el('div', { class: 'estado-cabeza' }, el('h3', { class: 'estado-titulo', id: idTitulo }, 'Estado tras el paso'), resumen),
    el('div', { class: 'estado-bloque-posicion' }, tituloPosicion, posicion, desde),
    // Las incidencias, antes de la tabla: son lo primero que hay que leer cuando las hay.
    incidencias, tabla);

  return {
    raiz,
    pintar(datos, ctx, ctxAntes = ctx) {
      if (!datos) { raiz.hidden = true; return; }
      raiz.hidden = false;
      const campos = cambiosDeEstado(datos.antes, datos.despues, ctx, ctxAntes);
      const cambian = campos.filter((c) => c.cambia);
      resumen.textContent = cambian.length === 0 ? 'No cambia nada del estado.' : '';
      resumen.hidden = cambian.length > 0;

      const ahora = posicionComoProgramada(datos.despues.posicion, datos.despues);
      const previa = posicionComoProgramada(datos.antes.posicion, datos.antes);
      posicion.replaceChildren(...ahora.map((c) => el('div', { class: 'estado-eje' },
        el('dt', {}, c.etiqueta), el('dd', { class: c.valor === 'desconocida' ? 'estado-desconocida' : '' }, c.valor))));
      tituloPosicion.textContent = `Posición (${unidadPosicion(datos.despues)})`;
      const seMueve = posicionCambia(datos.antes, datos.despues);
      desde.textContent = seMueve
        ? `Venía de ${previa.map((c) => `${c.etiqueta} ${c.valor}`).join('  ')}.`
        : datos.tramos === 0 ? 'Este paso no mueve la herramienta.'
          : `Hace ${datos.tramos} ${datos.tramos === 1 ? 'tramo' : 'tramos'} y vuelve al punto de partida.`;

      // «D-008» no se parte al final de una línea.
      const sinCorte = (t: string) => t.replace(/\b([A-Z])-(\d)/g, '$1\u2011$2');
      const fila = (c: CampoEstado) => {
        const valor = c.cambia
          ? el('td', { class: 'estado-valor' },
            el('span', { class: 'estado-antes' }, el('span', { class: 'solo-lectores' }, 'antes '), sinCorte(c.antes)),
            el('span', { class: 'estado-flecha', 'aria-hidden': 'true' }, ' → '),
            el('span', { class: 'estado-despues' }, el('span', { class: 'solo-lectores' }, ', ahora '), sinCorte(c.despues)))
          : el('td', { class: 'estado-valor' }, sinCorte(c.despues));
        return el('tr', { class: c.cambia ? 'estado-fila estado-fila--cambia' : 'estado-fila' },
          el('th', { scope: 'row' }, c.etiqueta),
          valor,
          el('td', { class: 'estado-marca' }, c.cambia ? el('span', { class: 'marca-cambia' }, 'cambia') : null));
      };
      // Lo que cambia, arriba (se ve sin desplazar el panel); lo demás, debajo, en el orden fijo de siempre.
      const grupo = (texto: string) => el('tr', { class: 'estado-grupo' }, el('th', { scope: 'colgroup', colspan: 3 }, texto));
      const siguen = campos.filter((c) => !c.cambia);
      cuerpo.replaceChildren(
        ...(cambian.length ? [grupo('Cambia en este paso'), ...cambian.map(fila)] : []),
        ...(siguen.length ? [grupo(cambian.length ? 'Sigue igual' : 'Estado'), ...siguen.map(fila)] : []),
      );

      listaIncidencias.replaceChildren(...datos.incidencias.map((i) => {
        const t = textoIncidencia(i);
        return el('li', { class: `estado-incidencia estado-incidencia--${i.tipo}` }, el('strong', {}, `${t.titulo}. `), t.detalle);
      }));
      incidencias.hidden = datos.incidencias.length === 0;
    },
  };
}
