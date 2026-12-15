import type { Diagnostico, Gravedad } from '../../validador/regla';
import { el } from '../dom';
import { distintivoPendiente } from '../configuracion/maquina';

export const GRUPOS: { gravedad: Gravedad; titulo: string; singular: string; plural: string; vacio: string }[] = [
  { gravedad: 'error', titulo: 'Errores', singular: 'error', plural: 'errores', vacio: 'Ningún error.' },
  { gravedad: 'aviso', titulo: 'Avisos', singular: 'aviso', plural: 'avisos', vacio: 'Ningún aviso.' },
  { gravedad: 'consejo', titulo: 'Consejos', singular: 'consejo', plural: 'consejos', vacio: 'Ningún consejo.' },
];

const ETIQUETA: Record<Gravedad, string> = { error: 'Error', aviso: 'Aviso', consejo: 'Consejo' };

/** Tarjetas que se pintan de golpe por grupo; el resto, con «Mostrar más». */
const LOTE = 60;

const NS = 'http://www.w3.org/2000/svg';

/**
 * Símbolo de cada gravedad: la forma también la distingue (octógono, triángulo, círculo),
 * no solo el color, y siempre va con su palabra al lado.
 */
export function simboloGravedad(g: Gravedad): SVGSVGElement {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 20 20');
  svg.setAttribute('class', `simbolo simbolo--${g}`);
  svg.setAttribute('aria-hidden', 'true');
  const forma = document.createElementNS(NS, g === 'consejo' ? 'circle' : 'polygon');
  if (g === 'error') forma.setAttribute('points', '6,1 14,1 19,6 19,14 14,19 6,19 1,14 1,6');
  else if (g === 'aviso') forma.setAttribute('points', '10,1.5 19,18 1,18');
  else { forma.setAttribute('cx', '10'); forma.setAttribute('cy', '10'); forma.setAttribute('r', '9'); }
  forma.setAttribute('class', 'simbolo-forma');
  const signo = document.createElementNS(NS, 'path');
  signo.setAttribute('class', 'simbolo-signo');
  signo.setAttribute('d', g === 'error' ? 'M6.5 6.5 13.5 13.5M13.5 6.5 6.5 13.5' : g === 'aviso' ? 'M10 7.5V12.5M10 14.8V15.3' : 'M10 9V14.5M10 5.8V6.3');
  svg.append(forma, signo);
  return svg;
}

export const contarGravedades = (ds: Diagnostico[]): Record<Gravedad, number> => ({
  error: ds.filter((d) => d.gravedad === 'error').length,
  aviso: ds.filter((d) => d.gravedad === 'aviso').length,
  consejo: ds.filter((d) => d.gravedad === 'consejo').length,
});

/** «2 errores, 1 aviso y ningún consejo» para la región que anuncian los lectores de pantalla. */
export function frasesRecuento(c: Record<Gravedad, number>): string {
  const partes = GRUPOS.map((g) => (c[g.gravedad] === 0 ? `ningún ${g.singular}` : `${c[g.gravedad]} ${c[g.gravedad] === 1 ? g.singular : g.plural}`));
  return `${partes[0]}, ${partes[1]} y ${partes[2]}`;
}

export interface ListaDiagnosticos {
  raiz: HTMLElement;
  pintar(ds: Diagnostico[], seleccionado: number | null): void;
  seleccionar(indice: number | null): void;
}

/**
 * Lista de diagnósticos agrupada por gravedad. Se recorre con el teclado como una lista
 * (flechas, Inicio, Fin); Intro o un clic eligen la tarjeta y el editor salta a la línea.
 */
export function crearLista(alElegir: (indice: number, origen: 'clic' | 'teclado') => void): ListaDiagnosticos {
  const recuento = el('div', { class: 'recuento' });
  const cuerpo = el('div', { class: 'diagnosticos-cuerpo' });
  const raiz = el('div', { class: 'diagnosticos' }, recuento, cuerpo);
  let tarjetas: HTMLElement[] = [];

  const enfocable = (t: HTMLElement) => {
    for (const x of tarjetas) x.tabIndex = -1;
    t.tabIndex = 0;
  };

  /** Desplaza la lista para que se vea el principio de la tarjeta, bajo el título fijo de su grupo. */
  const mostrar = (t: HTMLElement) => {
    const titulo = t.closest('.grupo')?.querySelector<HTMLElement>('.grupo-titulo');
    const rc = cuerpo.getBoundingClientRect();
    const rt = t.getBoundingClientRect();
    const arriba = rc.top + (titulo?.offsetHeight ?? 0);
    if (rt.top < arriba || rt.top > rc.bottom - 48) cuerpo.scrollTop += rt.top - arriba - 4;
  };

  cuerpo.addEventListener('keydown', (ev) => {
    const t = (ev.target as HTMLElement).closest<HTMLElement>('.tarjeta');
    if (!t || ev.target !== t) return;
    const i = tarjetas.indexOf(t);
    let destino: HTMLElement | undefined;
    if (ev.key === 'ArrowDown') destino = tarjetas[i + 1];
    else if (ev.key === 'ArrowUp') destino = tarjetas[i - 1];
    else if (ev.key === 'Home') destino = tarjetas[0];
    else if (ev.key === 'End') destino = tarjetas[tarjetas.length - 1];
    else if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      alElegir(Number(t.dataset.indice), 'teclado');
      return;
    } else return;
    ev.preventDefault();
    if (destino) { enfocable(destino); destino.focus({ preventScroll: true }); mostrar(destino); }
  });
  cuerpo.addEventListener('click', (ev) => {
    const objetivo = ev.target as HTMLElement;
    if (objetivo.closest('a, button')) return;
    const t = objetivo.closest<HTMLElement>('.tarjeta');
    if (!t) return;
    enfocable(t);
    alElegir(Number(t.dataset.indice), 'clic');
  });

  function pintarRecuento(ds: Diagnostico[]) {
    const c = contarGravedades(ds);
    recuento.replaceChildren(...GRUPOS.map((g) => el('span', { class: `cuenta cuenta--${g.gravedad}${c[g.gravedad] === 0 ? ' cuenta--cero' : ''}` },
      simboloGravedad(g.gravedad), el('strong', {}, String(c[g.gravedad])), ` ${c[g.gravedad] === 1 ? g.singular : g.plural}`)));
  }

  function tarjeta(d: Diagnostico, indice: number): HTMLElement {
    const idQue = `diag-${indice}-que`;
    const t = el('article', { class: `tarjeta tarjeta--${d.gravedad}`, 'data-indice': indice, tabindex: -1, 'aria-labelledby': idQue },
      el('div', { class: 'tarjeta-margen' },
        el('span', { class: 'globo', title: `Línea ${d.rango.linea}` },
          el('span', { class: 'solo-lectores' }, 'Línea '), String(d.rango.linea)),
      ),
      el('div', { class: 'tarjeta-texto' },
        el('p', { class: 'tarjeta-cabeza' },
          el('span', { class: `gravedad gravedad--${d.gravedad}` }, simboloGravedad(d.gravedad), ETIQUETA[d.gravedad]),
          el('span', { class: 'codigo' }, d.codigo),
          d.pendiente ? distintivoPendiente() : null,
          d.pendiente && d.idDuda ? el('span', { class: 'distintivo-duda', title: 'Apuntada en docs/DUDAS.md' }, `Duda ${d.idDuda}`) : null,
        ),
        el('h4', { class: 'tarjeta-que', id: idQue }, d.que),
        el('dl', { class: 'tarjeta-detalle' },
          el('dt', {}, 'Por qué'), el('dd', {}, d.porque),
          el('dt', {}, 'Cómo corregirlo'), el('dd', {}, d.como),
          d.ejemplo ? el('dt', {}, 'Ejemplo') : null,
          d.ejemplo ? el('dd', {}, el('pre', { class: 'ejemplo' }, el('code', {}, d.ejemplo))) : null,
        ),
        d.referencia ? el('p', { class: 'referencia' }, `Manual ${d.referencia.manual}, pág. ${d.referencia.pagina}`, d.referencia.seccion ? `: ${d.referencia.seccion}` : '') : null,
      ),
    );
    const fig = figuraSegura(d);
    if (fig) t.append(el('figure', { class: 'tarjeta-figura' }, fig));
    return t;
  }

  function pintarGrupo(seccion: HTMLElement, ds: [Diagnostico, number][], desde: number) {
    const lista = seccion.querySelector('ol')!;
    seccion.querySelector('.mostrar-mas')?.remove();
    for (const [d, i] of ds.slice(desde, desde + LOTE)) lista.append(el('li', {}, tarjeta(d, i)));
    const resto = ds.length - (desde + LOTE);
    if (resto > 0) {
      const mas = el('button', { type: 'button', class: 'boton boton--secundario mostrar-mas' }, `Mostrar ${Math.min(resto, LOTE)} más (quedan ${resto})`);
      mas.addEventListener('click', () => { pintarGrupo(seccion, ds, desde + LOTE); recogerTarjetas(); });
      seccion.append(mas);
    }
  }

  function recogerTarjetas() {
    tarjetas = [...cuerpo.querySelectorAll<HTMLElement>('.tarjeta')];
    if (!tarjetas.some((t) => t.tabIndex === 0) && tarjetas[0]) tarjetas[0].tabIndex = 0;
  }

  function pintar(ds: Diagnostico[], seleccionado: number | null) {
    tarjetas = [];
    pintarRecuento(ds);
    cuerpo.replaceChildren();
    if (ds.length === 0) {
      cuerpo.append(el('div', { class: 'vacio' },
        el('p', { class: 'vacio-titulo' }, 'Sin errores, avisos ni consejos.'),
        el('p', {}, 'El validador no encuentra nada que comentar en este programa.')));
      return;
    }
    // Dentro de cada grupo, por línea.
    const indexados = ds.map((d, i) => [d, i] as [Diagnostico, number]);
    for (const g of GRUPOS) {
      const delGrupo = indexados.filter(([d]) => d.gravedad === g.gravedad).sort((a, b) => a[0].rango.linea - b[0].rango.linea || a[0].rango.colIni - b[0].rango.colIni);
      const idTitulo = `grupo-${g.gravedad}`;
      const seccion = el('section', { class: `grupo grupo--${g.gravedad}`, 'aria-labelledby': idTitulo },
        el('h3', { class: 'grupo-titulo', id: idTitulo }, simboloGravedad(g.gravedad), `${g.titulo} `, el('span', { class: 'grupo-numero' }, `(${delGrupo.length})`)),
        delGrupo.length === 0 ? el('p', { class: 'grupo-vacio' }, g.vacio) : el('ol', { class: 'tarjetas' }),
      );
      cuerpo.append(seccion);
      if (delGrupo.length > 0) pintarGrupo(seccion, delGrupo, 0);
    }
    recogerTarjetas();
    seleccionar(seleccionado);
  }

  function seleccionar(indice: number | null) {
    for (const t of tarjetas) {
      const es = indice !== null && Number(t.dataset.indice) === indice;
      t.classList.toggle('tarjeta--elegida', es);
      if (es) t.setAttribute('aria-current', 'true'); else t.removeAttribute('aria-current');
      if (es) enfocable(t);
    }
  }

  return { raiz, pintar, seleccionar };
}

/** La figura del diagnóstico, o nada si falta un dato o falla al dibujarse: nunca rompe la lista. */
export function figuraSegura(d: Diagnostico): SVGSVGElement | null {
  if (!d.figura) return null;
  try {
    const svg = d.figura();
    return svg instanceof SVGElement ? svg : null;
  } catch (e) {
    console.warn(`No se pudo dibujar la figura de ${d.codigo} (línea ${d.rango.linea}):`, e);
    return null;
  }
}
