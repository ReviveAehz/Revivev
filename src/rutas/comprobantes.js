// Descarga del comprobante en PDF.
//   GET /api/comprobantes/:donacionId
// Solo pueden descargarlo las dos partes de esa donación: el donante y el centro.
var express = require('express');

var db = require('../db');
var Validar = require('../../public/js/validaciones');
var permisos = require('../permisos');
var comprobante = require('../comprobante');
var servicio = require('../servicio-comprobante');

var router = express.Router();

router.get('/comprobantes/:donacionId', permisos.exigirSesion, async function (req, res, next) {
  var mensaje = Validar.idNumerico(req.params.donacionId, 'Donación');
  if (mensaje !== '') {
    return res.status(400).json({ error: mensaje });
  }
  var donacionId = parseInt(req.params.donacionId, 10);
  var usuario = req.session.usuario;

  try {
    // ¿Esta persona es el donante o el centro de esa donación?
    var parte = await db.query(
      'SELECT 1 FROM comprobantes WHERE donacion_id = $1 AND (donante_id = $2 OR centro_id = $2)',
      [donacionId, usuario.id]
    );
    if (parte.rows.length === 0) {
      // 404 y no 403, para no revelar que el comprobante existe.
      return res.status(404).json({ error: 'El comprobante no existe.' });
    }

    var resultado = await servicio.generarPdf(donacionId);
    if (resultado === null) {
      return res.status(404).json({ error: 'El comprobante no existe.' });
    }

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="' + comprobante.nombreDeArchivo(resultado.folio) + '"');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.send(resultado.pdf);
  } catch (error) {
    next(error);
  }
});

module.exports = router;