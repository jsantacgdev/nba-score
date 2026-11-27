"""
Segundos jugados por cada jugador en cada partido.

El box score de la temporada en curso sale de ESPN, que solo da minutos
enteros ("34"). El de la CDN de la NBA trae el tiempo exacto
("PT31M29.00S"): de ahí salen los segundos, que se guardan en
seconds_played sin tocar el resto de la fila.

Solo actualiza filas que ya existen. Si un jugador sale en la NBA pero no
en nuestra tabla (ESPN no lo cruzó por el nombre), se ignora: crear la fila
solo con los segundos dejaría un box score vacío.

    python -m src.jobs.sync_seconds_played              # últimos 3 días
    python -m src.jobs.sync_seconds_played --dias 30
    python -m src.jobs.sync_seconds_played --season 2026-27   # temporada entera
"""

import sys
import time
from datetime import datetime, timedelta, timezone

from src.clients.nba import CURRENT_SEASON, _detalle_error, get_seconds_played_cdn
from src.clients.supabase import get_supabase_client

PAGE_SIZE = 1000
# La CDN aguanta más ritmo que stats.nba.com, que pide 1,5 s entre llamadas
REQUEST_DELAY = 0.5


def _pendientes(client, season: str, desde: datetime | None) -> dict[str, set[str]]:
    """Jugadores sin segundos que sí jugaron, agrupados por partido."""
    por_partido: dict[str, set[str]] = {}
    offset = 0
    while True:
        consulta = (
            client.table("player_game_log")
            .select("game_id, player_id")
            .eq("season", season)
            .is_("seconds_played", "null")
            .gt("minutes", 0)
        )
        if desde:
            consulta = consulta.gte("game_date", desde.isoformat())
        pagina = (
            consulta.order("game_id")
            .order("player_id")
            .range(offset, offset + PAGE_SIZE - 1)
            .execute()
            .data
        )
        if not pagina:
            break
        for fila in pagina:
            por_partido.setdefault(fila["game_id"], set()).add(fila["player_id"])
        if len(pagina) < PAGE_SIZE:
            break
        offset += PAGE_SIZE
    return por_partido


def sync_seconds_played(season: str = CURRENT_SEASON, dias: int | None = 3) -> None:
    client = get_supabase_client()
    desde = datetime.now(timezone.utc) - timedelta(days=dias) if dias else None

    pendientes = _pendientes(client, season, desde)
    ambito = f"de los últimos {dias} días" if dias else f"de toda la {season}"
    print(f"Segundos jugados {ambito}: {len(pendientes)} partidos por completar")
    if not pendientes:
        return

    filas_total = sin_datos = fallos = 0
    for i, (game_id, jugadores) in enumerate(sorted(pendientes.items()), start=1):
        try:
            segundos = get_seconds_played_cdn(game_id)
        except Exception as e:
            fallos += 1
            print(f"   [{i}/{len(pendientes)}] {game_id}: CDN falló ({_detalle_error(e)})")
            time.sleep(REQUEST_DELAY)
            continue

        filas = [
            {"player_id": p, "game_id": game_id, "seconds_played": segundos[p]}
            for p in jugadores
            if p in segundos
        ]
        if not filas:
            sin_datos += 1
        else:
            # Upsert con solo la clave y los segundos: al chocar con la fila
            # existente actualiza esa columna y deja el resto como estaba
            client.table("player_game_log").upsert(filas).execute()
            filas_total += len(filas)

        if i % 25 == 0:
            print(f"   [{i}/{len(pendientes)}] {filas_total} jugadores con segundos")
        time.sleep(REQUEST_DELAY)

    print(f"\nCompletado: {filas_total} jugadores con segundos")
    if sin_datos:
        print(f"   Partidos sin datos en la CDN: {sin_datos}")
    if fallos:
        print(f"   Partidos con error: {fallos}")


if __name__ == "__main__":
    temporada = CURRENT_SEASON
    dias: int | None = 3
    if "--season" in sys.argv:
        temporada = sys.argv[sys.argv.index("--season") + 1]
        dias = None
    if "--dias" in sys.argv:
        dias = int(sys.argv[sys.argv.index("--dias") + 1])
    sync_seconds_played(season=temporada, dias=dias)
