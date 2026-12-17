-- Issue #87: 「最浅Inf」「最速Inf」順位表対応マイグレーション
-- Supabase の SQL Editor に貼り付けて「Run」してください

alter table public.rankings
  add column if not exists first_inf_floor integer,
  add column if not exists first_inf_elapsed_ms bigint;

alter table public.rankings
  drop constraint if exists rankings_first_inf_floor_range_check;
alter table public.rankings
  add constraint rankings_first_inf_floor_range_check
  check (
    first_inf_floor is null
    or (first_inf_floor between 1 and 9999)
  ) not valid;

alter table public.rankings
  drop constraint if exists rankings_first_inf_floor_check;
alter table public.rankings
  add constraint rankings_first_inf_floor_check
  check (
    first_inf_floor is null
    or (is_inf and first_inf_floor <= reached_floor)
  ) not valid;

alter table public.rankings
  drop constraint if exists rankings_first_inf_elapsed_check;
alter table public.rankings
  add constraint rankings_first_inf_elapsed_check
  check (
    first_inf_elapsed_ms is null
    or (is_inf and first_inf_elapsed_ms between 0 and 86400000)
  ) not valid;

create index if not exists idx_rankings_shallowest_inf_overall
  on public.rankings (is_inf desc, max_damage desc, first_inf_floor asc nulls last, first_inf_elapsed_ms asc nulls last, reached_floor desc, created_at asc);

create index if not exists idx_rankings_shallowest_inf_version
  on public.rankings (game_version, is_inf desc, max_damage desc, first_inf_floor asc nulls last, first_inf_elapsed_ms asc nulls last, reached_floor desc, created_at asc);

create index if not exists idx_rankings_shallowest_inf_daily
  on public.rankings (is_daily, daily_date, is_inf desc, max_damage desc, first_inf_floor asc nulls last, first_inf_elapsed_ms asc nulls last, reached_floor desc, created_at asc);

create index if not exists idx_rankings_shallowest_inf_stage
  on public.rankings (stage_id, is_inf desc, max_damage desc, first_inf_floor asc nulls last, first_inf_elapsed_ms asc nulls last, reached_floor desc, created_at asc);

create index if not exists idx_rankings_fastest_inf
  on public.rankings (first_inf_elapsed_ms asc nulls last, first_inf_floor asc nulls last, created_at asc)
  where is_inf = true;

-- RLS INSERT ポリシーにも新カラムの制約を反映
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
