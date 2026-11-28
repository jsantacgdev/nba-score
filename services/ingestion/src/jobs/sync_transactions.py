
from collections import Counter, defaultdict

from src.clients.nba_movement import get_player_movement
from src.clients.supabase import get_supabase_client

BATCH_SIZE = 500
# Los ids van en la URL del DELETE: 100 hashes caben de sobra
DELETE_BATCH = 100
# Operaciones enteras que el feed puede dejar de traer de una vez. La NBA
# retira alguna suelta; muchas a la vez apuntan a un feed incompleto, y
# borrarlas se llevaria historia buena.
MAX_RETIRADAS = 50
# Los rellena sync_draft_pick_details, no el feed
CAMPOS_DRAFT = ("draft_round", "draft_pick_year", "draft_note")


def _guardadas(client) -> list[dict]:
    filas, offset = [], 0
    columnas = "id, deal_id, player_id, team_id, from_team_id, transaction_date, " + ", ".join(
        CAMPOS_DRAFT
    )
    while True:
        pagina = (
            client.table("player_transactions")
            .select(columnas)
            .order("id")
            .range(offset, offset + 999)
            .execute()
            .data
        )
        filas.extend(pagina)
        if len(pagina) < 1000:
            break
        offset += 1000
    return filas


def sobrantes(guardadas: list[dict], actuales: list[dict]) -> tuple[list[str], list[str], dict[str, dict]]:
    """
    Filas guardadas que el feed ya no trae.

    El feed es la fuente de verdad del periodo que cubre. Una fila de esas
    fechas que no esta en el es una version vieja de otra (la NBA retoco
    el texto o la fecha, o es de antes del id estable) o una operacion que
    la NBA ha retirado. Lo anterior a la primera fecha del feed se conserva.

    Devuelve los ids corregidos, los retirados y los datos de draft que hay
    que pasar a la fila que sustituye a cada corregida.
    """
    ids = {m["id"] for m in actuales}
    deals = {m["deal_id"] for m in actuales}
    desde = min(m["transaction_date"] for m in actuales)

    viejas = [g for g in guardadas if g["id"] not in ids and g["transaction_date"] >= desde]
    corregidas = [g for g in viejas if g["deal_id"] in deals]
    retiradas = [g for g in viejas if g["deal_id"] not in deals]

    def pieza(f: dict) -> tuple:
        return (f["deal_id"], f["player_id"], f["team_id"], f["from_team_id"])

    por_pieza = defaultdict(list)
    for m in actuales:
        por_pieza[pieza(m)].append(m["id"])
    con_draft = {
        g["id"] for g in guardadas if g["id"] in ids and any(g[c] is not None for c in CAMPOS_DRAFT)
    }

    # Solo se pasan cuando la fila nueva es inequivoca y aun no los tiene
    draft: dict[str, dict] = {}
    for g in corregidas:
        if all(g[c] is None for c in CAMPOS_DRAFT):
            continue
        destino = por_pieza.get(pieza(g), [])
        if len(destino) == 1 and destino[0] not in con_draft and destino[0] not in draft:
            draft[destino[0]] = {c: g[c] for c in CAMPOS_DRAFT}

    return [g["id"] for g in corregidas], [g["id"] for g in retiradas], draft


def _depurar(client, actuales: list[dict]) -> None:
    corregidas, retiradas, draft = sobrantes(_guardadas(client), actuales)

    if len(retiradas) > MAX_RETIRADAS:
        print(
            f"   ⚠️ {len(retiradas)} operaciones ya no salen en el feed: parece incompleto, "
            "no se borra ninguna"
        )
        retiradas = []

    if draft:
        por_id = {m["id"]: m for m in actuales}
        # Fila completa: un upsert parcial choca con los not null
        filas = [{**por_id[i], **datos} for i, datos in draft.items()]
        for i in range(0, len(filas), BATCH_SIZE):
            client.table("player_transactions").upsert(filas[i : i + BATCH_SIZE]).execute()

    borrar = corregidas + retiradas
    for i in range(0, len(borrar), DELETE_BATCH):
        client.table("player_transactions").delete().in_("id", borrar[i : i + DELETE_BATCH]).execute()

    if borrar:
        print(f"   {len(corregidas)} versiones viejas y {len(retiradas)} retiradas por la NBA, borradas")
    if draft:
        print(f"   {len(draft)} elecciones de draft conservan su ronda y año")

def sync_transactions() -> None:
    print("Sincronizando movimientos de jugadores...")

    movimientos = get_player_movement()
    if not movimientos:
        print("No se obtuvieron movimientos.")
        return

    fechas = sorted(m["transaction_date"] for m in movimientos)
    tipos = Counter(m["transaction_type"] for m in movimientos)
    print(f"   {len(movimientos)} movimientos, de {fechas[0]} a {fechas[-1]}")
    for tipo, cuantos in tipos.most_common():
        print(f"      {tipo}: {cuantos}")

    client = get_supabase_client()

    filas_equipos = client.table("teams").select("id, full_name").execute().data
    equipos = {t["id"] for t in filas_equipos}
    por_nombre = {t["full_name"]: t["id"] for t in filas_equipos}

    limpios = []
    sin_equipo = 0
    sin_origen = 0
    for m in movimientos:
        fila = dict(m)

        nombre_origen = fila.pop("from_team_id_nombre", None)
        fila["from_team_id"] = por_nombre.get(nombre_origen) if nombre_origen else None
        if nombre_origen and not fila["from_team_id"]:
            sin_origen += 1

        if fila["team_id"] and fila["team_id"] not in equipos:
            sin_equipo += 1
            fila["team_id"] = None

        limpios.append(fila)

    if sin_equipo:
        print(f"   {sin_equipo} con un equipo desconocido, se guardan sin equipo")
    if sin_origen:
        print(f"   {sin_origen} con un equipo de origen no reconocido")

    traspasos = [m for m in limpios if m["transaction_type"] == "Trade"]
    con_origen = sum(1 for m in traspasos if m["from_team_id"])
    operaciones = len({m["deal_id"] for m in traspasos if m["from_team_id"]})
    print(f"   traspasos con equipo de origen: {con_origen}/{len(traspasos)}")
    print(f"   agrupados en {operaciones} operaciones distintas")

    total = 0
    for i in range(0, len(limpios), BATCH_SIZE):
        result = client.table("player_transactions").upsert(limpios[i : i + BATCH_SIZE]).execute()
        total += len(result.data)

    print(f"\n✅ {total} movimientos guardados")
    _depurar(client, limpios)

    conocidos: set[str] = set()
    offset = 0
    while True:
        r = client.table("players").select("id").order("id").range(offset, offset + 999).execute()
        if not r.data:
            break
        conocidos.update(x["id"] for x in r.data)
        if len(r.data) < 1000:
            break
        offset += 1000

    con_ficha = {m["player_id"] for m in limpios if m["player_id"] and m["player_id"] in conocidos}
    todos = {m["player_id"] for m in limpios if m["player_id"]}
    print(f"   {len(con_ficha)} de {len(todos)} jugadores del feed tienen ficha en la app")

if __name__ == "__main__":
    sync_transactions()
