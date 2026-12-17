export interface FormattedBigNumber {
  text: string;
  tier: "normal" | "man" | "oku" | "cho" | "kei" | "gai" | "muryo";
  colorClass: string;
  shakeLevel: 0 | 1 | 2 | 3;
}

const JAPANESE_UNITS: {
  threshold: number;
  unit: string;
  tier: FormattedBigNumber["tier"];
}[] = [
  { threshold: 1e68, unit: "無量大数", tier: "muryo" },
  { threshold: 1e64, unit: "不可思議", tier: "muryo" },
  { threshold: 1e60, unit: "那由他", tier: "muryo" },
  { threshold: 1e56, unit: "阿僧祇", tier: "muryo" },
  { threshold: 1e52, unit: "恒河沙", tier: "gai" },
  { threshold: 1e48, unit: "極", tier: "gai" },
  { threshold: 1e44, unit: "載", tier: "gai" },
  { threshold: 1e40, unit: "正", tier: "gai" },
  { threshold: 1e36, unit: "澗", tier: "gai" },
  { threshold: 1e32, unit: "溝", tier: "gai" },
  { threshold: 1e28, unit: "穣", tier: "gai" },
  { threshold: 1e24, unit: "𥝱", tier: "gai" },
  { threshold: 1e20, unit: "垓", tier: "gai" },
  { threshold: 1e16, unit: "京", tier: "kei" },
  { threshold: 1e12, unit: "兆", tier: "cho" },
  { threshold: 1e8, unit: "億", tier: "oku" },
  { threshold: 1e4, unit: "万", tier: "man" },
];

export function formatJapaneseNumber(raw: number): FormattedBigNumber {
  if (Number.isNaN(raw)) {
    return {
      text: "0",
      tier: "normal",
      colorClass: "text-[#ECE6D8]",
      shakeLevel: 0,
    };
  }
  if (!Number.isFinite(raw)) {
    return {
      text: raw > 0 ? "Inf" : "0",
      tier: "muryo",
      colorClass: "text-[#C93A2B]",
      shakeLevel: 3,
    };
  }
  if (raw >= 1e72) {
    return {
      text: raw.toExponential(2).replace("+", ""),
      tier: "muryo",
      colorClass: "text-[#C93A2B]",
      shakeLevel: 3,
    };
  }

  const value = Math.max(0, Math.floor(raw));
  if (value < 10_000) {
    return {
      text: value.toLocaleString("ja-JP"),
      tier: "normal",
      colorClass: "text-[#ECE6D8]",
      shakeLevel: 0,
    };
  }

  for (const entry of JAPANESE_UNITS) {
    if (value >= entry.threshold) {
      const scaled = value / entry.threshold;
      const formatted =
        scaled >= 100
          ? Math.floor(scaled).toLocaleString("ja-JP")
          : scaled >= 10
            ? scaled.toFixed(1).replace(/\.0$/, "")
            : scaled.toFixed(2).replace(/\.00$/, "");

      const colorMap: Record<FormattedBigNumber["tier"], string> = {
        normal: "text-[#ECE6D8]",
        man: "text-[#E3B94E]",
        oku: "text-[#E88A38]",
        cho: "text-[#E05A47]",
        kei: "text-[#F07167]",
        gai: "text-[#F4D06F]",
        muryo: "text-[#C93A2B]",
      };
      const shakeMap: Record<FormattedBigNumber["tier"], 0 | 1 | 2 | 3> = {
        normal: 0,
        man: 0,
        oku: 1,
        cho: 1,
        kei: 2,
        gai: 2,
        muryo: 3,
      };
      return {
        text: `${formatted}${entry.unit}`,
        tier: entry.tier,
        colorClass: colorMap[entry.tier],
        shakeLevel: shakeMap[entry.tier],
      };
    }
  }

  return {
    text: value.toLocaleString("ja-JP"),
    tier: "normal",
    colorClass: "text-[#ECE6D8]",
    shakeLevel: 0,
  };
}

/** Deterministic 32-bit FNV-1a hash for consistent UR generation & daily seeds */
export function hashStringToSeed(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** Seeded PRNG (Mulberry32) */
export function createSeededRng(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

export function getTodayJstDateKey(date: Date = new Date()): string {
  const jst = new Date(date.getTime() + 9 * 60 * 60 * 1000);
  return jst.toISOString().slice(0, 10);
}

/** Formats finite non-negative integers with 3-digit comma separators. */
export function formatIntegerWithCommas(raw: number): string {
  if (Number.isNaN(raw)) return "0";
  if (!Number.isFinite(raw)) return raw > 0 ? "Inf" : "0";
  return Math.max(0, Math.floor(raw)).toLocaleString("ja-JP");
}

/**
 * Formats defense-comparison numbers (player HP, shield, incoming enemy attack,
 * and unblocked damage forecast) in one matching exact comma-separated unit up to 1e12.
 */
export function formatDefenseMetricNumber(raw: number): string {
  if (Number.isNaN(raw)) return "0";
  if (!Number.isFinite(raw)) return raw > 0 ? "Inf" : "0";
  if (raw >= 1e12) {
    return raw.toExponential(2).replace("+", "");
  }
  return Math.max(0, Math.floor(raw)).toLocaleString("ja-JP");
}

/**
 * Replaces any embedded integer or scientific-notation token (e.g. `1.01e+24`)
 * in an enemy intent label using unified defense metric formatting.
 */
export function formatEnemyIntentLabel(label: string, value: number): string {
  const formatted = formatDefenseMetricNumber(value);
  if (/\d[\d,.]*(?:[eE][+-]?\d+)?/.test(label)) {
    return label.replace(/\d[\d,.]*(?:[eE][+-]?\d+)?/, formatted);
  }
  return `${label} ${formatted}`;
}

/** Formats `part / total` as a concise percentage string (0%〜100%, <1% for tiny positives). */
export function formatPercentOfRemaining(part: number, total: number): string {
  if (!Number.isFinite(part) || !Number.isFinite(total) || total <= 0 || part <= 0) {
    return "0%";
  }
  const pct = Math.min(100, (part / total) * 100);
  if (pct >= 100) return "100%";
  if (pct >= 10) return `${Math.round(pct)}%`;
  if (pct >= 1) return `${pct.toFixed(1)}%`;
  return "<1%";
}

/**
 * Formats combat decision numbers consistently across enemy HP, damage previews,
 * and multiplier HUD: once a battle crosses 1e72, switches all large numbers (>=1e4)
 * to scientific notation so players can compare orders of magnitude directly.
 */
export function formatCombatAlignedNumber(
  raw: number,
  preferScientific: boolean
): string {
  if (
    preferScientific &&
    Number.isFinite(raw) &&
    raw >= 10_000
  ) {
    return raw.toExponential(2).replace("+", "");
  }
  return formatJapaneseNumber(raw).text;
}

/** Computes non-negative elapsed milliseconds from a start epoch timestamp. */
export function measureElapsedMs(
  startedAtMs: number | null | undefined
): number | null {
  if (typeof startedAtMs !== "number" || !Number.isFinite(startedAtMs)) {
    return null;
  }
  return Math.max(0, Math.round(Date.now() - startedAtMs));
}

/** Formats elapsed duration in milliseconds into concise Japanese speedrun units. */
export function formatDurationMs(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms) || ms < 0) return "--";
  if (ms < 60_000) {
    return `${(ms / 1000).toFixed(1)}秒`;
  }
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  if (hours > 0) {
    return `${hours}時間${String(minutes).padStart(2, "0")}分${String(seconds).padStart(2, "0")}秒`;
  }
  return `${minutes}分${String(seconds).padStart(2, "0")}秒`;
}
