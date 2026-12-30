"""
Equipo, dorsal y posición de cada jugador, desde las plantillas de ESPN.

Antes salían de stats.nba.com, que no responde a GitHub Actions: el job
esperaba un timeout de 30 segundos por equipo, acababa sin jugadores y
salía en verde. Así, un traspaso no llegaba nunca a la ficha del jugador ni
a la plantilla. ESPN sí responde y cambia sus plantillas en cuanto se
oficializa el movimiento.

    python -m src.jobs.sync_players            # aplica los cambios
    python -m src.jobs.sync_players --dry-run  # solo dice qué cambiaría
"""

import sys
from datetime import datetime, timezone

from src.clients.espn import get_rosters, normalizar_nombre
from src.clients.nba import CURRENT_SEASON
from src.clients.supabase import get_supabase_client

BATCH_SIZE = 500
EQUIPOS = 30
# Con menos, la respuesta de ESPN viene incompleta y no se quita a nadie de
# su equipo: una plantilla vacía dejaría a quince jugadores sin equipo
MIN_JUGADORES = 400
SUFIJOS = (" jr", " sr", " ii", " iii", " iv", " v")


def sin_sufijo(nombre: str) -> str:
    for sufijo in SUFIJOS:
        if nombre.endswith(sufijo):
            return nombre[: -len(sufijo)]
    return nombre


def _apellido(nombre: str) -> str:
    return sin_sufijo(nombre).split(" ")[-1]


def _unico(candidatos: list[dict], team_id: str | None) -> dict | None:
    if len(candidatos) == 1:
        return candidatos[0]
    mismos = [c for c in candidatos if c["team_id"] == team_id]
    return mismos[0] if len(mismos) == 1 else None


def cruzar(
    plantillas: dict[str, list[dict]],
    jugadores: list[dict],
    equipo_por_abbr: dict[str, str],
    estricto: bool = False,
) -> tuple[dict[str, dict], list[str]]:
    """
    Empareja a cada jugador de ESPN con el nuestro. ESPN no usa los ids de
    la NBA, así que se cruza por nombre, de más a menos estricto:

    1. Nombre completo.
    2. Sin sufijo: ESPN escribe "Bobby Portis" y la NBA "Bobby Portis Jr.".
    3. Apellido dentro del equipo, entre los que aún no han casado, para
       nombres de pila escritos de otra forma ("Nic" y "Nicolas").

    Con estricto, el 2 exige además que sea de ese equipo y el 3 no se usa.
    Es para los box scores, que apuntan estadísticas: allí no salen los que
    no jugaron, así que un debutante sin ficha podría casar con su padre
    retirado o con un compañero del mismo apellido.

    Devuelve lo de ESPN por id nuestro y los que no casan con nadie, que
    son jugadores que aún no tenemos.
    """
    por_nombre: dict[str, list[dict]] = {}
    por_base: dict[str, list[dict]] = {}
    clave: dict[str, str] = {}
    for p in jugadores:
        nombre = normalizar_nombre(f"{p['first_name']} {p['last_name']}")
        clave[p["id"]] = nombre
        por_nombre.setdefault(nombre, []).append(p)
        por_base.setdefault(sin_sufijo(nombre), []).append(p)

    cruzados: dict[str, dict] = {}
    pendientes: list[tuple[dict, str | None, str]] = []

    for abbr, atletas in plantillas.items():
        team_id = equipo_por_abbr.get(abbr)
        for atleta in atletas:
            nombre = atleta["nombre_normalizado"]
            sin_sufijos = por_base.get(sin_sufijo(nombre), [])
            if estricto:
                sin_sufijos = [p for p in sin_sufijos if p["team_id"] == team_id]
            elegido = _unico(por_nombre.get(nombre, []), team_id) or _unico(
                sin_sufijos, team_id
            )
            if elegido and elegido["id"] not in cruzados:
                cruzados[elegido["id"]] = {**atleta, "team_id": team_id}
            else:
                pendientes.append((atleta, team_id, abbr))

    sin_cruzar: list[str] = []
    for atleta, team_id, abbr in pendientes:
        apellido = _apellido(atleta["nombre_normalizado"])
        candidatos = [
            p
            for p in jugadores
            if not estricto
            and p["team_id"] == team_id
            and p["id"] not in cruzados
            and _apellido(clave[p["id"]]) == apellido
        ]
        if len(candidatos) == 1:
            cruzados[candidatos[0]["id"]] = {**atleta, "team_id": team_id}
        else:
            sin_cruzar.append(f"{atleta['nombre']} ({abbr})")

    return cruzados, sin_cruzar


def _todos(consulta) -> list[dict]:
    filas: list[dict] = []
    offset = 0
    while True:
        lote = consulta().range(offset, offset + 999).execute().data
        filas.extend(lote)
        if len(lote) < 1000:
            return filas
        offset += 1000


def sync_players(dry_run: bool = False) -> None:
    print("Sincronizando plantillas desde ESPN...")

    plantillas = get_rosters()
    total = sum(len(a) for a in plantillas.values())
    print(f"   {len(plantillas)} equipos, {total} jugadores")
    if not plantillas:
        print("ESPN no devolvió ninguna plantilla.")
        return

    client = get_supabase_client()
    equipos = client.table("teams").select("id, abbreviation").execute().data
    equipo_por_abbr = {t["abbreviation"]: t["id"] for t in equipos}
    abbr_por_id = {t["id"]: t["abbreviation"] for t in equipos}

    desconocidos = [a for a in plantillas if a not in equipo_por_abbr]
    if desconocidos:
        print(f"   ⚠️ equipos de ESPN sin equivalente: {', '.join(desconocidos)}")

    jugadores = _todos(
        lambda: client.table("players")
        .select("id, first_name, last_name, team_id, jersey_number, position, is_active")
        .eq("is_archive", False)
        .order("id")
    )
    por_id = {p["id"]: p for p in jugadores}

    cruzados, sin_cruzar = cruzar(plantillas, jugadores, equipo_por_abbr)
    print(f"   {len(cruzados)} cruzados con nuestros jugadores")
    if sin_cruzar:
        print(f"   {len(sin_cruzar)} sin ficha todavía: {', '.join(sin_cruzar)}")

    ahora = datetime.now(timezone.utc).isoformat()

    cambios: list[dict] = []
    traspasados: list[str] = []
    for player_id, espn in cruzados.items():
        actual = por_id[player_id]
        nuevo = {
            "team_id": espn["team_id"],
            "jersey_number": espn["jersey"] or actual["jersey_number"],
            # La de la NBA es más fina ("G-F"): la de ESPN solo rellena huecos
            "position": actual["position"] or espn["position"],
            "is_active": True,
        }
        if all(actual.get(k) == v for k, v in nuevo.items()):
            continue
        if actual["team_id"] != nuevo["team_id"]:
            traspasados.append(
                f"{espn['nombre']}: {abbr_por_id.get(actual['team_id'], 'sin equipo')}"
                f" → {abbr_por_id.get(nuevo['team_id'], '?')}"
            )
        cambios.append(
            {
                "id": player_id,
                "first_name": actual["first_name"],
                "last_name": actual["last_name"],
                **nuevo,
                "updated_at": ahora,
            }
        )

    completa = len(plantillas) == EQUIPOS and not desconocidos and total >= MIN_JUGADORES
    libres: list[dict] = []
    if completa:
        libres = [
            {
                "id": p["id"],
                "first_name": p["first_name"],
                "last_name": p["last_name"],
                "team_id": None,
                "updated_at": ahora,
            }
            for p in jugadores
            if p["is_active"] and p["team_id"] and p["id"] not in cruzados
        ]
    else:
        print("   ⚠️ plantillas incompletas: no se quita a nadie de su equipo")

    print(f"   {len(traspasados)} cambian de equipo")
    for linea in traspasados:
        print(f"      {linea}")
    print(f"   {len(cambios) - len(traspasados)} cambian solo de dorsal o posición")
    print(f"   {len(libres)} ya no están en ninguna plantilla: se quedan sin equipo")

    # La fila de la temporada con el equipo nuevo la crea el box score, que
    # no trae dorsal ni posición. Se rellenan esos huecos, sin tocar las
    # filas de equipos anteriores, que guardan el dorsal que llevaba allí.
    filas_temporada = _todos(
        lambda: client.table("player_season_teams")
        .select("player_id, team_id, jersey_number, position")
        .eq("season", CURRENT_SEASON)
        .order("player_id")
    )
    finales = {c["id"]: c for c in cambios}
    huecos: list[tuple[dict, dict]] = []
    for fila in filas_temporada:
        espn = cruzados.get(fila["player_id"])
        if not espn or espn["team_id"] != fila["team_id"]:
            continue
        jugador = finales.get(fila["player_id"]) or por_id[fila["player_id"]]
        relleno = {}
        if not fila["jersey_number"] and jugador["jersey_number"]:
            relleno["jersey_number"] = jugador["jersey_number"]
        if not fila["position"] and jugador["position"]:
            relleno["position"] = jugador["position"]
        if relleno:
            huecos.append((fila, relleno))
    print(f"   {len(huecos)} filas de {CURRENT_SEASON} sin dorsal o posición, rellenadas")

    if dry_run:
        print("\n(prueba: no se ha escrito nada)")
        return

    for lote in (cambios, libres):
        for i in range(0, len(lote), BATCH_SIZE):
            client.table("players").upsert(lote[i : i + BATCH_SIZE]).execute()

    for fila, relleno in huecos:
        (
            client.table("player_season_teams")
            .update(relleno)
            .eq("player_id", fila["player_id"])
            .eq("season", CURRENT_SEASON)
            .eq("team_id", fila["team_id"])
            .execute()
        )

    print(f"\n✅ Plantillas al día: {len(cambios) + len(libres)} jugadores actualizados")


if __name__ == "__main__":
    sync_players(dry_run="--dry-run" in sys.argv[1:])
