import type { Bloque } from '../../nucleo/ast';
import { esFagor, paginaDe, referenciaDe } from '../paginas';
import { codigosDelBloque, ejemploSinErrores, sinFragmento, type CodigoEnBloque } from '../bloques';
import type { ContextoValidacion, Diagnostico, Regla } from '../regla';


/**
 * Qué regula cada grupo modal, dicho para el alumno. Un grupo modal es un conjunto de códigos
 * que son opciones de la misma función: al programar uno, el CNC deja de aplicar el otro.
 */
const QUE_REGULA: Record<string, string> = {
  movimiento: 'el tipo de movimiento (rápido, lineal, circular o roscado)',
  plano: 'el plano de trabajo',
  cotas: 'el tipo de cotas (absolutas o incrementales)',
  unidades: 'las unidades (milímetros o pulgadas)',
  compRadio: 'la compensación del radio de la herramienta',
  traslado: 'el traslado de origen',
  tipoAvance: 'el tipo de avance (por minuto o por vuelta)',
  velocidad: 'la velocidad del cabezal (corte constante o rpm)',
  arista: 'el tipo de arista',
  cabezalActivo: 'el cabezal activo (principal o segundo)',
  cabezal: 'el giro del cabezal',
  gamaCabezal: 'la gama del cabezal',
  compLongitud: 'la compensación de la longitud de la herramienta',
  ciclo: 'el ciclo fijo activo',
  planoRetroceso: 'el plano de retroceso de los ciclos (G98 o G99)',
  imagenEspejo: 'la imagen espejo',
  escala: 'el factor de escala',
};

/** G54-G59 (absolutos y aditivos) cuentan como un solo grupo: el manual dice que se programan solos (8055T, pág. 269; 8055M, pág. 58). */
const claveDeGrupo = (grupo: string): string => (grupo === 'origen' || grupo === 'origenAditivo' ? 'traslado' : grupo);

const lista = (xs: string[]): string => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}`);

function diagnosticar(ctx: ContextoValidacion, b: Bloque, grupo: string, cs: CodigoEnBloque[]): Diagnostico {
  const nombres = cs.map((c) => c.nombre);
  const ultima = cs[cs.length - 1];
  const quedan = sinFragmento(b.texto, ...cs.slice(0, -1).map((c) => c.palabra.rango));
  const ejemplo = ejemploSinErrores(quedan, ctx.dialecto) ? quedan : undefined;
  const rango = { linea: b.linea, colIni: cs[0].palabra.rango.colIni, colFin: ultima.palabra.rango.colFin };
  const detalle = cs.map((c) => `${c.nombre} (${c.def!.descripcion.toLowerCase().replace(/\s*\(([^)]*)\)/g, ', $1')})`);
  const regula = QUE_REGULA[grupo] ?? `la misma función (${grupo})`;
  const base = { codigo: 'E004', rango, indiceBloque: b.indice };

  const haas = !esFagor(ctx.dialecto);
  if (haas && ultima.letra === 'M') {
    return {
      ...base,
      gravedad: 'error',
      que: `${lista(nombres)} en el mismo bloque: solo se permite un código M por bloque.`,
      porque: `El manual dice que solo se permite un código M por bloque (${paginaDe(ctx.dialecto, 'unaM')}). ${lista(detalle)}: y el control no aceptaría el bloque con más de una.`,
      como: 'Deja en el bloque solo la función M que quieres. Si necesitas las dos, escríbelas en bloques separados, en el orden en que deben actuar.',
      ...(ejemplo ? { ejemplo } : {}),
      referencia: referenciaDe(ctx.dialecto, 'unaM'),
    };
  }
  if (ultima.letra === 'M') {
    return {
      ...base,
      gravedad: 'aviso',
      que: `${lista(nombres)} en el mismo bloque: se ejecutan una tras otra y solo cuenta la última (${ultima.nombre}).`,
      porque: `Las funciones M de un mismo bloque se ejecutan una tras otra, en el orden en que las has escrito (${paginaDe(ctx.dialecto, 'funcionM')}). ${lista(detalle)} actúan sobre ${regula}, ` +
        `así que cada una deshace lo que hizo la anterior y al final queda ${ultima.nombre}. Lo normal es que sea un descuido.`,
      como: 'Deja en el bloque solo la función M que quieres. Si necesitas las dos en momentos distintos, escríbelas en bloques separados, en el orden en que deben actuar.',
      ...(ejemplo ? { ejemplo } : {}),
      referencia: referenciaDe(ctx.dialecto, 'funcionM'),
    };
  }
  const declaradas = cs.some((x) => cs.some((y) => x !== y && x.def!.incompatibleCon?.includes(y.nombre)));
  const porque = haas
    ? `${lista(detalle)} son opciones de la misma función, ${regula}. El manual dice que no se pueden colocar dos códigos G del mismo grupo en un bloque de programa (${paginaDe(ctx.dialecto, 'bloqueGM')}).`
    : grupo === 'traslado'
    ? `${lista(detalle)} son traslados de origen, y el manual dice que se programan solos en el bloque (${paginaDe(ctx.dialecto, 'traslados')}): cada uno sustituye o se suma al que había, así que dos en el mismo bloque no tienen sentido.`
    : `${lista(detalle)} son opciones de la misma función, ${regula}: al programar una, la otra deja de estar activa. ` +
      (declaradas ? `El manual las define como incompatibles entre sí (pág. ${cs[0].def!.referencia.pagina}), así que ` : 'Así que ') +
      'no pueden ir juntas en un mismo bloque: el CNC no sabría cuál aplicar.';
  return {
    ...base,
    gravedad: 'error',
    que: `${lista(nombres)} en el mismo bloque: no pueden ir juntas.`,
    porque,
    como: 'Deja solo una de ellas en el bloque. Si necesitas las dos en momentos distintos, escríbelas en bloques separados, en el orden en que quieres que actúen.',
    ...(ejemplo ? { ejemplo } : {}),
    referencia: haas ? referenciaDe(ctx.dialecto, 'bloqueGM') : cs[0].def!.referencia,
  };
}

export const E004: Regla = {
  codigo: 'E004',
  titulo: 'Dos códigos incompatibles en el mismo bloque',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    const ds: Diagnostico[] = [];
    for (const b of ctx.programa.bloques) {
      const porGrupo = new Map<string, CodigoEnBloque[]>();
      for (const c of codigosDelBloque(b, ctx.dialecto).codigos) {
        const g = c.def?.grupoModal;
        if (!g) continue;
        const clave = claveDeGrupo(g);
        const lista = porGrupo.get(clave) ?? [];
        // Un mismo código repetido (G01 G01) no es un conflicto.
        if (!lista.some((x) => x.nombre === c.nombre)) lista.push(c);
        porGrupo.set(clave, lista);
      }
      const haas = !esFagor(ctx.dialecto);
      for (const [grupo, cs] of porGrupo) {
        // Haas: más de una M en un bloque es siempre un error, sean del mismo grupo o no (se mira después).
        if (cs.length >= 2 && !(haas && cs[0].letra === 'M')) ds.push(diagnosticar(ctx, b, grupo, cs));
      }
      if (haas) {
        const ms: CodigoEnBloque[] = [];
        for (const c of codigosDelBloque(b, ctx.dialecto).codigos) if (c.letra === 'M' && c.def && !ms.some((x) => x.nombre === c.nombre)) ms.push(c);
        if (ms.length >= 2) ds.push(diagnosticar(ctx, b, 'cabezal', ms));
      }
    }
    return ds;
  },
};
