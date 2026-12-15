import { construirDialecto } from '../../src/dialectos/cargar';
import type { DefCodigo, DialectoJSON } from '../../src/dialectos/esquema';

/**
 * Dialecto sintético de fresa (estilo Haas) para demostrar que el núcleo no es
 * solo de torno. No está registrado en la aplicación; los datos no son de un
 * manual real (página 1 de relleno).
 */
const ref = { manual: 'HAAS-FRESA' as const, pagina: 1 };
const dc = (codigo: string, grupoModal: string | null, modal: boolean, extra: Partial<DefCodigo> = {}): DefCodigo => ({
  codigo, descripcion: codigo, grupoModal, modal, tipos: ['fresa'],
  parametros: { obligatorios: [], opcionales: [] }, simulado: true, referencia: ref, estado: 'verificado', ...extra,
});

export const fresaJSON: DialectoJSON = {
  id: 'haas-fresa', nombre: 'Fresa sintética', tipo: 'fresa',
  sintaxis: { comentario: [{ inicio: '(', fin: ')' }], palabrasClave: ['GOTO', 'IF'], prefijoParametro: '#', referencia: ref },
  codigos: [
    dc('G00', 'movimiento', true, { porDefecto: true, trayectoria: 'rapido' }),
    dc('G01', 'movimiento', true, { trayectoria: 'lineal' }),
    dc('G02', 'movimiento', true, { trayectoria: 'arcoHorario' }),
    dc('G03', 'movimiento', true, { trayectoria: 'arcoAntihorario' }),
    dc('G17', 'plano', true, { porDefecto: true }), dc('G18', 'plano', true), dc('G19', 'plano', true),
    dc('G20', 'unidades', true), dc('G21', 'unidades', true),
    dc('G90', 'cotas', true, { porDefecto: true }), dc('G91', 'cotas', true),
    dc('G43', 'compLongitud', true), dc('G49', 'compLongitud', true, { porDefecto: true }),
    dc('G80', 'ciclo', true, { porDefecto: true }),
    dc('G81', 'ciclo', true, { parametros: { obligatorios: ['Z', 'R'], opcionales: ['F', 'X', 'Y'] } }),
    dc('M03', 'cabezal', true), dc('M05', 'cabezal', true, { porDefecto: true }),
    dc('M30', null, false, { finPrograma: true }),
  ],
  ciclos: [], configuracionMaquina: [],
  estadoModal: {
    grupos: {
      movimiento: { guardaCodigoEn: 'movimiento', referencia: ref },
      plano: { efectos: { G17: { plano: 'XY' }, G18: { plano: 'ZX' }, G19: { plano: 'YZ' } }, referencia: ref },
      cotas: { efectos: { G90: { cotas: 'absolutas' }, G91: { cotas: 'incrementales' } }, referencia: ref },
      unidades: { efectos: { G20: { unidades: 'pulgadas' }, G21: { unidades: 'mm' } }, referencia: ref },
      compLongitud: { efectos: { G43: { compLongitud: true }, G44: { compLongitud: true }, G49: { compLongitud: false } }, referencia: ref },
      cabezal: { efectos: { M03: { cabezal: 'horario' }, M04: { cabezal: 'antihorario' }, M05: { cabezal: 'parado' } }, referencia: ref },
    },
    cancelaciones: [], cancelanCiclo: { codigos: ['G80'], referencia: ref }, destinoS: {},
  },
  interprete: { referenciaRpt: ref, gotoFinDeRpt: { idDuda: 'D-028', detalle: 'GOTO al final de un RPT (D-028). Comportamiento pendiente de validar en la máquina.' } },
  // Centro I/J/K incremental y R negativo para el arco mayor (convención de prueba).
  convencionArco: { centro: 'incremental', signoRMayor: 'negativo' },
};

export const fresa = construirDialecto(fresaJSON);
