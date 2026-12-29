import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { NumeroVivo } from '@/components/ui/NumeroVivo';
import { useRelojVivo } from '@/hooks/useRelojVivo';
import { useDesglosePartido, useEventoEspn } from '@/hooks/useLive';
import { useGameDetail } from '@/hooks/useGameDetail';
import { useTeamInjuries } from '@/hooks/useTeamRoster';
import { esBaja, estadoLesion, tituloLesion } from '@/constants/injuries';
import { formatMinutes, formatShortDate, formatTime, tieneSegundos } from '@/lib/format';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import { teamColor, withAlpha } from '@/constants/teamColors';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { PuntoVivo } from '@/components/ui/PuntoVivo';
import type {
  Game,
  GameBoxScoreEntry,
  GameLineupPlayer,
  PlayerInjury,
  Team,
} from '@/types/domain';
import { LoadingState } from '@/components/ui/LoadingState';
import { GameDetailSkeleton } from '@/components/ui/Skeleton';
import { ComparativaEquipos } from '@/components/game/ComparativaEquipos';
import { EvolucionPartido } from '@/components/game/EvolucionPartido';
import { CourtLineup } from '@/components/game/CourtLineup';
import { HeadToHead } from '@/components/game/HeadToHead';
import { ComoLlegan } from '@/components/game/ComoLlegan';
import { Probabilidad } from '@/components/game/Probabilidad';
import { boxScoreDesdeDirecto } from '@/lib/api/live';
import { boxScoreDesdeEspn, buscadorDeFotos, lineasPorCuarto } from '@/lib/liveBoxScore';
import { PlayerGameStats } from '@/components/game/PlayerGameStats';
import {
  fusionarDirecto,
  useLiveLineup,
  useLiveBoxScore,
  useLiveScoreboard,
  useStartingLineups,
} from '@/hooks/useLive';
import { useHeadToHead } from '@/hooks/useHeadToHead';
import { useGameTeamForm } from '@/hooks/useGameTeamForm';
import { useWinProbability } from '@/hooks/useWinProbability';
import { useModelRecord } from '@/hooks/useModelRecord';
import type { JugadorEnPista } from '@/components/game/CourtLineup';
import { type ReactNode, useMemo, useState } from 'react';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import { usePaddingInferior } from '@/hooks/useBottomInset';

export default function GameDetailScreen() {
  const paddingInferior = usePaddingInferior();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, isLoading, error, refetch } = useGameDetail(id);
  const [vista, setVista] = useState<'stats' | 'court' | 'h2h'>('stats');
  const [modoStats, setModoStats] = useState<'jugadores' | 'equipos' | 'evolucion'>(
    'jugadores',
  );
  const { data: marcadorVivo } = useLiveScoreboard();
  // El identificador de ESPN no es el de la NBA: se cruza por equipos
  const vivo = marcadorVivo?.find(
    (g) =>
      data?.game &&
      g.homeAbbr === data.game.homeTeam.abbreviation &&
      g.awayAbbr === data.game.awayTeam.abbreviation &&
      Math.abs(g.startsAt.getTime() - data.game.startsAt.getTime()) < 12 * 60 * 60 * 1000,
  );
  const partido = data?.game ? fusionarDirecto(data.game, vivo) : undefined;
  const enJuego = partido?.status === 'live';
  // Recien terminado nuestra base aun no tiene el box score: el job tarda
  // hasta quince minutos. Mientras tanto se sigue tirando de ESPN.
  const sinBoxScore =
    !!data && data.homeRoster.length === 0 && data.awayRoster.length === 0;
  const usarDirecto = enJuego || (partido?.status === 'final' && sinBoxScore);
  const { data: enPista } = useLiveLineup(id, enJuego);
  // El box score en vivo viene de ESPN, que si responde al movil
  const { data: enVivoEspn } = useLiveBoxScore(vivo?.gameId, usarDirecto);
  const { data: quintetos } = useStartingLineups(usarDirecto ? undefined : id);
  const reloj = useRelojVivo(partido?.timeRemaining, partido?.liveUpdatedAt, enJuego);
  const [cuarto, setCuarto] = useState<number | null>(null);
  const {
    data: eventoResuelto,
    isLoading: cargandoEvento,
    isError: falloEvento,
  } = useEventoEspn(data?.game, vivo?.gameId, vista === 'stats');
  const eventoEspn = vivo?.gameId ?? eventoResuelto ?? undefined;
  const {
    data: desglose,
    isLoading: cargandoDesglose,
    isError: falloDesglose,
  } = useDesglosePartido(eventoEspn, vista === 'stats');
  const porCuarto = desglose?.jugadores;
  const cuartosDisponibles = useMemo(
    () =>
      Object.keys(porCuarto ?? {})
        .map(Number)
        .sort((a, b) => a - b),
    [porCuarto],
  );
  const { data: historial, isLoading: cargandoHistorial } = useHeadToHead(
    data?.game,
    vista === 'h2h',
  );
  const { data: forma, isLoading: cargandoForma } = useGameTeamForm(id, vista === 'h2h');
  const porJugar = partido?.status === 'scheduled';
  const { data: pronostico, isLoading: cargandoPronostico } = useWinProbability(
    id,
    vista === 'h2h' && porJugar,
  );
  const { data: balanceModelo } = useModelRecord(vista === 'h2h' && porJugar);
  const { data: lesionesLocal } = useTeamInjuries(
    data?.game?.homeTeam.id ?? '',
    porJugar,
  );
  const { data: lesionesVisitante } = useTeamInjuries(
    data?.game?.awayTeam.id ?? '',
    porJugar,
  );

  // El visitante va a la izquierda en toda la pantalla, así que es el primero
  const [selectedTeam, setSelectedTeam] = useState<'home' | 'away'>('away');
  const [detalle, setDetalle] = useState<{
    jugador: GameBoxScoreEntry;
    lado: 'home' | 'away';
  } | null>(null);

  if (isLoading) {
    return (
      <>
        {/* Sin titulo explicito, expo-router escribe el nombre de la ruta
            y se veia "game/[id]" mientras cargaba */}
        <Stack.Screen options={{ title: '' }} />
        <GameDetailSkeleton />
      </>
    );
  }
  if (error) {
    return <ErrorState title="No se puede cargar el partido" onRetry={refetch} />;
  }

  if (!data) {
    return (
      <ErrorState
        icon="basketball-outline"
        title="Partido no encontrado"
        message="Es posible que este partido no esté en nuestra base de datos."
      />
    );
  }

  const { mvp } = data;
  const game = partido ?? data.game;

  const invertido =
    !!enPista &&
    enPista.home.abbreviation !== game.homeTeam.abbreviation &&
    enPista.away.abbreviation === game.homeTeam.abbreviation;
  const vivoLocal = invertido ? enPista?.away : enPista?.home;
  const vivoVisitante = invertido ? enPista?.home : enPista?.away;

  const homeLineup = data.homeLineup ?? [];
  const awayLineup = data.awayLineup ?? [];
  const fotoDe = buscadorDeFotos(homeLineup, awayLineup, data.homeRoster, data.awayRoster);
  const conFoto = (lista: GameBoxScoreEntry[]): GameBoxScoreEntry[] =>
    lista.map((p) =>
      p.photoUrl ? p : { ...p, photoUrl: fotoDe(p.playerId, `${p.firstName} ${p.lastName}`) },
    );

  /**
   * De donde salen las estadisticas, por orden de preferencia:
   *
   *   1. El CDN de la NBA, que es el mas rico, cuando responde.
   *   2. ESPN, que responde siempre desde el movil.
   *   3. Lo que haya en la base, que durante el partido esta vacio
   *      porque el job solo carga partidos terminados.
   */
  const rosterEnVivo = (
    equipo: 'home' | 'away',
  ): ReturnType<typeof boxScoreDesdeDirecto> | undefined => {
    const desdeCdn = equipo === 'home' ? vivoLocal : vivoVisitante;
    const nuestro = equipo === 'home' ? game.homeTeam : game.awayTeam;

    if (desdeCdn) return boxScoreDesdeDirecto(desdeCdn, nuestro.id);
    if (enVivoEspn?.length) {
      return boxScoreDesdeEspn(
        enVivoEspn,
        equipo === 'home' ? homeLineup : awayLineup,
        nuestro.abbreviation,
        nuestro.id,
      );
    }
    return undefined;
  };

  const homeRoster = conFoto((usarDirecto ? rosterEnVivo('home') : undefined) ?? data.homeRoster);
  const awayRoster = conFoto((usarDirecto ? rosterEnVivo('away') : undefined) ?? data.awayRoster);
  const jugado = game.status === 'final' || game.status === 'live';
  const homeWinning = jugado && game.scoreHome > game.scoreAway;
  const awayWinning = jugado && game.scoreAway > game.scoreHome;

  const colorLocal = teamColor(game.homeTeam.abbreviation);
  const colorVisitante = teamColor(game.awayTeam.abbreviation);

  const rosterDeCuarto = (lado: 'home' | 'away'): GameBoxScoreEntry[] | null => {
    if (cuarto === null) return null;
    const jugadas = porCuarto?.[cuarto];
    if (!jugadas?.length) return null;
    const equipo = lado === 'home' ? game.homeTeam : game.awayTeam;
    const plantel = lado === 'home' ? homeRoster : awayRoster;
    const plantilla = plantel.length
      ? plantel
      : lado === 'home'
        ? homeLineup
        : awayLineup;
    return conFoto(
      boxScoreDesdeEspn(jugadas, plantilla, equipo.abbreviation, equipo.id)
        .filter((p) => p.points > 0 || p.rebounds > 0 || p.assists > 0)
        .sort((a, b) => b.points - a.points || b.rebounds - a.rebounds),
    );
  };

  const rosterLocal = rosterDeCuarto('home') ?? homeRoster;
  const rosterVisitante = rosterDeCuarto('away') ?? awayRoster;
  const abrirDetalle = (lado: 'home' | 'away', jugador: GameBoxScoreEntry) => {
    const completo = (lado === 'home' ? homeRoster : awayRoster).find(
      (p) => p.playerId === jugador.playerId,
    );
    setDetalle({ jugador: completo ?? jugador, lado });
  };

  function suplentesDe(lado: 'home' | 'away'): GameBoxScoreEntry[] {
    const teamId = lado === 'home' ? game.homeTeam.id : game.awayTeam.id;
    const plantel = lado === 'home' ? homeRoster : awayRoster;

    if (enJuego) {
      const equipo = lado === 'home' ? vivoLocal : vivoVisitante;
      const enCancha = new Set(
        (equipo?.players ?? []).filter((p) => p.onCourt).map((p) => p.playerId),
      );
      if (enCancha.size) return plantel.filter((p) => !enCancha.has(p.playerId));
    }

    if (usarDirecto) {
      const abreviatura =
        lado === 'home' ? game.homeTeam.abbreviation : game.awayTeam.abbreviation;
      const nombres = new Set(
        (enVivoEspn ?? [])
          .filter((p) => p.teamAbbr === abreviatura && p.starter)
          .map((p) => p.nombre),
      );
      if (nombres.size) {
        return plantel.filter((p) => !nombres.has(`${p.firstName} ${p.lastName}`.trim()));
      }
    }

    const titulares = new Set(
      ((quintetos ?? []).find((q) => q.teamId === teamId)?.players ?? []).map((p) => p.playerId),
    );
    return plantel.filter((p) => !titulares.has(p.playerId));
  }

  function quintetoDe(lado: 'home' | 'away'): JugadorEnPista[] {
    const teamId = lado === 'home' ? game.homeTeam.id : game.awayTeam.id;

    if (enJuego) {
      const equipo = lado === 'home' ? vivoLocal : vivoVisitante;
      const enCancha = (equipo?.players ?? []).filter((p) => p.onCourt);
      if (enCancha.length) {
        return enCancha.map((p) => ({
          playerId: p.playerId,
          name: p.name,
          jerseyNumber: p.jerseyNumber,
          photoUrl: fotoDe(p.playerId, p.name),
          points: p.points,
        }));
      }
    }

    if (usarDirecto) {
      const abreviatura =
        lado === 'home' ? game.homeTeam.abbreviation : game.awayTeam.abbreviation;
      const titularesEspn = (enVivoEspn ?? []).filter(
        (p) => p.teamAbbr === abreviatura && p.starter,
      );
      if (titularesEspn.length) {
        const plantel = lado === 'home' ? homeRoster : awayRoster;
        return titularesEspn.map((p) => {
          const nuestro = plantel.find(
            (x) => `${x.firstName} ${x.lastName}`.trim() === p.nombre,
          );
          return {
            playerId: nuestro?.playerId ?? p.espnId,
            name: p.nombre,
            photoUrl: nuestro?.photoUrl ?? fotoDe('', p.nombre),
            points: p.points,
          };
        });
      }
    }

    const guardado = (quintetos ?? []).find((q) => q.teamId === teamId);
    return (guardado?.players ?? []).map((p) => ({
      playerId: p.playerId,
      name: p.name,
      jerseyNumber: p.jerseyNumber,
      photoUrl: p.photoUrl,
      points: p.points,
    }));
  }

  return (
    <>
      {/* Sin título: el marcador de debajo ya dice quién juega */}
      <Stack.Screen options={{ title: '' }} />
      <ScrollView style={styles.container} decelerationRate="fast" contentContainerStyle={[styles.content, paddingInferior]}>
        <Marcador
          game={game}
          enJuego={enJuego}
          jugado={jugado}
          ganaLocal={homeWinning}
          ganaVisitante={awayWinning}
          reloj={reloj}
        />

        {mvp && (
          <MVPCard
            mvp={mvp}
            color={mvp.teamId === game.homeTeam.id ? colorLocal : colorVisitante}
          />
        )}

        {/* Estadisticas, pista o cara a cara */}
        <View style={styles.vistaRow} accessibilityRole="tablist">
          <VistaTab
            // Sin jugar no hay estadísticas: lo que se ve son las plantillas
            label={porJugar ? 'Plantillas' : 'Estadísticas'}
            active={vista === 'stats'}
            onPress={() => setVista('stats')}
          />
          <VistaTab
            label="Alineación"
            active={vista === 'court'}
            onPress={() => setVista('court')}
          />
          <VistaTab
            label="Cara a cara"
            active={vista === 'h2h'}
            onPress={() => setVista('h2h')}
          />
        </View>

        {vista === 'court' && (
          <View style={styles.teamToggleRow}>
            <TeamToggle
              label={game.awayTeam.abbreviation}
              color={colorVisitante}
              active={selectedTeam === 'away'}
              onPress={() => setSelectedTeam('away')}
            />
            <TeamToggle
              label={game.homeTeam.abbreviation}
              color={colorLocal}
              active={selectedTeam === 'home'}
              onPress={() => setSelectedTeam('home')}
            />
          </View>
        )}

        {vista === 'stats' && jugado && (
          <View style={styles.teamToggleRow}>
            <TeamToggle
              label="Jugadores"
              color={colors.primary}
              active={modoStats === 'jugadores'}
              onPress={() => setModoStats('jugadores')}
            />
            <TeamToggle
              label="Equipos"
              color={colors.primary}
              active={modoStats === 'equipos'}
              onPress={() => setModoStats('equipos')}
            />
            <TeamToggle
              label="Evolución"
              color={colors.primary}
              active={modoStats === 'evolucion'}
              onPress={() => setModoStats('evolucion')}
            />
          </View>
        )}

        {vista === 'stats' && jugado && cuartosDisponibles.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={styles.cuartosScroll}
            contentContainerStyle={styles.cuartosFila}
          >
            <CuartoChip label="Partido" activo={cuarto === null} onPress={() => setCuarto(null)} />
            {cuartosDisponibles.map((c) => (
              <CuartoChip
                key={c}
                label={c > 4 ? `PR${c - 4}` : `Q${c}`}
                activo={cuarto === c}
                onPress={() => setCuarto(c)}
              />
            ))}
          </ScrollView>
        )}

        {vista === 'h2h' ? (
          <>
            {porJugar && (
              <Probabilidad
                home={game.homeTeam}
                away={game.awayTeam}
                data={pronostico}
                record={balanceModelo}
                isLoading={cargandoPronostico}
              />
            )}
            <ComoLlegan
              home={game.homeTeam}
              away={game.awayTeam}
              data={forma}
              isLoading={cargandoForma}
            />
            <HeadToHead
              home={game.homeTeam}
              away={game.awayTeam}
              data={historial}
              isLoading={cargandoHistorial}
            />
          </>
        ) : vista === 'court' ? (
          <>
            <CourtLineup
              players={quintetoDe(selectedTeam)}
              vacioTexto={
                enJuego
                  ? 'Todavía no hay nadie en pista.'
                  : 'No consta el quinteto inicial de este partido.'
              }
            />
            <Banquillo
              jugadores={suplentesDe(selectedTeam)}
              onDetalle={(p) => abrirDetalle(selectedTeam, p)}
            />
          </>
        ) : jugado && modoStats === 'equipos' ? (
          <ComparativaEquipos
            home={game.homeTeam}
            away={game.awayTeam}
            data={desglose?.equipos}
            cuarto={cuarto}
            isLoading={cargandoEvento || cargandoDesglose}
            isError={falloEvento || falloDesglose}
          />
        ) : jugado && modoStats === 'evolucion' ? (
          <EvolucionPartido
            home={game.homeTeam}
            away={game.awayTeam}
            data={desglose?.evolucion}
            cuarto={cuarto}
            isLoading={cargandoEvento || cargandoDesglose}
            isError={falloEvento || falloDesglose}
          />
        ) : jugado ? (
          <>
            <TeamBoxScore
              title={game.awayTeam.fullName}
              logoUrl={game.awayTeam.logoUrl}
              color={colorVisitante}
              roster={rosterVisitante}
              enVivo={enJuego && cuarto === null}
              porCuarto={cuarto !== null}
              onDetalle={(p) => abrirDetalle('away', p)}
            />
            <TeamBoxScore
              title={game.homeTeam.fullName}
              logoUrl={game.homeTeam.logoUrl}
              color={colorLocal}
              roster={rosterLocal}
              enVivo={enJuego && cuarto === null}
              porCuarto={cuarto !== null}
              onDetalle={(p) => abrirDetalle('home', p)}
            />
          </>
        ) : (
          <>
            <TeamLineup
              title={game.awayTeam.fullName}
              logoUrl={game.awayTeam.logoUrl}
              color={colorVisitante}
              lineup={awayLineup}
              lesiones={lesionesVisitante}
            />
            <TeamLineup
              title={game.homeTeam.fullName}
              logoUrl={game.homeTeam.logoUrl}
              color={colorLocal}
              lineup={homeLineup}
              lesiones={lesionesLocal}
            />
          </>
        )}
      </ScrollView>

      <PlayerGameStats
        jugador={detalle?.jugador ?? null}
        equipoAbbr={
          detalle?.lado === 'away'
            ? game.awayTeam.abbreviation
            : game.homeTeam.abbreviation
        }
        equipoLogo={
          detalle?.lado === 'away' ? game.awayTeam.logoUrl : game.homeTeam.logoUrl
        }
        porCuarto={
          detalle
            ? lineasPorCuarto(
                porCuarto,
                `${detalle.jugador.firstName} ${detalle.jugador.lastName}`,
              )
            : []
        }
        onCerrar={() => setDetalle(null)}
      />
    </>
  );
}

/**
 * Marcador de retransmisión: visitante a la izquierda, local a la derecha,
 * cada lado con el color de su equipo y el resultado grande en el centro.
 */
function Marcador({
  game,
  enJuego,
  jugado,
  ganaLocal,
  ganaVisitante,
  reloj,
}: {
  game: Game;
  enJuego: boolean;
  jugado: boolean;
  ganaLocal: boolean;
  ganaVisitante: boolean;
  reloj?: string | null;
}) {
  const colorVisitante = teamColor(game.awayTeam.abbreviation);
  const colorLocal = teamColor(game.homeTeam.abbreviation);
  const final = game.status === 'final';
  // En un partido acabado el perdedor se apaga; en directo brillan los dos
  const colorPuntos = (gana: boolean) => (final && !gana ? colors.textMuted : colors.text);
  const periodo = !game.period
    ? ''
    : game.period <= 4
      ? `Q${game.period}`
      : game.period === 5
        ? 'PR'
        : `PR${game.period - 4}`;

  return (
    <View style={styles.marcador}>
      <View style={[styles.franja, styles.franjaIzquierda, { backgroundColor: colorVisitante }]} />
      <View style={[styles.franja, styles.franjaDerecha, { backgroundColor: colorLocal }]} />

      <Text style={styles.marcadorFecha}>{formatShortDate(game.startsAt)}</Text>

      <View style={styles.marcadorFila}>
        <EquipoMarcador team={game.awayTeam} />

        <View style={styles.marcadorCentro}>
          {/* Sin jugar no hay marcador: un 0-0 se leería como empate */}
          {jugado ? (
            <View style={styles.marcadorPuntos}>
              <NumeroVivo
                valor={game.scoreAway}
                activo={enJuego}
                colorBase={colorPuntos(ganaVisitante)}
                style={[styles.puntosGrandes, styles.puntosIzquierda]}
              />
              <Text style={styles.guionGrande}>–</Text>
              <NumeroVivo
                valor={game.scoreHome}
                activo={enJuego}
                colorBase={colorPuntos(ganaLocal)}
                style={[styles.puntosGrandes, styles.puntosDerecha]}
              />
            </View>
          ) : (
            <Text style={styles.horaGrande}>{formatTime(game.startsAt)}</Text>
          )}

          {enJuego ? (
            <View style={styles.estadoVivo}>
              <PuntoVivo />
              <Text style={styles.estadoVivoTexto}>
                {[periodo, reloj].filter(Boolean).join(' · ') || 'En vivo'}
              </Text>
            </View>
          ) : (
            <Text style={styles.estado}>{final ? 'Final' : 'Previa'}</Text>
          )}
        </View>

        <EquipoMarcador team={game.homeTeam} />
      </View>
    </View>
  );
}

function EquipoMarcador({ team }: { team: Team }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Ver ${team.fullName}`}
      onPress={() => router.push({ pathname: '/team/[id]', params: { id: team.id } })}
      style={({ pressed }) => [styles.equipoMarcador, pressed && styles.equipoMarcadorPressed]}
    >
      <View style={styles.logoGrandeFondo}>
        {team.logoUrl ? (
          <Image source={{ uri: team.logoUrl }} style={styles.logoGrande} contentFit="contain" />
        ) : (
          <Text style={styles.logoGrandeTexto}>{team.abbreviation}</Text>
        )}
      </View>
      <Text style={styles.equipoMarcadorNombre} numberOfLines={1} adjustsFontSizeToFit>
        {team.name}
      </Text>
    </Pressable>
  );
}

/** Rótulo de equipo sobre una tabla: barra de color, escudo y nombre. */
function CabeceraEquipo({
  title,
  logoUrl,
  color,
  children,
}: {
  title: string;
  logoUrl?: string;
  color: string;
  children?: ReactNode;
}) {
  return (
    <View style={styles.cabeceraEquipo}>
      <View style={[styles.cabeceraBarra, { backgroundColor: color }]} />
      {logoUrl && (
        <Image source={{ uri: logoUrl }} style={styles.cabeceraLogo} contentFit="contain" />
      )}
      <Text style={styles.cabeceraTitulo} numberOfLines={1} accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}

function TeamLineup({
  title,
  logoUrl,
  color,
  lineup,
  lesiones,
}: {
  title: string;
  logoUrl?: string;
  color: string;
  lineup?: GameLineupPlayer[];
  lesiones?: Record<string, PlayerInjury>;
}) {
  if (!lineup || lineup.length === 0) {
    return (
      <EmptyState
        icon="people-outline"
        title="Sin plantilla"
        message="Todavia no hay jugadores registrados para este equipo."
        compact
      />
    );
  }

  const bajas = lineup.filter((p) => esBaja(lesiones?.[p.playerId]?.status)).length;

  return (
    <View style={styles.boxScoreSection}>
      <CabeceraEquipo title={title} logoUrl={logoUrl} color={color}>
        {bajas > 0 && (
          <View style={styles.bajasChip}>
            <Ionicons name="medkit" size={12} color={colors.danger} />
            <Text style={styles.bajasChipTexto}>
              {bajas} {bajas === 1 ? 'baja' : 'bajas'}
            </Text>
          </View>
        )}
        <Text style={styles.lineupCount}>{lineup.length}</Text>
      </CabeceraEquipo>

      {lineup.map((p) => {
        const lesion = lesiones?.[p.playerId];
        const baja = esBaja(lesion?.status);
        const estado = estadoLesion(lesion?.status);
        const parte = [tituloLesion(lesion?.injuryType, lesion?.side), estado]
          .filter(Boolean)
          .join(' · ');

        return (
          <Pressable
            key={p.playerId}
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/player/[id]', params: { id: p.playerId } })}
            style={({ pressed }) => [
              styles.playerRow,
              styles.lineupRow,
              pressed && styles.playerRowPressed,
            ]}
          >
            <Text style={styles.lineupJersey}>{p.jerseyNumber ?? '-'}</Text>
            <View style={[styles.colPlayer, styles.playerCol]}>
              <PlayerAvatar
                photoUrl={p.photoUrl}
                initials={`${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}`}
                size={30}
              />
              <View style={styles.lineupTextos}>
                <Text style={styles.playerName} numberOfLines={1}>
                  {p.firstName[0]}. {p.lastName}
                </Text>
                {lesion && (
                  <View style={styles.lineupLesion}>
                    <Ionicons
                      name="medkit"
                      size={11}
                      color={baja ? colors.danger : colors.warning}
                    />
                    <Text
                      style={[styles.lineupLesionTexto, !baja && styles.lineupLesionDuda]}
                      numberOfLines={1}
                    >
                      {parte}
                    </Text>
                  </View>
                )}
              </View>
            </View>
            {p.position && <Text style={styles.lineupPosition}>{p.position}</Text>}
          </Pressable>
        );
      })}
    </View>
  );
}

function MVPCard({ mvp, color }: { mvp: GameBoxScoreEntry; color: string }) {
  const nombre = `${mvp.firstName} ${mvp.lastName}`;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`MVP del partido: ${nombre}, ${mvp.points} puntos, ${mvp.rebounds} rebotes, ${mvp.assists} asistencias`}
      onPress={() => router.push({ pathname: '/player/[id]', params: { id: mvp.playerId } })}
      style={({ pressed }) => [
        styles.mvpCard,
        pressed && styles.mvpCardPressed,
      ]}
    >
      <View style={[styles.franja, styles.franjaIzquierda, { backgroundColor: color }]} />
      <PlayerAvatar
        photoUrl={mvp.photoUrl}
        initials={`${mvp.firstName[0] ?? ''}${mvp.lastName[0] ?? ''}`}
        size={68}
      />
      <View style={styles.mvpInfo}>
        <View style={styles.mvpEtiqueta}>
          <Ionicons name="star" size={12} color={colors.primary} />
          <Text style={styles.mvpEtiquetaTexto}>MVP del partido</Text>
        </View>
        <Text style={styles.mvpNombre} numberOfLines={1} adjustsFontSizeToFit>
          {nombre}
        </Text>
        <View style={styles.mvpCifras}>
          <Cifra valor={mvp.points} etiqueta="PTS" />
          <Cifra valor={mvp.rebounds} etiqueta="REB" />
          <Cifra valor={mvp.assists} etiqueta="AST" />
          <Cifra valor={mvp.gameScore.toFixed(1)} etiqueta="VAL" tenue />
        </View>
      </View>
    </Pressable>
  );
}

function Cifra({
  valor,
  etiqueta,
  tenue = false,
}: {
  valor: string | number;
  etiqueta: string;
  tenue?: boolean;
}) {
  return (
    <View style={styles.cifra}>
      <Text style={[styles.cifraValor, tenue && styles.cifraValorTenue]}>{valor}</Text>
      <Text style={styles.cifraEtiqueta}>{etiqueta}</Text>
    </View>
  );
}

function CuartoChip({
  label,
  activo,
  onPress,
}: {
  label: string;
  activo: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: activo }}
      style={({ pressed }) => [
        styles.cuartoChip,
        pressed && !activo && styles.cuartoChipPressed,
        activo && styles.cuartoChipActivo,
      ]}
    >
      <Text style={[styles.cuartoChipTexto, activo && styles.cuartoChipTextoActivo]}>{label}</Text>
    </Pressable>
  );
}

function TeamBoxScore({
  title,
  logoUrl,
  color,
  roster,
  enVivo = false,
  porCuarto = false,
  onDetalle,
}: {
  title: string;
  logoUrl?: string;
  color: string;
  roster: GameBoxScoreEntry[];
  enVivo?: boolean;
  porCuarto?: boolean;
  onDetalle?: (jugador: GameBoxScoreEntry) => void;
}) {
  if (roster.length === 0) return null;

  const ordenado = [...roster].sort(
    (a, b) => b.points - a.points || b.minutes - a.minutes,
  );
  // Un solo formato por tabla: con segundos solo si el dato los trae
  const conSegundos = roster.some(tieneSegundos);

  return (
    <View style={styles.boxScoreSection}>
      <CabeceraEquipo title={title} logoUrl={logoUrl} color={color} />

      {/* Cabecera de columnas */}
      <View style={styles.statsHeader}>
        <Text style={[styles.statsHeaderText, styles.colPlayer, styles.statsHeaderJugador]}>
          Jugador
        </Text>
        <Text style={[styles.statsHeaderText, styles.colMin]}>MIN</Text>
        <Text style={[styles.statsHeaderText, styles.colStat]}>PTS</Text>
        <Text style={[styles.statsHeaderText, styles.colStat]}>REB</Text>
        <Text style={[styles.statsHeaderText, styles.colStat]}>AST</Text>
      </View>

      {ordenado.map((p) => (
        <Pressable
          key={p.playerId}
          accessibilityRole="button"
          accessibilityLabel={`${p.firstName} ${p.lastName}: ${p.points} puntos, ${p.rebounds} rebotes, ${p.assists} asistencias`}
          onPress={() =>
            onDetalle
              ? onDetalle(p)
              : router.push({ pathname: '/player/[id]', params: { id: p.playerId } })
          }
          style={({ pressed }) => [
            styles.playerRow,
            pressed && styles.playerRowPressed,
            !porCuarto && p.minutes === 0 && styles.playerRowDnp,
          ]}
        >
          <View style={[styles.colPlayer, styles.playerCol]}>
            <PlayerAvatar
              photoUrl={p.photoUrl}
              initials={`${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}`}
              size={30}
            />
            <Text style={styles.playerName} numberOfLines={1}>
              {p.firstName[0]}. {p.lastName}
            </Text>
          </View>
          <Text style={[styles.statMinutos, styles.colMin]}>
            {porCuarto ? '—' : p.minutes > 0 ? formatMinutes(p.minutes, conSegundos) : '-'}
          </Text>
          <NumeroVivo
            valor={p.points}
            activo={enVivo}
            colorBase={colors.text}
            style={[styles.statValue, styles.statPuntos, styles.colStat]}
          />
          <NumeroVivo
            valor={p.rebounds}
            activo={enVivo}
            colorBase={colors.textSecondary}
            style={[styles.statValue, styles.colStat]}
          />
          <NumeroVivo
            valor={p.assists}
            activo={enVivo}
            colorBase={colors.textSecondary}
            style={[styles.statValue, styles.colStat]}
          />
        </Pressable>
      ))}
    </View>
  );
}

function Banquillo({
  jugadores,
  onDetalle,
}: {
  jugadores: GameBoxScoreEntry[];
  onDetalle: (jugador: GameBoxScoreEntry) => void;
}) {
  if (jugadores.length === 0) return null;
  const conSegundos = jugadores.some(tieneSegundos);

  return (
    <View style={styles.banquillo}>
      <SectionHeader title="Suplentes" count={jugadores.length} />

      {jugadores.map((p) => {
        const jugo = p.minutes > 0;
        return (
          <Pressable
            key={p.playerId}
            accessibilityRole="button"
            onPress={() => onDetalle(p)}
            style={({ pressed }) => [
              styles.suplenteRow,
              pressed && styles.playerRowPressed,
              !jugo && styles.playerRowDnp,
            ]}
          >
            <PlayerAvatar
              photoUrl={p.photoUrl}
              initials={`${p.firstName[0] ?? ''}${p.lastName[0] ?? ''}`}
              size={30}
            />
            <Text style={styles.suplenteNombre} numberOfLines={1}>
              {p.firstName[0]}. {p.lastName}
            </Text>

            {jugo ? (
              <>
                <Text style={styles.suplenteMin}>{formatMinutes(p.minutes, conSegundos)}</Text>
                <Text style={[styles.suplenteStat, styles.statPuntos]}>{p.points}</Text>
                <Text style={styles.suplenteStat}>{p.rebounds}</Text>
                <Text style={styles.suplenteStat}>{p.assists}</Text>
              </>
            ) : (
              <Text style={styles.suplenteDnp}>No jugó</Text>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

function VistaTab({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [styles.vistaTab, pressed && !active && styles.vistaTabPressed]}
    >
      <Text style={[styles.vistaTabText, active && styles.vistaTabTextActive]}>{label}</Text>
      <View style={[styles.vistaTabLinea, active && styles.vistaTabLineaActiva]} />
    </Pressable>
  );
}

function TeamToggle({
  label,
  color,
  active,
  onPress,
}: {
  label: string;
  color: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={({ pressed }) => [
        styles.teamToggle,
        pressed && !active && styles.teamTogglePressed,
        active && { backgroundColor: withAlpha(color, 0.22), borderColor: color },
      ]}
    >
      <Text style={[styles.teamToggleText, active && styles.teamToggleTextActive]}>{label}</Text>
    </Pressable>
  );
}

const FRANJA = 3;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: spacing.sm },

  // Marcador
  marcador: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingTop: spacing.md,
    paddingBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
    overflow: 'hidden',
    alignItems: 'center',
  },
  franja: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: FRANJA,
  },
  franjaIzquierda: { left: 0 },
  franjaDerecha: { right: 0 },
  marcadorFecha: {
    ...type.label,
    fontSize: 12,
    color: colors.textMuted,
    marginBottom: spacing.sm,
  },
  marcadorFila: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
  },
  marcadorCentro: {
    alignItems: 'center',
    gap: spacing.xs,
  },
  marcadorPuntos: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  puntosGrandes: {
    ...type.score,
    fontSize: 44,
    lineHeight: 48,
    minWidth: 58,
  },
  puntosIzquierda: { textAlign: 'right' },
  puntosDerecha: { textAlign: 'left' },
  guionGrande: {
    ...type.score,
    fontSize: 26,
    color: colors.textMuted,
    marginHorizontal: spacing.sm,
  },
  horaGrande: {
    ...type.score,
    fontSize: 40,
    lineHeight: 46,
  },
  estado: {
    ...type.label,
  },
  estadoVivo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  estadoVivoTexto: {
    ...type.label,
    color: colors.live,
  },
  equipoMarcador: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
  },
  equipoMarcadorPressed: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  logoGrandeFondo: {
    width: 56,
    height: 56,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.06)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoGrande: { width: 40, height: 40 },
  logoGrandeTexto: {
    ...type.teamName,
  },
  equipoMarcadorNombre: {
    ...type.teamName,
    fontSize: 16,
    lineHeight: 21,
    textAlign: 'center',
    alignSelf: 'stretch',
  },

  // MVP
  mvpCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.sm,
    overflow: 'hidden',
  },
  mvpCardPressed: { backgroundColor: colors.surfaceLight },
  mvpInfo: { flex: 1, gap: 2 },
  mvpEtiqueta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  mvpEtiquetaTexto: {
    ...type.label,
    fontSize: 12,
    color: colors.primary,
  },
  mvpNombre: {
    ...type.teamName,
    fontFamily: fontFamily.bold,
    fontSize: 19,
    lineHeight: 24,
  },
  mvpCifras: {
    flexDirection: 'row',
    gap: spacing.lg,
    marginTop: 2,
  },
  cifra: { alignItems: 'flex-start' },
  cifraValor: {
    ...type.stat,
    fontFamily: fontFamily.bold,
    fontSize: 20,
    lineHeight: 24,
  },
  cifraValorTenue: { color: colors.textSecondary },
  cifraEtiqueta: {
    ...type.label,
    fontSize: 11,
    lineHeight: 14,
    color: colors.textMuted,
  },

  // Pestañas
  vistaRow: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    marginBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  vistaTab: {
    flex: 1,
    alignItems: 'center',
    paddingTop: spacing.md,
    minHeight: 48,
    justifyContent: 'space-between',
  },
  vistaTabPressed: { backgroundColor: colors.surface },
  vistaTabText: {
    ...type.label,
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    color: colors.textMuted,
  },
  vistaTabTextActive: { color: colors.text },
  vistaTabLinea: {
    height: 3,
    alignSelf: 'stretch',
    marginHorizontal: spacing.lg,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: 'rgba(0,0,0,0)',
  },
  vistaTabLineaActiva: { backgroundColor: colors.primary },

  // Selector de equipo (pista)
  teamToggleRow: {
    flexDirection: 'row',
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  teamToggle: {
    flex: 1,
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: 'rgba(0,0,0,0)',
  },
  teamTogglePressed: { backgroundColor: colors.surfaceLight },
  teamToggleText: {
    ...type.label,
    fontSize: 15,
    color: colors.textMuted,
  },
  teamToggleTextActive: { color: colors.text },

  // Cuartos
  cuartosScroll: { flexGrow: 0, flexShrink: 0 },
  cuartosFila: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
  },
  cuartoChip: {
    minWidth: 52,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
  },
  cuartoChipActivo: { backgroundColor: colors.primary },
  cuartoChipPressed: { backgroundColor: colors.surfaceLight },
  cuartoChipTexto: {
    ...type.label,
    fontSize: 15,
    color: colors.textSecondary,
  },
  // Texto oscuro sobre ámbar: el blanco no tiene contraste suficiente
  cuartoChipTextoActivo: { color: colors.background },

  // Tablas por equipo
  boxScoreSection: {
    marginBottom: spacing.xl,
  },
  cabeceraEquipo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  cabeceraBarra: {
    width: 4,
    height: 22,
    borderRadius: 2,
  },
  cabeceraLogo: { width: 26, height: 26 },
  cabeceraTitulo: {
    ...type.sectionLabel,
    flexShrink: 1,
  },
  statsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  statsHeaderText: {
    ...type.label,
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
  },
  statsHeaderJugador: { textAlign: 'left' },
  colPlayer: { flex: 1 },
  colMin: { width: 52, textAlign: 'center' },
  colStat: { width: 44, textAlign: 'center' },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  playerRowPressed: { backgroundColor: colors.surface },
  playerRowDnp: { opacity: 0.4 },
  playerCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  playerName: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    color: colors.text,
    flexShrink: 1,
  },
  statMinutos: {
    ...type.stat,
    fontFamily: fontFamily.regular,
    fontSize: 14,
    color: colors.textMuted,
  },
  statValue: {
    ...type.stat,
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  statPuntos: {
    fontFamily: fontFamily.bold,
    color: colors.text,
  },

  // Plantilla antes del partido
  lineupRow: {
    alignItems: 'center',
  },
  lineupCount: {
    ...type.label,
    marginLeft: 'auto',
    color: colors.textMuted,
  },
  lineupJersey: {
    ...type.stat,
    width: 32,
    textAlign: 'center',
    fontSize: 14,
    color: colors.textMuted,
  },
  lineupPosition: {
    ...type.label,
    width: 44,
    textAlign: 'center',
    color: colors.textMuted,
  },
  lineupTextos: {
    flex: 1,
  },
  lineupLesion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 1,
  },
  lineupLesionTexto: {
    fontFamily: fontFamily.semibold,
    fontSize: 11,
    color: colors.danger,
    flexShrink: 1,
  },
  lineupLesionDuda: {
    color: colors.warning,
  },
  bajasChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginLeft: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radius.full,
    backgroundColor: colors.dangerTint,
  },
  bajasChipTexto: {
    ...type.label,
    fontSize: 12,
    color: colors.danger,
  },

  // Banquillo (pista)
  banquillo: {
    marginTop: spacing.xl,
  },
  suplenteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  suplenteNombre: {
    flex: 1,
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    color: colors.text,
  },
  suplenteMin: {
    ...type.stat,
    width: 48,
    textAlign: 'right',
    fontFamily: fontFamily.regular,
    fontSize: 14,
    color: colors.textMuted,
  },
  suplenteStat: {
    ...type.stat,
    width: 32,
    textAlign: 'right',
    fontFamily: fontFamily.medium,
    color: colors.textSecondary,
  },
  suplenteDnp: {
    ...type.caption,
    color: colors.textMuted,
  },
});
