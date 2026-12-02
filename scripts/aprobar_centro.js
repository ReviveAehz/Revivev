// Revisión de centros de acopio desde la terminal (en Revive no hay usuario administrador).
// Los centros nuevos quedan "pendientes". Una persona del equipo los revisa y los aprueba o rechaza con este script.
//
// Uso (desde la carpeta del proyecto):
//   npm run aprobar-centro                                   lista los centros pendientes
//   npm run aprobar-centro -- correo@gmail.com ver           guarda sus documentos en documentos_para_revisar/ para verlos
//   npm run aprobar-centro -- correo@gmail.com aprobar       aprueba el centro
//   npm run aprobar-centro -- correo@gmail.com rechazar "Motivo del rechazo"
//
// Usa la misma DATABASE_URL del archivo .env que el servidor.
var fs = require('fs');
var path = require('path');
var db = require('../src/db');

var correo = process.argv[2];
var accion = process.argv[3];
var motivo = process.argv[4];

// Lista los centros que están esperando revisión.
async function listarPendientes() {
  var resultado = await db.query(
    "SELECT u.correo, c.nombre, c.responsable, c.ubicacion, " +
    "(d.comprobante_domicilio_id IS NOT NULL) AS tiene_domicilio, (d.identificacion_id IS NOT NULL) AS tiene_identificacion " +
    "FROM centros c JOIN usuarios u ON u.id = c.usuario_id " +
    "LEFT JOIN centro_documentos d ON d.centro_id = c.usuario_id " +
    "WHERE c.verificacion = 'pendiente' ORDER BY u.creado_en"
  );

  if (resultado.rows.length === 0) {
    console.log('No hay centros pendientes de revisión.');
    return;
  }
  console.log('Centros pendientes de revisión:\n');
  for (var i = 0; i < resultado.rows.length; i++) {
    var fila = resultado.rows[i];
    console.log((i + 1) + '. ' + fila.nombre + '  <' + fila.correo + '>');
    console.log('   Responsable: ' + fila.responsable + ' | ' + fila.ubicacion);
    console.log('   Comprobante de domicilio: ' + (fila.tiene_domicilio ? 'sí' : 'FALTA') +
                ' | Identificación: ' + (fila.tiene_identificacion ? 'sí' : 'FALTA'));
  }
  console.log('\nPara ver sus documentos:  npm run aprobar-centro -- <correo> ver');
}

// Busca el centro por su correo.
async function buscarCentro(correoBuscado) {
  var resultado = await db.query(
    'SELECT c.usuario_id, c.nombre, c.verificacion FROM centros c JOIN usuarios u ON u.id = c.usuario_id WHERE u.correo = $1',
    [correoBuscado.toLowerCase()]
  );
  return resultado.rows[0];
}

// Guarda los documentos del centro como archivos en una carpeta para poder abrirlos.
async function verDocumentos(centro) {
  var resultado = await db.query(
    'SELECT a.nombre, a.tipo, a.datos, x.etiqueta FROM (' +
    "  SELECT comprobante_domicilio_id AS id, 'domicilio' AS etiqueta FROM centro_documentos WHERE centro_id = $1 " +
    "  UNION ALL SELECT identificacion_id, 'identificacion' FROM centro_documentos WHERE centro_id = $1" +
    ') x JOIN archivos a ON a.id = x.id',
    [centro.usuario_id]
  );

  if (resultado.rows.length === 0) {
    console.log('Este centro todavía no subió documentos.');
    return;
  }

  var carpeta = path.join(__dirname, '..', 'documentos_para_revisar', centro.usuario_id);
  fs.mkdirSync(carpeta, { recursive: true });

  for (var i = 0; i < resultado.rows.length; i++) {
    var fila = resultado.rows[i];
    var destino = path.join(carpeta, fila.etiqueta + '_' + fila.nombre);
    fs.writeFileSync(destino, fila.datos);
    console.log('Guardado: ' + destino);
  }
  console.log('\nAbre esos archivos para revisarlos. La carpeta no se sube al repositorio.');
}

// Aprueba o rechaza el centro y deja el registro en revisiones_centro.
async function resolver(centro, resultadoRevision, textoMotivo) {
  var cliente = await db.connect();
  try {
    await cliente.query('BEGIN');
    await cliente.query('UPDATE centros SET verificacion = $1 WHERE usuario_id = $2', [resultadoRevision, centro.usuario_id]);
    await cliente.query(
      'INSERT INTO revisiones_centro (centro_id, resultado, motivo, revisado_por) VALUES ($1, $2, $3, $4)',
      [centro.usuario_id, resultadoRevision, textoMotivo || null, 'script']
    );
    await cliente.query('COMMIT');
    console.log('Listo: "' + centro.nombre + '" quedó como ' + resultadoRevision + '.');
  } catch (error) {
    await cliente.query('ROLLBACK');
    // El trigger de la base rechaza aprobar un centro sin documentos o sin contactos.
    console.error('No se pudo cambiar el estado: ' + error.message);
    process.exitCode = 1;
  } finally {
    cliente.release();
  }
}

async function principal() {
  if (!correo) {
    await listarPendientes();
    return;
  }

  var centro = await buscarCentro(correo);
  if (!centro) {
    console.error('No existe un centro con el correo ' + correo);
    process.exitCode = 1;
    return;
  }

  if (accion === 'ver') {
    await verDocumentos(centro);
  } else if (accion === 'aprobar') {
    await resolver(centro, 'aprobado', null);
  } else if (accion === 'rechazar') {
    if (!motivo || /[<>]/.test(motivo) || motivo.length > 255) {
      console.error('Escribe un motivo sin los símbolos < o > y de máximo 255 caracteres.');
      process.exitCode = 1;
      return;
    }
    await resolver(centro, 'rechazado', motivo);
  } else {
    console.error('Acción no válida. Usa: ver, aprobar o rechazar.');
    process.exitCode = 1;
  }
}

principal()
  .catch(function (error) {
    console.error('Error:', error.message);
    process.exitCode = 1;
  })
  .then(function () {
    return db.end();
  });
