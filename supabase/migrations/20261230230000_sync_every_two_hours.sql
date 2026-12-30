select cron.schedule(
  t.nombre,
  t.cuando,
  format(
    $job$
    select net.http_post(
      url := 'https://api.github.com/repos/jsantacgdev/nba-score/actions/workflows/%s/dispatches',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || s.decrypted_secret,
        'Accept', 'application/vnd.github+json',
        'X-GitHub-Api-Version', '2022-11-28',
        'User-Agent', 'nba-scores-cron',
        'Content-Type', 'application/json'
      ),
      body := '{"ref":"main"}'::jsonb,
      timeout_milliseconds := 30000
    )
    from vault.decrypted_secrets s
    where s.name = 'github_actions_token';
    $job$,
    t.workflow
  )
)
from (
  values
    ('sync-espn', '5 */2 * * *', 'sync_espn.yml'),
    ('sync-daily', '10 */2 * * *', 'sync_daily.yml'),
    ('sync-scores', '17 */2 * * *', 'sync_scores.yml')
) as t (nombre, cuando, workflow);
