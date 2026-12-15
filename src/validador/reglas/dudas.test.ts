import { describe, expect, it } from 'vitest';
import dudasMd from '../../../docs/DUDAS.md?raw';
import ciclosTs from '../../dialectos/fagor-8055t/ciclos.ts?raw';
import perfilTs from '../../dialectos/fagor-8055t/perfil.ts?raw';
import ciclosJson from '../../dialectos/fagor-8055t/ciclos.json?raw';
import { RESUMEN_DUDAS, resumenDeDuda } from '../dudas';

const ids = (t: string): string[] => [...new Set(t.match(/D-0\d\d/g) ?? [])];

/** Dudas de docs/DUDAS.md que no usa ningún ciclo (funciones, arcos G06, cabezal): no necesitan frase para E050/E112. */
const SIN_CICLO = ['D-001', 'D-002', 'D-003', 'D-004', 'D-005', 'D-006', 'D-007', 'D-008', 'D-011', 'D-012', 'D-026', 'D-027', 'D-029', 'D-032', 'D-036', 'D-043', 'D-044', 'D-048', 'D-050'];

describe('resumen de las dudas de ciclos', () => {
  it('cada duda que usan los ciclos tiene su frase', () => {
    for (const id of [...ids(ciclosTs), ...ids(perfilTs), ...ids(ciclosJson)]) expect(RESUMEN_DUDAS[id], id).toBeTruthy();
  });
  it('cada frase corresponde a una duda que existe en docs/DUDAS.md', () => {
    for (const id of Object.keys(RESUMEN_DUDAS)) expect(dudasMd, id).toContain(`## ${id} ·`);
  });
  it('toda duda de docs/DUDAS.md tiene frase o está en la lista de las que no usa ningún ciclo', () => {
    const todas = [...dudasMd.matchAll(/^## (D-\d+) ·/gm)].map((m) => m[1]);
    expect(todas.length).toBeGreaterThan(10);
    for (const id of todas) expect(RESUMEN_DUDAS[id] !== undefined || SIN_CICLO.includes(id), `${id}: añade su frase en src/validador/dudas.ts o ponla en SIN_CICLO`).toBe(true);
  });
  it('la lista de dudas sin ciclo no contiene ninguna con frase ni ninguna que usen los ciclos', () => {
    const usadas = [...ids(ciclosTs), ...ids(perfilTs), ...ids(ciclosJson)];
    for (const id of SIN_CICLO) {
      expect(RESUMEN_DUDAS[id], id).toBeUndefined();
      expect(usadas, id).not.toContain(id);
    }
  });
  it('las dudas resueltas (D-011, D-050) están en el fichero, con su resultado, y no tienen frase', () => {
    expect(dudasMd).toMatch(/^## D-011 · .* resuelta$/m);
    expect(dudasMd).toMatch(/Resultado: resuelta/);
    expect(dudasMd).toMatch(/^## D-050 · .* resuelta$/m);
    expect(RESUMEN_DUDAS['D-011']).toBeUndefined();
    expect(RESUMEN_DUDAS['D-050']).toBeUndefined();
  });
  it('D-042 está retirada: conserva el número, sin frase ni uso, y no es una duda abierta', () => {
    expect(dudasMd).toMatch(/^## D-042 — retirada/m);
    expect(RESUMEN_DUDAS['D-042']).toBeUndefined();
    expect(dudasMd).not.toMatch(/^## D-042 ·/m);
  });
  it('una duda sin frase da una genérica con su id', () => {
    expect(resumenDeDuda('D-999')).toContain('D-999');
  });
});
