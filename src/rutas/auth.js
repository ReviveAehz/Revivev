// Rutas de cuentas: registro de donante, registro de centro, inicio y cierre de sesión.
//   POST /api/registro/donante
//   POST /api/registro/centro
//   POST /api/login
//   POST /api/logout
//   GET  /api/yo          (quién tiene la sesión abierta)
var express = require('express');
var bcrypt = require('bcryptjs');

var db = require('../db');
var catalogos = require('../catalogos');
var cuentas = require('../validar-cuentas');
var permisos = require('../permisos');
var limites = require('../limites');

var router = express.Router();

// Número de "rondas" de bcrypt: más rondas = más seguro pero más lento. 10 es lo normal.
var RONDAS_BCRYPT = 10;

// Hash falso para el login: si el correo no existe se compara contra este hash de todos modos,
// así la respuesta tarda lo mismo y no se puede averiguar qué correos están registrados.
var HASH_FALSO = bcrypt.hashSync('contrasena-que-nadie-usa', RONDAS_BCRYPT);

// Responde con un error y el código HTTP indicado.
function responderError(res, codigo, mensaje) {
  return res.status(codigo).json({ error: mensaje });
}

// Traduce los errores de PostgreSQL a mensajes para la persona.
// 23505 = dato repetido (UNIQUE), 23514 = no cumple un CHECK, P0001 = lo rechazó un trigger.
function mensajeDeBase(error) {
  if (error.code === '23505') {
    return { codigo: 409, mensaje: 'Ese correo ya está registrado.' };
  }
  if (error.code === '23514' || error.code === 'P0001' || error.code === '23503') {
    return { codigo: 400, mensaje: 'Alguno de los datos no fue aceptado. Revísalos e intenta de nuevo.' };
  }
  return null;
}

// ---------- Registro de donante ----------
router.post('/registro/donante', limites.limiteRegistro, async function (req, res, next) {
  var revision = cuentas.revisarDonante(req.body);
  if (revision.error !== '') {
    return responderError(res, 400, revision.error);
  }
  var d = revision.datos;

  var cliente;
  try {
    var hash = await bcrypt.hash(d.contrasena, RONDAS_BCRYPT);

    // Una transacción guarda las dos filas juntas: o se guardan las dos o no se guarda ninguna.
    cliente = await db.connect();
    await cliente.query('BEGIN');

    var usuario = await cliente.query(
      'INSERT INTO usuarios (correo, contrasena_hash, rol) VALUES ($1, $2, $3) RETURNING id',
      [d.correo, hash, 'donante']
    );
    var id = usuario.rows[0].id;

    await cliente.query(
      'INSERT INTO donantes (usuario_id, nombre, apellido_paterno, apellido_materno, fecha_nacimiento, ubicacion, telefono) ' +
      'VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [id, d.nombre, d.apellidoPaterno, d.apellidoMaterno, d.fechaNacimiento, d.ubicacion, d.telefono === '' ? null : d.telefono]
    );

    await cliente.query('COMMIT');
    cliente.release();
    cliente = null;

    await permisos.iniciarSesion(req, { id: id, rol: 'donante', correo: d.correo, nombre: d.nombre });
    res.status(201).json({ ok: true, rol: 'donante' });
  } catch (error) {
    if (cliente) {
      await cliente.query('ROLLBACK').catch(function () {});
      cliente.release();
    }
    var conocido = mensajeDeBase(error);
    if (conocido) {
      return responderError(res, conocido.codigo, conocido.mensaje);
    }
    next(error);
  }
});

// ---------- Registro de centro ----------
// Crea la cuenta. Los documentos (domicilio, identificación, logo) se suben después
// con POST /api/archivos, porque ya existe la sesión.
router.post('/registro/centro', limites.limiteRegistro, async function (req, res, next) {
  var revision = cuentas.revisarCentro(req.body);
  if (revision.error !== '') {
    return responderError(res, 400, revision.error);
  }
  var d = revision.datos;

  var cliente;
  try {
    // El tipo de centro tiene que existir en la tabla tipos_centro.
    var existeTipo = await catalogos.tipoCentroExiste(parseInt(d.tipoId, 10));
    if (!existeTipo) {
      return responderError(res, 400, 'Tipo de centro: la opción elegida no es válida.');
    }

    var hash = await bcrypt.hash(d.contrasena, RONDAS_BCRYPT);

    cliente = await db.connect();
    await cliente.query('BEGIN');

    var usuario = await cliente.query(
      'INSERT INTO usuarios (correo, contrasena_hash, rol) VALUES ($1, $2, $3) RETURNING id',
      [d.correo, hash, 'centro']
    );
    var id = usuario.rows[0].id;

    await cliente.query(
      'INSERT INTO centros (usuario_id, nombre, tipo_id, ubicacion, horario, descripcion, responsable) ' +
      'VALUES ($1, $2, $3, $4, $5, $6, $7)',
      [id, d.nombre, parseInt(d.tipoId, 10), d.ubicacion, d.horario, d.descripcion === '' ? null : d.descripcion, d.responsable]
    );

    // Fila vacía donde se guardarán los documentos de verificación.
    await cliente.query('INSERT INTO centro_documentos (centro_id) VALUES ($1)', [id]);

    // Contactos del centro: teléfono y correo.
    await cliente.query('INSERT INTO centro_contactos (centro_id, tipo, valor) VALUES ($1, $2, $3)', [id, 'telefono', d.telefono]);
    await cliente.query('INSERT INTO centro_contactos (centro_id, tipo, valor) VALUES ($1, $2, $3)', [id, 'correo', d.correo]);

    // Cuenta bancaria (opcional).
    if (d.clabe !== '') {
      await cliente.query(
        'INSERT INTO cuentas_bancarias (centro_id, banco, titular, clabe) VALUES ($1, $2, $3, $4)',
        [id, d.banco, d.titular, d.clabe]
      );
    }

    await cliente.query('COMMIT');
    cliente.release();
    cliente = null;

    await permisos.iniciarSesion(req, { id: id, rol: 'centro', correo: d.correo, nombre: d.nombre });
    res.status(201).json({ ok: true, rol: 'centro' });
  } catch (error) {
    if (cliente) {
      await cliente.query('ROLLBACK').catch(function () {});
      cliente.release();
    }
    // La CLABE repetida también es un error 23505, pero con otro mensaje.
    if (error.code === '23505' && String(error.constraint).indexOf('clabe') !== -1) {
      return responderError(res, 409, 'Esa CLABE ya está registrada.');
    }
    var conocido = mensajeDeBase(error);
    if (conocido) {
      return responderError(res, conocido.codigo, conocido.mensaje);
    }
    next(error);
  }
});

// ---------- Inicio de sesión ----------
// No bloquea la cuenta por intentos fallidos: solo limita cuántos intentos por minuto
// puede hacer una misma IP (limites.js).
router.post('/login', limites.limiteInicioSesion, async function (req, res, next) {
  var revision = cuentas.revisarLogin(req.body);
  if (revision.error !== '') {
    return responderError(res, 400, revision.error);
  }
  var d = revision.datos;

  try {
    var resultado = await db.query(
      'SELECT id, contrasena_hash, rol FROM usuarios WHERE correo = $1',
      [d.correo]
    );

    var usuario = resultado.rows[0];
    var hash = usuario ? usuario.contrasena_hash : HASH_FALSO;
    var coincide = await bcrypt.compare(d.contrasena, hash);

    // El mismo mensaje para "correo inexistente" y "contraseña incorrecta".
    if (!usuario || !coincide) {
      return responderError(res, 401, 'Correo o contraseña incorrectos.');
    }

    if (usuario.rol !== d.rol) {
      var tipo = d.rol === 'centro' ? 'centro de acopio' : 'donante';
      return responderError(res, 403, 'Esa cuenta no es de tipo ' + tipo + '. Elige el tipo correcto.');
    }

    // Nombre que se muestra en la página.
    var consulta = 'SELECT nombre FROM donantes WHERE usuario_id = $1';
    if (usuario.rol === 'centro') {
      consulta = 'SELECT nombre FROM centros WHERE usuario_id = $1';
    }
    var perfil = await db.query(consulta, [usuario.id]);
    var nombre = perfil.rows.length > 0 ? perfil.rows[0].nombre : d.correo;

    await permisos.iniciarSesion(req, { id: usuario.id, rol: usuario.rol, correo: d.correo, nombre: nombre });
    res.json({ ok: true, rol: usuario.rol });
  } catch (error) {
    next(error);
  }
});

// ---------- Cierre de sesión ----------
router.post('/logout', async function (req, res, next) {
  try {
    await permisos.cerrarSesion(req, res);
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

// ---------- ¿Quién soy? ----------
// Las páginas la usan para saber si hay sesión y qué mostrar.
router.get('/yo', async function (req, res, next) {
  try {
    if (!req.session.usuario) {
      return res.json({ usuario: null });
    }
    var usuario = req.session.usuario;
    var respuesta = { id: usuario.id, rol: usuario.rol, correo: usuario.correo, nombre: usuario.nombre };

    // Del centro se informa también si ya fue verificado (se lee de la base, no de la sesión).
    if (usuario.rol === 'centro') {
      var centro = await db.query('SELECT verificacion FROM centros WHERE usuario_id = $1', [usuario.id]);
      respuesta.verificacion = centro.rows.length > 0 ? centro.rows[0].verificacion : null;
    }
    res.json({ usuario: respuesta });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
