import type { Href } from 'expo-router';

export function destinoDelAviso(datos?: Record<string, unknown>): Href | null {
  const id = (clave: string) => {
    const valor = datos?.[clave];
    return typeof valor === 'string' && valor ? valor : null;
  };

  const gameId = id('gameId');
  if (gameId) return { pathname: '/game/[id]', params: { id: gameId } };
  const playerId = id('playerId');
  if (playerId) return { pathname: '/player/[id]', params: { id: playerId } };
  const dealId = id('dealId');
  if (dealId) return { pathname: '/deal/[id]', params: { id: dealId } };
  const teamId = id('teamId');
  if (teamId) return { pathname: '/team/[id]', params: { id: teamId } };
  return null;
}
