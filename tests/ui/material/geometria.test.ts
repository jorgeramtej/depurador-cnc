import { describe, expect, it } from 'vitest';
import { PiezaFresa } from '../../../src/material/fresa';
import { PiezaTorno } from '../../../src/material/torno';
import type { BrutoPrisma } from '../../../src/validador/material-fresa';
import {
  PRESUPUESTO_TRIANGULOS, bandasSeccion, mallaFresa, mallaSeccion, parsearColor, perfilEnY, perfilSuperior, pixelesProfundidad,
  solidoRevolucion, triangulosDe, type Malla,
} from '../../../src/ui/material/geometria';
import { BARRA, lin3, lin } from '../../material/ayuda';

/** Volumen cerrado de la malla (suma de tetraedros con el origen): positivo si las caras miran hacia fuera. */
function volumen(m: Malla): number {
  let v = 0;
  const p = m.posiciones;
  for (let t = 0; t < m.indices.length; t += 3) {
    const a = m.indices[t]! * 3, b = m.indices[t + 1]! * 3, c = m.indices[t + 2]! * 3;
    v += (p[a]! * (p[b + 1]! * p[c + 2]! - p[b + 2]! * p[c + 1]!) - p[a + 1]! * (p[b]! * p[c + 2]! - p[b + 2]! * p[c]!) + p[a + 2]! * (p[b]! * p[c + 1]! - p[b + 1]! * p[c]!)) / 6;
  }
  return v;
}

/** Cuántos triángulos tienen su normal geométrica en contra de la normal de sus vértices. */
function mal(m: Malla): number {
  let n = 0;
  const p = m.posiciones, nor = m.normales;
  for (let t = 0; t < m.indices.length; t += 3) {
    const [a, b, c] = [m.indices[t]! * 3, m.indices[t + 1]! * 3, m.indices[t + 2]! * 3];
    const ux = p[b]! - p[a]!, uy = p[b + 1]! - p[a + 1]!, uz = p[b + 2]! - p[a + 2]!;
    const vx = p[c]! - p[a]!, vy = p[c + 1]! - p[a + 1]!, vz = p[c + 2]! - p[a + 2]!;
    const g = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const s = g[0]! * (nor[a]! + nor[b]! + nor[c]!) + g[1]! * (nor[a + 1]! + nor[b + 1]! + nor[c + 1]!) + g[2]! * (nor[a + 2]! + nor[b + 2]! + nor[c + 2]!);
    if (s <= 0) n++;
  }
  return n;
}

const normalesUnitarias = (m: Malla): boolean => {
  for (let i = 0; i < m.normales.length; i += 3) if (Math.abs(Math.hypot(m.normales[i]!, m.normales[i + 1]!, m.normales[i + 2]!) - 1) > 1e-4) return false;
  return true;
};

describe('solidoRevolucion', () => {
  it('un cilindro de bruto es un sólido cerrado con las normales hacia fuera (volumen ≈ π r² L)', () => {
    const m = solidoRevolucion(new PiezaTorno(BARRA).revolucion());
    const esperado = Math.PI * 25 * 25 * 80;
    // 64 sectores: el polígono inscrito pierde un 0,16 %.
    expect(volumen(m)).toBeGreaterThan(esperado * 0.995);
    expect(volumen(m)).toBeLessThan(esperado * 1.0001);
    expect(mal(m)).toBe(0);
    expect(normalesUnitarias(m)).toBe(true);
    // Lateral + dos tapas: 64 × 2 triángulos de lateral y 64 × 1 por tapa (un vértice en el eje).
    expect(triangulosDe(m)).toBe(64 * 2 + 64 * 2);
  });

  it('las normales del lateral son radiales hacia fuera y las de las tapas, axiales hacia fuera', () => {
    const m = solidoRevolucion(new PiezaTorno(BARRA).revolucion());
    let laterales = 0, tapaCara = 0, tapaFondo = 0;
    for (let i = 0; i < m.normales.length; i += 3) {
      const [x, y, z] = [m.posiciones[i]!, m.posiciones[i + 1]!, m.posiciones[i + 2]!];
      const [nx, ny, nz] = [m.normales[i]!, m.normales[i + 1]!, m.normales[i + 2]!];
      if (Math.abs(nx) < 1e-6) { laterales++; expect(ny * y + nz * z).toBeGreaterThan(0); } // r·n > 0
      else if (nx > 0.99) { tapaCara++; expect(x).toBeCloseTo(1); } else { tapaFondo++; expect(nx).toBeLessThan(-0.99); expect(x).toBeCloseTo(-79); }
    }
    expect(laterales).toBeGreaterThan(0);
    expect(tapaCara).toBeGreaterThan(0);
    expect(tapaFondo).toBeGreaterThan(0);
  });

  it('un escalón tiene aristas vivas (normales axiales y radiales) y un taladro mira al eje', () => {
    const p = new PiezaTorno(BARRA);
    p.quitar(lin(2, 15, -20, 15), { numero: 1, tipo: 'exterior' });
    p.quitar(lin(2, 0, -30, 0), { numero: 2, tipo: 'broca', diametro: 10 });
    const m = solidoRevolucion(p.revolucion());
    expect(mal(m)).toBe(0);
    expect(normalesUnitarias(m)).toBe(true);
    // Cada vértice lleva una normal axial pura o radial pura: nada suavizado a medias entre el escalón y el cilindro.
    let mixtas = 0, haciaElEje = 0;
    for (let i = 0; i < m.normales.length; i += 3) {
      const axial = Math.abs(m.normales[i]!), radial = Math.hypot(m.normales[i + 1]!, m.normales[i + 2]!);
      if (axial > 0.05 && radial > 0.05) mixtas++;
      const r = Math.hypot(m.posiciones[i + 1]!, m.posiciones[i + 2]!);
      if (radial > 0.99 && r > 4.9 && r < 5.1 && m.normales[i + 1]! * m.posiciones[i + 1]! + m.normales[i + 2]! * m.posiciones[i + 2]! < 0) haciaElEje++;
    }
    expect(mixtas).toBe(0);
    expect(haciaElEje).toBeGreaterThan(0);
    // Volumen: el cilindro de Ø50 menos lo torneado a Ø30 (20 mm) y menos el taladro Ø10 (30 mm), aproximado.
    const esperado = Math.PI * (25 * 25 * 80 - (25 * 25 - 15 * 15) * 21 - 5 * 5 * 31);
    expect(Math.abs(volumen(m) - esperado) / esperado).toBeLessThan(0.02);
  });

  it('un arco (muchos tramos casi alineados) se suaviza: sus normales no saltan', () => {
    const lineas = [{ cerrada: false, puntos: [{ z: 0, r: 0 }, { z: 0, r: 10 }, { z: -1, r: 10.1 }, { z: -2, r: 10.3 }, { z: -3, r: 10.6 }, { z: -3, r: 0 }] }];
    const m = solidoRevolucion(lineas, { sectores: 16 });
    expect(mal(m)).toBe(0);
    // Vértice compartido entre los tramos 2 y 3: la misma normal en los dos.
    const en = (z: number, r: number) => {
      const normales: number[][] = [];
      for (let i = 0; i < m.posiciones.length; i += 3) {
        if (Math.abs(m.posiciones[i]! - z) < 1e-6 && Math.abs(Math.hypot(m.posiciones[i + 1]!, m.posiciones[i + 2]!) - r) < 1e-6 && Math.abs(m.posiciones[i + 2]!) < 1e-6 && m.posiciones[i + 1]! > 0) normales.push([m.normales[i]!, m.normales[i + 1]!, m.normales[i + 2]!]);
      }
      return normales;
    };
    const comunes = en(-2, 10.3);
    expect(comunes.length).toBeGreaterThanOrEqual(2);
    for (const n of comunes) expect(n[0]).toBeCloseTo(comunes[0]![0]!, 5);
  });

  it('con corte quita el cuarto de 0° a 90° y deja las dos caras planas por la sección', () => {
    const p = new PiezaTorno(BARRA);
    p.quitar(lin(2, 0, -30, 0), { numero: 2, tipo: 'broca', diametro: 10 });
    const entero = solidoRevolucion(p.revolucion());
    const cortado = solidoRevolucion(p.revolucion(), { corte: true });
    expect(triangulosDe(cortado)).toBeCloseTo((triangulosDe(entero) * 3) / 4, -1);
    // Ningún vértice del sólido cortado dentro del cuarto (y > 0 y z > 0 de three.js, salvo los del borde).
    for (let i = 0; i < cortado.posiciones.length; i += 3) {
      const y = cortado.posiciones[i + 1]!, z = cortado.posiciones[i + 2]!;
      expect(y <= 1e-4 || z <= 1e-4).toBe(true);
    }
    const seccion = mallaSeccion(bandasSeccion(p));
    expect(mal(seccion)).toBe(0);
    // Volumen cerrado: el sólido de tres cuartos más las dos caras (en la sección, mirando al cuarto quitado).
    const junto: Malla = {
      posiciones: new Float32Array([...cortado.posiciones, ...seccion.posiciones]),
      normales: new Float32Array([...cortado.normales, ...seccion.normales]),
      indices: new Uint32Array([...cortado.indices, ...Array.from(seccion.indices, (i) => i + cortado.posiciones.length / 3)]),
    };
    const esperado = (Math.PI * (25 * 25 * 80 - 5 * 5 * 31) * 3) / 4;
    expect(Math.abs(volumen(junto) - esperado) / esperado).toBeLessThan(0.03);
  });

  it('la sección deja sin cubrir el hueco del taladro', () => {
    const p = new PiezaTorno(BARRA);
    p.quitar(lin(2, 0, -30, 0), { numero: 2, tipo: 'broca', diametro: 10 });
    const r = bandasSeccion(p);
    const enZ = (z: number) => r.filter((q) => q.z0 <= z && q.z1 >= z);
    expect(enZ(-10).map((q) => [q.r0, q.r1])).toEqual([[5, 25]]);
    expect(enZ(-50).map((q) => [q.r0, q.r1])).toEqual([[0, 25]]);
  });
});

const PLACA: BrutoPrisma = { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 200, y: 120, z: 0 } };

/** Área de las caras que miran a +Y de three.js (los techos), sumando triángulos con normal vertical. */
function areaTechos(m: Malla): number {
  let a = 0;
  const p = m.posiciones;
  for (let t = 0; t < m.indices.length; t += 3) {
    const [i, j, k] = [m.indices[t]! * 3, m.indices[t + 1]! * 3, m.indices[t + 2]! * 3];
    if (m.normales[i + 1]! < 0.99) continue;
    a += Math.abs((p[j]! - p[i]!) * (p[k + 2]! - p[i + 2]!) - (p[k]! - p[i]!) * (p[j + 2]! - p[i + 2]!)) / 2;
  }
  return a;
}

/** Una placa de 200×120 con dos cajeras, un círculo, un agujero pasante y una ranura inclinada. */
function placaTrabajada(): PiezaFresa {
  const p = new PiezaFresa(PLACA);
  p.quitar(lin3(40, 30, -5, 60, 30, -5), 6);
  p.quitar(lin3(40, 50, -5, 60, 50, -5), 6);
  p.quitar(lin3(40, 30, -5, 40, 50, -5), 6);
  p.quitar(lin3(60, 30, -5, 60, 50, -5), 6);
  p.quitar(lin3(120, 60, -8, 120, 60, -8), 10); // taladro
  p.quitar({ tipo: 'arco', desde: pos(150, 80, -3), hasta: pos(150, 80, -3), centro: pos(150, 60, -3), sentido: 'antihorario', plano: 'XY', herramienta: 1, indiceBloque: 0 }, 3);
  p.quitar(lin3(5, 100, -2, 60, 100, -2), 4);
  p.quitar(lin3(100, 10, -20, 100, 10, -20), 4); // agujero pasante
  return p;
}
function pos(x: number, y: number, z: number) { return { x, y, z }; }

describe('mallaFresa', () => {
  it('un bloque entero es una caja cerrada: un techo, una base y cuatro lados (12 triángulos)', () => {
    const p = new PiezaFresa(PLACA);
    const r = mallaFresa(p);
    expect(r.triangulos).toBe(12);
    expect(r.reduccion).toBe(1);
    expect(mal(r.malla)).toBe(0);
    expect(areaTechos(r.malla)).toBeCloseTo(200 * 120, 3);
    expect(Math.abs(volumen(r.malla) - 200 * 120 * 20)).toBeLessThan(1e-3 * 200 * 120 * 20 + 1e-6); // el volumen con el origen en un vértice
    expect(normalesUnitarias(r.malla)).toBe(true);
  });

  it('el área de los techos es la de las celdas con material; sin techo en las vacías', () => {
    const p = placaTrabajada();
    const r = mallaFresa(p);
    let celdas = 0;
    for (let iy = 0; iy < p.ny; iy++) for (let ix = 0; ix < p.nx; ix++) if (p.hayMaterial(ix, iy)) celdas++;
    expect(areaTechos(r.malla)).toBeCloseTo(celdas * p.celda * p.celda, 2);
    expect(celdas).toBeLessThan(p.nx * p.ny); // hay un agujero pasante
    expect(mal(r.malla)).toBe(0);
  });

  it('cierra sin huecos: el volumen de la malla es el del material (celda a celda)', () => {
    const p = placaTrabajada();
    const r = mallaFresa(p);
    let esperado = 0;
    for (let i = 0; i < p.cotas.length; i++) esperado += Math.max(0, p.cotas[i]! - PLACA.min.z) * p.celda * p.celda;
    // Medido desde el origen de three.js la suma de tetraedros da el volumen sólo si la superficie es cerrada.
    expect(Math.abs(volumen(r.malla) - esperado) / esperado).toBeLessThan(1e-3);
    expect(mal(r.malla)).toBe(0);
  });

  it('une celdas iguales en tiras: muy pocos triángulos para una pieza con cajeras y círculos', () => {
    const p = placaTrabajada();
    const t0 = performance.now();
    const r = mallaFresa(p, { rampa: { bajo: [0.3, 0.3, 0.3], alto: [0.9, 0.9, 0.9] } });
    const ms = performance.now() - t0;
    expect(r.triangulos).toBeLessThan(PRESUPUESTO_TRIANGULOS);
    expect(r.triangulos).toBeLessThan(40_000);
    expect(r.malla.colores?.length).toBe(r.malla.posiciones.length);
    expect(ms).toBeLessThan(250); // con margen para un equipo lento; en uno normal son unos pocos ms
  });

  it('la pared entre dos alturas mira hacia el lado más bajo', () => {
    const p = new PiezaFresa({ tipo: 'prisma', min: pos(0, 0, -10), max: pos(10, 10, 0) });
    p.quitar(lin3(4, 5, -4, 6, 5, -4), 1); // ranura de x = 3..7, y = 4..6
    const r = mallaFresa(p);
    expect(mal(r.malla)).toBe(0);
    // La pared de x ≈ 3 (lado izquierdo de la ranura) mira a +X.
    let hallada = false;
    for (let i = 0; i < r.malla.posiciones.length; i += 3) {
      if (Math.abs(r.malla.normales[i]!) > 0.99 && Math.abs(r.malla.posiciones[i]! - 3) < 0.3 && r.malla.posiciones[i + 1]! < -3.9) { expect(r.malla.normales[i]).toBe(1); hallada = true; }
    }
    expect(hallada).toBe(true);
  });

  it('el sentido de Y: la Y de la máquina es −Z de three.js', () => {
    const p = new PiezaFresa({ tipo: 'prisma', min: pos(0, 0, -10), max: pos(10, 10, 0) });
    const r = mallaFresa(p);
    let zMin = Infinity, zMax = -Infinity;
    for (let i = 2; i < r.malla.posiciones.length; i += 3) { zMin = Math.min(zMin, r.malla.posiciones[i]!); zMax = Math.max(zMax, r.malla.posiciones[i]!); }
    expect(zMin).toBeCloseTo(-10);
    expect(zMax).toBeCloseTo(0);
  });

  it('si no cabe en el presupuesto baja la resolución de la malla, no la del modelo', () => {
    const p = placaTrabajada();
    const completa = mallaFresa(p);
    const r = mallaFresa(p, { presupuesto: Math.floor(completa.triangulos / 2) });
    expect(r.reduccion).toBeGreaterThan(1);
    expect(r.triangulos).toBeLessThanOrEqual(Math.floor(completa.triangulos / 2));
    expect(mal(r.malla)).toBe(0);
  });

  it('un plano inclinado (todas las celdas distintas) no pasa de 500 000 triángulos', () => {
    const p = new PiezaFresa(PLACA);
    for (let iy = 0; iy < p.ny; iy++) for (let ix = 0; ix < p.nx; ix++) p.cotas[iy * p.nx + ix] = Math.fround(-1 - (ix + iy * 0.37) * 0.01);
    const t0 = performance.now();
    const r = mallaFresa(p);
    const ms = performance.now() - t0;
    expect(r.triangulos).toBeLessThanOrEqual(PRESUPUESTO_TRIANGULOS);
    expect(mal(r.malla)).toBe(0);
    expect(ms).toBeLessThan(3000);
  });
});

describe('planta y alzado de la fresa', () => {
  const placa = (): PiezaFresa => new PiezaFresa({ tipo: 'prisma', min: pos(0, 0, -10), max: pos(20, 10, 0) });

  it('la imagen de la planta tiene la Y de la máquina hacia arriba y el hueco pasante transparente', () => {
    const p = placa();
    p.quitar(lin3(2, 8, -4, 18, 8, -4), 1); // una ranura cerca de Y máxima (arriba)
    p.quitar(lin3(10, 2, -10, 10, 2, -10), 1); // agujero pasante cerca de Y mínima (abajo)
    const alto: [number, number, number] = [240, 240, 240], bajo: [number, number, number] = [60, 60, 60];
    const d = pixelesProfundidad(p, bajo, alto);
    expect(d.length).toBe(p.nx * p.ny * 4);
    const px = (x: number, y: number) => {
      const ix = Math.floor(x / p.celda), iy = Math.floor(y / p.celda);
      const o = ((p.ny - 1 - iy) * p.nx + ix) * 4;
      return [d[o]!, d[o + 3]!];
    };
    expect(px(10, 8)).toEqual([60, 255]); // el fondo de la ranura es lo más profundo: el más oscuro
    expect(px(10, 4.5)).toEqual([240, 255]); // la cara superior, la más clara
    expect(px(10, 2)[1]).toBe(0); // agujero pasante: transparente
    // La ranura (Y alta) está en las filas de arriba de la imagen.
    const fila = Math.floor((p.ny - 1) - 8 / p.celda);
    expect(fila).toBeLessThan(p.ny / 2);
  });

  it('el perfil superior es el máximo por columna y el corte por Y, el de una fila', () => {
    const p = placa();
    p.quitar(lin3(2, 5, -4, 18, 5, -4), 2); // una ranura de y = 3..7, 4 mm de fondo
    p.quitar(lin3(12, 5, -9, 12, 5, -9), 1); // y un taladro en x = 12
    const perfil = perfilSuperior(p);
    expect(perfil[Math.floor(1 / p.celda)]).toBe(0);
    expect(perfil[Math.floor(10 / p.celda)]).toBe(0); // en x = 10 queda la cara superior en las Y de fuera de la ranura
    const corte = perfilEnY(p, 5)!;
    expect(corte[Math.floor(10 / p.celda)]).toBeCloseTo(-4);
    expect(corte[Math.floor(12 / p.celda)]).toBeCloseTo(-9);
    expect(perfilEnY(p, 11)).toBeNull();
    expect(perfilEnY(p, -1)).toBeNull();
  });

  it('colores CSS', () => {
    expect(parsearColor('#fff')).toEqual([255, 255, 255]);
    expect(parsearColor('#5f7083')).toEqual([0x5f, 0x70, 0x83]);
    expect(parsearColor('rojo')).toBeNull();
  });
});
