create table player_alert_state (
  player_id text primary key references players (id) on delete cascade,
  team_id text references teams (id),
  unattached boolean not null default false,
  out_since timestamptz
);

alter table player_alert_state enable row level security;

create table player_alerts (
  id bigint generated always as identity primary key,
  player_id text not null references players (id) on delete cascade,
  kind text not null check (kind in (
    'out', 'move', 'trade', 'signing', 'extension', 'renewal', 'rookie', 'claim', 'waive'
  )),
  from_team_id text references teams (id),
  to_team_id text references teams (id),
  deal_id text,
  injury_type text,
  injury_side text,
  injury_status text,
  return_date date,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  devices int not null default 0
);

alter table player_alerts enable row level security;

create index player_alerts_player on player_alerts (player_id, created_at desc);
create index player_alerts_pending on player_alerts (created_at) where sent_at is null;

create function detect_player_alerts()
returns int
language plpgsql
set search_path = public
as $$
declare
  nuevos int;
  total int := 0;
begin
  if not pg_try_advisory_xact_lock(hashtext('detect_player_alerts')) then
    return 0;
  end if;

  insert into player_alert_state (player_id, team_id, unattached)
  select p.id, p.team_id, p.team_id is null
  from players p
  where p.is_active and not p.is_archive
  on conflict (player_id) do nothing;

  update player_alert_state s
  set out_since = null
  where s.out_since is not null
    and (
      exists (
        select 1
        from player_game_log l
        join games g on g.id = l.game_id
        where l.player_id = s.player_id
          and l.game_date >= s.out_since - interval '2 days'
          and g.starts_at > s.out_since
          and coalesce(l.seconds_played, l.minutes, 0) > 0
      )
      or (
        exists (
          select 1 from player_injuries i
          where i.last_seen_at > now() - interval '6 hours'
        )
        and not exists (
          select 1 from player_injuries i
          where i.player_id = s.player_id
            and i.last_seen_at > now() - interval '20 hours'
        )
      )
    );

  with vigentes as (
    select distinct on (i.player_id)
      i.player_id, i.status, i.injury_type, i.side, i.return_date,
      i.reported_at, i.short_comment
    from player_injuries i
    where i.is_current and i.player_id is not null
    order by i.player_id, i.reported_at desc nulls last
  ),
  bajas as (
    update player_alert_state s
    set out_since = now()
    from vigentes i
    where i.player_id = s.player_id
      and s.out_since is null
      and (i.status like 'Out%' or i.status = 'Suspension')
      and i.reported_at > now() - interval '2 days'
      and coalesce(i.injury_type, '') not in ('Not Injury Related', 'Coach''s Decision')
      and coalesce(i.short_comment, '')
        !~* '\m(probable|questionable|doubtful|returned to|will play|is starting)\M'
      and not exists (
        select 1
        from player_game_log l
        join games g on g.id = l.game_id
        where l.player_id = s.player_id
          and l.game_date >= i.reported_at - interval '2 days'
          and g.starts_at > i.reported_at
          and coalesce(l.seconds_played, l.minutes, 0) > 0
      )
    returning s.player_id, i.status, i.injury_type, i.side, i.return_date
  )
  insert into player_alerts (
    player_id, kind, injury_status, injury_type, injury_side, return_date
  )
  select b.player_id, 'out', b.status, b.injury_type, b.side, b.return_date
  from bajas b;
  get diagnostics nuevos = row_count;
  total := total + nuevos;

  with cambios as (
    update player_alert_state s
    set team_id = c.ahora, unattached = false
    from (
      select
        v.player_id,
        case when not v.unattached then v.team_id end as antes,
        p.team_id as ahora
      from player_alert_state v
      join players p on p.id = v.player_id
      where p.team_id is not null
        and p.team_id is distinct from v.team_id
    ) c
    where s.player_id = c.player_id
    returning s.player_id, c.antes, c.ahora
  )
  insert into player_alerts (player_id, kind, from_team_id, to_team_id)
  select c.player_id, 'move', c.antes, c.ahora
  from cambios c
  where (select count(*) from cambios) <= 60
    and not exists (
      select 1 from player_alerts a
      where a.player_id = c.player_id
        and a.to_team_id = c.ahora
        and a.kind in ('move', 'trade', 'signing', 'claim')
        and a.created_at > now() - interval '14 days'
    );
  get diagnostics nuevos = row_count;
  total := total + nuevos;

  update player_alert_state s
  set unattached = (p.team_id is null)
  from players p
  where p.id = s.player_id
    and s.unattached is distinct from (p.team_id is null);

  with oficiales as (
    select distinct on (t.player_id, t.kind, t.desde, t.hasta)
      t.player_id, t.kind, t.desde, t.hasta, t.deal_id
    from (
      select
        x.player_id,
        x.deal_id,
        x.transaction_date,
        case
          when x.transaction_type = 'Trade' then 'trade'
          when x.transaction_type = 'Waive' then 'waive'
          when x.transaction_type = 'AwardOnWaivers' then 'claim'
          when x.transaction_type = 'Signing' then
            case
              when x.description ~* '\mExtension\M' then 'extension'
              when x.description ~* '\mRookie Scale Contract\M' then 'rookie'
              when x.description ~* '\mre-signed\M' then 'renewal'
              else 'signing'
            end
        end as kind,
        case when x.transaction_type = 'Waive' then x.team_id else x.from_team_id end as desde,
        case when x.transaction_type <> 'Waive' then x.team_id end as hasta
      from player_transactions x
      join players p on p.id = x.player_id
      where x.updated_at > now() - interval '1 day'
        and x.transaction_date > current_date - 10
    ) t
    where t.kind is not null
    order by t.player_id, t.kind, t.desde, t.hasta, t.transaction_date desc
  )
  insert into player_alerts (player_id, kind, from_team_id, to_team_id, deal_id)
  select o.player_id, o.kind, o.desde, o.hasta, o.deal_id
  from oficiales o
  where not exists (
    select 1 from player_alerts a
    where a.player_id = o.player_id
      and a.created_at > now() - interval '14 days'
      and (
        (
          a.kind = o.kind
          and a.from_team_id is not distinct from o.desde
          and a.to_team_id is not distinct from o.hasta
        )
        or (
          o.kind in ('trade', 'signing', 'claim')
          and a.kind in ('move', 'trade', 'signing', 'claim')
          and a.to_team_id = o.hasta
        )
      )
  );
  get diagnostics nuevos = row_count;
  total := total + nuevos;

  return total;
end;
$$;

revoke all on function detect_player_alerts() from public, anon, authenticated;

insert into player_alert_state (player_id, team_id, unattached, out_since)
select
  p.id,
  p.team_id,
  p.team_id is null,
  case
    when exists (
      select 1 from player_injuries i
      where i.player_id = p.id
        and i.is_current
        and (i.status like 'Out%' or i.status = 'Suspension')
    ) then now()
  end
from players p
where p.is_active and not p.is_archive;

select detect_player_alerts();

update player_alerts set sent_at = now();

select cron.schedule(
  'notify-players',
  '*/5 * * * *',
  $$
  select detect_player_alerts();
  select net.http_post(
    url := (
      select replace(decrypted_secret, '/notify-games', '/notify-players')
      from vault.decrypted_secrets where name = 'notify_games_url'
    ),
    headers := jsonb_build_object(
      'Authorization',
      'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'notify_games_secret'),
      'Content-Type',
      'application/json'
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  )
  where exists (select 1 from vault.decrypted_secrets where name = 'notify_games_url')
    and exists (
      select 1 from player_alerts
      where sent_at is null and created_at > now() - interval '6 hours'
    );
  $$
);
