// skip_unplayable_card — hostos méltányossági menekülőút olyan körre, amelyben
// a zene nem indítható el. A játékos ugyanaz marad, nem veszít tokent és a
// kártya nem kerül kiértékelésre; helyette azonnal új kártyát kap.

import { adminClient, getCallerUid } from '../_shared/supabase.ts';
import { jsonResponse, errorResponse, handleOptions } from '../_shared/cors.ts';
import { drawCard, finishByDeckExhaustion } from '../_shared/round.ts';

Deno.serve(async (req: Request) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;
  if (req.method !== 'POST') return errorResponse('method_not_allowed', undefined, 405);

  const callerUid = await getCallerUid(req);
  if (!callerUid) return errorResponse('unauthorized', 'Be kell jelentkezni.', 401);

  let body: { roomId?: string; roundId?: string };
  try {
    body = await req.json();
  } catch {
    return errorResponse('invalid_body', 'Érvénytelen kérés.', 400);
  }
  if (!body.roomId) return errorResponse('invalid_room', 'Hiányzó szobaazonosító.', 400);
  if (!body.roundId) return errorResponse('invalid_round', 'Hiányzó körazonosító.', 400);

  const supabase = adminClient();
  const { data: room, error: roomError } = await supabase
    .from('rooms')
    .select('id, host_uid, status, current_round_id')
    .eq('id', body.roomId)
    .maybeSingle();
  if (roomError || !room) return errorResponse('room_not_found', 'A szoba nem található.', 404);
  if (room.host_uid !== callerUid) return errorResponse('not_host', 'Csak a host húzhat új kártyát.', 403);
  if (room.status !== 'playing') return errorResponse('room_not_playing', 'A játék nincs folyamatban.', 409);
  if (room.current_round_id !== body.roundId) return errorResponse('stale_round', 'Ez már nem az aktuális kör.', 409);

  const { data: round, error: roundError } = await supabase
    .from('rounds')
    .select('id, room_id, active_player_id, phase, placement')
    .eq('id', body.roundId)
    .maybeSingle();
  if (roundError || !round) return errorResponse('round_not_found', 'A kör nem található.', 404);

  // Csak ténylegesen még meg nem tippelt kört lehet méltányosságból újrahúzni.
  if (round.phase !== 'playing' || round.placement !== null) {
    return errorResponse('round_already_started', 'Csak a még le nem rakott kártya húzható újra.', 409);
  }

  const { data: closedRound, error: closeError } = await supabase
    .from('rounds')
    .update({ phase: 'done' })
    .eq('id', round.id)
    .eq('phase', 'playing')
    .is('placement', null)
    .select('id')
    .maybeSingle();
  if (closeError) return errorResponse('db_error', 'Nem sikerült lezárni a hibás kört.', 500);
  if (!closedRound) return errorResponse('round_changed', 'A kör időközben megváltozott.', 409);

  // drawCard az előző, lezárt kör kártyáját már felhasználtnak tekinti, ezért
  // garantáltan másik számot húz, de ugyanannak a játékosnak.
  const draw = await drawCard(supabase, room.id, round.active_player_id);
  if (!draw.ok) return errorResponse('draw_failed', 'Nem sikerült új kártyát húzni.', 500);
  if (draw.deckExhausted) {
    const finished = await finishByDeckExhaustion(supabase, room.id);
    return jsonResponse({ next: 'finished', winnerPlayerIds: finished.winnerPlayerIds });
  }

  return jsonResponse({
    next: 'draw',
    roundId: draw.roundId,
    roundNo: draw.roundNo,
    activePlayerId: draw.activePlayerId,
  });
});
