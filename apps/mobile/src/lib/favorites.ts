import AsyncStorage from '@react-native-async-storage/async-storage';

const CLAVES = {
  teams: 'favorites:teams',
  players: 'favorites:players',
} as const;

export type TipoFavorito = keyof typeof CLAVES;

export async function getFavoriteIds(tipo: TipoFavorito): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(CLAVES[tipo]);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Marca o desmarca un favorito y devuelve cómo queda la lista. */
export async function setFavorite(
  tipo: TipoFavorito,
  id: string,
  favorito: boolean,
): Promise<string[]> {
  const otros = (await getFavoriteIds(tipo)).filter((x) => x !== id);
  const next = favorito ? [...otros, id] : otros;
  await AsyncStorage.setItem(CLAVES[tipo], JSON.stringify(next));
  return next;
}
