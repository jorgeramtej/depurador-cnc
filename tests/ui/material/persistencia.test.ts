// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest';
import { CLAVE_ALMACENAMIENTO, estadoPorDefecto, guardarEstado, leerEstado } from '../../../src/ui/estado-app';

const guardarCrudo = (o: unknown) => localStorage.setItem(CLAVE_ALMACENAMIENTO, JSON.stringify(o));

beforeEach(() => localStorage.clear());

describe('mostrarMaterial', () => {
  it('por defecto está activado y un estado antiguo sin el campo también', () => {
    expect(estadoPorDefecto().mostrarMaterial).toBe(true);
    guardarCrudo({ fuente: 'M30\n', modoProyector: true });
    const e = leerEstado(localStorage);
    expect(e.mostrarMaterial).toBe(true);
    expect(e.modoProyector).toBe(true);
  });

  it('se guarda y se lee, y un valor que no es booleano se ignora', () => {
    guardarEstado({ ...estadoPorDefecto(), mostrarMaterial: false }, localStorage);
    expect(leerEstado(localStorage).mostrarMaterial).toBe(false);
    for (const malo of ['no', 0, null, {}]) {
      guardarCrudo({ fuente: 'M30\n', mostrarMaterial: malo });
      const e = leerEstado(localStorage);
      expect(e.mostrarMaterial).toBe(true);
      expect(e.fuente).toBe('M30\n');
    }
  });
});

describe('tipo y ancho de las herramientas', () => {
  it('se leen los cinco tipos y un ancho positivo', () => {
    const herramientas = ['exterior', 'interior', 'ranurar', 'roscar', 'broca'].map((tipo, i) => ({ numero: i + 1, tipo, ...(tipo === 'ranurar' ? { ancho: 3 } : {}), ...(tipo === 'broca' ? { diametro: 8 } : {}) }));
    guardarCrudo({ herramientas });
    expect(leerEstado(localStorage).herramientas).toEqual(herramientas);
  });

  it('un tipo o un ancho malos se ignoran sin perder el resto de la herramienta ni de la tabla', () => {
    guardarCrudo({
      herramientas: [
        { numero: 1, radioPunta: 0.4, orientacion: 3, tipo: 'cuchilla', ancho: 3 },
        { numero: 2, tipo: 'ranurar', ancho: 0 },
        { numero: 3, tipo: 'ranurar', ancho: -2 },
        { numero: 4, tipo: 7, ancho: 'ancho' },
        { numero: 5, tipo: 'broca', diametro: 6, ancho: 2 },
      ],
    });
    const hs = leerEstado(localStorage).herramientas;
    expect(hs).toEqual([
      { numero: 1, radioPunta: 0.4, orientacion: 3, ancho: 3 },
      { numero: 2, tipo: 'ranurar' },
      { numero: 3, tipo: 'ranurar' },
      { numero: 4 },
      { numero: 5, tipo: 'broca', diametro: 6, ancho: 2 },
    ]);
  });

  it('una tabla anterior sin tipo ni ancho se lee igual que antes', () => {
    const herramientas = [{ numero: 1, radioPunta: 0.8, orientacion: 3, longitud: 10 }];
    guardarCrudo({ herramientas });
    expect(leerEstado(localStorage).herramientas).toEqual(herramientas);
  });
});
