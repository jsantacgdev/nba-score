import { useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { TeamLogo } from '@/components/ui/TeamLogo';
import { Trophy } from '@/components/ui/Trophy';
import { SeasonButton, SeasonPicker } from '@/components/ui/SeasonPicker';
import { PlayerAvatar } from '@/components/ui/PlayerAvatar';
import { FavoriteTeamButton } from '@/components/ui/FavoriteButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { CompactGameRow } from '@/components/game/CompactGameRow';
import { useTeamMovements } from '@/hooks/useMovements';
import { useTeamSalary } from '@/hooks/useTeamSalary';
import { SalaryRulesModal } from '@/components/team/SalaryRulesModal';
import type { TeamSalary, TeamSalaryPlayer } from '@/types/domain';
import { Ionicons } from '@expo/vector-icons';
import { formatDateDMY } from '@/lib/format';
import type { TeamMovement } from '@/types/domain';
import {
  useTeam,
  useTeamPalmares,
  useTeamSeasonRoster,
  useTeamInjuries,
  useTeamSeasons,
} from '@/hooks/useTeamRoster';
import { useTeamGames } from '@/hooks/useTeamGames';
import { getPositionName } from '@/constants/positions';
import { tipoMovimiento } from '@/constants/movements';
import { esBaja, estadoLesion, tituloLesion } from '@/constants/injuries';
import { usePaddingInferior } from '@/hooks/useBottomInset';
import { colors, fontFamily, radius, spacing, type } from '@/constants/theme';
import { SectionHeader } from '@/components/ui/SectionHeader';
import type {
  Game,
  PlayerInjury,
  Team,
  TeamSeason,
  TeamSeasonPlayer,
  TeamTitle,
} from '@/types/domain';

type Tab = 'roster' | 'games' | 'movements' | 'salary';

export default function TeamDetailScreen() {
  const paddingInferior = usePaddingInferior();
  const { id, season } = useLocalSearchParams<{ id: string; season?: string }>();
  const teamId = id ?? '';
  const [activeTab, setActiveTab] = useState<Tab>('roster');
  const { data: movimientos, isLoading: movimientosLoading } = useTeamMovements(teamId);
  const [pickedSeason, setPickedSeason] = useState<string | null>(null);
  const [seasonPickerOpen, setSeasonPickerOpen] = useState(false);
  const [reglasAbiertas, setReglasAbiertas] = useState(false);

  const { data: team, refetch: refetchTeam } = useTeam(teamId);
  const { data: teamSeasons } = useTeamSeasons(teamId);
  const { data: palmares } = useTeamPalmares(teamId);

  const activeSeason =
    pickedSeason ?? (season && season.length > 0 ? season : teamSeasons?.[0]?.season);

  const esTemporadaVigente = !!activeSeason && activeSeason === teamSeasons?.[0]?.season;
  const { data: lesionados } = useTeamInjuries(teamId, esTemporadaVigente);
  const { data: salarial, isLoading: salarialLoading } = useTeamSalary(teamId, activeSeason);

  const {
    data: seasonRoster,
    isLoading: rosterLoading,
    error: rosterError,
    refetch: refetchRoster,
    isRefetching: refetchingRoster,
  } = useTeamSeasonRoster(teamId, activeSeason, esTemporadaVigente);
  const {
    data: games,
    isLoading: gamesLoading,
    refetch: refetchGames,
    isRefetching: refetchingGames,
  } = useTeamGames(teamId, activeSeason);

  const isRefetching = refetchingRoster || refetchingGames;

  const handleRefresh = () => {
    refetchTeam();
    refetchRoster();
    refetchGames();
  };

  if (rosterLoading) {
    return <LoadingState message="Cargando plantilla..." />;
  }

  if (rosterError) {
    return <ErrorState title="No se puede cargar la plantilla" onRetry={refetchRoster} />;
  }

  const rosterRows: TeamSeasonPlayer[] = seasonRoster ?? [];

  // Separar partidos en futuros y pasados
  const now = new Date();
  const upcomingGames = (games ?? [])
    .filter((g) => g.startsAt >= now || g.status === 'live')
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
  const pastGames = (games ?? [])
    .filter((g) => g.startsAt < now && g.status !== 'live')
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime());

  return (
    <>
      {/* Sin título: el nombre ya va en grande en la cabecera */}
      <Stack.Screen options={{ title: '' }} />

      {activeTab === 'roster' ? (
        <FlatList
          style={styles.container}
          data={rosterRows}
          keyExtractor={(p) => p.playerId}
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
              <TeamHeader
                team={team}
                season={activeSeason}
                seasons={teamSeasons}
                onOpenPicker={() => setSeasonPickerOpen(true)}
              />
              <TeamPalmares titles={palmares} />
              <TabSwitcher activeTab={activeTab} onChange={setActiveTab} />
              {rosterRows.some((p) => (p.gamesPlayed ?? 0) > 0) && <CabeceraPlantilla />}
              {rosterRows.length === 0 && (
                <Text style={styles.emptyText}>
                  No hay plantilla registrada para esta temporada.
                </Text>
              )}
            </View>
          }
          renderItem={({ item }) => (
            <RosterRow
              entry={item}
              season={activeSeason}
              lesion={esTemporadaVigente ? lesionados?.[item.playerId] : undefined}
            />
          )}
        />
      ) : activeTab === 'games' ? (
        <FlatList
          style={styles.container}
          data={[]}
          renderItem={() => null}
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
              <TeamHeader
                team={team}
                season={activeSeason}
                seasons={teamSeasons}
                onOpenPicker={() => setSeasonPickerOpen(true)}
              />
              <TeamPalmares titles={palmares} />
              <TabSwitcher activeTab={activeTab} onChange={setActiveTab} />

              {gamesLoading && <LoadingState message="Cargando partidos..." compact />}

              {!gamesLoading && upcomingGames.length === 0 && pastGames.length === 0 && (
                <Text style={styles.emptyText}>No hay partidos cargados.</Text>
              )}

              {upcomingGames.length > 0 && (
                <View style={styles.gamesSection}>
                  <SectionHeader title="Próximos partidos" />
                  {upcomingGames.map((g) => (
                    <CompactGameRow
                      key={g.id}
                      game={g}
                      equipoId={teamId}
                      conferencia={team?.conference}
                    />
                  ))}
                </View>
              )}

              {pastGames.length > 0 && (
                <View style={styles.gamesSection}>
                  <SectionHeader title="Partidos anteriores" />
                  {pastGames.map((g) => (
                    <CompactGameRow
                      key={g.id}
                      game={g}
                      equipoId={teamId}
                      conferencia={team?.conference}
                    />
                  ))}
                </View>
              )}
            </View>
          }
        />
      ) : null}

      {activeTab === 'movements' && (
        <FlatList
          style={styles.container}
          data={movimientos ?? []}
          keyExtractor={(m) => m.id}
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
              <TeamHeader
                team={team}
                season={activeSeason}
                seasons={teamSeasons}
                onOpenPicker={() => setSeasonPickerOpen(true)}
              />
              <TeamPalmares titles={palmares} />
              <TabSwitcher activeTab={activeTab} onChange={setActiveTab} />

              {movimientosLoading && <LoadingState message="Cargando movimientos..." compact />}

              {!movimientosLoading && (movimientos ?? []).length === 0 && (
                <Text style={styles.emptyText}>
                  No hay movimientos registrados. El histórico empieza en julio de 2015.
                </Text>
              )}
            </View>
          }
          renderItem={({ item }) => <TeamMovementRow entry={item} />}
        />
      )}

      {activeTab === 'salary' && (
        <FlatList
          style={styles.container}
          data={salarial?.players ?? []}
          keyExtractor={(p) => p.playerId}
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
              <TeamHeader
                team={team}
                season={activeSeason}
                seasons={teamSeasons}
                onOpenPicker={() => setSeasonPickerOpen(true)}
              />
              <TeamPalmares titles={palmares} />
              <TabSwitcher activeTab={activeTab} onChange={setActiveTab} />

              {salarialLoading && <LoadingState message="Cargando salarios..." compact />}

              {!salarialLoading && !salarial && (
                <Text style={styles.emptyText}>
                  No hay contratos cargados para {activeSeason}. Solo tenemos los vigentes.
                </Text>
              )}

              {salarial && (
                <ResumenSalarial datos={salarial} onExplicar={() => setReglasAbiertas(true)} />
              )}
            </View>
          }
          renderItem={({ item }) => (
            <FilaSalario jugador={item} nomina={salarial?.payroll ?? 0} />
          )}
        />
      )}

      {salarial && (
        <SalaryRulesModal
          visible={reglasAbiertas}
          onClose={() => setReglasAbiertas(false)}
          datos={salarial}
        />
      )}

      <SeasonPicker
        visible={seasonPickerOpen}
        seasons={teamSeasons ?? []}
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

function TeamHeader({
  team,
  season,
  seasons,
  onOpenPicker,
}: {
  team: Team | null | undefined;
  season?: string;
  seasons?: TeamSeason[];
  onOpenPicker: () => void;
}) {
  if (!team) return null;

  const actual = seasons?.find((s) => s.season === season);

  return (
    <View style={styles.header}>
      <TeamLogo logoUrl={team.logoUrl} abbreviation={team.abbreviation} size={88} />
      <Text style={styles.teamName} accessibilityRole="header">
        {team.name}
      </Text>
      <Text style={styles.teamMeta}>
        {team.city} · {team.conference === 'East' ? 'Conferencia Este' : 'Conferencia Oeste'}
      </Text>

      <View style={styles.headerAcciones}>
        <SeasonButton
          season={season}
          onPress={onOpenPicker}
          wonChampionship={actual?.wonChampionship}
        />
        <View style={styles.favorito}>
          <FavoriteTeamButton teamId={team.id} size={22} />
        </View>
      </View>
    </View>
  );
}

function TeamPalmares({ titles }: { titles?: TeamTitle[] }) {
  if (!titles || titles.length === 0) return null;

  const porCompeticion = new Map<TeamTitle['competition'], TeamTitle[]>();
  for (const t of titles) {
    if (!porCompeticion.has(t.competition)) porCompeticion.set(t.competition, []);
    porCompeticion.get(t.competition)!.push(t);
  }

  const orden: TeamTitle['competition'][] = ['nba', 'nba_cup'];
  const grupos = orden
    .map((comp) => [comp, porCompeticion.get(comp)] as const)
    .filter((g): g is readonly [TeamTitle['competition'], TeamTitle[]] => !!g[1]);

  return (
    <View style={styles.palmaresCard}>
      {grupos.map(([competition, lista]) => {
        const anios = lista.map((t) => t.year).sort((a, b) => a - b);
        const n = lista.length;
        const titulo =
          competition === 'nba'
            ? n === 1
              ? 'Campeón de la NBA'
              : `${n} títulos de la NBA`
            : n === 1
              ? 'Copa NBA'
              : `${n} Copas NBA`;
        return (
          <View key={competition} style={styles.palmaresGrupo}>
            <Trophy
              award={competition === 'nba' ? 'champion' : 'nba_cup'}
              season={lista[0]?.season ?? ''}
              seasons={anios.map(String)}
              size={40}
            />
            <View style={styles.palmaresTextos}>
              <Text style={styles.palmaresTitulo}>{titulo}</Text>
              <Text style={styles.palmaresAnios}>{anios.join(', ')}</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const PESTANAS: { key: Tab; label: string }[] = [
  { key: 'roster', label: 'Plantilla' },
  { key: 'games', label: 'Partidos' },
  { key: 'movements', label: 'Traspasos' },
  { key: 'salary', label: 'Salarios' },
];

function TabSwitcher({ activeTab, onChange }: { activeTab: Tab; onChange: (t: Tab) => void }) {
  return (
    <View style={styles.tabs} accessibilityRole="tablist">
      {PESTANAS.map((p) => {
        const activa = activeTab === p.key;
        return (
          <Pressable
            key={p.key}
            onPress={() => onChange(p.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected: activa }}
            style={({ pressed }) => [styles.tab, pressed && !activa && styles.tabPressed]}
          >
            <Text style={[styles.tabTexto, activa && styles.tabTextoActivo]} numberOfLines={1}>
              {p.label}
            </Text>
            <View style={[styles.tabLinea, activa && styles.tabLineaActiva]} />
          </Pressable>
        );
      })}
    </View>
  );
}

/** Cabecera de columnas de la plantilla. */
function CabeceraPlantilla() {
  return (
    <View style={styles.plantillaCabecera}>
      <Text style={[styles.plantillaCabeceraTexto, styles.colJugador]}>Jugador</Text>
      <Text style={[styles.plantillaCabeceraTexto, styles.colCifra]}>PTS</Text>
      <Text style={[styles.plantillaCabeceraTexto, styles.colCifra]}>REB</Text>
      <Text style={[styles.plantillaCabeceraTexto, styles.colCifra]}>AST</Text>
    </View>
  );
}

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? '') + (partes[1]?.[0] ?? '')).toUpperCase();
}

function TeamMovementRow({ entry }: { entry: TeamMovement }) {
  const entra = entry.direction === 'in';
  const abrible = !!entry.dealId && entry.type === 'Trade';
  const esDraft = !entry.playerId;

  return (
    <Pressable
      disabled={!abrible}
      accessibilityRole={abrible ? 'button' : undefined}
      onPress={() =>
        entry.dealId && router.push({ pathname: '/deal/[id]', params: { id: entry.dealId } })
      }
      style={({ pressed }) => [styles.movRow, pressed && abrible && styles.movRowPressed]}
    >
      {esDraft ? (
        <View style={styles.movDraft}>
          <Ionicons name="document-text-outline" size={16} color={colors.textSecondary} />
        </View>
      ) : (
        <PlayerAvatar
          photoUrl={entry.photoUrl}
          initials={iniciales(entry.playerName ?? '?')}
          size={36}
        />
      )}

      <View style={styles.movInfo}>
        <Text style={styles.movNombre} numberOfLines={1}>
          {esDraft ? 'Elección de draft' : entry.playerName}
        </Text>
        <Text style={styles.movMetaTexto}>
          {tipoMovimiento(entry.type, entry.description)} · {formatDateDMY(entry.date)}
        </Text>
      </View>

      {/* Llega o se va: la dirección es el dato, en verde o en rojo */}
      <View style={styles.movOtro}>
        <Text style={[styles.movSentido, entra ? styles.movEntra : styles.movSale]}>
          {entra ? 'Llega' : 'Sale'}
        </Text>
        {entry.otherTeam && (
          <>
            <Text style={styles.movOtroTexto}>{entra ? 'de' : 'a'}</Text>
            <TeamLogo
              logoUrl={entry.otherTeam.logoUrl}
              abbreviation={entry.otherTeam.abbreviation}
              size={20}
            />
          </>
        )}
      </View>
    </Pressable>
  );
}

/** Millones con un decimal: "58,5 M". */
function millones(valor: number): string {
  return `${(valor / 1_000_000).toFixed(1).replace('.', ',')} M`;
}

/**
 * En que tramo esta la nomina.
 *
 * El orden importa y es acumulativo: quien pasa el segundo apron esta
 * tambien sobre el primero y en impuesto de lujo. Se devuelve el mas alto
 * que haya superado, que es el que condiciona lo que el equipo puede hacer.
 */
function tramoSalarial(datos: TeamSalary): { etiqueta: string; color: string } {
  const { payroll: n } = datos;
  if (datos.secondApron && n >= datos.secondApron) {
    return { etiqueta: 'Sobre el segundo apron', color: colors.danger };
  }
  if (datos.firstApron && n >= datos.firstApron) {
    return { etiqueta: 'Sobre el primer apron', color: colors.danger };
  }
  if (datos.luxuryTax && n >= datos.luxuryTax) {
    return { etiqueta: 'En impuesto de lujo', color: colors.warning };
  }
  if (datos.salaryCap && n >= datos.salaryCap) {
    return { etiqueta: 'Sobre el tope salarial', color: colors.warning };
  }
  if (datos.salaryFloor && n < datos.salaryFloor) {
    return { etiqueta: 'Bajo el suelo salarial', color: colors.danger };
  }
  return { etiqueta: 'Bajo el tope salarial', color: colors.success };
}

function ResumenSalarial({
  datos,
  onExplicar,
}: {
  datos: TeamSalary;
  onExplicar: () => void;
}) {
  const tramo = tramoSalarial(datos);

  // La barra se escala al segundo apron, que es el techo real del sistema
  const techo = datos.secondApron || datos.luxuryTax || datos.salaryCap || 1;
  const marcas = [
    { nombre: 'Tope salarial', valor: datos.salaryCap },
    { nombre: 'Impuesto de lujo', valor: datos.luxuryTax },
    { nombre: 'Primer apron', valor: datos.firstApron },
    { nombre: 'Segundo apron', valor: datos.secondApron },
  ].filter((m) => m.valor > 0);

  return (
    <View style={styles.salCard}>
      <Text style={styles.salSubtitulo}>Nómina {datos.season}</Text>
      <Text style={styles.salNomina}>{millones(datos.payroll)}</Text>
      <Text style={[styles.salEstado, { color: tramo.color }]}>{tramo.etiqueta}</Text>

      <View style={styles.salBarra}>
        <View
          style={[
            styles.salBarraRelleno,
            {
              width: `${Math.min(100, (datos.payroll / techo) * 100)}%`,
              backgroundColor: tramo.color,
            },
          ]}
        />
        {marcas.map((m) => (
          <View
            key={m.nombre}
            style={[styles.salMarca, { left: `${Math.min(99, (m.valor / techo) * 100)}%` }]}
          />
        ))}
      </View>

      {marcas.map((m) => {
        const dif = datos.payroll - m.valor;
        // A menos de 50.000 $ el redondeo daría "0,0 M": se dice tal cual
        const alLimite = Math.abs(dif) < 50_000;
        return (
          <View key={m.nombre} style={styles.salUmbral}>
            <Text style={styles.salUmbralNombre}>{m.nombre}</Text>
            <Text style={styles.salUmbralValor}>{millones(m.valor)}</Text>
            <Text
              style={[
                styles.salUmbralDif,
                {
                  color: alLimite ? colors.warning : dif >= 0 ? colors.danger : colors.success,
                },
              ]}
            >
              {alLimite ? 'al límite' : `${dif >= 0 ? '+' : '−'}${millones(Math.abs(dif))}`}
            </Text>
          </View>
        );
      })}

      <Pressable
        onPress={onExplicar}
        accessibilityRole="button"
        style={({ pressed }) => [styles.salExplicar, pressed && styles.salExplicarPressed]}
      >
        <Text style={styles.salExplicarTexto}>Qué implica cada límite</Text>
      </Pressable>
    </View>
  );
}

function FilaSalario({ jugador, nomina }: { jugador: TeamSalaryPlayer; nomina: number }) {
  const porcentaje = nomina > 0 ? (jugador.salary / nomina) * 100 : 0;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/player/[id]', params: { id: jugador.playerId } })}
      accessibilityRole="button"
      style={({ pressed }) => [styles.salFila, pressed && styles.salFilaPressed]}
    >
      <PlayerAvatar
        photoUrl={jugador.photoUrl}
        initials={iniciales(jugador.playerName)}
        size={36}
      />
      <View style={styles.salFilaInfo}>
        <Text style={styles.salFilaNombre} numberOfLines={1}>
          {jugador.playerName}
        </Text>
        <View style={styles.salFilaBarra}>
          <View style={[styles.salFilaBarraRelleno, { width: `${porcentaje}%` }]} />
        </View>
      </View>
      <View style={styles.salFilaDinero}>
        <Text style={styles.salFilaImporte}>{millones(jugador.salary)}</Text>
        <Text style={styles.salFilaPorcentaje}>{porcentaje.toFixed(0)}%</Text>
      </View>
    </Pressable>
  );
}

/** Un guion donde la NBA aún no apuntaba el dato: los rebotes, hasta 1950-51. */
function cifra(valor: number | null): string {
  return valor === null ? '—' : valor.toFixed(1);
}

function RosterRow({
  entry,
  season,
  lesion,
}: {
  entry: TeamSeasonPlayer;
  season?: string;
  lesion?: PlayerInjury;
}) {
  const hasStats = (entry.gamesPlayed ?? 0) > 0;
  const baja = esBaja(lesion?.status);
  const estado = estadoLesion(lesion?.status);
  const nombre = `${entry.firstName} ${entry.lastName}`;
  const meta = [
    entry.jerseyNumber ? `#${entry.jerseyNumber}` : null,
    entry.position ? getPositionName(entry.position) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      onPress={() =>
        router.push({
          pathname: '/player/[id]',
          params: { id: entry.playerId, season: season ?? '' },
        })
      }
      accessibilityRole="button"
      accessibilityLabel={
        hasStats
          ? `${nombre}: ${cifra(entry.points)} puntos, ${entry.rebounds === null ? 'rebotes sin apuntar' : `${cifra(entry.rebounds)} rebotes`}, ${cifra(entry.assists)} asistencias`
          : nombre
      }
      style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
    >
      <View style={[styles.colJugador, styles.rowJugador]}>
        <PlayerAvatar
          photoUrl={entry.photoUrl}
          initials={`${entry.firstName[0] ?? ''}${entry.lastName[0] ?? ''}`}
          size={36}
        />
        <View style={styles.rowInfo}>
          <View style={styles.rowNombreFila}>
            <Text style={styles.rowName} numberOfLines={1}>
              {nombre}
            </Text>
            {entry.wonChampionship && <Trophy award="champion" season="" size={14} />}
          </View>
          {meta ? <Text style={styles.rowMetaText}>{meta}</Text> : null}
          {lesion && (
            // Baja en rojo; día a día, duda y el resto en ámbar
            <Text
              style={[styles.rowLesion, baja ? styles.rowLesionBaja : styles.rowLesionDuda]}
              numberOfLines={1}
            >
              {[estado, tituloLesion(lesion.injuryType, lesion.side)].filter(Boolean).join(' · ')}
            </Text>
          )}
        </View>
      </View>

      {hasStats ? (
        <>
          <Text style={[styles.cifra, styles.cifraPuntos, styles.colCifra]}>
            {cifra(entry.points)}
          </Text>
          <Text style={[styles.cifra, styles.colCifra]}>{cifra(entry.rebounds)}</Text>
          <Text style={[styles.cifra, styles.colCifra]}>{cifra(entry.assists)}</Text>
        </>
      ) : (
        <Text style={styles.sinJugar}>Sin jugar</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  listContent: { padding: spacing.lg, paddingTop: 0 },

  // Cabecera
  header: {
    alignItems: 'center',
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  teamName: {
    ...type.screenTitle,
    marginTop: spacing.md,
    textAlign: 'center',
  },
  teamMeta: {
    ...type.caption,
    fontSize: 14,
    fontFamily: fontFamily.regular,
    marginTop: 2,
  },
  headerAcciones: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  favorito: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Palmarés
  palmaresCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    padding: spacing.lg,
    gap: spacing.md,
  },
  palmaresGrupo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  palmaresTextos: { flex: 1 },
  palmaresTitulo: {
    ...type.teamName,
  },
  palmaresAnios: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    marginTop: 2,
  },

  // Pestañas
  tabs: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 48,
    paddingTop: spacing.md,
  },
  tabPressed: { backgroundColor: colors.surface },
  tabTexto: {
    fontFamily: fontFamily.semibold,
    fontSize: 15,
    color: colors.textMuted,
  },
  tabTextoActivo: { color: colors.text },
  tabLinea: {
    height: 3,
    alignSelf: 'stretch',
    marginHorizontal: spacing.md,
    borderTopLeftRadius: 2,
    borderTopRightRadius: 2,
    backgroundColor: 'rgba(0,0,0,0)',
  },
  tabLineaActiva: { backgroundColor: colors.primary },

  emptyText: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    textAlign: 'center',
    paddingVertical: spacing.xl,
  },
  gamesSection: {
    marginTop: spacing.lg,
  },

  // Plantilla
  plantillaCabecera: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  plantillaCabeceraTexto: {
    ...type.label,
    fontSize: 11,
    color: colors.textMuted,
  },
  colJugador: { flex: 1 },
  colCifra: { width: 46, textAlign: 'right' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 60,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowPressed: { backgroundColor: colors.surface },
  rowJugador: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  rowInfo: { flex: 1 },
  rowNombreFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  rowName: {
    ...type.teamName,
    flexShrink: 1,
  },
  rowMetaText: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  rowLesion: {
    fontFamily: fontFamily.medium,
    fontSize: 12,
    marginTop: 1,
  },
  rowLesionBaja: { color: colors.danger },
  rowLesionDuda: { color: colors.warning },
  cifra: {
    ...type.stat,
    fontFamily: fontFamily.medium,
    fontSize: 14,
    color: colors.textSecondary,
  },
  cifraPuntos: {
    fontFamily: fontFamily.bold,
    color: colors.text,
  },
  sinJugar: {
    ...type.caption,
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },

  // Traspasos
  movRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  movRowPressed: { backgroundColor: colors.surface },
  movDraft: {
    width: 36,
    height: 36,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  movInfo: { flex: 1 },
  movNombre: {
    ...type.teamName,
  },
  movMetaTexto: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
  movOtro: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  movSentido: {
    fontFamily: fontFamily.semibold,
    fontSize: 13,
  },
  movEntra: { color: colors.success },
  movSale: { color: colors.danger },
  movOtroTexto: {
    ...type.caption,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },

  // Salarios
  salCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  salSubtitulo: {
    ...type.caption,
    fontFamily: fontFamily.regular,
  },
  salNomina: {
    ...type.stat,
    fontFamily: fontFamily.bold,
    fontSize: 28,
    lineHeight: 34,
    marginTop: 2,
  },
  salEstado: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    marginTop: 2,
  },
  salBarra: {
    height: 8,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceLight,
    marginTop: spacing.md,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  salBarraRelleno: {
    height: '100%',
    borderRadius: radius.full,
  },
  salMarca: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: colors.background,
  },
  salUmbral: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  salUmbralNombre: {
    ...type.caption,
    flex: 1,
    fontFamily: fontFamily.regular,
  },
  salUmbralValor: {
    ...type.stat,
    fontSize: 14,
    fontFamily: fontFamily.medium,
    width: 76,
    textAlign: 'right',
  },
  salUmbralDif: {
    ...type.stat,
    fontSize: 13,
    fontFamily: fontFamily.regular,
    width: 76,
    textAlign: 'right',
  },
  salExplicar: {
    minHeight: 44,
    justifyContent: 'center',
    marginTop: spacing.sm,
  },
  salExplicarPressed: { opacity: 0.6 },
  salExplicarTexto: {
    fontFamily: fontFamily.semibold,
    fontSize: 14,
    color: colors.primary,
  },
  salFila: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: 60,
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  salFilaPressed: { backgroundColor: colors.surface },
  salFilaInfo: { flex: 1, gap: 6 },
  salFilaNombre: {
    ...type.teamName,
  },
  salFilaBarra: {
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceLight,
    overflow: 'hidden',
  },
  salFilaBarraRelleno: {
    height: '100%',
    borderRadius: radius.full,
    backgroundColor: colors.textMuted,
  },
  salFilaDinero: { alignItems: 'flex-end', minWidth: 64 },
  salFilaImporte: {
    ...type.stat,
    fontSize: 14,
    fontFamily: fontFamily.semibold,
  },
  salFilaPorcentaje: {
    ...type.caption,
    fontSize: 12,
    fontFamily: fontFamily.regular,
    color: colors.textMuted,
  },
});
