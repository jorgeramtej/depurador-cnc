import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { depurar, type OpcionesDepurar } from '../../src/validador/depurar';
import type { Diagnostico } from '../../src/validador/regla';
import type { IdDialecto } from '../../src/nucleo/tipos';

/**
 * Programas sintéticos del 8055T (tests/programas/fagor-8055t) y ejemplos de la aplicación (src/ejemplos).
 * Cada `X.nc` puede llevar `X.contexto.json` (bruto, herramientas, config) y lleva `X.esperado.json` con la lista
 * `[{ "codigo": "E010", "linea": 7 }, …]`. La comparación va en los dos sentidos: ningún error ni aviso puede faltar
 * ni sobrar; los consejos solo se comprueban si el esperado los lista.
 */
const CARPETA = join(import.meta.dirname, 'fagor-8055t');
const CARPETA_EJEMPLOS = join(import.meta.dirname, '..', '..', 'src', 'ejemplos', 'fagor-8055t');
/** Ejemplo con fallos puestos a propósito: se comprueba aparte que sí da errores. */
const EJEMPLO_CON_FALLOS = 'programa-con-fallos.nc';

interface Esperado { codigo: string; linea: number }
type Contexto = Pick<OpcionesDepurar, 'bruto' | 'herramientas' | 'config'>;

const leerJson = <T>(ruta: string): T => JSON.parse(readFileSync(ruta, 'utf8')) as T;
const clave = (c: string, l: number) => `${c}@${l}`;
const ordenar = (xs: string[]) => [...xs].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));

function depurarArchivo(ruta: string, dialecto: IdDialecto = 'fagor-8055t') {
  const ctxRuta = ruta.replace(/\.nc$/, '.contexto.json');
  const contexto = existsSync(ctxRuta) ? leerJson<Contexto>(ctxRuta) : {};
  return depurar(readFileSync(ruta, 'utf8'), dialecto, contexto);
}

const programas = readdirSync(CARPETA).filter((f) => f.endsWith('.nc')).sort();
const ejemplos = readdirSync(CARPETA_EJEMPLOS).filter((f) => f.endsWith('.nc')).sort();

describe('programas sintéticos del 8055T', () => {
  it('hay al menos 12 programas, 4 correctos y 8 con un fallo, todos con cabecera y esperado', () => {
    expect(programas.length).toBeGreaterThanOrEqual(12);
    expect(programas.filter((p) => p.includes('-correcto-')).length).toBeGreaterThanOrEqual(4);
    expect(programas.filter((p) => p.includes('-falla-')).length).toBeGreaterThanOrEqual(8);
    for (const p of programas) {
      const texto = readFileSync(join(CARPETA, p), 'utf8');
      expect(texto.startsWith('; SINTÉTICO'), `${p}: primera línea «; SINTÉTICO»`).toBe(true);
      expect(texto.split(/\r?\n/)[1]?.startsWith('; '), `${p}: segunda línea con lo que prueba`).toBe(true);
      expect(existsSync(join(CARPETA, p.replace(/\.nc$/, '.esperado.json'))), `${p}: falta el esperado`).toBe(true);
    }
  });

  for (const p of programas) {
    it(`${p}: los diagnósticos coinciden con el esperado, en los dos sentidos`, () => {
      const esperado = leerJson<Esperado[]>(join(CARPETA, p.replace(/\.nc$/, '.esperado.json')));
      const { diagnosticos } = depurarArchivo(join(CARPETA, p));
      const consejosListados = new Set(esperado.map((e) => e.codigo));
      const obtenido = diagnosticos
        .filter((d) => d.gravedad !== 'consejo' || consejosListados.has(d.codigo))
        .map((d) => clave(d.codigo, d.rango.linea));
      expect(ordenar(obtenido)).toEqual(ordenar(esperado.map((e) => clave(e.codigo, e.linea))));
    });
  }

  it('los programas correctos no dan ningún error', () => {
    for (const p of programas.filter((f) => f.includes('-correcto-'))) {
      const { diagnosticos } = depurarArchivo(join(CARPETA, p));
      expect(diagnosticos.filter((d) => d.gravedad === 'error').map((d) => `${p}: ${d.codigo}`)).toEqual([]);
    }
  });

  it('los programas con fallo dan al menos un error o aviso', () => {
    for (const p of programas.filter((f) => f.includes('-falla-'))) {
      const { diagnosticos } = depurarArchivo(join(CARPETA, p));
      expect(diagnosticos.some((d) => d.gravedad !== 'consejo'), p).toBe(true);
    }
  });

  it('el programa 13 usa finales de línea CRLF (ejercita ese camino del analizador)', () => {
    const texto = readFileSync(join(CARPETA, '13-correcto-subrutina-crlf.nc'), 'utf8');
    expect(texto).toContain('\r\n');
  });
});

describe('ejemplos de src/ejemplos/fagor-8055t', () => {
  for (const e of ejemplos.filter((f) => f !== EJEMPLO_CON_FALLOS)) {
    it(`${e}: cero errores`, () => {
      const { diagnosticos } = depurarArchivo(join(CARPETA_EJEMPLOS, e));
      expect(diagnosticos.filter((d) => d.gravedad === 'error').map((d) => `${d.codigo}@${d.rango.linea}`)).toEqual([]);
    });
  }

  it(`${EJEMPLO_CON_FALLOS}: tiene fallos a propósito, así que da errores`, () => {
    const { diagnosticos } = depurarArchivo(join(CARPETA_EJEMPLOS, EJEMPLO_CON_FALLOS));
    expect(diagnosticos.some((d) => d.gravedad === 'error')).toBe(true);
  });
});

/** Programas sintéticos del 8055M (fresa) y ejemplos de src/ejemplos/fagor-8055m: mismo formato y comparación. */
const CARPETA_M = join(import.meta.dirname, 'fagor-8055m');
const CARPETA_EJEMPLOS_M = join(import.meta.dirname, '..', '..', 'src', 'ejemplos', 'fagor-8055m');
const programasM = readdirSync(CARPETA_M).filter((f) => f.endsWith('.nc')).sort();
const ejemplosM = readdirSync(CARPETA_EJEMPLOS_M).filter((f) => f.endsWith('.nc')).sort();

describe('programas sintéticos del 8055M', () => {
  it('hay al menos 10 programas, todos con cabecera y esperado', () => {
    expect(programasM.length).toBeGreaterThanOrEqual(10);
    for (const p of programasM) {
      const texto = readFileSync(join(CARPETA_M, p), 'utf8');
      expect(texto.startsWith('; SINTÉTICO'), `${p}: primera línea «; SINTÉTICO»`).toBe(true);
      expect(texto.split(/\r?\n/)[1]?.startsWith('; '), `${p}: segunda línea con lo que prueba`).toBe(true);
      expect(existsSync(join(CARPETA_M, p.replace(/\.nc$/, '.esperado.json'))), `${p}: falta el esperado`).toBe(true);
    }
  });

  for (const p of programasM) {
    it(`${p}: los diagnósticos coinciden con el esperado, en los dos sentidos`, () => {
      const esperado = leerJson<Esperado[]>(join(CARPETA_M, p.replace(/\.nc$/, '.esperado.json')));
      const { diagnosticos } = depurarArchivo(join(CARPETA_M, p), 'fagor-8055m');
      const consejosListados = new Set(esperado.map((e) => e.codigo));
      const obtenido = diagnosticos
        .filter((d) => d.gravedad !== 'consejo' || consejosListados.has(d.codigo))
        .map((d) => clave(d.codigo, d.rango.linea));
      expect(ordenar(obtenido)).toEqual(ordenar(esperado.map((e) => clave(e.codigo, e.linea))));
    });
  }
});

/** Lo que hace cada ciclo en la traza (no solo los diagnósticos): tramos por línea del programa, según el manual del 8055M. */
describe('comportamiento de los ciclos del 8055M según los programas sintéticos', () => {
  const pasosDe = (nombre: string) => {
    const { contexto } = depurarArchivo(join(CARPETA_M, nombre), 'fagor-8055m');
    return (linea: number) => contexto.traza.pasos.filter((p) => contexto.programa.bloques[p.indiceBloque]?.linea === linea);
  };
  const deCiclo = (pasos: ReturnType<ReturnType<typeof pasosDe>>) => pasos.flatMap((p) => p.segmentos).filter((x) => x.deCiclo !== undefined);

  it('N repite el ciclo N veces y N0 solo desplaza (pág. 145)', () => {
    const l = pasosDe('01-correcto-repeticion-n-n0.nc');
    expect(deCiclo(l(9)).filter((x) => x.tipo === 'lineal')).toHaveLength(1);
    expect(deCiclo(l(10)).filter((x) => x.tipo === 'lineal')).toHaveLength(3);
    expect(deCiclo(l(11))).toHaveLength(0);
  });

  it('G98 retrocede al plano de partida y G99 al de referencia (pág. 150)', () => {
    const l = pasosDe('05-correcto-g98-g99.nc');
    const zFinal = (n: number) => l(n).at(-1)!.segmentos.at(-1)!.hasta.z;
    expect([zFinal(9), zFinal(10), zFinal(11)]).toEqual([50, 2, 50]);
  });

  it('G83 baja en tres pasos con I-5 J3 y llega a Z-13 (pág. 164)', () => {
    const l = pasosDe('06-correcto-g83-pasos.nc');
    const baja = deCiclo(l(9)).filter((x) => x.tipo === 'lineal');
    expect(baja).toHaveLength(3);
    expect(Math.min(...baja.map((x) => x.hasta.z))).toBeCloseTo(-13, 6);
  });

  it('G86 retrocede en rápido y G89 en avance de trabajo (págs. 182 y 190)', () => {
    const l = pasosDe('08-correcto-g86-g89.nc');
    const ultimo = (n: number) => deCiclo(l(n)).at(-1)!;
    expect(ultimo(9).tipo).toBe('rapido');
    expect(ultimo(10).tipo).toBe('lineal');
  });

  it('G18 anula el ciclo activo (pág. 148) y el G01 siguiente no taladra', () => {
    const l = pasosDe('09-correcto-g18-anula-el-ciclo.nc');
    expect(l(10).at(-1)!.despues.ciclo).toBeNull();
    expect(deCiclo(l(11))).toHaveLength(0);
  });
});

describe('ejemplos de src/ejemplos/fagor-8055m', () => {
  it('hay al menos 4 ejemplos limpios y el de fallos', () => {
    expect(ejemplosM.filter((f) => f !== EJEMPLO_CON_FALLOS).length).toBeGreaterThanOrEqual(4);
    expect(ejemplosM).toContain(EJEMPLO_CON_FALLOS);
  });

  for (const e of ejemplosM.filter((f) => f !== EJEMPLO_CON_FALLOS)) {
    it(`${e}: cero errores y ningún aviso, salvo los pendientes de validar`, () => {
      const { diagnosticos } = depurarArchivo(join(CARPETA_EJEMPLOS_M, e), 'fagor-8055m');
      expect(diagnosticos.filter((d) => d.gravedad !== 'consejo' && !d.pendiente).map((d) => `${d.codigo}@${d.rango.linea}`)).toEqual([]);
    });
  }

  it(`${EJEMPLO_CON_FALLOS}: da los errores y avisos puestos a propósito`, () => {
    const { diagnosticos } = depurarArchivo(join(CARPETA_EJEMPLOS_M, EJEMPLO_CON_FALLOS), 'fagor-8055m');
    const codigos = new Set(diagnosticos.map((d) => d.codigo));
    for (const c of ['E010', 'E060', 'E113', 'E114', 'E115']) expect(codigos.has(c), c).toBe(true);
  });
});

/**
 * Programas sintéticos de los controles Haas (tests/programas/haas-torno y haas-fresa) y sus ejemplos de src/ejemplos.
 * Mismo formato y comparación que los de Fagor, con la cabecera en comentarios entre paréntesis: `(SINTETICO)` y
 * `(Prueba: …)`. Los programas «correctos» no dan errores.
 */
const HAAS: IdDialecto[] = ['haas-torno', 'haas-fresa'];
for (const id of HAAS) {
  const carpeta = join(import.meta.dirname, id);
  const carpetaEj = join(import.meta.dirname, '..', '..', 'src', 'ejemplos', id);
  const progs = readdirSync(carpeta).filter((f) => f.endsWith('.nc')).sort();
  const ejs = readdirSync(carpetaEj).filter((f) => f.endsWith('.nc')).sort();

  describe(`programas sintéticos de ${id}`, () => {
    it('hay al menos 10 programas, todos con cabecera y esperado', () => {
      expect(progs.length).toBeGreaterThanOrEqual(10);
      for (const p of progs) {
        const lineas = readFileSync(join(carpeta, p), 'utf8').split(/\r?\n/);
        expect(lineas[0], `${p}: primera línea «(SINTETICO)»`).toBe('(SINTETICO)');
        expect(lineas[1]?.startsWith('(Prueba: '), `${p}: segunda línea con lo que prueba`).toBe(true);
        expect(existsSync(join(carpeta, p.replace(/\.nc$/, '.esperado.json'))), `${p}: falta el esperado`).toBe(true);
      }
    });

    for (const p of progs) {
      it(`${p}: los diagnósticos coinciden con el esperado, en los dos sentidos`, () => {
        const esperado = leerJson<Esperado[]>(join(carpeta, p.replace(/\.nc$/, '.esperado.json')));
        const { diagnosticos } = depurarArchivo(join(carpeta, p), id);
        const consejosListados = new Set(esperado.map((e) => e.codigo));
        const obtenido = diagnosticos
          .filter((d) => d.gravedad !== 'consejo' || consejosListados.has(d.codigo))
          .map((d) => clave(d.codigo, d.rango.linea));
        expect(ordenar(obtenido)).toEqual(ordenar(esperado.map((e) => clave(e.codigo, e.linea))));
      });
    }

    it('los programas correctos no dan ningún error y los que fallan dan al menos un aviso o error', () => {
      for (const p of progs) {
        const { diagnosticos } = depurarArchivo(join(carpeta, p), id);
        if (p.includes('-correcto-')) expect(diagnosticos.filter((d) => d.gravedad === 'error').map((d) => `${p}: ${d.codigo}`)).toEqual([]);
        else if (p.includes('-falla-')) expect(diagnosticos.some((d) => d.gravedad !== 'consejo'), p).toBe(true);
      }
    });
  });

  describe(`ejemplos de src/ejemplos/${id}`, () => {
    it('hay al menos 4 ejemplos limpios y el de fallos', () => {
      expect(ejs.filter((f) => f !== EJEMPLO_CON_FALLOS).length).toBeGreaterThanOrEqual(4);
      expect(ejs).toContain(EJEMPLO_CON_FALLOS);
    });
    for (const e of ejs.filter((f) => f !== EJEMPLO_CON_FALLOS)) {
      it(`${e}: cero errores y ningún aviso, salvo los pendientes de validar`, () => {
        const { diagnosticos } = depurarArchivo(join(carpetaEj, e), id);
        expect(diagnosticos.filter((d) => d.gravedad !== 'consejo' && !d.pendiente).map((d) => `${d.codigo}@${d.rango.linea}`)).toEqual([]);
      });
    }
    it(`${EJEMPLO_CON_FALLOS}: da errores`, () => {
      const { diagnosticos } = depurarArchivo(join(carpetaEj, EJEMPLO_CON_FALLOS), id);
      expect(diagnosticos.some((d) => d.gravedad === 'error')).toBe(true);
    });
  });
}

/** Lo que hace cada programa Haas en la traza, escrito desde el manual antes de ejecutar. */
describe('comportamiento de los programas sintéticos de Haas', () => {
  const pasosDe = (id: IdDialecto, nombre: string) => {
    const { contexto } = depurarArchivo(join(import.meta.dirname, id, nombre), id);
    return (linea: number) => contexto.traza.pasos.filter((p) => contexto.programa.bloques[p.indiceBloque]?.linea === linea);
  };
  const segs = (pasos: ReturnType<ReturnType<typeof pasosDe>>) => pasos.flatMap((p) => p.segmentos);

  it('torno: U y W son incrementales, en X por diámetro (U4 = 2 mm de radio): de X26 Z-20 a X30 Z-25 (págs. 84 y 215)', () => {
    const l = pasosDe('haas-torno', '01-correcto-u-w-incrementales.nc');
    const fin = l(10).at(-1)!.segmentos.at(-1)!.hasta;
    expect([fin.x, fin.z]).toEqual([15, -25]);
  });

  it('torno: G71 deja U0.3 de margen (0.15 de radio), es a avance con G01 en P y vuelve al punto de partida (pág. 391)', () => {
    const l = pasosDe('haas-torno', '02-correcto-g71-pasadas.nc');
    const g71 = segs(l(8));
    expect(g71.every((x) => x.tipo !== 'rapido' || x.deCiclo === 'G71')).toBe(true);
    expect(g71.filter((x) => x.tipo === 'lineal').length).toBeGreaterThanOrEqual(2);
    expect(Math.min(...g71.map((x) => x.hasta.x))).toBeCloseTo(7.15, 6);
    expect(g71.at(-1)!.hasta).toMatchObject({ x: 16, z: 2 });
  });

  it('torno: G70 recorre el perfil de P a Q hasta X26 Z-35 y vuelve al punto de partida (pág. 390)', () => {
    const l = pasosDe('haas-torno', '03-correcto-g70-acabado.nc');
    const g70 = segs(l(15));
    expect(g70.some((x) => x.tipo === 'lineal' && x.hasta.x === 13 && x.hasta.z === -35)).toBe(true);
    expect(g70.at(-1)!.hasta).toMatchObject({ x: 16, z: 2 });
  });

  it('torno: G72 desbasta en la cara y termina en el punto de partida; el programa sigue después de Q (pág. 393)', () => {
    const l = pasosDe('haas-torno', '04-correcto-g72-cara.nc');
    expect(segs(l(8)).filter((x) => x.tipo === 'lineal').length).toBeGreaterThanOrEqual(2);
    expect(l(9)).toHaveLength(0);
  });

  it('torno: G98 es avance por minuto y G99 por vuelta (pág. 424)', () => {
    const l = pasosDe('haas-torno', '05-correcto-g98-g99-avance.nc');
    expect([l(9).at(-1)!.despues.tipoAvance, l(9).at(-1)!.despues.avance]).toEqual(['porMinuto', 200]);
    expect([l(12).at(-1)!.despues.tipoAvance, l(12).at(-1)!.despues.avance]).toEqual(['porVuelta', 0.2]);
  });

  it('torno: WHILE hace cuatro pasadas (diámetros 28, 26, 24 y 22) (pág. 340)', () => {
    const l = pasosDe('haas-torno', '06-correcto-macro-while.nc');
    expect(l(12)).toHaveLength(4);
    expect(l(11).map((p) => p.segmentos.at(-1)!.hasta.x)).toEqual([14, 13, 12, 11]);
  });

  it('torno: GOTO100 salta el bloque siguiente (pág. 337)', () => {
    const l = pasosDe('haas-torno', '07-correcto-goto.nc');
    expect(l(10)).toHaveLength(0);
    expect(l(11)).toHaveLength(1);
  });

  it('fresa: G98 vuelve al plano inicial (Z50) y G99 al plano R (Z2) (págs. 421-422)', () => {
    const l = pasosDe('haas-fresa', '01-correcto-g98-g99.nc');
    const z = (n: number) => l(n).at(-1)!.segmentos.at(-1)!.hasta.z;
    expect([z(8), z(9), z(10), z(11)]).toEqual([50, 50, 2, 2]);
  });

  it('fresa: G83 con Q5 baja hasta Z-16 en varios picoteos (pág. 414)', () => {
    const l = pasosDe('haas-fresa', '02-correcto-g83-q.nc');
    const baja = segs(l(8)).filter((x) => x.tipo === 'lineal');
    expect(baja.length).toBeGreaterThanOrEqual(3);
    expect(Math.min(...baja.map((x) => x.hasta.z))).toBeCloseTo(-16, 6);
  });

  it('fresa: G84 baja y sube en avance y termina en el plano R (pág. 416)', () => {
    const l = pasosDe('haas-fresa', '04-correcto-g84.nc');
    const s = segs(l(8)).filter((x) => x.deCiclo === 'G84');
    expect(Math.min(...s.map((x) => x.hasta.z))).toBeCloseTo(-12, 6);
    expect(s.filter((x) => x.tipo === 'lineal')).toHaveLength(2);
    expect(s.at(-1)!.hasta.z).toBe(5);
  });

  it('fresa: G00 cancela el ciclo fijo (pág. 463): los bloques siguientes no taladran', () => {
    const l = pasosDe('haas-fresa', '05-correcto-g00-cancela-el-ciclo.nc');
    expect(segs(l(8)).some((x) => x.deCiclo === 'G81')).toBe(true);
    expect(segs(l(9)).some((x) => x.deCiclo !== undefined)).toBe(false);
    expect(segs(l(10)).some((x) => x.deCiclo !== undefined)).toBe(false);
  });

  it('fresa: G91 suma a la posición y G90 la vuelve a fijar (pág. 419)', () => {
    const l = pasosDe('haas-fresa', '06-correcto-g91-incremental.nc');
    const fin = (n: number) => l(n).at(-1)!.segmentos.at(-1)!.hasta;
    expect([fin(10).x, fin(11).y, fin(12).x]).toEqual([40, 25, 20]);
  });
});

describe('dudas pendientes', () => {
  const dudas = new Set([...readFileSync(join(import.meta.dirname, '..', '..', 'docs', 'DUDAS.md'), 'utf8').matchAll(/^## (D-\d{3})\b/gm)].map((m) => m[1]!));
  const todos = [
    ...programas.map((p) => join(CARPETA, p)),
    ...ejemplos.map((e) => join(CARPETA_EJEMPLOS, e)),
  ];

  it('docs/DUDAS.md tiene entradas D-NNN', () => {
    expect(dudas.size).toBeGreaterThan(10);
  });

  it('cada diagnóstico pendiente y cada incidencia pendienteValidar tiene un idDuda que existe en docs/DUDAS.md', () => {
    let vistos = 0;
    let pendientes = 0;
    for (const ruta of todos) {
      const { contexto, diagnosticos } = depurarArchivo(ruta);
      for (const paso of contexto.traza.pasos) {
        for (const inc of paso.incidencias) {
          if (inc.tipo !== 'pendienteValidar') continue;
          vistos++;
          expect(inc.idDuda, `${ruta}: incidencia sin idDuda`).toBeDefined();
          expect(dudas.has(inc.idDuda!), `${ruta}: ${inc.idDuda} no está en DUDAS.md`).toBe(true);
        }
      }
      for (const d of diagnosticos.filter((x: Diagnostico) => x.pendiente)) {
        pendientes++;
        expect(d.idDuda, `${ruta}: diagnóstico pendiente ${d.codigo} sin idDuda`).toMatch(/^D-\d{3}$/);
        expect(dudas.has(d.idDuda!), `${ruta}: ${d.idDuda} no está en DUDAS.md`).toBe(true);
        expect(d.porque, `${ruta}: ${d.codigo} sin la frase de pendiente`).toContain('Comportamiento pendiente de validar en la máquina.');
      }
    }
    expect(vistos).toBeGreaterThan(0);
    expect(pendientes).toBeGreaterThan(0);
  });
});
