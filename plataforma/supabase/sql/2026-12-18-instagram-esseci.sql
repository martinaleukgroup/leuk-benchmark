-- ============================================================================
--  INSTAGRAM ESSE-CI — tercer perfil de Instagram, canal 'instagram_esseci'
--
--  Mismo esquema que Laftdren: misma página (selector Leuk | Laftdren | Esse-Ci),
--  canal aparte (meses, piezas, KPIs, responsables y avisos propios). Este SQL:
--    1. copia la config de KPIs de Instagram Leuk (otro nombre);
--    2. copia a los responsables de Instagram Leuk (hace / revisa);
--    3. hace que el paso "Calendarizado" valga para cualquier perfil de Instagram
--       (antes la lista de canales estaba escrita a mano).
--  Se puede correr más de una vez.
-- ============================================================================

insert into resultados_config (canal, config)
select 'instagram_esseci',
       jsonb_set(jsonb_set(config, '{nombre}', '"Instagram Esse-Ci"'),
                 '{objetivo}', '"Fortalecer el posicionamiento y la consideración de Esse-Ci."')
  from resultados_config where canal = 'instagram'
on conflict (canal) do nothing;

insert into contenidos_responsables (canal, email, papel, nombre)
select 'instagram_esseci', email, papel, nombre
  from contenidos_responsables where canal = 'instagram'
on conflict do nothing;

create or replace function contenidos_pasar(p_id uuid, p_a text) returns text
language plpgsql security definer set search_path = public as $$
declare
  m contenidos%rowtype;
  hay_revisor boolean;
  hay_hacedor boolean;
  puede boolean;
  pl jsonb;
  es_ig boolean;
begin
  select * into m from contenidos where id = p_id for update;
  if not found then raise exception 'La pieza no existe'; end if;
  if not puede_ver_contenidos() then raise exception 'No tenés acceso a Contenidos'; end if;
  select exists (select 1 from contenidos_responsables where canal = m.canal and papel = 'revisa') into hay_revisor;
  select exists (select 1 from contenidos_responsables where canal = m.canal and papel = 'hace')   into hay_hacedor;
  es_ig := m.canal like 'instagram%';

  if p_a in ('cambios', 'aprobado') then
    puede := es_responsable(m.canal, 'revisa') or rol_actual() = 'admin'
             or (not hay_revisor and puede_editar_contenidos());
    if m.estado <> 'revision' then raise exception 'La pieza no está esperando feedback'; end if;
    if p_a = 'aprobado' and exists (select 1 from contenidos_comentarios
                                     where contenido_id = p_id and tipo = 'sugerencia' and decision is null) then
      raise exception 'Quedan sugerencias sin resolver: aceptalas o descartalas antes';
    end if;
  elsif p_a in ('revision', 'calendarizado', 'publicado', 'borrador') then
    puede := es_responsable(m.canal, 'hace') or rol_actual() = 'admin'
             or (not hay_hacedor and puede_editar_contenidos());
    if p_a = 'revision' and m.estado not in ('borrador', 'cambios') then raise exception 'La pieza ya pidió feedback'; end if;
    if p_a = 'calendarizado' then
      if not es_ig then raise exception 'Calendarizado es sólo para Instagram'; end if;
      if m.estado <> 'aprobado' then raise exception 'Sólo se calendariza una pieza lista para publicar'; end if;
    end if;
    if p_a = 'publicado' then
      -- En Instagram hay que calendarizarla antes; en el resto, sale de "listo".
      if es_ig and m.estado <> 'calendarizado' then raise exception 'Primero marcala como calendarizada'; end if;
      if not es_ig and m.estado <> 'aprobado' then raise exception 'Sólo se publica una pieza lista para publicar'; end if;
    end if;
  else
    raise exception 'Paso desconocido: %', p_a;
  end if;
  if not puede then raise exception 'Este paso no te corresponde en este canal'; end if;

  -- Placas: todas al mismo estado. Al volver a trabajarla se descongela la imagen
  -- (la diseñadora la va a cambiar); al quedar lista, la app la vuelve a congelar.
  pl := coalesce(m.placas, '[]'::jsonb);
  if jsonb_array_length(pl) > 0 then
    select coalesce(jsonb_agg(case
             when p_a in ('aprobado', 'calendarizado', 'publicado') then p || '{"estado":"aprobado"}'::jsonb
             when p_a = 'cambios' then p || '{"estado":"revision"}'::jsonb
             else p || jsonb_build_object('estado', p_a, 'png', '', 'png_ts', null)
           end), '[]'::jsonb)
      into pl
      from jsonb_array_elements(m.placas) p;
  end if;

  update contenidos
     set placas = pl,
         copy_estado = case when p_a in ('calendarizado', 'publicado') then 'aprobado' else p_a end,
         estado = p_a
   where id = p_id;
  return p_a;
end $$;

select canal, papel, count(*) from contenidos_responsables where canal like 'instagram%' group by 1, 2 order by 1, 2;
