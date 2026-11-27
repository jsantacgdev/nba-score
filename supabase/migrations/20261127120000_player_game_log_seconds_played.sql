-- Segundos exactos jugados en cada partido.
--
-- minutes es numeric(4,1): guarda décimas de minuto (6 s) y, para la
-- temporada en curso, que viene de ESPN, solo minutos enteros. La CDN de la
-- NBA da el tiempo exacto ("PT31M29.00S") y lo rellena sync_seconds_played.
-- Vacío cuando no se sabe: la app enseña entonces los minutos.
alter table player_game_log add column if not exists seconds_played integer;
