// Límites de solicitudes: evitan que una misma persona sature el servidor
// (por ejemplo, un programa que manda miles de peticiones por minuto).
// Los contadores se guardan en la memoria del servidor. NO bloquean cuentas:
// solo piden esperar unos segundos y la persona puede volver a intentar.

var MINUTO = 60 * 1000;
var MAXIMO_CLAVES = 50000;   // tope de claves para no agotar la memoria

var contadores = [];

// Un contador cuenta cuántas veces aparece una clave (por ejemplo, una IP) dentro de una ventana de tiempo.
function Contador(ventanaMs, maximo) {
  this.ventanaMs = ventanaMs;
  this.maximo = maximo;
  this.registros = {};   // clave -> { conteo, inicio }
  this.total = 0;
  contadores.push(this);
}

// Devuelve el registro de la clave si su ventana sigue abierta.
Contador.prototype.vigente = function (clave, ahora) {
  var registro = this.registros[clave];
  if (!registro) {
    return null;
  }
  if (ahora - registro.inicio >= this.ventanaMs) {
    return null;
  }
  return registro;
};

// Suma una solicitud y devuelve los segundos que hay que esperar (0 si todavía puede pasar).
Contador.prototype.registrar = function (clave) {
  var ahora = Date.now();
  var registro = this.vigente(clave, ahora);

  if (registro) {
    registro.conteo = registro.conteo + 1;
    if (registro.conteo > this.maximo) {
      return Math.ceil((registro.inicio + this.ventanaMs - ahora) / 1000);
    }
    return 0;
  }

  if (this.total >= MAXIMO_CLAVES) {
    this.limpiar();
  }
  if (this.total >= MAXIMO_CLAVES) {
    this.registros = {};
    this.total = 0;
  }
  if (!this.registros[clave]) {
    this.total = this.total + 1;
  }
  this.registros[clave] = { conteo: 1, inicio: ahora };
  return 0;
};

// Borra los registros cuya ventana ya terminó.
Contador.prototype.limpiar = function () {
  var ahora = Date.now();
  for (var clave in this.registros) {
    if (ahora - this.registros[clave].inicio >= this.ventanaMs) {
      delete this.registros[clave];
      this.total = this.total - 1;
    }
  }
};

// Cada minuto se limpian todos los contadores.
setInterval(function () {
  for (var i = 0; i < contadores.length; i++) {
    contadores[i].limpiar();
  }
}, MINUTO).unref();

// Crea un filtro de Express que limita las solicitudes.
// opciones: { ventanaMs, maximo, mensaje, clave (función que recibe req) }
function limitar(opciones) {
  var contador = new Contador(opciones.ventanaMs, opciones.maximo);
  var mensaje = opciones.mensaje || 'Demasiadas solicitudes. Espere unos segundos e intente de nuevo.';

  return function (req, res, next) {
    var clave = req.ip;
    if (opciones.clave) {
      clave = opciones.clave(req);
    }

    var segundos = contador.registrar(clave);
    if (segundos > 0) {
      console.warn('[429] ' + req.method + ' ' + req.originalUrl + ' IP ' + req.ip + ' espera ' + segundos + ' s');
      res.setHeader('Retry-After', String(segundos));
      return res.status(429).json({ error: mensaje, reintentarEn: segundos });
    }
    next();
  };
}

// Todas las rutas /api: 300 solicitudes por minuto por IP.
var limiteGeneral = limitar({ ventanaMs: MINUTO, maximo: 300 });

// Cambios (POST, PUT, DELETE) de una persona con sesión: 60 por minuto.
var limiteEscrituraPorUsuario = limitar({
  ventanaMs: MINUTO,
  maximo: 60,
  clave: function (req) { return 'usuario:' + req.session.usuario.id; }
});

// Inicio de sesión: 30 intentos por minuto por IP (no bloquea la cuenta).
var limiteInicioSesion = limitar({ ventanaMs: MINUTO, maximo: 30 });

// Registro de cuentas nuevas: 20 por hora por IP.
var limiteRegistro = limitar({ ventanaMs: 60 * MINUTO, maximo: 20 });

// Recuperar contraseña: 5 solicitudes cada 15 minutos por IP.
var limiteRecuperar = limitar({ ventanaMs: 15 * MINUTO, maximo: 5 });

// Mensajes del formulario de contacto: 5 por hora por IP.
var limiteContacto = limitar({
  ventanaMs: 60 * MINUTO,
  maximo: 5,
  mensaje: 'Ya enviaste varios mensajes. Intenta de nuevo más tarde.'
});

// Subida de archivos: 30 por hora por persona.
var limiteArchivos = limitar({
  ventanaMs: 60 * MINUTO,
  maximo: 30,
  clave: function (req) { return 'archivos:' + req.session.usuario.id; }
});

module.exports = {
  limiteGeneral: limiteGeneral,
  limiteEscrituraPorUsuario: limiteEscrituraPorUsuario,
  limiteInicioSesion: limiteInicioSesion,
  limiteRegistro: limiteRegistro,
  limiteRecuperar: limiteRecuperar,
  limiteContacto: limiteContacto,
  limiteArchivos: limiteArchivos
};
