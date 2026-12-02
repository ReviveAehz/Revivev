# Revive

Plataforma web que conecta a **donantes** con **centros de acopio**: la persona registra lo que quiere donar (artículos o dinero), elige un centro, agenda la entrega y el centro confirma que la recibió.

Proyecto escolar del **Equipo 7 · grupo 5IV8 · CECyT 9 «Juan de Dios Bátiz» · IPN**.

🔗 Sitio en línea: [https://revivev.onrender.com/]

> El sitio está en el plan gratuito de Render: si lleva un rato sin visitas, la primera carga puede tardar cerca de un minuto.

---

## Equipo

| Integrante | Rol |
|  Hernández Villasana Guillermo Adrian  | Líder del equipo |
| Anteliz Martinez Asael | Programador (Programador ) |
| Espinoza Solis Mairely Itzel | [Analista] |
| Zepeda Morales Patricio Antonio | [Diseñador] |


Profesor: [Jaime Minor Gomez] · Materia: [materia] · Entrega: [02/12/2026]

---

## Objetivo

Facilitar que las personas donen a centros de ayuda de forma ordenada y confiable, y que los centros puedan organizar, confirmar y dar seguimiento a lo que reciben.

### Objetivos específicos
- Permitir que un donante lleve su inventario de artículos y los done a un centro con fecha y hora de entrega.
- Permitir donaciones en dinero por transferencia, con confirmación del centro.
- Permitir que el centro confirme las donaciones recibidas y envíe mensajes de agradecimiento con fotos.
- Mostrar al público los centros de acopio verificados, con sus necesidades urgentes.
- Guardar toda la información en una base de datos relacional y no en archivos.

---

## Tipos de usuario

| Tipo | Qué puede hacer |
|---|---|
| **Visitante** | Ver la página, la lista de centros aprobados y escribir desde «Contáctanos». |
| **Donante** | Llevar su inventario, donar artículos y dinero, ver el estado de sus donaciones, rachas y logros, y los mensajes de impacto. |
| **Centro de acopio** | Recibir donantes en su bandeja, confirmar donaciones, confirmar transferencias, publicar insumos urgentes y enviar mensajes con fotos. |

No hay usuario administrador: los centros nuevos quedan «pendientes» y el equipo los aprueba desde la terminal con `npm run aprobar-centro`.

---

## Tecnologías

| Capa | Tecnología |
|---|---|
| Navegador | HTML, CSS y JavaScript básico (sin frameworks) |
| Servidor | Node.js + Express |
| Base de datos | PostgreSQL en Supabase (conexión con el paquete `pg`) |
| Sesiones y contraseñas | `express-session` guardado en la base y `bcryptjs` |
| Correo | Brevo (API) o Gmail por SMTP con `nodemailer` |
| PDF | jsPDF |
| Despliegue | Render (servidor) y Supabase (base de datos) |


## Estructura del proyecto

```
Revivev/
├── base_de_datos/
│   ├── revive_base_de_datos.sql      Crea las tablas, reglas, triggers y catálogos
│   ├── pruebas_base_de_datos.sql     59 pruebas de las reglas (termina en ROLLBACK)
│   └── datos_prueba.sql              Cuentas y donaciones de demostración
├── public/                           Páginas y JavaScript del navegador
│   ├── index.html, donante.html, centro.html, centros.html
│   ├── css/
│   ├── js/                           validaciones, sesión, ayudas y un archivo por página
│   └── lib/                          jsPDF
├── src/                              Servidor
│   ├── server.js                     Punto de entrada
│   ├── db.js, entorno.js             Conexión a la base y variables del .env
│   ├── rutas/                        Una carpeta de rutas de la API por tema
│   └── ...                           sesiones, permisos, límites, correo, comprobante
├── scripts/aprobar_centro.js         Aprobar o rechazar centros
├── tests/                            Pruebas automáticas
├── docs/                             Documentación
└── package.json
```

---

## Base de datos

- 26 tablas, con llaves foráneas y reglas `CHECK`.
- 14 triggers que hacen cumplir las reglas del negocio (por ejemplo: caducidad obligatoria en alimentos, orden de los estados de entrega, mínimo 2 contactos para aprobar un centro).
- Los catálogos (tipos de centro, categorías y 108 artículos) están en tablas y llegan al navegador por `GET /api/catalogos`.
- Las fotos y documentos se guardan en la base (tabla `archivos`).
- Las sesiones se guardan en la tabla `sesion`.

---

## Seguridad

- Contraseñas con bcrypt; la base rechaza cualquier valor que no tenga forma de hash.
- Todas las consultas SQL usan parámetros (`$1`, `$2`), sin pegar texto del usuario en el SQL.
- Cada dato se valida tres veces: en el navegador, en el servidor (con las mismas funciones) y en la base de datos.
- Se rechazan patrones de inyección (SQL, HTML, scripts y rutas) y los textos se muestran con `textContent`.
- Cookie de sesión `httpOnly`, id de sesión nuevo en cada inicio de sesión y límites de solicitudes por IP y por usuario.
- Archivos: máximo 5 MB, tipo y extensión permitidos y revisión de los bytes iniciales del archivo.

---

## Cómo ejecutarlo en tu computadora

Requisitos: Node.js 20 o superior y un proyecto de Supabase.

1. Clona el repositorio e instala:
   ```bash
   git clone https://github.com/ReviveAehz/Revivev.git
   cd Revivev
   npm install
   ```
2. En Supabase → **SQL Editor**, ejecuta primero `base_de_datos/revive_base_de_datos.sql` y después (opcional) `base_de_datos/datos_prueba.sql`.
3. Copia `.env.ejemplo` a `.env` y llena:
   ```
   DATABASE_URL=postgresql://postgres.xxxx:CONTRASENA@aws-0-REGION.pooler.supabase.com:5432/postgres
   PUERTO=3000
   SESION_SECRETO=un-texto-largo-y-aleatorio
   ```
   Usa la cadena **Session pooler** y una contraseña de solo letras y números.
4. Inicia el servidor:
   ```bash
   npm start
   ```
5. Abre `http://localhost:3000` y revisa `http://localhost:3000/api/salud`.



## Cuentas de demostración

Se crean con `datos_prueba.sql`. Todas usan la contraseña `Revive2026`.

| Rol | Correo |
|---|---|
| Donante | `ana.donante@gmail.com` |
| Donante | `luis.donante@hotmail.com` |
| Centro (aprobado) | `casahogar@gmail.com` |
| Centro (aprobado) | `comedor@gmail.com` |
| Centro (aprobado) | `albergue@hotmail.com` |
| Centro (pendiente) | `nuevocentro@gmail.com` |

---

## API

La API REST propia está en `src/rutas/` y la consume el navegador con `fetch`. Principales grupos:

| Grupo | Rutas |
|---|---|
| Público | `GET /api/catalogos`, `GET /api/centros`, `POST /api/contacto` |
| Sesión | `POST /api/registro/donante`, `/api/registro/centro`, `/api/login`, `/api/logout`, `GET /api/yo` |
| Recuperar contraseña | `POST /api/recuperar/solicitar`, `/api/recuperar/confirmar` |
| Donante | `/api/donante/perfil`, `/articulos`, `/donaciones`, `/transferencias`, `/impacto` |
| Centro | `/api/centro/perfil`, `/bandeja`, `/donaciones/:id/confirmar`, `/transferencias`, `/reportes` |
| Cuenta | `PUT /api/cuenta/password`, `DELETE /api/cuenta`, `POST /api/soporte` |
| Comprobante | `GET /api/comprobantes/:donacionId` |

---

## Despliegue

- **Base de datos:** proyecto de Supabase (Session pooler).
- **Servidor y páginas:** Web Service en Render. Build: `npm install`. Start: `npm start`.
- Variables de entorno en Render: `DATABASE_URL`, `SESION_SECRETO`, `NODE_ENV=production` y, para correos, `BREVO_API_KEY` y `CORREO_REMITENTE`.

---

## Estado del proyecto y trabajo futuro

Pendientes y mejoras planteadas para el siguiente semestre:
- Afinar la descarga del comprobante en PDF en producción.
- Configurar el envío de correos con el comprobante en producción.
- Panel de administrador en la web para aprobar centros.
- Notificaciones y aplicación móvil que use la misma API.
- Pasar a la base de datos los valores que aún están fijos en el código (horas de entrega, asuntos de contacto).
