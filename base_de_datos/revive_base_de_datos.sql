-- =====================================================================
--  REVIVE: base de datos (PostgreSQL en Supabase)
--
--  Cómo usarlo:
--    Supabase > SQL Editor > New query > pegar TODO este archivo > Run.
--    Se ejecuta UNA sola vez en un proyecto nuevo (borra y vuelve a crear las tablas
--    si ya existían, así que no lo corras sobre datos que quieras conservar).
--
--  Qué guarda esta base:
--    - Cuentas: correo y contraseña CIFRADA con bcrypt (nunca en texto normal).
--    - Sesiones: quién tiene la sesión iniciada (tabla "sesion").
--    - Archivos: las fotos, comprobantes y documentos se guardan DENTRO de la base,
--      en la tabla "archivos" (tipo bytea). No hay archivos sueltos en un servidor.
--    - Donantes, centros, inventario, donaciones, transferencias, reportes y mensajes.
--
--  Quién usa esta base: SOLO el servidor de Revive (Node.js), con la cadena de
--  conexión DATABASE_URL. Las páginas web nunca hablan con la base directamente.
--
--  Tres capas de protección (de afuera hacia adentro):
--    1. El navegador revisa lo que se escribe (public/js/validaciones.js).
--    2. El servidor vuelve a revisarlo todo (src/) y usa consultas con parámetros.
--    3. Esta base rechaza lo inválido con CHECK, triggers y llaves foráneas.
-- =====================================================================

-- Se borra todo lo anterior para empezar limpio.
drop table if exists comprobantes, restablecer_contrasena, mensajes_contacto, mensajes_soporte,
  denuncias_foto, reporte_fotos, reportes_impacto, transferencias, bandeja_centro, donacion_articulos,
  donaciones, articulos, tipos_articulo, categorias, insumos_urgentes, centro_imagenes, centro_contactos,
  cuentas_bancarias, revisiones_centro, centro_documentos, centros, tipos_centro, donantes, archivos,
  sesion, usuarios cascade;
drop type if exists rol_usuario, verificacion_centro, condicion_articulo, estado_articulo,
  estado_transferencia, tipo_contacto, tipo_mensaje, estado_mensaje cascade;
drop function if exists palabras(text), hoy_mx(), clabe_valida(text), validar_maximo(), validar_fechas(),
  exigir_caducidad(), validar_transicion_estado(), validar_articulo_donacion(), fecha_entrega_real(),
  registrar_en_bandeja(), validar_aprobacion(), bloquear_borrado_con_entregas() cascade;
drop sequence if exists seq_referencia, seq_folio cascade;

-- ---------- TIPOS FIJOS ----------
-- Un "tipo enum" es una lista de valores permitidos: la base no acepta nada fuera de la lista.
create type rol_usuario          as enum ('donante', 'centro');
create type verificacion_centro  as enum ('pendiente', 'aprobado', 'rechazado');
create type condicion_articulo   as enum ('nuevo', 'buen_estado', 'usado');
create type estado_articulo      as enum ('pendiente', 'listo_para_entregar', 'entregado');
create type estado_transferencia as enum ('por_confirmar', 'confirmada', 'no_encontrada');
create type tipo_contacto        as enum ('telefono', 'correo', 'facebook', 'instagram', 'tiktok', 'x', 'web');
create type tipo_mensaje         as enum ('recomendacion', 'error', 'queja');
create type estado_mensaje       as enum ('nuevo', 'en_revision', 'atendido');

-- ---------- FUNCIONES DE APOYO ----------
-- Cuenta las palabras de un texto.
create function palabras(t text) returns integer language sql immutable as
$$ select coalesce(array_length(regexp_split_to_array(nullif(btrim(t), ''), '\s+'), 1), 0) $$;

-- La fecha de hoy en la Ciudad de México (el servidor de la base está en otra zona horaria).
create function hoy_mx() returns date language sql stable as
$$ select (now() at time zone 'America/Mexico_City')::date $$;

-- La CLABE tiene 18 dígitos y el último es un dígito de control (pesos 3, 7, 1).
create function clabe_valida(c text) returns boolean language sql immutable as $$
  select case when c ~ '^[0-9]{18}$' then
    (10 - (select sum((substr(c, i, 1)::int * (array[3,7,1])[((i - 1) % 3) + 1]) % 10)
           from generate_series(1, 17) as i) % 10) % 10 = substr(c, 18, 1)::int
  else false end
$$;

-- ---------- CUENTAS Y SESIONES ----------
create table usuarios (
  id              uuid primary key default gen_random_uuid(),
  correo          varchar(150) not null unique,
  contrasena_hash text not null,                     -- bcrypt: nunca se guarda la contraseña real
  rol             rol_usuario not null,
  creado_en       timestamptz not null default now(),
  check (correo = lower(correo) and correo ~ '^[a-z0-9._%+-]+@(gmail\.com|hotmail\.com)$'),
  check (contrasena_hash ~ '^\$2[aby]\$[0-9]{2}\$[./A-Za-z0-9]{53}$')
);

-- Las sesiones iniciadas. El servidor las guarda aquí (en lugar de en memoria).
create table sesion (
  sid    varchar(100) primary key,
  datos  jsonb not null,
  expira timestamptz not null
);
create index sesion_expira_idx on sesion (expira);

-- Para "Olvidé mi contraseña": se guarda solo el hash del código, nunca el código.
create table restablecer_contrasena (
  id          bigint generated always as identity primary key,
  usuario_id  uuid not null references usuarios(id) on delete cascade,
  codigo_hash char(64) not null,
  expira      timestamptz not null,
  usado       boolean not null default false
);

-- ---------- ARCHIVOS (fotos y documentos dentro de la base) ----------
create table archivos (
  id         bigint generated always as identity primary key,
  usuario_id uuid not null references usuarios(id) on delete cascade,
  nombre     varchar(150) not null,
  tipo       varchar(30) not null check (tipo in ('image/jpeg', 'image/png', 'image/webp', 'application/pdf')),
  tamano     integer not null check (tamano between 1 and 5242880),      -- máximo 5 MB
  datos      bytea not null,
  creado_en  timestamptz not null default now(),
  check (octet_length(datos) = tamano),
  check (nombre ~ '^[A-Za-z0-9._ -]+$' and nombre !~ '\.\.')
);
create index archivos_usuario_idx on archivos (usuario_id);

-- ---------- DONANTES ----------
create table donantes (
  usuario_id       uuid primary key references usuarios(id) on delete cascade,
  nombre           varchar(80)  not null,
  apellido_paterno varchar(80)  not null,
  apellido_materno varchar(80)  not null,
  fecha_nacimiento date         not null,
  ubicacion        varchar(150) not null,
  telefono         varchar(20),
  foto_id          bigint references archivos(id) on delete set null,
  check (nombre ~ '^[[:alpha:]]+([ ''’.-][[:alpha:]]+)*\.?$'),
  check (apellido_paterno ~ '^[[:alpha:]]+([ ''’.-][[:alpha:]]+)*\.?$'),
  check (apellido_materno ~ '^[[:alpha:]]+([ ''’.-][[:alpha:]]+)*\.?$'),
  check (ubicacion ~ '^[[:alnum:] .,#°ºª/()&''’:-]+$' and char_length(btrim(ubicacion)) >= 5),
  check (telefono is null or telefono ~ '^[1-9][0-9]{9}$')
);

-- ---------- CENTROS ----------
-- Catálogo de tipos de centro (datos fijos que se cargan al final de este archivo).
create table tipos_centro (
  id     smallint generated always as identity primary key,
  nombre varchar(60) not null unique
);

create table centros (
  usuario_id   uuid primary key references usuarios(id) on delete cascade,
  nombre       varchar(120) not null,
  tipo_id      smallint not null references tipos_centro(id),
  ubicacion    varchar(255) not null,
  horario      varchar(150) not null,
  descripcion  text check (palabras(descripcion) <= 500),
  responsable  varchar(120) not null,
  logo_id      bigint references archivos(id) on delete set null,
  verificacion verificacion_centro not null default 'pendiente',
  check (nombre ~ '^[[:alnum:] .,#°ºª/()&''’:-]+$' and char_length(btrim(nombre)) >= 3),
  check (ubicacion ~ '^[[:alnum:] .,#°ºª/()&''’:-]+$' and char_length(btrim(ubicacion)) >= 5),
  check (responsable ~ '^[[:alpha:]]+([ ''’.-][[:alpha:]]+)*\.?$'),
  check (descripcion is null or descripcion ~ '^[^<>]*$'),
  -- Horario como lo genera horario.js: «Lunes a viernes, 09:00 a 17:00» (apertura anterior al cierre).
  constraint centros_horario_fmt check (
    horario ~ '^[A-Za-zÁÉÍÓÚáéíóú][A-Za-zÁÉÍÓÚáéíóú ,]*, ([01][0-9]|2[0-3]):[0-5][0-9] a ([01][0-9]|2[0-3]):[0-5][0-9]$'
    and substring(horario from '([0-9]{2}:[0-9]{2}) a [0-9]{2}:[0-9]{2}$') < substring(horario from ' a ([0-9]{2}:[0-9]{2})$'))
);

create table centro_documentos (                      -- privados: solo el centro y el propio servidor
  centro_id               uuid primary key references centros(usuario_id) on delete cascade,
  comprobante_domicilio_id bigint references archivos(id) on delete set null,
  identificacion_id        bigint references archivos(id) on delete set null
);

create table revisiones_centro (                      -- historial de cada verificación
  id           bigint generated always as identity primary key,
  centro_id    uuid not null references centros(usuario_id) on delete cascade,
  resultado    verificacion_centro not null check (resultado <> 'pendiente'),
  motivo       varchar(255) check (motivo is null or motivo ~ '^[^<>]*$'),
  revisado_por varchar(60),
  revisado_en  timestamptz not null default now()
);

create table cuentas_bancarias (
  id        bigint generated always as identity primary key,
  centro_id uuid not null references centros(usuario_id) on delete cascade,
  banco     varchar(60)  not null check (banco ~ '^[[:alnum:] .,#°ºª/()&''’:-]+$' and char_length(btrim(banco)) >= 2),
  titular   varchar(120) not null check (titular ~ '^[[:alnum:] .,#°ºª/()&''’:-]+$' and char_length(btrim(titular)) >= 2),
  clabe     char(18)     not null unique check (clabe_valida(clabe))
);

create table centro_contactos (
  id        bigint generated always as identity primary key,
  centro_id uuid not null references centros(usuario_id) on delete cascade,
  tipo      tipo_contacto not null,
  valor     varchar(255)  not null,
  unique (centro_id, tipo),
  check (case tipo
    when 'telefono' then valor ~ '^[1-9][0-9]{9}$'
    when 'correo'   then valor ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$'
    when 'web'      then valor ~* '^https?://[^[:space:]<>"]+\.[^[:space:]<>"]+$'
    else valor ~ '^@?[A-Za-z0-9._]{1,30}$' or valor ~* '^https?://[^[:space:]<>"]+\.[^[:space:]<>"]+$'
  end)
);

create table centro_imagenes (                        -- máximo 10 por centro (trigger)
  id         bigint generated always as identity primary key,
  centro_id  uuid   not null references centros(usuario_id) on delete cascade,
  archivo_id bigint not null references archivos(id) on delete cascade,
  orden      smallint not null default 0
);

create table insumos_urgentes (                       -- máximo 10 por centro (trigger)
  id        bigint generated always as identity primary key,
  centro_id uuid not null references centros(usuario_id) on delete cascade,
  nombre    varchar(100) not null check (nombre ~ '^[[:alnum:] .,#°ºª/()&''’:-]+$' and char_length(btrim(nombre)) >= 2)
);

-- ---------- CATÁLOGO E INVENTARIO ----------
create table categorias (
  id     smallint primary key,
  nombre varchar(60) not null unique
);

create table tipos_articulo (                         -- cada categoría incluye «Otro (escribir)»
  id           smallint generated always as identity primary key,
  categoria_id smallint not null references categorias(id),
  nombre       varchar(100) not null,
  unique (categoria_id, nombre)
);

create table articulos (
  id               bigint generated always as identity primary key,
  donante_id       uuid not null references donantes(usuario_id) on delete cascade,
  tipo_articulo_id smallint not null references tipos_articulo(id),
  detalle          varchar(100),                      -- lo escrito en «Otro (escribir)»
  cantidad         integer not null check (cantidad between 1 and 999),
  condicion        condicion_articulo not null,
  caducidad        date,                              -- obligatoria para Alimentos (trigger)
  notas            varchar(255) check (notas is null or notas ~ '^[^<>]*$'),
  creado_en        timestamptz not null default now(),
  check (detalle is null or (detalle ~ '^[[:alnum:] .,#°ºª/()&''’:-]+$' and char_length(btrim(detalle)) >= 2))
);

-- ---------- DONACIONES DE ARTÍCULOS ----------
create table donaciones (
  id            bigint generated always as identity primary key,
  donante_id    uuid not null references donantes(usuario_id) on delete cascade,
  centro_id     uuid not null references centros(usuario_id),
  fecha_entrega date not null,
  hora_entrega  time not null,
  nota          varchar(255) check (nota is null or nota ~ '^[^<>]*$'),
  creado_en     timestamptz not null default now()
);

create table donacion_articulos (                     -- un artículo va en una sola donación; el estado lo cambia SOLO el centro
  articulo_id  bigint primary key references articulos(id) on delete cascade,
  donacion_id  bigint not null references donaciones(id) on delete cascade,
  estado       estado_articulo not null default 'pendiente',
  entregado_en timestamptz
);

create table bandeja_centro (                         -- «Eliminar» oculta al donante, no borra su cuenta
  centro_id  uuid not null references centros(usuario_id)  on delete cascade,
  donante_id uuid not null references donantes(usuario_id) on delete cascade,
  oculto     boolean not null default false,
  primary key (centro_id, donante_id)
);

-- ---------- DONACIONES EN DINERO ----------
create sequence seq_referencia;

create table transferencias (
  id                  bigint generated always as identity primary key,
  donante_id          uuid references donantes(usuario_id) on delete set null,   -- se conserva si el donante borra su cuenta
  cuenta_id           bigint not null references cuentas_bancarias(id),
  monto               numeric(10,2) not null check (monto > 0 and monto <= 100000),
  fecha_transferencia date not null,
  referencia          varchar(20) not null unique default ('DON-' || lpad(nextval('seq_referencia')::text, 4, '0')),
  clave_rastreo       varchar(40) check (clave_rastreo is null or clave_rastreo ~ '^[A-Za-z0-9]{6,40}$'),
  comprobante_id      bigint references archivos(id) on delete set null,
  estado              estado_transferencia not null default 'por_confirmar',
  creado_en           timestamptz not null default now(),
  revisado_en         timestamptz
);

-- ---------- IMPACTO ----------
create table reportes_impacto (
  id              bigint generated always as identity primary key,
  donacion_id     bigint not null references donaciones(id) on delete cascade,
  mensaje         text not null check (palabras(mensaje) <= 150 and mensaje ~ '^[^<>]*$' and char_length(btrim(mensaje)) >= 1),
  autorizacion    boolean not null check (autorizacion),   -- el centro confirmó que tiene autorización
  visto           boolean not null default false,
  gracias_enviado boolean not null default false,
  oculto          boolean not null default false,
  creado_en       timestamptz not null default now()
);

create table reporte_fotos (                          -- máximo 5 por reporte (trigger)
  id         bigint generated always as identity primary key,
  reporte_id bigint not null references reportes_impacto(id) on delete cascade,
  archivo_id bigint not null references archivos(id) on delete cascade,
  orden      smallint not null default 0
);

create table denuncias_foto (                         -- «Reportar foto»: la hace el donante del reporte
  id         bigint generated always as identity primary key,
  reporte_id bigint not null unique references reportes_impacto(id) on delete cascade,
  motivo     varchar(255) check (motivo is null or motivo ~ '^[^<>]*$'),
  revisada   boolean not null default false,
  creado_en  timestamptz not null default now()
);

-- ---------- SOPORTE Y CONTACTO ----------
create table mensajes_soporte (
  id         bigint generated always as identity primary key,
  usuario_id uuid not null references usuarios(id) on delete cascade,
  tipo       tipo_mensaje not null,
  mensaje    text not null check (char_length(btrim(mensaje)) between 1 and 2000 and mensaje ~ '^[^<>]*$'),
  estado     estado_mensaje not null default 'nuevo',
  creado_en  timestamptz not null default now()
);

create table mensajes_contacto (                      -- formulario de contacto de la página (visitantes)
  id        bigint generated always as identity primary key,
  nombre    varchar(100) not null check (nombre ~ '^[[:alpha:]]+([ ''’.-][[:alpha:]]+)*\.?$'),
  correo    varchar(150) not null check (correo ~ '^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$'),
  asunto    varchar(80)  not null check (char_length(btrim(asunto)) between 1 and 80 and asunto ~ '^[^<>]*$'),
  mensaje   text not null check (char_length(btrim(mensaje)) between 10 and 1000 and mensaje ~ '^[^<>]*$'),
  creado_en timestamptz not null default now()
);

-- ---------- COMPROBANTES DE DONACIÓN (PDF) ----------
-- Se crea cuando un centro CONFIRMA una donación. El PDF no se guarda como archivo:
-- se vuelve a generar con los datos de las tablas cada vez que alguien lo descarga.
-- Número consecutivo de los folios: REV-AAAA-000001, REV-AAAA-000002, ...
create sequence seq_folio;

create table comprobantes (
  id             bigint generated always as identity primary key,
  donacion_id    bigint not null unique references donaciones(id) on delete cascade,
  folio          varchar(20) not null unique check (folio ~ '^REV-[0-9]{4}-[0-9]{6}$'),
  donante_id     uuid not null references donantes(usuario_id) on delete cascade,
  centro_id      uuid not null references centros(usuario_id),
  generado_en    timestamptz not null default now(),
  correo_donante boolean not null default false,      -- se envió al correo del donante
  correo_centro  boolean not null default false       -- se envió al correo del centro
);
create index comprobantes_donante_idx on comprobantes (donante_id);
create index comprobantes_centro_idx  on comprobantes (centro_id);

-- ---------- REGLAS (triggers) ----------
-- Un trigger es una regla que la base ejecuta sola cuando se inserta, cambia o borra una fila.

-- Máximos por centro o por reporte (10 imágenes, 10 insumos urgentes, 5 fotos).
create function validar_maximo() returns trigger language plpgsql as $$
declare cuantas integer;
begin
  execute format('select count(*) from %I where %I::text = $1', tg_table_name, tg_argv[0])
    into cuantas using (to_jsonb(new) ->> tg_argv[0]);
  if cuantas >= tg_argv[1]::integer then
    raise exception 'Máximo % elementos permitidos', tg_argv[1];
  end if;
  return new;
end $$;
create trigger max_imagenes before insert on centro_imagenes for each row execute function validar_maximo('centro_id', '10');
create trigger max_insumos  before insert on insumos_urgentes for each row execute function validar_maximo('centro_id', '10');
create trigger max_fotos    before insert on reporte_fotos    for each row execute function validar_maximo('reporte_id', '5');

-- Fechas: no se pueden comparar con "hoy" dentro de un CHECK, por eso van en un trigger.
create function validar_fechas() returns trigger language plpgsql as $$
begin
  if tg_table_name = 'donantes' then
    if new.fecha_nacimiento < date '1900-01-01' or new.fecha_nacimiento > (hoy_mx() - interval '18 years')::date then
      raise exception 'La fecha de nacimiento no es válida (edad mínima: 18 años).';
    end if;
  elsif tg_table_name = 'articulos' then
    if new.caducidad is not null and new.caducidad <= hoy_mx() and (tg_op = 'INSERT' or new.caducidad is distinct from old.caducidad) then
      raise exception 'La fecha de caducidad debe ser posterior a hoy.';
    end if;
  elsif tg_table_name = 'donaciones' then
    if new.fecha_entrega < hoy_mx() or new.fecha_entrega > hoy_mx() + 30 then
      raise exception 'La fecha de entrega debe estar entre hoy y 30 días.';
    end if;
    if (new.fecha_entrega + new.hora_entrega) < (now() at time zone 'America/Mexico_City') + interval '1 hour' then
      raise exception 'La hora de entrega debe ser al menos 1 hora después de la hora actual.';
    end if;
  elsif tg_table_name = 'transferencias' then
    if new.fecha_transferencia > hoy_mx() or new.fecha_transferencia < hoy_mx() - 365 then
      raise exception 'La fecha de la transferencia no es válida.';
    end if;
  end if;
  return new;
end $$;
create trigger fechas_donantes       before insert or update of fecha_nacimiento on donantes       for each row execute function validar_fechas();
create trigger fechas_articulos      before insert or update of caducidad        on articulos      for each row execute function validar_fechas();
create trigger fechas_donaciones     before insert                               on donaciones     for each row execute function validar_fechas();
create trigger fechas_transferencias before insert                               on transferencias for each row execute function validar_fechas();

-- Alimentos: la fecha de caducidad es obligatoria.
create function exigir_caducidad() returns trigger language plpgsql as $$
begin
  if new.caducidad is null and exists (
    select 1 from tipos_articulo t join categorias c on c.id = t.categoria_id
    where t.id = new.tipo_articulo_id and c.nombre = 'Alimentos'
  ) then
    raise exception 'La fecha de caducidad es obligatoria para los alimentos.';
  end if;
  return new;
end $$;
create trigger caducidad_obligatoria before insert or update of tipo_articulo_id, caducidad on articulos
  for each row execute function exigir_caducidad();

-- Un artículo solo entra a donaciones de su mismo dueño.
create function validar_articulo_donacion() returns trigger language plpgsql as $$
begin
  if (select donante_id from articulos where id = new.articulo_id)
     is distinct from (select donante_id from donaciones where id = new.donacion_id) then
    raise exception 'El artículo no pertenece al donante de esta donación';
  end if;
  return new;
end $$;
create trigger articulo_de_su_donante before insert on donacion_articulos
  for each row execute function validar_articulo_donacion();

-- El estado de un artículo avanza un paso a la vez y no regresa.
create function validar_transicion_estado() returns trigger language plpgsql as $$
begin
  if new.estado is distinct from old.estado and not (
       (old.estado = 'pendiente'           and new.estado = 'listo_para_entregar') or
       (old.estado = 'listo_para_entregar' and new.estado = 'entregado')) then
    raise exception 'Cambio de estado no permitido. El orden es Pendiente, Listo para entregar y Entregado.';
  end if;
  return new;
end $$;
create trigger orden_estados before update of estado on donacion_articulos
  for each row execute function validar_transicion_estado();

-- «entregado_en» se llena solo cuando el estado pasa a entregado.
create function fecha_entrega_real() returns trigger language plpgsql as $$
begin
  new.entregado_en := case when new.estado = 'entregado' then coalesce(new.entregado_en, now()) else null end;
  return new;
end $$;
create trigger fijar_entregado_en before insert or update on donacion_articulos
  for each row execute function fecha_entrega_real();

-- Al crear una donación, el donante aparece (o reaparece) en la bandeja del centro.
create function registrar_en_bandeja() returns trigger language plpgsql as $$
begin
  insert into bandeja_centro (centro_id, donante_id) values (new.centro_id, new.donante_id)
  on conflict (centro_id, donante_id) do update set oculto = false;
  return new;
end $$;
create trigger donacion_a_bandeja after insert on donaciones for each row execute function registrar_en_bandeja();

-- Un centro solo se aprueba con sus 2 documentos y al menos 2 datos de contacto.
create function validar_aprobacion() returns trigger language plpgsql as $$
begin
  if new.verificacion = 'aprobado' and old.verificacion is distinct from 'aprobado' then
    if not exists (select 1 from centro_documentos where centro_id = new.usuario_id
                   and comprobante_domicilio_id is not null and identificacion_id is not null) then
      raise exception 'Faltan los documentos del centro';
    end if;
    if (select count(*) from centro_contactos where centro_id = new.usuario_id) < 2 then
      raise exception 'El centro necesita al menos 2 datos de contacto';
    end if;
  end if;
  return new;
end $$;
create trigger aprobar_centro before update of verificacion on centros for each row execute function validar_aprobacion();

-- No se puede eliminar la cuenta de un donante con entregas pendientes.
create function bloquear_borrado_con_entregas() returns trigger language plpgsql as $$
begin
  if exists (
    select 1 from donaciones d join donacion_articulos da on da.donacion_id = d.id
    where d.donante_id = old.usuario_id and da.estado in ('pendiente', 'listo_para_entregar')
  ) then
    raise exception 'Cancela tus entregas pendientes antes de eliminar tu cuenta.';
  end if;
  return old;
end $$;
create trigger no_borrar_con_entregas before delete on donantes
  for each row execute function bloquear_borrado_con_entregas();

-- ---------- SEGURIDAD: nadie entra a las tablas desde fuera ----------
-- Supabase también publica las tablas por una API con la llave "anon". Aquí se activa RLS
-- en todas las tablas SIN crear políticas: eso bloquea por completo esa puerta.
-- Solo el servidor de Revive (que se conecta con DATABASE_URL como dueño) puede usar las tablas.
alter table usuarios enable row level security;
alter table sesion enable row level security;
alter table tipos_centro enable row level security;
alter table categorias enable row level security;
alter table tipos_articulo enable row level security;
alter table restablecer_contrasena enable row level security;
alter table archivos enable row level security;
alter table donantes enable row level security;
alter table centros enable row level security;
alter table centro_documentos enable row level security;
alter table revisiones_centro enable row level security;
alter table cuentas_bancarias enable row level security;
alter table centro_contactos enable row level security;
alter table centro_imagenes enable row level security;
alter table insumos_urgentes enable row level security;
alter table articulos enable row level security;
alter table donaciones enable row level security;
alter table donacion_articulos enable row level security;
alter table bandeja_centro enable row level security;
alter table transferencias enable row level security;
alter table reportes_impacto enable row level security;
alter table reporte_fotos enable row level security;
alter table denuncias_foto enable row level security;
alter table mensajes_soporte enable row level security;
alter table mensajes_contacto enable row level security;
alter table comprobantes enable row level security;

-- En Supabase existen los roles "anon" y "authenticated"; se les quita todo permiso.
-- (En un PostgreSQL normal esos roles no existen y este bloque no hace nada.)
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'anon') then
    execute 'revoke all on all tables in schema public from anon';
    execute 'revoke all on all sequences in schema public from anon';
    execute 'revoke all on all functions in schema public from anon';
  end if;
  if exists (select 1 from pg_roles where rolname = 'authenticated') then
    execute 'revoke all on all tables in schema public from authenticated';
    execute 'revoke all on all sequences in schema public from authenticated';
    execute 'revoke all on all functions in schema public from authenticated';
  end if;
end $$;

-- ---------- DATOS FIJOS (catálogos) ----------
-- Estos datos casi no cambian: tipos de centro, categorías y artículos que se pueden donar.
insert into tipos_centro (nombre) values
  ('Albergue'),
  ('Casa hogar'),
  ('Comedor comunitario'),
  ('Asociación civil'),
  ('Iglesia o parroquia'),
  ('Otro');

insert into categorias (id, nombre) values
  (1, 'Ropa'),
  (2, 'Calzado'),
  (3, 'Útiles escolares'),
  (4, 'Artículos para bebé'),
  (5, 'Productos de higiene personal'),
  (6, 'Productos de limpieza'),
  (7, 'Alimentos'),
  (8, 'Juguetes'),
  (9, 'Otros');

insert into tipos_articulo (categoria_id, nombre) values
  (1, 'Camiseta'),
  (1, 'Camisa'),
  (1, 'Blusa'),
  (1, 'Top'),
  (1, 'Sudadera'),
  (1, 'Jersey'),
  (1, 'Chaqueta'),
  (1, 'Abrigo'),
  (1, 'Chaleco'),
  (1, 'Cazadora'),
  (1, 'Pantalón'),
  (1, 'Vaqueros'),
  (1, 'Shorts'),
  (1, 'Falda'),
  (1, 'Vestido'),
  (1, 'Mono'),
  (1, 'Peto'),
  (1, 'Mallas'),
  (1, 'Pijama'),
  (1, 'Ropa interior'),
  (1, 'Traje de baño'),
  (1, 'Calcetines'),
  (1, 'Otro (escribir)'),
  (2, 'Zapatillas deportivas'),
  (2, 'Zapatos de vestir / Formales'),
  (2, 'Botas'),
  (2, 'Botines'),
  (2, 'Sandalias / Chanclas'),
  (2, 'Bailarinas / Manoletinas'),
  (2, 'Mocasines'),
  (2, 'Calzado infantil / Bebé'),
  (2, 'Zapatillas de estar por casa'),
  (2, 'Botas de agua / Trabajo'),
  (2, 'Otro (escribir)'),
  (3, 'Cuadernos / Libretas'),
  (3, 'Lápices / Portaminas'),
  (3, 'Bolígrafos / Plumas'),
  (3, 'Colores / Rotuladores'),
  (3, 'Marcadores'),
  (3, 'Reglas / Escuadras / Transportador'),
  (3, 'Estuches / Cartucheras'),
  (3, 'Mochilas / Correajes'),
  (3, 'Tijeras'),
  (3, 'Pegamento'),
  (3, 'Sacapuntas'),
  (3, 'Gomas de borrar'),
  (3, 'Calculadoras'),
  (3, 'Otro (escribir)'),
  (4, 'Pañales'),
  (4, 'Toallitas húmedas'),
  (4, 'Biberones'),
  (4, 'Chupetes'),
  (4, 'Baberos'),
  (4, 'Cunas / Cunas de viaje'),
  (4, 'Cochecitos / Sillas de paseo'),
  (4, 'Porteadores / Mochilas portabebés'),
  (4, 'Bañeras / Artículos de baño infantil'),
  (4, 'Mantas / Sacos de dormir'),
  (4, 'Mordedores / Sonajeros'),
  (4, 'Otro (escribir)'),
  (5, 'Jabón de cuerpo / Gel de ducha'),
  (5, 'Champú / Acondicionador'),
  (5, 'Pasta de dientes / Cepillo dental'),
  (5, 'Desodorante'),
  (5, 'Crema hidratante / Corporal'),
  (5, 'Cuidado facial'),
  (5, 'Productos de afeitado / Depilación'),
  (5, 'Higiene femenina'),
  (5, 'Cortaúñas / Limas'),
  (5, 'Peines / Cepillos para cabello'),
  (5, 'Otro (escribir)'),
  (6, 'Detergente para ropa'),
  (6, 'Suavizante'),
  (6, 'Lavavajillas / Detergente para platos'),
  (6, 'Limpiahogares / Multiusos'),
  (6, 'Desinfectante / Lejía / Cloro'),
  (6, 'Limpiacristales'),
  (6, 'Estropajos / Esponjas / Bayetas'),
  (6, 'Escobas / Fregonas / Mopas'),
  (6, 'Bolsas de basura'),
  (6, 'Quitagrasas / Desengrasante'),
  (6, 'Otro (escribir)'),
  (7, 'Arroz / Legumbres'),
  (7, 'Pasta'),
  (7, 'Aceite / Vinagre / Condimentos'),
  (7, 'Enlatados / Conservas'),
  (7, 'Harinas / Cereales'),
  (7, 'Leche / Lácteos'),
  (7, 'Galletas / Snacks'),
  (7, 'Azúcar / Sal / Café'),
  (7, 'Bebidas / Zumos'),
  (7, 'Comida no perecedera'),
  (7, 'Otro (escribir)'),
  (8, 'Muñecos / Figuras de acción'),
  (8, 'Juegos de mesa / Puzles / Rompecabezas'),
  (8, 'Peluches'),
  (8, 'Bloques de construcción'),
  (8, 'Vehículos / Coches / Trenes'),
  (8, 'Juguetes educativos / Didácticos'),
  (8, 'Manualidades / Plastilina'),
  (8, 'Pelotas / Artículos deportivos infantiles'),
  (8, 'Disfraces'),
  (8, 'Instrumentos musicales de juguete'),
  (8, 'Otro (escribir)'),
  (9, 'Cobijas / Cobertores'),
  (9, 'Libros'),
  (9, 'Utensilios de cocina'),
  (9, 'Otro (escribir)');

-- ---------- COMPROBACIÓN ----------
-- Debe mostrar 26 tablas, 6 tipos de centro, 9 categorías y 108 tipos de artículo.
select (select count(*) from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE') as tablas,
       (select count(*) from tipos_centro) as tipos_de_centro,
       (select count(*) from categorias) as categorias,
       (select count(*) from tipos_articulo) as tipos_de_articulo;
