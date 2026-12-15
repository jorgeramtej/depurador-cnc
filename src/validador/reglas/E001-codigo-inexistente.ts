import type { Bloque } from '../../nucleo/ast';
import type { Dialecto, Referencia } from '../../dialectos/esquema';
import { esFagor, manualDe, paginaDe, referenciaDe } from '../paginas';
import { contrasteDeCodigo } from '../contraste';
import { codigosDelBloque, ejemploSinErrores, sinFragmento, type CodigoEnBloque } from '../bloques';
import type { ContextoValidacion, Diagnostico, Regla } from '../regla';
import { texto } from '../textos';

/** Las funciones M se programan con un número del 0 al 9999 (pág. 287). */
const MAX_M = 9999;

/**
 * Confusiones conocidas de quien viene de Haas u otros controles: un código que no existe
 * en el 8055T, pero cuya función sí tiene equivalente en las tablas del manual del 8055T.
 * Solo están las que el manual del 8055T respalda; para el resto no se adivina nada.
 */
interface Confusion {
  /** Qué es el código en el otro control y cómo se resuelve en el 8055T. */
  explicacion: string;
  como: string;
  referencia: Referencia;
  /** Bloque corregido, o undefined si no se sabe construir. */
  ejemplo(b: Bloque, c: CodigoEnBloque): string | undefined;
}

const REF_CORRECTORES: Referencia = { manual: '8055T', pagina: 335, seccion: '8. Compensación de herramientas' };
const APLICA_LONGITUD = 'En el 8055T no existen estas funciones: la longitud de la herramienta está en la tabla de correctores y el CNC la aplica al seleccionar la herramienta con T (y su corrector con D), en el primer desplazamiento en X o Z (pág. 335).';

const CONFUSIONES: Record<string, Confusion> = {
  G43: {
    explicacion: `G43 y G44 son la compensación de longitud de herramienta de Haas y de otros controles. ${APLICA_LONGITUD}`,
    como: 'Quita {codigo} y elige la herramienta y su corrector con T y D (por ejemplo T1 D1). El número del ejemplo es solo orientativo: pon el de tu herramienta.',
    referencia: REF_CORRECTORES,
    ejemplo(b, c) {
      const h = b.palabras.find((w) => w.letra === 'H');
      if (!h) return undefined;
      const n = h.texto.slice(1);
      if (!/^\d+$/.test(n)) return undefined;
      const resto = sinFragmento(b.texto, c.palabra.rango, h.rango);
      return `T${n} D${n}${resto ? ` ${resto}` : ''}`;
    },
  },
  G49: {
    explicacion: `G49 anula la compensación de longitud en Haas y en otros controles. ${APLICA_LONGITUD}`,
    como: 'Quita {codigo}: no existe en la tabla de funciones G del 8055T (págs. 274-275), así que no hace falta anular nada. La longitud de la herramienta la aplica el CNC al seleccionarla con T y su corrector (pág. 335).',
    referencia: REF_CORRECTORES,
    ejemplo: () => undefined,
  },
};
CONFUSIONES.G44 = CONFUSIONES.G43;

/** Texto del bloque sin el código, o undefined si no queda nada que ejecutar o queda mal escrito. */
function bloqueSinElCodigo(b: Bloque, c: CodigoEnBloque, d: Dialecto): string | undefined {
  const r = sinFragmento(b.texto, c.palabra.rango);
  return ejemploSinErrores(r, d) ? r : undefined;
}

function diagnosticar(ctx: ContextoValidacion, b: Bloque, c: CodigoEnBloque): Diagnostico {
  const d = ctx.dialecto;
  const huecos = { codigo: c.nombre, control: d.nombre };
  const base = { codigo: 'E001', rango: c.palabra.rango, indiceBloque: b.indice };

  // Haas: el manual lista sus códigos M (tabla de la pág. indicada) y no dice qué hace una M que no figura en ella.
  if (!esFagor(d) && c.letra === 'M') {
    const contraste = contrasteDeCodigo(d, c.nombre);
    return {
      ...base,
      gravedad: 'aviso',
      que: texto('codigoNoValido', huecos),
      porque: `${texto('codigoNoValidoPorque', huecos)} Las funciones M del ${manualDe(d)} son las de su lista (${paginaDe(d, 'funcionM')}). El manual no dice qué hace el control con una M que no está en esa lista (puede ser una M definida por el fabricante de la máquina). ${contraste} ${texto('pendiente')}`.replace(/\s+/g, ' ').trim(),
      como: `Busca ${c.nombre} en la lista de funciones M de tu manual (${paginaDe(d, 'funcionM')}). Si era una errata, corrígela; si no la necesitas, bórrala del bloque.`,
      referencia: referenciaDe(d, 'funcionM'),
      pendiente: true,
      idDuda: 'D-057',
    };
  }

  // Una M que no está en la tabla de la herramienta puede ser válida en la máquina real (pág. 287): no es un fallo (M08/M09 salen en casi todos los programas de clase), solo un consejo.
  if (c.letra === 'M' && Number.isInteger(c.valor) && c.valor >= 0 && c.valor <= MAX_M) {
    return {
      ...base,
      gravedad: 'consejo',
      que: `${c.nombre} no está entre las funciones M que conoce la herramienta para el ${d.nombre}.`,
      porque: `En el ${manualDe(d)}, si programas una M que no está definida en la tabla de funciones M del propio CNC, la ejecuta la máquina: el CNC la lanza al principio del bloque y espera la señal del autómata (PLC) de la máquina para continuar (${paginaDe(d, 'funcionM')}). ` +
        `Es decir, ${c.nombre} puede ser correcta en tu máquina (por ejemplo, el refrigerante), pero esta herramienta no sabe qué hace, ni la simula, y no puede comprobar nada de ella.`,
      como: `Si tu máquina tiene definida ${c.nombre}, déjala. Si no estás seguro, consulta la tabla de funciones M de tu máquina o pregunta al profesor. Si era una errata, corrígela.`,
      referencia: referenciaDe(d, 'funcionM'),
    };
  }

  // Las confusiones de la tabla son del 8055T: en el 8055M, G43, G44 y G49 sí existen.
  const conf = c.letra === 'G' && d.id === 'fagor-8055t' ? CONFUSIONES[c.nombre] : undefined;
  const limpio = bloqueSinElCodigo(b, c, d);
  const propuesto = conf?.ejemplo(b, c);
  const ejemplo = propuesto && ejemploSinErrores(propuesto, d) ? propuesto : limpio;

  if (conf) {
    return {
      ...base,
      gravedad: 'error',
      que: texto('codigoNoValido', huecos),
      porque: `${texto('codigoNoValidoPorque', huecos)} ${conf.explicacion}`,
      como: conf.como.replace('{codigo}', c.nombre),
      ...(ejemplo ? { ejemplo } : {}),
      referencia: conf.referencia,
    };
  }
  const contraste = c.letra === 'G' ? contrasteDeCodigo(d, c.nombre) : '';
  const rangoValido = c.letra === 'M'
    ? `Las funciones M van del número 0 al ${MAX_M} (${paginaDe(d, 'funcionM')}).`
    : `Las funciones G del ${manualDe(d)} son las de la tabla del manual (${paginaDe(d, 'tablaG')}).`;
  return {
    ...base,
    gravedad: 'error',
    que: texto('codigoNoValido', huecos),
    porque: `${texto('codigoNoValidoPorque', huecos)} ${rangoValido} Suele ser una errata al teclear o un código de otro control (${esFagor(d) ? 'Haas, Fanuc…' : 'Fagor, Fanuc…'}), donde la misma función tiene otro número.${contraste ? ` ${contraste}` : ''}`,
    como: c.letra === 'M'
      ? `Escribe una función M entre 0 y ${MAX_M}, o borra ${c.nombre} del bloque si no la necesitas.`
      : `Busca en la tabla de funciones G del manual del ${manualDe(d)} (${paginaDe(d, 'tablaG')}) la función que querías y escribe su código. Si no la necesitas, borra ${c.nombre} del bloque.`,
    ...(ejemplo ? { ejemplo } : {}),
    referencia: referenciaDe(d, c.letra === 'M' ? 'funcionM' : 'tablaG'),
  };
}

export const E001: Regla = {
  codigo: 'E001',
  titulo: 'Código G/M no existe en el control elegido',
  gravedad: 'error',
  controles: ['fagor-8055t', 'fagor-8055m', 'haas-torno', 'haas-fresa'],
  tipos: ['torno', 'fresa'],
  comprobar(ctx) {
    // Se recorren los bloques del programa (no la traza): así se avisa también de los que no llegan a ejecutarse.
    const ds: Diagnostico[] = [];
    for (const b of ctx.programa.bloques) {
      for (const c of codigosDelBloque(b, ctx.dialecto).codigos) {
        if (!c.def) ds.push(diagnosticar(ctx, b, c));
      }
    }
    return ds;
  },
};
