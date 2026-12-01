-- Avisos push de los partidos de los equipos favoritos.
--
-- Los favoritos viven en el móvil, así que el servidor no sabe a quién
-- avisar. Cada móvil registra aquí su token de Expo y la lista de equipos
-- que sigue. La función notify-games mira ESPN cada minuto y manda un
-- aviso cuando empieza y cuando acaba cada partido de esos equipos.

create table if not exists push_devices (
  token text primary key,
  team_ids text[] not null default '{}',
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

-- Sin políticas: la app no lee ni escribe la tabla, solo pasa por
-- register_push_device. Así nadie puede sacar la lista de tokens.
alter table push_devices enable row level security;

create or replace function register_push_device(
  p_token text,
  p_team_ids text[],
  p_enabled boolean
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

  insert into push_devices (token, team_ids, enabled, updated_at)
  values (p_token, coalesce(p_team_ids, '{}'), p_enabled, now())
  on conflict (token) do update
    set team_ids = excluded.team_ids,
        enabled = excluded.enabled,
        updated_at = now();
end;
$$;

revoke all on function register_push_device(text, text[], boolean) from public;
grant execute on function register_push_device(text, text[], boolean) to anon, authenticated;

-- Un aviso por partido y momento. La función reserva la fila antes de
-- enviar, así que dos ejecuciones solapadas no mandan el mismo aviso.
create table if not exists push_sent (
  game_id text not null references games (id) on delete cascade,
  kind text not null check (kind in ('start', 'final')),
  devices int not null default 0,
  sent_at timestamptz not null default now(),
  primary key (game_id, kind)
);

alter table push_sent enable row level security;

-- Cada minuto, porque un aviso de inicio que llega a mitad del primer
-- cuarto ya no sirve. La función sale enseguida si ningún partido de un
-- equipo seguido está a punto de empezar o en juego.
--
-- La URL y el secreto van en Vault y no aquí: el repositorio es público.
-- Se crean una vez a mano:
--   select vault.create_secret('https://<ref>.supabase.co/functions/v1/notify-games', 'notify_games_url');
--   select vault.create_secret('<secreto>', 'notify_games_secret');
-- y el mismo secreto en la función: supabase secrets set NOTIFY_GAMES_SECRET=<secreto>
create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net with schema extensions;

select cron.schedule(
  'notify-games',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'notify_games_url'),
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'notify_games_secret'),
      'Content-Type',
      'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where exists (select 1 from vault.decrypted_secrets where name = 'notify_games_url');
  $$
);
