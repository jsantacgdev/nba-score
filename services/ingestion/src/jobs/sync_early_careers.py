"""
Las temporadas anteriores a 1984-85: carreras, playoffs, anillos y premios.

Completa a quien ya tenía ficha con media carrera (Kareem) y da de alta a
quien se retiró antes (Wilt). Es una carga de una sola vez, y se lanza en
local porque la NBA no contesta a GitHub Actions.

La NBA solo lo da jugador a jugador, unas dos mil peticiones, así que cada
respuesta se guarda en .cache: se puede cortar y seguir, y ensayar con
--dry-run sin escribir nada en la base.

Lo que entonces no se apuntaba se guarda vacío, que no es lo mismo que cero.
"""

import json
import time
from collections import defaultdict
from pathlib import Path

from src.clients.nba import (
    FIRST_SEASON,
    REQUEST_DELAY,
    VARIOS_EQUIPOS,
    build_player_photo_url,
    get_career_totals,
    get_player_index,
)
from src.clients.supabase import get_supabase_client
from src.jobs.sync_awards import get_player_awards
from src.jobs.sync_history import _fetch_all, _split_name, _upsert_in_batches

CACHE = Path(__file__).resolve().parents[2] / ".cache" / "nba"

MEDIAS = ("minutes", "points", "rebounds", "assists", "steals", "blocks", "turnovers")
TIROS = {
    "field_goal_pct": ("fg_made", "fg_attempted"),
    "three_point_pct": ("fg3_made", "fg3_attempted"),
    "free_throw_pct": ("ft_made", "ft_attempted"),
}
SUMAS = (*MEDIAS, *(campo for par in TIROS.values() for campo in par))

# Lo que se guarda de su ficha, si la NBA la tiene
CAMPOS_FICHA = (
    "position",
    "jersey_number",
    "height",
    "height_cm",
    "weight_kg",
    "college",
)

# Los Baltimore Bullets de 1948 no son ninguno de los equipos de hoy, y en
# season_champions esa temporada no tiene equipo
CAMPEON_DESAPARECIDO = {"1947-48": "1610610024"}

# Nadie con menos ha ganado un premio individual: basta con preguntar por
# estos y por los que jugaron en el campeón
PUNTOS_DE_PREMIO = 10.0


def _con_cache(carpeta: str, clave: str, pedir):
    """Lo que devuelva pedir, que solo se pregunta a la NBA la primera vez."""
    archivo = CACHE / carpeta / f"{clave}.json"
    if archivo.exists():
        return json.loads(archivo.read_text(encoding="utf-8"))
    datos = pedir()
    time.sleep(REQUEST_DELAY)
    archivo.parent.mkdir(parents=True, exist_ok=True)
    archivo.write_text(json.dumps(datos, ensure_ascii=False), encoding="utf-8")
    return datos


def _pedir_todos(titulo: str, carpeta: str, ids: list[str], pedir) -> dict[str, list]:
    respuestas: dict[str, list] = {}
    errores: list[str] = []
    for i, player_id in enumerate(ids, start=1):
        try:
            respuestas[player_id] = _con_cache(
                carpeta, player_id, lambda: pedir(player_id)
            )
        except Exception as e:
            errores.append(player_id)
            print(f"   {player_id}: error ({type(e).__name__}: {e})")
            time.sleep(REQUEST_DELAY)
        if i % 100 == 0:
            print(f"   {titulo}: {i} de {len(ids)}")
    if errores:
        print(f"   {titulo}: faltan {len(errores)}. Repite el job para pedirlos.")
    return respuestas


def _sumar(etapas: list[dict]) -> dict:
    """Varias etapas juntas. Si en alguna no se apuntaba algo, queda vacío."""
    total = {"games_played": sum(e["games_played"] for e in etapas)}
    for campo in SUMAS:
        valores = [e[campo] for e in etapas]
        total[campo] = None if None in valores else sum(valores)
    return total


def _medias(total: dict) -> dict:
    partidos = total["games_played"]
    medias = {
        campo: None if total[campo] is None else round(total[campo] / partidos, 1)
        for campo in MEDIAS
    }
    for campo, (dentro, intentados) in TIROS.items():
        if total[dentro] is None or total[intentados] is None:
            medias[campo] = None
        else:
            medias[campo] = round(total[dentro] / (total[intentados] or 1), 3)
    return medias


def _por_temporada(filas: list[dict]) -> dict[str, list[dict]]:
    """
    Lo que hizo con cada equipo, por temporada.

    La fila con el total de varios equipos se descarta: en algunas temporadas
    está mal. Sumando los equipos, la carrera de todos coincide con los
    totales históricos de la propia NBA.
    """
    temporadas: dict[str, list[dict]] = defaultdict(list)
    for fila in filas:
        if (
            fila["season"] < FIRST_SEASON
            and fila["games_played"] > 0
            and fila["team_id"] != VARIOS_EQUIPOS
        ):
            temporadas[fila["season"]].append(fila)
    return temporadas


def preparar(
    player_id: str,
    regular: list[dict],
    playoffs: list[dict],
    equipos: set[str],
) -> tuple[list[dict], list[dict], list[dict]]:
    """Sus filas de temporada, de temporada con cada equipo y de playoffs."""
    historia, etapas_equipo, eliminatorias = [], [], []

    for season, etapas in _por_temporada(regular).items():
        total = _sumar(etapas)
        principal = max(etapas, key=lambda e: e["games_played"])
        actual = principal["team_id"] in equipos

        historia.append(
            {
                "player_id": player_id,
                "season": season,
                "primary_team_id": principal["team_id"] if actual else None,
                "former_team": None if actual else principal["team_abbreviation"],
                "team_count": len({e["team_id"] for e in etapas}),
                "games_played": total["games_played"],
                **_medias(total),
            }
        )
        # Con un equipo desaparecido de por medio no hay desglose que guardar,
        # y la temporada sale entera con el equipo principal
        if all(e["team_id"] in equipos for e in etapas):
            etapas_equipo.extend(
                {
                    "player_id": player_id,
                    "season": season,
                    "team_id": e["team_id"],
                    "games_played": e["games_played"],
                    **_medias(e),
                }
                for e in etapas
            )

    for season, etapas in _por_temporada(playoffs).items():
        equipo = etapas[0]
        actual = equipo["team_id"] in equipos
        eliminatorias.append(
            {
                "player_id": player_id,
                "season": season,
                "team_id": equipo["team_id"] if actual else None,
                "former_team": None if actual else equipo["team_abbreviation"],
                **_sumar(etapas),
            }
        )

    return historia, etapas_equipo, eliminatorias


def _pendientes(client, todos: bool) -> dict[str, str]:
    """Quien ha jugado más partidos de los que tenemos suyos, con su nombre."""
    totales = _fetch_all(
        client, "player_all_time_totals", "player_id,player_name,games_played,through_season"
    )
    hasta = max(t["through_season"] for t in totales)
    nuestros: dict[str, int] = defaultdict(int)
    for h in _fetch_all(client, "player_season_history", "player_id,season,games_played"):
        if h["season"] <= hasta and (h["season"] >= FIRST_SEASON or not todos):
            nuestros[h["player_id"]] += h["games_played"] or 0
    return {
        t["player_id"]: t["player_name"]
        for t in totales
        if t["games_played"] > nuestros[t["player_id"]]
    }


def reunir(client, todos: bool = False) -> dict[str, list[dict]]:
    """Todas las filas que se van a guardar, por tabla y en orden."""
    equipos = {t["id"] for t in client.table("teams").select("id").execute().data}
    con_ficha = {p["id"] for p in _fetch_all(client, "players", "id")}
    campeones = {
        c["season"]: c["team_id"] or CAMPEON_DESAPARECIDO.get(c["season"])
        for c in _fetch_all(client, "season_champions", "season,competition,team_id")
        if c["competition"] == "nba" and c["season"] < FIRST_SEASON
    }

    nombres = _pendientes(client, todos)
    print(f"{len(nombres)} jugadores con la carrera incompleta o sin ficha")
    carreras = _pedir_todos("carreras", "carreras", sorted(nombres), get_career_totals)
    indice = _con_cache("indice", "jugadores", get_player_index)

    filas: dict[str, list[dict]] = {
        "players": [],
        "player_season_history": [],
        "player_season_teams": [],
        "player_playoff_totals": [],
        "player_awards": [],
    }
    candidatos: list[str] = []

    for player_id, (regular, playoffs) in carreras.items():
        historia, etapas, eliminatorias = preparar(
            player_id, regular, playoffs, equipos
        )
        if not historia:
            continue
        filas["player_season_history"] += historia
        filas["player_season_teams"] += etapas
        filas["player_playoff_totals"] += eliminatorias
        if any(h["points"] >= PUNTOS_DE_PREMIO for h in historia) or any(
            campeones.get(e["season"]) == e["team_id"] for e in regular + playoffs
        ):
            candidatos.append(player_id)

        if player_id not in con_ficha:
            nombre, apellidos = _split_name(nombres[player_id])
            ultimo = [e for e in regular if e["team_id"] != VARIOS_EQUIPOS][-1]["team_id"]
            filas["players"].append(
                {
                    "id": player_id,
                    "first_name": nombre,
                    "last_name": apellidos,
                    **indice.get(player_id, dict.fromkeys(CAMPOS_FICHA)),
                    "team_id": ultimo if ultimo in equipos else None,
                    "photo_url": build_player_photo_url(player_id),
                    "is_active": False,
                    "is_archive": True,
                }
            )

    premios = _pedir_todos("premios", "premios", candidatos, get_player_awards)
    filas["player_awards"] = [p for lista in premios.values() for p in lista]

    # Los anillos son los que reconoce la NBA, los mismos que salen en su palmarés
    anillos = {
        (p["player_id"], p["season"])
        for p in filas["player_awards"]
        if p["award"] == "champion"
    }
    for h in filas["player_season_history"]:
        h["won_championship"] = (h["player_id"], h["season"]) in anillos
    return filas


def sync_early_careers(dry_run: bool = False, todos: bool = False) -> None:
    client = get_supabase_client()
    filas = reunir(client, todos)

    print("\nPara guardar:")
    for tabla, lista in filas.items():
        print(f"   {tabla}: {len(lista)}")
    if dry_run:
        print("Ensayo: no se ha escrito nada.")
        return

    for tabla, lista in filas.items():
        print(f"   {tabla}: {_upsert_in_batches(client, tabla, lista)} guardadas")


if __name__ == "__main__":
    import sys

    sync_early_careers(dry_run="--dry-run" in sys.argv, todos="--force" in sys.argv)
