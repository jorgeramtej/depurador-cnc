import { describe, it, expect } from 'vitest';
import { avisoNoDibujados, cajaPieza, construirEscena, cotaXEn, discretizarArco, resumenEscena, salidasDeVista, textoCoordenadas, type TramoEscena, conMarcaPendiente } from '../../../src/ui/visor2d/escena';
import { PALETA_HERRAMIENTAS, COLOR_INCIERTO } from '../../../src/ui/visor2d/paleta';
import { depurar } from '../../../src/validador/depurar';
import type { PasoTraza, Segmento, Traza } from '../../../src/nucleo/interprete';
import type { Bruto } from '../../../src/validador/regla';

/** Traza del programa real (8055T), desde el analizador hasta el intérprete. */
const trazaDe = (fuente: string): Traza => depurar(fuente, 'fagor-8055t').contexto.traza;

/** Traza hecha a mano: un paso por segmento (construirEscena solo lee segmentos e índices). */
function trazaCon(segmentos: Segmento[], completa = true): Traza {
  const pasos = segmentos.map((s, i) => ({ indiceBloque: s.indiceBloque, ordenEjecucion: i, segmentos: [s], incidencias: [] }) as unknown as PasoTraza);
  return { pasos, completa };
}
const seg = (p: Partial<Segmento>): Segmento => ({
  tipo: 'lineal', desde: { x: 0, y: 0, z: 0 }, hasta: { x: 0, y: 0, z: -10 }, herramienta: 1, indiceBloque: 0, ...p,
});

/** Lado del punto medio del tramo respecto a su cuerda: > 0 a la izquierda del avance. */
function lado(t: TramoEscena): number {
  const a = t.puntos[0]!;
  const b = t.puntos[t.puntos.length - 1]!;
  const m = t.puntos[Math.floor(t.puntos.length / 2)]!;
  return (b.h - a.h) * (m.v - a.v) - (b.v - a.v) * (m.h - a.h);
}

describe('construirEscena: geometría', () => {
  it('G01 de X40 Z0 a X40 Z-20 en diámetro: h de 0 a −20 con v = 20 (radio)', () => {
    const e = construirEscena(trazaDe('G90 G00 X40 Z0\nG01 Z-20 F0.2'), undefined, 'diametro');
    const g01 = e.tramos.find((t) => t.tipo === 'lineal')!;
    expect(g01.puntos).toEqual([{ h: 0, v: 20 }, { h: -20, v: 20 }]);
    expect(g01.trazo).toBe('continuo');
    expect(e.tramos.find((t) => t.tipo === 'rapido')!.trazo).not.toBe('continuo');
  });

  it('G02 y G03 en ZX con el sentido de la pág. 294: G02 se abomba a la izquierda del avance, G03 a la derecha', () => {
    // Con Z a la derecha y X arriba, G02 es horario y G03 antihorario (CONVENCION_ARCO_8055T).
    const e = construirEscena(trazaDe('G90 G00 X40 Z0\nG01 Z-20 F0.2\nG02 X50 Z-25 I5 K0\nG03 X60 Z-30 I0 K-5'), undefined, 'diametro');
    const [g02, g03] = e.tramos.filter((t) => t.tipo === 'arco');
    expect(g02!.puntos[0]).toEqual({ h: -20, v: 20 });
    expect(g02!.puntos.at(-1)).toEqual({ h: -25, v: 25 });
    expect(lado(g02!)).toBeGreaterThan(0);
    expect(lado(g03!)).toBeLessThan(0);
    // G02 (centro Z-20 X25, de −90° a 180° en horario) recorre solo el cuadrante de abajo a la
    // izquierda del centro; en el otro sentido daría la vuelta de 270°.
    for (const p of g02!.puntos) { expect(p.h).toBeLessThanOrEqual(-20 + 1e-9); expect(p.v).toBeLessThanOrEqual(25 + 1e-9); }
    // G03 (centro Z-30 X25, de 90° a 0° en antihorario) daría la vuelta larga si el sentido fuese el contrario: no.
    for (const p of g03!.puntos) { expect(p.h).toBeGreaterThanOrEqual(-30 - 1e-9); expect(p.v).toBeGreaterThanOrEqual(25 - 1e-9); }
  });

  it('un arco de 90° de R5 tiene todos sus puntos a 5 ± 0,01 del centro y cuerdas con error ≤ 0,01', () => {
    const pts = discretizarArco({ h: 0, v: 0 }, { h: -5, v: 5 }, { h: -5, v: 0 }, 'antihorario');
    expect(pts.length).toBeGreaterThan(4);
    for (const p of pts) expect(Math.abs(Math.hypot(p.h + 5, p.v) - 5)).toBeLessThanOrEqual(0.01);
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1]!;
      const b = pts[i]!;
      const mitad = Math.hypot((a.h + b.h) / 2 + 5, (a.v + b.v) / 2);
      expect(5 - mitad).toBeLessThanOrEqual(0.01 + 1e-12);
    }
    expect(pts[0]).toEqual({ h: 0, v: 0 });
    expect(pts.at(-1)).toEqual({ h: -5, v: 5 });
  });

  it('una circunferencia completa (inicio = final) da la vuelta entera', () => {
    const pts = discretizarArco({ h: 10, v: 0 }, { h: 10, v: 0 }, { h: 0, v: 0 }, 'horario');
    expect(Math.min(...pts.map((p) => p.h))).toBeLessThan(-9.98);
    expect(Math.min(...pts.map((p) => p.v))).toBeLessThan(-9.98);
    expect(Math.max(...pts.map((p) => p.v))).toBeGreaterThan(9.98);
  });
});

describe('construirEscena: lo que no se conoce', () => {
  it('el primer tramo, desde la posición de arranque desconocida, va con trazo incierto y gris', () => {
    const e = construirEscena(trazaDe('G90 G00 X40 Z0\nG01 Z-20 F0.2'), undefined, 'diametro');
    expect(e.tramos[0]!.trazo).toBe('incierto');
    expect(e.tramos[0]!.color).toBe(COLOR_INCIERTO);
  });

  it('un tramo con posicionIncierta → trazo incierto; con idsDuda → pendiente', () => {
    const e = construirEscena(trazaCon([
      seg({ posicionIncierta: true }),
      seg({ indiceBloque: 1, idsDuda: ['D-014'] }),
      seg({ indiceBloque: 2 }),
    ]), undefined, 'radio');
    expect(e.tramos.map((t) => t.trazo)).toEqual(['incierto', 'continuo', 'continuo']);
    expect(e.tramos.map((t) => t.pendiente)).toEqual([false, true, false]);
  });
});

describe('construirEscena: trazas vacías o cortadas', () => {
  it('traza vacía → aviso «No hay movimientos que dibujar» y caja finita', () => {
    for (const traza of [{ pasos: [], completa: true }, trazaDe('; solo un comentario')]) {
      const e = construirEscena(traza, undefined, 'diametro');
      expect(e.tramos).toHaveLength(0);
      expect(e.aviso).toBe('No hay movimientos que dibujar');
      for (const n of [e.caja.minH, e.caja.maxH, e.caja.minV, e.caja.maxV]) expect(Number.isFinite(n)).toBe(true);
    }
  });

  it('traza incompleta → aviso con la línea donde se detuvo, sin dejar de dibujar lo que hay', () => {
    const traza = trazaCon([seg({}), seg({ indiceBloque: 4 })], false);
    const e = construirEscena(traza, undefined, 'radio', (i) => i + 3);
    expect(e.aviso).toBe('La ejecución se detuvo en la línea 7');
    expect(e.tramos).toHaveLength(2);
  });

  it('con un programa real que se detiene (parámetro sin valor)', () => {
    const e = construirEscena(trazaDe('G90 G00 X40 Z0\nG01 X[P900] Z-10 F0.2\nG01 Z-20'), undefined, 'diametro', (i) => i + 1);
    expect(e.aviso).toBe('La ejecución se detuvo en la línea 2');
  });

  it('un único punto o tramos de longitud nula no rompen la caja', () => {
    const e = construirEscena(trazaCon([seg({ hasta: { x: 0, y: 0, z: 0 } })]), undefined, 'radio');
    expect(e.caja.maxH - e.caja.minH).toBeGreaterThanOrEqual(0);
    for (const n of Object.values(e.caja)) expect(Number.isFinite(n)).toBe(true);
  });
});

describe('construirEscena: herramientas y bruto', () => {
  it('dos herramientas → dos colores distintos de la paleta (numero % 8)', () => {
    const e = construirEscena(trazaCon([seg({ herramienta: 1 }), seg({ herramienta: 2, indiceBloque: 1 })]), undefined, 'radio');
    expect(e.tramos[0]!.color).toBe(PALETA_HERRAMIENTAS[1]!.color);
    expect(e.tramos[1]!.color).toBe(PALETA_HERRAMIENTAS[2]!.color);
    expect(e.herramientas).toEqual([1, 2]);
  });

  it('la caja incluye el bruto (media sección) y el eje de giro', () => {
    const bruto: Bruto = { tipo: 'cilindro', diametro: 60, longitud: 80, zCara: 2, zAmarre: -60 };
    const e = construirEscena(trazaCon([seg({ desde: { x: 10, y: 0, z: 0 }, hasta: { x: 10, y: 0, z: -10 } })]), bruto, 'diametro');
    expect(e.bruto).toEqual({ minH: -78, maxH: 2, radio: 30 });
    expect(e.amarre!.maxH).toBe(-60);
    expect(e.amarre!.minV).toBe(30);
    expect(e.caja.minH).toBeLessThanOrEqual(-78);
    expect(e.caja.maxH).toBeGreaterThanOrEqual(2);
    expect(e.caja.maxV).toBeGreaterThanOrEqual(30);
    expect(e.caja.minV).toBeLessThanOrEqual(0);
  });

  it('un bruto de fresa (prisma) se ignora en el torno', () => {
    const e = construirEscena(trazaCon([seg({})]), { tipo: 'prisma', min: { x: 0, y: 0, z: 0 }, max: { x: 1, y: 1, z: 1 } }, 'radio');
    expect(e.bruto).toBeUndefined();
  });
});

describe('textos para el alumno: X como la programó', () => {
  it('en diámetro, X es el doble del radio interno, con coma decimal', () => {
    expect(textoCoordenadas(-20.5, 20, 'diametro')).toEqual({ x: 'X 40', z: 'Z -20,5' });
    expect(textoCoordenadas(1.23456, 7.5, 'radio')).toEqual({ x: 'X 7,5', z: 'Z 1,235' });
  });

  it('el resumen para lectores de pantalla cuenta tramos y herramientas y da el recorrido en Z y X', () => {
    const e = construirEscena(trazaDe('G90 T1 D1\nG00 X40 Z2\nG01 Z-20 F0.2\nT2 D2\nG00 X100 Z50'), undefined, 'diametro');
    expect(resumenEscena(e)).toBe('Trayectoria: 3 tramos, 2 herramientas, de Z-20 a Z50, X hasta 100 en diámetro.');
    expect(resumenEscena(construirEscena({ pasos: [], completa: true }, undefined, 'diametro'))).toBe('Trayectoria: no hay movimientos que dibujar.');
  });
});

describe('desde una posición desconocida', () => {
  it('el primer movimiento desde el arranque (0, 0 de convenio) se marca y no mete ese origen en la caja', () => {
    const e = construirEscena(trazaDe('G90 G00 X40 Z5\nG01 Z-20 F0.2'), undefined, 'diametro');
    const t = e.tramos[0]!;
    expect(t.trazo).toBe('incierto');
    expect(t.desdeDesconocido).toBe(true);
    // Se dibuja solo un trozo que acaba en el primer punto conocido: su caja es ese punto.
    expect(t.caja).toEqual({ minH: 5, maxH: 5, minV: 20, maxV: 20 });
    expect(e.tramos[1]!.desdeDesconocido).toBeFalsy();
    expect(e.caja.maxH).toBe(5);
  });

  it('si el movimiento solo aclara un eje, ese tramo se dibuja entero (punteado) y el siguiente es el trozo', () => {
    const e = construirEscena(trazaDe('G90 G00 X40\nG00 Z5\nG01 Z-20 F0.2'), undefined, 'diametro');
    expect(e.tramos.map((t) => t.desdeDesconocido === true)).toEqual([false, true, false]);
    // El primero no acaba en un punto conocido (Z sigue sin saberse): se dibuja entero, pero no cuenta en el encaje.
    expect(e.tramos[0]!.trazo).toBe('incierto');
    expect(e.tramos[0]!.ejesDesconocidos).toEqual(['x', 'z']);
    expect(e.caja.maxH).toBe(5);
    expect(e.noDibujados).toBe(0);
  });

  it('una traza sin estados (hecha a mano) no rompe nada', () => {
    const e = construirEscena(trazaCon([seg({ posicionIncierta: true })]), undefined, 'radio');
    expect(e.tramos[0]!.desdeDesconocido).toBeFalsy();
  });
});

describe('cajaPieza: lo que encuadra «Encajar pieza»', () => {
  const bruto: Bruto = { tipo: 'cilindro', diametro: 50, longitud: 60, zCara: 1, zAmarre: -50 };
  const programa = 'G90 T1 D1\nG00 X54 Z2\nG01 X46 Z0 F0.2\nG01 Z-30\nG01 X54\nG00 X100 Z100';

  it('bruto y avances con un 10 % de margen por lado; la retirada lejana queda fuera', () => {
    const e = construirEscena(trazaDe(programa), bruto, 'diametro');
    const c = cajaPieza(e);
    // Bruto: Z de -59 a 1, X (radio) de 0 a 25; el G01 empieza en X54 Z2 (radio 27) → Z de -59 a 2, V de 0 a 27.
    expect(c.minH).toBeCloseTo(-59 - 6.1, 6);
    expect(c.maxH).toBeCloseTo(2 + 6.1, 6);
    expect(c.minV).toBeCloseTo(0 - 2.7, 6);
    expect(c.maxV).toBeCloseTo(27 + 2.7, 6);
    expect(c.maxH).toBeLessThan(100);
  });

  it('sin bruto: avances y eje de giro', () => {
    const c = cajaPieza(construirEscena(trazaDe(programa), undefined, 'diametro'));
    expect(c.minH).toBeCloseTo(-30 - 3.2, 6);
    expect(c.maxH).toBeCloseTo(2 + 3.2, 6);
    expect(c.minV).toBeCloseTo(-2.7, 6);
    expect(c.maxV).toBeCloseTo(27 + 2.7, 6);
  });

  it('sin avances (solo rápidos) encuadra todo; lo incierto no cuenta como avance', () => {
    const e = construirEscena(trazaDe('G90 G00 X54 Z2\nG00 X100 Z100'), bruto, 'diametro');
    expect(cajaPieza(e)).toEqual(e.caja);
    const vacia = construirEscena({ pasos: [], completa: true }, undefined, 'radio');
    expect(cajaPieza(vacia)).toEqual(vacia.caja);
  });
});

describe('salidasDeVista: marcas de «fuera de la vista»', () => {
  const vista = { minH: -10, maxH: 10, minV: 0, maxV: 10 };
  it('un tramo que sale de la vista da el punto del borde y la dirección hacia fuera', () => {
    const t = construirEscena(trazaCon([seg({ desde: { x: 5, y: 0, z: 0 }, hasta: { x: 25, y: 0, z: 20 } })]), undefined, 'radio').tramos;
    const s = salidasDeVista(t, vista);
    expect(s).toHaveLength(1);
    expect(s[0]!.h).toBeCloseTo(5, 6);
    expect(s[0]!.v).toBeCloseTo(10, 6);
    expect(s[0]!.dh).toBeGreaterThan(0);
    expect(s[0]!.dv).toBeGreaterThan(0);
  });
  it('lo que queda dentro, o fuera del todo, no da marcas; lo que cruza da dos', () => {
    const mk = (a: [number, number], b: [number, number]) => seg({ desde: { x: a[1], y: 0, z: a[0] }, hasta: { x: b[1], y: 0, z: b[0] } });
    const t = construirEscena(trazaCon([mk([0, 2], [5, 5]), mk([20, 20], [30, 30]), mk([-20, 5], [20, 5])]), undefined, 'radio').tramos;
    const s = salidasDeVista(t, vista);
    expect(s).toHaveLength(2);
    expect(s.map((p) => p.h).sort((a, b) => a - b)).toEqual([-10, 10]);
  });
});

describe('tramos inciertos tramo a tramo (ronda 2)', () => {
  it('tras G53 X0 Z0, el G91 que no aclara nada se dibuja entero e incierto, y el G90 siguiente es el trozo', () => {
    const e = construirEscena(trazaDe('G00 X10 Z5\nG53 X0 Z0\nG91 G01 Z-1 F100\nG90 X20 Z3\nX30'), undefined, 'diametro');
    const [arranque, g91, g90, x30] = e.tramos;
    expect(e.tramos).toHaveLength(4);
    expect(arranque!.desdeDesconocido).toBe(true);
    expect(g91!.trazo).toBe('incierto');
    expect(g91!.desdeDesconocido).toBeFalsy();
    expect(g91!.ejesDesconocidos).toEqual(['x', 'z']);
    expect(g91!.puntos).toEqual([{ h: 5, v: 5 }, { h: 4, v: 5 }]); // cotas de convenio que guarda el intérprete
    expect(g90!.desdeDesconocido).toBe(true);
    expect(x30!.trazo).toBe('continuo');
    expect(e.noDibujados).toBe(0);
  });

  it('tras G53 Z0 (solo Z incierta), el G01 en X se dibuja y su X cuenta en el encaje, su Z no', () => {
    const e = construirEscena(trazaDe('G00 X10 Z5\nG53 Z0\nG01 X20 F100\nG00 Z3'), undefined, 'diametro');
    const g01 = e.tramos[1]!;
    expect(g01.trazo).toBe('incierto');
    expect(g01.ejesDesconocidos).toEqual(['z']);
    expect(e.tramos[2]!.desdeDesconocido).toBe(true);
    expect(e.caja.maxV).toBe(10);
  });

  it('tras G74 (búsqueda de referencia) un movimiento incremental sigue incierto y no desaparece', () => {
    const e = construirEscena(trazaDe('G00 X10 Z5\nG74\nG91 G00 X4\nG90 G00 X40 Z10\nG01 Z-5 F0.2'), undefined, 'diametro');
    expect(e.tramos).toHaveLength(4);
    expect(e.tramos[1]!.trazo).toBe('incierto');
    expect(e.tramos[1]!.desdeDesconocido).toBeFalsy();
    expect(e.tramos[2]!.desdeDesconocido).toBe(true);
    expect(e.tramos[3]!.trazo).toBe('continuo');
  });

  it('un paso de ciclo con varios tramos cuyo primer tramo parte de un punto desconocido', () => {
    const estado = (inciertos: string[]) => ({ posicionIncierta: new Set(inciertos), cotaX: 'diametro' });
    const paso = {
      indiceBloque: 0, ordenEjecucion: 0, incidencias: [],
      antes: estado(['x', 'z']), despues: estado([]),
      segmentos: [
        seg({ tipo: 'rapido', desde: { x: 0, y: 0, z: 0 }, hasta: { x: 20, y: 0, z: 2 }, posicionIncierta: true }),
        seg({ desde: { x: 20, y: 0, z: 2 }, hasta: { x: 20, y: 0, z: -10 } }),
        seg({ desde: { x: 20, y: 0, z: -10 }, hasta: { x: 22, y: 0, z: -10 } }),
      ],
    } as unknown as PasoTraza;
    const e = construirEscena({ pasos: [paso], completa: true }, undefined, 'diametro');
    expect(e.tramos.map((t) => t.desdeDesconocido === true)).toEqual([true, false, false]);
    expect(e.tramos[0]!.caja).toEqual({ minH: 2, maxH: 2, minV: 20, maxV: 20 });
    // Si el segundo también parte de un eje incierto, el primero no acaba en un punto conocido: entero e incierto.
    const paso2 = { ...paso, segmentos: [paso.segmentos[0]!, { ...paso.segmentos[1]!, posicionIncierta: true }, paso.segmentos[2]!] } as unknown as PasoTraza;
    const e2 = construirEscena({ pasos: [paso2], completa: true }, undefined, 'diametro');
    expect(e2.tramos).toHaveLength(3);
    expect(e2.tramos[0]!.desdeDesconocido).toBeFalsy();
    expect(e2.tramos[0]!.trazo).toBe('incierto');
    expect(e2.tramos[1]!.desdeDesconocido).toBe(true);
  });

  it('un tramo con cotas no calculables no se dibuja y se avisa', () => {
    const e = construirEscena(trazaCon([seg({}), seg({ hasta: { x: Number.NaN, y: 0, z: 0 } })]), undefined, 'radio');
    expect(e.tramos).toHaveLength(1);
    expect(e.noDibujados).toBe(1);
    expect(avisoNoDibujados(e)).toBe('1 tramo no se dibuja: posición desconocida');
    expect(resumenEscena(e)).toContain('1 tramo no se dibuja: posición desconocida.');
  });
});

describe('arcos fuera del plano ZX en el torno', () => {
  it('se dibuja la cuerda y se marca como pendiente', () => {
    const e = construirEscena(trazaCon([seg({
      tipo: 'arco', desde: { x: 0, y: 0, z: 0 }, hasta: { x: 10, y: 10, z: 0 }, centro: { x: 10, y: 0, z: 0 }, sentido: 'antihorario', plano: 'XY',
    })]), undefined, 'radio');
    expect(e.tramos[0]!.puntos).toHaveLength(2);
    expect(e.tramos[0]!.pendiente).toBe(true);
  });
});

describe('cotaXEn: X como la programó el alumno en ese punto', () => {
  it('toma la cotaX del paso cuyo tramo pasa más cerca', () => {
    const estado = (cotaX: string) => ({ posicionIncierta: new Set(), cotaX });
    const paso = (cotaX: string, z0: number, z1: number) => ({
      indiceBloque: 0, ordenEjecucion: 0, incidencias: [], antes: estado(cotaX), despues: estado(cotaX),
      segmentos: [seg({ desde: { x: 10, y: 0, z: z0 }, hasta: { x: 10, y: 0, z: z1 } })],
    }) as unknown as PasoTraza;
    const e = construirEscena({ pasos: [paso('diametro', 0, -10), paso('radio', -20, -30)], completa: true }, undefined, 'radio');
    expect(cotaXEn(e, -5, 11)).toBe('diametro');
    expect(cotaXEn(e, -25, 9)).toBe('radio');
  });
});

describe('marcas «?» de pendiente de validar', () => {
  const tramos = (n: number, indicePaso: number) => Array.from({ length: n }, () => ({ pendiente: true, indicePaso }));
  it('una por tramo si son pocos y una por paso si son muchos', () => {
    expect(conMarcaPendiente([...tramos(3, 0), { pendiente: false, indicePaso: 0 }])).toHaveLength(3);
    expect(conMarcaPendiente([...tramos(60, 1), ...tramos(2, 2)])).toHaveLength(3);
  });
});
