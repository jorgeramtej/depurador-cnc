import type { Herramienta } from '../../validador/regla';
import type { Almacen } from '../estado-app';
import { el, escribirNumero, leerNumero } from '../dom';

type Columna = { clave: Exclude<keyof Herramienta, 'tipo'>; titulo: string; entero?: boolean; min?: number; max?: number };

/** Columnas de torno: número, radio de punta, factor de forma (orientación, F0 a F10) y longitud. */
const COLUMNAS: Columna[] = [
  { clave: 'numero', titulo: 'T', entero: true, min: 0 },
  { clave: 'radioPunta', titulo: 'Radio de punta R (mm)', min: 0 },
  { clave: 'orientacion', titulo: 'Factor de forma F', entero: true, min: 0, max: 10 },
  { clave: 'longitud', titulo: 'Longitud (mm)' },
];

/**
 * Tabla de herramientas del alumno. Vacía significa «no la he descrito» y las reglas que
 * dependen de ella (E032, E042) no se comprueban.
 */
export function tablaHerramientas(almacen: Almacen): HTMLElement {
  const cuerpo = el('tbody');
  const caja = el('div', { class: 'herramientas' });
  const vacia = el('p', { class: 'campo-ayuda' }, 'Sin tabla, no se comprueba si las herramientas existen ni si tienen radio de punta.');
  const anadir = el('button', { type: 'button', class: 'boton boton--secundario' }, 'Añadir herramienta');
  const tabla = el('table', { class: 'tabla-herramientas' },
    el('caption', { class: 'solo-lectores' }, 'Tabla de herramientas'),
    el('thead', {}, el('tr', {}, ...COLUMNAS.map((c) => el('th', { scope: 'col' }, c.titulo)), el('th', { scope: 'col' }, el('span', { class: 'solo-lectores' }, 'Acciones')))),
    cuerpo,
  );

  const pintar = () => {
    const hs = almacen.obtener().herramientas;
    cuerpo.replaceChildren();
    hs.forEach((h, i) => {
      const fila = el('tr');
      for (const c of COLUMNAS) {
        const entrada = el('input', {
          class: 'campo-texto campo-texto--tabla', inputmode: c.entero ? 'numeric' : 'decimal',
          value: escribirNumero(h[c.clave]), 'aria-label': `${c.titulo}, herramienta ${i + 1}`,
        });
        entrada.addEventListener('change', () => {
          const n = leerNumero(entrada);
          const valido = (n === undefined && c.clave !== 'numero')
            || (n !== undefined && (!c.entero || Number.isInteger(n)) && (c.min === undefined || n >= c.min) && (c.max === undefined || n <= c.max));
          entrada.toggleAttribute('aria-invalid', !valido);
          if (!valido) return;
          const nuevas = almacen.obtener().herramientas.map((x, j) => {
            if (j !== i) return x;
            const copia: Herramienta = { ...x };
            if (n === undefined) delete copia[c.clave]; else copia[c.clave] = n;
            return copia;
          });
          almacen.cambiar({ herramientas: nuevas });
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
    almacen.cambiar({ herramientas: [...hs, { numero, radioPunta: 0.4, orientacion: 3 }] });
    pintar();
    cuerpo.querySelector<HTMLInputElement>('tr:last-child input')?.focus();
  });

  pintar();
  caja.append(vacia, el('div', { class: 'tabla-desplazable' }, tabla), anadir,
    el('p', { class: 'campo-ayuda' }, 'El factor de forma F indica la forma de la herramienta y cómo se ha calibrado (F0 a F10; F10 para brocas) según el manual, pág. 335.'));
  return caja;
}
