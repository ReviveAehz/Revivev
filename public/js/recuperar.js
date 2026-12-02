// recuperar.js
// Ventana "¿Olvidaste tu contraseña?" de index.html.
// Paso 1: se pide el código al correo (POST /api/recuperar/solicitar).
// Paso 2: se escribe el código y la contraseña nueva (POST /api/recuperar/confirmar).

var ventanaRec = document.getElementById('recuperar');
var formRec1 = document.getElementById('form-rec1');
var formRec2 = document.getElementById('form-rec2');
var campoRecCorreo = document.getElementById('rec-correo');
var campoRecCodigo = document.getElementById('rec-codigo');
var campoRecPass = document.getElementById('rec-pass');
var campoRecPass2 = document.getElementById('rec-pass2');

// Abre la ventana (cerrando antes la de inicio de sesión) en el paso 1.
document.getElementById('abrir-recuperar').addEventListener('click', function (evento) {
  evento.preventDefault();
  document.getElementById('login').close();
  formRec1.reset();
  formRec2.reset();
  formRec1.hidden = false;
  formRec2.hidden = true;
  Validar.limpiarErrores(formRec1);
  Validar.limpiarErrores(formRec2);
  Sesion.aviso(formRec1, '');
  Sesion.aviso(formRec2, '');
  ventanaRec.showModal();
});

document.querySelector('[data-cerrar-recuperar]').addEventListener('click', function () {
  ventanaRec.close();
});

function revisarRecCorreo() { return Validar.correo(campoRecCorreo.value); }
function revisarRecCodigo() {
  if (!/^[0-9]{8}$/.test(Validar.limpiar(campoRecCodigo.value))) {
    return 'Código: debe tener 8 dígitos.';
  }
  return '';
}
function revisarRecPass() { return Validar.contrasena(campoRecPass.value); }
function revisarRecPass2() { return Validar.confirmacion(campoRecPass.value, campoRecPass2.value); }

Validar.vigilar(campoRecCorreo, revisarRecCorreo);
Validar.vigilar(campoRecCodigo, revisarRecCodigo);
Validar.vigilar(campoRecPass, revisarRecPass);
Validar.vigilar(campoRecPass2, revisarRecPass2);

// Paso 1: pedir el código.
formRec1.addEventListener('submit', function (evento) {
  evento.preventDefault();
  var boton = formRec1.querySelector('button[type=submit]');
  Sesion.aviso(formRec1, '');
  if (!Validar.probarCampo(campoRecCorreo, revisarRecCorreo)) {
    return;
  }
  boton.disabled = true;
  Sesion.pedir('POST', '/api/recuperar/solicitar', { correo: campoRecCorreo.value }, function (error, datos) {
    boton.disabled = false;
    if (error) {
      Sesion.aviso(formRec1, error);
      return;
    }
    formRec1.hidden = true;
    formRec2.hidden = false;
    Sesion.aviso(formRec2, datos.mensaje);
  });
});

// Paso 2: cambiar la contraseña.
formRec2.addEventListener('submit', function (evento) {
  evento.preventDefault();
  var boton = formRec2.querySelector('button[type=submit]');
  Sesion.aviso(formRec2, '');

  var bien1 = Validar.probarCampo(campoRecCodigo, revisarRecCodigo);
  var bien2 = Validar.probarCampo(campoRecPass, revisarRecPass);
  var bien3 = Validar.probarCampo(campoRecPass2, revisarRecPass2);
  if (!bien1 || !bien2 || !bien3) {
    return;
  }
  boton.disabled = true;
  Sesion.pedir('POST', '/api/recuperar/confirmar', {
    correo: campoRecCorreo.value,
    codigo: Validar.limpiar(campoRecCodigo.value),
    nueva: campoRecPass.value,
    nueva2: campoRecPass2.value
  }, function (error) {
    boton.disabled = false;
    if (error) {
      Sesion.aviso(formRec2, error);
      return;
    }
    ventanaRec.close();
    document.getElementById('login').showModal();
    Sesion.aviso(document.getElementById('form-login'), 'Contraseña cambiada. Ya puedes iniciar sesión.');
  });
});
