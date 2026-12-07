import { RELIC_LIST } from "@/data/relics";
import { getTodayJstDateKey } from "@/lib/bignum";
import type { ValidationCatalog } from "@/lib/rankingValidation";

export const VALID_RELIC_ID_SET = new Set<string>(RELIC_LIST.map((r) => r.id));

export const REPEATABLE_RELIC_ID_SET = new Set<string>(
  RELIC_LIST.filter((r) => r.isRepeatable).map((r) => r.id)
);

export function getValidationCatalog(): ValidationCatalog {
  return {
    validRelicIds: VALID_RELIC_ID_SET,
    repeatableRelicIds: REPEATABLE_RELIC_ID_SET,
    todayJstDateKey: getTodayJstDateKey(),
  };
}
