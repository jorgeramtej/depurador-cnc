import { cargarDialecto } from '../../dialectos/cargar';
import type { Bruto } from '../../validador/regla';
import type { Almacen } from '../estado-app';
import { el, escribirNumero, leerNumero, nuevoId } from '../dom';
import { ORIGENES, origenYDimensiones, prismaDesde, type OrigenPrisma } from './bruto-prisma';

type Cilindro = Extract<Bruto, { tipo: 'cilindro' }>;

const CAMPOS: { clave: keyof Omit<Cilindro, 'tipo'>; etiqueta: string; ayuda: string }[] = [
  { clave: 'diametro', etiqueta: 'Diámetro (mm)', ayuda: 'Diámetro de la barra.' },
  { clave: 'longitud', etiqueta: 'Longitud (mm)', ayuda: 'Longitud total de la barra.' },
  { clave: 'zCara', etiqueta: 'Z de la cara (mm)', ayuda: 'Cota Z de la cara frontal; por ejemplo 1 si dejas 1 mm para refrentar.' },
  { clave: 'zAmarre', etiqueta: 'Z del plato (mm)', ayuda: 'Cota Z donde empieza el amarre. Las reglas avisan si la herramienta entra ahí.' },
];

const POR_DEFECTO: Cilindro = { tipo: 'cilindro', diametro: 50, longitud: 80, zCara: 1, zAmarre: -60 };

/**
 * Bruto de torno (cilindro). Es opcional: sin bruto, las reglas de colisión con el
 * material no se comprueban. En la fresa el bruto es un prisma (dimensiones y origen de pieza).
 */
export function formularioBruto(almacen: Almacen): HTMLElement {
  const caja = el('div', { class: 'bruto' });
  const pintar = () => {
    caja.replaceChildren();
    const e = almacen.obtener();
    if (cargarDialecto(e.dialecto).tipo !== 'torno') {
      caja.append(formularioPrisma(almacen));
      return;
    }
    const idActivo = nuevoId('bruto-activo');
    const activo = el('input', { type: 'checkbox', id: idActivo, class: 'casilla', checked: e.bruto !== undefined });
    const rejilla = el('div', { class: 'rejilla-campos' });
    const actual: Cilindro = e.bruto?.tipo === 'cilindro' ? e.bruto : POR_DEFECTO;
    const entradas = new Map<string, HTMLInputElement>();
    for (const c of CAMPOS) {
      const id = nuevoId(`bruto-${c.clave}`);
      const entrada = el('input', { id, class: 'campo-texto', inputmode: 'decimal', value: escribirNumero(actual[c.clave]), disabled: e.bruto === undefined, 'aria-describedby': `${id}-ayuda` });
      entradas.set(c.clave, entrada);
      entrada.addEventListener('change', guardar);
      rejilla.append(el('div', { class: 'campo' }, el('label', { for: id }, c.etiqueta), entrada, el('p', { class: 'campo-ayuda', id: `${id}-ayuda` }, c.ayuda)));
    }
    function guardar() {
      if (!activo.checked) { almacen.cambiar({ bruto: undefined }); return; }
      const b: Cilindro = { ...POR_DEFECTO };
      let bien = true;
      for (const c of CAMPOS) {
        const ent = entradas.get(c.clave)!;
        const n = leerNumero(ent);
        const valido = n !== undefined && (c.clave === 'diametro' || c.clave === 'longitud' ? n > 0 : true);
        ent.toggleAttribute('aria-invalid', !valido);
        if (valido) b[c.clave] = n; else bien = false;
      }
      if (bien) almacen.cambiar({ bruto: b });
    }
    activo.addEventListener('change', () => {
      for (const ent of entradas.values()) ent.disabled = !activo.checked;
      guardar();
    });
    caja.append(
      el('div', { class: 'campo-casilla' }, activo, el('label', { for: idActivo }, 'Comprobar el programa contra una barra (cilindro)')),
      rejilla,
    );
  };
  pintar();
  let dialecto = almacen.obtener().dialecto;
  let visto = almacen.obtener().bruto;
  almacen.suscribir((e) => {
    const cambiado = e.bruto !== visto;
    visto = e.bruto;
    // Al abrir un ejemplo los datos cambian desde fuera; mientras el alumno escribe aquí no se rehace, para no quitarle el foco.
    if (e.dialecto !== dialecto || (cambiado && !caja.contains(document.activeElement))) { dialecto = e.dialecto; pintar(); }
  });
  return caja;
}

const EJES_PRISMA = [
  { clave: 'x', etiqueta: 'Dimensión X (mm)', ayuda: 'Longitud del bruto en X.' },
  { clave: 'y', etiqueta: 'Dimensión Y (mm)', ayuda: 'Longitud del bruto en Y.' },
  { clave: 'z', etiqueta: 'Altura Z (mm)', ayuda: 'Altura del bruto: el material va de Z0 (cara superior) hacia abajo.' },
] as const;

/** Bruto de fresa (prisma): dimensiones y posición del origen de pieza en la cara superior. */
function formularioPrisma(almacen: Almacen): HTMLElement {
  const e = almacen.obtener();
  const guardado = e.bruto?.tipo === 'prisma' ? origenYDimensiones(e.bruto) : undefined;
  const dim = guardado?.dim ?? { x: 100, y: 60, z: 20 };
  const idActivo = nuevoId('bruto-activo');
  const activo = el('input', { type: 'checkbox', id: idActivo, class: 'casilla', checked: guardado !== undefined });
  const rejilla = el('div', { class: 'rejilla-campos' });
  const entradas = new Map<string, HTMLInputElement>();
  for (const c of EJES_PRISMA) {
    const id = nuevoId(`bruto-${c.clave}`);
    const entrada = el('input', { id, class: 'campo-texto', inputmode: 'decimal', value: escribirNumero(dim[c.clave]), disabled: guardado === undefined, 'aria-describedby': `${id}-ayuda` });
    entradas.set(c.clave, entrada);
    entrada.addEventListener('change', guardar);
    rejilla.append(el('div', { class: 'campo' }, el('label', { for: id }, c.etiqueta), entrada, el('p', { class: 'campo-ayuda', id: `${id}-ayuda` }, c.ayuda)));
  }
  const idOrigen = nuevoId('bruto-origen');
  const origen = el('select', { id: idOrigen, class: 'campo-texto', disabled: guardado === undefined }) as HTMLSelectElement;
  for (const o of ORIGENES) origen.append(el('option', { value: o.valor }, o.etiqueta));
  origen.value = guardado?.origen ?? 'esquina-sw';
  origen.addEventListener('change', guardar);
  rejilla.append(el('div', { class: 'campo' }, el('label', { for: idOrigen }, 'Origen de pieza (X0 Y0 Z0)'), origen,
    el('p', { class: 'campo-ayuda' }, 'Dónde está el cero de pieza. La cara superior del bruto es siempre Z0.')));
  function guardar() {
    if (!activo.checked) { almacen.cambiar({ bruto: undefined }); return; }
    const valores = { x: 0, y: 0, z: 0 };
    let bien = true;
    for (const c of EJES_PRISMA) {
      const ent = entradas.get(c.clave)!;
      const n = leerNumero(ent);
      const valido = n !== undefined && n > 0;
      ent.toggleAttribute('aria-invalid', !valido);
      if (valido) valores[c.clave] = n; else bien = false;
    }
    const prisma = bien ? prismaDesde(valores, origen.value as OrigenPrisma) : undefined;
    if (prisma) almacen.cambiar({ bruto: prisma });
  }
  activo.addEventListener('change', () => {
    for (const ent of entradas.values()) ent.disabled = !activo.checked;
    origen.disabled = !activo.checked;
    guardar();
  });
  return el('div', {}, el('div', { class: 'campo-casilla' }, activo, el('label', { for: idActivo }, 'Comprobar el programa contra un bruto (prisma)')), rejilla);
}
