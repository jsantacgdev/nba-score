"""
Lo que ha sumado cada jugador en toda la historia de la NBA, para los líderes
históricos.

Es una carga de una sola vez. Guarda los totales hasta la temporada pasada; lo
que se juega desde entonces lo suma la función all_time_leaders con los box
scores que ya entran cada noche. Si se repite años después, el resultado es el
mismo con menos partidos que sumar.
"""

from src.clients.nba import CURRENT_SEASON, get_all_time_totals, season_range
from src.clients.supabase import get_supabase_client
from src.jobs.sync_history import _upsert_in_batches


def sync_all_time_totals() -> None:
    hasta = season_range("2000-01", CURRENT_SEASON)[-2]
    print(f"Pidiendo a la NBA los totales de toda la historia hasta {hasta}...")
    filas = [{**f, "through_season": hasta} for f in get_all_time_totals()]

    guardadas = _upsert_in_batches(get_supabase_client(), "player_all_time_totals", filas)
    print(f"{guardadas} jugadores guardados")


if __name__ == "__main__":
    sync_all_time_totals()
