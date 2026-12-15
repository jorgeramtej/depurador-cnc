import { runInNewContext } from 'node:vm';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { codigoServiceWorker } from '../herramientas/plugin-sin-conexion';

const AMBITO = 'https://ejemplo.test/depurador/';
const FICHEROS = [{ url: 'assets/a.js', integridad: 'sha256-A' }, { url: 'index.html', integridad: 'sha256-B' }];

/** Ejecuta el service worker generado con un almacén de cachés de mentira. */
function arrancar(previas: string[] = []) {
  const almacen = new Map<string, Map<string, string>>(previas.map((k) => [k, new Map()]));
  const oyentes: Record<string, (e: unknown) => void> = {};
  const red = vi.fn(async () => 'RED');
  const caches = {
    open: async (k: string) => {
      const c = almacen.get(k) ?? new Map<string, string>(); almacen.set(k, c);
      return { addAll: async (rs: { url: string }[]) => { for (const r of rs) c.set(new URL(r.url, AMBITO).href, `CACHE ${r.url}`); }, match: async (u: string) => c.get(u) };
    },
    keys: async () => [...almacen.keys()], delete: async (k: string) => almacen.delete(k),
  };
  class Request { constructor(public url: string, public opciones: unknown) {} }
  runInNewContext(codigoServiceWorker(FICHEROS), { self: { registration: { scope: AMBITO }, clients: { claim: async () => undefined }, addEventListener: (t: string, f: (e: unknown) => void) => { oyentes[t] = f; } }, caches, Request, URL, fetch: red });
  const lanzar = async (tipo: string) => { let p: Promise<unknown> = Promise.resolve(); oyentes[tipo]!({ waitUntil: (x: Promise<unknown>) => { p = x; } }); await p; };
  const pedir = (url: string, method = 'GET') => { let r: Promise<unknown> | undefined; oyentes.fetch!({ request: { url, method }, respondWith: (x: Promise<unknown>) => { r = x; } }); return r; };
  return { almacen, lanzar, pedir, red };
}

describe('caché sin conexión', () => {
  it('sirve la portada y los ficheros de la caché, también con ? y #, sin usar la red', async () => {
    const sw = arrancar(); await sw.lanzar('install');
    expect(await sw.pedir(AMBITO)).toBe('CACHE index.html');
    expect(await sw.pedir(`${AMBITO}?x=1`)).toBe('CACHE index.html');
    expect(await sw.pedir(`${AMBITO}assets/a.js#z`)).toBe('CACHE assets/a.js');
    expect(sw.red).not.toHaveBeenCalled();
    expect(await sw.pedir(`${AMBITO}LICENCIAS.txt`)).toBe('RED');
  });
  it('no toca otros sitios ni otros métodos, ni borra las cachés de otras páginas del dominio', async () => {
    const ajena = 'otra-app v1'; const vieja = `depurador-cnc ${AMBITO} vieja`;
    const sw = arrancar([ajena, vieja]); await sw.lanzar('install'); await sw.lanzar('activate');
    expect(sw.pedir('https://ejemplo.test/otra/')).toBeUndefined();
    expect(sw.pedir(AMBITO, 'POST')).toBeUndefined();
    expect([...sw.almacen.keys()]).toContain(ajena);
    expect([...sw.almacen.keys()]).not.toContain(vieja);
  });
  it('la versión solo cambia si cambia el contenido', () => {
    expect(codigoServiceWorker(FICHEROS)).toBe(codigoServiceWorker(FICHEROS));
    expect(codigoServiceWorker(FICHEROS)).not.toBe(codigoServiceWorker([{ url: 'index.html', integridad: 'sha256-C' }]));
  });
  it('el manifiesto usa rutas relativas: sirve en cualquier subcarpeta de GitHub Pages', () => {
    const m = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8')) as { lang: string; start_url: string; scope: string; icons: { src: string }[] };
    expect([m.lang, m.start_url, m.scope]).toEqual(['es-ES', './', './']);
    for (const i of m.icons) expect(readFileSync(`public/${i.src}`).length).toBeGreaterThan(0);
  });
});
