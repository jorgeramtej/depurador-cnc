import type { DefCiclo, DefCodigo, DialectoJSON, Referencia } from '../../src/dialectos/esquema';

const ref: Referencia = { manual: '8055T', pagina: 274 };

function codigo(parcial: Partial<DefCodigo> & { codigo: string }): DefCodigo {
  return {
    descripcion: 'prueba',
    grupoModal: null,
    modal: false,
    tipos: ['torno'],
    parametros: { obligatorios: [], opcionales: [] },
    simulado: true,
    referencia: ref,
    estado: 'verificado',
    ...parcial,
  };
}

function ciclo(parcial: Partial<DefCiclo> & { codigo: string }): DefCiclo {
  return {
    nombre: 'prueba', tipos: ['torno'], parametros: [], reglasCoherencia: [], referencia: ref, estado: 'verificado',
    terminaEn: 'puntoLlamada', referenciaFin: ref,
    ...parcial,
  };
}

/** Dialecto correcto mínimo, solo para los tests (no está registrado en la aplicación). */
export const fixtureValido: DialectoJSON = {
  id: 'fagor-8055t',
  nombre: 'Fixture válido',
  tipo: 'torno',
  sintaxis: { comentario: [{ inicio: ';' }], palabrasClave: [], referencia: ref },
  codigos: [
    codigo({ codigo: 'G00', grupoModal: 'movimiento', modal: true, trayectoria: 'rapido' }),
    codigo({ codigo: 'G53', simulado: false, suprimeMovimiento: 'destinoDesconocido' }),
    codigo({ codigo: 'G60', simulado: false, suprimeMovimiento: 'aproximacion', aproximacion: { eje: 'Z', distancia: 'D' } }),
    codigo({ codigo: 'G74', simulado: false, suprimeMovimiento: 'destinoDesconocido', sinEjes: 'todos' }),
    codigo({ codigo: 'G96', estado: 'pendiente', idDuda: 'D-001' }),
  ],
  ciclos: [
    ciclo({ codigo: 'G81' }),
    ciclo({ codigo: 'G83', terminaEn: 'aproximacion', aproximacion: { eje: 'Z', distancia: 'D' } }),
  ],
  configuracionMaquina: [],
  estadoModal: { grupos: {}, cancelaciones: [], cancelanCiclo: { codigos: [], referencia: ref }, destinoS: {} },
  interprete: { referenciaRpt: ref, gotoFinDeRpt: { idDuda: 'D-001', detalle: 'Detalle pendiente.' } },
  convencionArco: { centro: 'incremental', signoRMayor: 'negativo' },
};

/** Dialecto con un fallo de cada tipo. */
export const fixtureInvalido: DialectoJSON = {
  ...fixtureValido,
  nombre: 'Fixture inválido',
  codigos: [
    codigo({ codigo: 'G00', referencia: undefined as unknown as Referencia }), // sin referencia
    codigo({ codigo: 'G01', referencia: { manual: '8055T', pagina: 0 } }), // página 0
    codigo({ codigo: 'G02', estado: 'pendiente' }), // pendiente sin idDuda
    codigo({ codigo: 'G03', estado: 'pendiente', idDuda: 'D-999' }), // duda inexistente
    codigo({ codigo: 'G12', estado: 'supuesto', idDuda: 'D-001' }), // supuesto fuera de la configuración
    codigo({ codigo: 'G04' }),
    codigo({ codigo: 'G04' }), // repetido
    codigo({ codigo: 'G05', grupoModal: 'inventado' }), // grupo desconocido
    codigo({ codigo: 'G06', trayectoria: 'lineal' }), // trayectoria fuera del grupo movimiento
    codigo({ codigo: 'G07', grupoModal: 'movimiento', modal: true, trayectoria: 'lineal', usoCotas: 'parametros' }), // usoCotas y trayectoria
    codigo({ codigo: 'G08', grupoModal: 'movimiento', modal: true }), // movimiento simulado sin trayectoria
    codigo({ codigo: 'G09', usoCotas: 'parametros', suprimeMovimiento: 'destinoDesconocido' }), // suprime y usoCotas
    codigo({ codigo: 'G10', trayectoria: 'espiral' as never }), // trayectoria no válida
    codigo({ codigo: 'G11', suprimeMovimiento: 'quizas' as never }), // suprimeMovimiento no válido
    codigo({ codigo: 'G12', suprimeMovimiento: 'aproximacion' }), // aproximacion sin datos
    codigo({ codigo: 'G13', sinEjes: 'algunos' as never }), // sinEjes no válido
  ],
  ciclos: [
    ciclo({ codigo: 'G81', terminaEn: 'nunca' as never }), // terminaEn no válido
    ciclo({ codigo: 'G82', terminaEn: 'aproximacion' }), // aproximacion sin datos
    ciclo({ codigo: 'G83', referenciaFin: { manual: '8055T', pagina: 0 } }), // referenciaFin con página 0
    ciclo({ codigo: 'G84', aproximacion: { eje: 'Q' as never, distancia: 'D' } }), // aproximacion sin terminaEn aproximacion y eje no válido
  ],
  sintaxis: { ...fixtureValido.sintaxis, referencias: { comentario: [{ manual: '8055T', pagina: 0 }] } }, // página 0
  configuracionMaquina: [
    { clave: 'cotaX', descripcion: 'prueba', valores: ['diametro', 'radio'], porDefecto: 'diametro', referencia: ref, estado: 'pendiente' }, // sin idDuda
    { clave: 'unidades', descripcion: 'prueba', valores: ['G71', 'G70'], porDefecto: 'G71', referencia: ref, estado: 'supuesto' }, // supuesto sin idDuda
  ],
};
