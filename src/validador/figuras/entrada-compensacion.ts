import type { Posicion } from '../../nucleo/estado-modal';
import {
  ACENTO, camino, crearEscala, crearLienzo, el, etiqueta, etiquetaPunto, formato, linea, marcador, muestrearArco, round,
  type CotaX, type PuntoZX,
} from './comun';

export interface DatosEntradaCompensacion {
  /**
   * 'arco': G41/G42 se activa con G02/G03 activa (error, pág. 339).
   * 'sinMovimiento': se activa y después no hay ningún movimiento con ella activa (aviso).
   */
  caso: 'arco' | 'sinMovimiento';
  /** G41 = izquierda, G42 = derecha, mirando en el sentido del recorrido. */
  lado: 'izquierda' | 'derecha';
  /** Punto donde está la herramienta al activar la compensación (coordenadas internas, X en radio). */
  desde: Posicion;
  /** 'arco': punto final del arco del bloque. 'sinMovimiento': primer movimiento posterior, ya sin compensación (si lo hay). */
  hasta?: Posicion;
  /** Solo 'arco': centro del arco. */
  centro?: Posicion;
  sentido?: 'horario' | 'antihorario';
  /** Radio de punta de la herramienta en mm, si se conoce. */
  radioPunta?: number;
  cotaX?: CotaX;
}

const zx = (p: Posicion): PuntoZX => ({ z: p.z, x: p.x });

/**
 * E040: la compensación de radio se inicia mal. Dibuja el perfil programado (trazo continuo), la
 * trayectoria del centro de la punta desplazada el radio de punta (punto y raya) y el punto donde
 * se activa. En un arco no hay tramo recto de entrada (error); sin movimiento no hay nada que
 * compensar (aviso). Si el radio de punta es pequeño frente al dibujo se amplía para que se vea
 * (la figura lo dice).
 */
export function figuraEntradaCompensacion(datos: DatosEntradaCompensacion): SVGSVGElement {
  const cotaX = datos.cotaX ?? 'radio';
  const G = datos.lado === 'izquierda' ? 'G41' : 'G42';
  const inicio = zx(datos.desde);
  const fin = datos.hasta ? zx(datos.hasta) : undefined;
  const centro = datos.centro ? zx(datos.centro) : undefined;
  const sentido = datos.sentido ?? 'antihorario';
  const esArco = datos.caso === 'arco' && centro !== undefined && fin !== undefined;

  const perfil: PuntoZX[] = esArco
    ? muestrearArco(centro, Math.hypot(inicio.z - centro.z, inicio.x - centro.x), inicio, fin, sentido)
    : [];
  const puntos = [inicio, ...(fin ? [fin] : []), ...(centro ? [centro] : []), ...perfil];
  const escala = crearEscala(puntos, 8);
  const extension = Math.max(...puntos.map((p) => p.z)) - Math.min(...puntos.map((p) => p.z));
  const extensionX = Math.max(...puntos.map((p) => p.x)) - Math.min(...puntos.map((p) => p.x));
  const tam = Math.max(extension, extensionX, 8);
  const rReal = datos.radioPunta && datos.radioPunta > 0 ? datos.radioPunta : undefined;
  const rDibujo = Math.max(rReal ?? 0, tam * 0.06);
  const ampliado = rReal === undefined || rDibujo > rReal + 1e-9;

  const que = esArco
    ? `${G} se activa en un arco (${sentido === 'horario' ? 'G02' : 'G03'}): el 8055T solo admite iniciar la compensación con G00 o G01, en recta. Error.`
    : `${G} se activa y no hay ningún movimiento con la compensación activa: no llega a aplicarse a ninguna trayectoria. Aviso.`;
  const lienzo = crearLienzo(
    esArco ? 'Compensación de radio activada en un arco' : 'Compensación de radio activada sin movimiento de entrada',
    `${que} La herramienta está en ${etiquetaPunto(inicio, cotaX)} al activar la compensación${fin ? `; el movimiento siguiente acaba en ${etiquetaPunto(fin, cotaX)}` : ''}. ` +
      (rReal ? `Radio de punta ${formato(rReal)} mm${ampliado ? ' (dibujado más grande para que se vea)' : ''}.` : 'Radio de punta no indicado: se dibuja uno simbólico.'),
    cotaX, escala,
    `${G}: compensación a la ${datos.lado === 'izquierda' ? 'izquierda' : 'derecha'} del recorrido`,
  );
  const { svg } = lienzo;

  if (esArco) {
    // Trayectoria del centro de la punta: arco desplazado hacia fuera o hacia dentro según el lado y el sentido.
    // Mirando en el sentido del recorrido, la izquierda es el centro si el arco es antihorario.
    const haciaCentro = (datos.lado === 'izquierda') === (sentido === 'antihorario');
    const R = Math.hypot(inicio.z - centro.z, inicio.x - centro.x);
    const Ro = Math.max(R + (haciaCentro ? -rDibujo : rDibujo), 0);
    const desplazar = (p: PuntoZX): PuntoZX => {
      const d = Math.hypot(p.z - centro.z, p.x - centro.x) || 1;
      return { z: centro.z + ((p.z - centro.z) * Ro) / d, x: centro.x + ((p.x - centro.x) * Ro) / d };
    };
    camino(lienzo, 'trayectoria-herramienta', perfil.map(desplazar), { guiones: '10 3 2 3' });
    camino(lienzo, 'perfil', perfil, { grosor: 2.5 });
    marcador(lienzo, 'centro', centro, { relleno: 'vacio', radio: 4 });
    etiqueta(lienzo, 'etiqueta-centro', centro, 'Centro', 0, 20, { 'text-anchor': 'middle' });
    // La herramienta está en el inicio y tendría que ir al comienzo de la trayectoria desplazada sin tramo recto.
    marcador(lienzo, 'final', fin, { relleno: 'neutro', radio: 4 });
    etiqueta(lienzo, 'etiqueta-final', fin, `Fin del arco ${etiquetaPunto(fin, cotaX)}`, 10, -10);
  } else if (fin) {
    linea(lienzo, 'movimiento-sin-compensar', inicio, fin, { guiones: '2 4' });
    marcador(lienzo, 'siguiente', fin, { relleno: 'neutro', radio: 4 });
    etiqueta(lienzo, 'etiqueta-siguiente', fin, `Siguiente movimiento, ya sin compensación ${etiquetaPunto(fin, cotaX)}`, 10, -10);
  }

  // Punta de la herramienta en el punto de activación: círculo del radio de punta.
  const punta = el('circle', {
    cx: round(escala.px(inicio.z)), cy: round(escala.py(inicio.x)), r: round(rDibujo * escala.k),
    'data-papel': 'punta-herramienta', 'data-radio-punta': rReal ?? '', 'data-ampliado': ampliado ? 'si' : 'no',
    'stroke-dasharray': '5 3',
  });
  svg.appendChild(punta);
  marcador(lienzo, 'activacion', inicio, { relleno: 'acento', radio: 5 });
  etiqueta(lienzo, 'etiqueta-activacion', inicio, `${G} se activa aquí ${etiquetaPunto(inicio, cotaX)}`, -10, -rDibujo * escala.k - 10, {
    'text-anchor': 'end', 'font-weight': 'bold', style: `fill:${ACENTO};paint-order:stroke;stroke:var(--figura-fondo, Canvas);stroke-width:4px`,
  });
  etiqueta(lienzo, 'etiqueta-punta', inicio, rReal ? `Radio de punta ${formato(rReal)} mm${ampliado ? ' (ampliado)' : ''}` : 'Radio de punta (simbólico)', 10, rDibujo * escala.k + 18);

  // Mensaje del diagnóstico dentro de la figura.
  svg.appendChild(el('text', {
    'data-papel': 'mensaje', x: 320, y: 22, 'text-anchor': 'middle', fill: 'currentColor', stroke: 'none', 'font-weight': 'bold',
    style: `fill:${ACENTO}`,
  }, esArco ? 'Error: no se puede activar la compensación en un arco' : 'Aviso: falta el movimiento de entrada'));
  return svg;
}
