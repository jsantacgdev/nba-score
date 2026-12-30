"""
Playoffs de cada jugador desde 1984-85, sacados de la NBA.

Es una carga de una sola vez: la temporada en curso la mantiene al día
sync_season_averages con los box scores que ya entran cada noche.

Antes de repetirla: para los playoffs anteriores a 1996-97 la NBA no contesta
siempre lo mismo, y a veces le faltan jugadores. Las filas guardadas son las
que suman igual que los totales de cada equipo.
"""

import time

from src.clients.nba import (
    CURRENT_SEASON,
    REQUEST_DELAY,
    get_playoff_totals,
    season_range,
)
from src.clients.supabase import get_supabase_client
from src.jobs.sync_history import _fetch_all, _upsert_in_batches

PRIMERA_TEMPORADA = "1984-85"


def sync_playoff_totals(seasons: list[str]) -> None:
    client = get_supabase_client()
    conocidos = {row["id"] for row in _fetch_all(client, "players", "id")}
    fallidas: list[str] = []

    for n, season in enumerate(seasons, start=1):
        try:
            filas = get_playoff_totals(season)
        except Exception as e:
            print(f"[{n}/{len(seasons)}] {season}: error ({type(e).__name__}: {e})")
            fallidas.append(season)
            time.sleep(REQUEST_DELAY)
            continue

        validas = [f for f in filas if f["player_id"] in conocidos]
        guardadas = _upsert_in_batches(client, "player_playoff_totals", validas)
        aviso = f" ({len(filas) - len(validas)} sin ficha)" if len(validas) < len(filas) else ""
        print(f"[{n}/{len(seasons)}] {season}: {guardadas} jugadores{aviso}")
        time.sleep(REQUEST_DELAY)

    if fallidas:
        print(f"Sin cargar: {', '.join(fallidas)}. Repite con --season para cada una.")


if __name__ == "__main__":
    import sys

    if "--season" in sys.argv:
        temporadas = [sys.argv[sys.argv.index("--season") + 1]]
    else:
        # La actual queda fuera: sus playoffs salen de los box scores
        temporadas = season_range(PRIMERA_TEMPORADA, CURRENT_SEASON)[:-1]

    sync_playoff_totals(temporadas)
