-- Avisos del final de los partidos de los jugadores favoritos.
--
-- Cada móvil registra también a qué jugadores sigue. Cuando acaba un partido
-- en el que ha jugado alguno, notify-games manda el resultado con su línea.
alter table push_devices
  add column if not exists player_ids text[] not null default '{}';

-- Se borra la anterior en vez de dejar las dos: con las dos, una llamada con
-- tres parámetros valdría para ambas y PostgREST no sabría cuál usar.
drop function if exists register_push_device(text, text[], boolean);

-- p_player_ids es opcional: las versiones de la app que no lo conocen siguen
-- registrándose con tres parámetros, y entonces no se toca lo que hubiera.
create function register_push_device(
  p_token text,
  p_team_ids text[],
  p_enabled boolean,
  p_player_ids text[] default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_token !~ '^ExponentPushToken\[[^]\s]{10,}\]$' then
    raise exception 'Token de Expo no válido';
  end if;

  if exists (
    select 1 from unnest(coalesce(p_team_ids, '{}')) as t(id)
    where not exists (select 1 from teams where teams.id = t.id)
  ) then
    raise exception 'Equipo desconocido';
  end if;

  -- La llama cualquiera con la clave pública: sin tope, una lista enorme
  -- haría lenta la función que corre cada minuto
  if cardinality(p_player_ids) > 200 then
    raise exception 'Demasiados jugadores';
  end if;

  insert into push_devices (token, team_ids, player_ids, enabled, updated_at)
  values (
    p_token,
    coalesce(p_team_ids, '{}'),
    -- Un jugador borrado de la base no debe dejar al móvil sin avisos
    array(select id from players where id = any (p_player_ids)),
    p_enabled,
    now()
  )
  on conflict (token) do update
    set team_ids = excluded.team_ids,
        player_ids = case
          when p_player_ids is null then push_devices.player_ids
          else excluded.player_ids
        end,
        enabled = excluded.enabled,
        updated_at = now();
end;
$$;

revoke all on function register_push_device(text, text[], boolean, text[]) from public;
grant execute on function register_push_device(text, text[], boolean, text[])
  to anon, authenticated;
