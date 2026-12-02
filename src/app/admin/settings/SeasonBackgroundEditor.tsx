"use client";

import { Plus, Trash2 } from "lucide-react";
import {
  SEASON_KEYS,
  SEASON_LABELS,
  makeSeasonSet,
  type SeasonBackgroundSet,
  type SeasonBackgrounds,
  type SeasonKey,
} from "@/lib/season-backgrounds";

interface Props {
  value: SeasonBackgrounds;
  onChange: (value: SeasonBackgrounds) => void;
}

export default function SeasonBackgroundEditor({ value, onChange }: Props) {
  const updateSet = (season: SeasonKey, id: string, patch: Partial<SeasonBackgroundSet>) => {
    onChange({
      ...value,
      [season]: value[season].map((item) => (item.id === id ? { ...item, ...patch } : item)),
    });
  };

  const addSet = (season: SeasonKey) => {
    onChange({ ...value, [season]: [...value[season], makeSeasonSet(season)] });
  };

  const removeSet = (season: SeasonKey, id: string) => {
    onChange({ ...value, [season]: value[season].filter((item) => item.id !== id) });
  };

  return (
    <div>
      <p className="mb-4 text-xs leading-5 text-adm-text-tertiary">
        每个季节可以配置多套背景，前台每次进入会随机选一套。图片和自定义 CSS
        至少填写一个；全部留空时使用内置四季动画背景。
      </p>

      <div className="space-y-4">
        {SEASON_KEYS.map((season) => (
          <div key={season} className="rounded-xl border border-adm-border bg-adm-bg/40 p-3">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium text-adm-text">{SEASON_LABELS[season]}</span>
                <span className="rounded-full bg-adm-card px-2 py-0.5 text-[11px] text-adm-text-tertiary">
                  {value[season].length} 套
                </span>
              </div>
              <button
                type="button"
                onClick={() => addSet(season)}
                className="flex items-center gap-1 rounded-lg border border-adm-border px-2.5 py-1.5 text-xs text-adm-text transition-colors hover:bg-adm-hover"
              >
                <Plus className="h-3.5 w-3.5" />
                添加一套
              </button>
            </div>

            {value[season].length === 0 ? (
              <p className="py-3 text-center text-xs text-adm-text-tertiary">
                暂无自定义背景，使用内置{SEASON_LABELS[season]}动画
              </p>
            ) : (
              <div className="space-y-3">
                {value[season].map((item) => (
                  <div key={item.id} className="rounded-lg border border-adm-border bg-adm-card p-3">
                    <div className="mb-2 flex items-center gap-2">
                      <input
                        value={item.name}
                        onChange={(e) => updateSet(season, item.id, { name: e.target.value })}
                        placeholder="名称，例如：雪夜木屋"
                        className="min-w-0 flex-1 rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text focus:border-adm-text-secondary focus:outline-none"
                      />
                      <label className="flex shrink-0 items-center gap-1.5 text-xs text-adm-text-secondary">
                        <input
                          type="checkbox"
                          checked={item.enabled}
                          onChange={(e) => updateSet(season, item.id, { enabled: e.target.checked })}
                          className="h-3.5 w-3.5 rounded border-adm-border text-adm-primary"
                        />
                        启用
                      </label>
                      <button
                        type="button"
                        onClick={() => removeSet(season, item.id)}
                        className="shrink-0 rounded-lg p-2 text-adm-text-tertiary transition-colors hover:bg-red-500/10 hover:text-red-500"
                        aria-label="删除这套背景"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="mb-2 flex items-center gap-2">
                      <input
                        value={item.imageUrl}
                        onChange={(e) => updateSet(season, item.id, { imageUrl: e.target.value })}
                        placeholder="背景图片地址，例如 /uploads/bg/winter.jpg"
                        className="min-w-0 flex-1 rounded-lg border border-adm-border bg-adm-input px-3 py-2 text-sm text-adm-text focus:border-adm-text-secondary focus:outline-none"
                      />
                      {item.imageUrl && (
                        <span
                          className="h-9 w-14 shrink-0 rounded-md border border-adm-border bg-cover bg-center"
                          style={{ backgroundImage: `url("${item.imageUrl}")` }}
                        />
                      )}
                    </div>

                    <textarea
                      value={item.css}
                      onChange={(e) => updateSet(season, item.id, { css: e.target.value })}
                      rows={3}
                      placeholder={`.season-custom-bg {\n  background: linear-gradient(180deg, #0b1220, #1e293b);\n}`}
                      className="w-full resize-y rounded-lg border border-adm-border bg-adm-input px-3 py-2 font-mono text-xs leading-5 text-adm-text focus:border-adm-text-secondary focus:outline-none"
                    />
                    <p className="mt-1.5 text-[11px] text-adm-text-tertiary">
                      自定义 CSS 可作用于 <code className="rounded bg-adm-bg px-1">.season-custom-bg</code>
                      ；图片和 CSS 会一起生效。
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
