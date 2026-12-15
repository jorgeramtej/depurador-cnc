import { REGISTRO } from '../../dialectos/registro';
import { cargarDialecto } from '../../dialectos/cargar';
import type { IdDialecto } from '../../nucleo/tipos';
import type { Almacen } from '../estado-app';
import { configCompleta, TOLERANCIA_POR_DEFECTO } from '../estado-app';
import { el, escribirNumero, leerNumero, nuevoId } from '../dom';

/** Los cuatro controles del proyecto. Los que aún no tienen tablas salen deshabilitados con su fase. */
export const CONTROLES: { id: IdDialecto; nombre: string; fase: number }[] = [
  { id: 'fagor-8055t', nombre: 'Fagor 8055T (torno)', fase: 1 },
  { id: 'fagor-8055m', nombre: 'Fagor 8055M (fresa)', fase: 3 },
  { id: 'haas-torno', nombre: 'Haas torno (programación Haas)', fase: 4 },
  { id: 'haas-fresa', nombre: 'Haas fresa (programación Haas)', fase: 4 },
];

/** Selector de máquina de la cabecera. */
export function selectorMaquina(almacen: Almacen): HTMLElement {
  const id = nuevoId('maquina');
  const sel = el('select', { id, class: 'campo-select' });
  for (const c of CONTROLES) {
    const disponible = REGISTRO[c.id] !== undefined;
    const op = el('option', { value: c.id, disabled: !disponible }, disponible ? c.nombre : `${c.nombre}. Disponible en la fase ${c.fase}`);
    sel.append(op);
  }
  sel.value = almacen.obtener().dialecto;
  sel.addEventListener('change', () => almacen.cambiar({ dialecto: sel.value as IdDialecto, config: {}, diagnosticoSeleccionado: null, bloqueSeleccionado: null }));
  almacen.suscribir((e) => { if (sel.value !== e.dialecto) sel.value = e.dialecto; });
  return el('div', { class: 'campo campo--maquina' }, el('label', { for: id }, 'Máquina'), sel);
}

/**
 * Configuración de la máquina: un desplegable por clave de `configuracion.json`, con su
 * descripción, la página del manual y, si el dato está pendiente, el distintivo.
 */
export function formularioConfiguracion(almacen: Almacen): HTMLElement {
  const caja = el('div', { class: 'config-lista' });
  const pintar = () => {
    const e = almacen.obtener();
    const valores = configCompleta(e);
    caja.replaceChildren();
    for (const def of cargarDialecto(e.dialecto).configuracionMaquina) {
      const id = nuevoId(`cfg-${def.clave}`);
      const idAyuda = `${id}-ayuda`;
      const sel = el('select', { id, class: 'campo-select', 'aria-describedby': idAyuda });
      const pendiente = def.estado === 'pendiente';
      if (pendiente) sel.append(el('option', { value: '' }, 'Sin definir (pendiente de validar)'));
      for (const v of def.valores) sel.append(el('option', { value: v }, etiquetaValor(v) + (!pendiente && v === def.porDefecto ? ' (por defecto)' : '')));
      sel.value = valores[def.clave] ?? (pendiente ? '' : def.porDefecto);
      sel.addEventListener('change', () => {
        const { [def.clave]: _antes, ...resto } = almacen.obtener().config;
        almacen.cambiar({ config: sel.value === '' ? resto : { ...resto, [def.clave]: sel.value } });
      });
      caja.append(el('div', { class: 'campo campo--config' },
        el('label', { for: id }, def.descripcion),
        sel,
        el('p', { class: 'campo-ayuda', id: idAyuda },
          `Manual ${def.referencia.manual}, pág. ${def.referencia.pagina}.`,
          def.estado !== 'verificado' ? ' ' : '',
          def.estado === 'pendiente' ? distintivoPendiente() : '',
          def.estado === 'supuesto' ? distintivoSupuesto() : '',
        ),
      ));
    }
  };
  pintar();
  let dialecto = almacen.obtener().dialecto;
  almacen.suscribir((e) => { if (e.dialecto !== dialecto) { dialecto = e.dialecto; pintar(); } });
  return caja;
}

/** Tolerancia de los arcos: es de la herramienta, no del control. */
export function campoTolerancia(almacen: Almacen): HTMLElement {
  const id = nuevoId('tolerancia');
  const entrada = el('input', { id, class: 'campo-texto', inputmode: 'decimal', value: escribirNumero(almacen.obtener().toleranciaArco), 'aria-describedby': `${id}-ayuda` });
  const ayuda = el('p', { class: 'campo-ayuda', id: `${id}-ayuda` },
    `En milímetros; por defecto ${escribirNumero(TOLERANCIA_POR_DEFECTO)}. Es la tolerancia de esta herramienta para comprobar los arcos, no un dato del control.`);
  entrada.addEventListener('change', () => {
    const n = leerNumero(entrada);
    if (n !== undefined && n > 0 && n <= 1) { entrada.removeAttribute('aria-invalid'); almacen.cambiar({ toleranciaArco: n }); }
    else { entrada.setAttribute('aria-invalid', 'true'); }
  });
  return el('div', { class: 'campo' }, el('label', { for: id }, 'Tolerancia de los arcos (mm)'), entrada, ayuda);
}

export function distintivoPendiente(): HTMLElement {
  return el('span', { class: 'distintivo-pendiente' }, 'Pendiente de validar en la máquina');
}

/** Valor que el manual deja a un parámetro máquina: se asume uno hasta adaptarlo a la máquina del aula (D-027). */
export function distintivoSupuesto(): HTMLElement {
  return el('span', {
    class: 'distintivo-supuesto',
    title: 'El manual deja este valor a un parámetro máquina. Se asume el de la lista hasta adaptarlo a la máquina del aula; cámbialo si tu máquina es distinta.',
  }, 'supuesto');
}

function etiquetaValor(v: string): string {
  const nombres: Record<string, string> = { diametro: 'Diámetros', radio: 'Radios', si: 'Sí', no: 'No' };
  return nombres[v] ?? v;
}
