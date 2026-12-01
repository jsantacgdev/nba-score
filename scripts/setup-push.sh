#!/usr/bin/env bash
# Deja listo en Supabase el envío de avisos push (función notify-games).
#
# 1. Aplica las migraciones pendientes (tablas push_devices y push_sent,
#    la RPC register_push_device y el cron de cada minuto).
# 2. Genera un secreto nuevo y lo pone en la función y en Vault, que es de
#    donde lo lee el cron. El secreto no se escribe en ningún fichero.
#
# Se puede repetir: rota el secreto y deja la URL al día.
set -euo pipefail
cd "$(dirname "$0")/.."

REF=$(cat supabase/.temp/project-ref)
SECRETO=$(node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))")
URL="https://${REF}.supabase.co/functions/v1/notify-games"

supabase db push --linked --yes

supabase secrets set "NOTIFY_GAMES_SECRET=${SECRETO}"

supabase db query --linked "
do \$\$
declare
  v record;
begin
  for v in select * from (values
    ('notify_games_url', '${URL}'),
    ('notify_games_secret', '${SECRETO}')
  ) as t(nombre, valor) loop
    if exists (select 1 from vault.secrets where name = v.nombre) then
      perform vault.update_secret((select id from vault.secrets where name = v.nombre), v.valor);
    else
      perform vault.create_secret(v.valor, v.nombre);
    end if;
  end loop;
end
\$\$;
" > /dev/null

echo "Listo. Cron programado:"
supabase db query --linked "select jobname, schedule, active from cron.job where jobname = 'notify-games';"
