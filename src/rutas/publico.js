// Rutas públicas: no necesitan haber iniciado sesión.
// Aquí están los catálogos y el formulario de contacto. Después se agregará la lista de centros.
var express = require('express');
var catalogos = require('../catalogos');
var db = require('../db');
var cuentas = require('../validar-cuentas');
var limites = require('../limites');

var router = express.Router();

// GET /api/catalogos -> tipos de centro y categorías con sus artículos (salen de la base de datos).
router.get('/catalogos', async function (req, res, next) {
  try {
    var tiposCentro = await catalogos.listarTiposCentro();
    var categorias = await catalogos.listarCategorias();
    res.json({ tiposCentro: tiposCentro, categorias: categorias });
  } catch (error) {
    next(error);
  }
});

// POST /api/contacto -> guarda el mensaje del formulario de contacto de la página.
router.post('/contacto', limites.limiteContacto, async function (req, res, next) {
  var revision = cuentas.revisarContacto(req.body);
  if (revision.error !== '') {
    return res.status(400).json({ error: revision.error });
  }
  var d = revision.datos;

  try {
    await db.query(
      'INSERT INTO mensajes_contacto (nombre, correo, asunto, mensaje) VALUES ($1, $2, $3, $4)',
      [d.nombre, d.correo, d.asunto, d.mensaje]
    );
    res.status(201).json({ ok: true });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
