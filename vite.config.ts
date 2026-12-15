import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';
import { copiaUsb, sinConexion } from './herramientas/plugin-sin-conexion';

// `npm run build` → dist/ (web, se puede usar sin conexión tras la primera visita).
// `npm run build:usb` → dist-usb/index.html (un solo fichero que se abre con doble clic).
export default defineConfig(({ mode }) => {
  const usb = mode === 'usb';
  return {
    base: './',
    publicDir: usb ? false : 'public',
    plugins: usb ? [copiaUsb(), viteSingleFile()] : [sinConexion()],
    build: {
      outDir: usb ? 'dist-usb' : 'dist',
      // La aplicación se guarda entera en el equipo: un solo bloque con el núcleo, los datos de los
      // controles y CodeMirror es lo esperado.
      chunkSizeWarningLimit: usb ? 2500 : 1300,
    },
  };
});
