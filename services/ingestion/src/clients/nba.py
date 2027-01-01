from nba_api.stats.static import teams as nba_teams_static
from nba_api.stats.endpoints import commonteamroster
from nba_api.stats.endpoints import leaguedashplayerstats
from nba_api.stats.endpoints import playergamelog
from nba_api.stats.endpoints import playercareerstats
from nba_api.stats.endpoints import playerindex
from nba_api.stats.endpoints import leaguegamefinder
from nba_api.stats.endpoints import leaguegamelog
from nba_api.stats.endpoints import leagueleaders
from nba_api.stats.endpoints import scoreboardv2
from nba_api.stats.endpoints import scheduleleaguev2
from nba_api.stats.endpoints import boxscoretraditionalv3
from datetime import date, datetime
import re
import time

import httpx
from nba_api.stats.library.http import NBAStatsHTTP

CURRENT_SEASON = "2026-27"

# Desde aquí se carga temporada a temporada. Lo anterior va jugador a jugador
# (sync_early_careers), porque tiene huecos que no son ceros
FIRST_SEASON = "1984-85"

REQUEST_DELAY = 1.5

_TEAM_NAMES: dict[str, str] = {}

def get_team_name(team_id: str) -> str:
    global _TEAM_NAMES
    if not _TEAM_NAMES:
        _TEAM_NAMES = {
            str(t["id"]): t["full_name"] for t in nba_teams_static.get_teams()
        }
    return _TEAM_NAMES.get(str(team_id), str(team_id))

def season_date_range(season: str = CURRENT_SEASON) -> tuple[date, date]:
    start_year = int(season.split("-")[0])
    return date(start_year, 9, 1), date(start_year + 1, 10, 31)

SEASON_TYPE_BY_PREFIX = {
    "001": "preseason",
    "002": "regular",
    "003": "allstar",
    "004": "playoffs",
    "005": "playin",
    "006": "cup_final",
}

def season_type_from_id(game_id: str) -> str:
    return SEASON_TYPE_BY_PREFIX.get(str(game_id)[:3], "regular")

def _id(value) -> str:
    if isinstance(value, str):
        return value.strip()
    if isinstance(value, float):
        if value != value:  # NaN
            return ""
        if value.is_integer():
            return str(int(value))
    return str(value)

def _texto(valor) -> str | None:
    if valor is None:
        return None
    if isinstance(valor, float) and valor != valor:
        return None
    texto = str(valor).strip()
    return None if texto in ("", "nan", "None", "NaN", "NaT", "<NA>") else texto


def build_team_logo_url(abbreviation: str) -> str:
    """URL del logo del equipo (PNG vía ESPN CDN) con parseo de excepciones."""
    abbr_lower = abbreviation.lower()
    
    espn_exceptions = {
        "uta": "utah",
        "nop": "no"
    }

    final_abbr = espn_exceptions.get(abbr_lower, abbr_lower)

    return f"https://a.espncdn.com/i/teamlogos/nba/500/{final_abbr}.png"

def build_player_photo_url(player_id: str) -> str:
    """URL de la foto del jugador (PNG transparente, NBA CDN)."""
    return f"https://cdn.nba.com/headshots/nba/latest/1040x760/{player_id}.png"

def _altura_cm(texto) -> int | None:
    """
    La NBA publica la altura como "6-8": pies y pulgadas.

    Se guarda tambien en centimetros porque es como se lee aqui.
    """
    partes = str(texto or "").strip().split("-")
    if len(partes) != 2:
        return None
    try:
        return round((int(partes[0]) * 12 + int(partes[1])) * 2.54)
    except ValueError:
        return None


def _peso_kg(texto) -> int | None:
    """El peso viene en libras."""
    try:
        return round(float(str(texto).strip()) * 0.453592)
    except (TypeError, ValueError):
        return None


def _fecha_nacimiento(texto) -> str | None:
    """'MAR 03, 1998' -> '1998-03-03'."""
    meses = {
        "JAN": 1, "FEB": 2, "MAR": 3, "APR": 4, "MAY": 5, "JUN": 6,
        "JUL": 7, "AUG": 8, "SEP": 9, "OCT": 10, "NOV": 11, "DEC": 12,
    }
    encontrado = re.match(r"([A-Z]{3})\s+(\d{1,2}),\s*(\d{4})", str(texto or "").strip().upper())
    if not encontrado:
        return None
    mes = meses.get(encontrado.group(1))
    if not mes:
        return None
    return f"{encontrado.group(3)}-{mes:02d}-{int(encontrado.group(2)):02d}"


def _experiencia(texto) -> int | None:
    """'R' es novato; el resto son temporadas jugadas."""
    valor = str(texto or "").strip().upper()
    if valor == "R":
        return 0
    try:
        return int(valor)
    except ValueError:
        return None


def get_team_roster(team_id: str, season: str = CURRENT_SEASON) -> list[dict]:
    """Obtiene la plantilla de un equipo."""
    roster = commonteamroster.CommonTeamRoster(
        team_id=int(team_id),
        season=season,
        timeout=30,
    )
    df = roster.get_data_frames()[0]

    players = []
    for _, row in df.iterrows():
        full_name = str(row["PLAYER"]).strip()
        parts = full_name.split(" ", 1)
        first_name = parts[0]
        last_name = parts[1] if len(parts) > 1 else ""

        jersey = _texto(row.get("NUM"))
        position = _texto(row.get("POSITION"))

        players.append(
            {
                "id": _id(row["PLAYER_ID"]),
                "team_id": str(team_id),
                "first_name": first_name,
                "last_name": last_name,
                "position": position,
                "jersey_number": jersey,
                "photo_url": build_player_photo_url(_id(row["PLAYER_ID"])),
                "is_active": True,
                "height": _texto(row.get("HEIGHT")),
                "height_cm": _altura_cm(row.get("HEIGHT")),
                "weight_kg": _peso_kg(row.get("WEIGHT")),
                "birth_date": _fecha_nacimiento(row.get("BIRTH_DATE")),
                "experience": _experiencia(row.get("EXP")),
                "college": _texto(row.get("SCHOOL")),
            }
        )

    return players

def get_all_rosters(team_ids: list[str], season: str = CURRENT_SEASON) -> list[dict]:
    """Recorre todos los equipos con pausas entre peticiones."""
    all_players = []

    for i, team_id in enumerate(team_ids, start=1):
        team_name = get_team_name(team_id)
        print(f"   [{i}/{len(team_ids)}] Obteniendo plantilla del equipo {team_name}...")
        try:
            players = get_team_roster(team_id, season)
            all_players.extend(players)
            print(f"        → {len(players)} jugadores")
        except Exception as e:
            print(f"        Error con el equipo {team_name}: {e}")

        # Pausa entre peticiones (excepto en la última)
        if i < len(team_ids):
            time.sleep(REQUEST_DELAY)

    return all_players

TEAM_METADATA: dict[int, dict[str, str]] = {
    # Conferencia Este - División Atlántico
    1610612738: {"conference": "East", "division": "Atlantic"},   # Celtics
    1610612751: {"conference": "East", "division": "Atlantic"},   # Nets
    1610612752: {"conference": "East", "division": "Atlantic"},   # Knicks
    1610612755: {"conference": "East", "division": "Atlantic"},   # 76ers
    1610612761: {"conference": "East", "division": "Atlantic"},   # Raptors
    # Conferencia Este - División Central
    1610612741: {"conference": "East", "division": "Central"},    # Bulls
    1610612739: {"conference": "East", "division": "Central"},    # Cavaliers
    1610612765: {"conference": "East", "division": "Central"},    # Pistons
    1610612754: {"conference": "East", "division": "Central"},    # Pacers
    1610612749: {"conference": "East", "division": "Central"},    # Bucks
    # Conferencia Este - División Sureste
    1610612737: {"conference": "East", "division": "Southeast"},  # Hawks
    1610612766: {"conference": "East", "division": "Southeast"},  # Hornets
    1610612748: {"conference": "East", "division": "Southeast"},  # Heat
    1610612753: {"conference": "East", "division": "Southeast"},  # Magic
    1610612764: {"conference": "East", "division": "Southeast"},  # Wizards
    # Conferencia Oeste - División Noroeste
    1610612743: {"conference": "West", "division": "Northwest"},  # Nuggets
    1610612750: {"conference": "West", "division": "Northwest"},  # Timberwolves
    1610612760: {"conference": "West", "division": "Northwest"},  # Thunder
    1610612757: {"conference": "West", "division": "Northwest"},  # Trail Blazers
    1610612762: {"conference": "West", "division": "Northwest"},  # Jazz
    # Conferencia Oeste - División Pacífico
    1610612744: {"conference": "West", "division": "Pacific"},    # Warriors
    1610612746: {"conference": "West", "division": "Pacific"},    # Clippers
    1610612747: {"conference": "West", "division": "Pacific"},    # Lakers
    1610612756: {"conference": "West", "division": "Pacific"},    # Suns
    1610612758: {"conference": "West", "division": "Pacific"},    # Kings
    # Conferencia Oeste - División Suroeste
    1610612742: {"conference": "West", "division": "Southwest"},  # Mavericks
    1610612745: {"conference": "West", "division": "Southwest"},  # Rockets
    1610612763: {"conference": "West", "division": "Southwest"},  # Grizzlies
    1610612740: {"conference": "West", "division": "Southwest"},  # Pelicans
    1610612759: {"conference": "West", "division": "Southwest"},  # Spurs
}

def get_all_teams() -> list[dict]:
    """Devuelve los equipos de la NBA enriquecidos con conferencia, división y logo."""
    raw_teams = nba_teams_static.get_teams()
    enriched = []

    for team in raw_teams:
        meta = TEAM_METADATA.get(team["id"], {"conference": "East", "division": None})
        enriched.append(
            {
                "id": str(team["id"]),
                "name": team["nickname"],
                "full_name": team["full_name"],
                "abbreviation": team["abbreviation"],
                "city": team["city"],
                "conference": meta["conference"],
                "division": meta["division"],
                "logo_url": build_team_logo_url(team["abbreviation"]),
            }
        )

    return enriched

def get_season_stats(season: str = CURRENT_SEASON) -> list[dict]:
    """Obtiene las medias de temporada de todos los jugadores en una sola llamada."""
    stats = leaguedashplayerstats.LeagueDashPlayerStats(
        season=season,
        per_mode_detailed="PerGame",
        timeout=30,
    )
    df = stats.get_data_frames()[0]

    results = []
    for _, row in df.iterrows():
        results.append(
            {
                "player_id": _id(row["PLAYER_ID"]),
                "season": season,
                "games_played": int(row["GP"]),
                "minutes": round(float(row["MIN"]), 1),
                "points": round(float(row["PTS"]), 1),
                "rebounds": round(float(row["REB"]), 1),
                "assists": round(float(row["AST"]), 1),
                "steals": round(float(row["STL"]), 1),
                "blocks": round(float(row["BLK"]), 1),
                "field_goal_pct": round(float(row["FG_PCT"]), 3),
                "three_point_pct": round(float(row["FG3_PCT"]), 3),
                "free_throw_pct": round(float(row["FT_PCT"]), 3),
            }
        )

    return results

def get_player_game_log(player_id: str, season: str = CURRENT_SEASON) -> list[dict]:
    """Obtiene el historial de partidos de un jugador en una temporada."""
    log = playergamelog.PlayerGameLog(
        player_id=int(player_id),
        season=season,
        timeout=30,
    )
    df = log.get_data_frames()[0]

    games = []
    for _, row in df.iterrows():
        matchup = str(row["MATCHUP"])
        is_home = "vs." in matchup

        opponent = None
        if "vs." in matchup:
            opponent = matchup.split("vs.")[-1].strip()
        elif "@" in matchup:
            opponent = matchup.split("@")[-1].strip()

        games.append(
            {
                "player_id": str(player_id),
                "game_id": _id(row["Game_ID"]),
                "game_date": str(row["GAME_DATE"]),
                "season": season,
                "matchup": matchup,
                "is_home": is_home,
                "opponent_abbreviation": opponent,
                "win_loss": str(row["WL"]) if row.get("WL") else None,
                "minutes": float(row["MIN"]) if row.get("MIN") else 0,
                "points": int(row["PTS"]),
                "rebounds": int(row["REB"]),
                "assists": int(row["AST"]),
                "steals": int(row["STL"]),
                "blocks": int(row["BLK"]),
                "turnovers": int(row["TOV"]),
                "fg_made": int(row["FGM"]),
                "fg_attempted": int(row["FGA"]),
                "fg3_made": int(row["FG3M"]),
                "fg3_attempted": int(row["FG3A"]),
                "ft_made": int(row["FTM"]),
                "ft_attempted": int(row["FTA"]),
                "plus_minus": int(row["PLUS_MINUS"]) if row.get("PLUS_MINUS") else 0,
            }
        )

    return games

def _locales_en_campo_neutral(fechas: set[str]) -> dict[str, str]:
    locales: dict[str, str] = {}
    for fecha in sorted(fechas):
        try:
            y, m, d = fecha[:10].split("-")
            board = scoreboardv2.ScoreboardV2(game_date=f"{m}/{d}/{y}", timeout=60)
            for _, row in board.game_header.get_data_frame().iterrows():
                locales[_id(row["GAME_ID"])] = _id(row["HOME_TEAM_ID"])
        except Exception:
            continue
        time.sleep(0.6)
    return locales

def get_league_games(
    season: str = CURRENT_SEASON,
    date_from: date | None = None,
    date_to: date | None = None,
) -> list[dict]:
    crudos: dict[str, dict] = {}

    for season_type in ("Regular Season", "Pre Season", "Playoffs", "PlayIn"):
        log = leaguegamelog.LeagueGameLog(
            season=season,
            season_type_all_star=season_type,
            player_or_team_abbreviation="T",
            date_from_nullable=date_from.strftime("%m/%d/%Y") if date_from else "",
            date_to_nullable=date_to.strftime("%m/%d/%Y") if date_to else "",
            timeout=60,
        )

        for _, row in log.get_data_frames()[0].iterrows():
            game_id = _id(row["GAME_ID"])
            entrada = crudos.setdefault(
                game_id, {"starts_at": str(row["GAME_DATE"]), "equipos": []}
            )
            entrada["equipos"].append(
                (
                    _id(row["TEAM_ID"]),
                    int(row["PTS"]) if row.get("PTS") is not None else 0,
                    "vs." in str(row["MATCHUP"]),
                )
            )

    neutrales = {
        gid: c["starts_at"]
        for gid, c in crudos.items()
        if len(c["equipos"]) == 2 and not any(es_local for _, _, es_local in c["equipos"])
    }
    locales = _locales_en_campo_neutral(set(neutrales.values())) if neutrales else {}

    partidos = []
    for game_id, c in crudos.items():
        equipos = c["equipos"]
        if len(equipos) != 2:
            continue

        local_id = locales.get(game_id) if game_id in neutrales else None

        juego = {
            "id": game_id,
            "starts_at": c["starts_at"],
            "season": season,
            "home_team_id": None,
            "away_team_id": None,
            "score_home": 0,
            "score_away": 0,
            "status": "final",
            "season_type": season_type_from_id(game_id),
        }

        for team_id, pts, es_local in equipos:
            if es_local or (local_id is not None and team_id == local_id):
                juego["home_team_id"] = team_id
                juego["score_home"] = pts
            else:
                juego["away_team_id"] = team_id
                juego["score_away"] = pts

        if juego["score_home"] == 0 and juego["score_away"] == 0:
            continue

        if juego["home_team_id"] and juego["away_team_id"]:
            partidos.append(juego)

    return partidos

ESTADO_POR_CODIGO = {1: "scheduled", 2: "live", 3: "final"}

# Los mismos ficheros estan en el bucket que hay detras de la CDN. La CDN da
# 403 a las IPs de centros de datos (GitHub Actions) y a veces a la de casa;
# el bucket no bloquea a nadie, asi que se le pregunta primero.
BASE_S3 = "https://nba-prod-us-east-1-mediaops-stats.s3.amazonaws.com/NBA"
BASE_CDN = "https://cdn.nba.com/static/json"

CABECERAS_CDN = {
    "Referer": "https://www.nba.com/",
    "Origin": "https://www.nba.com",
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
        "(KHTML, like Gecko) Chrome/129.0.0.0 Safari/537.36"
    ),
    "Accept": "application/json, text/plain, */*",
    "Accept-Language": "en-US,en;q=0.9",
    "Sec-Fetch-Dest": "empty",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Site": "same-site",
}

INTENTOS_CDN = 3


def _pedir_cdn(url: str, timeout: int = 60):
    ultimo = None
    for intento in range(INTENTOS_CDN):
        try:
            respuesta = httpx.get(url, headers=CABECERAS_CDN, timeout=timeout)
            if respuesta.status_code < 500 and respuesta.status_code != 429:
                return respuesta
            ultimo = f"HTTP {respuesta.status_code}"
        except Exception as e:
            ultimo = f"{type(e).__name__}: {e}"
        if intento < INTENTOS_CDN - 1:
            time.sleep(2 ** intento)
    raise RuntimeError(f"El CDN no respondio tras {INTENTOS_CDN} intentos ({ultimo})")


def _detalle_error(e: Exception) -> str:
    respuesta = getattr(e, "response", None)
    if respuesta is None:
        return f"{type(e).__name__}: {e}"
    cuerpo = " ".join((respuesta.text or "")[:200].split())
    return f"HTTP {respuesta.status_code} | {cuerpo}"


def _pedir_nba(ruta: str, timeout: int = 60) -> dict | None:
    """
    Un JSON de la NBA ("staticData/...", "liveData/..."): primero del bucket
    y, si no lo da, de la CDN. None si el fichero no existe.

    El bucket responde 403 tambien cuando el fichero aun no existe (no deja
    listar), asi que cualquier cosa que no sea 200 pasa a la CDN.
    """
    try:
        respuesta = _pedir_cdn(f"{BASE_S3}/{ruta}", timeout=timeout)
        if respuesta.status_code == 200:
            return respuesta.json()
    except Exception:
        pass

    respuesta = _pedir_cdn(f"{BASE_CDN}/{ruta}", timeout=timeout)
    if respuesta.status_code == 404:
        return None
    respuesta.raise_for_status()
    return respuesta.json()


def get_season_schedule_cdn() -> list[dict]:
    calendario = (_pedir_nba("staticData/scheduleLeagueV2_1.json", timeout=90) or {}).get(
        "leagueSchedule"
    ) or {}
    season = str(calendario.get("seasonYear") or CURRENT_SEASON)

    partidos = []
    for dia in calendario.get("gameDates") or []:
        for g in dia.get("games") or []:
            game_id = _id(g.get("gameId"))
            local = g.get("homeTeam") or {}
            visitante = g.get("awayTeam") or {}
            home_id = _id(local.get("teamId"))
            away_id = _id(visitante.get("teamId"))

            if not game_id or not home_id or not away_id:
                continue
            if home_id == "0" or away_id == "0":
                continue

            try:
                codigo = int(g.get("gameStatus"))
            except (TypeError, ValueError):
                codigo = 1

            partidos.append(
                {
                    "id": game_id,
                    "starts_at": str(g.get("gameDateTimeUTC")),
                    "season": season,
                    "home_team_id": home_id,
                    "away_team_id": away_id,
                    "score_home": int(local.get("score") or 0),
                    "score_away": int(visitante.get("score") or 0),
                    "status": ESTADO_POR_CODIGO.get(codigo, "scheduled"),
                    "season_type": season_type_from_id(game_id),
                }
            )

    return partidos


def get_season_schedule(season: str = CURRENT_SEASON) -> list[dict]:
    if season == CURRENT_SEASON:
        try:
            partidos = get_season_schedule_cdn()
            if partidos:
                return partidos
            print("   el calendario del CDN vino vacio, se prueba con stats.nba.com")
        except Exception as e:
            print(f"   CDN no disponible ({_detalle_error(e)}), se prueba con stats.nba.com")

    df = scheduleleaguev2.ScheduleLeagueV2(season=season, timeout=60).get_data_frames()[0]

    partidos = []
    for _, row in df.iterrows():
        game_id = _id(row["gameId"])
        home_id = _id(row["homeTeam_teamId"])
        away_id = _id(row["awayTeam_teamId"])

        if not home_id or not away_id or home_id == "0" or away_id == "0":
            continue

        try:
            codigo = int(row["gameStatus"])
        except (TypeError, ValueError):
            codigo = 1

        partidos.append(
            {
                "id": game_id,
                "starts_at": str(row["gameDateTimeUTC"]),
                "season": season,
                "home_team_id": home_id,
                "away_team_id": away_id,
                "score_home": _whole(row, "homeTeam_score") or 0,
                "score_away": _whole(row, "awayTeam_score") or 0,
                "status": ESTADO_POR_CODIGO.get(codigo, "scheduled"),
                "season_type": season_type_from_id(game_id),
            }
        )

    return partidos


def _partido_cdn(game_id: str) -> dict | None:
    datos = _pedir_nba(f"liveData/boxscore/boxscore_{game_id}.json", timeout=45)
    return (datos or {}).get("game")


def _minutos_cdn(valor) -> float:
    encontrado = re.search(r"PT(\d+)M([\d.]+)S", str(valor or ""))
    if not encontrado:
        return 0.0
    return round(float(encontrado.group(1)) + float(encontrado.group(2)) / 60, 1)


def _segundos_cdn(valor) -> int | None:
    """"PT31M29.00S" -> 1889. La columna minutes (numeric 4,1) los pierde."""
    encontrado = re.search(r"PT(\d+)M([\d.]+)S", str(valor or ""))
    if not encontrado:
        return None
    return int(encontrado.group(1)) * 60 + round(float(encontrado.group(2)))


def get_seconds_played_cdn(game_id: str) -> dict[str, int]:
    """Segundos jugados por cada jugador que salió a pista, por player_id."""
    partido = _partido_cdn(game_id)
    if not partido:
        return {}

    segundos: dict[str, int] = {}
    for lado in ("homeTeam", "awayTeam"):
        for jugador in (partido.get(lado) or {}).get("players") or []:
            if jugador.get("played") != "1":
                continue
            valor = _segundos_cdn((jugador.get("statistics") or {}).get("minutes"))
            if valor is not None:
                segundos[_id(jugador.get("personId"))] = valor
    return segundos


def get_box_score_cdn(game_id: str) -> list[dict]:
    partido = _partido_cdn(game_id)
    if not partido:
        return []

    entradas = []
    for lado in ("homeTeam", "awayTeam"):
        for jugador in (partido.get(lado) or {}).get("players") or []:
            if jugador.get("played") != "1":
                continue
            s = jugador.get("statistics") or {}

            def _entero(campo: str) -> int:
                try:
                    return int(s.get(campo) or 0)
                except (TypeError, ValueError):
                    return 0

            entradas.append(
                {
                    "player_id": _id(jugador.get("personId")),
                    "game_id": str(game_id),
                    "minutes": _minutos_cdn(s.get("minutes")),
                    "seconds_played": _segundos_cdn(s.get("minutes")),
                    "points": _entero("points"),
                    "rebounds": _entero("reboundsTotal"),
                    "assists": _entero("assists"),
                    "steals": _entero("steals"),
                    "blocks": _entero("blocks"),
                    "turnovers": _entero("turnovers"),
                    "fg_made": _entero("fieldGoalsMade"),
                    "fg_attempted": _entero("fieldGoalsAttempted"),
                    "fg3_made": _entero("threePointersMade"),
                    "fg3_attempted": _entero("threePointersAttempted"),
                    "ft_made": _entero("freeThrowsMade"),
                    "ft_attempted": _entero("freeThrowsAttempted"),
                    "plus_minus": _entero("plusMinusPoints"),
                }
            )

    return entradas


def get_game_starters_cdn(game_id: str) -> list[dict]:
    partido = _partido_cdn(game_id)
    if not partido:
        return []

    titulares = []
    for lado in ("homeTeam", "awayTeam"):
        equipo = partido.get(lado) or {}
        team_id = _id(equipo.get("teamId"))
        cinco = [p for p in equipo.get("players") or [] if p.get("starter") == "1"]
        for spot, jugador in enumerate(sorted(cinco, key=lambda p: p.get("order") or 0)):
            titulares.append(
                {
                    "game_id": str(game_id),
                    "team_id": team_id,
                    "player_id": _id(jugador.get("personId")),
                    "spot": spot,
                    "position": str(jugador.get("position") or "").strip() or None,
                }
            )

    return titulares


def get_scoreboard_for_date(date: datetime, season: str = CURRENT_SEASON) -> list[dict]:
    """Obtiene los partidos programados para una fecha concreta."""
    date_str = date.strftime("%m/%d/%Y")
    board = scoreboardv2.ScoreboardV2(game_date=date_str, timeout=30)
    game_header = board.game_header.get_data_frame()
    line_score = board.line_score.get_data_frame()

    # Indexamos las puntuaciones por game_id
    scores_by_game: dict[str, dict] = {}
    for _, row in line_score.iterrows():
        gid = _id(row["GAME_ID"])
        if gid not in scores_by_game:
            scores_by_game[gid] = {}
        team_id = _id(row["TEAM_ID"])
        scores_by_game[gid][team_id] = int(row["PTS"]) if row.get("PTS") else 0

    games = []
    for _, row in game_header.iterrows():
        game_id = _id(row["GAME_ID"])
        home_id = _id(row["HOME_TEAM_ID"])
        away_id = _id(row["VISITOR_TEAM_ID"])

        # Estado: GAME_STATUS_ID 1=scheduled, 2=live, 3=final
        status_id = int(row["GAME_STATUS_ID"])
        status = {1: "scheduled", 2: "live", 3: "final"}.get(status_id, "scheduled")

        scores = scores_by_game.get(game_id, {})

        games.append({
            "id": game_id,
            "home_team_id": home_id,
            "away_team_id": away_id,
            "starts_at": str(row["GAME_DATE_EST"]),
            "season": season,
            "status": status,
            "score_home": scores.get(home_id, 0),
            "score_away": scores.get(away_id, 0),
            "season_type": season_type_from_id(game_id),
        })

    return games

def get_box_score(game_id: str) -> list[dict]:
    try:
        entradas = get_box_score_cdn(game_id)
        if entradas:
            return entradas
    except Exception as e:
        print(f"        CDN no disponible ({_detalle_error(e)}), se prueba con stats.nba.com")

    """
    Obtiene el box score de un partido: stats por jugador de ambos equipos.
    Una sola llamada trae los ~25-30 jugadores que participaron.

    Usa la V3 porque la V2 esta obsoleta y ya devuelve vacio en algunos
    partidos: los seis del play-in de 2024-25 salian sin datos con la V2 y
    completos con la V3.
    """
    box = boxscoretraditionalv3.BoxScoreTraditionalV3(
        game_id=game_id,
        timeout=30,
    )
    df = box.player_stats.get_data_frame()

    entries = []
    for _, row in df.iterrows():
        crudo = str(row.get("minutes") or "").strip()
        segundos = None
        if not crudo or crudo in ("nan", "None"):
            minutes = 0.0
        elif ":" in crudo:
            mm, _, ss = crudo.partition(":")
            minutes = float(mm) + float(ss) / 60
            segundos = int(float(mm)) * 60 + round(float(ss))
        else:
            minutes = float(crudo)

        def _int(field: str) -> int:
            val = row.get(field)
            return int(val) if val is not None and str(val) != "nan" else 0

        entries.append({
            "player_id": _id(row["personId"]),
            "game_id": str(game_id),
            "minutes": round(minutes, 1),
            "seconds_played": segundos,
            "points": _int("points"),
            "rebounds": _int("reboundsTotal"),
            "assists": _int("assists"),
            "steals": _int("steals"),
            "blocks": _int("blocks"),
            "turnovers": _int("turnovers"),
            "fg_made": _int("fieldGoalsMade"),
            "fg_attempted": _int("fieldGoalsAttempted"),
            "fg3_made": _int("threePointersMade"),
            "fg3_attempted": _int("threePointersAttempted"),
            "ft_made": _int("freeThrowsMade"),
            "ft_attempted": _int("freeThrowsAttempted"),
            "plus_minus": _int("plusMinusPoints"),
        })

    return entries

def season_range(start: str = "2000-01", end: str = CURRENT_SEASON) -> list[str]:
    first = int(start.split("-")[0])
    last = int(end.split("-")[0])
    return [f"{y}-{str(y + 1)[-2:]}" for y in range(first, last + 1)]

def _num(row, field: str, decimals: int = 1) -> float:
    value = row.get(field)
    if value is None:
        return 0.0
    try:
        num = float(value)
    except (TypeError, ValueError):
        return 0.0
    if num != num:  # NaN
        return 0.0
    return round(num, decimals)

def _whole(row, field: str) -> int:
    return int(_num(row, field, 0))

def get_season_champion(season: str) -> dict | None:
    finder = leaguegamefinder.LeagueGameFinder(
        season_nullable=season,
        league_id_nullable="00",
        season_type_nullable="Playoffs",
        timeout=60,
    )
    df = finder.get_data_frames()[0]
    if df.empty:
        return None

    last_date = df["GAME_DATE"].max()
    final_game = df[(df["GAME_DATE"] == last_date) & (df["WL"] == "W")]
    if final_game.empty:
        return None

    row = final_game.iloc[0]
    return {
        "season": season,
        "team_id": _id(row["TEAM_ID"]),
        "decided_at": str(last_date)[:10],
    }

def get_season_history_stats(season: str) -> list[dict]:
    stats = leaguedashplayerstats.LeagueDashPlayerStats(
        season=season,
        per_mode_detailed="PerGame",
        timeout=60,
    )
    df = stats.get_data_frames()[0]

    results = []
    for _, row in df.iterrows():
        results.append(
            {
                "player_id": _id(row["PLAYER_ID"]),
                "player_name": str(row["PLAYER_NAME"]).strip(),
                "season": season,
                "primary_team_id": _id(row["TEAM_ID"]),
                "team_count": _whole(row, "TEAM_COUNT") or 1,
                "games_played": _whole(row, "GP"),
                "minutes": _num(row, "MIN"),
                "points": _num(row, "PTS"),
                "rebounds": _num(row, "REB"),
                "assists": _num(row, "AST"),
                "steals": _num(row, "STL"),
                "blocks": _num(row, "BLK"),
                "turnovers": _num(row, "TOV"),
                "field_goal_pct": _num(row, "FG_PCT", 3),
                "three_point_pct": _num(row, "FG3_PCT", 3),
                "free_throw_pct": _num(row, "FT_PCT", 3),
            }
        )

    return results

# Campo nuestro -> columna de la NBA
_SUMAS = {
    "points": "PTS",
    "rebounds": "REB",
    "assists": "AST",
    "steals": "STL",
    "blocks": "BLK",
    "turnovers": "TOV",
    "fg_made": "FGM",
    "fg_attempted": "FGA",
    "fg3_made": "FG3M",
    "fg3_attempted": "FG3A",
    "ft_made": "FTM",
    "ft_attempted": "FTA",
}

TIROS = (
    "fg_made",
    "fg_attempted",
    "fg3_made",
    "fg3_attempted",
    "ft_made",
    "ft_attempted",
)


def get_season_shooting(season: str) -> dict[str, dict]:
    df = leagueleaders.LeagueLeaders(
        season=season,
        season_type_all_star="Regular Season",
        per_mode48="Totals",
        stat_category_abbreviation="PTS",
        timeout=60,
    ).get_data_frames()[0]
    sin_apuntar = df.isna()
    return {
        _id(row["PLAYER_ID"]): {
            campo: None if sin_apuntar.at[i, _SUMAS[campo]] else _whole(row, _SUMAS[campo])
            for campo in TIROS
        }
        for i, row in df.iterrows()
    }


def get_playoff_totals(season: str) -> list[dict]:
    """
    Lo que sumó cada jugador en los playoffs de una temporada.

    Las estadísticas de liga llegan hasta 1996-97. Las de antes se suman
    partido a partido, con los minutos ya redondeados en cada uno.
    """
    if season >= "1996-97":
        df = leaguedashplayerstats.LeagueDashPlayerStats(
            season=season,
            season_type_all_star="Playoffs",
            per_mode_detailed="Totals",
            timeout=60,
        ).get_data_frames()[0]
    else:
        partidos = leaguegamelog.LeagueGameLog(
            season=season,
            season_type_all_star="Playoffs",
            player_or_team_abbreviation="P",
            timeout=60,
        ).get_data_frames()[0]
        df = partidos.groupby(["PLAYER_ID", "TEAM_ID"], as_index=False).agg(
            GP=("GAME_ID", "count"),
            MIN=("MIN", "sum"),
            **{columna: (columna, "sum") for columna in _SUMAS.values()},
        )

    return [
        {
            "player_id": _id(row["PLAYER_ID"]),
            "season": season,
            "team_id": _id(row["TEAM_ID"]),
            "games_played": _whole(row, "GP"),
            "minutes": _num(row, "MIN"),
            **{campo: _whole(row, columna) for campo, columna in _SUMAS.items()},
        }
        for _, row in df.iterrows()
    ]


_LINEA_ANTIGUA = (
    "MIN",
    "PTS",
    "REB",
    "AST",
    "STL",
    "BLK",
    "TOV",
    "FGM",
    "FGA",
    "FG3M",
    "FG3A",
    "FTM",
    "FTA",
)


def get_season_lines(season: str, season_type: str) -> dict[str, dict[str, dict]]:
    df = leaguegamelog.LeagueGameLog(
        season=season,
        season_type_all_star=season_type,
        player_or_team_abbreviation="P",
        timeout=60,
    ).get_data_frames()[0]

    partidos: dict[str, dict[str, dict]] = {}
    for _, row in df.iterrows():
        mas_menos = row.get("PLUS_MINUS")
        partidos.setdefault(_id(row["GAME_ID"]), {})[_id(row["PLAYER_ID"])] = {
            "team_id": _id(row["TEAM_ID"]),
            "name": str(row["PLAYER_NAME"] or "").strip(),
            "points": _whole(row, "PTS"),
            "line": [
                *(_whole(row, columna) for columna in _LINEA_ANTIGUA),
                None if mas_menos is None or mas_menos != mas_menos else int(mas_menos),
            ],
        }
    return partidos


_LINEA_SUELTA = (
    "points",
    "reboundsTotal",
    "assists",
    "steals",
    "blocks",
    "turnovers",
    "fieldGoalsMade",
    "fieldGoalsAttempted",
    "threePointersMade",
    "threePointersAttempted",
    "freeThrowsMade",
    "freeThrowsAttempted",
)


def get_game_lines(game_id: str) -> dict[str, dict]:
    df = boxscoretraditionalv3.BoxScoreTraditionalV3(
        game_id=game_id, timeout=30
    ).player_stats.get_data_frame()

    hay_mas_menos = any(_whole(row, "plusMinusPoints") for _, row in df.iterrows())
    jugadores: dict[str, dict] = {}
    for _, row in df.iterrows():
        minutos = str(row.get("minutes") or "").partition(":")[0]
        if not minutos.isdigit():
            continue
        jugadores[_id(row["personId"])] = {
            "team_id": _id(row["teamId"]),
            "name": f"{row['firstName']} {row['familyName']}".strip(),
            "points": _whole(row, "points"),
            "line": [
                int(minutos),
                *(_whole(row, columna) for columna in _LINEA_SUELTA),
                _whole(row, "plusMinusPoints") if hay_mas_menos else None,
            ],
        }
    return jugadores


def get_all_time_totals() -> list[dict]:
    """
    Lo que sumó cada jugador en toda su carrera hasta la temporada pasada, en
    liga regular. La NBA solo da el total de hoy, así que se le resta lo que
    lleva en la temporada en curso.
    """

    def pedir(season: str) -> dict[str, dict]:
        df = leagueleaders.LeagueLeaders(
            season=season,
            season_type_all_star="Regular Season",
            per_mode48="Totals",
            stat_category_abbreviation="PTS",
            timeout=60,
        ).get_data_frames()[0]
        return {_id(row["PLAYER_ID"]): row for _, row in df.iterrows()}

    columnas = {
        "games_played": "GP",
        "minutes": "MIN",
        "points": "PTS",
        "rebounds": "REB",
        "assists": "AST",
        "steals": "STL",
        "blocks": "BLK",
        **{campo: _SUMAS[campo] for campo in TIROS},
    }
    historico = pedir("All Time")
    time.sleep(REQUEST_DELAY)
    en_curso = pedir(CURRENT_SEASON)

    filas = []
    for player_id, row in historico.items():
        actual = en_curso.get(player_id)
        fila: dict = {"player_id": player_id, "player_name": row["PLAYER_NAME"]}
        for campo, columna in columnas.items():
            # Vacío en lo que entonces no se contaba: no es lo mismo que cero
            if row[columna] != row[columna]:
                fila[campo] = None
                continue
            fila[campo] = _whole(row, columna) - (
                _whole(actual, columna) if actual is not None else 0
            )

        if any((fila[campo] or 0) < 0 for campo in columnas):
            raise ValueError(f"Los totales de {row['PLAYER_NAME']} no cuadran: {fila}")
        # Quien ha debutado esta temporada no traía nada
        if fila["games_played"] > 0:
            filas.append(fila)

    return filas


# Lo que la NBA pone como equipo en la fila que suma a varios
VARIOS_EQUIPOS = "0"


def get_career_totals(player_id: str) -> tuple[list[dict], list[dict]]:
    """
    Lo que sumó un jugador en cada temporada y equipo, en liga regular y en
    playoffs. Donde pasó por varios equipos hay además una fila con el total.

    Vacío donde entonces no se apuntaba: no es lo mismo que cero.
    """
    tablas = playercareerstats.PlayerCareerStats(
        player_id=int(player_id),
        per_mode36="Totals",
        timeout=60,
    ).get_normalized_dict()

    def filas(tabla: str) -> list[dict]:
        return [
            {
                "season": str(row["SEASON_ID"]),
                "team_id": _id(row["TEAM_ID"]),
                "team_abbreviation": (row["TEAM_ABBREVIATION"] or "").strip(),
                "games_played": int(row["GP"] or 0),
                "minutes": row["MIN"],
                **{campo: row[columna] for campo, columna in _SUMAS.items()},
            }
            for row in tablas[tabla]
        ]

    return filas("SeasonTotalsRegularSeason"), filas("SeasonTotalsPostSeason")


def get_player_index() -> dict[str, dict]:
    """La ficha de todos los que han jugado en la NBA, en una sola petición."""
    df = playerindex.PlayerIndex(
        season=CURRENT_SEASON, historical_nullable="1", timeout=60
    ).get_data_frames()[0]

    return {
        _id(row["PERSON_ID"]): {
            "first_name": _texto(row["PLAYER_FIRST_NAME"]) or "",
            "last_name": _texto(row["PLAYER_LAST_NAME"]) or "",
            "position": _texto(row["POSITION"]),
            "jersey_number": _texto(row["JERSEY_NUMBER"]),
            "height": _texto(row["HEIGHT"]),
            "height_cm": _altura_cm(row["HEIGHT"]),
            "weight_kg": _peso_kg(row["WEIGHT"]),
            "college": _texto(row["COLLEGE"]),
        }
        for _, row in df.iterrows()
    }


def get_season_players(season: str) -> dict[str, dict]:
    """
    Quién jugó en liga regular en una temporada, y con qué equipo acabó.

    Sirve para las anteriores a 1996-97, que no están en las estadísticas de
    liga. No sale de las plantillas porque ahí faltan muchos de los que
    cambiaron de equipo. Se juntan dos listas de la NBA porque a cada una se
    le escapa alguno que está en la otra.
    """
    lideres = leagueleaders.LeagueLeaders(
        season=season,
        season_type_all_star="Regular Season",
        per_mode48="Totals",
        stat_category_abbreviation="PTS",
        timeout=60,
    ).get_data_frames()[0]
    time.sleep(REQUEST_DELAY)
    partidos = leaguegamelog.LeagueGameLog(
        season=season,
        season_type_all_star="Regular Season",
        player_or_team_abbreviation="P",
        timeout=60,
    ).get_data_frames()[0]

    jugadores: dict[str, dict] = {}
    for _, row in lideres.iterrows():
        jugadores[_id(row["PLAYER_ID"])] = {
            "player_name": str(row["PLAYER"]).strip(),
            "last_team_id": _id(row["TEAM_ID"]),
        }
    for _, row in partidos.sort_values("GAME_DATE").iterrows():
        jugadores[_id(row["PLAYER_ID"])] = {
            "player_name": str(row["PLAYER_NAME"]).strip(),
            "last_team_id": _id(row["TEAM_ID"]),
        }
    return jugadores


def get_player_career_splits(player_id: str) -> list[dict]:
    """
    Las medias de un jugador por temporada y equipo. Si pasó por varios, hay
    además una fila con el total y VARIOS_EQUIPOS como equipo.
    """
    try:
        career = playercareerstats.PlayerCareerStats(
            player_id=int(player_id),
            per_mode36="PerGame",
            timeout=60,
        )
        df = career.get_data_frames()[0]
    except KeyError:
        return []

    splits = []
    for _, row in df.iterrows():
        team_id = _id(row["TEAM_ID"])
        splits.append(
            {
                "player_id": str(player_id),
                "season": str(row["SEASON_ID"]),
                "team_id": team_id,
                "games_played": _whole(row, "GP"),
                "minutes": _num(row, "MIN"),
                "points": _num(row, "PTS"),
                "rebounds": _num(row, "REB"),
                "assists": _num(row, "AST"),
                "steals": _num(row, "STL"),
                "blocks": _num(row, "BLK"),
                "turnovers": _num(row, "TOV"),
                "field_goal_pct": _num(row, "FG_PCT", 3),
                "three_point_pct": _num(row, "FG3_PCT", 3),
                "free_throw_pct": _num(row, "FT_PCT", 3),
            }
        )

    return splits
