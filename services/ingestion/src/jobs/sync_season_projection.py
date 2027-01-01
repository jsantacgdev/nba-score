from datetime import date, datetime, timezone

import numpy as np

from src.clients.nba import CURRENT_SEASON
from src.clients.supabase import get_supabase_client
from src.season_simulation import PUESTOS_DIRECTOS, PUESTOS_PLAY_IN, Temporada, efecto_descanso, simular

SIMULACIONES = 10000
SEMILLA = 2027
PAGINA = 1000
COLUMNAS = "id, status, starts_at, home_team_id, away_team_id, score_home, score_away"


def _partidos(client, season: str) -> list[dict]:
    partidos: list[dict] = []
    while True:
        pagina = (
            client.table("games")
            .select(COLUMNAS)
            .eq("season", season)
            .eq("season_type", "regular")
            .in_("status", ["scheduled", "live", "final"])
            .order("starts_at")
            .order("id")
            .range(len(partidos), len(partidos) + PAGINA - 1)
            .execute()
            .data
        )
        partidos.extend(pagina)
        if len(pagina) < PAGINA:
            return partidos


def montar_temporada(
    partidos: list[dict], conferencias: dict[str, str], ratings: dict[str, float], ventaja: float
) -> Temporada:
    equipos = sorted(
        {p["home_team_id"] for p in partidos} | {p["away_team_id"] for p in partidos}
    )
    indice = {equipo: i for i, equipo in enumerate(equipos)}
    jugados: list[tuple[int, int, bool]] = []
    pendientes: list[tuple[int, int, float]] = []
    cuenta = np.zeros(len(equipos))
    ultimo: dict[int, date] = {}

    for partido in partidos:
        local, visitante = indice[partido["home_team_id"]], indice[partido["away_team_id"]]
        dia = datetime.fromisoformat(partido["starts_at"]).astimezone(timezone.utc).date()
        if partido["status"] == "final":
            jugados.append((local, visitante, partido["score_home"] > partido["score_away"]))
            cuenta[[local, visitante]] += 1
        else:
            dias = [(dia - ultimo[e]).days if e in ultimo else None for e in (local, visitante)]
            pendientes.append((local, visitante, efecto_descanso(*dias)))
        ultimo[local] = ultimo[visitante] = dia

    return Temporada(
        equipos=equipos,
        conferencias=[conferencias[equipo] for equipo in equipos],
        ratings=np.array([ratings[equipo] for equipo in equipos]),
        partidos_jugados=cuenta,
        ventaja_campo=ventaja,
        jugados=jugados,
        pendientes=pendientes,
    )


def proyectar(temporada: Temporada, season: str) -> list[dict]:
    resultado = simular(temporada, SIMULACIONES, SEMILLA)
    totales = np.zeros(len(temporada.equipos))
    for local, visitante, _ in [*temporada.jugados, *temporada.pendientes]:
        totales[[local, visitante]] += 1

    victorias = resultado.victorias.mean(axis=0)
    minimo, maximo = np.percentile(resultado.victorias, [10, 90], axis=0)
    directo = (resultado.puestos <= PUESTOS_DIRECTOS).mean(axis=0)
    entre_diez = (resultado.puestos <= PUESTOS_PLAY_IN).mean(axis=0)
    playoffs = resultado.playoffs.mean(axis=0)
    ahora = datetime.now(timezone.utc).isoformat()

    return [
        {
            "season": season,
            "team_id": equipo,
            "wins": round(float(victorias[i]), 1),
            "losses": round(float(totales[i] - victorias[i]), 1),
            "wins_low": int(round(minimo[i])),
            "wins_high": int(round(maximo[i])),
            "prob_direct": round(float(directo[i]), 4),
            "prob_play_in": round(float(entre_diez[i] - directo[i]), 4),
            "prob_playoffs": round(float(playoffs[i]), 4),
            "updated_at": ahora,
        }
        for i, equipo in enumerate(temporada.equipos)
    ]


def sync_season_projection(season: str = CURRENT_SEASON) -> None:
    print(f"Proyectando la temporada {season}...")

    client = get_supabase_client()
    partidos = _partidos(client, season)
    if all(p["status"] == "final" for p in partidos):
        client.table("season_projections").delete().eq("season", season).execute()
        print("No quedan partidos de liga regular: no hay nada que proyectar")
        return

    conferencias = {
        e["id"]: e["conference"]
        for e in client.table("teams").select("id, conference").execute().data
    }
    filas = client.rpc("team_ratings", {"target_season": season}).execute().data
    temporada = montar_temporada(
        partidos,
        conferencias,
        {f["team_id"]: float(f["rating"]) for f in filas},
        float(filas[0]["home_advantage"]),
    )
    proyeccion = proyectar(temporada, season)
    client.table("season_projections").upsert(proyeccion).execute()

    print(
        f"✅ {len(proyeccion)} equipos proyectados: "
        f"{len(temporada.jugados)} partidos jugados y {len(temporada.pendientes)} simulados"
    )


if __name__ == "__main__":
    sync_season_projection()
