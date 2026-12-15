// Genera docs/REGLAS.md a partir del registro de reglas (src/validador/reglas).
// Los .mjs no pueden importar .ts directamente y el repositorio no tiene tsx ni
// vite-node: se usa el cargador de módulos de Vite (ya es dependencia de
// desarrollo) en modo SSR, sin servidor HTTP.
import { writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const servidor = await createServer({
  root: raiz,
  configFile: false,
  logLevel: 'error',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
});
try {
  const { generarCatalogo } = await servidor.ssrLoadModule('/src/validador/catalogo.ts');
  const { REGLAS } = await servidor.ssrLoadModule('/src/validador/reglas/index.ts');
  writeFileSync(join(raiz, 'docs', 'REGLAS.md'), generarCatalogo(REGLAS), 'utf8');
  console.log('docs/REGLAS.md generado.');
} finally {
  await servidor.close();
}
