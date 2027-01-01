import time
from collections import defaultdict

from src.clients.nba import (
    CURRENT_SEASON,
    REQUEST_DELAY,
    TIROS,
    VARIOS_EQUIPOS,
    get_all_time_totals,
    get_career_totals,
    get_season_shooting,
    season_range,
)
from src.clients.supabase import get_supabase_client
from src.jobs.sync_early_careers import _con_cache
from src.jobs.sync_history import _fetch_all, _upsert_in_batches

PRIMERA_CON_TRIPLES = "1979-80"
FALLOS_SEGUIDOS = 3

Tiros = dict[str, int | None]
Carrera = dict[str, Tiros]


def _sumar(filas: list[dict]) -> Tiros:
    return {
        campo: None if any(f[campo] is None for f in filas) else sum(f[campo] for f in filas)
        for campo in TIROS
    }


def _por_temporadas(partidos: dict[str, dict[str, int]]) -> dict[str, Carrera]:
    carreras: dict[str, Carrera] = defaultdict(dict)
    temporadas = {season for jugadas in partidos.values() for season in jugadas}
    for season in season_range(min(temporadas), max(temporadas)):
        for player_id, tiros in get_season_shooting(season).items():
            if season in partidos.get(player_id, {}):
                carreras[player_id][season] = tiros
        time.sleep(REQUEST_DELAY)
    return carreras


def _por_diferencia(total: dict, jugadas: dict[str, int], carrera: Carrera) -> Carrera:
    faltan = [season for season in jugadas if season not in carrera]
    if len(faltan) != 1 or total["games_played"] != sum(jugadas.values()):
        return {}

    season = faltan[0]
    tiros: Tiros = {}
    for campo in TIROS:
        if total[campo] is None or (campo.startswith("fg3") and season < PRIMERA_CON_TRIPLES):
            tiros[campo] = None
            continue
        tiros[campo] = total[campo] - sum(t[campo] or 0 for t in carrera.values())
        if tiros[campo] < 0:
            return {}
    return {season: tiros}


def _por_jugador(player_id: str, faltan: list[str]) -> Carrera:
    regular, _ = _con_cache("carreras", player_id, lambda: get_career_totals(player_id))
    encontradas: Carrera = {}
    for season in faltan:
        etapas = [
            f
            for f in regular
            if f["season"] == season
            and f["games_played"] > 0
            and f["team_id"] != VARIOS_EQUIPOS
        ]
        if etapas:
            encontradas[season] = _sumar(etapas)
    return encontradas


def reunir(client) -> list[dict]:
    partidos: dict[str, dict[str, int]] = defaultdict(dict)
    for h in _fetch_all(client, "player_season_history", "player_id,season,games_played"):
        if h["season"] < CURRENT_SEASON:
            partidos[h["player_id"]][h["season"]] = h["games_played"] or 0

    carreras = _por_temporadas(partidos)
    print(f"{sum(map(len, carreras.values()))} temporadas de las listas de la NBA")

    for total in get_all_time_totals():
        player_id = total["player_id"]
        if player_id in partidos:
            carreras[player_id].update(
                _por_diferencia(total, partidos[player_id], carreras[player_id])
            )
    print(f"{sum(map(len, carreras.values()))} con las que salen por diferencia")

    huecos = {
        player_id: [season for season in jugadas if season not in carreras[player_id]]
        for player_id, jugadas in partidos.items()
    }
    huecos = {player_id: faltan for player_id, faltan in huecos.items() if faltan}
    print(f"{len(huecos)} jugadores por preguntar uno a uno")

    fallos = 0
    for player_id, faltan in sorted(huecos.items()):
        try:
            carreras[player_id].update(_por_jugador(player_id, faltan))
            fallos = 0
        except Exception as e:
            print(f"   {player_id}: error ({type(e).__name__})")
            fallos += 1
            if fallos == FALLOS_SEGUIDOS:
                print("   La NBA no contesta. Repite el job para pedir los que faltan.")
                break

    filas = [
        {"player_id": player_id, "season": season, **tiros}
        for player_id, carrera in carreras.items()
        for season, tiros in carrera.items()
    ]
    total = sum(map(len, partidos.values()))
    print(f"{len(filas)} temporadas con tiros de {total}")
    return filas


def sync_shooting_totals() -> None:
    client = get_supabase_client()
    guardadas = _upsert_in_batches(client, "player_season_history", reunir(client))
    print(f"{guardadas} temporadas guardadas")


if __name__ == "__main__":
    sync_shooting_totals()
