/**
 * Barra de la ejecución bloque a bloque, bajo el dibujo: primer paso, anterior, deslizador,
 * siguiente, último y «paso N de M · línea L». Con el foco en la barra: ← → Inicio Fin, y Escape
 * para volver al programa completo. Anuncia los pasos en una región aria-live propia, solo en los
 * movimientos discretos (botones, teclas, al soltar el deslizador), no en cada posición del arrastre.
 */
import { el, nuevoId } from '../dom';
import type { AccionCursor } from './cursor';

export interface OpcionesBarra {
  /** Botón, tecla o deslizador. `deslizador` = arrastre en curso: no se anuncia ni se mueve la cámara. */
  alMover(accion: AccionCursor, origen: 'discreto' | 'deslizador'): void;
  /** «Programa completo» o Escape: sale de la ejecución bloque a bloque. */
  alSalir(): void;
  /** Botón «Estado»: pliega o despliega el panel del estado modal. */
  alAlternarEstado(): void;
}

export interface InfoBarra {
  /** Paso actual (desde 0) o null = programa completo. */
  paso: number | null;
  total: number;
  /** «paso 3 de 40 · línea 12 (dentro de la subrutina 5)». */
  texto: string;
  /** Para el deslizador: «paso 3 de 40, línea 12». */
  valorTexto: string;
}

export interface Barra {
  raiz: HTMLElement;
  pintar(info: InfoBarra): void;
  anunciar(texto: string): void;
  /** Botón «Estado»: abierto, cerrado o null (oculto, fuera de la ejecución). */
  ponerEstado(abierto: boolean | null, idPanel: string): void;
}

const NS = 'http://www.w3.org/2000/svg';

export function crearBarra(o: OpcionesBarra): Barra {
  const idDeslizador = nuevoId('deslizador-paso');
  const boton = (etiqueta: string, d: string) => el('button', { type: 'button', class: 'boton barra-boton', 'aria-label': etiqueta, title: etiqueta }, icono(d));
  const bInicio = boton('Primer paso', 'M6 5v14M18 5l-9 7 9 7z');
  const bAtras = boton('Paso anterior', 'M16 5l-9 7 9 7z');
  const bAdelante = boton('Paso siguiente', 'M8 5l9 7-9 7z');
  const bFin = boton('Último paso', 'M18 5v14M6 5l9 7-9 7z');
  const deslizador = el('input', {
    type: 'range', id: idDeslizador, class: 'barra-deslizador', min: 0, max: 0, step: 1, value: 0,
    'aria-label': 'Paso de la ejecución',
  });
  const texto = el('p', { class: 'barra-texto' });
  const bSalir = el('button', { type: 'button', class: 'boton barra-accion' }, 'Programa completo');
  const bEstado = el('button', { type: 'button', class: 'boton barra-accion barra-alternar', 'aria-expanded': 'true' }, icono('M5 6h14M5 12h14M5 18h9'), 'Estado');
  const anuncio = el('p', { class: 'solo-lectores', 'aria-live': 'polite', 'aria-atomic': 'true' });
  const raiz = el('div', { class: 'barra', role: 'group', 'aria-label': 'Ejecución bloque a bloque' },
    el('div', { class: 'barra-mandos' }, bInicio, bAtras, deslizador, bAdelante, bFin),
    el('div', { class: 'barra-lectura' }, texto, el('div', { class: 'barra-acciones' }, bEstado, bSalir)),
    anuncio);

  let total = 0;
  let paso: number | null = null;

  bInicio.addEventListener('click', () => o.alMover('inicio', 'discreto'));
  bAtras.addEventListener('click', () => o.alMover('atras', 'discreto'));
  bAdelante.addEventListener('click', () => o.alMover('adelante', 'discreto'));
  bFin.addEventListener('click', () => o.alMover('fin', 'discreto'));
  bSalir.addEventListener('click', () => { o.alSalir(); bAdelante.focus(); });
  bEstado.addEventListener('click', () => o.alAlternarEstado());
  // Arrastre: se dibuja cada posición, pero solo se anuncia al soltar.
  deslizador.addEventListener('input', () => o.alMover({ ir: Number(deslizador.value) }, 'deslizador'));
  deslizador.addEventListener('change', () => o.alMover({ ir: Number(deslizador.value) }, 'discreto'));

  // Las teclas valen en toda la barra (también en el deslizador, para que cada pulsación sea un paso anunciado).
  raiz.addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.metaKey || ev.altKey || total === 0) return;
    const accion: AccionCursor | null = ev.key === 'ArrowRight' || (ev.key === 'ArrowUp' && ev.target === deslizador) ? 'adelante'
      : ev.key === 'ArrowLeft' || (ev.key === 'ArrowDown' && ev.target === deslizador) ? 'atras'
        : ev.key === 'Home' ? 'inicio' : ev.key === 'End' ? 'fin' : null;
    if (accion) { ev.preventDefault(); o.alMover(accion, 'discreto'); return; }
    if (ev.key === 'Escape' && paso !== null) { ev.preventDefault(); o.alSalir(); }
  });

  return {
    raiz,
    pintar(info) {
      total = info.total;
      paso = info.paso;
      const hay = total > 0;
      deslizador.max = String(Math.max(0, total - 1));
      deslizador.value = String(paso ?? Math.max(0, total - 1));
      deslizador.disabled = !hay;
      deslizador.setAttribute('aria-valuetext', info.valorTexto);
      // Lo recorrido del deslizador se rellena (CSS): fuera de la ejecución, todo.
      const fraccion = !hay ? 0 : paso === null ? 1 : total === 1 ? 1 : paso / (total - 1);
      deslizador.style.setProperty('--avance', `${(fraccion * 100).toFixed(2)}%`);
      raiz.classList.toggle('barra--ejecutando', paso !== null);
      // En los extremos, aria-disabled y no disabled: el botón conserva el foco y las teclas siguen valiendo.
      const enInicio = paso !== null && paso <= 0;
      const enFin = paso !== null && paso >= total - 1;
      for (const [btn, tope] of [[bInicio, enInicio], [bAtras, enInicio], [bAdelante, enFin], [bFin, enFin]] as const) {
        btn.disabled = !hay;
        if (hay && tope) btn.setAttribute('aria-disabled', 'true'); else btn.removeAttribute('aria-disabled');
      }
      texto.textContent = info.texto;
      bSalir.hidden = paso === null;
    },
    anunciar(t) { anuncio.textContent = ''; anuncio.textContent = t; },
    ponerEstado(abierto, idPanel) {
      bEstado.hidden = abierto === null;
      bEstado.setAttribute('aria-controls', idPanel);
      bEstado.setAttribute('aria-expanded', String(abierto === true));
      bEstado.title = abierto ? 'Ocultar el estado del paso' : 'Mostrar el estado del paso';
    },
  };
}

function icono(d: string): SVGSVGElement {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('viewBox', '0 0 24 24');
  s.setAttribute('class', 'icono');
  s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}
