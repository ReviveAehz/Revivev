// sesion.js
// Funciones compartidas por todas las páginas para hablar con el servidor (/api)
// y para saber si hay una sesión abierta.
//
// Funciones principales:
//   Sesion.pedir(metodo, url, cuerpo, alTerminar)   llama al servidor y avisa el resultado.
//   Sesion.consultar(alTerminar)                    pregunta quién tiene la sesión abierta.
//   Sesion.cerrar()                                 cierra la sesión y regresa al inicio.
//   Sesion.proteger(rol, alListo)                   para los paneles: deja pasar solo a ese rol.
//   Sesion.subirArchivo(proposito, archivo, alTerminar)   sube un archivo a la base de datos.

var Sesion = {};

// Aquí se guarda la persona que tiene la sesión abierta (o null).
Sesion.usuario = null;

// ----------------------------------------------------------------------------
// Llamadas al servidor
// ----------------------------------------------------------------------------

// Hace una petición al servidor.
//   metodo: 'GET', 'POST', 'PUT' o 'DELETE'
//   url: por ejemplo '/api/login'
//   cuerpo: los datos a enviar (un objeto) o null
//   alTerminar(error, datos): error es un texto (o null) y datos es la respuesta del servidor.
Sesion.pedir = function (metodo, url, cuerpo, alTerminar) {
  var opciones = {
    method: metodo,
    credentials: 'same-origin',   // envía la cookie de la sesión
    headers: {}
  };

  if (cuerpo !== null && cuerpo !== undefined) {
    opciones.headers['Content-Type'] = 'application/json';
    opciones.body = JSON.stringify(cuerpo);
  }

  fetch(url, opciones)
    .then(function (respuesta) {
      // Se lee la respuesta como texto y luego se intenta convertir a JSON.
      return respuesta.text().then(function (texto) {
        var datos = null;
        try {
          datos = JSON.parse(texto);
        } catch (e) {
          datos = null;
        }

        if (!respuesta.ok) {
          var mensaje = 'No pudimos completar la operación. Intenta de nuevo.';
          if (datos && datos.error) {
            mensaje = datos.error;
          }
          alTerminar(mensaje, datos);
          return;
        }
        alTerminar(null, datos);
      });
    })
    .catch(function () {
      alTerminar('No pudimos conectar con el servidor. Revisa tu conexión e intenta de nuevo.', null);
    });
};

// ----------------------------------------------------------------------------
// Sesión
// ----------------------------------------------------------------------------

// Pregunta al servidor quién tiene la sesión abierta. alTerminar(usuario) recibe null si nadie.
Sesion.consultar = function (alTerminar) {
  Sesion.pedir('GET', '/api/yo', null, function (error, datos) {
    if (error || !datos || !datos.usuario) {
      Sesion.usuario = null;
    } else {
      Sesion.usuario = datos.usuario;
    }
    alTerminar(Sesion.usuario);
  });
};

// Página a la que le corresponde cada rol.
Sesion.paginaDe = function (rol) {
  if (rol === 'centro') {
    return 'centro.html';
  }
  return 'donante.html';
};

// Cierra la sesión en el servidor y regresa a la página de inicio.
Sesion.cerrar = function () {
  Sesion.pedir('POST', '/api/logout', {}, function () {
    location.replace('index.html');
  });
};

// Para donante.html y centro.html: si no hay sesión (o es de otro rol) manda a la persona a donde corresponde.
// Si todo está bien muestra la página y llama a alListo(usuario).
Sesion.proteger = function (rolEsperado, alListo) {
  // El enlace "Cerrar sesión" del menú lateral apunta a index.html: se cambia por el cierre real.
  var enlaces = document.querySelectorAll('.lateral nav a[href="index.html"]');
  for (var i = 0; i < enlaces.length; i++) {
    enlaces[i].addEventListener('click', function (evento) {
      evento.preventDefault();
      Sesion.cerrar();
    });
  }

  // Si la persona regresa con el botón "atrás" no debe ver una página vieja.
  window.addEventListener('pageshow', function (evento) {
    if (evento.persisted) {
      location.reload();
    }
  });

  Sesion.consultar(function (usuario) {
    if (usuario === null) {
      location.replace('index.html');
      return;
    }
    if (usuario.rol !== rolEsperado) {
      location.replace(Sesion.paginaDe(usuario.rol));
      return;
    }
    document.body.style.visibility = 'visible';
    alListo(usuario);
  });
};

// ----------------------------------------------------------------------------
// Archivos
// ----------------------------------------------------------------------------

// Lee un archivo elegido y lo convierte a texto base64. alTerminar(error, base64)
Sesion.leerArchivo = function (archivo, alTerminar) {
  var lector = new FileReader();
  lector.onload = function () {
    // El resultado es "data:image/png;base64,AAAA..."; solo interesa lo que va después de la coma.
    var texto = String(lector.result);
    var coma = texto.indexOf(',');
    alTerminar(null, texto.slice(coma + 1));
  };
  lector.onerror = function () {
    alTerminar('No se pudo leer el archivo.', null);
  };
  lector.readAsDataURL(archivo);
};

// Sube un archivo al servidor, que lo guarda en la base de datos.
//   proposito: 'foto_donante', 'logo_centro', 'comprobante_domicilio' o 'identificacion'
//   archivo: el File del <input type="file">
// Si no se eligió archivo (archivo es undefined) termina sin error y sin hacer nada.
Sesion.subirArchivo = function (proposito, archivo, alTerminar) {
  if (!archivo) {
    alTerminar(null, null);
    return;
  }

  Sesion.leerArchivo(archivo, function (error, base64) {
    if (error) {
      alTerminar(error, null);
      return;
    }
    Sesion.pedir('POST', '/api/archivos', {
      proposito: proposito,
      nombre: archivo.name,
      tipo: archivo.type,
      datos: base64
    }, alTerminar);
  });
};

// ----------------------------------------------------------------------------
// Avisos en los formularios
// ----------------------------------------------------------------------------

// Muestra (o quita) un mensaje en un formulario, encima del botón de enviar.
Sesion.aviso = function (formulario, mensaje) {
  var parrafo = formulario.querySelector('.aviso');

  if (!parrafo) {
    parrafo = document.createElement('p');
    parrafo.className = 'aviso';
    parrafo.setAttribute('role', 'alert');
    var boton = formulario.querySelector('button[type=submit]');
    boton.parentNode.insertBefore(parrafo, boton);
  }
  parrafo.textContent = mensaje || '';
  parrafo.hidden = !mensaje;
};
