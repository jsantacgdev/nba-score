import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

const EXPO_PUSH = 'https://exp.host/--/api/v2/push/send';

// Debe coincidir con el canal que crea la app (src/lib/notifications.ts)
export const CANAL = 'avisos';

export type MensajeExpo = {
  to: string;
  title: string;
  body: string;
  data: Record<string, string>;
  channelId: string;
  priority: 'high';
  sound: 'default';
};

/** Manda los avisos. Devuelve false si Expo no los ha aceptado. */
export async function enviarExpo(
  supabase: SupabaseClient,
  mensajes: MensajeExpo[],
): Promise<boolean> {
  for (let i = 0; i < mensajes.length; i += 100) {
    const lote = mensajes.slice(i, i + 100);
    const respuesta = await fetch(EXPO_PUSH, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify(lote),
    });
    if (!respuesta.ok) {
      console.warn(`Expo respondió ${respuesta.status}: ${await respuesta.text()}`);
      return false;
    }

    const { data: tickets = [] } = await respuesta.json();
    let fallaNuestro = false;
    // deno-lint-ignore no-explicit-any
    for (const [j, ticket] of (tickets as any[]).entries()) {
      if (ticket?.status !== 'error') continue;
      console.warn(`Aviso rechazado para ${lote[j].to}:`, JSON.stringify(ticket));
      // La app se desinstaló o el token caducó: no se le vuelve a mandar
      if (ticket?.details?.error === 'DeviceNotRegistered') {
        await supabase.from('push_devices').update({ enabled: false }).eq('token', lote[j].to);
      }
      // Falta o falla la clave FCM en EAS: no ha salido nada, y en cuanto
      // se arregle el siguiente minuto lo vuelve a intentar
      if (ticket?.details?.fault === 'developer') fallaNuestro = true;
    }
    if (fallaNuestro) return false;
  }
  return true;
}
