export type SeasonKey = "spring" | "summer" | "autumn" | "winter";

export interface SeasonBackgroundSet {
  id: string;
  name: string;
  imageUrl: string;
  css: string;
  enabled: boolean;
}

export type SeasonBackgrounds = Record<SeasonKey, SeasonBackgroundSet[]>;

export const SEASON_KEYS: SeasonKey[] = ["spring", "summer", "autumn", "winter"];

export const SEASON_LABELS: Record<SeasonKey, string> = {
  spring: "春天",
  summer: "夏天",
  autumn: "秋天",
  winter: "冬天",
};

export function emptySeasonBackgrounds(): SeasonBackgrounds {
  return { spring: [], summer: [], autumn: [], winter: [] };
}

/** 后端可能返回 JSON 字符串或已经解析的对象。 */
export function parseSeasonBackgrounds(value: unknown): SeasonBackgrounds {
  let raw: unknown = value;
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      return emptySeasonBackgrounds();
    }
  }
  if (!raw || typeof raw !== "object") return emptySeasonBackgrounds();

  const result = emptySeasonBackgrounds();
  for (const season of SEASON_KEYS) {
    const list = (raw as Record<string, unknown>)[season];
    if (!Array.isArray(list)) continue;
    result[season] = list
      .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
      .map((item, index) => ({
        id: typeof item.id === "string" ? item.id : `${season}-${index}`,
        name: typeof item.name === "string" ? item.name : "",
        imageUrl: typeof item.imageUrl === "string" ? item.imageUrl : "",
        css: typeof item.css === "string" ? item.css : "",
        enabled: item.enabled !== false,
      }))
      .filter((item) => item.imageUrl || item.css);
  }
  return result;
}

export function makeSeasonSet(season: SeasonKey): SeasonBackgroundSet {
  return {
    id: `${season}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    name: "",
    imageUrl: "",
    css: "",
    enabled: true,
  };
}
