import { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import { Desglose } from '@/components/player/Desglose';
import { RachasEHitos } from '@/components/player/RachasEHitos';
import { FavoritePlayerButton } from '@/components/ui/FavoriteButton';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Trophy, awardLabel } from '@/components/ui/Trophy';
import { SeasonButton, SeasonPicker } from '@/components/ui/SeasonPicker';
import { Selector } from '@/components/ui/Selector';
import { usePlayerDraft } from '@/hooks/useDraft';
import { usePlayerInjuries, usePlayerMovements } from '@/hooks/useMovements';
import { useTeam } from '@/hooks/useTeamRoster';
import { usePlayerSalaryTimeline } from '@/hooks/useTeamSalary';
import { agruparEtapas } from '@/lib/api/salary';
import { LoadingState } from '@/components/ui/LoadingState';
import { PlayerDetailSkeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { EmptyState } from '@/components/ui/EmptyState';
import {
  usePlayer,
  usePlayerAwards,
  usePlayerCareer,
  usePlayerCareerTotals,
  useCareerHighs,
  useLineasCarrera,
  usePlayerGameLog,
  usePlayerSeasonStats,
  usePlayerSplits,
  usePlayoffs,
} from '@/hooks/usePlayerDetail';
import { getPositionName } from '@/constants/positions';
import { estadoLesion, tituloLesion } from '@/constants/injuries';
import { sentidoMovimiento, tipoMovimiento } from '@/constants/movements';
import { formatDateDMY, formatDayMonth, formatMinutosFila } from '@/lib/format';
import { filasPlayoffs, mediasPlayoffs } from '@/lib/playoffsJugador';
import { hitosDe, miles, rachasActivas } from '@/lib/rachas';
import { usePaddingInferior } from '@/hooks/useBottomInset';
import { colors, fontFamily, fontSize, radius, spacing } from '@/constants/theme';
import type {
  CareerHigh,
  Player,
  PlayerAward,
  PlayerCareerEntry,
  PlayerGameLogEntry,
  PlayerInjury,
  PlayerMovement,
  PlayerSplits,
  SalaryStint,
} from '@/types/domain';

type TabKey = 'games' | 'splits' | 'career' | 'movements' | 'injuries' | 'contract';

type ListRow =
  | { kind: 'section'; label: string }
  | { kind: 'game'; game: PlayerGameLogEntry }
  | { kind: 'splitsTable'; splits: PlayerSplits }
  | { kind: 'careerTable'; entries: PlayerCareerEntry[] }
  | { kind: 'movement'; movement: PlayerMovement }
  | { kind: 'injury'; injury: PlayerInjury }
  | { kind: 'contract'; contract: SalaryStint };

const TABS: { valor: TabKey; label: string }[] = [
  { valor: 'games', label: 'Partidos' },
  { valor: 'splits', label: 'Desglose' },
  { valor: 'career', label: 'Carrera' },
  { valor: 'movements', label: 'Traspasos' },
  { valor: 'injuries', label: 'Lesiones' },
  { valor: 'contract', label: 'Contrato' },
];

const TABS_RETIRADO: typeof TABS = [
  { valor: 'career', label: 'Carrera' },
  { valor: 'splits', label: 'Desglose' },
];

const PRIMERA_CON_PARTIDOS = '2009-10';

type Alcance = 'temporada' | 'total';

type Fase = 'regular' | 'playoffs';

const FASES: { valor: Fase; label: string }[] = [
  { valor: 'regular', label: 'Liga regular' },
  { valor: 'playoffs', label: 'Playoffs' },
];

const ETIQUETA_TIPO: Record<string, string> = {
  playoffs: 'Playoffs',
  playin: 'Play-in',
  cup_final: 'Final NBA Cup',
  regular: 'Liga regular',
  preseason: 'Pretemporada',
};

function filasDePartidos(log: PlayerGameLogEntry[]): ListRow[] {
  const tipos = new Set(log.map((g) => g.seasonType ?? 'regular'));
  const filas: ListRow[] = [];
  let anterior: string | null = null;

  for (const game of log) {
    const tipo = game.seasonType ?? 'regular';
    if (tipos.size > 1 && tipo !== anterior) {
      filas.push({ kind: 'section', label: ETIQUETA_TIPO[tipo] ?? tipo });
      anterior = tipo;
    }
    filas.push({ kind: 'game', game });
  }

  return filas;
}

function stat(value: number | null, decimals = 1): string {
  return value === null ? '—' : value.toFixed(decimals);
}

function porCien(value: number | null): number | null {
  return value === null ? null : value * 100;
}

function pct(value: number | null): string {
  return value === null ? '—' : (value * 100).toFixed(1);
}

export default function PlayerDetailScreen() {
  const paddingInferior = usePaddingInferior();
  const { id, season } = useLocalSearchParams<{ id: string; season?: string }>();
  const playerId = id ?? '';

  const {
    data: player,
    isLoading,
    refetch: refetchPlayer,
    isRefetching: refetchingPlayer,
  } = usePlayer(playerId);

  const {
    data: seasonStats,
    refetch: refetchStats,
    isRefetching: refetchingStats,
  } = usePlayerSeasonStats(playerId);

  const isRetired = player?.isActive === false;

  const {
    data: career,
    refetch: refetchCareer,
    isRefetching: refetchingCareer,
  } = usePlayerCareer(playerId);

  const { data: awards, refetch: refetchAwards } = usePlayerAwards(playerId);
  const { data: carrera } = usePlayerCareerTotals(playerId);
  const { data: playoffs, refetch: refetchPlayoffs } = usePlayoffs(playerId);
  const { data: maximos } = useCareerHighs(playerId);
  const { data: lineas } = useLineasCarrera(playerId, player?.isActive === true);
  const rachas = useMemo(() => rachasActivas(lineas ?? []), [lineas]);
  // Sin la carrera no se sabe si faltan temporadas por sumar
  const hitos = useMemo(() => (career ? hitosDe(lineas ?? [], career) : []), [lineas, career]);
  const { data: movimientos } = usePlayerMovements(playerId);
  const { data: equipoActual } = useTeam(player?.teamId ?? '');
  const { data: lesiones } = usePlayerInjuries(playerId);
  const { data: sueldos } = usePlayerSalaryTimeline(playerId);

  // Tramos seguidos en el mismo equipo, del mas reciente al mas antiguo
  const etapas = agruparEtapas(sueldos ?? []);
  const totalCarrera = (sueldos ?? []).reduce((suma, t) => suma + t.salary, 0);
  const [etapaAbierta, setEtapaAbierta] = useState<SalaryStint | null>(null);

  const lesionado = (lesiones ?? []).some((l) => l.isCurrent);
  const { data: draft } = usePlayerDraft(playerId);

  const [mediasAbiertas, setMediasAbiertas] = useState(false);
  // Manda a la vez en las medias y en la tabla de la carrera
  const [fase, setFase] = useState<Fase>('regular');
  const hayPlayoffs = !!playoffs && playoffs.length > 0;
  const medias = fase === 'playoffs' && hayPlayoffs ? mediasPlayoffs(playoffs) : carrera;
  const [pickedSeason, setPickedSeason] = useState<string | null>(null);
  const [seasonPickerOpen, setSeasonPickerOpen] = useState(false);

  const careerSeasons = Array.from(new Set((career ?? []).map((c) => c.season)));
  const activeSeason =
    pickedSeason ?? (season && season.length > 0 ? season : careerSeasons[0]);

  const {
    data: gameLog,
    refetch: refetchGameLog,
    isRefetching: refetchingGameLog,
  } = usePlayerGameLog(playerId, !isRetired, activeSeason);

  const [selectedTab, setSelectedTab] = useState<TabKey>('games');
  const hayDesglose = careerSeasons.some((s) => s >= PRIMERA_CON_PARTIDOS);
  const tabs = (isRetired ? TABS_RETIRADO : TABS).filter(
    (t) => t.valor !== 'splits' || hayDesglose,
  );
  const tab: TabKey = tabs.some((t) => t.valor === selectedTab) ? selectedTab : 'career';

  const [alcance, setAlcance] = useState<Alcance>('temporada');
  const alcances: { valor: Alcance; label: string }[] = [
    { valor: 'temporada', label: 'Temporada' },
    {
      valor: 'total',
      label: careerSeasons.every((s) => s >= PRIMERA_CON_PARTIDOS)
        ? 'Carrera'
        : `Desde ${PRIMERA_CON_PARTIDOS.slice(0, 4)}`,
    },
  ];
  const {
    data: splits,
    isLoading: cargandoSplits,
    error: errorSplits,
    refetch: refetchSplits,
    isRefetching: refetchingSplits,
  } = usePlayerSplits(
    playerId,
    alcance === 'temporada' ? activeSeason : undefined,
    tab === 'splits' && !!activeSeason,
  );

  const isRefetching =
    refetchingPlayer ||
    refetchingStats ||
    refetchingGameLog ||
    refetchingCareer ||
    refetchingSplits;

  const handleRefresh = () => {
    refetchPlayer();
    refetchStats();
    refetchGameLog();
    refetchCareer();
    refetchPlayoffs();
    refetchAwards();
    if (tab === 'splits') refetchSplits();
  };

  const equiposEnTemporada = new Set(
    (career ?? []).filter((c) => c.season === activeSeason).map((c) => c.teamId),
  );

  let rows: ListRow[];
  if (tab === 'games') {
    rows = filasDePartidos(gameLog ?? []);
  } else if (tab === 'splits') {
    rows = splits?.total ? [{ kind: 'splitsTable', splits }] : [];
  } else if (tab === 'career') {
    const entries =
      fase === 'playoffs' ? filasPlayoffs(playoffs ?? [], career ?? []) : (career ?? []);
    rows = entries.length > 0 ? [{ kind: 'careerTable', entries }] : [];
  } else if (tab === 'movements') {
    rows = (movimientos ?? []).map((m) => ({ kind: 'movement', movement: m }) as ListRow);
  } else if (tab === 'injuries') {
    rows = (lesiones ?? []).map((i) => ({ kind: 'injury', injury: i }) as ListRow);
  } else {
    rows = etapas.map((e) => ({ kind: 'contract', contract: e }) as ListRow);
  }

  if (isLoading) {
    return (
      <>
        {/* Sin titulo explicito, expo-router escribe el nombre de la ruta
            en la cabecera y se veia "player/[id]" mientras cargaba */}
        <Stack.Screen options={{ title: '' }} />
        <PlayerDetailSkeleton />
      </>
    );
  }

  if (!player) {
    return (
      <>
        <Stack.Screen options={{ title: '' }} />
        <ErrorState
          icon="person-remove-outline"
          title="Jugador no encontrado"
          message="Es posible que este jugador haya sido retirado o que su ID no sea válido."
        />
      </>
    );
  }

  return (
    <>
      {/* Sin título: el nombre ya está en grande en la cabecera */}
      <Stack.Screen
        options={{
          title: '',
          // De un retirado no hay partidos que seguir
          headerRight: isRetired
            ? undefined
            : () => (
                <View style={styles.favorito}>
                  <FavoritePlayerButton playerId={playerId} />
                </View>
              ),
        }}
      />
      <FlatList
        style={styles.container}
        data={rows}
        keyExtractor={(item, index) => {
          if (item.kind === 'section') return `seccion-${item.label}-${index}`;
          if (item.kind === 'game') return item.game.gameId;
          if (item.kind === 'splitsTable') return 'tabla-desglose';
          if (item.kind === 'careerTable') return 'tabla-carrera';
          if (item.kind === 'movement') return item.movement.id;
          if (item.kind === 'injury') return item.injury.id;
          return `${item.contract.startSeason}-${item.contract.teamName}`;
        }}
        contentContainerStyle={[styles.listContent, paddingInferior]}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={handleRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
          />
        }
        ListHeaderComponent={
          <View>
            {/* Cabecera */}
            <View style={styles.header}>
              <PlayerAvatar
                photoUrl={player.photoUrl}
                initials={`${player.firstName[0] ?? ''}${player.lastName[0] ?? ''}`}
                size={88}
              />
              <View style={styles.nameRow}>
                <Text style={styles.playerName}>
                  {player.firstName} {player.lastName}
                </Text>
                {/* Lesionado ahora mismo segun el parte diario */}
                {lesionado && <Ionicons name="medkit" size={18} color={colors.danger} />}
              </View>

              {/* El equipo va bajo el nombre, no como una etiqueta mas:
                  es identidad del jugador, no un dato suelto */}
              {equipoActual && (
                <Pressable
                  onPress={() =>
                    router.push({ pathname: '/team/[id]', params: { id: equipoActual.id } })
                  }
                  style={({ pressed }) => [styles.equipoLinea, pressed && styles.equipoPressed]}
                >
                  <TeamLogo
                    logoUrl={equipoActual.logoUrl}
                    abbreviation={equipoActual.abbreviation}
                    size={18}
                  />
                  <Text style={styles.equipoNombre}>{equipoActual.fullName}</Text>
                </Pressable>
              )}
              {/* Dorsal, posición y draft en una sola línea de texto */}
              <Text style={styles.metaLinea}>
                {[
                  player.jerseyNumber ? `#${player.jerseyNumber}` : null,
                  getPositionName(player.position),
                  isRetired ? 'Retirado' : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                {draft && (
                  <>
                    {' · '}
                    <Text
                      style={styles.metaEnlace}
                      accessibilityRole="link"
                      onPress={() =>
                        router.push({
                          pathname: '/draft',
                          params: { year: String(draft.draftYear) },
                        })
                      }
                    >
                      {draft.overallPick && draft.overallPick > 0
                        ? `${draft.overallPick}ª draft ${draft.draftYear}`
                        : `Draft ${draft.draftYear}`}
                    </Text>
                  </>
                )}
              </Text>

              <FichaDatos jugador={player} />
            </View>

            {/* Botón Comparar. Vale también para retirados: la comparativa
                usa medias de carrera, que sí tenemos de los históricos. */}
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/compare/select-opponent',
                  params: { playerId: player.id },
                })
              }
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.compareButton,
                pressed && styles.compareButtonPressed,
              ]}
            >
              <Text style={styles.compareButtonText}>Comparar con otro jugador</Text>
            </Pressable>

            {/* Palmarés */}
            {awards && awards.length > 0 && <Palmares awards={awards} />}

            <RachasEHitos rachas={rachas} hitos={hitos} />

            {maximos && maximos.length > 0 && (
              <View style={styles.maximosCard}>
                <Text style={styles.maximosTitulo}>
                  {carrera?.firstSeason && carrera.firstSeason >= '2009-10'
                    ? 'Máximos de su carrera'
                    : 'Máximos desde 2009-10'}
                </Text>
                <View style={styles.maximosFila}>
                  {maximos.map((m) => (
                    <MaximoStat key={m.stat} entry={m} />
                  ))}
                </View>
              </View>
            )}

            {/* Medias de toda la carrera. Las de cada temporada estan en
                la pestaña Carrera, que las desglosa una por una.

                Plegado deja a la vista lo que se mira siempre (puntos,
                rebotes, asistencias) y guarda los minutos y los
                porcentajes de tiro para quien los busque. */}
            {carrera && carrera.gamesPlayed > 0 && medias && (
              <Animated.View style={styles.careerCard} layout={LinearTransition.duration(250)}>
                {/* La cabecera pliega y despliega; "Ver más" lo dice con
                    palabras en vez de con una flecha */}
                <Pressable
                  onPress={() => setMediasAbiertas(!mediasAbiertas)}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: mediasAbiertas }}
                  hitSlop={8}
                  style={({ pressed }) => [styles.careerCardHeader, pressed && styles.careerCardPressed]}
                >
                  <View style={styles.careerCardTitulos}>
                    <Text style={styles.seasonTitle}>Medias de su carrera</Text>
                    <Text style={styles.cardSubtitulo}>
                      {medias.seasons} {medias.seasons === 1 ? 'temporada' : 'temporadas'} ·{' '}
                      {miles(medias.gamesPlayed)}{' '}
                      {medias.gamesPlayed === 1 ? 'partido' : 'partidos'}
                    </Text>
                  </View>
                  <Text style={styles.careerToggle}>{mediasAbiertas ? 'Ver menos' : 'Ver más'}</Text>
                </Pressable>

                {hayPlayoffs && (
                  <Selector
                    opciones={FASES}
                    valor={fase}
                    onCambio={setFase}
                    fondo={colors.surfaceLight}
                    style={styles.faseMedias}
                  />
                )}

                <View style={styles.seasonStatsRow}>
                  <SeasonStat label="PTS" value={medias.points} />
                  <SeasonStat label="REB" value={medias.rebounds} />
                  <SeasonStat label="AST" value={medias.assists} />
                  <SeasonStat label="ROB" value={medias.steals} />
                  <SeasonStat label="TAP" value={medias.blocks} />
                </View>

                {mediasAbiertas && (
                  <Animated.View
                    entering={FadeIn.duration(200)}
                    exiting={FadeOut.duration(150)}
                    style={styles.careerSecondRow}
                  >
                    <SeasonStat label="MIN" value={medias.minutes} />
                    <SeasonStat label="TC%" value={porCien(medias.fieldGoalPct)} />
                    <SeasonStat label="T3%" value={porCien(medias.threePointPct)} />
                    <SeasonStat label="TL%" value={porCien(medias.freeThrowPct)} />
                    <SeasonStat label="PÉR" value={medias.turnovers} />
                  </Animated.View>
                )}
              </Animated.View>
            )}

            {/* Pestañas. Un retirado va directo a Carrera. */}
            {tabs.length === 1 ? (
              <Text style={styles.sectionTitle}>Carrera</Text>
            ) : (
              // Cinco pestañas ya no reparten bien el ancho, asi que la
              // fila se desplaza. Dentro de un ScrollView el flex:1 no
              // sirve: cada pestaña se dimensiona por su texto.
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.detailTabsScroll}
                contentContainerStyle={styles.detailTabs}
              >
                {tabs.map((t) => (
                  <DetailTab
                    key={t.valor}
                    label={t.label}
                    active={tab === t.valor}
                    onPress={() => setSelectedTab(t.valor)}
                  />
                ))}
              </ScrollView>
            )}

            {tab === 'games' ? (
              <>
                {/* El selector vive aqui porque solo manda sobre esta
                    pestaña: fuera parecia filtrar toda la ficha */}
                {careerSeasons.length > 0 && (
                  <View style={styles.barraTemporada}>
                    <Pressable
                      onPress={() => setSeasonPickerOpen(true)}
                      accessibilityRole="button"
                      accessibilityHint="Cambia la temporada"
                      style={({ pressed }) => [
                        styles.selectorTemporada,
                        pressed && styles.selectorPressed,
                      ]}
                    >
                      <Text style={styles.selectorTexto}>Temporada {activeSeason}</Text>
                    </Pressable>
                    {gameLog && gameLog.length > 0 && (
                      <Text style={styles.contadorPartidos}>
                        {gameLog.length} {gameLog.length === 1 ? 'partido' : 'partidos'}
                      </Text>
                    )}
                  </View>
                )}

                {gameLog && gameLog.length > 0 ? (
                  <GameLogHeaderRow />
                ) : (
                  <EmptyState
                    icon="calendar-outline"
                    title="Sin partidos cargados"
                    message={`No hay box scores de ${activeSeason ?? 'esta temporada'} en la base de datos. Su carrera y sus medias sí están disponibles.`}
                    compact
                  />
                )}
              </>
            ) : tab === 'splits' ? (
              <>
                <Selector
                  opciones={alcances}
                  valor={alcance}
                  onCambio={setAlcance}
                  style={styles.faseCarrera}
                />
                {alcance === 'temporada' && (
                  <View style={styles.barraTemporada}>
                    <SeasonButton season={activeSeason} onPress={() => setSeasonPickerOpen(true)} />
                  </View>
                )}
                {cargandoSplits ? (
                  <LoadingState message="Cargando desglose..." compact />
                ) : errorSplits ? (
                  <ErrorState
                    title="No se puede cargar el desglose"
                    message="Comprueba tu conexión o inténtalo de nuevo en unos segundos."
                    onRetry={refetchSplits}
                    compact
                  />
                ) : (
                  !splits?.total && (
                    <EmptyState
                      icon="calendar-outline"
                      title="Sin partidos cargados"
                      message={
                        activeSeason && activeSeason < PRIMERA_CON_PARTIDOS
                          ? `El desglose empieza en ${PRIMERA_CON_PARTIDOS}.`
                          : 'No hay partidos de liga regular con los que hacer el desglose.'
                      }
                      compact
                    />
                  )
                )}
              </>
            ) : tab === 'career' ? (
              <>
                {!career || career.length === 0 ? (
                  <EmptyState
                    icon="time-outline"
                    title="Sin histórico"
                    message="Este jugador no tiene temporadas registradas todavía."
                    compact
                  />
                ) : (
                  playoffs && (
                    <Selector
                      opciones={FASES}
                      valor={fase}
                      onCambio={setFase}
                      style={styles.faseCarrera}
                    />
                  )
                )}
                {fase === 'playoffs' && playoffs?.length === 0 && (
                  <EmptyState
                    icon="trophy-outline"
                    title="Sin playoffs"
                    message="No ha jugado ningún partido de playoffs. El play-in no cuenta."
                    compact
                  />
                )}
              </>
            ) : tab === 'movements' ? (
              (!movimientos || movimientos.length === 0) && (
                <EmptyState
                  icon="swap-horizontal-outline"
                  title="Sin movimientos"
                  message="El registro de traspasos y fichajes empieza en julio de 2015."
                  compact
                />
              )
            ) : tab === 'injuries' ? (
              (!lesiones || lesiones.length === 0) && (
                <EmptyState
                  icon="medkit-outline"
                  title="Sin lesiones"
                  message="No consta ninguna lesión activa. Solo se registran las vigentes en el parte diario."
                  compact
                />
              )
            ) : etapas.length > 0 ? (
              <View style={styles.contratoResumen}>
                <Text style={styles.contratoTotal}>{millonesSueldo(totalCarrera)}</Text>
                <Text style={styles.contratoSubtitulo}>
                  Ganado en su carrera · {(sueldos ?? []).length} temporadas
                </Text>
              </View>
            ) : (
              <EmptyState
                icon="document-text-outline"
                title="Sin datos de sueldo"
                message="No hay histórico cargado para este jugador todavía."
                compact
              />
            )}
          </View>
        }
        renderItem={({ item }) => {
          if (item.kind === 'section') return <SeccionPartidos label={item.label} />;
          if (item.kind === 'game') return <GameLogRow entry={item.game} equipos={equiposEnTemporada} />;
          if (item.kind === 'splitsTable') {
            return (
              <>
                <Desglose splits={item.splits} />
                <Text style={styles.notaHuecos}>Solo liga regular.</Text>
              </>
            );
          }
          if (item.kind === 'careerTable') {
            return (
              <>
                <CareerTable entries={item.entries} />
                {/* Las pérdidas son de lo último que se empezó a apuntar */}
                {item.entries.some((e) => e.turnovers === null) && (
                  <Text style={styles.notaHuecos}>El guion es lo que la NBA aún no apuntaba.</Text>
                )}
              </>
            );
          }
          if (item.kind === 'movement') return <MovementRow entry={item.movement} />;
          if (item.kind === 'injury') return <InjuryRow entry={item.injury} />;
          return (
            <EtapaRow etapa={item.contract} onAbrir={() => setEtapaAbierta(item.contract)} />
          );
        }}
      />

      <EtapaModal etapa={etapaAbierta} onCerrar={() => setEtapaAbierta(null)} />

      <SeasonPicker
        visible={seasonPickerOpen}
        seasons={careerSeasons
          .filter((s) => tab !== 'splits' || s >= PRIMERA_CON_PARTIDOS)
          .map((s) => ({ season: s }))}
        selected={activeSeason}
        onSelect={(s) => {
          setPickedSeason(s);
          setSeasonPickerOpen(false);
        }}
        onClose={() => setSeasonPickerOpen(false)}
      />
    </>
  );
}

function Palmares({ awards }: { awards: PlayerAward[] }) {
  const grupos = new Map<string, PlayerAward[]>();
  for (const a of awards) {
    if (!grupos.has(a.award)) grupos.set(a.award, []);
    grupos.get(a.award)!.push(a);
  }

  const orden = ['champion', 'mvp', 'finals_mvp', 'dpoy', 'roy', 'mip', 'sixth_man', 'clutch'];
  const entradas = Array.from(grupos.entries()).sort(
    ([a], [b]) => orden.indexOf(a) - orden.indexOf(b),
  );

  return (
    <View style={styles.palmaresCard}>
      <Text style={styles.palmaresTitle}>Palmarés</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View style={styles.palmaresRow}>
          {entradas.map(([award, lista]) => {
            const primero = lista[0];
            if (!primero) return null;
            const temporadas = lista.map((a) => a.season).sort().reverse();
            const ultima = temporadas[0] ?? primero.season;
            return (
              <View key={award} style={styles.palmaresItem}>
                <View style={styles.palmaresArt}>
                  <Trophy
                    award={primero.award}
                    season={ultima}
                    seasons={temporadas}
                    size={48}
                  />
                  {lista.length > 1 && (
                    <View style={styles.palmaresBadge}>
                      <Text style={styles.palmaresBadgeText}>{lista.length}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.palmaresLabel} numberOfLines={2}>
                  {awardLabel(primero.award)}
                </Text>
                <Text style={styles.palmaresSeasons} numberOfLines={3}>
                  {temporadas.join(', ')}
                </Text>
              </View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

function MovementRow({ entry }: { entry: PlayerMovement }) {
  const abrible = !!entry.dealId && entry.type === 'Trade';
  const { desde, hasta } = sentidoMovimiento(entry.type, entry.toTeam, entry.fromTeam);

  return (
    <Pressable
      disabled={!abrible}
      onPress={() =>
        entry.dealId && router.push({ pathname: '/deal/[id]', params: { id: entry.dealId } })
      }
      style={({ pressed }) => [styles.movementRow, pressed && abrible && styles.movementRowPressed]}
    >
      <View style={styles.movementTop}>
        <Text style={styles.movementDate}>{formatDateDMY(entry.date)}</Text>
        <View
          style={[
            styles.movementBadge,
            entry.type === 'Trade' && styles.movementBadgeTrade,
          ]}
        >
          <Text style={styles.movementBadgeText}>{tipoMovimiento(entry.type, entry.description)}</Text>
        </View>
      </View>

      <View style={styles.movementTeams}>
        {desde && (
          <View style={styles.movementTeam}>
            <TeamLogo logoUrl={desde.logoUrl} abbreviation={desde.abbreviation} size={24} />
            <Text style={styles.movementTeamText}>{desde.abbreviation}</Text>
          </View>
        )}

        {/* La flecha solo tiene sentido con origen y destino: una firma
            como agente libre es solo el equipo nuevo */}
        {desde && hasta && <Ionicons name="arrow-forward" size={16} color={colors.textMuted} />}

        {hasta && (
          <View style={styles.movementTeam}>
            <TeamLogo logoUrl={hasta.logoUrl} abbreviation={hasta.abbreviation} size={24} />
            <Text style={styles.movementTeamText}>{hasta.abbreviation}</Text>
          </View>
        )}

      </View>
    </Pressable>
  );
}

function InjuryRow({ entry }: { entry: PlayerInjury }) {
  return (
    <View style={styles.injuryRow}>
      <View style={styles.injuryTop}>
        <Ionicons name="medkit" size={16} color={colors.danger} />
        <Text style={styles.injuryTitle}>{tituloLesion(entry.injuryType, entry.side)}</Text>
        {entry.status && (
          <View style={[styles.injuryBadge, entry.isCurrent && styles.injuryBadgeCurrent]}>
            <Text style={styles.injuryBadgeText}>{estadoLesion(entry.status)}</Text>
          </View>
        )}
      </View>

      <View style={styles.injuryDates}>
        {entry.reportedAt && (
          <Text style={styles.injuryDate}>Desde {formatDateDMY(entry.reportedAt)}</Text>
        )}
        {entry.returnDate && (
          <Text style={styles.injuryDate}>Vuelta prevista {formatDateDMY(entry.returnDate)}</Text>
        )}
      </View>

      {entry.longComment && (
        <>
          <Text style={styles.injuryFuente}>Parte de ESPN, en inglés</Text>
          <Text style={styles.injuryComment}>{entry.longComment}</Text>
        </>
      )}
    </View>
  );
}

/**
 * Datos de la persona, no del jugador: altura, peso, edad y procedencia.
 *
 * Van en su propia fila y no como etiquetas junto al dorsal porque no son
 * lo mismo: el dorsal o la posicion identifican al jugador en la pista, y
 * esto es curiosidad de ficha.
 */
function FichaDatos({ jugador }: { jugador: Player }) {
  const edad = jugador.birthDate
    ? Math.floor((Date.now() - jugador.birthDate.getTime()) / 31_557_600_000)
    : undefined;

  const datos: { etiqueta: string; valor: string }[] = [];
  if (jugador.heightCm) datos.push({ etiqueta: 'Altura', valor: `${jugador.heightCm} cm` });
  if (jugador.weightKg) datos.push({ etiqueta: 'Peso', valor: `${jugador.weightKg} kg` });
  if (edad) datos.push({ etiqueta: 'Edad', valor: `${edad} años` });
  if (jugador.experience !== undefined) {
    datos.push({
      etiqueta: 'Experiencia',
      valor: jugador.experience === 0 ? 'Novato' : `${jugador.experience} temp.`,
    });
  }

  if (datos.length === 0) return null;

  return (
    <View style={styles.datosFila}>
      {datos.map((d) => (
        <View key={d.etiqueta} style={styles.dato}>
          <Text style={styles.datoValor}>{d.valor}</Text>
          <Text style={styles.datoEtiqueta}>{d.etiqueta}</Text>
        </View>
      ))}
    </View>
  );
}

/** Sueldos en millones: "58,5 M". */
function millonesSueldo(valor: number): string {
  return `${(valor / 1_000_000).toFixed(1).replace('.', ',')} M`;
}

/**
 * Una etapa en un equipo: "2018 - 2024 · DAL · 109,6 M".
 *
 * El rango va en años sueltos y no en temporadas completas porque asi se
 * lee de un vistazo; el detalle temporada a temporada esta al pulsar.
 */
function EtapaRow({ etapa, onAbrir }: { etapa: SalaryStint; onAbrir: () => void }) {
  const desde = etapa.startSeason.slice(0, 4);
  // El fin de "2028-29" es 2029, no 2028
  const hasta = String(Number(etapa.endSeason.slice(0, 4)) + 1);
  const porJugar = etapa.seasons.some((t) => t.future);

  return (
    <Pressable
      onPress={onAbrir}
      style={({ pressed }) => [styles.etapaFila, pressed && styles.etapaPressed]}
    >
      <TeamLogo
        logoUrl={etapa.teamLogoUrl}
        abbreviation={etapa.teamAbbreviation ?? '?'}
        size={30}
      />

      <View style={styles.etapaInfo}>
        <Text style={styles.etapaRango}>
          {desde} – {hasta}
        </Text>
        <Text style={styles.etapaEquipo} numberOfLines={1}>
          {etapa.teamName}
        </Text>
      </View>

      <View style={styles.etapaDinero}>
        <Text style={styles.etapaTotal}>{millonesSueldo(etapa.total)}</Text>
        <Text style={styles.etapaTemporadas}>
          {etapa.seasons.length} {etapa.seasons.length === 1 ? 'temp.' : 'temps.'}
          {porJugar ? ' · en vigor' : ''}
        </Text>
      </View>

    </Pressable>
  );
}

/** Detalle de una etapa, temporada a temporada. */
function EtapaModal({ etapa, onCerrar }: { etapa: SalaryStint | null; onCerrar: () => void }) {
  if (!etapa) return null;
  const maximo = Math.max(...etapa.seasons.map((t) => t.salary), 1);

  return (
    <Modal visible animationType="slide" transparent onRequestClose={onCerrar}>
      <Pressable style={styles.etapaBackdrop} onPress={onCerrar}>
        <Pressable style={styles.etapaSheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.etapaHandle} />

          <View style={styles.etapaModalCabecera}>
            <TeamLogo
              logoUrl={etapa.teamLogoUrl}
              abbreviation={etapa.teamAbbreviation ?? '?'}
              size={30}
            />
            <View style={{ flex: 1 }}>
              <Text style={styles.etapaModalTitulo}>{etapa.teamName}</Text>
              <Text style={styles.etapaModalRango}>
                {etapa.startSeason} – {etapa.endSeason} · {millonesSueldo(etapa.total)}
              </Text>
            </View>
            <Pressable onPress={onCerrar} hitSlop={10}>
              <Ionicons name="close" size={24} color={colors.textSecondary} />
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.etapaLista}>
            {etapa.seasons.map((t) => (
              <View key={`${t.season}-${t.teamName}`} style={styles.etapaTemporadaFila}>
                <Text style={styles.etapaTemporadaNombre} numberOfLines={1}>
                  {t.season}
                </Text>
                <View style={styles.etapaTemporadaBarra}>
                  <View
                    style={[
                      styles.etapaTemporadaRelleno,
                      { width: `${(t.salary / maximo) * 100}%` },
                      // Lo aun no jugado se distingue: es compromiso, no
                      // dinero ya cobrado
                      t.future && styles.etapaTemporadaFuturo,
                    ]}
                  />
                </View>
                <Text style={styles.etapaTemporadaImporte}>{millonesSueldo(t.salary)}</Text>
              </View>
            ))}
            {etapa.seasons.some((t) => t.future) && (
              <Text style={styles.etapaNota}>
                Las barras huecas son temporadas contratadas que aún no se han jugado.
              </Text>
            )}
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function DetailTab({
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
      style={({ pressed }) => [styles.detailTab, pressed && !active && styles.detailTabPressed]}
    >
      <Text style={[styles.detailTabText, active && styles.detailTabTextActive]} numberOfLines={1}>
        {label}
      </Text>
      <View style={[styles.detailTabLinea, active && styles.detailTabLineaActiva]} />
    </Pressable>
  );
}

const COLUMNAS_CARRERA = [
  { clave: 'gamesPlayed', etiqueta: 'PJ', ancho: 34 },
  { clave: 'minutes', etiqueta: 'MIN', ancho: 44 },
  { clave: 'points', etiqueta: 'PTS', ancho: 44 },
  { clave: 'rebounds', etiqueta: 'REB', ancho: 44 },
  { clave: 'assists', etiqueta: 'AST', ancho: 44 },
  { clave: 'steals', etiqueta: 'ROB', ancho: 44 },
  { clave: 'blocks', etiqueta: 'TAP', ancho: 44 },
  { clave: 'turnovers', etiqueta: 'PÉR', ancho: 44 },
  { clave: 'fieldGoalPct', etiqueta: 'TC%', ancho: 48 },
  { clave: 'threePointPct', etiqueta: 'T3%', ancho: 48 },
  { clave: 'freeThrowPct', etiqueta: 'TL%', ancho: 48 },
] as const;

function celdaCarrera(entry: PlayerCareerEntry, clave: (typeof COLUMNAS_CARRERA)[number]['clave']) {
  if (clave === 'gamesPlayed') return stat(entry.gamesPlayed, 0);
  if (clave === 'fieldGoalPct' || clave === 'threePointPct' || clave === 'freeThrowPct') {
    return pct(entry[clave]);
  }
  return stat(entry[clave]);
}

function CareerTable({ entries }: { entries: PlayerCareerEntry[] }) {
  const irAlEquipo = (teamId: string) =>
    router.push({ pathname: '/team/[id]', params: { id: teamId } });

  return (
    <View style={styles.careerTable}>
      <View style={styles.careerFijo}>
        <View style={styles.careerHeader}>
          <Text style={[styles.careerHeaderText, styles.colSeason]}>TEMP.</Text>
          <Text style={[styles.careerHeaderText, styles.colCareerTeam]}>EQUIPO</Text>
        </View>

        {entries.map((entry) => (
          <Pressable
            key={`${entry.season}-${entry.teamId}`}
            onPress={() => irAlEquipo(entry.teamId)}
            // Un equipo que ya no existe no tiene página
            disabled={!entry.teamId}
            style={({ pressed }) => [styles.careerRow, pressed && styles.careerRowPressed]}
          >
            <Text style={[styles.careerSeason, styles.colSeason]}>{entry.season}</Text>
            <View style={[styles.colCareerTeam, styles.careerTeamCell]}>
              <TeamLogo
                logoUrl={entry.teamLogoUrl}
                abbreviation={entry.teamAbbreviation}
                size={20}
              />
              <Text style={styles.careerTeamText} numberOfLines={1}>
                {entry.teamAbbreviation}
              </Text>
              {entry.wonChampionship && (
                <Trophy award="champion" season={entry.season} size={16} />
              )}
            </View>
          </Pressable>
        ))}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        <View>
          <View style={styles.careerHeader}>
            {COLUMNAS_CARRERA.map((c) => (
              <Text
                key={c.clave}
                style={[styles.careerHeaderText, styles.careerCelda, { width: c.ancho }]}
              >
                {c.etiqueta}
              </Text>
            ))}
          </View>

          {entries.map((entry) => (
            <Pressable
              key={`${entry.season}-${entry.teamId}`}
              onPress={() => irAlEquipo(entry.teamId)}
              disabled={!entry.teamId}
              style={({ pressed }) => [styles.careerRow, pressed && styles.careerRowPressed]}
            >
              {COLUMNAS_CARRERA.map((c) => (
                <Text
                  key={c.clave}
                  style={[styles.careerStat, styles.careerCelda, { width: c.ancho }]}
                >
                  {celdaCarrera(entry, c.clave)}
                </Text>
              ))}
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

function SeasonStat({ label, value }: { label: string; value: number | null }) {
  return (
    <View style={styles.seasonStat}>
      <Text style={styles.seasonStatValue}>{stat(value)}</Text>
      <Text style={styles.seasonStatLabel}>{label}</Text>
    </View>
  );
}

function TeamChip({ abbr, logo }: { abbr: string; logo?: string }) {
  return (
    <View style={styles.gameLogTeam}>
      {logo && (
        <Image
          source={{ uri: logo }}
          style={styles.gameLogLogo}
          contentFit="contain"
          transition={150}
        />
      )}
      <Text style={styles.gameLogTeamText} numberOfLines={1}>
        {abbr}
      </Text>
    </View>
  );
}

const ETIQUETA_MAXIMO: Record<CareerHigh['stat'], string> = {
  points: 'PTS',
  rebounds: 'REB',
  assists: 'AST',
  steals: 'ROB',
  blocks: 'TAP',
};

function MaximoStat({ entry }: { entry: CareerHigh }) {
  return (
    <Pressable
      disabled={!entry.gameId}
      onPress={() =>
        entry.gameId && router.push({ pathname: '/game/[id]', params: { id: entry.gameId } })
      }
      style={({ pressed }) => [styles.maximoStat, pressed && entry.gameId && styles.maximoPressed]}
    >
      <Text style={styles.maximoValor}>{entry.value}</Text>
      <Text style={styles.maximoEtiqueta}>{ETIQUETA_MAXIMO[entry.stat]}</Text>
      {entry.opponentAbbreviation && (
        <Text style={styles.maximoRival} numberOfLines={1}>
          {entry.opponentAbbreviation}
        </Text>
      )}
      {entry.date && (
        <Text style={styles.maximoFecha} numberOfLines={1}>
          {formatDayMonth(entry.date)}/{String(entry.date.getFullYear()).slice(2)}
        </Text>
      )}
    </Pressable>
  );
}

function SeccionPartidos({ label }: { label: string }) {
  return (
    <View style={styles.seccionPartidos}>
      <Text style={styles.seccionPartidosTexto}>{label}</Text>
    </View>
  );
}

function GameLogHeaderRow() {
  return (
    <View style={styles.gameLogHeader}>
      <Text style={[styles.gameLogHeaderText, styles.colGameDate]}>Fecha</Text>
      <Text style={[styles.gameLogHeaderText, styles.colGameMatch]}>Rival</Text>
      <Text style={[styles.gameLogHeaderText, styles.colGameResult]}>Resultado</Text>
      <Text style={[styles.gameLogHeaderText, styles.colGameMin]}>MIN</Text>
      <Text style={[styles.gameLogHeaderText, styles.colGameStat]}>PTS</Text>
      <Text style={[styles.gameLogHeaderText, styles.colGameStat]}>REB</Text>
      <Text style={[styles.gameLogHeaderText, styles.colGameStat]}>AST</Text>
    </View>
  );
}

function GameLogRow({
  entry,
  equipos,
}: {
  entry: PlayerGameLogEntry;
  equipos: Set<string>;
}) {
  const game = entry.game;
  const jugo = entry.minutes > 0;

  const esLocal = game
    ? equipos.has(game.homeTeamId) && !equipos.has(game.awayTeamId)
      ? true
      : equipos.has(game.awayTeamId) && !equipos.has(game.homeTeamId)
        ? false
        : entry.isHome
    : entry.isHome;

  const local = game
    ? { abbr: game.homeTeamAbbr, logo: game.homeTeamLogo }
    : { abbr: '', logo: undefined };
  const visitante = game
    ? { abbr: game.awayTeamAbbr, logo: game.awayTeamLogo }
    : { abbr: '', logo: undefined };
  const primero = esLocal === false ? visitante : local;
  const segundo = esLocal === false ? local : visitante;
  // El equipo del jugador ya se sabe: la fila solo nombra al rival
  const rival = esLocal === false ? local : visitante;

  const propios = game ? (esLocal === false ? game.scoreAway : game.scoreHome) : 0;
  const ajenos = game ? (esLocal === false ? game.scoreHome : game.scoreAway) : 0;
  const gano = entry.winLoss ? entry.winLoss === 'W' : game ? propios > ajenos : false;
  const marcador = game && esLocal !== undefined ? `${propios}-${ajenos}` : null;
  const hayResultado = !!game && esLocal !== undefined;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/game/[id]', params: { id: entry.gameId } })}
      style={({ pressed }) => [
        styles.gameLogRow,
        pressed && styles.gameLogRowPressed,
        !jugo && styles.gameLogRowDnp,
      ]}
    >
      <Text style={[styles.gameLogDate, styles.colGameDate]} numberOfLines={1}>
        {entry.gameDate ? formatDayMonth(entry.gameDate) : '--'}
      </Text>

      <View style={[styles.colGameMatch, styles.gameLogMatchCell]}>
        {game && esLocal !== undefined ? (
          <>
            {/* Casa o avión: dónde se juega */}
            <Ionicons
              name={esLocal ? 'home' : 'airplane'}
              size={14}
              color={colors.textMuted}
              style={styles.gameLogDonde}
              accessibilityLabel={esLocal ? 'En casa' : 'Fuera'}
            />
            <TeamChip abbr={rival.abbr} logo={rival.logo} />
          </>
        ) : game ? (
          // Sin saber de qué lado jugaba, se nombran los dos
          <>
            <TeamChip abbr={primero.abbr} logo={primero.logo} />
            <Text style={styles.gameLogVs}>vs</Text>
            <TeamChip abbr={segundo.abbr} logo={segundo.logo} />
          </>
        ) : (
          <Text style={styles.gameLogTeamText} numberOfLines={1}>
            {entry.opponentAbbreviation ?? '--'}
          </Text>
        )}
      </View>

      <View style={[styles.colGameResult, styles.gameLogResultCell]}>
        {hayResultado && (
          <>
            <Text style={[styles.gameLogLetra, gano ? styles.gameLogWin : styles.gameLogLoss]}>
              {gano ? 'V' : 'D'}
            </Text>
            <Text style={styles.gameLogResult}>{marcador}</Text>
          </>
        )}
      </View>

      {jugo ? (
        <>
          <Text style={[styles.gameLogStat, styles.colGameMin]}>{formatMinutosFila(entry)}</Text>
          <Text style={[styles.gameLogStat, styles.gameLogPoints, styles.colGameStat]}>
            {entry.points}
          </Text>
          <Text style={[styles.gameLogStat, styles.colGameStat]}>{entry.rebounds}</Text>
          <Text style={[styles.gameLogStat, styles.colGameStat]}>{entry.assists}</Text>
        </>
      ) : (
        <Text style={styles.gameLogDnp}>no jugó</Text>
      )}
    </Pressable>
  );
}

const ALTO_CABECERA_CARRERA = 32;
const ALTO_FILA_CARRERA = 40;

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  listContent: { padding: spacing.md },

  // Cabecera del jugador
  header: {
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  equipoLinea: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  equipoPressed: { opacity: 0.6 },
  equipoNombre: {
    color: colors.textSecondary,
    fontSize: fontSize.md,
    fontFamily: fontFamily.semibold,
  },

  etapaFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  etapaPressed: { backgroundColor: colors.surface },
  etapaInfo: { flex: 1 },
  etapaRango: {
    color: colors.text,
    fontSize: fontSize.md,
    fontFamily: fontFamily.bold,
  },
  etapaEquipo: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.regular,
    marginTop: 1,
  },
  etapaDinero: { alignItems: 'flex-end' },
  etapaTotal: {
    color: colors.text,
    fontSize: fontSize.md,
    fontFamily: fontFamily.bold,
  },
  etapaTemporadas: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.regular,
    marginTop: 1,
  },

  etapaBackdrop: {
    flex: 1,
    backgroundColor: colors.scrim,
    justifyContent: 'flex-end',
  },
  etapaSheet: {
    maxHeight: '80%',
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    paddingTop: spacing.sm,
    paddingBottom: spacing.xl,
  },
  etapaHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.borderStrong,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  etapaModalCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  etapaModalTitulo: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontFamily: fontFamily.bold,
  },
  etapaModalRango: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
    marginTop: 1,
  },
  etapaLista: { padding: spacing.md },
  etapaTemporadaFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  etapaTemporadaNombre: {
    width: 76,
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.semibold,
  },
  etapaTemporadaBarra: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceLight,
    overflow: 'hidden',
  },
  etapaTemporadaRelleno: {
    height: '100%',
    borderRadius: 3,
    backgroundColor: colors.primary,
  },
  // Contratado pero sin jugar: hueco en lugar de macizo
  etapaTemporadaFuturo: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: colors.primary,
  },
  etapaTemporadaImporte: {
    width: 64,
    textAlign: 'right',
    color: colors.text,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.bold,
  },
  etapaNota: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.regular,
    fontStyle: 'italic',
    marginTop: spacing.md,
    textAlign: 'center',
  },

  contratoResumen: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    marginBottom: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
  },
  contratoTotal: {
    color: colors.text,
    fontSize: 28,
    fontFamily: fontFamily.bold,
  },
  contratoSubtitulo: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
    marginTop: 2,
  },
  contratoFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  contratoTemporada: {
    width: 62,
    color: colors.text,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.semibold,
  },
  contratoEquipo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    width: 58,
  },
  contratoEquipoTexto: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
  },
  contratoBarra: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceLight,
    overflow: 'hidden',
  },
  contratoBarraRelleno: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 3,
  },
  contratoImporte: {
    width: 64,
    textAlign: 'right',
    color: colors.text,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.bold,
  },

  barraTemporada: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  selectorTemporada: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  selectorPressed: { backgroundColor: colors.surfaceLight },
  selectorTexto: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.semibold,
  },
  contadorPartidos: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
  },

  datosFila: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: spacing.lg,
    marginTop: spacing.md,
  },
  dato: { alignItems: 'center' },
  datoValor: {
    color: colors.text,
    fontSize: fontSize.md,
    fontFamily: fontFamily.bold,
  },
  datoEtiqueta: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
    marginTop: 1,
  },

  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  seccionPartidos: {
    paddingTop: spacing.lg,
    paddingBottom: spacing.sm,
  },
  seccionPartidosTexto: {
    color: colors.textSecondary,
    fontSize: 14,
    fontFamily: fontFamily.semibold,
  },
  // Las columnas fijas suman 233dp más 24 de huecos: en un móvil de 360dp
  // (336 útiles) quedan 79 para el rival, y su contenido ocupa unos 74
  gameLogHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  gameLogHeaderText: {
    color: colors.textMuted,
    fontSize: 11,
    fontFamily: fontFamily.medium,
  },
  gameLogHeaderCentrado: { textAlign: 'center' },
  gameLogRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  gameLogRowPressed: { backgroundColor: colors.surface },
  gameLogRowDnp: { opacity: 0.45 },

  // "26/11" a 13 mide unos 38: el resto separa la fecha del avión. "Fecha"
  // en la cabecera cabe sin partirse (con 32 se partía en "Fech/a")
  colGameDate: { width: 42 },
  // minWidth 0 y overflow hidden: si un día no cabe, se recorta el rival
  // en lugar de pintarse encima del resultado
  colGameMatch: { flex: 1, minWidth: 0, overflow: 'hidden' },
  // "D 128-119" mide unos 71 y "34:47" unos 39; "REB" en la cabecera, 24
  colGameResult: { width: 74 },
  colGameMin: { width: 42, textAlign: 'center' },
  colGameStat: { width: 25, textAlign: 'center' },

  gameLogDate: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.medium,
    fontVariant: ['tabular-nums'],
  },
  gameLogMatchCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  gameLogResultCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  gameLogLetra: {
    width: 10,
    fontSize: 13,
    fontFamily: fontFamily.bold,
  },
  gameLogTeam: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    flexShrink: 1,
  },
  gameLogLogo: { width: 20, height: 20 },
  gameLogTeamText: {
    flexShrink: 1,
    color: colors.text,
    fontSize: 14,
    fontFamily: fontFamily.semibold,
  },
  gameLogDonde: {
    width: 14,
    textAlign: 'center',
  },
  gameLogVs: {
    width: 18,
    color: colors.textMuted,
    fontSize: 13,
    fontFamily: fontFamily.regular,
  },
  gameLogResult: {
    color: colors.textSecondary,
    fontSize: 13,
    fontFamily: fontFamily.regular,
    fontVariant: ['tabular-nums'],
  },
  gameLogWin: { color: colors.success },
  gameLogLoss: { color: colors.danger },
  gameLogStat: {
    color: colors.textSecondary,
    fontSize: 14,
    fontFamily: fontFamily.medium,
    fontVariant: ['tabular-nums'],
  },
  gameLogPoints: { color: colors.text, fontFamily: fontFamily.bold },
  gameLogDnp: {
    flex: 1,
    textAlign: 'right',
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.regular,
    fontStyle: 'italic',
  },

  movementRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  movementRowPressed: { backgroundColor: colors.surface },
  movementTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.sm,
  },
  movementDate: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
  },
  movementBadge: {},
  movementBadgeTrade: {},
  movementBadgeText: {
    color: colors.textSecondary,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
  },
  movementTeams: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  movementTeam: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  movementTeamText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.semibold,
  },
  movementSinOrigen: {
    color: colors.textMuted,
    fontSize: fontSize.md,
    width: 32,
    textAlign: 'center',
  },
  movementChevron: { marginLeft: 'auto' },

  injuryRow: {
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  injuryTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  injuryTitle: {
    flex: 1,
    color: colors.text,
    fontSize: fontSize.md,
    fontFamily: fontFamily.semibold,
  },
  injuryBadge: {},
  injuryBadgeCurrent: {},
  injuryBadgeText: {
    color: colors.textSecondary,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
  },
  injuryDates: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  injuryDate: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.regular,
  },
  injuryFuente: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
    marginTop: spacing.sm,
  },
  injuryComment: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.regular,
    lineHeight: 19,
    marginTop: spacing.sm,
  },

  playerName: {
    color: colors.text,
    fontSize: 24,
    fontFamily: fontFamily.bold,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  metaLinea: {
    color: colors.textSecondary,
    fontSize: 14,
    fontFamily: fontFamily.regular,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  metaEnlace: {
    color: colors.primary,
    fontFamily: fontFamily.medium,
  },
  metaBadge: {
    backgroundColor: colors.surfaceLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
  },
  metaBadgeText: {
    color: colors.text,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
  },

  // Botón Comparar
  compareButton: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
    marginBottom: spacing.sm,
  },
  compareButtonPressed: {
    backgroundColor: colors.surfaceLight,
  },
  compareButtonText: {
    color: colors.text,
    fontSize: fontSize.md,
    fontFamily: fontFamily.semibold,
  },
  vsIcon: {
    backgroundColor: colors.primary,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vsIconText: {
    color: colors.background,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.bold,
    letterSpacing: 0.5,
  },

  // Medias de temporada
  favorito: { marginRight: spacing.sm },
  maximosCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.md,
  },
  maximosTitulo: {
    color: colors.text,
    fontSize: 15,
    fontFamily: fontFamily.semibold,
    marginBottom: spacing.md,
  },
  maximosFila: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  maximoStat: { alignItems: 'center', flex: 1 },
  maximoPressed: { opacity: 0.6 },
  maximoValor: {
    color: colors.text,
    fontSize: fontSize.xl,
    fontFamily: fontFamily.bold,
  },
  maximoEtiqueta: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
  },
  maximoRival: {
    color: colors.textSecondary,
    fontSize: 10,
    fontFamily: fontFamily.semibold,
    marginTop: 3,
  },
  maximoFecha: {
    color: colors.textMuted,
    fontSize: 10,
    fontFamily: fontFamily.regular,
  },
  careerCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginTop: spacing.md,
  },
  cardSubtitulo: {
    color: colors.textMuted,
    fontSize: 13,
    fontFamily: fontFamily.regular,
    marginTop: 2,
    marginBottom: spacing.md,
  },
  careerCardHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  careerCardTitulos: { flex: 1 },
  careerToggle: {
    color: colors.primary,
    fontSize: 13,
    fontFamily: fontFamily.medium,
    paddingTop: 2,
  },
  careerCardPressed: {
    opacity: 0.7,
  },
  faseMedias: { marginBottom: spacing.lg },
  faseCarrera: { marginBottom: spacing.md },
  careerSecondRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
  },
  seasonTitle: {
    color: colors.text,
    fontSize: 15,
    fontFamily: fontFamily.semibold,
  },
  seasonStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  seasonStat: { alignItems: 'center', flex: 1 },
  seasonStatValue: {
    color: colors.text,
    fontSize: 19,
    fontFamily: fontFamily.bold,
    fontVariant: ['tabular-nums'],
  },
  seasonStatLabel: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.medium,
    marginTop: 2,
  },

  // Historial
  sectionTitle: {
    color: colors.text,
    fontSize: fontSize.lg,
    fontFamily: fontFamily.bold,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
  },

  // Tarjeta de partido en el historial
  metaBadgeRetired: {
    borderColor: colors.borderStrong,
  },
  // Lleva escudo dentro, asi que necesita disponerse en fila
  metaBadgeEquipo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  metaBadgeDraft: {
    borderColor: colors.primary,
  },
  metaBadgePressed: {
    backgroundColor: colors.surfaceLight,
  },

  seasonRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: spacing.md,
  },

  palmaresCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    marginTop: spacing.md,
  },
  palmaresTitle: {
    color: colors.text,
    fontSize: 15,
    fontFamily: fontFamily.semibold,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.sm,
  },
  palmaresRow: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
  },
  palmaresItem: {
    width: 86,
    alignItems: 'center',
  },
  palmaresArt: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  palmaresBadge: {
    position: 'absolute',
    right: -6,
    bottom: -2,
    minWidth: 20,
    height: 20,
    paddingHorizontal: 5,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  palmaresBadgeText: {
    color: colors.background,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.bold,
  },
  palmaresLabel: {
    color: colors.text,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  palmaresSeasons: {
    color: colors.textMuted,
    fontSize: 10,
    fontFamily: fontFamily.regular,
    textAlign: 'center',
    marginTop: 2,
  },

  detailTabsScroll: {
    flexGrow: 0,
    flexShrink: 0,
    marginTop: spacing.lg,
    marginBottom: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  detailTabs: {
    flexDirection: 'row',
  },
  detailTab: {
    minHeight: 48,
    paddingTop: spacing.md,
    paddingHorizontal: spacing.md,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailTabPressed: { backgroundColor: colors.surface },
  detailTabText: {
    color: colors.textMuted,
    fontSize: 15,
    fontFamily: fontFamily.semibold,
  },
  detailTabTextActive: {
    color: colors.text,
  },
  detailTabLinea: {
    height: 3,
    alignSelf: 'stretch',
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: 'rgba(0,0,0,0)',
  },
  detailTabLineaActiva: { backgroundColor: colors.primary },

  careerTable: {
    flexDirection: 'row',
  },
  notaHuecos: {
    marginTop: spacing.md,
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.regular,
  },
  careerFijo: {
    borderRightWidth: 1,
    borderRightColor: colors.border,
    paddingRight: spacing.xs,
    marginRight: spacing.xs,
  },
  careerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ALTO_CABECERA_CARRERA,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  careerCelda: {
    textAlign: 'center',
  },
  careerHeaderText: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.bold,
    letterSpacing: 0.5,
  },
  careerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    height: ALTO_FILA_CARRERA,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  careerRowPressed: {
    backgroundColor: colors.surface,
  },
  colSeason: {
    width: 52,
  },
  colCareerTeam: {
    width: 86,
  },
  careerSeason: {
    color: colors.textSecondary,
    fontSize: fontSize.xs,
    fontFamily: fontFamily.semibold,
  },
  careerTeamCell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  careerTeamText: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.semibold,
  },
  careerStat: {
    color: colors.text,
    fontSize: fontSize.sm,
    fontFamily: fontFamily.semibold,
  },
});
