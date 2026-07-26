// update_starting_card_year — a játékos kizárólag a saját kezdőkártyájának,
// kizárólag az aktuális partira érvényes évszámát javíthatja.

import { adminClient, getCallerUid } from '../_shared/supabase.ts';
import { jsonResponse, errorResponse, handleOptions } from '../_shared/cors.ts';

type UpdateStartingCardYearBody = {
  roomId?: string;
  playerId?: string;
  year?: number;
};

function normalizeYear(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const year = Math.trunc(value);
  return year >= 1800 && year <= 2100 ? year : null;
}

Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;
  if (req.method !== 'POST') return errorResponse('method_not_allowed', undefined, 405);

  const callerUid = await getCallerUid(req);
  if (!callerUid) return errorResponse('unauthorized', 'Be kell jelentkezni.', 401);

  let body: UpdateStartingCardYearBody;
  try {
    body = await req.json();
  } catch {
    return errorResponse('invalid_body', 'Érvénytelen kérés.', 400);
  }

  if (!body.roomId) return errorResponse('invalid_room', 'Hiányzó szobaazonosító.', 400);
  if (!body.playerId) return errorResponse('invalid_player', 'Hiányzó játékosazonosító.', 400);
  const year = normalizeYear(body.year);
  if (!year) return errorResponse('invalid_year', 'Adj meg egy érvényes évszámot.', 400);

  const supabase = adminClient();
  const { data: player, error: playerError } = await supabase
    .from('players')
    .select('id, room_id')
    .eq('id', body.playerId)
    .eq('room_id', body.roomId)
    .eq('auth_uid', callerUid)
    .is('kicked_at', null)
    .maybeSingle();

  if (playerError) return errorResponse('db_error', 'Nem sikerült ellenőrizni a játékost.', 500);
  if (!player) return errorResponse('not_your_player', 'Csak a saját kezdőkártyádat javíthatod.', 403);

  const { data: room, error: roomError } = await supabase
    .from('rooms')
    .select('status')
    .eq('id', body.roomId)
    .maybeSingle();
  if (roomError) return errorResponse('db_error', 'Nem sikerült ellenőrizni a szobát.', 500);
  if (!room) return errorResponse('room_not_found', 'A szoba nem található.', 404);
  if (room.status !== 'playing') return errorResponse('room_not_playing', 'A kezdőkártya csak játék közben javítható.', 409);

  // Később a kezdőkártya megváltoztatása már felboríthatná a korábban helyesnek
  // kiértékelt idővonalat, ezért csak az egykártyás idővonal szerkeszthető.
  const { count, error: countError } = await supabase
    .from('timeline_cards')
    .select('id', { count: 'exact', head: true })
    .eq('player_id', player.id);
  if (countError) return errorResponse('db_error', 'Nem sikerült ellenőrizni az idővonalat.', 500);
  if (count !== 1) {
    return errorResponse('starting_card_locked', 'A kezdőkártya csak addig javítható, amíg ez az egyetlen lap az idővonaladon.', 409);
  }

  const { data: startingCard, error: startingCardError } = await supabase
    .from('timeline_cards')
    .select('id')
    .eq('player_id', player.id)
    .eq('is_start', true)
    .maybeSingle();
  if (startingCardError) return errorResponse('db_error', 'Nem sikerült lekérni a kezdőkártyát.', 500);
  if (!startingCard) return errorResponse('starting_card_not_found', 'A kezdőkártya nem található.', 404);

  const { error: updateError } = await supabase
    .from('timeline_cards')
    .update({ year_override: year })
    .eq('id', startingCard.id)
    .eq('player_id', player.id)
    .eq('is_start', true);
  if (updateError) return errorResponse('db_error', 'Nem sikerült elmenteni az évszámot.', 500);

  return jsonResponse({ ok: true, playerId: player.id, year });
});
