// Guarda las sesiones de inicio de sesión en la tabla "sesion" de la base de datos
// (no en memoria ni en archivos), así no se pierden si el servidor se reinicia.
var session = require('express-session');
var db = require('./db');

var DURACION_POR_DEFECTO_MS = 8 * 60 * 60 * 1000;   // 8 horas
var LIMPIEZA_CADA_MS = 60 * 60 * 1000;              // cada hora se borran las vencidas

// Calcula cuándo vence una sesión.
function vencimiento(datos) {
  var expira = null;
  if (datos && datos.cookie && datos.cookie.expires) {
    expira = datos.cookie.expires;
  }
  if (!expira) {
    expira = Date.now() + DURACION_POR_DEFECTO_MS;
  }
  return new Date(expira).toISOString();
}

function AlmacenSesiones() {
  session.Store.call(this);

  var temporizador = setInterval(function () {
    db.query('DELETE FROM sesion WHERE expira < NOW()').catch(function (error) {
      console.error(error.message);
    });
  }, LIMPIEZA_CADA_MS);
  temporizador.unref();
}
AlmacenSesiones.prototype = Object.create(session.Store.prototype);
AlmacenSesiones.prototype.constructor = AlmacenSesiones;

// Busca una sesión que no haya vencido.
AlmacenSesiones.prototype.get = function (sid, callback) {
  db.query('SELECT datos FROM sesion WHERE sid = $1 AND expira > NOW()', [sid])
    .then(function (resultado) {
      if (resultado.rows.length > 0) {
        callback(null, resultado.rows[0].datos);
      } else {
        callback(null, null);
      }
    })
    .catch(callback);
};

// Crea la sesión o la actualiza si ya existía.
AlmacenSesiones.prototype.set = function (sid, datos, callback) {
  callback = callback || function () {};
  db.query(
    'INSERT INTO sesion (sid, datos, expira) VALUES ($1, $2, $3) ' +
    'ON CONFLICT (sid) DO UPDATE SET datos = EXCLUDED.datos, expira = EXCLUDED.expira',
    [sid, JSON.stringify(datos), vencimiento(datos)]
  ).then(function () { callback(null); }).catch(callback);
};

// Alarga la sesión mientras la persona sigue usando la página.
AlmacenSesiones.prototype.touch = function (sid, datos, callback) {
  callback = callback || function () {};
  db.query('UPDATE sesion SET expira = $2 WHERE sid = $1', [sid, vencimiento(datos)])
    .then(function () { callback(null); }).catch(callback);
};

// Borra la sesión al cerrar sesión.
AlmacenSesiones.prototype.destroy = function (sid, callback) {
  callback = callback || function () {};
  db.query('DELETE FROM sesion WHERE sid = $1', [sid])
    .then(function () { callback(null); }).catch(callback);
};

module.exports = AlmacenSesiones;
