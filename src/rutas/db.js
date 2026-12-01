// Conexión a PostgreSQL (Supabase) mediante un pool de conexiones del paquete pg.
// Un Pool reutiliza hasta 5 conexiones abiertas. No se abre una conexión por consulta
// porque es lento y el plan gratuito de Supabase permite pocas conexiones.
// La dirección de la base se lee de DATABASE_URL (archivo .env).