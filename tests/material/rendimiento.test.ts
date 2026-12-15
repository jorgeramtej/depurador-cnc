import { describe, expect, it } from 'vitest';
import { simularPieza } from '../../src/material/pieza';
import type { Bruto } from '../../src/validador/regla';
import { arco, BARRA, lin, lin3, pos, trazaDe } from './ayuda';
import type { Segmento } from '../../src/nucleo/trayectoria';

describe('tiempos', () => {
  it('fresa con 2000 tramos en menos de 1 s', () => {
    const bruto: Bruto = { tipo: 'prisma', min: { x: 0, y: 0, z: -20 }, max: { x: 200, y: 120, z: 0 } };
    const segs: Segmento[] = [];
    for (let k = 0; k < 2000; k++) {
      const y = 5 + (k % 50) * 2.2;
      const z = -0.05 * (1 + Math.floor(k / 50));
      if (k % 7 === 6) {
        segs.push({ tipo: 'arco', desde: pos(100, y, z), hasta: pos(100, y, z), centro: pos(100, y + 10, z), sentido: 'antihorario', plano: 'XY', herramienta: 1, indiceBloque: k });
      } else {
        segs.push(k % 2 === 0 ? lin3(5, y, z, 195, y, z) : lin3(195, y, z, 5, y, z));
      }
    }
    const t0 = performance.now();
    const e = simularPieza(trazaDe(segs), bruto, [{ numero: 1, diametro: 8 }]).hasta(null);
    const ms = performance.now() - t0;
    console.log(`fresa 2000 tramos: ${ms.toFixed(0)} ms`);
    expect(e.tipo).toBe('fresa');
    expect(ms).toBeLessThan(1000);
  });

  it('torno con 2000 tramos en menos de 0,5 s', () => {
    const segs: Segmento[] = [];
    for (let k = 0; k < 2000; k++) {
      const r = 24.9 - (k % 200) * 0.1;
      if (k % 5 === 4) segs.push(arco(-10, r, -14, r - 4, -14, r, 'horario'));
      else segs.push(k % 2 === 0 ? lin(2, r, -40, r) : lin(-40, r, 2, r));
    }
    const t0 = performance.now();
    const e = simularPieza(trazaDe(segs), BARRA, [{ numero: 1 }]).hasta(null);
    const ms = performance.now() - t0;
    console.log(`torno 2000 tramos: ${ms.toFixed(0)} ms`);
    expect(e.tipo).toBe('torno');
    expect(ms).toBeLessThan(500);
  });
});
