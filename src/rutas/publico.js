// Rutas públicas: no necesitan haber iniciado sesión.
// Aquí están los catálogos. Después se agregarán la lista de centros y el formulario de contacto.
var express = require('express');
var catalogos = require('../catalogos');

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

module.exports = router;
