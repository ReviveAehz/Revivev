-- =====================================================================
--  REVIVE: datos de prueba para la demostración
--
--  Cómo usarlo:
--    1) Primero ejecute revive_base_de_datos.sql (crea las tablas).
--    2) Después pegue TODO este archivo en Supabase > SQL Editor > Run.
--    3) Se ejecuta UNA sola vez. Para repetirlo, vuelva a ejecutar primero revive_base_de_datos.sql
--       (borra y recrea todo) y luego este archivo.
--
--  Cuentas creadas (todas con la contraseña  Revive2026 ):
--    Donantes:  ana.donante@gmail.com        luis.donante@hotmail.com
--    Centros:   casahogar@gmail.com          comedor@gmail.com        albergue@hotmail.com   (aprobados)
--               nuevocentro@gmail.com                                                       (pendiente: sirve para probar la aprobación)
--
--  Las contraseñas se guardan como hash bcrypt, igual que las que crea la aplicación (crypt + gen_salt).
--  Los archivos (documentos) son PDF mínimos de prueba.
-- =====================================================================

create extension if not exists pgcrypto;

begin;

-- ---------- USUARIOS ----------
insert into usuarios (id, correo, contrasena_hash, rol) values
  ('a0000000-0000-0000-0000-000000000001', 'ana.donante@gmail.com',   crypt('Revive2026', gen_salt('bf', 10)), 'donante'),
  ('a0000000-0000-0000-0000-000000000002', 'luis.donante@hotmail.com', crypt('Revive2026', gen_salt('bf', 10)), 'donante'),
  ('c0000000-0000-0000-0000-000000000001', 'casahogar@gmail.com',     crypt('Revive2026', gen_salt('bf', 10)), 'centro'),
  ('c0000000-0000-0000-0000-000000000002', 'comedor@gmail.com',       crypt('Revive2026', gen_salt('bf', 10)), 'centro'),
  ('c0000000-0000-0000-0000-000000000003', 'albergue@hotmail.com',    crypt('Revive2026', gen_salt('bf', 10)), 'centro'),
  ('c0000000-0000-0000-0000-000000000004', 'nuevocentro@gmail.com',   crypt('Revive2026', gen_salt('bf', 10)), 'centro');

-- ---------- DONANTES ----------
insert into donantes (usuario_id, nombre, apellido_paterno, apellido_materno, fecha_nacimiento, ubicacion, telefono) values
  ('a0000000-0000-0000-0000-000000000001', 'Ana María', 'Pérez', 'López',    '1995-05-10', 'Ciudad de México, CDMX', '5512345678'),
  ('a0000000-0000-0000-0000-000000000002', 'Luis',      'Gómez', 'Hernández', '1988-11-23', 'Naucalpan, Estado de México', '5598765432');

-- ---------- CENTROS ----------
insert into centros (usuario_id, nombre, tipo_id, ubicacion, horario, descripcion, responsable) values
  ('c0000000-0000-0000-0000-000000000001', 'Casa Hogar San José', 2, 'Calle 5 de Mayo 12, Centro, CDMX',
    'Lunes a viernes, 09:00 a 17:00',
    'Casa hogar que atiende a 40 niñas y niños. Recibimos ropa, útiles escolares y alimentos no perecederos.', 'María Fernanda Ruiz'),
  ('c0000000-0000-0000-0000-000000000002', 'Comedor Comunitario Esperanza', 3, 'Av. Hidalgo 45, Iztapalapa, CDMX',
    'Lunes a sábado, 08:00 a 15:00',
    'Servimos más de 200 comidas al día a familias de la colonia.', 'Jorge Alberto Cruz'),
  ('c0000000-0000-0000-0000-000000000003', 'Albergue Techo Seguro', 1, 'Calle Morelos 88, Tlalnepantla, Estado de México',
    'Lunes a domingo, 10:00 a 18:00',
    'Albergue temporal para familias en situación vulnerable.', 'Patricia Morales'),
  ('c0000000-0000-0000-0000-000000000004', 'Fundación Nuevo Amanecer', 4, 'Calle Reforma 200, Coyoacán, CDMX',
    'Martes a sábado, 10:00 a 16:00', null, 'Roberto Sánchez');

-- Contactos (cada centro necesita al menos 2 para poder ser aprobado).
insert into centro_contactos (centro_id, tipo, valor) values
  ('c0000000-0000-0000-0000-000000000001', 'telefono', '5555550101'),
  ('c0000000-0000-0000-0000-000000000001', 'correo',   'casahogar@gmail.com'),
  ('c0000000-0000-0000-0000-000000000001', 'facebook', 'casahogarsanjose'),
  ('c0000000-0000-0000-0000-000000000002', 'telefono', '5555550102'),
  ('c0000000-0000-0000-0000-000000000002', 'correo',   'comedor@gmail.com'),
  ('c0000000-0000-0000-0000-000000000002', 'instagram', 'comedoresperanza'),
  ('c0000000-0000-0000-0000-000000000003', 'telefono', '5555550103'),
  ('c0000000-0000-0000-0000-000000000003', 'correo',   'albergue@hotmail.com'),
  ('c0000000-0000-0000-0000-000000000004', 'telefono', '5555550104');

-- Documentos (PDF mínimo de 5 bytes) para los cuatro centros.
insert into archivos (usuario_id, nombre, tipo, tamano, datos)
select c.id, d.nombre, 'application/pdf', 5, '\x255044462d'
from (values ('c0000000-0000-0000-0000-000000000001'::uuid), ('c0000000-0000-0000-0000-000000000002'::uuid),
             ('c0000000-0000-0000-0000-000000000003'::uuid), ('c0000000-0000-0000-0000-000000000004'::uuid)) as c(id)
cross join (values ('domicilio.pdf'), ('identificacion.pdf')) as d(nombre);

insert into centro_documentos (centro_id, comprobante_domicilio_id, identificacion_id)
select u.id,
  (select min(a.id) from archivos a where a.usuario_id = u.id and a.nombre = 'domicilio.pdf'),
  (select min(a.id) from archivos a where a.usuario_id = u.id and a.nombre = 'identificacion.pdf')
from usuarios u where u.rol = 'centro';

-- Aprobación de tres centros (el trigger revisa que tengan documentos y 2 contactos).
update centros set verificacion = 'aprobado'
where usuario_id in ('c0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000003');

insert into revisiones_centro (centro_id, resultado, revisado_por)
select usuario_id, 'aprobado', 'Datos de prueba' from centros where verificacion = 'aprobado';

-- Cuentas bancarias (CLABE con dígito de control válido) para recibir dinero.
insert into cuentas_bancarias (centro_id, banco, titular, clabe) values
  ('c0000000-0000-0000-0000-000000000001', 'BBVA',    'Casa Hogar San José',       '002010077777777771'),
  ('c0000000-0000-0000-0000-000000000002', 'Banorte', 'Comedor Comunitario Esperanza', '072010123456789016');

-- Insumos urgentes.
insert into insumos_urgentes (centro_id, nombre) values
  ('c0000000-0000-0000-0000-000000000001', 'Pañales'),
  ('c0000000-0000-0000-0000-000000000001', 'Útiles escolares'),
  ('c0000000-0000-0000-0000-000000000002', 'Arroz y frijol'),
  ('c0000000-0000-0000-0000-000000000002', 'Aceite'),
  ('c0000000-0000-0000-0000-000000000003', 'Cobijas');

-- ---------- INVENTARIO DE LOS DONANTES ----------
-- (los artículos se buscan por su nombre en el catálogo)
insert into articulos (donante_id, tipo_articulo_id, cantidad, condicion, caducidad, notas)
select 'a0000000-0000-0000-0000-000000000001', t.id, x.cantidad, x.condicion::condicion_articulo, x.caducidad, x.notas
from (values
  (4, 'Pañales',               2,  'nuevo',       null::date,                  'Etapa 3'),
  (9, 'Cobijas / Cobertores',  3,  'buen_estado', null::date,                  null),
  (7, 'Arroz / Legumbres',     5,  'nuevo',       current_date + 180,          'Bolsas de 1 kg'),
  (1, 'Camiseta',              6,  'usado',       null::date,                  'Tallas M y G'),
  (7, 'Leche / Lácteos',       4,  'nuevo',       current_date + 90,           null)
) as x(categoria, nombre, cantidad, condicion, caducidad, notas)
join tipos_articulo t on t.categoria_id = x.categoria and t.nombre = x.nombre;

insert into articulos (donante_id, tipo_articulo_id, cantidad, condicion, notas)
select 'a0000000-0000-0000-0000-000000000002', t.id, 10, 'nuevo', 'Cuadernos profesionales'
from tipos_articulo t where t.categoria_id = 3 order by t.id limit 1;

-- ---------- DONACIONES ----------
-- Donación 1 (de Ana a Casa Hogar): pendiente, para probar "Confirmar donación" desde el panel del centro.
insert into donaciones (donante_id, centro_id, fecha_entrega, hora_entrega, nota) values
  ('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000001', current_date + 3, '10:00', 'Llego por la mañana');
insert into donacion_articulos (articulo_id, donacion_id)
select a.id, (select max(id) from donaciones)
from articulos a join tipos_articulo t on t.id = a.tipo_articulo_id
where a.donante_id = 'a0000000-0000-0000-0000-000000000001' and t.nombre in ('Pañales', 'Cobijas / Cobertores');

-- Donación 2 (de Ana al comedor): ya confirmada, con comprobante, para ver el historial y los mensajes de impacto.
insert into donaciones (donante_id, centro_id, fecha_entrega, hora_entrega, nota) values
  ('a0000000-0000-0000-0000-000000000001', 'c0000000-0000-0000-0000-000000000002', current_date + 1, '11:00', null);
insert into donacion_articulos (articulo_id, donacion_id)
select a.id, (select max(id) from donaciones)
from articulos a join tipos_articulo t on t.id = a.tipo_articulo_id
where a.donante_id = 'a0000000-0000-0000-0000-000000000001' and t.nombre in ('Arroz / Legumbres', 'Leche / Lácteos');

-- El centro la recibe: pendiente -> listo_para_entregar -> entregado (el trigger obliga a respetar ese orden).
update donacion_articulos set estado = 'listo_para_entregar' where donacion_id = (select max(id) from donaciones);
update donacion_articulos set estado = 'entregado' where donacion_id = (select max(id) from donaciones);
update donaciones set fecha_entrega = current_date where id = (select max(id) from donaciones);

insert into comprobantes (donacion_id, folio, donante_id, centro_id, correo_donante, correo_centro)
select d.id, 'REV-' || to_char(hoy_mx(), 'YYYY') || '-' || lpad(nextval('seq_folio')::text, 6, '0'), d.donante_id, d.centro_id, true, true
from donaciones d where d.id = (select max(id) from donaciones);

-- Mensaje de impacto del comedor para Ana.
insert into reportes_impacto (donacion_id, mensaje, autorizacion)
select d.id, 'Con el arroz y la leche que donaste preparamos 80 comidas esta semana. ¡Gracias por ayudarnos!', true
from donaciones d where d.id = (select max(id) from donaciones);

-- Donación 3 (de Luis a Casa Hogar): pendiente.
insert into donaciones (donante_id, centro_id, fecha_entrega, hora_entrega, nota) values
  ('a0000000-0000-0000-0000-000000000002', 'c0000000-0000-0000-0000-000000000001', current_date + 5, '12:00', null);
insert into donacion_articulos (articulo_id, donacion_id)
select a.id, (select max(id) from donaciones) from articulos a where a.donante_id = 'a0000000-0000-0000-0000-000000000002';

-- ---------- DONACIONES EN DINERO ----------
insert into transferencias (donante_id, cuenta_id, monto, fecha_transferencia, clave_rastreo)
select 'a0000000-0000-0000-0000-000000000001', c.id, 500, current_date, 'BBVA20261201A1'
from cuentas_bancarias c where c.centro_id = 'c0000000-0000-0000-0000-000000000001';
insert into transferencias (donante_id, cuenta_id, monto, fecha_transferencia, estado, revisado_en)
select 'a0000000-0000-0000-0000-000000000002', c.id, 1200, current_date, 'confirmada', now()
from cuentas_bancarias c where c.centro_id = 'c0000000-0000-0000-0000-000000000002';

commit;

-- Resumen de lo que quedó guardado.
select (select count(*) from usuarios)         as usuarios,
       (select count(*) from centros where verificacion = 'aprobado') as centros_aprobados,
       (select count(*) from articulos)        as articulos,
       (select count(*) from donaciones)       as donaciones,
       (select count(*) from comprobantes)     as comprobantes,
       (select count(*) from transferencias)   as transferencias;
