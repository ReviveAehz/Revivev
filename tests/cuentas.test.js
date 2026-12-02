// Pruebas de src/validar-cuentas.js (registro, login y contacto). Se ejecutan con: node --test
var test = require('node:test');
var assert = require('node:assert');
var cuentas = require('../src/validar-cuentas');

function donanteBueno() {
  return {
    nombre: 'Ana María', apellido_paterno: 'Pérez', apellido_materno: 'López',
    fecha_nacimiento: '1995-05-10', correo: 'Prueba@Gmail.com', ubicacion: 'Ciudad de México, CDMX',
    telefono: '55 1234 5678', password: 'Clave1234', password2: 'Clave1234'
  };
}

function centroBueno() {
  return {
    establecimiento: 'Casa Hogar San José', tipo_id: '2', horario: 'Lunes a viernes, 09:00 a 17:00',
    ubicacion: 'Calle 5 de Mayo 12, Centro, CDMX', descripcion: 'Atendemos niñas y niños.',
    responsable: 'Luis Gómez', telefono: '5598765432', correo: 'casa@hotmail.com',
    banco: '', titular: '', clabe: '', password: 'Clave1234', password2: 'Clave1234'
  };
}

test('donante correcto: pasa y el correo queda en minúsculas', function () {
  var r = cuentas.revisarDonante(donanteBueno());
  assert.strictEqual(r.error, '');
  assert.strictEqual(r.datos.correo, 'prueba@gmail.com');
  assert.strictEqual(r.datos.telefono, '5512345678');
});

test('donante: datos malos son rechazados', function () {
  var casos = [
    ['correo', 'x@yahoo.com'],
    ['nombre', 'Juan123'],
    ['nombre', '<script>alert(1)</script>'],
    ['apellido_paterno', "' OR '1'='1"],
    ['fecha_nacimiento', '2015-01-01'],
    ['fecha_nacimiento', '2999-01-01'],
    ['telefono', '123'],
    ['password', 'corta1A'],
    ['password', 'sinmayusculas1'],
    ['ubicacion', '<img src=x onerror=alert(1)>']
  ];
  for (var i = 0; i < casos.length; i++) {
    var cuerpo = donanteBueno();
    cuerpo[casos[i][0]] = casos[i][1];
    if (casos[i][0] === 'password') { cuerpo.password2 = casos[i][1]; }
    var r = cuentas.revisarDonante(cuerpo);
    assert.notStrictEqual(r.error, '', 'debía rechazar ' + casos[i][0] + ' = ' + casos[i][1]);
  }
});

test('donante: contraseñas distintas o valores que no son texto', function () {
  var cuerpo = donanteBueno();
  cuerpo.password2 = 'Otra12345';
  assert.notStrictEqual(cuentas.revisarDonante(cuerpo).error, '');

  cuerpo = donanteBueno();
  cuerpo.nombre = ['Ana'];
  assert.notStrictEqual(cuentas.revisarDonante(cuerpo).error, '');

  cuerpo = donanteBueno();
  cuerpo.correo = { $ne: '' };
  assert.notStrictEqual(cuentas.revisarDonante(cuerpo).error, '');

  assert.notStrictEqual(cuentas.revisarDonante(undefined).error, '');
});

test('centro correcto y centro con datos malos', function () {
  assert.strictEqual(cuentas.revisarCentro(centroBueno()).error, '');

  var malos = [
    ['horario', 'todo el dia'],
    ['horario', 'Lunes a viernes, 17:00 a 09:00'],
    ['establecimiento', '<b>Centro</b>'],
    ['tipo_id', 'abc'],
    ['tipo_id', '1; DROP TABLE usuarios'],
    ['telefono', '12345'],
    ['descripcion', '<script>x</script>'],
    ['responsable', 'Luis99']
  ];
  for (var i = 0; i < malos.length; i++) {
    var cuerpo = centroBueno();
    cuerpo[malos[i][0]] = malos[i][1];
    assert.notStrictEqual(cuentas.revisarCentro(cuerpo).error, '', 'debía rechazar ' + malos[i][0]);
  }
});

test('centro: los datos de banco van completos o vacíos', function () {
  var cuerpo = centroBueno();
  cuerpo.banco = 'BBVA';
  assert.notStrictEqual(cuentas.revisarCentro(cuerpo).error, '');

  cuerpo.titular = 'Casa Hogar San José';
  cuerpo.clabe = '002010077777777771';
  assert.strictEqual(cuentas.revisarCentro(cuerpo).error, '');

  cuerpo.clabe = '002010077777777779';
  assert.notStrictEqual(cuentas.revisarCentro(cuerpo).error, '');
});

test('login', function () {
  var bueno = { correo: 'Prueba@Gmail.com', password: 'x', rol: 'donante' };
  var r = cuentas.revisarLogin(bueno);
  assert.strictEqual(r.error, '');
  assert.strictEqual(r.datos.correo, 'prueba@gmail.com');

  assert.notStrictEqual(cuentas.revisarLogin({ correo: 'a@gmail.com', password: 'x', rol: 'admin' }).error, '');
  assert.notStrictEqual(cuentas.revisarLogin({ correo: 'a@gmail.com', password: '', rol: 'donante' }).error, '');
  assert.notStrictEqual(cuentas.revisarLogin({ correo: "' or 1=1 --", password: 'x', rol: 'donante' }).error, '');
});

test('contacto', function () {
  var bueno = { nombre: 'Ana Pérez', correo: 'ana@gmail.com', asunto: 'Tengo una duda', mensaje: 'Quiero saber cómo donar ropa.' };
  assert.strictEqual(cuentas.revisarContacto(bueno).error, '');

  assert.notStrictEqual(cuentas.revisarContacto({ nombre: 'Ana', correo: 'ana@gmail.com', asunto: 'Tengo una duda', mensaje: 'Hola.' }).error, '');
  assert.notStrictEqual(cuentas.revisarContacto({ nombre: 'Ana', correo: 'ana@gmail.com', asunto: 'Tengo una duda', mensaje: 'a'.repeat(1001) }).error, '');
  assert.notStrictEqual(cuentas.revisarContacto({ nombre: 'Ana', correo: 'ana@gmail.com', asunto: 'Inventado', mensaje: 'Mensaje de prueba aquí.' }).error, '');
  assert.notStrictEqual(cuentas.revisarContacto({ nombre: 'Ana', correo: 'ana@gmail.com', asunto: 'Otro', mensaje: '<script>alert(1)</script>' }).error, '');
});
