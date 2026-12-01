// Envío de correos. Hay tres modos, según las variables del .env:
//   brevo   -> si existe BREVO_API_KEY (funciona en Render).
//   smtp    -> si existen SMTP_USUARIO y SMTP_CONTRASENA (Gmail, solo en su computadora).
//   archivo -> si no hay nada configurado: el correo se guarda como .txt en correos_enviados/
//              (sirve para desarrollar; no llega a ningún buzón).
// Un correo puede llevar archivos adjuntos (por ejemplo, el comprobante en PDF).
require('./entorno');
var fs = require('fs');
var path = require('path');

var CARPETA_CORREOS = path.join(__dirname, '..', 'correos_enviados');
var TIEMPO_MAXIMO_MS = 5000;

function modoCorreo() {
  if (process.env.BREVO_API_KEY) {
    return 'brevo';
  }
  if (process.env.SMTP_USUARIO && process.env.SMTP_CONTRASENA) {
    return 'smtp';
  }
  return 'archivo';
}

function remitente() {
  return process.env.CORREO_REMITENTE || process.env.SMTP_USUARIO || 'no-responder@revive.mx';
}

function dos(numero) {
  if (numero < 10) {
    return '0' + numero;
  }
  return String(numero);
}

function marcaDeTiempo() {
  var d = new Date();
  return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()) + ' ' +
    dos(d.getHours()) + ':' + dos(d.getMinutes()) + ':' + dos(d.getSeconds());
}

// mensaje = { para, asunto, texto, adjuntos: [{ nombre, contenido (Buffer) }] }
async function enviarConBrevo(mensaje) {
  var cuerpo = {
    sender: { name: 'Revive', email: remitente() },
    to: [{ email: mensaje.para }],
    subject: mensaje.asunto,
    textContent: mensaje.texto
  };

  if (mensaje.adjuntos && mensaje.adjuntos.length > 0) {
    cuerpo.attachment = [];
    for (var i = 0; i < mensaje.adjuntos.length; i++) {
      cuerpo.attachment.push({
        name: mensaje.adjuntos[i].nombre,
        content: mensaje.adjuntos[i].contenido.toString('base64')
      });
    }
  }

  var respuesta = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': process.env.BREVO_API_KEY, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify(cuerpo),
    signal: AbortSignal.timeout(TIEMPO_MAXIMO_MS)
  });

  if (!respuesta.ok) {
    throw new Error('Brevo respondió ' + respuesta.status + ': ' + (await respuesta.text()));
  }
}

async function enviarConSmtp(mensaje) {
  // nodemailer solo se carga si se usa este modo.
  var nodemailer = require('nodemailer');
  var puerto = Number(process.env.SMTP_PUERTO || 465);

  var transporte = nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port: puerto,
    secure: puerto === 465,
    auth: { user: process.env.SMTP_USUARIO, pass: process.env.SMTP_CONTRASENA },
    connectionTimeout: TIEMPO_MAXIMO_MS
  });

  var datos = {
    from: 'Revive <' + remitente() + '>',
    to: mensaje.para,
    subject: mensaje.asunto,
    text: mensaje.texto
  };

  if (mensaje.adjuntos && mensaje.adjuntos.length > 0) {
    datos.attachments = [];
    for (var i = 0; i < mensaje.adjuntos.length; i++) {
      datos.attachments.push({ filename: mensaje.adjuntos[i].nombre, content: mensaje.adjuntos[i].contenido });
    }
  }

  await transporte.sendMail(datos);
}

// Modo de desarrollo: guarda el correo como .txt (y los adjuntos junto a él).
function guardarEnArchivo(mensaje) {
  fs.mkdirSync(CARPETA_CORREOS, { recursive: true });

  var fecha = marcaDeTiempo();
  var base = fecha.replace(/[: ]/g, '-') + '_' + mensaje.para.replace(/[^\w.@-]/g, '_');
  var lineasAdjuntos = '';

  if (mensaje.adjuntos) {
    for (var i = 0; i < mensaje.adjuntos.length; i++) {
      var nombreAdjunto = base + '_' + mensaje.adjuntos[i].nombre.replace(/[^\w.-]/g, '_');
      fs.writeFileSync(path.join(CARPETA_CORREOS, nombreAdjunto), mensaje.adjuntos[i].contenido);
      lineasAdjuntos = lineasAdjuntos + 'Adjunto: ' + nombreAdjunto + '\n';
    }
  }

  fs.writeFileSync(
    path.join(CARPETA_CORREOS, base + '.txt'),
    'De: ' + remitente() + '\nPara: ' + mensaje.para + '\nFecha: ' + fecha + '\nAsunto: ' + mensaje.asunto + '\n' +
    lineasAdjuntos + '\n' + mensaje.texto + '\n'
  );
}

// Envía el correo con el modo configurado.
async function enviarCorreo(mensaje) {
  var modo = modoCorreo();
  if (modo === 'brevo') {
    return enviarConBrevo(mensaje);
  }
  if (modo === 'smtp') {
    return enviarConSmtp(mensaje);
  }
  return guardarEnArchivo(mensaje);
}

module.exports = { enviarCorreo: enviarCorreo, modoCorreo: modoCorreo };
