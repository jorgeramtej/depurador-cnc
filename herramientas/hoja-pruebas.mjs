// Hoja de pruebas de las dudas de docs/DUDAS.md: comprueba los programas con la herramienta y escribe los ficheros .nc,
// el HTML y, con Edge, el PDF. `--ver`: solo imprime lo que la herramienta hace con cada programa.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createServer } from 'vite';
import { PROGRAMAS } from '../docs/hoja-de-pruebas/programas.mjs';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const servidor = await createServer({ root: raiz, configFile: false, logLevel: 'error', appType: 'custom', server: { middlewareMode: true, hmr: false, watch: null } });
try {
  const { depurar } = await servidor.ssrLoadModule('/src/validador/depurar.ts');
  const n = (v) => Number(v.toFixed(3));
  if (process.argv.includes('--ver')) {
    const filtro = process.argv[process.argv.indexOf('--ver') + 1] ?? '';
    for (const [control, lista] of Object.entries(PROGRAMAS)) for (const [nombre, texto] of Object.entries(lista)) {
      if (!nombre.startsWith(filtro)) continue;
      const id = control === 'haas-macros' ? 'haas-fresa' : control;
      const torno = id === 'fagor-8055t' || id === 'haas-torno';
      const r = depurar(texto, id, torno ? {} : { herramientas: [{ numero: 1, diametro: 10 }] });
      console.log(`\n## ${nombre}`);
      for (const d of r.diagnosticos) console.log(`  ${d.gravedad} ${d.codigo} L${d.indiceBloque + 1} ${d.idDuda ?? ''} ${d.que.slice(0, 190)}`);
      const s = r.contexto.traza.pasos.flatMap((p) => p.segmentos).filter((x) => x.deCiclo);
      console.log('  ' + s.slice(0, 40).map((x) => `${x.tipo[0]}(${torno ? `X${n(x.hasta.x * 2)}` : `X${n(x.hasta.x)} Y${n(x.hasta.y)}`} Z${n(x.hasta.z)})${x.idsDuda?.length ? '?' : ''}`).join(' ') + (s.length > 40 ? ` … ${s.length}` : ''));
      if (control === 'haas-macros' || /rpt/.test(nombre)) console.log('  pasos: ' + r.contexto.traza.pasos.map((p) => p.indiceBloque + 1).join(' '));
    }
  } else {
    const { generar } = await import('../docs/hoja-de-pruebas/hoja.mjs');
    const r = generar({ raiz, PROGRAMAS, dudasMd: readFileSync(join(raiz, 'docs', 'DUDAS.md'), 'utf8'), writeFileSync, mkdirSync, rmSync, join });
    console.log(`Hoja generada: ${r.pruebas} pruebas para ${r.dudas} dudas abiertas.`);
    const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
    if (existsSync(edge)) execFileSync(edge, ['--headless', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${r.salida.replace(/html$/, 'pdf')}`, pathToFileURL(r.salida).href], { stdio: 'ignore' });
    else console.log('Sin Edge: abre el HTML e imprímelo en PDF.');
  }
} finally { await servidor.close(); }
