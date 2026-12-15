import { describe, expect, it } from 'vitest';
import { FIN_LINEA_POR_DEFECTO, decodificarTexto, detectarFinLinea, extensionAdmitida, textoParaGuardar } from '../../src/ui/ficheros/cargar-guardar';
import { textoDelEditor } from '../../src/ui/editor/marcas';

describe('lectura de ficheros con su codificación', () => {
  it('UTF-8 válido se lee como UTF-8', () => {
    const bytes = new TextEncoder().encode('; DIÁMETRO 50 - pieza nº 3\nM30\n');
    expect(decodificarTexto(bytes)).toEqual({ texto: '; DIÁMETRO 50 - pieza nº 3\nM30\n', codificacion: 'utf-8' });
  });

  it('quita la marca BOM de UTF-8', () => {
    const bytes = new Uint8Array([0xef, 0xbb, 0xbf, ...new TextEncoder().encode('M30')]);
    expect(decodificarTexto(bytes).texto).toBe('M30');
  });

  it('si no es UTF-8 válido, reintenta en windows-1252 (Bloc de notas antiguo, control en español)', () => {
    // «; DIÁMETRO nº» en windows-1252: Á = 0xC1, º = 0xBA
    const bytes = new Uint8Array([0x3b, 0x20, 0x44, 0x49, 0xc1, 0x4d, 0x45, 0x54, 0x52, 0x4f, 0x20, 0x6e, 0xba, 0x0a]);
    expect(decodificarTexto(bytes)).toEqual({ texto: '; DIÁMETRO nº\n', codificacion: 'windows-1252' });
  });

  it('acepta un ArrayBuffer', () => {
    expect(decodificarTexto(new TextEncoder().encode('G00').buffer).texto).toBe('G00');
  });

  it('extensiones admitidas: .nc, .txt y .pim, sin distinguir mayúsculas', () => {
    expect(['a.nc', 'B.TXT', 'c.Pim'].every(extensionAdmitida)).toBe(true);
    expect(['a.exe', 'nc', 'a.nc.zip'].some(extensionAdmitida)).toBe(false);
  });
});

describe('fines de línea: se guardan como venían', () => {
  const ida = (bytes: Uint8Array): string => {
    const { texto } = decodificarTexto(bytes);
    const fin = detectarFinLinea(texto);
    // El editor trabaja siempre con LF (CodeMirror separa las líneas y no guarda el separador).
    const enEditor = textoDelEditor(texto).toString();
    return textoParaGuardar(enEditor, fin);
  };

  it('detecta el fin de línea dominante', () => {
    expect(detectarFinLinea('G00\nG01\nM30\n')).toBe('lf');
    expect(detectarFinLinea('G00\r\nG01\r\nM30\r\n')).toBe('crlf');
    expect(detectarFinLinea('G00\r\nG01\r\nM30\n')).toBe('crlf');
    expect(detectarFinLinea('G00\nG01\nM30\r\n')).toBe('lf');
  });

  it('sin saltos de línea (programa nuevo de una línea) usa CRLF, lo habitual en los PC del aula', () => {
    expect(detectarFinLinea('M30')).toBe('crlf');
    expect(FIN_LINEA_POR_DEFECTO).toBe('crlf');
  });

  it('LF entra, LF sale', () => {
    const lf = new TextEncoder().encode('G00 X10\nG01 Z-5 F0.2\nM30\n');
    expect(ida(lf)).toBe('G00 X10\nG01 Z-5 F0.2\nM30\n');
  });

  it('CRLF entra, CRLF sale', () => {
    const crlf = new TextEncoder().encode('G00 X10\r\nG01 Z-5 F0.2\r\nM30\r\n');
    expect(ida(crlf)).toBe('G00 X10\r\nG01 Z-5 F0.2\r\nM30\r\n');
  });

  it('textoParaGuardar normaliza mezclas al fin de línea pedido', () => {
    expect(textoParaGuardar('a\r\nb\nc\rd', 'lf')).toBe('a\nb\nc\nd');
    expect(textoParaGuardar('a\r\nb\nc', 'crlf')).toBe('a\r\nb\r\nc');
  });
});
