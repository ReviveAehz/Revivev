// Prueba las rutas de src/rutas/auth.js SIN servidor ni base de datos reales:
// se reemplazan express, bcryptjs y la base por versiones falsas que anotan lo que reciben.
var test = require('node:test');
var assert = require('node:assert');
var Module = require('module');

var consultas = [];          // todo el SQL que las rutas mandaron a la base
var usuariosFalsos = {};     // correo -> { id, contrasena_hash, rol }

var rutas = {};              // 'POST /login' -> [filtros..., función final]
var routerFalso = {
  post: function (ruta) { rutas['POST ' + ruta] = Array.prototype.slice.call(arguments, 1); },
  get: function (ruta) { rutas['GET ' + ruta] = Array.prototype.slice.call(arguments, 1); }
};
var expressFalso = { Router: function () { return routerFalso; } };
var bcryptFalso = {
  hash: async function (clave) { return '$2a$10$' + 'x'.repeat(53); },
  hashSync: function () { return '$2a$10$' + 'y'.repeat(53); },
  compare: async function (clave, hash) { return hash === 'hash-de-Clave1234' && clave === 'Clave1234'; }
};
var clienteFalso = {
  query: async function (texto, parametros) {
    consultas.push({ texto: texto, parametros: parametros });
    if (texto.indexOf('INSERT INTO usuarios') === 0) { return { rows: [{ id: 'id-nuevo' }] }; }
    return { rows: [] };
  },
  release: function () { consultas.push({ texto: 'RELEASE' }); }
};
var dbFalsa = {
  connect: async function () { return clienteFalso; },
  query: async function (texto, parametros) {
    consultas.push({ texto: texto, parametros: parametros });
    if (texto.indexOf('FROM usuarios WHERE correo') !== -1) {
      var u = usuariosFalsos[parametros[0]];
      return { rows: u ? [u] : [] };
    }
    if (texto.indexOf('FROM tipos_centro') !== -1) { return { rows: [{}] }; }
    if (texto.indexOf('FROM donantes') !== -1) { return { rows: [{ nombre: 'Ana' }] }; }
    return { rows: [] };
  }
};

var original = Module._load;
Module._load = function (peticion) {
  if (peticion === 'express') { return expressFalso; }
  if (peticion === 'bcryptjs') { return bcryptFalso; }
  if (peticion === '../db' || peticion === './db') { return dbFalsa; }
  return original.apply(this, arguments);
};
require('../src/rutas/auth');
Module._load = original;

// Ejecuta la ruta (saltando los filtros de límite, que usan la IP) con una petición falsa.
async function llamar(clave, cuerpo) {
  var pasos = rutas[clave];
  var funcion = pasos[pasos.length - 1];
  var sesion = {
    regenerate: function (cb) { cb(null); },
    save: function (cb) { cb(null); },
    destroy: function (cb) { cb(null); }
  };
  var req = { body: cuerpo, session: sesion };
  var respuesta = { codigo: 200, cuerpo: null, cookiesBorradas: 0 };
  var res = {
    status: function (c) { respuesta.codigo = c; return res; },
    json: function (c) { respuesta.cuerpo = c; return res; },
    clearCookie: function () { respuesta.cookiesBorradas++; }
  };
  await funcion(req, res, function (error) { respuesta.error = error; });
  respuesta.sesion = sesion;
  return respuesta;
}

test('registro de donante: transacción y consultas con parámetros', async function () {
  consultas = [];
  var r = await llamar('POST /registro/donante', {
    nombre: 'Ana María', apellido_paterno: 'Pérez', apellido_materno: 'López', fecha_nacimiento: '1995-05-10',
    correo: 'Prueba@Gmail.com', ubicacion: 'Ciudad de México, CDMX', telefono: '5512345678',
    password: 'Clave1234', password2: 'Clave1234'
  });
  assert.strictEqual(r.codigo, 201);
  assert.strictEqual(r.sesion.usuario.rol, 'donante');

  var sql = consultas.map(function (c) { return c.texto; });
  assert.strictEqual(sql[0], 'BEGIN');
  assert.ok(sql[1].indexOf('INSERT INTO usuarios') === 0);
  assert.ok(sql[2].indexOf('INSERT INTO donantes') === 0);
  assert.strictEqual(sql[3], 'COMMIT');

  // La contraseña real nunca llega a la base: solo el hash.
  var insertUsuario = consultas[1].parametros;
  assert.strictEqual(insertUsuario[0], 'prueba@gmail.com');
  assert.ok(insertUsuario[1].indexOf('$2a$10$') === 0);
  assert.ok(insertUsuario.indexOf('Clave1234') === -1);
});

test('registro de donante con datos malos no toca la base', async function () {
  consultas = [];
  var r = await llamar('POST /registro/donante', { nombre: '<script>', correo: 'x@yahoo.com' });
  assert.strictEqual(r.codigo, 400);
  assert.strictEqual(consultas.length, 0);
});

test('registro de donante con correo repetido responde 409 y deshace la transacción', async function () {
  consultas = [];
  var anterior = clienteFalso.query;
  clienteFalso.query = async function (texto, parametros) {
    consultas.push({ texto: texto });
    if (texto.indexOf('INSERT INTO usuarios') === 0) {
      var error = new Error('duplicado');
      error.code = '23505';
      throw error;
    }
    return { rows: [] };
  };
  var r = await llamar('POST /registro/donante', {
    nombre: 'Ana', apellido_paterno: 'Pérez', apellido_materno: 'López', fecha_nacimiento: '1995-05-10',
    correo: 'repetido@gmail.com', ubicacion: 'Ciudad de México, CDMX', password: 'Clave1234', password2: 'Clave1234'
  });
  clienteFalso.query = anterior;
  assert.strictEqual(r.codigo, 409);
  var sql = consultas.map(function (c) { return c.texto; });
  assert.ok(sql.indexOf('ROLLBACK') !== -1);
  assert.ok(sql.indexOf('COMMIT') === -1);
});

test('registro de centro guarda centro, documentos vacíos y contactos', async function () {
  consultas = [];
  var r = await llamar('POST /registro/centro', {
    establecimiento: 'Casa Hogar San José', tipo_id: '2', horario: 'Lunes a viernes, 09:00 a 17:00',
    ubicacion: 'Calle 5 de Mayo 12, Centro, CDMX', responsable: 'Luis Gómez', telefono: '5598765432',
    correo: 'casa@hotmail.com', password: 'Clave1234', password2: 'Clave1234'
  });
  assert.strictEqual(r.codigo, 201);
  var sql = consultas.filter(function (c) { return c.texto !== 'RELEASE' && c.texto.indexOf('FROM tipos_centro') === -1; })
    .map(function (c) { return c.texto.split(' (')[0]; });
  assert.deepStrictEqual(sql, [
    'BEGIN', 'INSERT INTO usuarios', 'INSERT INTO centros', 'INSERT INTO centro_documentos',
    'INSERT INTO centro_contactos', 'INSERT INTO centro_contactos', 'COMMIT'
  ]);
});

test('login: correcto, contraseña mala, correo inexistente y rol equivocado', async function () {
  usuariosFalsos['ana@gmail.com'] = { id: 'u1', contrasena_hash: 'hash-de-Clave1234', rol: 'donante' };

  var bueno = await llamar('POST /login', { correo: 'ana@gmail.com', password: 'Clave1234', rol: 'donante' });
  assert.strictEqual(bueno.codigo, 200);
  assert.strictEqual(bueno.sesion.usuario.id, 'u1');

  var malaClave = await llamar('POST /login', { correo: 'ana@gmail.com', password: 'Otra12345', rol: 'donante' });
  var noExiste = await llamar('POST /login', { correo: 'nadie@gmail.com', password: 'Clave1234', rol: 'donante' });
  assert.strictEqual(malaClave.codigo, 401);
  assert.strictEqual(noExiste.codigo, 401);
  // Mismo mensaje en ambos casos: no se revela qué correos existen.
  assert.strictEqual(malaClave.cuerpo.error, noExiste.cuerpo.error);

  var rolMal = await llamar('POST /login', { correo: 'ana@gmail.com', password: 'Clave1234', rol: 'centro' });
  assert.strictEqual(rolMal.codigo, 403);
});

test('login con inyección SQL en el correo ni llega a la base', async function () {
  consultas = [];
  var r = await llamar('POST /login', { correo: "admin@gmail.com' OR '1'='1", password: 'x', rol: 'donante' });
  assert.strictEqual(r.codigo, 400);
  assert.strictEqual(consultas.length, 0);
});

test('logout destruye la sesión y /yo informa quién es', async function () {
  var r = await llamar('POST /logout', {});
  assert.strictEqual(r.codigo, 200);
  assert.strictEqual(r.cookiesBorradas, 1);

  var pasos = rutas['GET /yo'];
  var salida = null;
  await pasos[pasos.length - 1]({ session: {} }, { json: function (c) { salida = c; } }, function () {});
  assert.strictEqual(salida.usuario, null);
});
