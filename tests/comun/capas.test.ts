import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

function ficheros(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const r = join(dir, n);
    return statSync(r).isDirectory() ? ficheros(r) : r.endsWith('.ts') ? [r] : [];
  });
}
const importaDe = (f: string, capa: string) =>
  [...readFileSync(f, 'utf8').matchAll(/from\s+'([^']+)'/g)].some((m) => new RegExp(`(^|/)${capa}(/|$)`).test(m[1]!));

const PUROS_UI = [
  'src/ui/visor2d/camara.ts', 'src/ui/visor2d/escena.ts', 'src/ui/visor2d/seleccion.ts',
  'src/ui/ejecucion/cursor.ts', 'src/ui/visor3d/escena3d.ts', 'src/ui/visor3d/vista.ts',
];

describe('capas de la arquitectura', () => {
  it('nucleo y dialectos no importan de validador ni de ui', () => {
    for (const f of [...ficheros('src/nucleo'), ...ficheros('src/dialectos')]) {
      expect(importaDe(f, 'validador'), f).toBe(false);
      expect(importaDe(f, 'ui'), f).toBe(false);
    }
  });
  it('validador no importa de ui', () => {
    for (const f of ficheros('src/validador')) expect(importaDe(f, 'ui'), f).toBe(false);
  });
  it('los módulos puros de ui no importan three ni usan el DOM', () => {
    for (const f of PUROS_UI) {
      const t = readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
      expect(/from\s+'three(\/[^']*)?'/.test(t), `${f} importa three`).toBe(false);
      expect(/\b(document|window)\b/.test(t), `${f} usa el DOM`).toBe(false);
    }
  });
  it('comun no importa de ningún otro módulo del proyecto', () => {
    for (const f of ficheros('src/comun')) expect([...readFileSync(f, 'utf8').matchAll(/from\s+'([^']+)'/g)], f).toEqual([]);
  });
});
