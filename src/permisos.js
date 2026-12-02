// Funciones para saber quién está usando el sistema (sesión y rol).
// Las rutas las usan como filtros: si la persona no cumple, el servidor responde 401 o 403
// y la ruta ni siquiera se ejecuta.

// Deja pasar solo a quien ya inició sesión.
function exigirSesion(req, res, next) {
  if (!req.session || !req.session.usuario) {
    return res.status(401).json({ error: 'Debes iniciar sesión para continuar.' });
  }
  next();
}

// Crea un filtro que deja pasar solo a un rol: 'donante' o 'centro'.
// Ejemplo: router.get('/inventario', exigirRol('donante'), ...)
function exigirRol(rol) {
  return function (req, res, next) {
    if (!req.session || !req.session.usuario) {
      return res.status(401).json({ error: 'Debes iniciar sesión para continuar.' });
    }
    if (req.session.usuario.rol !== rol) {
      return res.status(403).json({ error: 'No tienes permiso para hacer esto.' });
    }
    next();
  };
}

// Abre una sesión nueva. Primero se destruye la anterior (regenerate) para evitar
// que alguien reutilice un identificador de sesión viejo (ataque de "fijación de sesión").
function iniciarSesion(req, usuario) {
  return new Promise(function (resolver, rechazar) {
    req.session.regenerate(function (error) {
      if (error) {
        return rechazar(error);
      }
      req.session.usuario = usuario;
      req.session.save(function (error2) {
        if (error2) {
          return rechazar(error2);
        }
        resolver();
      });
    });
  });
}

// Cierra la sesión: se borra de la tabla "sesion" y se quita la cookie del navegador.
function cerrarSesion(req, res) {
  return new Promise(function (resolver, rechazar) {
    req.session.destroy(function (error) {
      if (error) {
        return rechazar(error);
      }
      res.clearCookie('connect.sid');
      resolver();
    });
  });
}

module.exports = {
  exigirSesion: exigirSesion,
  exigirRol: exigirRol,
  iniciarSesion: iniciarSesion,
  cerrarSesion: cerrarSesion
};
