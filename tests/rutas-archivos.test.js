
// Prueba src/rutas/archivos.js con express y la base de datos simulados.
var test = require('node:test');
var assert = require('node:assert');
var Module = require('module');

var consultas = [];
var rutas = {};
var routerFalso = {
  post: function (ruta) { rutas['POST ' + ruta] = Array.prototype.slice.call(arguments, 1); },
  get: function (ruta) { rutas['GET ' + ruta] = Array.prototype.slice.call(arguments, 1); }
};
var estadoCentro = 'pendiente';
var clienteFalso = {
  query: async function (texto, parametros) {
    consultas.push({ texto: texto, parametros: parametros });
    if (texto.indexOf('SELECT verificacion') === 0) { return { rows: [{ verificacion: estadoCentro }] }; }
    if (texto.indexOf('INSERT INTO archivos') === 0) { return { rows: [{ id: 77 }] }; }
    if (texto.indexOf('SELECT') === 0) { return { rows: [{ id: 5 }] }; }
    return { rows: [] };
  },
  release: function () {}
};
var dbFalsa = {
  connect: async function () { return clienteFalso; },
  query: async function (texto, parametros) {
    if (texto.indexOf('FROM archivos WHERE id') !== -1) {
      return { rows: [{ usuario_id: 'dueno', nombre: 'a.pdf', tipo: 'application/pdf', datos: Buffer.from('%PDF-1') }] };
    }
    return { rows: [] };   // no es logo público de ningún centro aprobado
  }
};

var original = Module._load;
Module._load = function (peticion) {
  if (peticion === 'express') { return { Router: function () { return routerFalso; } }; }
  if (peticion === '../db') { return dbFalsa; }
  return original.apply(this, arguments);
};
require('../src/rutas/archivos');
Module._load = original;

async function llamar(clave, req) {
  var pasos = rutas[clave];
  var respuesta = { codigo: 200, cuerpo: null, cabeceras: {} };
  var res = {
    status: function (c) { respuesta.codigo = c; return res; },
    json: function (c) { respuesta.cuerpo = c; return res; },
    setHeader: function (n, v) { respuesta.cabeceras[n] = v; },
    send: function (c) { respuesta.cuerpo = c; }
  };
  // Se ejecuta solo la función final (los filtros de sesión y de límite se prueban aparte).
  await pasos[pasos.length - 1](req, res, function (error) { respuesta.error = error; });
  return respuesta;
}

// Un PDF mínimo en base64.
var PDF = Buffer.from('%PDF-1.4\nfalso\n').toString('base64');
var PNG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0]).toString('base64');

function peticion(rol, cuerpo) {
  return { body: cuerpo, session: { usuario: { id: 'u1', rol: rol } } };
}

test('un centro sube su comprobante de domicilio', async function () {
  consultas = [];
  estadoCentro = 'pendiente';
  var r = await llamar('POST /archivos', peticion('centro', { proposito: 'comprobante_domicilio', nombre: 'Recibo luz.pdf', tipo: 'application/pdf', datos: PDF }));
  assert.strictEqual(r.codigo, 201);
  var sql = consultas.map(function (c) { return c.texto.split(' ').slice(0, 3).join(' '); });
  assert.strictEqual(sql[0], 'BEGIN');
  assert.ok(sql.indexOf('INSERT INTO archivos') !== -1);
  assert.ok(sql.indexOf('COMMIT') !== -1);
});

test('un donante no puede subir documentos de centro', async function () {
  var r = await llamar('POST /archivos', peticion('donante', { proposito: 'identificacion', nombre: 'a.pdf', tipo: 'application/pdf', datos: PDF }));
  assert.strictEqual(r.codigo, 403);
});

test('archivos peligrosos o falsos son rechazados', async function () {
  // Un ejecutable que dice ser imagen: la firma no coincide.
  var exe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00').toString('base64');
  var r1 = await llamar('POST /archivos', peticion('donante', { proposito: 'foto_donante', nombre: 'foto.jpg', tipo: 'image/jpeg', datos: exe }));
  assert.strictEqual(r1.codigo, 400);

  // Extensión que no corresponde.
  var r2 = await llamar('POST /archivos', peticion('donante', { proposito: 'foto_donante', nombre: 'virus.exe', tipo: 'image/png', datos: PNG }));
  assert.strictEqual(r2.codigo, 400);

  // Un PDF no es válido como foto.
  var r3 = await llamar('POST /archivos', peticion('donante', { proposito: 'foto_donante', nombre: 'a.pdf', tipo: 'application/pdf', datos: PDF }));
  assert.strictEqual(r3.codigo, 400);

  // Propósito inventado, y datos que no son base64.
  var r4 = await llamar('POST /archivos', peticion('donante', { proposito: 'otro', nombre: 'a.png', tipo: 'image/png', datos: PNG }));
  assert.strictEqual(r4.codigo, 400);
  var r5 = await llamar('POST /archivos', peticion('donante', { proposito: 'foto_donante', nombre: 'a.png', tipo: 'image/png', datos: '<script>' }));
  assert.strictEqual(r5.codigo, 400);

  // Más de 5 MB.
  var grande = 'A'.repeat(7000000);
  var r6 = await llamar('POST /archivos', peticion('donante', { proposito: 'foto_donante', nombre: 'a.png', tipo: 'image/png', datos: grande }));
  assert.strictEqual(r6.codigo, 413);
});

test('un centro ya aprobado no cambia sus documentos', async function () {
  estadoCentro = 'aprobado';
  var r = await llamar('POST /archivos', peticion('centro', { proposito: 'identificacion', nombre: 'a.pdf', tipo: 'application/pdf', datos: PDF }));
  assert.strictEqual(r.codigo, 403);
  estadoCentro = 'pendiente';
});

test('descargar: solo el dueño ve un documento privado', async function () {
  var ajeno = await llamar('GET /archivos/:id', { params: { id: '3' }, session: { usuario: { id: 'otro', rol: 'donante' } } });
  assert.strictEqual(ajeno.codigo, 404);

  var sinSesion = await llamar('GET /archivos/:id', { params: { id: '3' }, session: {} });
  assert.strictEqual(sinSesion.codigo, 404);

  var dueno = await llamar('GET /archivos/:id', { params: { id: '3' }, session: { usuario: { id: 'dueno', rol: 'centro' } } });
  assert.strictEqual(dueno.codigo, 200);
  assert.strictEqual(dueno.cabeceras['X-Content-Type-Options'], 'nosniff');

  var malId = await llamar('GET /archivos/:id', { params: { id: '1 OR 1=1' }, session: {} });
  assert.strictEqual(malId.codigo, 400);
});
