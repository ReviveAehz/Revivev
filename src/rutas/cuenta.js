// Rutas que usan los dos tipos de cuenta (donante y centro).
//   PUT    /api/cuenta/password   cambiar la contraseña
//   DELETE /api/cuenta            eliminar la cuenta
//   POST   /api/soporte           enviar una recomendación o reportar un error
var express = require('express');
var bcrypt = require('bcryptjs');

var db = require('../db');
var Validar = require('../../public/js/validaciones');
var permisos = require('../permisos');
var ayudas = require('../ayudas');

var router = express.Router();

function error(res, codigo, mensaje) {
  return res.status(codigo).json({ error: mensaje });
}

// Comprueba la contraseña actual de la persona que tiene la sesión abierta.
async function contrasenaCorrecta(usuarioId, contrasena) {
  if (typeof contrasena !== 'string' || contrasena === '' || contrasena.length > 64) {
    return false;
  }
  var r = await db.query('SELECT contrasena_hash FROM usuarios WHERE id = $1', [usuarioId]);
  if (r.rows.length === 0) {
    return false;
  }
  return bcrypt.compare(contrasena, r.rows[0].contrasena_hash);
}

router.put('/cuenta/password', permisos.exigirSesion, async function (req, res, next) {
  var c = req.body || {};
  var nueva = typeof c.nueva === 'string' ? c.nueva : '';
  var confirmacion = typeof c.nueva2 === 'string' ? c.nueva2 : '';

  var mensaje = ayudas.primerError([Validar.contrasena(nueva), Validar.confirmacion(nueva, confirmacion)]);
  if (mensaje !== '') {
    return error(res, 400, mensaje);
  }

  try {
    if (!(await contrasenaCorrecta(req.session.usuario.id, c.actual))) {
      return error(res, 401, 'La contraseña actual es incorrecta.');
    }
    var hash = await bcrypt.hash(nueva, 10);
    await db.query('UPDATE usuarios SET contrasena_hash = $1 WHERE id = $2', [hash, req.session.usuario.id]);
    res.json({ ok: true });
  } catch (e) {
    next(e);
  }
});

router.delete('/cuenta', permisos.exigirSesion, async function (req, res, next) {
  var c = req.body || {};
  try {
    if (!(await contrasenaCorrecta(req.session.usuario.id, c.password))) {
      return error(res, 401, 'La contraseña es incorrecta.');
    }
    // Se borra la cuenta; la base borra en cadena el perfil, el inventario y los archivos.
    // Si tiene entregas pendientes (o un centro con donaciones), un trigger o una llave foránea lo impide.
    await db.query('DELETE FROM usuarios WHERE id = $1', [req.session.usuario.id]);
    await permisos.cerrarSesion(req, res);
    res.json({ ok: true });
  } catch (e) {
    if (e.code === '23503') {
      return error(res, 409, 'No puedes eliminar tu cuenta porque tiene donaciones registradas.');
    }
    ayudas.manejarError(res, next, e);
  }
});

router.post('/soporte', permisos.exigirSesion, async function (req, res, next) {
  var c = req.body || {};
  var mensaje = ayudas.primerError([
    Validar.seleccion(c.tipo, ['recomendacion', 'error'], 'el tipo de mensaje'),
    Validar.textoLibre(c.mensaje, { etiqueta: 'Mensaje', minimo: 5, maximo: 1000, obligatorio: true })
  ]);
  if (mensaje !== '') {
    return error(res, 400, mensaje);
  }
  try {
    await db.query(
      'INSERT INTO mensajes_soporte (usuario_id, tipo, mensaje) VALUES ($1, $2, $3)',
      [req.session.usuario.id, c.tipo, Validar.limpiar(c.mensaje)]
    );
    res.status(201).json({ ok: true });
  } catch (e) {
    ayudas.manejarError(res, next, e);
  }
});

module.exports = router;