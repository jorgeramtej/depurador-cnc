import type { Bloque } from '../../nucleo/ast';
import type { Referencia } from '../../dialectos/esquema';
import { ejemploSinErrores } from '../bloques';
import { figuraEntradaCompensacion } from '../figuras/entrada-compensacion';
import { bloqueConTramoRecto, compensacionEscrita, esArco, programaMovimiento } from '../compensacion';
import { rangoDelBloque } from '../mecanizado';
import { compensacionEnArcoHaas, esFresaHaas } from '../compensacion-haas';
import type { Posicion } from '../../nucleo/estado-modal';
import type { Diagnostico, Regla } from '../regla';

/** 8.2 Inicio de compensación de radio de herramienta (pág. 339); ejemplo de la pág. 349. */
const REF_INICIO: Referencia = { manual: '8055T', pagina: 339, seccion: '8.2 Inicio de compensación de radio de herramienta' };

/**
 * Compensación de radio (G41/G42) mal iniciada.
 *
 * - En un arco (error): «La selección de la compensación de radio de herramienta (G41 o G42) solo puede
 *   realizarse cuando están activas las funciones G00 o G01 (movimientos rectilíneos). Si la selección se
 *   realiza estando activas G02 o G03, el CNC mostrará el error correspondiente» (pág. 339).
 * - Sin movimiento de entrada (aviso): el manual dice que el CNC necesita conocer el siguiente desplazamiento
 *   para calcular la trayectoria (pág. 345) y su ejemplo inicia la compensación en un bloque con G01 (pág. 349),
 *   pero NO dice qué hace si la compensación se anula o el programa acaba sin ningún movimiento. Por eso no se
 *   afirma ningún error del CNC: es un aviso (la compensación no llega a aplicarse a nada).
 *
 * Una vez por tramo: el aviso se da al activar (G41/G42 con la compensación anulada); no vuelve hasta que se
 * anule (G40) y se active de nuevo. Los ciclos que anulan la compensación por sí solos (pág. 338) no son
 * un fallo del alumno.
 */
export const E040: Regla = {
  codigo: 'E040',
  titulo: 'Compensación de radio activada sin movimiento de entrada, o en un arco',
  gravedad: 'error',
  notaGravedad: 'error (en arco) / aviso (sin movimiento)',
  controles: ['fagor-8055t', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    // Fresa Haas: solo el arco (alarma en la pág. 252); lo demás de este código es del 8055T.
    if (esFresaHaas(ctx)) return compensacionEnArcoHaas(ctx, 'E040');
    const ds: Diagnostico[] = [];
    const dados = new Set<string>();
    const radioDePunta = (herramienta: number | null): number | undefined => ctx.herramientas.find((h) => h.numero === herramienta)?.radioPunta;
    type Pendiente = { b: Bloque; g: string; lado: 'izquierda' | 'derecha'; desde: Posicion; cotaX: 'diametro' | 'radio'; herramienta: number | null; siguiente?: Posicion };
    let pendiente: Pendiente | null = null;

    const sinEntrada = (p: Pendiente): void => {
      const clave = `entrada|${p.b.indice}`;
      if (dados.has(clave)) return;
      dados.add(clave);
      const propuesto = `${p.g} G01 X20 Z2`;
      ds.push({
        codigo: 'E040',
        gravedad: 'aviso',
        rango: rangoDelBloque(p.b),
        indiceBloque: p.b.indice,
        que: `El bloque «${p.b.texto.trim()}» activa la compensación de radio (${p.g}), pero después no hay ningún movimiento con ella activa.`,
        porque: `La compensación de radio se inicia en un movimiento: en el ejemplo del manual se activa en el bloque «G42 G01 X0 Z200 ; Inicia compensación» (pág. 349), y el CNC necesita conocer el siguiente desplazamiento programado para calcular la trayectoria (pág. 345). ` +
          `En tu programa la compensación se anula (o el programa termina) sin que haya ningún movimiento después de ${p.g}, así que no llega a aplicarse a ninguna trayectoria. El manual no dice qué hace el CNC en ese caso.`,
        como: `Programa el movimiento de entrada en el mismo bloque que ${p.g} o en el siguiente: un G00 o G01 que lleve la herramienta hasta el comienzo del contorno. Las cotas del ejemplo son solo orientativas.`,
        ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
        figura: () => figuraEntradaCompensacion({
          caso: 'sinMovimiento', lado: p.lado, desde: p.desde, hasta: p.siguiente, radioPunta: radioDePunta(p.herramienta), cotaX: p.cotaX,
        }),
        referencia: REF_INICIO,
      });
    };

    for (const paso of ctx.traza.pasos) {
      const b = ctx.programa.bloques[paso.indiceBloque];
      if (!b) continue;
      const activa = paso.antes.compRadio === 'ninguna' && paso.despues.compRadio !== 'ninguna';
      const escrita = compensacionEscrita(b, ctx.dialecto);
      const esActivacion = activa && escrita !== null && escrita.nombre !== 'G40';

      if (pendiente && !esActivacion) {
        // Un movimiento con la compensación aún activa es la entrada. Si en este bloque ya se anuló
        // (G40 G00 X…), el primer movimiento se hizo sin compensar: tampoco hubo entrada.
        if (paso.despues.compRadio === 'ninguna') { if (programaMovimiento(b, paso)) pendiente.siguiente = paso.despues.posicion; sinEntrada(pendiente); pendiente = null; }
        else if (programaMovimiento(b, paso)) pendiente = null;
      }
      if (!esActivacion || !escrita) continue;

      if (esArco(paso.despues.movimiento)) {
        const clave = `arco|${b.indice}`;
        if (dados.has(clave)) continue;
        dados.add(clave);
        const propuesto = bloqueConTramoRecto(b, ctx.dialecto);
        ds.push({
          codigo: 'E040',
          gravedad: 'error',
          rango: rangoDelBloque(b),
          indiceBloque: b.indice,
          que: `El bloque «${b.texto.trim()}» activa la compensación de radio (${escrita.nombre}) con ${paso.despues.movimiento} activa, es decir, en un arco.`,
          porque: 'En el 8055T la compensación de radio solo puede iniciarse con G41 o G42 cuando están activas G00 o G01, que son movimientos rectilíneos. ' +
            'Si la selección se hace estando activas G02 o G03, el CNC muestra el error correspondiente (pág. 339). El manual inicia la compensación en un tramo recto: «G42 G01 X0 Z200» (pág. 349).',
          como: `Activa la compensación en un tramo recto: programa ${escrita.nombre} junto a G00 o G01, con el movimiento de entrada que lleva la herramienta hasta el comienzo del contorno, y haz el arco después, ya con la compensación activa. En el ejemplo, el arco de tu bloque se ha sustituido por un tramo recto: pon las cotas de tu entrada.`,
          ...(ejemploSinErrores(propuesto, ctx.dialecto) ? { ejemplo: propuesto } : {}),
          figura: () => figuraEntradaCompensacion({
            caso: 'arco', lado: paso.despues.compRadio === 'izquierda' ? 'izquierda' : 'derecha', desde: paso.antes.posicion, hasta: paso.despues.posicion,
            ...(paso.segmentos.find((s) => s.tipo === 'arco' && s.centro) ? { centro: paso.segmentos.find((s) => s.tipo === 'arco' && s.centro)!.centro } : {}),
            sentido: paso.despues.movimiento === 'G02' ? 'horario' : 'antihorario',
            radioPunta: radioDePunta(paso.despues.herramienta), cotaX: paso.despues.cotaX,
          }),
          referencia: REF_INICIO,
        });
        continue;
      }
      if (programaMovimiento(b, paso)) continue;
      pendiente = { b, g: escrita.nombre, lado: paso.despues.compRadio === 'izquierda' ? 'izquierda' : 'derecha', desde: paso.antes.posicion, cotaX: paso.despues.cotaX, herramienta: paso.despues.herramienta };
    }
    if (pendiente) sinEntrada(pendiente);
    return ds;
  },
};
