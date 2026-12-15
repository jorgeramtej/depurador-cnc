# Depurador CNC

Página web para que el alumnado de fabricación mecánica entienda los fallos de sus programas CNC. Se pega o se abre un programa y la herramienta dice en qué bloque está cada fallo, qué pasa, por qué y cómo corregirlo. También dibuja la trayectoria en 2D y en 3D, y la pieza que va quedando según avanza el programa.

| Control | Máquina | Ciclos que dibuja |
|---|---|---|
| Fagor 8055T | Torno | G66, G68, G69 y G81 a G89 |
| Fagor 8055M | Fresadora | G69, G81 a G89 |
| Haas | Torno | G70 a G72, G74 a G76, G81 a G83, G90, G92 y G94 |
| Haas | Fresadora | G12, G13, G73, G81 a G86 y G89 |

Todo ocurre en el navegador: no hay servidor, ni cuentas, ni se envía ningún programa a ninguna parte.

> **Es una ayuda para aprender, no una garantía.** No conoce los amarres, las herramientas reales ni los parámetros de cada máquina. Todo programa se simula en el control antes de mecanizar. Cuando el manual no deja claro un comportamiento, la herramienta lo avisa con la frase «Comportamiento pendiente de validar en la máquina.».

## Usarla

- **En la web:** abre la dirección de la página. Tras la primera visita sale «Ya puedes usar el depurador sin conexión en este equipo», y desde entonces funciona sin internet en ese navegador.
- **Instalada:** en Edge o Chrome, el icono de instalar de la barra de direcciones la deja como una aplicación más.
- **Desde un USB:** copia `index.html` y `LICENCIAS.txt` (ver más abajo) y abre `index.html` con doble clic. No necesita internet ni instalar nada.

El programa y los ajustes se guardan en el navegador de cada equipo. En un ordenador compartido, el siguiente alumno verá el último programa: guarda el tuyo con «Guardar».

Cuando se publica una versión nueva, sale un aviso. Entra al cerrar todas las páginas del depurador y volver a abrirlo; recargar no basta.

### Ver la pieza mecanizada

Rellena el bruto y las herramientas en «Máquina y herramientas», y activa «Material» en la vista. Los ejemplos ya traen los suyos. Si a una herramienta le falta un dato (el tipo en el torno, el diámetro de la broca o de la fresa, o la anchura de la de ranurar), lo que corta no se quita y la página lo dice.

Es una aproximación: la punta de torno no tiene radio, y las brocas y fresas tienen el fondo plano. Sirve para ver la forma, no para medir.

## Prepararla en Windows 11

Solo hace falta para modificarla, publicarla o preparar el USB.

1. Instala [Node.js](https://nodejs.org/es) (versión LTS) y [Git](https://git-scm.com/download/win). Cierra y vuelve a abrir PowerShell.
2. Entra en la carpeta del proyecto e instala las dependencias:

   ```powershell
   npm install
   ```

   Si PowerShell dice que la ejecución de scripts está deshabilitada, escribe `npm.cmd` en lugar de `npm` en todas las órdenes.

| Orden | Para qué |
|---|---|
| `npm run dev` | Abrirla en tu ordenador mientras la cambias. Sale una dirección como `http://localhost:5173` |
| `npm test` | Pasar los tests. Hazlo siempre antes de publicar |
| `npm run build` | Compilar la web en `dist` |
| `npm run preview` | Ver la web compilada |
| `npm run build:usb` | Preparar la copia para USB en `dist-usb` |
| `npm run licencias` | Comprobar que las dependencias tienen licencia permisiva |
| `npm run reglas` | Regenerar `docs/REGLAS.md`, el catálogo de diagnósticos |

## Preparar el USB

```powershell
npm run build:usb
```

Copia al USB los dos ficheros de `dist-usb`. Si cambias el nombre de `index.html`, sigue funcionando.

## Publicarla en GitHub Pages

### Antes de la primera vez

- **Los manuales no se publican.** Los PDF de Fagor y Haas, su texto y los programas copiados de ellos tienen derechos de autor. Este repositorio no los lleva; si los tienes en tu ordenador, déjalos fuera de Git. Los tests que los usan se saltan si no están.
- **Tu correo.** Cada commit lleva el correo configurado en Git, y en un repositorio público lo ve cualquiera. En GitHub, en *Settings → Emails*, activa *Keep my email addresses private* y copia la dirección que termina en `@users.noreply.github.com`. Después:

  ```powershell
  git config user.email "TU-DIRECCION@users.noreply.github.com"
  ```

  Solo afecta a los commits nuevos.

### Crear el repositorio

1. En GitHub, crea un repositorio **público** y **vacío** (sin README ni licencia), por ejemplo `depurador-cnc`. Con una cuenta gratuita, Pages solo funciona en repositorios públicos.
2. En ese repositorio, ve a *Settings → Pages* y en *Source* elige **GitHub Actions**.
3. Desde la carpeta del proyecto, cambiando `TU-USUARIO`:

   ```powershell
   git remote add origin https://github.com/TU-USUARIO/depurador-cnc.git
   ```

   ```powershell
   git push -u origin main
   ```

4. En la pestaña *Actions* verás «Publicar en GitHub Pages». Cuando termine, la web estará en `https://TU-USUARIO.github.io/depurador-cnc/`.

### Publicar un cambio

```powershell
npm test
```

```powershell
git add -A
```

```powershell
git commit -m "Qué ha cambiado"
```

```powershell
git push
```

GitHub repite los tests y, si alguno falla, deja la web como estaba.

## Añadir un código a una tabla

Cada control tiene su carpeta en `src/dialectos`, y los códigos G y M están en `codigos.json`. Por ejemplo, para que el torno 8055T reconozca una M de tu máquina, copia una entrada parecida y cambia los datos:

```json
{
  "codigo": "M50",
  "descripcion": "Cerrar el plato",
  "grupoModal": null,
  "modal": false,
  "tipos": ["torno"],
  "parametros": { "obligatorios": [], "opcionales": [] },
  "simulado": false,
  "referencia": { "manual": "8055T", "pagina": 288, "seccion": "Apartado del manual donde lo has leído" },
  "estado": "verificado",
  "notas": "Lo que deba saber quien lo revise."
}
```

- `simulado` es `false` si la herramienta lo reconoce pero no hace nada con él.
- `estado` es `pendiente` si el manual no lo deja claro. Entonces `notas` debe citar una entrada `D-NNN` de `docs/DUDAS.md`, y la herramienta solo dará avisos, nunca errores.

Después pasa `npm test`. Si añades un código a un control, fallará el test que cuenta los códigos de su tabla: comprueba que el número nuevo es el que esperas y cámbialo en `tests/dialectos`.

Los ciclos fijos y los códigos que mueven la herramienta necesitan además programación: no basta con la tabla.

## Resolver una duda

`docs/DUDAS.md` recoge lo que los manuales no aclaran. Para comprobarlo en el taller está la [hoja de pruebas](docs/hoja-de-pruebas/HOJA-DE-PRUEBAS.pdf), con programas preparados para simular en cada máquina.

Cuando tengas la respuesta:

1. En `docs/DUDAS.md`, escribe en «Resultado» qué hace la máquina, la fecha, el modelo y la versión de software.
2. Si la máquina hace lo mismo que la herramienta, quita la marca de duda de los datos: busca el número (por ejemplo `D-014`) en `src`.
3. Si hace otra cosa, hay que corregir antes el programa que lo simula.
4. Añade `— resuelta` al final del título de la duda y pasa `npm test`: avisa de las referencias que queden sueltas.
5. Regenera la hoja con `node herramientas/hoja-pruebas.mjs`. Si la duda sigue en una prueba, la orden se detiene y lo dice: quítala de `docs/hoja-de-pruebas/hoja.mjs`.

Un comportamiento visto en una máquina puede depender de sus parámetros. Anótalo como de esa máquina, no como norma del control.

## Cómo está organizado

| Carpeta | Contenido |
|---|---|
| `src/nucleo` | Lectura del programa y cálculo de la trayectoria |
| `src/dialectos` | Datos de cada control: códigos, ciclos y sintaxis |
| `src/material` | Cálculo de la pieza mecanizada |
| `src/validador` | Reglas de diagnóstico (`E001`, `E002`…) |
| `src/ui` | La página: editor, diagnósticos, vistas 2D y 3D |
| `src/ejemplos` | Programas de ejemplo |
| `tests` | Tests y programas de prueba |
| `docs` | Dudas, catálogo de reglas y hoja de pruebas |

## Licencia

El código es de Jorge Ramírez y se publica con la [licencia MIT](LICENSE): puedes usarlo, modificarlo y compartirlo, también en otros centros, siempre que conserves el aviso de autoría y el texto de la licencia. Se ofrece sin garantía. La licencia no cubre los manuales de Fagor y Haas, que son de sus propietarios.

## Licencias de terceros

| Componente | Licencia | Uso |
|---|---|---|
| CodeMirror 6, Lezer y sus dependencias | MIT | Editor |
| three.js | MIT | Vista 3D |
| Vite, Vitest, vite-plugin-singlefile, happy-dom, `@types/three` | MIT | Solo para desarrollar |
| TypeScript | Apache-2.0 | Solo para desarrollar |

Los textos completos de lo que se distribuye están en [public/LICENCIAS.txt](public/LICENCIAS.txt), que acompaña a la web y a la copia para USB. Si actualizas dependencias, regenéralo con `node herramientas/licencias.mjs --escribir`.

Fagor y Haas son marcas de sus propietarios. Este proyecto es independiente: no está hecho, revisado ni avalado por ninguno de los dos.
