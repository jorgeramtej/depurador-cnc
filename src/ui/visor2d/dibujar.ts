/**
 * Dibujo de la escena (torno o fresa) en un Canvas 2D, como un plano: cuadrícula en mm, eje de
 * giro en trazo y punto, bruto con línea de pieza en bruto (trazo y dos puntos) y relleno
 * suave, garras del plato rayadas como un corte, rápidos discontinuos y avances continuos.
 * Lo incierto va punteado y en gris; lo pendiente de validar lleva una marca «?».
 *
 * Rendimiento: los tramos se agrupan por estilo en un Path2D por grupo (un solo `stroke`
 * por color y trazo), lo que queda fuera de la vista no se recorre y las marcas, flechas y
 * etiquetas tienen un tope y una separación mínima en pantalla.
 */
import { numeroEs } from '../../comun/formato';
import type { Camara } from './camara';
import { conMarcaPendiente, ejesDePlano, salidasDeVista, type Escena, type TramoEscena } from './escena';
import { COLOR_INCIERTO, estiloHerramienta, type Marcador } from './paleta';
import { dibujarMaterial, type MaterialDibujo } from './material2d';

/** Colores neutros de la hoja: salen de las propiedades CSS del tema (ver `leerColores`). */
export interface ColoresTema {
  hoja: string;
  tinta: string;
  grafito: string;
  cuadricula: string;
  cuadriculaFuerte: string;
  marca: string;
  aviso: string;
  incierto: string;
  brutoRelleno: string;
  brutoBorde: string;
  amarre: string;
  /** Pieza mecanizada: sección del torno, silueta del alzado y su borde. */
  piezaRelleno: string;
  piezaBorde: string;
  /** Pieza mecanizada: el corte (por la Y de la herramienta, o el plano de corte del 3D). */
  piezaCorte: string;
  /** Pieza mecanizada de la fresa: la cara superior y la cota más profunda (el sombreado por profundidad). */
  piezaAlto: string;
  piezaBajo: string;
  letra: string;
}

export const COLORES_POR_DEFECTO: ColoresTema = {
  hoja: '#123462',
  tinta: '#eef4fb',
  grafito: '#b6c8e0',
  cuadricula: '#1a3f71',
  cuadriculaFuerte: '#26508a',
  marca: '#ffc53d',
  aviso: '#8a5200',
  incierto: COLOR_INCIERTO,
  brutoRelleno: '#1b4279',
  brutoBorde: '#9bb8dc',
  amarre: '#c6d6ea',
  piezaRelleno: '#3d679f',
  piezaBorde: '#e6eefa',
  piezaCorte: '#ff9e57',
  piezaAlto: '#a8c2e3',
  piezaBajo: '#1f467c',
  letra: "Bahnschrift, 'DIN Alternate', 'Segoe UI', system-ui, sans-serif",
};

const PROPIEDADES: Record<keyof ColoresTema, string> = {
  hoja: '--hoja',
  tinta: '--tinta',
  grafito: '--grafito',
  cuadricula: '--cuadricula',
  cuadriculaFuerte: '--cuadricula-fuerte',
  marca: '--marca',
  aviso: '--aviso',
  incierto: '--trazo-incierto',
  brutoRelleno: '--bruto-relleno',
  brutoBorde: '--bruto-borde',
  amarre: '--amarre',
  piezaRelleno: '--pieza-relleno',
  piezaBorde: '--pieza-borde',
  piezaCorte: '--pieza-corte',
  piezaAlto: '--pieza-alto',
  piezaBajo: '--pieza-bajo',
  letra: '--letra-rotulo',
};

/** Lee una vez los colores del tema con getComputedStyle; lo que falte toma el valor por defecto. */
export function leerColores(el: Element): ColoresTema {
  const estilo = getComputedStyle(el);
  const salida = { ...COLORES_POR_DEFECTO };
  for (const k of Object.keys(PROPIEDADES) as (keyof ColoresTema)[]) {
    const v = estilo.getPropertyValue(PROPIEDADES[k]).trim();
    if (v) salida[k] = v;
  }
  return salida;
}

export interface OpcionesDibujo {
  /** Bloques resaltados (diagnóstico elegido, Tarea 2.3). */
  resaltados: ReadonlySet<number>;
  /**
   * Paso que se está mirando en la ejecución bloque a bloque (Tarea 2.4); null = programa completo.
   * Con un paso, lo ejecutado va en firme, lo que falta muy atenuado y los tramos del paso resaltados
   * (en lugar de los bloques de `resaltados`).
   */
  hastaPaso: number | null;
  /** Punta de la herramienta al acabar el paso (en mm de la escena: h = Z, v = X en radio); null = no se dibuja. */
  punta?: { h: number; v: number; herramienta: number | null } | null;
  tema: 'claro' | 'proyector';
  colores?: ColoresTema;
  /** Pieza mecanizada ya preparada (ver `prepararMaterial`): sustituye al relleno del bruto, que queda como línea discontinua. */
  material?: MaterialDibujo | null;
  /** Alzado XZ con material: la Y de la herramienta, para el corte por ahí. */
  corteY?: number | null;
  /** Tamaño de la vista en px CSS; por defecto el del lienzo entre la escala del contexto. */
  anchoPx?: number;
  altoPx?: number;
}

/** Medidas de trazo de cada tema (px CSS). */
const MEDIDAS = {
  claro: { avance: 2, rapido: 1.25, incierto: 1.75, guion: [6, 4], punto: [0.1, 4.5], marcador: 4.5, letra: 12, flecha: 6 },
  proyector: { avance: 3, rapido: 2, incierto: 2.5, guion: [9, 6], punto: [0.1, 6], marcador: 6, letra: 16, flecha: 8 },
} as const;

const MAX_MARCADORES = 600;
const MAX_FLECHAS = 400;
const MAX_PENDIENTES = 200;
const SEPARACION_MARCADORES = 72;
const LARGO_FLECHA = 90;
/** Opacidad de lo que no está seleccionado mientras hay una selección. */
const ATENUADO = 0.3;
/** Opacidad de lo que todavía no se ha ejecutado en la ejecución bloque a bloque. */
const PENDIENTE_DE_EJECUTAR = 0.22;

/** Paso «redondo» (1, 2 o 5 × 10ⁿ) de al menos `minimo`. */
export function pasoRedondo(minimo: number): number {
  if (!(minimo > 0) || !Number.isFinite(minimo)) return 1;
  const e = 10 ** Math.floor(Math.log10(minimo));
  for (const m of [1, 2, 5, 10]) if (m * e >= minimo) return m * e;
  return 10 * e;
}

export function dibujarEscena(ctx: CanvasRenderingContext2D, escena: Escena, cam: Camara, opciones: OpcionesDibujo): void {
  const dpr = ctx.getTransform().a || 1;
  const ancho = opciones.anchoPx ?? ctx.canvas.width / dpr;
  const alto = opciones.altoPx ?? ctx.canvas.height / dpr;
  const c = opciones.colores ?? COLORES_POR_DEFECTO;
  const m = MEDIDAS[opciones.tema];
  const s = cam.escala;
  const cx = ancho / 2 - cam.origenH * s;
  const cy = alto / 2 + cam.origenV * s;
  const X = (h: number) => cx + h * s;
  const Y = (v: number) => cy - v * s;
  // Ventana del mundo visible, con un margen.
  const holgura = 20 / s;
  const vista = {
    minH: (0 - cx) / s - holgura, maxH: (ancho - cx) / s + holgura,
    minV: (cy - alto) / s - holgura, maxV: cy / s + holgura,
  };
  const fuente = (px: number, peso = 600) => `${peso} ${px}px ${c.letra}`;

  ctx.save();
  ctx.fillStyle = c.hoja;
  ctx.fillRect(0, 0, ancho, alto);
  ctx.lineCap = 'butt';
  ctx.lineJoin = 'round';

  // ---------------------------------------------------------------- cuadrícula en mm
  const pasoCuad = pasoRedondo(18 / s);
  // Líneas fuertes cada 5 o 10 mm, 10 o 50… (siempre múltiplo redondo del paso fino).
  const fuerte = pasoRedondo(pasoCuad * 4.5);
  for (const [paso, color] of [[pasoCuad, c.cuadricula], [fuerte, c.cuadriculaFuerte]] as const) {
    ctx.beginPath();
    for (let h = Math.ceil(vista.minH / paso) * paso; h <= vista.maxH; h += paso) { const x = Math.round(X(h)) + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, alto); }
    for (let v = Math.ceil(vista.minV / paso) * paso; v <= vista.maxV; v += paso) { const y = Math.round(Y(v)) + 0.5; ctx.moveTo(0, y); ctx.lineTo(ancho, y); }
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // ---------------------------------------------------------------- bruto y garras
  if (escena.brutoRect) {
    // Fresa: el bruto es un rectángulo en la planta o el alzado, con la misma línea de pieza en bruto.
    const b = escena.brutoRect;
    const x0 = X(b.minH);
    const y0 = Y(b.maxV);
    if (opciones.material) dibujarMaterial(ctx, opciones.material, X, Y, c, { tema: opciones.tema, corteY: opciones.corteY ?? null });
    else { ctx.fillStyle = c.brutoRelleno; ctx.fillRect(x0, y0, X(b.maxH) - x0, Y(b.minV) - y0); }
    ctx.setLineDash(opciones.tema === 'proyector' ? [16, 4, 3, 4, 3, 4] : [12, 3, 2, 3, 2, 3]);
    ctx.strokeStyle = c.brutoBorde;
    ctx.lineWidth = opciones.tema === 'proyector' ? 1.75 : 1.25;
    ctx.strokeRect(x0, y0, X(b.maxH) - x0, Y(b.minV) - y0);
    ctx.setLineDash([]);
  }
  if (escena.bruto) {
    const b = escena.bruto;
    const x0 = X(b.minH);
    const x1 = X(b.maxH);
    const y0 = Y(b.radio);
    const y1 = Y(0);
    if (opciones.material) dibujarMaterial(ctx, opciones.material, X, Y, c, { tema: opciones.tema });
    else { ctx.fillStyle = c.brutoRelleno; ctx.fillRect(x0, y0, x1 - x0, y1 - y0); }
    ctx.setLineDash(opciones.tema === 'proyector' ? [16, 4, 3, 4, 3, 4] : [12, 3, 2, 3, 2, 3]);
    ctx.strokeStyle = c.brutoBorde;
    ctx.lineWidth = opciones.tema === 'proyector' ? 1.75 : 1.25;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
    ctx.setLineDash([]);
  }
  if (escena.amarre) {
    const a = escena.amarre;
    const x0 = X(a.minH);
    const x1 = X(a.maxH);
    const y0 = Y(a.maxV);
    const y1 = Y(a.minV);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = c.hoja;
    ctx.fill();
    ctx.clip();
    ctx.beginPath();
    const sep = opciones.tema === 'proyector' ? 9 : 7;
    for (let d = x0 - (y1 - y0); d < x1; d += sep) { ctx.moveTo(d, y1); ctx.lineTo(d + (y1 - y0), y0); }
    ctx.strokeStyle = c.amarre;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = c.amarre;
    ctx.lineWidth = opciones.tema === 'proyector' ? 2 : 1.5;
    ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
  }

  // ---------------------------------------------------------------- eje de giro (torno) y origen
  const fresa = escena.plano !== 'ZX';
  const yEje = Math.round(Y(0)) + 0.5;
  if (!fresa) {
    ctx.beginPath();
    ctx.moveTo(0, yEje);
    ctx.lineTo(ancho, yEje);
    ctx.setLineDash(opciones.tema === 'proyector' ? [22, 5, 3, 5] : [18, 4, 2, 4]);
    ctx.strokeStyle = c.grafito;
    ctx.lineWidth = opciones.tema === 'proyector' ? 1.5 : 1;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const ox = X(0);
  if (ox > -40 && ox < ancho + 40 && yEje > -40 && yEje < alto + 40) dibujarOrigen(ctx, ox, yEje, c, m.letra, ejesDePlano(escena.plano));

  // ---------------------------------------------------------------- tramos
  const visibles: TramoEscena[] = [];
  for (const t of escena.tramos) {
    const k = t.caja;
    if (k.maxH < vista.minH || k.minH > vista.maxH || k.maxV < vista.minV || k.minV > vista.maxV) continue;
    visibles.push(t);
  }

  // Selección: los tramos de los bloques resaltados van más gruesos y con halo, y el resto se
  // atenúa. La forma (grosor y halo) los distingue, no solo el color. Si el bloque no genera
  // ningún tramo no se atenúa nada: no habría qué mirar.
  // Bloque a bloque: lo que falta por ejecutar se dibuja muy atenuado, sin marcas ni flechas, y el
  // resaltado es el del paso (no el del bloque: el cuerpo de una subrutina se ejecuta varias veces).
  const paso = opciones.hastaPaso;
  const futuros = paso === null ? [] : visibles.filter((t) => t.indicePaso > paso);
  const dibujados = paso === null ? visibles : visibles.filter((t) => t.indicePaso <= paso);
  const esResaltado = paso === null ? (t: TramoEscena) => opciones.resaltados.has(t.indiceBloque) : (t: TramoEscena) => t.indicePaso === paso;
  const hayResalte = paso === null
    ? opciones.resaltados.size > 0 && escena.tramos.some(esResaltado)
    : dibujados.some(esResaltado);
  const resaltadosVisibles = hayResalte ? dibujados.filter(esResaltado) : [];
  // Mientras se ejecuta, lo ya hecho va en firme aunque el paso tenga tramos: el atenuado es para lo que falta.
  const normales = hayResalte ? dibujados.filter((t) => !esResaltado(t)) : dibujados;
  const arranques: { x: number; y: number }[] = [];

  // Un Path2D por color y trazo; los tramos encadenados no repiten el moveTo (guiones continuos).
  function pintarTramos(lista: readonly TramoEscena[], extra: number, alfa: number) {
    const grupos = new Map<string, { trazo: TramoEscena['trazo']; color: string; camino: Path2D; ultimo: { x: number; y: number } | null }>();
    for (const t of lista) {
      const color = t.trazo === 'incierto' ? c.incierto : t.color;
      const clave = `${t.trazo}|${color}`;
      let g = grupos.get(clave);
      if (!g) { g = { trazo: t.trazo, color, camino: new Path2D(), ultimo: null }; grupos.set(clave, g); }
      if (t.desdeDesconocido) {
        // Desde una posición desconocida: no se dibuja la línea desde el 0, 0 de convenio (parecería un
        // movimiento real desde X0 Z0), solo un trozo punteado que llega al primer punto conocido.
        const fin = t.puntos[t.puntos.length - 1]!;
        const x = X(fin.h);
        const y = Y(fin.v);
        const largo = m.marcador * 9;
        g.camino.moveTo(x + largo * 0.8, y - largo * 0.6);
        g.camino.lineTo(x, y);
        g.ultimo = null;
        arranques.push({ x, y });
        continue;
      }
      if (t.trazo === 'discontinuo' && t.puntos.length === 2) {
        // Un rápido de ida y otro de vuelta por la misma recta se verían como una línea continua si
        // sus guiones empezasen en extremos distintos: cada rápido es un subcamino que empieza
        // siempre por el mismo extremo (el de menor Z, y luego menor X), así los guiones coinciden.
        const [a, b] = t.puntos as [typeof t.puntos[0], typeof t.puntos[0]];
        const [p, q] = a.h < b.h || (a.h === b.h && a.v <= b.v) ? [a, b] : [b, a];
        g.camino.moveTo(X(p.h), Y(p.v));
        g.camino.lineTo(X(q.h), Y(q.v));
        g.ultimo = null;
        continue;
      }
      const p0 = t.puntos[0]!;
      const x0 = X(p0.h);
      const y0 = Y(p0.v);
      if (!g.ultimo || Math.abs(g.ultimo.x - x0) > 0.01 || Math.abs(g.ultimo.y - y0) > 0.01) g.camino.moveTo(x0, y0);
      let x = x0;
      let y = y0;
      for (let i = 1; i < t.puntos.length; i++) { const p = t.puntos[i]!; x = X(p.h); y = Y(p.v); g.camino.lineTo(x, y); }
      g.ultimo = { x, y };
    }
    // Orden: incierto debajo, luego rápidos y por último avances.
    const orden: TramoEscena['trazo'][] = ['incierto', 'discontinuo', 'continuo'];
    for (const trazo of orden) {
      for (const g of grupos.values()) {
        if (g.trazo !== trazo) continue;
        ctx.globalAlpha = alfa;
        ctx.strokeStyle = g.color;
        if (trazo === 'continuo') { ctx.setLineDash([]); ctx.lineWidth = m.avance + extra; ctx.lineCap = 'butt'; }
        else if (trazo === 'discontinuo') { ctx.setLineDash([...m.guion]); ctx.lineWidth = m.rapido + extra; ctx.lineCap = 'butt'; }
        else { ctx.setLineDash([...m.punto]); ctx.lineWidth = m.incierto + extra; ctx.lineCap = 'round'; }
        ctx.stroke(g.camino);
      }
    }
    ctx.globalAlpha = 1;
  }
  // Fresa: lo que cae en un punto del plano (la bajada de un ciclo en planta) va como marcador.
  const alfaNormal = hayResalte && paso === null ? ATENUADO : 1;
  if (futuros.length > 0) { pintarTramos(futuros, 0, PENDIENTE_DE_EJECUTAR); pintarPuntos(ctx, futuros, X, Y, c, m, PENDIENTE_DE_EJECUTAR, false); }
  pintarTramos(normales, 0, alfaNormal);
  pintarPuntos(ctx, normales, X, Y, c, m, alfaNormal, false);
  if (resaltadosVisibles.length > 0) {
    const halo = new Path2D();
    // Los que parten de una posición desconocida solo dibujan su trozo punteado: sin halo.
    for (const t of resaltadosVisibles) if (!t.desdeDesconocido) trazar(halo, t, X, Y);
    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = c.marca;
    ctx.lineWidth = m.avance + 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke(halo);
    ctx.restore();
    pintarTramos(resaltadosVisibles, 2.5, 1);
    pintarPuntos(ctx, resaltadosVisibles, X, Y, c, m, 1, true);
  }
  ctx.setLineDash([]);
  ctx.lineCap = 'butt';
  for (const a of arranques) {
    ctx.beginPath();
    ctx.arc(a.x, a.y, m.marcador * 0.75, 0, Math.PI * 2);
    ctx.fillStyle = c.hoja;
    ctx.fill();
    ctx.strokeStyle = c.incierto;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  // ---------------------------------------------------------------- flechas de sentido
  let flechas = 0;
  for (const t of dibujados) {
    if (flechas >= MAX_FLECHAS) break;
    if (t.trazo === 'incierto') continue;
    const n = t.puntos.length;
    const a = t.puntos[0]!;
    const b = t.puntos[n - 1]!;
    if (t.tipo === 'arco') {
      // Largo aproximado en pantalla: suma de cuerdas.
      let largo = 0;
      for (let i = 1; i < n; i++) largo += Math.hypot(t.puntos[i]!.h - t.puntos[i - 1]!.h, t.puntos[i]!.v - t.puntos[i - 1]!.v);
      if (largo * s < 28) continue;
      const i = Math.max(1, Math.floor(n / 2));
      const p = t.puntos[i - 1]!;
      const q = t.puntos[i]!;
      flecha(ctx, X((p.h + q.h) / 2), Y((p.v + q.v) / 2), (q.h - p.h) * s, -(q.v - p.v) * s, t.color, m.flecha, m.avance);
      flechas++;
    } else if (t.trazo === 'continuo') {
      const dx = (b.h - a.h) * s;
      const dy = -(b.v - a.v) * s;
      if (Math.hypot(dx, dy) < LARGO_FLECHA) continue;
      flecha(ctx, X((a.h + b.h) / 2), Y((a.v + b.v) / 2), dx, dy, t.color, m.flecha, m.avance);
      flechas++;
    }
  }

  // ---------------------------------------------------------------- marcadores y etiquetas de herramienta
  const ultimoMarcador = new Map<number, { x: number; y: number }>();
  const etiquetadas = new Set<number>();
  const ocupado: { x: number; y: number; w: number; h: number }[] = [];
  let marcadores = 0;
  ctx.font = fuente(m.letra);
  ctx.textBaseline = 'middle';
  for (const t of dibujados) {
    if (marcadores >= MAX_MARCADORES) break;
    if (t.herramienta === null || t.trazo === 'incierto') continue;
    const estilo = estiloHerramienta(t.herramienta);
    const fin = t.puntos[t.puntos.length - 1]!;
    const x = X(fin.h);
    const y = Y(fin.v);
    if (x < -10 || x > ancho + 10 || y < -10 || y > alto + 10) continue;
    const prev = ultimoMarcador.get(t.herramienta);
    if (prev && Math.hypot(prev.x - x, prev.y - y) < SEPARACION_MARCADORES) continue;
    ultimoMarcador.set(t.herramienta, { x, y });
    marcador(ctx, estilo.marcador, x, y, m.marcador, estilo.color, c.hoja);
    marcadores++;
    if (!etiquetadas.has(t.herramienta)) {
      const texto = `T${t.herramienta}`;
      const w = ctx.measureText(texto).width + 8;
      const hgt = m.letra + 6;
      const caja = { x: x + m.marcador + 4, y: y - m.marcador - hgt, w, h: hgt };
      if (!ocupado.some((o) => solapan(o, caja)) && caja.x + w < ancho && caja.y > 0) {
        ocupado.push(caja);
        etiquetadas.add(t.herramienta);
        ctx.fillStyle = c.hoja;
        ctx.fillRect(caja.x, caja.y, caja.w, caja.h);
        ctx.fillStyle = estilo.color;
        ctx.fillText(texto, caja.x + 4, caja.y + hgt / 2 + 1);
      }
    }
  }

  // ---------------------------------------------------------------- pendiente de validar
  const pendientes: { x: number; y: number }[] = [];
  for (const t of conMarcaPendiente(dibujados)) {
    if (pendientes.length >= MAX_PENDIENTES) break;
    const p = t.puntos[Math.floor(t.puntos.length / 2)]!;
    const q = t.puntos.length === 2 ? t.puntos[1]! : p;
    const x = t.puntos.length === 2 ? X((p.h + q.h) / 2) : X(p.h);
    const y = t.puntos.length === 2 ? Y((p.v + q.v) / 2) : Y(p.v);
    if (pendientes.some((o) => Math.hypot(o.x - x, o.y - y) < 26)) continue;
    pendientes.push({ x, y });
    marcaPendiente(ctx, x, y, c, m.letra, fuente);
  }

  // ---------------------------------------------------------------- fuera de la vista
  // Donde un tramo sale del encuadre (p. ej. la retirada a X100 Z100 con «Encajar pieza»), una flecha
  // en el borde y «fuera de la vista», para que el alumno sepa que el recorrido sigue.
  const borde = 6;
  const vistaExacta = {
    minH: (borde - cx) / s, maxH: (ancho - borde - cx) / s,
    minV: (cy - alto + borde) / s, maxV: (cy - borde) / s,
  };
  const marcas: { x: number; y: number }[] = [];
  ctx.font = fuente(m.letra - 1, 500);
  for (const sal of salidasDeVista(visibles, vistaExacta)) {
    if (marcas.length >= 8) break;
    const x = X(sal.h);
    const y = Y(sal.v);
    if (marcas.some((o) => Math.hypot(o.x - x, o.y - y) < 110)) continue;
    marcas.push({ x, y });
    const dx = sal.dh * s;
    const dy = -sal.dv * s;
    const n = Math.hypot(dx, dy) || 1;
    const ux = dx / n;
    const uy = dy / n;
    // Flecha corta hacia fuera, metida un poco hacia dentro del borde.
    const px = x - ux * 4;
    const py = y - uy * 4;
    ctx.beginPath();
    ctx.moveTo(px - ux * 16, py - uy * 16);
    ctx.lineTo(px, py);
    ctx.moveTo(px - ux * 7 - uy * 5, py - uy * 7 + ux * 5);
    ctx.lineTo(px, py);
    ctx.lineTo(px - ux * 7 + uy * 5, py - uy * 7 - ux * 5);
    ctx.strokeStyle = c.grafito;
    ctx.lineWidth = 1.75;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.lineCap = 'butt';
    // El rótulo, solo en la primera marca: las demás flechas se entienden igual y no llenan el dibujo de texto.
    if (marcas.length > 1) continue;
    // Texto pegado al borde por el que sale (no hacia el centro, donde taparía el dibujo), con halo de papel.
    const texto = 'fuera de la vista';
    const w = ctx.measureText(texto).width;
    const hTexto = m.letra + 4;
    const lateral = x <= borde + 1 || x >= ancho - borde - 1;
    const candidatos: [number, number][] = lateral
      ? [[x >= ancho / 2 ? ancho - borde - w : borde, py - hTexto], [x >= ancho / 2 ? ancho - borde - w : borde, py + hTexto]]
      : [[px - w / 2, y <= alto / 2 ? borde + hTexto * 1.6 : alto - borde - hTexto * 1.6], [px + 12, y <= alto / 2 ? borde + hTexto * 1.6 : alto - borde - hTexto * 1.6]];
    const acotar = ([cx0, cy0]: [number, number]): [number, number] => [
      Math.min(Math.max(cx0, 4), ancho - w - 4), Math.min(Math.max(cy0, hTexto / 2 + 2), alto - hTexto / 2 - 2),
    ];
    const cajaDe = ([cx0, cy0]: [number, number]) => ({ x: cx0 - 2, y: cy0 - hTexto / 2, w: w + 4, h: hTexto });
    // Que no tape las etiquetas de herramienta ni otra marca de «fuera de la vista».
    const sitio = candidatos.map(acotar).find((p) => !ocupado.some((o) => solapan(o, cajaDe(p)))) ?? acotar(candidatos[0]!);
    ocupado.push(cajaDe(sitio));
    const [tx, ty] = sitio;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = c.hoja;
    ctx.lineWidth = 4;
    ctx.strokeText(texto, tx, ty + 1);
    ctx.fillStyle = c.grafito;
    ctx.fillText(texto, tx, ty + 1);
  }

  // ---------------------------------------------------------------- punta de la herramienta
  if (opciones.punta && Number.isFinite(opciones.punta.h) && Number.isFinite(opciones.punta.v)) {
    puntaHerramienta(ctx, X(opciones.punta.h), Y(opciones.punta.v), opciones.punta.herramienta, c, m.marcador);
  }

  // ---------------------------------------------------------------- escala gráfica
  escalaGrafica(ctx, s, alto, c, m.letra, fuente);
  ctx.restore();
}

/**
 * Punta de la herramienta: una marca de centro de plano (círculo con su cruz que sobresale) del color de
 * la herramienta, con su marcador dentro, sobre un halo de papel para que se lea encima de los trazos.
 */
function puntaHerramienta(ctx: CanvasRenderingContext2D, x: number, y: number, herramienta: number | null, c: ColoresTema, r: number): void {
  const estilo = herramienta === null ? null : estiloHerramienta(herramienta);
  const color = estilo?.color ?? c.grafito;
  const radio = r * 2.4;
  const brazo = radio + r * 1.6;
  ctx.save();
  ctx.setLineDash([]);
  ctx.lineCap = 'round';
  ctx.strokeStyle = c.hoja;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(x, y, radio, 0, Math.PI * 2);
  ctx.moveTo(x - brazo, y); ctx.lineTo(x + brazo, y);
  ctx.moveTo(x, y - brazo); ctx.lineTo(x, y + brazo);
  ctx.stroke();
  ctx.fillStyle = c.hoja;
  ctx.beginPath();
  ctx.arc(x, y, radio, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(x - brazo, y); ctx.lineTo(x - radio * 0.45, y);
  ctx.moveTo(x + radio * 0.45, y); ctx.lineTo(x + brazo, y);
  ctx.moveTo(x, y - brazo); ctx.lineTo(x, y - radio * 0.45);
  ctx.moveTo(x, y + radio * 0.45); ctx.lineTo(x, y + brazo);
  ctx.stroke();
  ctx.restore();
  if (estilo && estilo.marcador !== 'ninguno') marcador(ctx, estilo.marcador, x, y, r * 0.8, color, c.hoja);
  else { ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fillStyle = color; ctx.fill(); }
}

/**
 * Marcadores de los tramos que caen en un punto del plano (fresa): un anillo con punto del color de la
 * herramienta; el de un ciclo lleva además cuatro marcas de puntería. Uno por posición. Lo incierto va punteado.
 */
function pintarPuntos(
  ctx: CanvasRenderingContext2D, lista: readonly TramoEscena[], X: (h: number) => number, Y: (v: number) => number,
  c: ColoresTema, m: { marcador: number }, alfa: number, resaltado: boolean,
): void {
  const vistos = new Set<string>();
  const r = m.marcador * 1.75;
  ctx.save();
  ctx.globalAlpha = alfa;
  for (const t of lista) {
    if (!t.colapsado) continue;
    const ciclo = t.deCiclo !== undefined;
    const incierto = t.trazo === 'incierto';
    if (!incierto && !ciclo && t.tipo === 'rapido') continue;
    const p = t.puntos[0]!;
    const x = X(p.h);
    const y = Y(p.v);
    const clave = `${Math.round(x)}|${Math.round(y)}|${incierto ? 'i' : ciclo ? 'c' : 'a'}`;
    if (vistos.has(clave) && !resaltado) continue;
    vistos.add(clave);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    if (resaltado) { ctx.lineWidth = 5; ctx.strokeStyle = c.marca; ctx.globalAlpha = 0.3; ctx.stroke(); ctx.globalAlpha = alfa; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
    ctx.fillStyle = c.hoja;
    ctx.fill();
    ctx.strokeStyle = incierto ? c.incierto : t.color;
    ctx.lineWidth = resaltado ? 2.5 : 1.75;
    ctx.setLineDash(incierto ? [2, 3] : []);
    ctx.stroke();
    ctx.setLineDash([]);
    if (incierto) continue;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.22, 0, Math.PI * 2);
    ctx.fillStyle = t.color;
    ctx.fill();
    if (ciclo) {
      const a = r + 1;
      const b = r * 1.45;
      ctx.beginPath();
      ctx.moveTo(x - b, y); ctx.lineTo(x - a, y); ctx.moveTo(x + a, y); ctx.lineTo(x + b, y);
      ctx.moveTo(x, y - b); ctx.lineTo(x, y - a); ctx.moveTo(x, y + a); ctx.lineTo(x, y + b);
      ctx.lineWidth = 1.25;
      ctx.stroke();
    }
  }
  ctx.restore();
}

function trazar(camino: Path2D, t: TramoEscena, X: (h: number) => number, Y: (v: number) => number): void {
  const p0 = t.puntos[0]!;
  camino.moveTo(X(p0.h), Y(p0.v));
  for (let i = 1; i < t.puntos.length; i++) camino.lineTo(X(t.puntos[i]!.h), Y(t.puntos[i]!.v));
}

function solapan(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/** Punta de flecha abierta (chevron) en (x, y) en la dirección (dx, dy) de pantalla. */
function flecha(ctx: CanvasRenderingContext2D, x: number, y: number, dx: number, dy: number, color: string, largo: number, grosor: number): void {
  const n = Math.hypot(dx, dy);
  if (!(n > 0)) return;
  const ux = dx / n;
  const uy = dy / n;
  const px = x + ux * largo * 0.5;
  const py = y + uy * largo * 0.5;
  ctx.beginPath();
  ctx.moveTo(px - ux * largo - uy * largo * 0.6, py - uy * largo + ux * largo * 0.6);
  ctx.lineTo(px, py);
  ctx.lineTo(px - ux * largo + uy * largo * 0.6, py - uy * largo - ux * largo * 0.6);
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.5, grosor * 0.8);
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.lineCap = 'butt';
}

/** Marcador propio de cada herramienta: hueco, con el color de la herramienta. */
export function marcador(ctx: CanvasRenderingContext2D, forma: Marcador, x: number, y: number, r: number, color: string, fondo: string): void {
  if (forma === 'ninguno') return;
  ctx.beginPath();
  switch (forma) {
    case 'circulo': ctx.arc(x, y, r, 0, Math.PI * 2); break;
    case 'cuadrado': ctx.rect(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7); break;
    case 'triangulo': ctx.moveTo(x, y - r * 1.1); ctx.lineTo(x + r, y + r * 0.75); ctx.lineTo(x - r, y + r * 0.75); ctx.closePath(); break;
    case 'trianguloInvertido': ctx.moveTo(x, y + r * 1.1); ctx.lineTo(x + r, y - r * 0.75); ctx.lineTo(x - r, y - r * 0.75); ctx.closePath(); break;
    case 'rombo': ctx.moveTo(x, y - r * 1.15); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 1.15); ctx.lineTo(x - r, y); ctx.closePath(); break;
    case 'aspa': ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y + r); ctx.moveTo(x + r, y - r); ctx.lineTo(x - r, y + r); break;
    case 'cruz': ctx.moveTo(x - r * 1.1, y); ctx.lineTo(x + r * 1.1, y); ctx.moveTo(x, y - r * 1.1); ctx.lineTo(x, y + r * 1.1); break;
    case 'estrella':
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const rr = i % 2 === 0 ? r * 1.15 : r * 0.5;
        if (i === 0) ctx.moveTo(x + rr * Math.cos(a), y + rr * Math.sin(a)); else ctx.lineTo(x + rr * Math.cos(a), y + rr * Math.sin(a));
      }
      ctx.closePath();
      break;
  }
  if (forma !== 'aspa' && forma !== 'cruz') { ctx.fillStyle = fondo; ctx.fill(); }
  else {
    // Las formas abiertas llevan un halo de papel para leerse sobre la línea.
    ctx.strokeStyle = fondo;
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.75;
  ctx.stroke();
}

/** Origen de pieza: círculo con dos cuadrantes rellenos, y los ejes Z y X rotulados. */
function dibujarOrigen(ctx: CanvasRenderingContext2D, x: number, y: number, c: ColoresTema, letra: number, ejes: { h: string; v: string }): void {
  const r = letra * 0.45;
  ctx.save();
  ctx.strokeStyle = c.tinta;
  ctx.fillStyle = c.tinta;
  ctx.lineWidth = 1.25;
  // Ejes cortos con flecha.
  const l = letra * 3;
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.lineTo(x + l, y);
  ctx.moveTo(x + l - 5, y - 3.5); ctx.lineTo(x + l, y); ctx.lineTo(x + l - 5, y + 3.5);
  ctx.moveTo(x, y); ctx.lineTo(x, y - l);
  ctx.moveTo(x - 3.5, y - l + 5); ctx.lineTo(x, y - l); ctx.lineTo(x + 3.5, y - l + 5);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = c.hoja;
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x, y); ctx.arc(x, y, r, -Math.PI / 2, 0); ctx.closePath();
  ctx.moveTo(x, y); ctx.arc(x, y, r, Math.PI / 2, Math.PI); ctx.closePath();
  ctx.fillStyle = c.tinta;
  ctx.fill();
  ctx.font = `600 ${letra}px ${c.letra}`;
  ctx.textBaseline = 'middle';
  ctx.fillText(ejes.h, x + l + 4, y);
  ctx.fillText(ejes.v, x - letra * 0.3, y - l - letra * 0.7);
  ctx.restore();
}

function marcaPendiente(ctx: CanvasRenderingContext2D, x: number, y: number, c: ColoresTema, letra: number, fuente: (px: number, peso?: number) => string): void {
  const r = letra * 0.62;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = c.hoja;
  ctx.fill();
  ctx.strokeStyle = c.aviso;
  ctx.lineWidth = 1.75;
  ctx.stroke();
  ctx.fillStyle = c.aviso;
  ctx.font = fuente(Math.round(letra * 0.95), 700);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('?', x, y + 1);
  ctx.textAlign = 'start';
}

/** Escala gráfica abajo a la izquierda: barra de 1, 2 o 5 × 10ⁿ mm, de 60 a 150 px. */
function escalaGrafica(ctx: CanvasRenderingContext2D, s: number, alto: number, c: ColoresTema, letra: number, fuente: (px: number, peso?: number) => string): void {
  const mm = pasoRedondo(60 / s);
  const largo = mm * s;
  const x = 14;
  const y = alto - 14;
  const texto = `${numeroEs(mm)} mm`;
  ctx.font = fuente(letra);
  const wTexto = ctx.measureText(texto).width;
  ctx.fillStyle = c.hoja;
  ctx.globalAlpha = 0.85;
  ctx.fillRect(x - 6, y - letra - 14, Math.max(largo, wTexto) + 12, letra + 22);
  ctx.globalAlpha = 1;
  ctx.fillStyle = c.tinta;
  ctx.fillRect(x, y - 3, largo / 2, 3);
  ctx.strokeStyle = c.tinta;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y - 3.5, largo - 1, 3);
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(texto, x, y - 8);
}
