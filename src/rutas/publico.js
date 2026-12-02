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

// GET /api/centros -> los centros aprobados con sus datos públicos (para centros.html y para donar).
router.get('/centros', async function (req, res, next) {
  try {
    var centros = await db.query(
      'SELECT c.usuario_id AS id, c.nombre, t.nombre AS tipo, c.ubicacion, c.horario, c.descripcion, c.logo_id, ' +
      '(SELECT COUNT(*) FROM cuentas_bancarias b WHERE b.centro_id = c.usuario_id) > 0 AS recibe_dinero ' +
      "FROM centros c JOIN tipos_centro t ON t.id = c.tipo_id WHERE c.verificacion = 'aprobado' ORDER BY c.nombre"
    );
    var ids = [];
    for (var i = 0; i < centros.rows.length; i++) {
      ids.push(centros.rows[i].id);
    }
    var contactos = await db.query('SELECT centro_id, tipo, valor FROM centro_contactos WHERE centro_id = ANY($1::uuid[])', [ids]);
    var insumos = await db.query('SELECT centro_id, nombre FROM insumos_urgentes WHERE centro_id = ANY($1::uuid[]) ORDER BY id', [ids]);
    var imagenes = await db.query('SELECT centro_id, archivo_id FROM centro_imagenes WHERE centro_id = ANY($1::uuid[]) ORDER BY orden, id', [ids]);

    for (var j = 0; j < centros.rows.length; j++) {
      var centro = centros.rows[j];
      centro.contactos = {};
      centro.insumos = [];
      centro.imagenes = [];
      for (var a = 0; a < contactos.rows.length; a++) {
        if (contactos.rows[a].centro_id === centro.id) {
          centro.contactos[contactos.rows[a].tipo] = contactos.rows[a].valor;
        }
      }
      for (var b = 0; b < insumos.rows.length; b++) {
        if (insumos.rows[b].centro_id === centro.id) {
          centro.insumos.push(insumos.rows[b].nombre);
        }
      }
      for (var d = 0; d < imagenes.rows.length; d++) {
        if (imagenes.rows[d].centro_id === centro.id) {
          centro.imagenes.push(imagenes.rows[d].archivo_id);
        }
      }
    }
    res.json({ centros: centros.rows });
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
