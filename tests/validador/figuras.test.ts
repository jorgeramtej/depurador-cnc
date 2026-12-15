// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { E011 } from '../../src/validador/reglas/E011-punto-fuera-circunferencia';
import { E040 } from '../../src/validador/reglas/E040-compensacion-sin-entrada';
import { E060 } from '../../src/validador/reglas/E060-rapido-en-el-bruto';
import { figuraArco } from '../../src/validador/figuras/arco';
import { figuraEntradaCompensacion } from '../../src/validador/figuras/entrada-compensacion';
import { figuraRapidoBruto } from '../../src/validador/figuras/rapido-bruto';
import { contexto, contextoConBruto, validarCon } from './ayuda';

const papel = (svg: SVGElement, p: string): Element[] => [...svg.querySelectorAll(`[data-papel="${p}"]`)];
const uno = (svg: SVGElement, p: string): Element => {
  const e = papel(svg, p);
  expect(e, `data-papel="${p}"`).toHaveLength(1);
  return e[0];
};
const pos = (e: Element): { cx: number; cy: number } => ({ cx: Number(e.getAttribute('cx')), cy: Number(e.getAttribute('cy')) });
const dist = (a: Element, b: Element): number => Math.hypot(pos(a).cx - pos(b).cx, pos(a).cy - pos(b).cy);
const textos = (svg: SVGElement): string => [...svg.querySelectorAll('text')].map((t) => t.textContent).join(' | ');

// Arco de radio 20 con centro en (z -20 ... ): inicio X0 Z0 (radios), centro X20 Z0, final programado a 21 mm del centro.
const ARCO = {
  desde: { x: 0, y: 0, z: 0 }, centro: { x: 20, y: 0, z: 0 }, hasta: { x: 20, y: 0, z: -21 },
  radioInicio: 20, radioFin: 21, sentido: 'antihorario' as const,
};

describe('figuraArco (E011)', () => {
  const svg = figuraArco(ARCO);

  it('tiene viewBox, título y descripción en español, y rol de imagen', () => {
    expect(svg.getAttribute('viewBox')).toBe('0 0 640 400');
    expect(svg.querySelector('title')?.textContent).toBe('Arco con el punto final fuera de la circunferencia');
    expect(svg.querySelector('desc')?.textContent).toContain('1 mm de diferencia');
    expect(svg.getAttribute('role')).toBe('img');
  });

  it('marca inicio, centro, final esperado, final incoherente y circunferencia', () => {
    for (const p of ['inicio', 'centro', 'final-esperado', 'final-incoherente']) uno(svg, p);
    uno(svg, 'circunferencia');
    expect(uno(svg, 'circunferencia').getAttribute('stroke-dasharray')).toBeTruthy();
  });

  it('las distancias están a escala única: radio inicio = 20k, final incoherente = 21k, esperado = 20k', () => {
    const c = uno(svg, 'centro');
    const k = dist(uno(svg, 'inicio'), c) / 20;
    expect(k).toBeGreaterThan(1);
    expect(dist(uno(svg, 'final-esperado'), c) / 20).toBeCloseTo(k, 1);
    expect(dist(uno(svg, 'final-incoherente'), c) / 21).toBeCloseTo(k, 1);
    expect(dist(uno(svg, 'final-incoherente'), uno(svg, 'final-esperado')) / 1).toBeCloseTo(k, 1);
  });

  it('Z crece hacia la derecha y X hacia arriba; los puntos caben dentro del viewBox con margen', () => {
    const c = pos(uno(svg, 'centro')), i = pos(uno(svg, 'inicio')), f = pos(uno(svg, 'final-incoherente'));
    expect(f.cx).toBeLessThan(c.cx); // Z-21 está a la izquierda de Z0
    expect(c.cy).toBeLessThan(i.cy); // X20 está encima de X0
    for (const p of [c, i, f]) {
      expect(p.cx).toBeGreaterThanOrEqual(40);
      expect(p.cx).toBeLessThanOrEqual(600);
      expect(p.cy).toBeGreaterThanOrEqual(20);
      expect(p.cy).toBeLessThanOrEqual(380);
    }
  });

  it('el final esperado está en la circunferencia, sobre la recta del centro al final programado', () => {
    const e = uno(svg, 'final-esperado');
    expect(Number(e.getAttribute('data-z'))).toBeCloseTo(-20, 6);
    expect(Number(e.getAttribute('data-x'))).toBeCloseTo(20, 6);
  });

  it('rotula la diferencia radial en mm y trae la leyenda de ejes', () => {
    expect(textos(svg)).toContain('Diferencia: 1 mm');
    uno(svg, 'eje-z'); uno(svg, 'eje-x');
  });

  it('con X en diámetros rotula las cotas X como las escribió el alumno', () => {
    const d = figuraArco({ ...ARCO, cotaX: 'diametro' });
    expect(uno(d, 'etiqueta-inicio').textContent).toBe('Inicio X0 Z0');
    expect(uno(d, 'etiqueta-centro').textContent).toBe('Centro (I, K) X40 Z0');
    expect(textos(d)).toContain('X en diámetros');
    expect(uno(figuraArco(ARCO), 'etiqueta-centro').textContent).toBe('Centro (I, K) X20 Z0');
  });

  it('cada etiqueta está junto a su punto o unida a él con una línea guía', () => {
    for (const t of papel(svg, 'etiqueta-inicio').concat(papel(svg, 'etiqueta-final-esperado'), papel(svg, 'etiqueta-final-incoherente'), papel(svg, 'etiqueta-diferencia'), papel(svg, 'etiqueta-centro'))) {
      const punto = uno(svg, t.getAttribute('data-punto')!);
      const x = Number(t.getAttribute('x')), y = Number(t.getAttribute('y'));
      const d = Math.hypot(x - pos(punto).cx, y - pos(punto).cy);
      expect(d, t.getAttribute('data-papel')!).toBeLessThan(90);
      if (d > 45) {
        const g = papel(svg, 'guia').find((l) => l.getAttribute('data-etiqueta') === t.getAttribute('data-papel'));
        expect(g, 'guía de ' + t.getAttribute('data-papel')).toBeDefined();
        expect(Math.hypot(Number(g!.getAttribute('x1')) - pos(punto).cx, Number(g!.getAttribute('y1')) - pos(punto).cy)).toBeLessThan(2);
      }
    }
  });

  it('las líneas no tapan las etiquetas: se dibujan antes y cada etiqueta lleva un fondo debajo', () => {
    const todos = [...svg.querySelectorAll('*')];
    const etiquetas = todos.filter((e) => e.tagName.toLowerCase() === 'text' && (e.getAttribute('data-papel') ?? '').startsWith('etiqueta-'));
    expect(etiquetas.length).toBe(5);
    const trazos = todos.filter((e) => ['radio-inicio', 'radio-final', 'circunferencia', 'diferencia', 'guia'].includes(e.getAttribute('data-papel') ?? ''));
    const primera = Math.min(...etiquetas.map((e) => todos.indexOf(e)));
    for (const t of trazos) expect(todos.indexOf(t), t.getAttribute('data-papel')!).toBeLessThan(primera);
    for (const e of etiquetas) {
      const fondo = e.previousElementSibling;
      expect(fondo?.getAttribute('data-papel'), e.getAttribute('data-papel')!).toBe('fondo-etiqueta');
      expect(fondo?.tagName.toLowerCase()).toBe('rect');
    }
  });

  it('ninguna etiqueta se solapa con otra ni se sale del lienzo', () => {
    const cajas = [...svg.querySelectorAll('text')].map((t) => {
      const w = (t.textContent ?? '').length * (t.getAttribute('font-weight') === 'bold' ? 8.2 : t.getAttribute('font-size') === '12' ? 6.4 : 7.4);
      const x = Number(t.getAttribute('x')), y = Number(t.getAttribute('y'));
      const a = t.getAttribute('text-anchor');
      const x0 = a === 'end' ? x - w : a === 'middle' ? x - w / 2 : x;
      return { id: t.textContent, x0, x1: x0 + w, y0: y - 12, y1: y + 3 };
    });
    expect(cajas.length).toBeGreaterThan(6);
    for (const c of cajas) { expect(c.x0, c.id!).toBeGreaterThanOrEqual(0); expect(c.x1, c.id!).toBeLessThanOrEqual(640); expect(c.y0, c.id!).toBeGreaterThanOrEqual(0); }
    for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
      const a = cajas[i], b = cajas[j];
      expect(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, `${a.id} / ${b.id}`).toBe(false);
    }
  });

  it('con la diferencia pequeña añade un detalle ampliado con los dos finales y los mm', () => {
    const d = uno(svg, 'detalle-ampliado');
    expect(Number(d.getAttribute('data-aumento'))).toBeGreaterThan(2);
    for (const p of ['detalle-esperado', 'detalle-final', 'detalle-diferencia', 'detalle-circunferencia']) uno(svg, p);
    expect(uno(svg, 'detalle-titulo').textContent).toContain('1 mm');
    // En el detalle los dos finales están más separados que en el dibujo principal.
    expect(dist(uno(svg, 'detalle-esperado'), uno(svg, 'detalle-final'))).toBeGreaterThan(dist(uno(svg, 'final-esperado'), uno(svg, 'final-incoherente')) * 2);
    // Un arco con la diferencia grande no lo necesita.
    const g = figuraArco({ ...ARCO, hasta: { x: 20, y: 0, z: -30 }, radioFin: 30 });
    expect(papel(g, 'detalle-ampliado')).toHaveLength(0);
  });

  it('el detalle ampliado no tapa ninguna etiqueta ni se dibuja encima de ellas (caso del programa con fallos)', () => {
    // G02 X50 Z-32 I2 K-0.5 desde X46 Z-30 (X en diámetros): radio 2,0616 al inicio y 1,5 al final.
    const f = figuraArco({
      desde: { x: 23, y: 0, z: -30 }, centro: { x: 25, y: 0, z: -30.5 }, hasta: { x: 25, y: 0, z: -32 },
      radioInicio: Math.hypot(2, 0.5), radioFin: 1.5, sentido: 'horario', cotaX: 'diametro',
    });
    const det = uno(f, 'detalle-ampliado');
    const r = det.querySelector('rect')!;
    const caja = { x0: Number(r.getAttribute('x')), y0: Number(r.getAttribute('y')) };
    const cajaDet = { ...caja, x1: caja.x0 + Number(r.getAttribute('width')), y1: caja.y0 + Number(r.getAttribute('height')) };
    const todos = [...f.querySelectorAll('*')];
    for (const fondo of papel(f, 'fondo-etiqueta')) {
      const x0 = Number(fondo.getAttribute('x')), y0 = Number(fondo.getAttribute('y'));
      const x1 = x0 + Number(fondo.getAttribute('width')), y1 = y0 + Number(fondo.getAttribute('height'));
      const id = fondo.getAttribute('data-etiqueta')!;
      expect(x0 < cajaDet.x1 && cajaDet.x0 < x1 && y0 < cajaDet.y1 && cajaDet.y0 < y1, id).toBe(false);
      expect(todos.indexOf(fondo), id).toBeGreaterThan(todos.indexOf(det));
    }
  });

  it('un arco con la geometría minúscula no se amplía sin límite', () => {
    const t = figuraArco({
      desde: { x: 0, y: 0, z: 0 }, centro: { x: 0.01, y: 0, z: 0 }, hasta: { x: 0.01, y: 0, z: -0.0102 },
      radioInicio: 0.01, radioFin: 0.0102,
    });
    expect(dist(uno(t, 'inicio'), uno(t, 'centro'))).toBeLessThan(5);
  });
});

describe('figuraEntradaCompensacion (E040)', () => {
  const arco = figuraEntradaCompensacion({
    caso: 'arco', lado: 'izquierda', desde: { x: 5, y: 0, z: 0 }, hasta: { x: 10, y: 0, z: -5 }, centro: { x: 10, y: 0, z: 0 },
    sentido: 'antihorario', radioPunta: 0.4, cotaX: 'diametro',
  });

  it('en un arco: título en español, perfil, trayectoria desplazada, punta y punto de activación', () => {
    expect(arco.getAttribute('viewBox')).toBe('0 0 640 400');
    expect(arco.querySelector('title')?.textContent).toBe('Compensación de radio activada en un arco');
    expect(arco.querySelector('desc')?.textContent).toContain('solo admite iniciar la compensación con G00 o G01');
    for (const p of ['perfil', 'trayectoria-herramienta', 'punta-herramienta', 'activacion', 'centro']) uno(arco, p);
    expect(uno(arco, 'trayectoria-herramienta').getAttribute('stroke-dasharray')).toBeTruthy();
    expect(uno(arco, 'etiqueta-activacion').textContent).toContain('G41');
    expect(uno(arco, 'etiqueta-activacion').textContent).toContain('X10'); // radio 5 en diámetros
    expect(uno(arco, 'mensaje').textContent).toContain('Error');
  });

  it('la punta se amplía si es pequeña frente al dibujo y lo dice', () => {
    expect(uno(arco, 'punta-herramienta').getAttribute('data-ampliado')).toBe('si');
    expect(uno(arco, 'etiqueta-punta').textContent).toContain('ampliado');
  });

  it('sin movimiento: aviso, punta y movimiento posterior sin compensar', () => {
    const s = figuraEntradaCompensacion({ caso: 'sinMovimiento', lado: 'derecha', desde: { x: 10, y: 0, z: 0 }, hasta: { x: 25, y: 0, z: 0 }, radioPunta: 0.8 });
    expect(s.querySelector('title')?.textContent).toBe('Compensación de radio activada sin movimiento de entrada');
    expect(uno(s, 'mensaje').textContent).toContain('Aviso');
    for (const p of ['activacion', 'punta-herramienta', 'movimiento-sin-compensar', 'siguiente']) uno(s, p);
    expect(uno(s, 'etiqueta-activacion').textContent).toContain('G42');
    expect(papel(s, 'perfil')).toHaveLength(0);
  });

  it('el círculo de la punta es un círculo (mismo radio en pantalla en las dos direcciones)', () => {
    const c = uno(arco, 'punta-herramienta');
    expect(c.tagName.toLowerCase()).toBe('circle');
    expect(Number(c.getAttribute('r'))).toBeGreaterThan(0);
  });
});

describe('figuraRapidoBruto (E060)', () => {
  const bruto = { diametro: 50, longitud: 80, zCara: 1, zAmarre: -60 };

  it('dibuja bruto, plato, rápido y la entrada en el material resaltada', () => {
    const svg = figuraRapidoBruto({ bruto, desde: { z: 5, x: 30 }, hasta: { z: -10, x: 10 } });
    expect(svg.getAttribute('viewBox')).toBe('0 0 640 400');
    expect(svg.querySelector('title')?.textContent).toBe('Rápido que entra en el bruto');
    for (const p of ['bruto', 'plato', 'rapido', 'inicio-rapido', 'final-rapido']) uno(svg, p);
    const i = uno(svg, 'interseccion'); // entra por la cara frontal (Z1) y acaba dentro
    expect(Number(i.getAttribute('data-z'))).toBeCloseTo(1, 6);
    expect(Number(i.getAttribute('data-x'))).toBeCloseTo(24.667, 2);
  });

  it('un rápido que atraviesa el bruto tiene dos puntos: entrada y salida', () => {
    const svg = figuraRapidoBruto({ bruto, desde: { z: 5, x: 10 }, hasta: { z: -85, x: 10 } });
    const pts = papel(svg, 'interseccion');
    expect(pts).toHaveLength(2);
    expect(pts.map((p) => Number(p.getAttribute('data-z'))).sort((a, b) => a - b)).toEqual([-79, 1]);
  });

  it('escala uniforme: el diámetro del bruto y su longitud guardan la proporción real', () => {
    const svg = figuraRapidoBruto({ bruto, desde: { z: 5, x: 30 }, hasta: { z: -10, x: 10 } });
    const r = uno(svg, 'bruto');
    const w = Number(r.getAttribute('width')), h = Number(r.getAttribute('height'));
    expect(w / h).toBeCloseTo(80 / 50, 1);
    expect(Number(r.getAttribute('x'))).toBeGreaterThanOrEqual(40);
    expect(Number(r.getAttribute('x')) + w).toBeLessThanOrEqual(600);
  });

  it('con X en diámetros etiqueta el final del rápido como lo escribió el alumno', () => {
    const d = figuraRapidoBruto({ bruto, desde: { z: 5, x: 30 }, hasta: { z: -10, x: 10 }, cotaX: 'diametro' });
    expect(uno(d, 'etiqueta-final-rapido').textContent).toBe('G00 a X20 Z-10');
    const r = figuraRapidoBruto({ bruto, desde: { z: 5, x: 30 }, hasta: { z: -10, x: 10 } });
    expect(uno(r, 'etiqueta-final-rapido').textContent).toBe('G00 a X10 Z-10');
  });

  it('etiquetas sin solaparse cuando todo cae en la esquina del bruto (rápido de X54 Z2 a X54 Z0, captura 42 de la 2.2)', () => {
    const casos = [
      figuraRapidoBruto({ bruto: { diametro: 60, longitud: 90, zCara: 1, zAmarre: -70 }, desde: { z: 2, x: 27 }, hasta: { z: 0, x: 27 }, cotaX: 'diametro' }),
      figuraRapidoBruto({ bruto: { diametro: 50, longitud: 80, zCara: 1, zAmarre: -60 }, desde: { z: 2, x: 27 }, hasta: { z: 0, x: 22 }, cotaX: 'diametro' }),
      figuraRapidoBruto({ bruto, desde: { z: 5, x: 30 }, hasta: { z: -10, x: 10 } }),
    ];
    for (const svg of casos) {
      const etiquetas = [...svg.querySelectorAll('text')].filter((t) => (t.getAttribute('data-papel') ?? '').startsWith('etiqueta-'));
      expect(etiquetas.length).toBeGreaterThanOrEqual(4);
      const cajas = etiquetas.map((t) => {
        const w = (t.textContent ?? '').length * (t.getAttribute('font-weight') === 'bold' ? 8.2 : 7.4);
        const x = Number(t.getAttribute('x')), y = Number(t.getAttribute('y'));
        const a = t.getAttribute('text-anchor');
        const x0 = a === 'end' ? x - w : a === 'middle' ? x - w / 2 : x;
        return { id: t.textContent, x0, x1: x0 + w, y0: y - 12, y1: y + 3 };
      });
      for (const c of cajas) { expect(c.x0, c.id!).toBeGreaterThanOrEqual(0); expect(c.x1, c.id!).toBeLessThanOrEqual(640); expect(c.y0, c.id!).toBeGreaterThanOrEqual(0); }
      for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
        const a = cajas[i]!, b = cajas[j]!;
        expect(a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1, `${a.id} / ${b.id}`).toBe(false);
      }
      // Cada etiqueta va sobre su fondo (halo de papel), como en la figura del arco.
      for (const e of etiquetas) expect(e.previousElementSibling?.getAttribute('data-papel'), e.textContent!).toBe('fondo-etiqueta');
    }
  });

  it('sin principio conocido resalta el final si está dentro del material', () => {
    const svg = figuraRapidoBruto({ bruto, hasta: { z: -10, x: 10 } });
    expect(papel(svg, 'rapido')).toHaveLength(0);
    expect(uno(svg, 'interseccion').getAttribute('data-z')).toBe('-10');
  });
});

describe('las reglas llevan su figura (se calcula al pedirla)', () => {
  it('E011', () => {
    const [d] = validarCon(E011, contexto('G00 X0 Z0\nG03 X40 Z-21 I20 K0 F100\nM30\n'));
    expect(typeof d.figura).toBe('function');
    const svg = d.figura!();
    uno(svg, 'final-incoherente');
    expect(uno(svg, 'etiqueta-centro').textContent).toBe('Centro (I, K) X40 Z0'); // el programa escribe X en diámetros
    expect(textos(svg)).toContain('Diferencia: 1 mm');
  });

  it('E040 en un arco y sin movimiento', () => {
    const [a] = validarCon(E040, contexto('G01 X10 Z0 F0.2\nG41 G03 X20 Z-5 R5\nG40 G01 X30\nM30\n'));
    const sa = a.figura!();
    uno(sa, 'trayectoria-herramienta'); uno(sa, 'perfil');
    const [s] = validarCon(E040, contexto('G01 X10 Z0 F0.2\nG41\nG40 G00 X50\nM30\n'));
    const ss = s.figura!();
    uno(ss, 'movimiento-sin-compensar');
    expect(ss.querySelector('title')?.textContent).toContain('sin movimiento de entrada');
  });

  it('E060', () => {
    const [d] = validarCon(E060, contextoConBruto('G00 X60 Z5\nG00 X30 Z-20\nM30\n'));
    const svg = d.figura!();
    expect(papel(svg, 'interseccion').length).toBeGreaterThan(0);
    uno(svg, 'bruto'); uno(svg, 'plato');
  });
});
