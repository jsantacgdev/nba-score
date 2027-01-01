import time

from src.clients.nba import (
    FIRST_SEASON,
    REQUEST_DELAY,
    get_game_lines,
    get_season_lines,
    season_range,
)
from src.clients.supabase import get_supabase_client
from src.jobs.old_box_score_fixes import JUGADORES_CONFUNDIDOS, JUGADORES_SIN_NOMBRE
from src.jobs.sync_history import _fetch_all, _upsert_in_batches

ULTIMA_ANTIGUA = "2008-09"
MAX_INTENTOS = 4
SIN_NOMBRE = "Jugador sin identificar"
MINUTOS_POR_EQUIPO = 240
MARGEN_REDONDEO = 5
MINUTOS_EXACTOS_HASTA = "1995-96"
TIPOS = {
    "regular": "Regular Season",
    "playoffs": "Playoffs",
    "preseason": "Pre Season",
}


def _partidos(client, season: str) -> list[dict]:
    partidos: list[dict] = []
    while True:
        lote = (
            client.table("games")
            .select("id, season_type, home_team_id, away_team_id, score_home, score_away")
            .eq("season", season)
            .eq("status", "final")
            .order("id")
            .range(len(partidos), len(partidos) + 999)
            .execute()
            .data
        )
        partidos.extend(lote)
        if len(lote) < 1000:
            return partidos


def _cuadra(partido: dict, jugadores: dict[str, dict]) -> bool:
    puntos = {partido["home_team_id"]: 0, partido["away_team_id"]: 0}
    for jugador in jugadores.values():
        if jugador["team_id"] not in puntos:
            return False
        puntos[jugador["team_id"]] += jugador["points"]
    return (
        puntos[partido["home_team_id"]] == partido["score_home"]
        and puntos[partido["away_team_id"]] == partido["score_away"]
    )


def _corregir(game_id: str, jugadores: dict[str, dict]) -> dict[str, dict]:
    cambios = dict(JUGADORES_SIN_NOMBRE)
    for (equivocado, real), partidos in JUGADORES_CONFUNDIDOS.items():
        if game_id in partidos:
            cambios[equivocado] = real
    return {
        real if (real := cambios.get(jugador_id)) and real not in jugadores else jugador_id: jugador
        for jugador_id, jugador in jugadores.items()
    }


def _nombre(jugador: dict) -> str:
    return jugador["name"] or SIN_NOMBRE


def _completo(season: str, partido: dict, jugadores: dict[str, dict]) -> bool:
    minimo = MINUTOS_POR_EQUIPO
    if season > MINUTOS_EXACTOS_HASTA:
        minimo -= MARGEN_REDONDEO
    minutos = {partido["home_team_id"]: 0, partido["away_team_id"]: 0}
    if not _cuadra(partido, jugadores):
        return False
    for jugador in jugadores.values():
        minutos[jugador["team_id"]] += jugador["line"][0]
    return min(minutos.values()) >= minimo


def _juntar(partido: dict, actual: dict[str, dict], recibido: dict[str, dict]) -> dict[str, dict]:
    return max(
        ({**recibido, **actual}, actual, recibido),
        key=lambda jugadores: (_cuadra(partido, jugadores), len(jugadores)),
    )


def _pedir(season: str, tipo: str, partidos: list[dict]) -> dict[str, dict[str, dict]]:
    reunidos: dict[str, dict[str, dict]] = {p["id"]: {} for p in partidos}
    respuestas = 0
    for _ in range(MAX_INTENTOS):
        try:
            recibidos = get_season_lines(season, TIPOS[tipo])
        except Exception as e:
            print(f"   {season} {tipo}: {type(e).__name__}, se repite")
            time.sleep(REQUEST_DELAY)
            continue

        respuestas += 1
        hay_nuevos = False
        for partido in partidos:
            actual = reunidos[partido["id"]]
            recibido = recibidos.get(partido["id"], {})
            hay_nuevos = hay_nuevos or not recibido.keys() <= actual.keys()
            reunidos[partido["id"]] = _juntar(partido, actual, recibido)
        time.sleep(REQUEST_DELAY)
        if respuestas > 1 and not hay_nuevos:
            break

    for partido in partidos:
        if _completo(season, partido, reunidos[partido["id"]]):
            continue
        try:
            suelta = get_game_lines(partido["id"])
        except Exception as e:
            print(f"   {partido['id']}: {type(e).__name__}")
            suelta = {}
        reunidos[partido["id"]] = _juntar(partido, reunidos[partido["id"]], suelta)
        time.sleep(REQUEST_DELAY)
    return reunidos


def sync_old_box_scores(seasons: list[str]) -> None:
    client = get_supabase_client()
    conocidos = {fila["id"] for fila in _fetch_all(client, "players", "id")}
    sin_guardar: list[str] = []
    descuadrados: list[str] = []

    for n, season in enumerate(seasons, start=1):
        por_tipo: dict[str, list[dict]] = {}
        for partido in _partidos(client, season):
            if partido["season_type"] in TIPOS:
                por_tipo.setdefault(partido["season_type"], []).append(partido)

        filas = []
        for tipo, partidos in por_tipo.items():
            reunidos = _pedir(season, tipo, partidos)
            for partido in partidos:
                jugadores = _corregir(partido["id"], reunidos[partido["id"]])
                if not jugadores:
                    sin_guardar.append(partido["id"])
                    continue
                if not _cuadra(partido, jugadores):
                    descuadrados.append(partido["id"])
                filas.append(
                    {
                        "game_id": partido["id"],
                        "lines": [
                            [
                                jugador_id,
                                int(jugador["team_id"] == partido["home_team_id"]),
                                *jugador["line"],
                                *([] if jugador_id in conocidos else [_nombre(jugador)]),
                            ]
                            for jugador_id, jugador in jugadores.items()
                        ],
                    }
                )

        guardados = _upsert_in_batches(client, "old_box_scores", filas)
        print(f"[{n}/{len(seasons)}] {season}: {guardados} partidos")

    if sin_guardar:
        print(f"{len(sin_guardar)} partidos sin guardar: {', '.join(sin_guardar)}")
    if descuadrados:
        print(f"{len(descuadrados)} no suman el marcador: {', '.join(descuadrados)}")


if __name__ == "__main__":
    import sys

    if "--season" in sys.argv:
        temporadas = [sys.argv[sys.argv.index("--season") + 1]]
    else:
        temporadas = season_range(FIRST_SEASON, ULTIMA_ANTIGUA)

    sync_old_box_scores(temporadas)
