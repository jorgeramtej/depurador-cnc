import { cargarDialecto } from '../../dialectos/cargar';
import type { Herramienta, TipoHerramientaTorno } from '../../validador/regla';
import { TIPOS_HERRAMIENTA, type Almacen } from '../estado-app';
import { el, escribirNumero, leerNumero } from '../dom';

type ClaveNumerica = Exclude<keyof Herramienta, 'tipo'>;
interface Columna {
  clave: ClaveNumerica;
  titulo: string;
  entero?: boolean;
  min?: number;
  max?: number;
  /** El valor tiene que ser mayor que cero. */
  positivo?: boolean;
  /** La columna solo se rellena para estos tipos de herramienta (torno); fuera de ellos, la casilla está deshabilitada. */
  paraTipo?: TipoHerramientaTorno;
}

const T: Columna = { clave: 'numero', titulo: 'T', entero: true, min: 0 };
const R_PUNTA: Columna = { clave: 'radioPunta', titulo: 'Radio de punta R (mm)', min: 0 };
const FACTOR: Columna = { clave: 'orientacion', titulo: 'Factor de forma F', entero: true, min: 0, max: 10 };
const LONGITUD: Columna = { clave: 'longitud', titulo: 'Longitud (mm)' };

/** Columnas de torno: número, tipo, radio de punta, factor de forma (orientación, F0 a F10), longitud y, según el tipo, broca y plaquita. */
const COLUMNAS_TORNO: (Columna | 'tipo')[] = [
  T, 'tipo', R_PUNTA, FACTOR, LONGITUD,
  { clave: 'diametro', titulo: 'Diámetro de la broca (mm)', positivo: true, paraTipo: 'broca' },
  { clave: 'ancho', titulo: 'Ancho de la plaquita (mm)', positivo: true, paraTipo: 'ranurar' },
];
/** Columnas de fresa: número, diámetro de la fresa y longitud. */
const COLUMNAS_FRESA: (Columna | 'tipo')[] = [
  T, { clave: 'diametro', titulo: 'Diámetro de la fresa (mm)', positivo: true }, LONGITUD,
];

export const NOMBRES_TIPO: Record<TipoHerramientaTorno, string> = {
  exterior: 'Exterior',
  interior: 'Interior',
  ranurar: 'Ranurar o tronzar',
  roscar: 'Roscar',
  broca: 'Broca',
};

/** ¿Está habilitada esta columna para esta herramienta? (las de broca y plaquita, solo con su tipo). */
export function columnaHabilitada(c: Pick<Columna, 'paraTipo'>, h: Pick<Herramienta, 'tipo'>): boolean {
  return c.paraTipo === undefined || h.tipo === c.paraTipo;
}

export const AYUDA_TORNO = 'Tipo, diámetro de la broca y ancho de la plaquita sirven para dibujar la pieza mecanizada: sin ellos, lo que corta esa herramienta no se quita de la pieza. En la de ranurar, la cota Z programada es la de la esquina izquierda de la plaquita (la del lado del plato); si la tuya se calibra por la derecha, la ranura saldrá desplazada su ancho. '
  + 'El factor de forma F indica la forma de la herramienta y cómo se ha calibrado (F0 a F10; F10 para brocas) según el manual, pág. 335.';
export const AYUDA_FRESA = 'El diámetro de la fresa (o de la broca) sirve para dibujar la pieza mecanizada: sin él, lo que corta esa herramienta no se quita de la pieza.';

/**
 * Tabla de herramientas del alumno. Vacía significa «no la he descrito» y las reglas que
 * dependen de ella (E032, E042) no se comprueban.
 */
export function tablaHerramientas(almacen: Almacen): HTMLElement {
  const cuerpo = el('tbody');
  const caja = el('div', { class: 'herramientas' });
  const vacia = el('p', { class: 'campo-ayuda' }, 'Sin tabla, no se comprueba si las herramientas existen ni si tienen radio de punta, y lo que cortan no se quita de la pieza.');
  const anadir = el('button', { type: 'button', class: 'boton boton--secundario' }, 'Añadir herramienta');
  const cabeza = el('tr');
  const ayuda = el('p', { class: 'campo-ayuda' });
  const tabla = el('table', { class: 'tabla-herramientas' },
    el('caption', { class: 'solo-lectores' }, 'Tabla de herramientas'),
    el('thead', {}, cabeza),
    cuerpo,
  );
  const esFresa = () => cargarDialecto(almacen.obtener().dialecto).tipo === 'fresa';
  const columnas = () => (esFresa() ? COLUMNAS_FRESA : COLUMNAS_TORNO);

  const cambiar = (i: number, f: (h: Herramienta) => Herramienta) => {
    almacen.cambiar({ herramientas: almacen.obtener().herramientas.map((x, j) => (j === i ? f(x) : x)) });
  };

  const pintar = () => {
    const hs = almacen.obtener().herramientas;
    const cols = columnas();
    cabeza.replaceChildren(
      ...cols.map((c) => el('th', { scope: 'col' }, c === 'tipo' ? 'Tipo' : c.titulo)),
      el('th', { scope: 'col' }, el('span', { class: 'solo-lectores' }, 'Acciones')));
    ayuda.textContent = esFresa() ? AYUDA_FRESA : AYUDA_TORNO;
    cuerpo.replaceChildren();
    hs.forEach((h, i) => {
      const fila = el('tr');
      /** Casillas que dependen del tipo: se habilitan o no al cambiarlo, sin rehacer la fila (el foco se queda en el selector). */
      const dependientes: { columna: Columna; entrada: HTMLInputElement }[] = [];
      for (const c of cols) {
        if (c === 'tipo') {
          const sel = el('select', { class: 'campo-select campo-select--tabla', 'aria-label': `Tipo, herramienta ${i + 1}` });
          sel.append(el('option', { value: '' }, 'Sin indicar'));
          for (const t of TIPOS_HERRAMIENTA) sel.append(el('option', { value: t }, NOMBRES_TIPO[t]));
          sel.value = h.tipo ?? '';
          sel.addEventListener('change', () => {
            const t = TIPOS_HERRAMIENTA.find((x) => x === sel.value);
            cambiar(i, (x) => {
              const { tipo: _antes, ...resto } = x;
              return t ? { ...resto, tipo: t } : resto;
            });
            for (const d of dependientes) d.entrada.disabled = !columnaHabilitada(d.columna, { tipo: t });
          });
          fila.append(el('td', {}, sel));
          continue;
        }
        const entrada = el('input', {
          class: 'campo-texto campo-texto--tabla', inputmode: c.entero ? 'numeric' : 'decimal',
          value: escribirNumero(h[c.clave]), 'aria-label': `${c.titulo}, herramienta ${i + 1}`,
          disabled: !columnaHabilitada(c, h),
        });
        if (c.paraTipo) dependientes.push({ columna: c, entrada });
        entrada.addEventListener('change', () => {
          const n = leerNumero(entrada);
          const valido = (n === undefined && c.clave !== 'numero')
            || (n !== undefined && (!c.entero || Number.isInteger(n)) && (c.min === undefined || n >= c.min) && (c.max === undefined || n <= c.max) && (!c.positivo || n > 0));
          entrada.toggleAttribute('aria-invalid', !valido);
          if (!valido) return;
          cambiar(i, (x) => {
            const copia: Herramienta = { ...x };
            if (n === undefined) delete copia[c.clave]; else copia[c.clave] = n;
            return copia;
          });
        });
        fila.append(el('td', {}, entrada));
      }
      const quitar = el('button', { type: 'button', class: 'boton boton--icono', 'aria-label': `Quitar la herramienta T${h.numero}` }, '×');
      quitar.addEventListener('click', () => {
        almacen.cambiar({ herramientas: almacen.obtener().herramientas.filter((_, j) => j !== i) });
        pintar();
        anadir.focus();
      });
      fila.append(el('td', {}, quitar));
      cuerpo.append(fila);
    });
    tabla.hidden = hs.length === 0;
    vacia.hidden = hs.length > 0;
  };

  anadir.addEventListener('click', () => {
    const hs = almacen.obtener().herramientas;
    const numero = hs.reduce((m, h) => Math.max(m, h.numero), 0) + 1;
    // En la fresa no se supone ningún diámetro: lo pone el alumno.
    almacen.cambiar({ herramientas: [...hs, esFresa() ? { numero } : { numero, radioPunta: 0.4, orientacion: 3 }] });
    pintar();
    cuerpo.querySelector<HTMLInputElement>('tr:last-child input')?.focus();
  });

  pintar();
  let dialecto = almacen.obtener().dialecto;
  let visto = almacen.obtener().herramientas;
  almacen.suscribir((e) => {
    const cambiado = e.herramientas !== visto;
    visto = e.herramientas;
    // Al abrir un ejemplo los datos cambian desde fuera; mientras el alumno escribe aquí no se rehace, para no quitarle el foco.
    if (e.dialecto !== dialecto || (cambiado && !caja.contains(document.activeElement))) { dialecto = e.dialecto; pintar(); }
  });
  caja.append(vacia, el('div', { class: 'tabla-desplazable' }, tabla), anadir, ayuda);
  return caja;
}
