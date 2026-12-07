export interface SanitizedRunHistory {
  id: string;
  stageId: string;
  stageName: string;
  isDaily: boolean;
  dailyDate?: string | null;
  cleared: boolean;
  reachedFloor: number;
  maxDamage: number;
  relicIds: string[];
  createdAt: string;
}

export const VALID_STAGE_IDS = [
  "stage_1",
  "stage_2",
  "stage_3",
  "stage_random",
  "stage_impromptu",
] as const;

export type ValidStageId = (typeof VALID_STAGE_IDS)[number];

export const STAGE_MIN_CLEAR_FLOORS: Record<ValidStageId, number> = {
  stage_1: 5,
  stage_2: 6,
  stage_3: 7,
  stage_random: 6,
  stage_impromptu: 6,
};

export interface RunProofSummary {
  deckSize: number;
  relicCount: number;
  encounteredEnemyCount: number;
}

export interface RankingValidationInput {
  runId: string;
  playerName: string;
  stageId: string;
  stageName: string;
  isDaily: boolean;
  dailyDate?: string | null;
  cleared: boolean;
  reachedFloor: number;
  maxDamage: number;
  relicIds: string[];
  gameVersion?: string;
}

export interface ValidationCatalog {
  validRelicIds: Set<string>;
  repeatableRelicIds: Set<string>;
  todayJstDateKey?: string;
}

const VALID_STAGE_SET = new Set<string>(VALID_STAGE_IDS);
const SAFE_RUN_ID_REGEX = /^[A-Za-z0-9_-]{4,64}$/;
const DATE_KEY_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function addDaysToDateKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

export function sanitizeRelicIds(
  rawRelicIds: unknown,
  validRelicIds: Set<string>,
  repeatableRelicIds: Set<string>
): {
  valid: string[];
  invalidIds: string[];
  duplicateNonRepeatable: string[];
} {
  if (!Array.isArray(rawRelicIds)) {
    return { valid: [], invalidIds: [], duplicateNonRepeatable: [] };
  }

  const valid: string[] = [];
  const invalidIds: string[] = [];
  const duplicateNonRepeatable: string[] = [];
  const seenNonRepeatable = new Set<string>();

  for (const item of rawRelicIds) {
    if (typeof item !== "string" || !validRelicIds.has(item)) {
      invalidIds.push(String(item));
      continue;
    }
    if (!repeatableRelicIds.has(item)) {
      if (seenNonRepeatable.has(item)) {
        duplicateNonRepeatable.push(item);
        continue;
      }
      seenNonRepeatable.add(item);
    }
    if (valid.length < 100) {
      valid.push(item);
    }
  }

  return { valid, invalidIds, duplicateNonRepeatable };
}

export function validateRunConsistency(
  input: RankingValidationInput,
  catalog: ValidationCatalog
): { ok: true } | { ok: false; code: string; message: string } {
  if (typeof input.runId !== "string" || !SAFE_RUN_ID_REGEX.test(input.runId.trim())) {
    return { ok: false, code: "invalid_run_id", message: "不正なランIDです。" };
  }
  if (!VALID_STAGE_SET.has(input.stageId)) {
    return { ok: false, code: "invalid_stage_id", message: "不明なステージIDです。" };
  }
  if (typeof input.stageName !== "string" || input.stageName.trim().length === 0) {
    return { ok: false, code: "invalid_stage_name", message: "ステージ名が不正です。" };
  }
  if (
    typeof input.reachedFloor !== "number" ||
    !Number.isFinite(input.reachedFloor) ||
    !Number.isInteger(input.reachedFloor) ||
    input.reachedFloor < 1 ||
    input.reachedFloor > 9999
  ) {
    return { ok: false, code: "invalid_floor", message: "到達階層が不正です。" };
  }

  const minClearFloor = STAGE_MIN_CLEAR_FLOORS[input.stageId as ValidStageId];
  if (input.cleared && input.reachedFloor < minClearFloor) {
    return {
      ok: false,
      code: "cleared_before_boss_floor",
      message: "ボス到達前の階層でクリア記録になっています。",
    };
  }

  if (typeof input.maxDamage !== "number" || Number.isNaN(input.maxDamage) || input.maxDamage <= 0) {
    return { ok: false, code: "invalid_damage", message: "最大ダメージが不正です。" };
  }

  if (input.isDaily) {
    if (!input.dailyDate || !DATE_KEY_REGEX.test(input.dailyDate)) {
      return {
        ok: false,
        code: "missing_daily_date",
        message: "日替わり記録の日付が不正です。",
      };
    }
    if (catalog.todayJstDateKey) {
      const maxAllowedDate = addDaysToDateKey(catalog.todayJstDateKey, 1);
      if (input.dailyDate > maxAllowedDate) {
        return {
          ok: false,
          code: "future_daily_date",
          message: "未来の日付の日替わり記録は登録できません。",
        };
      }
    }
  } else if (input.dailyDate != null && input.dailyDate !== "") {
    return {
      ok: false,
      code: "unexpected_daily_date",
      message: "通常記録に日替わり日付が含まれています。",
    };
  }

  if (!Array.isArray(input.relicIds)) {
    return { ok: false, code: "invalid_relics", message: "遺物データの形式が不正です。" };
  }

  const relicCheck = sanitizeRelicIds(
    input.relicIds,
    catalog.validRelicIds,
    catalog.repeatableRelicIds
  );
  if (relicCheck.invalidIds.length > 0) {
    return {
      ok: false,
      code: "unknown_relic_id",
      message: "存在しない遺物IDが含まれています。",
    };
  }
  if (relicCheck.duplicateNonRepeatable.length > 0) {
    return {
      ok: false,
      code: "duplicate_unique_relic",
      message: "重複不可の遺物が複数含まれています。",
    };
  }

  const maxPlausibleRelics = Math.min(100, input.reachedFloor * 3 + 2);
  if (input.relicIds.length > maxPlausibleRelics) {
    return {
      ok: false,
      code: "implausible_relic_count",
      message: "到達階層に対して遺物数が過大です。",
    };
  }

  return { ok: true };
}

export function detectSuspiciousRun(
  input: Pick<
    RankingValidationInput,
    "reachedFloor" | "maxDamage" | "relicIds" | "cleared"
  >,
  proof?: RunProofSummary
): { isFlagged: boolean; reasons: string[] } {
  const reasons: string[] = [];
  const isInf = !Number.isFinite(input.maxDamage) && input.maxDamage > 0;
  const relicCount = Array.isArray(input.relicIds) ? input.relicIds.length : 0;

  if ((isInf || input.maxDamage >= 1e30) && input.reachedFloor <= 2 && relicCount === 0) {
    reasons.push("low_floor_extreme_damage");
  } else if (isInf && input.reachedFloor < 7 && relicCount <= 1) {
    reasons.push("early_infinity_damage");
  }

  if (proof) {
    if (
      !Number.isInteger(proof.deckSize) ||
      proof.deckSize < 6 ||
      proof.deckSize > 80
    ) {
      reasons.push("invalid_deck_size");
    }
    if (proof.relicCount !== relicCount) {
      reasons.push("relic_count_mismatch");
    }
    if (
      !Number.isInteger(proof.encounteredEnemyCount) ||
      proof.encounteredEnemyCount < 1
    ) {
      reasons.push("missing_enemy_encounters");
    }
  }

  return {
    isFlagged: reasons.length > 0,
    reasons,
  };
}

export function sanitizeRunHistoryEntry(
  raw: Partial<SanitizedRunHistory> | null | undefined,
  catalog: ValidationCatalog
): SanitizedRunHistory | null {
  if (!raw || typeof raw !== "object") return null;
  if (typeof raw.id !== "string" || !SAFE_RUN_ID_REGEX.test(raw.id.trim())) {
    return null;
  }
  if (typeof raw.stageId !== "string" || !VALID_STAGE_SET.has(raw.stageId)) {
    return null;
  }
  if (
    typeof raw.reachedFloor !== "number" ||
    !Number.isFinite(raw.reachedFloor) ||
    raw.reachedFloor < 1 ||
    raw.reachedFloor > 9999
  ) {
    return null;
  }

  const reachedFloor = Math.floor(raw.reachedFloor);
  const cleared = Boolean(raw.cleared);
  const minClearFloor = STAGE_MIN_CLEAR_FLOORS[raw.stageId as ValidStageId];
  if (cleared && reachedFloor < minClearFloor) {
    return null;
  }

  if (typeof raw.maxDamage !== "number" || Number.isNaN(raw.maxDamage) || raw.maxDamage < 0) {
    return null;
  }

  const relicCheck = sanitizeRelicIds(
    raw.relicIds,
    catalog.validRelicIds,
    catalog.repeatableRelicIds
  );
  if (relicCheck.invalidIds.length > 0 || relicCheck.duplicateNonRepeatable.length > 0) {
    return null;
  }

  const maxPlausibleRelics = Math.min(100, reachedFloor * 3 + 2);
  if (relicCheck.valid.length > maxPlausibleRelics) {
    return null;
  }

  const isDaily = Boolean(raw.isDaily);
  const dailyDate =
    isDaily && typeof raw.dailyDate === "string" && DATE_KEY_REGEX.test(raw.dailyDate)
      ? raw.dailyDate
      : isDaily && typeof raw.createdAt === "string" && !Number.isNaN(Date.parse(raw.createdAt))
        ? raw.createdAt.slice(0, 10)
        : null;

  return {
    id: raw.id.trim(),
    stageId: raw.stageId,
    stageName:
      typeof raw.stageName === "string" && raw.stageName.trim()
        ? raw.stageName.trim().slice(0, 40)
        : raw.stageId,
    isDaily,
    dailyDate,
    cleared,
    reachedFloor,
    maxDamage: Number.isFinite(raw.maxDamage) ? Math.floor(raw.maxDamage) : Infinity,
    relicIds: relicCheck.valid,
    createdAt:
      typeof raw.createdAt === "string" && !Number.isNaN(Date.parse(raw.createdAt))
        ? raw.createdAt
        : "2026-01-01T00:00:00.000Z",
  };
}
