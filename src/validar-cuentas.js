// Revisa los datos de registro, inicio de sesión y contacto que llegan al servidor.
// Usa las MISMAS funciones que el navegador (public/js/validaciones.js): el navegador se puede
// manipular, por eso el servidor siempre vuelve a revisar todo.
//
// Cada función devuelve { error, datos }:
//   error: texto con el primer problema encontrado ('' si todo está bien).
//   datos: los valores ya limpios y listos para guardar.
var Validar = require('../public/js/validaciones');

// Devuelve el primer mensaje de error de una lista de revisiones (o '' si todas pasan).
function primerError(mensajes) {
  for (var i = 0; i < mensajes.length; i++) {
    if (mensajes[i] !== '') {
      return mensajes[i];
    }
  }
  return '';
}

// Convierte cualquier valor en texto limpio (sin espacios de más). Si no es texto devuelve ''.
function texto(valor) {
  if (typeof valor !== 'string') {
    return '';
  }
  return Validar.limpiar(valor);
}

// ---------- Registro de donante ----------
function revisarDonante(cuerpo) {
  cuerpo = cuerpo || {};

  var datos = {
    nombre: texto(cuerpo.nombre),
    apellidoPaterno: texto(cuerpo.apellido_paterno),
    apellidoMaterno: texto(cuerpo.apellido_materno),
    fechaNacimiento: texto(cuerpo.fecha_nacimiento),
    correo: Validar.normalizarCorreo(typeof cuerpo.correo === 'string' ? cuerpo.correo : ''),
    ubicacion: texto(cuerpo.ubicacion),
    telefono: texto(cuerpo.telefono),
    contrasena: typeof cuerpo.password === 'string' ? cuerpo.password : '',
    confirmacion: typeof cuerpo.password2 === 'string' ? cuerpo.password2 : ''
  };

  var error = primerError([
    Validar.nombrePersona(cuerpo.nombre, 'Nombre', 80),
    Validar.nombrePersona(cuerpo.apellido_paterno, 'Apellido paterno', 80),
    Validar.nombrePersona(cuerpo.apellido_materno, 'Apellido materno', 80),
    Validar.fechaNacimiento(cuerpo.fecha_nacimiento),
    Validar.correo(cuerpo.correo),
    Validar.ubicacion(cuerpo.ubicacion, 'Ubicación', 150),
    Validar.telefono(cuerpo.telefono, false),
    Validar.contrasena(datos.contrasena),
    Validar.confirmacion(datos.contrasena, datos.confirmacion)
  ]);

  // El teléfono se guarda solo con dígitos.
  if (datos.telefono !== '') {
    datos.telefono = Validar.soloLosDigitos(datos.telefono);
  }
  return { error: error, datos: datos };
}

// ---------- Registro de centro ----------
// tiposCentro: no se revisa aquí contra el catálogo; la ruta lo comprueba en la base de datos.
function revisarCentro(cuerpo) {
  cuerpo = cuerpo || {};

  var datos = {
    nombre: texto(cuerpo.establecimiento),
    tipoId: texto(String(cuerpo.tipo_id === undefined ? '' : cuerpo.tipo_id)),
    horario: texto(cuerpo.horario),
    ubicacion: texto(cuerpo.ubicacion),
    descripcion: texto(cuerpo.descripcion),
    responsable: texto(cuerpo.responsable),
    telefono: texto(cuerpo.telefono),
    correo: Validar.normalizarCorreo(typeof cuerpo.correo === 'string' ? cuerpo.correo : ''),
    banco: texto(cuerpo.banco),
    titular: texto(cuerpo.titular),
    clabe: texto(cuerpo.clabe),
    contrasena: typeof cuerpo.password === 'string' ? cuerpo.password : '',
    confirmacion: typeof cuerpo.password2 === 'string' ? cuerpo.password2 : ''
  };

  var error = primerError([
    Validar.nombreEstablecimiento(cuerpo.establecimiento),
    Validar.idNumerico(datos.tipoId, 'Tipo de centro'),
    Validar.horario(cuerpo.horario, true),
    Validar.ubicacion(cuerpo.ubicacion, 'Ubicación', 255),
    Validar.textoLibre(cuerpo.descripcion, { etiqueta: 'Descripción', maximo: 500, obligatorio: false, maxPalabras: 500 }),
    Validar.nombrePersona(cuerpo.responsable, 'Responsable', 120),
    Validar.telefono(cuerpo.telefono, true),
    Validar.correo(cuerpo.correo),
    Validar.contrasena(datos.contrasena),
    Validar.confirmacion(datos.contrasena, datos.confirmacion)
  ]);

  // Los datos de banco son opcionales, pero si se llena uno se necesitan los tres.
  if (error === '') {
    var llenos = 0;
    if (datos.banco !== '') { llenos = llenos + 1; }
    if (datos.titular !== '') { llenos = llenos + 1; }
    if (datos.clabe !== '') { llenos = llenos + 1; }

    if (llenos > 0 && llenos < 3) {
      error = 'Para recibir transferencias llena banco, titular y CLABE, o deja los tres vacíos.';
    }
    if (llenos === 3) {
      error = primerError([
        Validar.nombreCorto(cuerpo.banco, 'Banco', 60, true),
        Validar.nombreCorto(cuerpo.titular, 'Titular', 120, true),
        Validar.clabe(cuerpo.clabe, true)
      ]);
    }
  }

  if (datos.telefono !== '') {
    datos.telefono = Validar.soloLosDigitos(datos.telefono);
  }
  return { error: error, datos: datos };
}

// ---------- Inicio de sesión ----------
function revisarLogin(cuerpo) {
  cuerpo = cuerpo || {};

  var datos = {
    correo: Validar.normalizarCorreo(typeof cuerpo.correo === 'string' ? cuerpo.correo : ''),
    contrasena: typeof cuerpo.password === 'string' ? cuerpo.password : '',
    rol: typeof cuerpo.rol === 'string' ? cuerpo.rol : ''
  };

  var error = primerError([
    Validar.correo(cuerpo.correo),
    Validar.seleccion(datos.rol, ['donante', 'centro'], 'el tipo de cuenta')
  ]);

  // En el login no se aplican las reglas de contraseña nueva, solo que no esté vacía ni sea enorme.
  if (error === '') {
    if (datos.contrasena === '') {
      error = 'Contraseña: es obligatoria.';
    } else if (datos.contrasena.length > 64) {
      error = 'Correo o contraseña incorrectos.';
    }
  }
  return { error: error, datos: datos };
}

// ---------- Formulario de contacto ----------
var ASUNTOS = [
  'Quiero donar',
  'Quiero registrar mi centro de acopio',
  'Tengo una duda',
  'Otro'
];

function revisarContacto(cuerpo) {
  cuerpo = cuerpo || {};

  var datos = {
    nombre: texto(cuerpo.nombre),
    correo: Validar.normalizarCorreo(typeof cuerpo.correo === 'string' ? cuerpo.correo : ''),
    asunto: texto(cuerpo.asunto),
    mensaje: texto(cuerpo.mensaje)
  };

  var error = primerError([
    Validar.nombrePersona(cuerpo.nombre, 'Nombre', 100),
    Validar.correo(cuerpo.correo),
    Validar.seleccion(datos.asunto, ASUNTOS, 'el asunto'),
    Validar.textoLibre(cuerpo.mensaje, { etiqueta: 'Mensaje', minimo: 10, maximo: 1000, obligatorio: true })
  ]);
  return { error: error, datos: datos };
}

module.exports = {
  revisarDonante: revisarDonante,
  revisarCentro: revisarCentro,
  revisarLogin: revisarLogin,
  revisarContacto: revisarContacto,
  ASUNTOS: ASUNTOS
};
