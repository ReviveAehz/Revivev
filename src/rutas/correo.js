// Envío de correos. Hay tres modos, según las variables del .env:
//   brevo   -> si existe BREVO_API_KEY (funciona en Render).
//   smtp    -> si existen SMTP_USUARIO y SMTP_CONTRASENA (Gmail, solo en su computadora).
//   archivo -> si no hay nada configurado: el correo se guarda como .txt en correos_enviados/
//              (sirve para desarrollar; no llega a ningún buzón).
// Un correo puede llevar archivos adjuntos (por ejemplo, el comprobante en PDF).