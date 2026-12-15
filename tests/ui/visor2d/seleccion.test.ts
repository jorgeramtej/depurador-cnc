import { describe, it, expect } from 'vitest';
import { depurar } from '../../../src/validador/depurar';
import type { Diagnostico } from '../../../src/validador/regla';
import { encajar, aPantalla, type Camara } from '../../../src/ui/visor2d/camara';
import { construirEscena } from '../../../src/ui/visor2d/escena';
import {
  bloqueDeLinea, bloquesResaltados, camaraParaMostrar, cajaDeTramos, estaVisible, primerDiagnosticoDeBloque,
  siguienteTramo, textoAnuncio, toleranciaPuntero, tramoMasCercano, tramosDeBloques,
} from '../../../src/ui/visor2d/seleccion';

const analizar = (fuente: string) => {
  const { contexto } = depurar(fuente, 'fagor-8055t');
  const escena = construirEscena(contexto.traza, undefined, 'diametro');
  return { programa: contexto.programa, traza: contexto.traza, escena };
};

const W = 400;
const H = 300;

describe('tramoMasCercano', () => {
  // G01 de Z0 a Z-20 a X40 (v = 20): en pantalla, un segmento horizontal.
  const { escena } = analizar('G90 G00 X40 Z0\nG01 Z-20 F0.2');
  const cam: Camara = { escala: 10, origenH: -10, origenV: 20 };
  const centro = aPantalla(cam, W, H, -10, 20);

  it('un punto a 5 px de un segmento devuelve ese segmento', () => {
    const t = tramoMasCercano(escena, cam, W, H, centro.x, centro.y + 5);
    expect(t?.tipo).toBe('lineal');
  });

  it('un punto a 20 px no devuelve nada', () => {
    expect(tramoMasCercano(escena, cam, W, H, centro.x, centro.y + 20)).toBeNull();
  });

  it('la tolerancia es un parámetro', () => {
    expect(tramoMasCercano(escena, cam, W, H, centro.x, centro.y + 20, 25)?.tipo).toBe('lineal');
  });

  it('con valores no finitos o sin escena no falla', () => {
    expect(tramoMasCercano(escena, cam, W, H, Number.NaN, 3)).toBeNull();
    const vacia = construirEscena({ pasos: [], completa: true }, undefined, 'diametro');
    expect(tramoMasCercano(vacia, cam, W, H, 10, 10)).toBeNull();
  });

  it('en un arco se mide al arco, no a la cuerda', () => {
    const { escena: e } = analizar('G90 G00 X40 Z0\nG01 Z-20 F0.2\nG02 X50 Z-25 I5 K0');
    const arco = e.tramos.find((t) => t.tipo === 'arco')!;
    const c = encajar(arco.caja, W, H, 60);
    const a = arco.puntos[0]!;
    const b = arco.puntos[arco.puntos.length - 1]!;
    const medio = arco.puntos[Math.floor(arco.puntos.length / 2)]!;
    const pCuerda = aPantalla(c, W, H, (a.h + b.h) / 2, (a.v + b.v) / 2);
    const pArco = aPantalla(c, W, H, medio.h, medio.v);
    // La flecha del arco es de más de 12 px en esta cámara: el centro de la cuerda queda lejos del arco.
    expect(Math.hypot(pCuerda.x - pArco.x, pCuerda.y - pArco.y)).toBeGreaterThan(20);
    expect(tramoMasCercano(e, c, W, H, pArco.x + 2, pArco.y + 2)?.tipo).toBe('arco');
    expect(tramoMasCercano(e, c, W, H, pCuerda.x, pCuerda.y)).toBeNull();
  });

  it('con el ratón vale 12 px y con el dedo o el lápiz 24 px', () => {
    expect(toleranciaPuntero('mouse')).toBe(12);
    expect(toleranciaPuntero('touch')).toBe(24);
    expect(toleranciaPuntero('pen')).toBe(24);
    expect(toleranciaPuntero('')).toBe(12);
    const y = centro.y + 18;
    expect(tramoMasCercano(escena, cam, W, H, centro.x, y, toleranciaPuntero('mouse'))).toBeNull();
    expect(tramoMasCercano(escena, cam, W, H, centro.x, y, toleranciaPuntero('touch'))?.tipo).toBe('lineal');
  });

  it('en un cruce gana el más cercano', () => {
    const { escena: e } = analizar('G90 G00 X40 Z0\nG01 Z-20 F0.2\nG01 X60');
    const c = encajar(e.caja, W, H, 30);
    const lineales = e.tramos.filter((t) => t.tipo === 'lineal');
    const p = lineales[1]!.puntos[1]!;
    const s = aPantalla(c, W, H, p.h, p.v);
    // Algo más cerca del segundo tramo (el que acaba ahí) que del primero.
    expect(tramoMasCercano(e, c, W, H, s.x, s.y)?.indiceBloque).toBe(lineales[1]!.indiceBloque);
  });
});

describe('bloquesResaltados', () => {
  const fuente = 'G90 G00 X40 Z0\n; nota\nG01 Z-20 F0.2\n\nG01 X60';
  const { programa } = analizar(fuente);

  it('un diagnóstico resalta su bloque, aunque ese bloque no genere tramos (el visor no falla)', () => {
    const d = { indiceBloque: 0, rango: { linea: 1, colIni: 0, colFin: 3 } } as unknown as Diagnostico;
    expect([...bloquesResaltados({ diagnostico: d }, programa)]).toEqual([0]);
    const { escena } = analizar('G90 G17\nG04 P1');
    expect(tramosDeBloques(escena, new Set([0, 1]))).toEqual([]);
    expect(cajaDeTramos([])).toBeNull();
  });

  it('un diagnóstico con un índice que ya no existe se descarta', () => {
    const d = { indiceBloque: 99, rango: { linea: 1, colIni: 0, colFin: 3 } } as unknown as Diagnostico;
    expect(bloquesResaltados({ diagnostico: d }, programa).size).toBe(0);
  });

  it('el cursor en una línea resalta el bloque de esa línea', () => {
    const i = programa.bloques.find((b) => b.linea === 3)!.indice;
    expect([...bloquesResaltados({ lineaCursor: 3 }, programa)]).toEqual([i]);
  });

  it('una línea de comentario, vacía o fuera del programa no resalta nada', () => {
    expect(bloquesResaltados({ lineaCursor: 2 }, programa).size).toBe(0);
    expect(bloquesResaltados({ lineaCursor: 4 }, programa).size).toBe(0);
    expect(bloquesResaltados({ lineaCursor: 0 }, programa).size).toBe(0);
    expect(bloquesResaltados({ lineaCursor: 999 }, programa).size).toBe(0);
    expect(bloquesResaltados({}, programa).size).toBe(0);
    expect(bloqueDeLinea(programa, 2)).toBeNull();
  });
});

describe('ciclos y subrutinas', () => {
  it('un ciclo resalta todos los tramos que genera', () => {
    const fuente = ['G90 G71 G95 G40', 'G54', 'T1 D1', 'G96 S180 M03', 'G00 X54 Z2', 'G00 Z0', 'G01 X0 F0.15', 'G00 Z2', 'X48',
      'G81 X30 Z0 Q30 R-25 C2 L0.5 M0.2 F0.25', 'G00 X100 Z100', 'M30'].join('\n');
    const { programa, escena, traza } = analizar(fuente);
    const linea = 10;
    const conjunto = bloquesResaltados({ lineaCursor: linea }, programa);
    const [b] = [...conjunto];
    expect(programa.bloques[b!]!.texto).toContain('G81');
    const esperados = traza.pasos.filter((p) => p.indiceBloque === b).reduce((n, p) => n + p.segmentos.length, 0);
    expect(esperados).toBeGreaterThan(5);
    const tramos = tramosDeBloques(escena, conjunto);
    expect(tramos.length).toBe(esperados);
    expect(tramos.every((t) => t.indiceBloque === b)).toBe(true);
  });

  it('el cuerpo de una subrutina ejecutado varias veces resalta todas sus ejecuciones', () => {
    const fuente = ['G00 X0 Z0', '(CALL 1)', '(CALL 1)', 'M30', '(SUB 1)', 'G01 X20 Z-5 F100', '(RET)'].join('\n');
    const { programa, escena } = analizar(fuente);
    const conjunto = bloquesResaltados({ lineaCursor: 6 }, programa);
    const tramos = tramosDeBloques(escena, conjunto);
    expect(tramos).toHaveLength(2);
    expect(new Set(tramos.map((t) => t.indicePaso)).size).toBe(2);
  });
});

describe('teclado y vista', () => {
  const { escena, programa } = analizar('G90 G00 X40 Z0\nG01 Z-20 F0.2\nG01 X60\nG01 Z-40');

  it('siguienteTramo recorre en orden de ejecución, salta los del mismo bloque y se queda en los extremos', () => {
    const n = escena.tramos.length;
    const primero = siguienteTramo(escena, -1, 1, null);
    expect(primero).toBe(0);
    const ultimo = siguienteTramo(escena, n, -1, null);
    expect(ultimo).toBe(n - 1);
    let i = primero;
    const vistos = new Set<number>();
    for (let k = 0; k < n + 2; k++) { vistos.add(escena.tramos[i]!.indiceBloque); i = siguienteTramo(escena, i, 1, null); }
    expect(i).toBe(ultimo);
    expect(vistos.size).toBe(new Set(escena.tramos.map((t) => t.indiceBloque)).size);
    expect(siguienteTramo(escena, 0, -1, null)).toBe(0);
  });

  it('siguienteTramo respeta el paso hasta el que se dibuja', () => {
    const limite = escena.tramos[1]!.indicePaso;
    const i = siguienteTramo(escena, -1, 1, limite);
    expect(siguienteTramo(escena, i, 1, limite)).toBeLessThanOrEqual(1);
    const vacia = construirEscena({ pasos: [], completa: true }, undefined, 'diametro');
    expect(siguienteTramo(vacia, -1, 1, null)).toBe(-1);
  });

  it('el anuncio dice la línea y el bloque', () => {
    const b = programa.bloques.find((x) => x.linea === 2)!;
    expect(textoAnuncio(b)).toBe('Línea 2: G01 Z-20 F0.2');
    const c = analizar('G00   X10 ; salida\nG01 X5 F0.2').programa.bloques[0]!;
    expect(textoAnuncio(c)).toBe('Línea 1: G00 X10');
  });

  it('encajar solo cuando los tramos no se ven; nunca acerca más de lo que está', () => {
    const t = escena.tramos.find((x) => x.tipo === 'lineal')!;
    const caja = cajaDeTramos([t])!;
    const dentro = encajar(escena.caja, W, H, 30);
    expect(estaVisible(caja, dentro, W, H)).toBe(true);
    expect(camaraParaMostrar(dentro, caja, W, H)).toBeNull();
    const lejos: Camara = { escala: dentro.escala * 4, origenH: 500, origenV: 500 };
    expect(estaVisible(caja, lejos, W, H)).toBe(false);
    const nueva = camaraParaMostrar(lejos, caja, W, H)!;
    expect(nueva).not.toBeNull();
    expect(estaVisible(caja, nueva, W, H)).toBe(true);
    expect(nueva.escala).toBeLessThanOrEqual(lejos.escala);
  });

  it('primerDiagnosticoDeBloque elige el más grave y, a igual gravedad, el primero por línea', () => {
    const d = (gravedad: string, linea: number, bloque: number) => ({ gravedad, indiceBloque: bloque, rango: { linea, colIni: 0, colFin: 1 } }) as unknown as Diagnostico;
    const ds = [d('consejo', 3, 2), d('aviso', 3, 2), d('error', 9, 2), d('error', 4, 2), d('error', 1, 7)];
    expect(primerDiagnosticoDeBloque(ds, 2)).toBe(3);
    expect(primerDiagnosticoDeBloque(ds, 5)).toBeNull();
  });
});
