/**
 * Cargar y guardar programas. Todo ocurre en el navegador: se lee el fichero elegido
 * con `<input type=file>` y se guarda con una descarga (`Blob`), sin servidor.
 */

export const EXTENSIONES = ['.nc', '.txt', '.pim'] as const;

export type Codificacion = 'utf-8' | 'windows-1252';

/** Fin de línea con el que se guarda el programa. */
export type FinLinea = 'crlf' | 'lf';

/** Programas nuevos y ejemplos: CRLF, lo que esperan los PC con Windows del aula y los cargadores por USB. */
export const FIN_LINEA_POR_DEFECTO: FinLinea = 'crlf';

/** Fin de línea dominante del texto leído; si no hay saltos o hay empate, el de por defecto. */
export function detectarFinLinea(texto: string): FinLinea {
  const crlf = (texto.match(/\r\n/g) ?? []).length;
  const lf = (texto.match(/(?<!\r)\n/g) ?? []).length;
  return lf > crlf ? 'lf' : crlf > 0 ? 'crlf' : FIN_LINEA_POR_DEFECTO;
}

/** Texto del editor (siempre LF) con el fin de línea pedido. */
export function textoParaGuardar(fuente: string, fin: FinLinea): string {
  const lf = fuente.replace(/\r\n?/g, '\n');
  return fin === 'crlf' ? lf.replace(/\n/g, '\r\n') : lf;
}

export function extensionAdmitida(nombre: string): boolean {
  const n = nombre.toLowerCase();
  return EXTENSIONES.some((e) => n.endsWith(e) && n.length > e.length);
}

/**
 * Decodifica el contenido de un fichero de texto. Primero UTF-8 estricto (`fatal: true`):
 * si hay bytes que no son UTF-8 válido, se reintenta en windows-1252, la codificación de
 * los editores antiguos de Windows en español (Á, º, ñ…). La marca BOM se quita.
 */
export function decodificarTexto(datos: ArrayBuffer | Uint8Array): { texto: string; codificacion: Codificacion } {
  const bytes = datos instanceof Uint8Array ? datos : new Uint8Array(datos);
  try {
    return { texto: new TextDecoder('utf-8', { fatal: true }).decode(bytes), codificacion: 'utf-8' };
  } catch {
    return { texto: new TextDecoder('windows-1252').decode(bytes), codificacion: 'windows-1252' };
  }
}

/** Lee un `File` del navegador como texto, con la recuperación de codificación de arriba. */
export async function leerFichero(f: File): Promise<{ texto: string; codificacion: Codificacion }> {
  return decodificarTexto(await f.arrayBuffer());
}

/** Descarga el programa como fichero de texto, con el fin de línea con el que llegó (o CRLF si es nuevo). */
export function descargarPrograma(fuente: string, nombre: string, fin: FinLinea = FIN_LINEA_POR_DEFECTO): void {
  const texto = textoParaGuardar(fuente, fin);
  const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = extensionAdmitida(nombre) ? nombre : `${nombre || 'programa'}.nc`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}
