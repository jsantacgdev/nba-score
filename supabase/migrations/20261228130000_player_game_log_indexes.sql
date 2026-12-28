-- ============================================
-- Índices de player_game_log por temporada y por partido
-- ============================================
--
-- La tabla solo tenía índices por jugador, así que buscar una temporada o
-- un partido la leía entera (unas 577.000 filas, 90 MB). Con esas páginas
-- fuera de memoria, refresh_season_averages pasaba del tiempo límite y las
-- medias se quedaban atrasadas hasta la siguiente pasada, sin aviso: el
-- paso sigue en verde. Ocurrió el 24, el 25 y el 26 de diciembre de 2026.
--
--   season    recálculo de medias de la temporada
--   game_id   detalle de un partido en la app y huecos de la ingesta

create index if not exists idx_game_log_season on player_game_log(season);
create index if not exists idx_game_log_game on player_game_log(game_id);
