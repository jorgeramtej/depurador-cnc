// Complementos de Vite propios: la caché sin conexión de la web y los retoques de la copia para USB.
import { createHash } from 'node:crypto';
import { copyFileSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin } from 'vite';

export interface FicheroCache { url: string; integridad: string }

/** Código del service worker. El nombre de la caché sale del contenido: si nada cambia, no hay versión nueva. */
export function codigoServiceWorker(ficheros: FicheroCache[]): string {
  const version = createHash('sha256').update(JSON.stringify(ficheros)).digest('hex').slice(0, 12);
  return `// Generado al compilar: no lo edites.
const FICHEROS = ${JSON.stringify(ficheros, null, 1)};
// El ámbito va en el nombre: varias páginas del mismo dominio comparten el almacén de cachés.
const PREFIJO = 'depurador-cnc ' + self.registration.scope + ' ';
const CACHE = PREFIJO + '${version}';
const INICIO = new URL('index.html', self.registration.scope).href;

// Todo o nada. Con la huella de cada fichero no se puede guardar una mezcla de dos versiones.
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FICHEROS.map((f) => new Request(f.url, { cache: 'reload', integrity: f.integridad })))));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((claves) => Promise.all(claves.filter((k) => k.startsWith(PREFIJO) && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  const url = request.url.split(/[?#]/)[0];
  const buscada = url === self.registration.scope ? INICIO : url;
  e.respondWith(caches.open(CACHE).then((c) => c.match(buscada)).then((r) => r ?? fetch(request)));
});
`;
}

function listar(carpeta: string): string[] {
  return readdirSync(carpeta, { recursive: true, withFileTypes: true })
    .filter((d) => d.isFile()).map((d) => relative(carpeta, join(d.parentPath, d.name)).split(sep).join('/')).sort();
}

/** Web: escribe sw.js con la lista de todo lo compilado y la huella de cada fichero. */
export function sinConexion(): Plugin {
  let salida = '';
  return {
    name: 'depurador-sin-conexion', apply: 'build',
    configResolved(c) { salida = join(c.root, c.build.outDir); },
    closeBundle() {
      const ficheros = listar(salida).filter((f) => f !== 'sw.js' && f !== 'LICENCIAS.txt')
        .map((url) => ({ url, integridad: `sha256-${createHash('sha256').update(readFileSync(join(salida, url))).digest('base64')}` }));
      writeFileSync(join(salida, 'sw.js'), codigoServiceWorker(ficheros), 'utf8');
    },
  };
}

/** USB: un solo fichero, sin manifiesto (no sirve con file://) y con el icono dentro. Solo lo acompañan las licencias. */
export function copiaUsb(): Plugin {
  let raiz = ''; let salida = '';
  return {
    name: 'depurador-usb', apply: 'build',
    configResolved(c) { raiz = c.root; salida = join(c.root, c.build.outDir); },
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html
        .replace(/^.*rel="(manifest|apple-touch-icon)".*\n/gm, '')
        .replace(/href="\/icono\.svg"/, () => `href="data:image/svg+xml;base64,${readFileSync(join(raiz, 'public', 'icono.svg')).toString('base64')}"`),
    },
    closeBundle() { copyFileSync(join(raiz, 'public', 'LICENCIAS.txt'), join(salida, 'LICENCIAS.txt')); },
  };
}
