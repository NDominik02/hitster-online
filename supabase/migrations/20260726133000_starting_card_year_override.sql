-- A kezdőkártya évszám-javítása csak az adott partira vonatkozik. Nem írjuk át
-- a deck_cards.year értékét, mert az más, jövőbeli játékokat is megváltoztatna.

alter table public.timeline_cards
  add column if not exists year_override integer;

comment on column public.timeline_cards.year_override is
  'Az adott parti idővonalán érvényes évszám-felülírás; jelenleg csak kezdőkártyán használjuk.';

create or replace function public.get_timeline(p_room_id uuid)
returns table (
  id uuid,
  player_id uuid,
  "position" integer,
  is_start boolean,
  placed_round_no integer,
  room_id uuid,
  title text,
  artist text,
  year integer,
  artwork_url text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.is_room_member(p_room_id) then
    raise exception 'not_room_member' using errcode = '42501';
  end if;

  return query
  select
    tc.id,
    tc.player_id,
    tc.position,
    tc.is_start,
    tc.placed_round_no,
    p.room_id,
    dc.title,
    dc.artist,
    coalesce(tc.year_override, dc.year) as year,
    dc.artwork_url
  from public.timeline_cards tc
  join public.players p on p.id = tc.player_id
  join public.deck_cards dc on dc.id = tc.card_id
  where p.room_id = p_room_id
  order by p.seat_order, tc.position;
end;
$$;
