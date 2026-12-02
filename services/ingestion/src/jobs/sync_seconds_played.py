"""
Segundos jugados por cada jugador en cada partido.

El box score de la temporada en curso sale de ESPN, que solo da minutos
enteros ("34"). El de la NBA trae el tiempo exacto ("PT31M29.00S"): de ahí
salen los segundos, que se guardan en seconds_played sin tocar el resto de
la fila.

No hay un job que los rellene por su cuenta: sync_espn_results llama a
completar_segundos en cuanto guarda el box score de un partido terminado.
Si la NBA aún no tiene el fichero, la siguiente pasada lo vuelve a intentar.

Solo actualiza filas que ya existen. Si un jugador sale en la NBA pero no
en nuestra tabla (ESPN no lo cruzó por el nombre), se ignora: crear la fila
solo con los segundos dejaría un box score vacío.

A mano, para recuperar partidos antiguos:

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
REQUEST_DELAY = 0.5


def _pendientes(
    client,
    game_ids: list[str] | None = None,
    season: str | None = None,
    desde: datetime | None = None,
) -> dict[str, set[str]]:
    """Jugadores sin segundos que sí jugaron, agrupados por partido."""
    por_partido: dict[str, set[str]] = {}
    offset = 0
    while True:
        consulta = (
            client.table("player_game_log")
            .select("game_id, player_id")
            .is_("seconds_played", "null")
            .gt("minutes", 0)
        )
        if game_ids is not None:
            consulta = consulta.in_("game_id", game_ids)
        if season:
            consulta = consulta.eq("season", season)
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


def completar_segundos(
    client,
    game_ids: list[str] | None = None,
    season: str | None = None,
    desde: datetime | None = None,
) -> int:
    """Pone los segundos de la NBA a las filas que no los tienen. Devuelve cuántas."""
    if game_ids is not None and not game_ids:
        return 0

    pendientes = _pendientes(client, game_ids, season, desde)
    if not pendientes:
        return 0
    print(f"\nSegundos jugados: {len(pendientes)} partidos por completar")

    filas_total = 0
    for i, (game_id, jugadores) in enumerate(sorted(pendientes.items()), start=1):
        if i > 1:
            time.sleep(REQUEST_DELAY)
        try:
            segundos = get_seconds_played_cdn(game_id)
        except Exception as e:
            print(f"   {game_id}: la NBA falló ({_detalle_error(e)}), se reintenta en la próxima pasada")
            continue

        filas = [
            {"player_id": p, "game_id": game_id, "seconds_played": segundos[p]}
            for p in jugadores
            if p in segundos
        ]
        if not filas:
            print(f"   {game_id}: la NBA aún no tiene el box score")
            continue

        # Upsert con solo la clave y los segundos: al chocar con la fila
        # existente actualiza esa columna y deja el resto como estaba
        client.table("player_game_log").upsert(filas).execute()
        filas_total += len(filas)
        if len(pendientes) <= 25 or i % 25 == 0:
            print(f"   {game_id}: {len(filas)} jugadores con segundos")

    print(f"   {filas_total} jugadores con segundos guardados")
    return filas_total


if __name__ == "__main__":
    temporada = CURRENT_SEASON
    dias: int | None = 3
    if "--season" in sys.argv:
        temporada = sys.argv[sys.argv.index("--season") + 1]
        dias = None
    if "--dias" in sys.argv:
        dias = int(sys.argv[sys.argv.index("--dias") + 1])

    desde = datetime.now(timezone.utc) - timedelta(days=dias) if dias else None
    completar_segundos(get_supabase_client(), season=temporada, desde=desde)
