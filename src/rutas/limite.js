// Límites de solicitudes: evitan que una misma persona sature el servidor
// (por ejemplo, un programa que manda miles de peticiones por minuto).
// Los contadores se guardan en la memoria del servidor. NO bloquean cuentas:
// solo piden esperar unos segundos y la persona puede volver a intentar.