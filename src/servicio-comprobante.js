// Confirmar una donación y entregar su comprobante.
// Cuando un centro confirma que recibió una donación, aquí se hace TODO lo que sigue:
//   1. Los artículos pasan a "entregado" (en dos pasos, como exige la base de datos).
//   2. Se crea el comprobante con su folio REV-AAAA-NNNNNN.
//   3. Se genera el PDF (src/comprobante.js).
//   4. Se manda por correo al donante y al centro (src/correo.js).
// El PDF no se guarda como archivo: se vuelve a generar cada vez que se descarga.
var db = require('./db');
var comprobante = require('./comprobante');
var correo = require('./correo');
var ayudas = require('./ayudas');

// Confirma la donación. Devuelve { folio } o lanza un error con .codigo y .mensaje.
async function confirmarDonacion(centroId, donacionId) {
  var folio = await ayudas.enTransaccion(async function (cliente) {
    // FOR UPDATE bloquea la fila: si dos personas confirman a la vez, la segunda espera.
    var donacion = await cliente.query(
      'SELECT id, donante_id FROM donaciones WHERE id = $1 AND centro_id = $2 FOR UPDATE',
      [donacionId, centroId]
    );
    if (donacion.rows.length === 0) {
      var noExiste = new Error('La donación no existe.');
      noExiste.codigo = 404;
      throw noExiste;
    }

    var yaTiene = await cliente.query('SELECT 1 FROM comprobantes WHERE donacion_id = $1', [donacionId]);
    if (yaTiene.rows.length > 0) {
      var repetida = new Error('Esta donación ya fue confirmada.');
      repetida.codigo = 409;
      throw repetida;
    }

    // La base solo permite avanzar un paso a la vez: primero "listo para entregar" y luego "entregado".
    await cliente.query(
      "UPDATE donacion_articulos SET estado = 'listo_para_entregar' WHERE donacion_id = $1 AND estado = 'pendiente'",
      [donacionId]
    );
    await cliente.query(
      "UPDATE donacion_articulos SET estado = 'entregado' WHERE donacion_id = $1 AND estado = 'listo_para_entregar'",
      [donacionId]
    );

    var creado = await cliente.query(
      "INSERT INTO comprobantes (donacion_id, folio, donante_id, centro_id) " +
      "VALUES ($1, 'REV-' || to_char(hoy_mx(), 'YYYY') || '-' || lpad(nextval('seq_folio')::text, 6, '0'), $2, $3) " +
      "RETURNING folio",
      [donacionId, donacion.rows[0].donante_id, centroId]
    );
    return creado.rows[0].folio;
  });

  // Lo que sigue ya no puede deshacer la confirmación: si el correo falla, la donación sigue confirmada
  // y el PDF se puede descargar desde el panel.
  try {
    await enviarPorCorreo(donacionId);
  } catch (error) {
    console.error('No se pudo enviar el comprobante ' + folio + ':', error.message);
  }
  return { folio: folio };
}

// Reúne de la base todos los datos que lleva el PDF. Devuelve null si no hay comprobante.
async function datosDelComprobante(donacionId) {
  var principal = await db.query(
    'SELECT c.folio, c.generado_en, d.id AS donacion_id, d.fecha_entrega, d.hora_entrega, ' +
    '  dn.nombre, dn.apellido_paterno, dn.apellido_materno, dn.ubicacion AS donante_ubicacion, dn.telefono AS donante_telefono, ' +
    '  ud.correo AS donante_correo, ' +
    '  ce.nombre AS centro_nombre, ce.ubicacion AS centro_ubicacion, ce.responsable, ce.horario, uc.correo AS centro_correo, ' +
    '  (SELECT valor FROM centro_contactos WHERE centro_id = ce.usuario_id AND tipo = $2) AS centro_telefono ' +
    'FROM comprobantes c ' +
    'JOIN donaciones d ON d.id = c.donacion_id ' +
    'JOIN donantes dn ON dn.usuario_id = c.donante_id ' +
    'JOIN usuarios ud ON ud.id = c.donante_id ' +
    'JOIN centros ce ON ce.usuario_id = c.centro_id ' +
    'JOIN usuarios uc ON uc.id = c.centro_id ' +
    'WHERE c.donacion_id = $1',
    [donacionId, 'telefono']
  );
  if (principal.rows.length === 0) {
    return null;
  }
  var f = principal.rows[0];

  var articulos = await db.query(
    'SELECT t.nombre, ca.nombre AS categoria, a.detalle, a.cantidad, da.estado, da.entregado_en ' +
    'FROM donacion_articulos da ' +
    'JOIN articulos a ON a.id = da.articulo_id ' +
    'JOIN tipos_articulo t ON t.id = a.tipo_articulo_id ' +
    'JOIN categorias ca ON ca.id = t.categoria_id ' +
    'WHERE da.donacion_id = $1 ORDER BY a.id',
    [donacionId]
  );

  var lista = [];
  var ultimaEntrega = f.generado_en;
  for (var i = 0; i < articulos.rows.length; i++) {
    var fila = articulos.rows[i];
    var nombre = fila.nombre;
    if (fila.detalle) {
      nombre = fila.detalle;   // en "Otro (escribir)" se muestra lo que escribió el donante
    }
    lista.push({ nombre: nombre, categoria: fila.categoria, cantidad: fila.cantidad, estado: 'Entregado' });
    if (fila.entregado_en) {
      ultimaEntrega = fila.entregado_en;
    }
  }

  return {
    folio: f.folio,
    donacionId: f.donacion_id,
    donanteId: null,
    donante: {
      nombre: f.nombre + ' ' + f.apellido_paterno + ' ' + f.apellido_materno,
      correo: f.donante_correo,
      telefono: f.donante_telefono || '',
      ubicacion: f.donante_ubicacion
    },
    centro: {
      nombre: f.centro_nombre,
      ubicacion: f.centro_ubicacion,
      responsable: f.responsable,
      telefono: f.centro_telefono || '',
      correo: f.centro_correo,
      horario: f.horario
    },
    fechaEntrega: f.fecha_entrega,
    horaEntrega: f.hora_entrega,
    confirmadoEn: ultimaEntrega,
    articulos: lista
  };
}

// Genera el PDF de una donación ya confirmada. Devuelve { folio, pdf } o null.
async function generarPdf(donacionId) {
  var datos = await datosDelComprobante(donacionId);
  if (datos === null) {
    return null;
  }
  return { folio: datos.folio, pdf: comprobante.generarComprobante(datos), datos: datos };
}

// Manda el comprobante por correo al donante y al centro, y anota cuál correo salió bien.
async function enviarPorCorreo(donacionId) {
  var resultado = await generarPdf(donacionId);
  if (resultado === null) {
    return;
  }
  var datos = resultado.datos;
  var adjunto = [{ nombre: comprobante.nombreDeArchivo(resultado.folio), contenido: resultado.pdf }];

  var paraDonante = {
    para: datos.donante.correo,
    asunto: 'Comprobante de donación ' + resultado.folio + ' - Revive',
    texto: 'Hola ' + datos.donante.nombre + ',\n\n' +
      datos.centro.nombre + ' confirmó que recibió tu donación. ¡Gracias por ayudar!\n\n' +
      'Adjuntamos tu comprobante en PDF con el folio ' + resultado.folio + '.\n' +
      'También puedes descargarlo cuando quieras desde tu panel de Revive.\n\n' +
      'Equipo Revive'
  };
  var paraCentro = {
    para: datos.centro.correo,
    asunto: 'Comprobante de donación ' + resultado.folio + ' - Revive',
    texto: 'Hola ' + datos.centro.nombre + ',\n\n' +
      'Confirmaste la donación de ' + datos.donante.nombre + '. Adjuntamos el comprobante en PDF con el folio ' +
      resultado.folio + '.\n' +
      'También puedes descargarlo cuando quieras desde tu panel de Revive.\n\n' +
      'Equipo Revive'
  };
  paraDonante.adjuntos = adjunto;
  paraCentro.adjuntos = adjunto;

  var salioDonante = false;
  var salioCentro = false;
  try {
    await correo.enviarCorreo(paraDonante);
    salioDonante = true;
  } catch (error) {
    console.error('Correo al donante falló:', error.message);
  }
  try {
    await correo.enviarCorreo(paraCentro);
    salioCentro = true;
  } catch (error) {
    console.error('Correo al centro falló:', error.message);
  }

  await db.query(
    'UPDATE comprobantes SET correo_donante = $2, correo_centro = $3 WHERE donacion_id = $1',
    [donacionId, salioDonante, salioCentro]
  );
}

module.exports = {
  confirmarDonacion: confirmarDonacion,
  generarPdf: generarPdf,
  datosDelComprobante: datosDelComprobante
};
