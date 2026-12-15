// Comprueba las licencias de las dependencias de producción (y sus
// dependencias transitivas). Sale con código 1 si alguna no está permitida.
// Con `--escribir` genera además public/LICENCIAS.txt: las licencias MIT obligan a acompañar el
// programa con su texto, también en la web publicada y en la copia para USB.
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const PERMITIDAS = ['MIT', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0', 'ISC', '0BSD'];
const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');

function leerJson(ruta) {
  return JSON.parse(readFileSync(ruta, 'utf8'));
}

// Busca el paquete subiendo por los node_modules, como hace Node.
function localizar(nombre, desde) {
  let dir = desde;
  for (;;) {
    const candidato = join(dir, 'node_modules', nombre, 'package.json');
    if (existsSync(candidato)) return candidato;
    const padre = dirname(dir);
    if (padre === dir) return null;
    dir = padre;
  }
}

// Devuelve la lista de licencias declaradas, o [] si no hay ninguna.
function licenciasDe(pkg) {
  const crudas = [];
  if (typeof pkg.license === 'string') crudas.push(pkg.license);
  else if (pkg.license && typeof pkg.license.type === 'string') crudas.push(pkg.license.type);
  if (Array.isArray(pkg.licenses)) {
    for (const l of pkg.licenses) crudas.push(typeof l === 'string' ? l : l?.type);
  } else if (pkg.licenses && typeof pkg.licenses.type === 'string') {
    crudas.push(pkg.licenses.type);
  }
  return crudas.filter((l) => typeof l === 'string' && l.trim() !== '');
}

// Una expresión SPDX con OR se acepta si alguna alternativa es permitida;
// con AND hacen falta todas.
function expresionPermitida(expr) {
  const alternativas = expr
    .replace(/[()]/g, ' ')
    .split(/\s+OR\s+/i)
    .map((a) => a.trim())
    .filter(Boolean);
  return alternativas.some((alt) =>
    alt.split(/\s+AND\s+/i).every((id) => PERMITIDAS.includes(id.trim())),
  );
}

function esPermitida(licencias) {
  // Formato antiguo `licenses`: array de alternativas (equivale a OR).
  return licencias.some(expresionPermitida);
}

const paquetes = new Map(); // "nombre@version" -> { nombre, version, licencias }
const raizPkg = leerJson(join(raiz, 'package.json'));
const pendientes = Object.keys(raizPkg.dependencies ?? {}).map((n) => ({ nombre: n, desde: raiz }));
const noEncontrados = [];

while (pendientes.length > 0) {
  const { nombre, desde } = pendientes.pop();
  const ruta = localizar(nombre, desde);
  if (!ruta) {
    noEncontrados.push(nombre);
    continue;
  }
  const pkg = leerJson(ruta);
  const clave = `${pkg.name}@${pkg.version}`;
  if (paquetes.has(clave)) continue;
  paquetes.set(clave, { nombre: pkg.name, version: pkg.version, licencias: licenciasDe(pkg), carpeta: dirname(ruta) });
  const dirPkg = dirname(dirname(ruta));
  for (const dep of Object.keys(pkg.dependencies ?? {})) {
    pendientes.push({ nombre: dep, desde: dirPkg });
  }
  for (const dep of Object.keys(pkg.optionalDependencies ?? {})) {
    if (localizar(dep, dirPkg)) pendientes.push({ nombre: dep, desde: dirPkg });
  }
}

const filas = [...paquetes.values()].sort((a, b) => a.nombre.localeCompare(b.nombre));
const ancho = Math.max(7, ...filas.map((f) => `${f.nombre}@${f.version}`.length));
console.log(`${'Paquete'.padEnd(ancho)}  Licencia                Estado`);
console.log(`${'-'.repeat(ancho)}  ----------------------  ------`);

const fallos = [];
for (const f of filas) {
  const texto = f.licencias.length ? f.licencias.join(' | ') : '(desconocida)';
  const ok = f.licencias.length > 0 && esPermitida(f.licencias);
  if (!ok) fallos.push({ ...f, texto });
  console.log(`${`${f.nombre}@${f.version}`.padEnd(ancho)}  ${texto.padEnd(22)}  ${ok ? 'OK' : 'NO PERMITIDA'}`);
}

for (const n of noEncontrados) {
  console.error(`Aviso: no se ha encontrado «${n}» en node_modules (¿falta ejecutar npm install?).`);
}

if (fallos.length > 0 || noEncontrados.length > 0) {
  for (const f of fallos) {
    console.error(
      f.licencias.length
        ? `Licencia no permitida: ${f.nombre}@${f.version} usa «${f.texto}».`
        : `Licencia desconocida o ausente: ${f.nombre}@${f.version}.`,
    );
  }
  console.error(`Permitidas: ${PERMITIDAS.join(', ')}.`);
  process.exit(1);
}
console.log(`\n${filas.length} paquetes de producción revisados: todas las licencias son permitidas.`);

if (process.argv.includes('--escribir')) {
  const partes = filas.map((f) => {
    const fichero = readdirSync(f.carpeta).find((n) => /^licen[cs]e(\.(md|txt))?$/i.test(n));
    if (!fichero) { console.error(`${f.nombre} no trae el texto de su licencia: añádelo a mano.`); process.exit(1); }
    return `${f.nombre} ${f.version} (${f.licencias.join(' | ')})\n\n${readFileSync(join(f.carpeta, fichero), 'utf8').replace(/\r\n/g, '\n').trim()}\n`;
  });
  const propia = readFileSync(join(raiz, 'LICENSE'), 'utf8').replace(/\r\n/g, '\n').trim();
  writeFileSync(join(raiz, 'public', 'LICENCIAS.txt'), `Depurador CNC\n\n${propia}\n\n${'='.repeat(72)}\n\nDepurador CNC incluye estos componentes de terceros, con sus licencias.\n\n${partes.join(`\n${'-'.repeat(72)}\n\n`)}`, 'utf8');
  console.log('public/LICENCIAS.txt generado.');
}
