from dataclasses import dataclass

import numpy as np

ESCALA = 17
SUELO_PROBABILIDAD = 0.02
COEF_DESCANSO = 0.5
COEF_BACK_TO_BACK = 1.5
DIAS_MAXIMOS = 4
DIAS_SIN_PREVIO = 3
INCERTIDUMBRE_BASE = 2.75
INCERTIDUMBRE_INICIAL = 1.25
PARTIDOS_INCERTIDUMBRE = 10
PUESTOS_DIRECTOS = 6
PUESTOS_PLAY_IN = 10


@dataclass
class Temporada:
    equipos: list[str]
    conferencias: list[str]
    ratings: np.ndarray
    partidos_jugados: np.ndarray
    ventaja_campo: float
    jugados: list[tuple[int, int, bool]]
    pendientes: list[tuple[int, int, float]]


@dataclass
class Simulacion:
    victorias: np.ndarray
    puestos: np.ndarray
    playoffs: np.ndarray


def efecto_descanso(dias_local: int | None, dias_visitante: int | None) -> float:
    local = min(DIAS_SIN_PREVIO if dias_local is None else dias_local, DIAS_MAXIMOS)
    visitante = min(DIAS_SIN_PREVIO if dias_visitante is None else dias_visitante, DIAS_MAXIMOS)
    return COEF_DESCANSO * (local - visitante) + COEF_BACK_TO_BACK * (
        int(visitante <= 1) - int(local <= 1)
    )


def _probabilidad(margen: np.ndarray) -> np.ndarray:
    return np.clip(
        1 / (1 + np.power(10.0, -margen / ESCALA)), SUELO_PROBABILIDAD, 1 - SUELO_PROBABILIDAD
    )


def _cociente(ganados: np.ndarray, perdidos: np.ndarray) -> np.ndarray:
    total = ganados + perdidos
    return np.where(total > 0, ganados / np.maximum(total, 1), 0.5)


def _ordenar(victorias: np.ndarray, duelos: np.ndarray, azar: np.ndarray) -> np.ndarray:
    empatados = victorias[:, :, None] == victorias[:, None, :]
    directos = _cociente(
        (duelos * empatados).sum(axis=2), (duelos.transpose(0, 2, 1) * empatados).sum(axis=2)
    )
    conferencia = _cociente(duelos.sum(axis=2), duelos.sum(axis=1))
    return np.lexsort((azar, conferencia, directos, victorias), axis=1)[:, ::-1]


def simular(temporada: Temporada, simulaciones: int, semilla: int) -> Simulacion:
    generador = np.random.default_rng(semilla)
    equipos = len(temporada.equipos)
    incertidumbre = INCERTIDUMBRE_BASE + INCERTIDUMBRE_INICIAL * PARTIDOS_INCERTIDUMBRE / (
        PARTIDOS_INCERTIDUMBRE + temporada.partidos_jugados
    )
    ratings = temporada.ratings + incertidumbre * generador.standard_normal((simulaciones, equipos))

    duelos = np.zeros((simulaciones, equipos, equipos), dtype=np.int16)
    for local, visitante, gana_local in temporada.jugados:
        ganador, perdedor = (local, visitante) if gana_local else (visitante, local)
        duelos[:, ganador, perdedor] += 1
    for local, visitante, descanso in temporada.pendientes:
        margen = ratings[:, local] - ratings[:, visitante] + temporada.ventaja_campo + descanso
        gana_local = generador.random(simulaciones) < _probabilidad(margen)
        duelos[:, local, visitante] += gana_local
        duelos[:, visitante, local] += ~gana_local

    victorias = duelos.sum(axis=2)
    puestos = np.zeros((simulaciones, equipos), dtype=np.int16)
    playoffs = np.zeros((simulaciones, equipos), dtype=bool)
    filas = np.arange(simulaciones)

    def ganador(local: np.ndarray, visitante: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        margen = ratings[filas, local] - ratings[filas, visitante] + temporada.ventaja_campo
        gana_local = generador.random(simulaciones) < _probabilidad(margen)
        return np.where(gana_local, local, visitante), np.where(gana_local, visitante, local)

    for conferencia in sorted(set(temporada.conferencias)):
        indices = np.array([i for i, c in enumerate(temporada.conferencias) if c == conferencia])
        orden = indices[
            _ordenar(
                victorias[:, indices],
                duelos[:, indices][:, :, indices],
                generador.random((simulaciones, len(indices))),
            )
        ]
        for posicion in range(len(indices)):
            puestos[filas, orden[:, posicion]] = posicion + 1
            if posicion < PUESTOS_DIRECTOS:
                playoffs[filas, orden[:, posicion]] = True
        septimo, perdedor = ganador(orden[:, 6], orden[:, 7])
        aspirante, _ = ganador(orden[:, 8], orden[:, 9])
        octavo, _ = ganador(perdedor, aspirante)
        playoffs[filas, septimo] = True
        playoffs[filas, octavo] = True

    return Simulacion(victorias, puestos, playoffs)
