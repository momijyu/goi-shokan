-- 語彙召喚(仮) オンラインランキング用テーブル・RLS設定
-- Supabase の SQL Editor にそのまま貼り付けて「Run」してください

create extension if not exists pgcrypto;

create table if not exists public.rankings (
  id uuid primary key default gen_random_uuid(),
  run_id text not null unique check (run_id ~ '^[A-Za-z0-9_-]{4,64}$'),
  player_name text not null check (char_length(btrim(player_name)) between 1 and 16),
  stage_id text not null check (stage_id in ('stage_1', 'stage_2', 'stage_3', 'stage_random', 'stage_impromptu')),
  stage_name text not null check (char_length(stage_name) between 1 and 40),
  is_daily boolean not null default false,
  daily_date text check (
    (not is_daily and daily_date is null)
    or (is_daily and daily_date ~ '^\d{4}-\d{2}-\d{2}$')
  ),
  cleared boolean not null default false,
  reached_floor integer not null check (reached_floor between 1 and 9999),
  is_inf boolean not null default false,
  max_damage double precision not null check (
    max_damage > 0
    and max_damage <= 1.79e308
    and not (max_damage = 'NaN'::double precision)
  ),
  first_inf_floor integer check (
    first_inf_floor is null
    or (first_inf_floor between 1 and 9999)
  ),
  first_inf_elapsed_ms bigint check (
    first_inf_elapsed_ms is null
    or (first_inf_elapsed_ms >= 0 and first_inf_elapsed_ms <= 86400000)
  ),
  relic_ids jsonb not null default '[]'::jsonb check (
    jsonb_typeof(relic_ids) = 'array'
    and jsonb_array_length(relic_ids) <= 100
  ),
  game_version text not null default '1.0.0' check (
    char_length(btrim(game_version)) between 1 and 24
  ),
  is_flagged boolean not null default false,
  suspect_reason text,
  run_proof jsonb not null default '{}'::jsonb check (
    jsonb_typeof(run_proof) = 'object'
  ),
  created_at timestamptz not null default now(),
  constraint rankings_cleared_floor_check check (
    (not cleared)
    or (stage_id = 'stage_1' and reached_floor >= 5)
    or (stage_id in ('stage_2', 'stage_random', 'stage_impromptu') and reached_floor >= 6)
    or (stage_id = 'stage_3' and reached_floor >= 7)
  ),
  constraint rankings_first_inf_floor_check check (
    first_inf_floor is null
    or (is_inf and first_inf_floor <= reached_floor)
  ),
  constraint rankings_first_inf_elapsed_check check (
    first_inf_elapsed_ms is null
    or is_inf
  )
);

create index if not exists idx_rankings_overall
  on public.rankings (is_inf desc, max_damage desc, first_inf_floor asc nulls last, first_inf_elapsed_ms asc nulls last, reached_floor desc, created_at asc);

create index if not exists idx_rankings_version_overall
  on public.rankings (game_version, is_inf desc, max_damage desc, first_inf_floor asc nulls last, first_inf_elapsed_ms asc nulls last, reached_floor desc, created_at asc);

create index if not exists idx_rankings_daily
  on public.rankings (is_daily, daily_date, is_inf desc, max_damage desc, first_inf_floor asc nulls last, first_inf_elapsed_ms asc nulls last, reached_floor desc, created_at asc);

create index if not exists idx_rankings_stage
  on public.rankings (stage_id, is_inf desc, max_damage desc, first_inf_floor asc nulls last, first_inf_elapsed_ms asc nulls last, reached_floor desc, created_at asc);

create index if not exists idx_rankings_fastest_inf
  on public.rankings (first_inf_elapsed_ms asc nulls last, first_inf_floor asc nulls last, created_at asc)
  where is_inf = true;

create index if not exists idx_rankings_flagged_created
  on public.rankings (is_flagged, created_at desc);

create or replace function public.validate_ranking_insert()
returns trigger
language plpgsql
as $$
declare
  v_relic_count integer;
  v_elem text;
  v_seen_unique text[] := '{}';
  v_reasons text[] := '{}';
  v_jst_tomorrow text;
  v_valid_relics text[] := array[
    'yamabiko', 'sokudoku_master', 'chi_honryu', 'kotodama_fountain', 'first_zero', 'kensan_wedge',
    'yukidaruma', 'yoji_curse', 'two_kanji_blade', 'kyokuten_art', 'tengen_equation', 'logarithm_spiral',
    'four_elements', 'ikkikasei', 'heavy_gravity', 'senpen_banka', 'abundant_deck', 'library_master',
    'minimalist_art', 'deichu_hasu', 'tsune_rebel', 'tsune_resonator', 'jakusha_reversal', 'zero_cost_engine',
    'rank_staircase', 'overclock', 'blood_ink_pact', 'pain_transmute', 'broken_blade_rust', 'empty_pocket',
    'logic_shield_core', 'emotion_detonator', 'emerald_echo', 'iron_wall_art', 'desperate_bell', 'life_spell',
    'ice_hourglass', 'bookmark_keep', 'adamant_scale', 'mummified_codex', 'fountain_pen_nib', 'ink_bottle_chain',
    'pinwheel_blade', 'sundial_gear', 'ancient_necronomicon', 'iron_anchor_amulet', 'red_bull_idol', 'calm_teapot',
    'singing_chalice', 'blood_meat_relic', 'adversity_helm', 'survivor_fang', 'alembic_remnant', 'compass_erudition',
    'black_pact_double', 'black_pact_glass', 'black_pact_echo', 'black_pact_truncate', 'black_pact_bloodwrite',
    'black_pact_solo', 'black_pact_ascetic', 'black_pact_heavy', 'black_pact_blitz', 'black_pact_rot',
    'black_pact_choker', 'black_pact_chaos_eye', 'black_pact_berserk_stone',
    'white_revelation_omega', 'white_revelation_apex', 'white_revelation_library', 'white_revelation_serene',
    'white_revelation_pure', 'white_revelation_ring', 'white_revelation_blank', 'white_revelation_foresight',
    'white_revelation_rhythm', 'white_revelation_sanctuary', 'white_revelation_flow', 'white_revelation_vow',
    'white_revelation_astral',
    'blessing_flat_1000', 'blessing_f_2000', 'blessing_mult_2', 'blessing_exp_015'
  ];
  v_repeatable_relics text[] := array[
    'blessing_flat_1000', 'blessing_f_2000', 'blessing_mult_2', 'blessing_exp_015'
  ];
begin
  if new.is_daily then
    v_jst_tomorrow := to_char((now() at time zone 'Asia/Tokyo') + interval '1 day', 'YYYY-MM-DD');
    if new.daily_date > v_jst_tomorrow then
      raise exception 'future daily_date is not allowed: %', new.daily_date using errcode = '22023';
    end if;
  end if;

  v_relic_count := coalesce(jsonb_array_length(new.relic_ids), 0);
  if v_relic_count > least(100, new.reached_floor * 3 + 2) then
    v_reasons := array_append(v_reasons, 'implausible_relic_count');
  end if;

  for v_elem in select jsonb_array_elements_text(new.relic_ids) loop
    if not (v_elem = any(v_valid_relics)) then
      v_reasons := array_append(v_reasons, 'unknown_relic_id');
      exit;
    end if;
    if not (v_elem = any(v_repeatable_relics)) then
      if v_elem = any(v_seen_unique) then
        v_reasons := array_append(v_reasons, 'duplicate_unique_relic');
        exit;
      end if;
      v_seen_unique := array_append(v_seen_unique, v_elem);
    end if;
  end loop;

  if ((new.is_inf or new.max_damage >= 1e30) and least(new.reached_floor, coalesce(new.first_inf_floor, new.reached_floor)) <= 2 and v_relic_count = 0) then
    v_reasons := array_append(v_reasons, 'low_floor_extreme_damage');
  elsif new.is_inf and least(new.reached_floor, coalesce(new.first_inf_floor, new.reached_floor)) < 7 and v_relic_count <= 1 then
    v_reasons := array_append(v_reasons, 'early_infinity_damage');
  end if;

  if new.run_proof ? 'relicCount' then
    if (new.run_proof->>'relicCount') ~ '^\d+$' and (new.run_proof->>'relicCount')::integer <> v_relic_count then
      v_reasons := array_append(v_reasons, 'relic_count_mismatch');
    end if;
  end if;
  if new.run_proof ? 'deckSize' then
    if (new.run_proof->>'deckSize') ~ '^\d+$' and (
      (new.run_proof->>'deckSize')::integer < 6 or (new.run_proof->>'deckSize')::integer > 80
    ) then
      v_reasons := array_append(v_reasons, 'invalid_deck_size');
    end if;
  end if;

  if new.is_flagged or array_length(v_reasons, 1) > 0 then
    new.is_flagged := true;
    if array_length(v_reasons, 1) > 0 then
      new.suspect_reason := coalesce(
        nullif(new.suspect_reason, '') || ',',
        ''
      ) || array_to_string(v_reasons, ',');
    end if;
  else
    new.is_flagged := false;
    new.suspect_reason := null;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_ranking_insert on public.rankings;
create trigger trg_validate_ranking_insert
  before insert on public.rankings
  for each row
  execute function public.validate_ranking_insert();

alter table public.rankings enable row level security;

grant usage on schema public to anon, authenticated;
grant select, insert on table public.rankings to anon, authenticated;

drop policy if exists "rankings_select_public" on public.rankings;
create policy "rankings_select_public"
  on public.rankings
  for select
  to anon, authenticated
  using (not is_flagged);

drop policy if exists "rankings_insert_public" on public.rankings;
create policy "rankings_insert_public"
  on public.rankings
  for insert
  to anon, authenticated
  with check (
    run_id ~ '^[A-Za-z0-9_-]{4,64}$'
    and char_length(btrim(player_name)) between 1 and 16
    and stage_id in ('stage_1', 'stage_2', 'stage_3', 'stage_random', 'stage_impromptu')
    and char_length(stage_name) between 1 and 40
    and reached_floor between 1 and 9999
    and (
      (not cleared)
      or (stage_id = 'stage_1' and reached_floor >= 5)
      or (stage_id in ('stage_2', 'stage_random', 'stage_impromptu') and reached_floor >= 6)
      or (stage_id = 'stage_3' and reached_floor >= 7)
    )
    and (
      (not is_daily and daily_date is null)
      or (is_daily and daily_date ~ '^\d{4}-\d{2}-\d{2}$')
    )
    and max_damage > 0
    and max_damage <= 1.79e308
    and (first_inf_floor is null or (is_inf and first_inf_floor between 1 and reached_floor))
    and (first_inf_elapsed_ms is null or (is_inf and first_inf_elapsed_ms between 0 and 86400000))
    and jsonb_typeof(relic_ids) = 'array'
    and jsonb_array_length(relic_ids) <= 100
    and jsonb_typeof(run_proof) = 'object'
    and char_length(btrim(game_version)) between 1 and 24
  );
