
import time

from src.clients.nba import (
    FIRST_SEASON,
    REQUEST_DELAY,
    VARIOS_EQUIPOS,
    build_player_photo_url,
    get_player_career_splits,
    get_season_players,
    season_range,
)
from src.clients.supabase import get_supabase_client

BATCH_SIZE = 500

# Desde 1996-97 las medias salen de las estadisticas de liga (sync_history),
# que ya traen a todo el que jugo
ULTIMA_SIN_ESTADISTICAS = "1995-96"

STAT_FIELDS = (
    "minutes",
    "points",
    "rebounds",
    "assists",
    "steals",
    "blocks",
    "turnovers",
    "field_goal_pct",
    "three_point_pct",
    "free_throw_pct",
)

def _fetch_all(client, table: str, columns: str) -> list[dict]:
    rows: list[dict] = []
    offset = 0
    while True:
        consulta = client.table(table).select(columns)
        for columna in columns.split(","):
            consulta = consulta.order(columna.strip())
        result = consulta.range(offset, offset + 999).execute()
        if not result.data:
            break
        rows.extend(result.data)
        if len(result.data) < 1000:
            break
        offset += 1000
    return rows

def _upsert_in_batches(client, table: str, rows: list[dict]) -> int:
    total = 0
    for i in range(0, len(rows), BATCH_SIZE):
        result = client.table(table).upsert(rows[i : i + BATCH_SIZE]).execute()
        total += len(result.data)
    return total

def _weighted(rows: list[dict], field: str, total_games: int) -> float:
    # Solo si la NBA no da la fila con el total: los porcentajes asi son
    # aproximados, porque dependen de los tiros y no de los partidos
    if not total_games:
        return 0.0
    acumulado = sum((r[field] or 0) * (r["games_played"] or 0) for r in rows)
    decimales = 3 if field.endswith("_pct") else 1
    return round(acumulado / total_games, decimales)

def _completar_con_quien_jugo(
    client,
    roster_rows: list[dict],
    history: set[tuple[str, str]],
    valid_team_ids: set[str],
) -> tuple[dict[str, set[str]], dict[tuple[str, str], str]]:
    """
    Las temporadas jugadas que no tienen medias, este o no el jugador en la
    plantilla de ese año, y con que equipo acabo cada una. Da de alta a quien
    no tenga ficha.
    """
    conocidos = {r["id"] for r in _fetch_all(client, "players", "id")}
    huecos: dict[str, set[str]] = {}
    ultimo_equipo: dict[tuple[str, str], str] = {}
    nuevos: dict[str, dict] = {}

    primera = min((r["season"] for r in roster_rows), default=ULTIMA_SIN_ESTADISTICAS)
    for season in season_range(primera, ULTIMA_SIN_ESTADISTICAS):
        try:
            jugadores = get_season_players(season)
        except Exception as e:
            print(f"   {season}: no se sabe quien jugo ({e})")
            time.sleep(REQUEST_DELAY)
            continue

        for player_id, jugador in jugadores.items():
            if (player_id, season) in history:
                continue
            huecos.setdefault(player_id, set()).add(season)
            ultimo_equipo[(player_id, season)] = jugador["last_team_id"]
            if player_id not in conocidos:
                nombre, _, apellidos = jugador["player_name"].partition(" ")
                equipo = jugador["last_team_id"]
                nuevos[player_id] = {
                    "id": player_id,
                    "team_id": equipo if equipo in valid_team_ids else None,
                    "first_name": nombre,
                    "last_name": apellidos,
                    "photo_url": build_player_photo_url(player_id),
                    "is_active": False,
                }
        time.sleep(REQUEST_DELAY)

    if nuevos:
        _upsert_in_batches(client, "players", list(nuevos.values()))
        print(f"{len(nuevos)} jugadores dados de alta")

    return huecos, ultimo_equipo

def sync_career_history(force: bool = False) -> None:
    client = get_supabase_client()

    teams = client.table("teams").select("id").execute()
    valid_team_ids = {row["id"] for row in teams.data}

    print("Cargando estado actual...")
    # Lo anterior es de sync_early_careers: aqui sus huecos acabarian en ceros
    roster_rows = [
        r
        for r in _fetch_all(client, "player_season_teams", "player_id,season,team_id")
        if r["season"] >= FIRST_SEASON
    ]
    history = {
        (r["player_id"], r["season"])
        for r in _fetch_all(client, "player_season_history", "player_id,season")
    }
    champions = {
        r["season"]: r["team_id"]
        for r in _fetch_all(client, "season_champions", "season,team_id")
    }

    champion_squads: set[tuple[str, str]] = set()
    rosters_by_player: dict[str, set[str]] = {}
    for row in roster_rows:
        rosters_by_player.setdefault(row["player_id"], set()).add(row["season"])
        if champions.get(row["season"]) == row["team_id"]:
            champion_squads.add((row["player_id"], row["season"]))

    gaps: dict[str, set[str]] = {}
    for row in roster_rows:
        key = (row["player_id"], row["season"])
        if force or key not in history:
            gaps.setdefault(row["player_id"], set()).add(row["season"])

    # En las plantillas, que son las de final de temporada, faltan muchos de
    # los que cambiaron de equipo ese año
    print("Buscando quien jugo cada temporada...")
    huecos, ultimo_equipo = _completar_con_quien_jugo(
        client, roster_rows, history, valid_team_ids
    )
    for player_id, seasons in huecos.items():
        gaps.setdefault(player_id, set()).update(seasons)

    pending = sorted(gaps)
    total_pares = sum(len(v) for v in gaps.values())
    print(f"{total_pares} temporadas sin medias en {len(pending)} jugadores\n")

    if not pending:
        print("Nada que rellenar.")
        return

    creadas = 0
    errores = 0
    sin_datos = 0

    for i, player_id in enumerate(pending, start=1):
        try:
            splits = get_player_career_splits(player_id)
        except Exception as e:
            errores += 1
            print(f"   [{i}/{len(pending)}] {player_id}: error ({e})")
            time.sleep(REQUEST_DELAY)
            continue

        if not splits:
            sin_datos += 1
            print(f"   [{i}/{len(pending)}] {player_id}: sin ficha de carrera")
            time.sleep(REQUEST_DELAY)
            continue

        totales = {s["season"]: s for s in splits if s["team_id"] == VARIOS_EQUIPOS}
        por_temporada: dict[str, list[dict]] = {}
        for s in splits:
            if s["team_id"] in valid_team_ids:
                por_temporada.setdefault(s["season"], []).append(s)

        filas_historia = []
        filas_equipos = []
        for season in gaps[player_id]:
            etapas = por_temporada.get(season)
            if not etapas:
                continue

            total = totales.get(season) or (etapas[0] if len(etapas) == 1 else None)
            partidos = (
                total["games_played"]
                if total
                else sum(e["games_played"] or 0 for e in etapas)
            )
            principal = max(etapas, key=lambda e: e["games_played"] or 0)

            fila = {
                "player_id": player_id,
                "season": season,
                "primary_team_id": principal["team_id"],
                "team_count": len(etapas),
                "games_played": partidos,
                "won_championship": (player_id, season) in champion_squads
                or (
                    season in champions
                    and ultimo_equipo.get((player_id, season)) == champions[season]
                ),
            }
            for field in STAT_FIELDS:
                fila[field] = (
                    total[field] if total else _weighted(etapas, field, partidos)
                )
            filas_historia.append(fila)

            filas_equipos.extend(etapas)

        if filas_historia:
            _upsert_in_batches(client, "player_season_history", filas_historia)
            _upsert_in_batches(client, "player_season_teams", filas_equipos)
            creadas += len(filas_historia)
            anillos = sum(1 for f in filas_historia if f["won_championship"])
            marca = f" ({anillos} con anillo)" if anillos else ""
            print(f"   [{i}/{len(pending)}] {player_id}: "
                  f"{len(filas_historia)} temporadas{marca}")
        else:
            print(f"   [{i}/{len(pending)}] {player_id}: sin datos utiles")

        if i < len(pending):
            time.sleep(REQUEST_DELAY)

    print("\nCompletado.")
    print(f"   Temporadas con medias nuevas: {creadas}")
    if sin_datos:
        print(f"   Jugadores sin ficha de carrera en la API: {sin_datos}")
    if errores:
        print(f"   Errores: {errores} (puedes reejecutar para reintentar)")

if __name__ == "__main__":
    import sys

    sync_career_history(force="--force" in sys.argv)
