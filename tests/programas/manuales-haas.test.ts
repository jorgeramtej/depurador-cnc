import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { depurar } from '../../src/validador/depurar';
import type { IdDialecto } from '../../src/nucleo/tipos';

/**
 * Programas de ejemplo COMPLETOS de los manuales de Haas, extraídos tal cual (sin retocar el contenido) a
 * `tests/programas/manuales-haas/{torno,fresa}`. El nombre de cada archivo lleva la página del PDF donde empieza
 * el programa (`pagNNN-Onnnnn.nc`). Son programas que el fabricante da por correctos: no pueden dar ningún
 * diagnóstico de gravedad `error`. Si uno lo da, el fallo está en la herramienta, no en el programa.
 * Son textos del fabricante: pueden faltar en una copia publicada del repositorio, y entonces no se prueban.
 */
const CARPETA = join(import.meta.dirname, 'manuales-haas');
const GRUPOS: { carpeta: string; dialecto: IdDialecto; manual: string; minimo: number }[] = [
  { carpeta: 'torno', dialecto: 'haas-torno', manual: 'HAAS-TORNO, capítulo 10', minimo: 10 },
  { carpeta: 'fresa', dialecto: 'haas-fresa', manual: 'HAAS-FRESA', minimo: 5 },
];

for (const g of GRUPOS) {
  const hay = existsSync(join(CARPETA, g.carpeta));
  const archivos = (hay ? readdirSync(join(CARPETA, g.carpeta)) : []).filter((f) => f.endsWith('.nc')).sort();
  describe.skipIf(!hay)(`programas de ejemplo del manual (${g.manual}) sin errores`, () => {
    it(`hay al menos ${g.minimo} programas, cada uno con su página en el nombre`, () => {
      expect(archivos.length).toBeGreaterThanOrEqual(g.minimo);
      for (const f of archivos) expect(f, 'el nombre lleva la página y el número de programa').toMatch(/^pag\d{2,3}-O\d+\.nc$/);
    });
    for (const f of archivos) {
      it(`${f}: ningún diagnóstico de gravedad error`, () => {
        const texto = readFileSync(join(CARPETA, g.carpeta, f), 'utf8');
        expect(texto.includes('\r')).toBe(false);
        const errores = depurar(texto, g.dialecto).diagnosticos.filter((d) => d.gravedad === 'error');
        expect(errores.map((d) => `${d.codigo} línea ${d.rango.linea}: ${d.que}`)).toEqual([]);
      });
    }
  });
}
