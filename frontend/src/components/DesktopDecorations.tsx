"use client";

import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { getImageUrl, useSiteSettings } from "@/lib/site-settings-store";
import type { SeasonBackgroundSet } from "@/lib/season-backgrounds";

type Season = "spring" | "summer" | "autumn" | "winter";

const rand = (min: number, max: number) => min + Math.random() * (max - min);

function buildFlakes() {
  return Array.from({ length: 54 }, () => ({
    left: `${rand(0, 100)}%`,
    size: rand(1.8, 6),
    duration: rand(9, 21),
    delay: -rand(0, 20),
    drift: rand(-70, 70),
    opacity: rand(0.25, 0.85),
    blur: Math.random() < 0.18 ? rand(0.5, 2) : 0,
  }));
}

function buildMaples() {
  return Array.from({ length: 32 }, () => ({
    left: `${rand(0, 98)}%`,
    size: rand(10, 25),
    duration: rand(8, 18),
    delay: -rand(0, 16),
    drift: rand(30, 140),
    rotate: rand(0, 360),
    opacity: rand(0.3, 0.85),
  }));
}

function buildPetals() {
  return Array.from({ length: 22 }, () => ({
    left: `${rand(0, 100)}%`,
    size: rand(3, 8),
    duration: rand(10, 21),
    delay: -rand(0, 18),
    drift: rand(-16, 62),
    opacity: rand(0.25, 0.7),
  }));
}

function buildWind() {
  return Array.from({ length: 10 }, () => ({
    top: `${rand(16, 62)}%`,
    width: rand(80, 260),
    delay: -rand(0, 8),
    duration: rand(3.6, 8),
  }));
}

function buildSummerLeaves() {
  return Array.from({ length: 18 }, () => ({
    top: `${rand(20, 74)}%`,
    size: rand(7, 14),
    delay: -rand(0, 10),
    duration: rand(5, 11),
  }));
}

function buildSaplings() {
  const edges = [rand(4, 13), rand(15, 25), rand(76, 86), rand(87, 94)];
  return edges.map((left) => ({
    left: `${left}%`,
    scale: rand(0.6, 1.05),
    delay: rand(0, 1.3),
  }));
}

function buildTrees() {
  return [
    { side: "left" as const, offset: rand(0, 14), scale: rand(0.78, 1.08), delay: rand(0, 1.2) },
    { side: "right" as const, offset: rand(0, 14), scale: rand(0.68, 1.02), delay: rand(0.5, 1.8) },
  ];
}

function buildSnowmen() {
  const leftSide = Math.random() > 0.5;
  const base = leftSide ? rand(6, 12) : rand(78, 84);
  const count = Math.random() > 0.45 ? 3 : 4;
  return Array.from({ length: count }, (_, i) => ({
    left: `${base + i * rand(2.6, 3.8)}%`,
    scale: count === 3 ? [0.95, 0.7, 0.5][i] : [0.98, 0.78, 0.6, 0.45][i],
    delay: rand(0, 1.8),
    flip: Math.random() > 0.5,
  }));
}

function buildPines() {
  return Array.from({ length: 7 }, (_, i) => ({
    left: `${i < 4 ? rand(1, 26) : rand(72, 96)}%`,
    bottom: `${rand(0, 7)}%`,
    width: rand(70, 150),
    opacity: rand(0.35, 0.72),
    delay: rand(0, 1.8),
  }));
}

function buildStars() {
  return Array.from({ length: 34 }, () => ({
    left: `${rand(1, 99)}%`,
    top: `${rand(2, 48)}%`,
    size: rand(1, 2.4),
    opacity: rand(0.25, 0.8),
    delay: -rand(0, 5),
  }));
}

type SceneData = {
  flakes: ReturnType<typeof buildFlakes>;
  maples: ReturnType<typeof buildMaples>;
  petals: ReturnType<typeof buildPetals>;
  wind: ReturnType<typeof buildWind>;
  summerLeaves: ReturnType<typeof buildSummerLeaves>;
  saplings: ReturnType<typeof buildSaplings>;
  trees: ReturnType<typeof buildTrees>;
  snowmen: ReturnType<typeof buildSnowmen>;
  pines: ReturnType<typeof buildPines>;
  stars: ReturnType<typeof buildStars>;
};

function makeScene(): SceneData {
  return {
    flakes: buildFlakes(),
    maples: buildMaples(),
    petals: buildPetals(),
    wind: buildWind(),
    summerLeaves: buildSummerLeaves(),
    saplings: buildSaplings(),
    trees: buildTrees(),
    snowmen: buildSnowmen(),
    pines: buildPines(),
    stars: buildStars(),
  };
}

function getSeasonFromMonth(month: number): Season {
  if (month >= 3 && month <= 5) return "spring";
  if (month >= 6 && month <= 8) return "summer";
  if (month >= 9 && month <= 11) return "autumn";
  return "winter";
}

function SnowMountains() {
  return (
    <svg
      className="snow-mountains absolute inset-x-0 bottom-0 h-[52vh] w-full"
      viewBox="0 0 1440 320"
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 280 L120 210 L235 258 L330 172 L440 240 L545 188 L660 266 L790 176 L900 246 L1020 196 L1140 258 L1260 190 L1440 272 L1440 320 L0 320 Z"
        fill="rgba(148, 163, 184, 0.16)"
      />
      <path
        d="M0 300 L150 240 L265 278 L385 208 L500 264 L610 224 L735 282 L860 214 L980 270 L1090 232 L1210 282 L1330 226 L1440 286 L1440 320 L0 320 Z"
        fill="rgba(226, 232, 240, 0.22)"
      />
      <path
        d="M330 172 L355 190 L392 183 L440 240 L400 238 L368 218 L340 236 L300 232 Z"
        fill="rgba(248, 250, 252, 0.62)"
      />
      <path
        d="M790 176 L817 198 L852 190 L900 246 L858 241 L824 220 L792 240 L752 236 Z"
        fill="rgba(248, 250, 252, 0.55)"
      />
      <path
        d="M1020 196 L1046 215 L1078 208 L1140 258 L1096 252 L1060 232 L1028 248 L992 244 Z"
        fill="rgba(248, 250, 252, 0.5)"
      />
    </svg>
  );
}

function Snowman({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 120 170" fill="none" aria-hidden="true">
      <ellipse cx="60" cy="155" rx="43" ry="7" fill="currentColor" opacity="0.16" />
      <circle cx="60" cy="112" r="38" fill="#f8fafc" stroke="#dbeafe" strokeWidth="1.5" />
      <circle cx="60" cy="73" r="27" fill="#f8fafc" stroke="#dbeafe" strokeWidth="1.5" />
      <circle cx="60" cy="43" r="19" fill="#f8fafc" stroke="#dbeafe" strokeWidth="1.5" />
      <path d="M33 108 C18 99 12 86 9 72" stroke="#a16207" strokeWidth="3" strokeLinecap="round" />
      <path d="M87 108 C102 99 108 86 111 72" stroke="#a16207" strokeWidth="3" strokeLinecap="round" />
      <path d="M42 43 L78 43 L73 31 L47 31 Z" fill="#334155" />
      <rect x="45" y="27" width="30" height="5" rx="2.5" fill="#1e293b" />
      <circle cx="53" cy="41" r="2.2" fill="#334155" />
      <circle cx="67" cy="41" r="2.2" fill="#334155" />
      <path d="M60 46 L74 51 L60 55 Z" fill="#fb923c" />
      <path d="M38 88 C49 95 71 95 82 88" stroke="#fb7185" strokeWidth="5" strokeLinecap="round" />
      <path d="M74 92 L80 112" stroke="#fb7185" strokeWidth="4" strokeLinecap="round" />
      <circle cx="60" cy="100" r="2" fill="#cbd5e1" />
      <circle cx="60" cy="112" r="2" fill="#cbd5e1" />
      <circle cx="60" cy="124" r="2" fill="#cbd5e1" />
    </svg>
  );
}

function PineTree({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 100 190" fill="none" aria-hidden="true">
      <rect x="47" y="150" width="6" height="34" rx="2" fill="#3f3f46" />
      <path d="M50 8 L82 68 L66 64 L88 112 L68 108 L92 154 L8 154 L32 108 L12 112 L34 64 L18 68 Z" fill="#14532d" />
      <path d="M50 8 L82 68 L66 64 L74 82 L50 62 L26 82 L34 64 L18 68 Z" fill="#e2e8f0" opacity="0.88" />
      <path d="M12 112 L68 108 L92 154 L8 154 Z" fill="#166534" />
      <path d="M16 114 L52 98 L68 108 L92 154 L8 154 Z" fill="#f1f5f9" opacity="0.75" />
    </svg>
  );
}

function WinterCabin({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 180 140" fill="none" aria-hidden="true">
      <ellipse cx="90" cy="132" rx="78" ry="7" fill="rgba(148,163,184,0.22)" />
      <path d="M32 62 L90 20 L148 62 L148 128 L32 128 Z" fill="#78350f" />
      <path d="M23 66 L90 17 L157 66 L148 74 L90 32 L32 74 Z" fill="#f8fafc" />
      <path d="M28 65 L90 22 L152 65" stroke="#cbd5e1" strokeWidth="3" />
      <rect x="43" y="72" width="94" height="48" rx="3" fill="#92400e" opacity="0.6" />
      <rect x="62" y="82" width="26" height="24" rx="2" fill="#fbbf24" />
      <path d="M62 94 L88 94 M75 82 L75 106" stroke="#92400e" strokeWidth="2" />
      <rect x="108" y="84" width="20" height="36" rx="1" fill="#451a03" />
      <circle cx="123" cy="103" r="1.5" fill="#fbbf24" />
      <rect x="132" y="24" width="10" height="27" fill="#57534e" />
      <path d="M128 24 L146 24 L137 15 Z" fill="#f1f5f9" />
    </svg>
  );
}
function Sapling({ style }: { style?: CSSProperties }) {
  return (
    <svg className="season-sprout" style={style} viewBox="0 0 100 150" fill="none" aria-hidden="true">
      <path d="M50 146 C49 118 51 88 50 45" stroke="#4ade80" strokeWidth="3.5" strokeLinecap="round" />
      <path d="M50 92 C38 82 28 82 18 88" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M50 74 C62 63 74 64 84 71" stroke="#22c55e" strokeWidth="2.5" strokeLinecap="round" />
      <ellipse cx="17" cy="85" rx="12" ry="7" transform="rotate(-24 17 85)" fill="#86efac" />
      <ellipse cx="85" cy="68" rx="12" ry="7" transform="rotate(26 85 68)" fill="#86efac" />
      <ellipse cx="43" cy="48" rx="10" ry="6" transform="rotate(-30 43 48)" fill="#4ade80" />
      <ellipse cx="57" cy="36" rx="9" ry="5.5" transform="rotate(28 57 36)" fill="#4ade80" />
      <ellipse cx="50" cy="29" rx="8" ry="5" fill="#bbf7d0" />
    </svg>
  );
}

function Tree({ variant, className = "" }: { variant: "summer" | "autumn"; className?: string }) {
  const leafy = variant === "summer" ? "#22c55e" : "#f97316";
  const light = variant === "summer" ? "#86efac" : "#fdba74";
  return (
    <svg className={className} viewBox="0 0 220 280" fill="none" aria-hidden="true">
      <path d="M110 272 C108 220 110 180 110 122" stroke="#57534e" strokeWidth="8" strokeLinecap="round" />
      <path d="M110 185 C90 165 70 158 45 154" stroke="#57534e" strokeWidth="5" strokeLinecap="round" />
      <path d="M110 205 C130 184 153 175 178 168" stroke="#57534e" strokeWidth="5" strokeLinecap="round" />
      <g className="season-canopy">
        <circle cx="74" cy="112" r="42" fill={leafy} opacity="0.9" />
        <circle cx="120" cy="82" r="50" fill={leafy} opacity="0.88" />
        <circle cx="166" cy="116" r="40" fill={leafy} opacity="0.86" />
        <circle cx="112" cy="132" r="46" fill={leafy} opacity="0.92" />
        <circle cx="66" cy="135" r="30" fill={light} opacity="0.8" />
        <circle cx="154" cy="144" r="28" fill={light} opacity="0.75" />
      </g>
    </svg>
  );
}

function MapleLeaf({ className = "", style }: { className?: string; style?: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M12 1.8l2.2 5.1 4.1-2.1-1.1 4.7 5.6.3-4.2 3.4 3.3 3.4-5.3.7 1.6 5-5.2-2.2L12 22.4l-1-2.3-5.2 2.2 1.6-5-5.3-.7 3.3-3.4L1.2 9.8l5.6-.3-1.1-4.7 4.1 2.1z" />
    </svg>
  );
}

export default function DesktopDecorations() {
  const [customSet, setCustomSet] = useState<SeasonBackgroundSet | null>(null);
  const seasonBackgrounds = useSiteSettings((s) => s.seasonBackgrounds);
  const fetchSettings = useSiteSettings((s) => s.fetchSettings);
  const [season, setSeason] = useState<Season | null>(null);
  const [scene, setScene] = useState<SceneData | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const query = params.get("season");
    const next: Season =
      query === "spring" || query === "summer" || query === "autumn" || query === "winter"
        ? query
        : getSeasonFromMonth(new Date().getMonth() + 1);
    setSeason(next);
    setScene(makeScene());
  }, []);

  useEffect(() => {
    fetchSettings();
  }, [fetchSettings]);

  useEffect(() => {
    if (!season) return;
    const sets = (seasonBackgrounds[season] || []).filter(
      (item) => item.enabled && (item.imageUrl || item.css)
    );
    setCustomSet(
      sets.length > 0 ? sets[Math.floor(Math.random() * sets.length)] : null
    );
  }, [season, seasonBackgrounds]);

  if (!season || !scene) return null;

  if (customSet) {
    const image = customSet.imageUrl ? getImageUrl(customSet.imageUrl) : "";
    return (
      <div
        className="season-custom-scene pointer-events-none fixed inset-0 hidden overflow-hidden md:block"
        aria-hidden="true"
        data-season={season}
      >
        <div
          className="season-custom-bg absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={image ? { backgroundImage: `url("${image.replace(/"/g, "%22")}")` } : undefined}
        />
        {customSet.css && <style>{customSet.css}</style>}
      </div>
    );
  }

  return (
    <div
      className={`season-scene season-${season} pointer-events-none fixed inset-0 hidden overflow-hidden md:block`}
      aria-hidden="true"
      data-season={season}
    >
      <div className="season-sky absolute inset-0" />

      {season === "winter" && (
        <>
          <div className="winter-moon absolute right-[13%] top-[9%] h-20 w-20 rounded-full" />
          {scene.stars.map((star, index) => (
            <span
              key={`star-${index}`}
              className="winter-star"
              style={{
                left: star.left,
                top: star.top,
                width: star.size,
                height: star.size,
                opacity: star.opacity,
                animationDelay: `${star.delay}s`,
              }}
            />
          ))}
          <SnowMountains />
          {scene.pines.map((pine, index) => (
            <PineTree
              key={`pine-${index}`}
              className="winter-pine absolute"
              style={{
                left: pine.left,
                bottom: pine.bottom,
                width: pine.width,
                height: pine.width * 1.9,
                opacity: pine.opacity,
                animationDelay: `${pine.delay}s`,
              }}
            />
          ))}
          <WinterCabin
            className="winter-cabin absolute bottom-6"
            style={{
              left: parseFloat(scene.snowmen[0].left) < 50 ? undefined : "8%",
              right: parseFloat(scene.snowmen[0].left) < 50 ? "8%" : undefined,
              width: 168,
              height: 131,
            }}
          />
          <div className="snow-ground absolute inset-x-0 bottom-0 h-44" />
          {scene.flakes.map((flake, index) => (
            <span
              key={index}
              className="snowflake"
              style={
                {
                  left: flake.left,
                  width: flake.size,
                  height: flake.size,
                  opacity: flake.opacity,
                  filter: flake.blur ? `blur(${flake.blur}px)` : undefined,
                  animationDuration: `${flake.duration}s`,
                  animationDelay: `${flake.delay}s`,
                  "--snow-drift": `${flake.drift}px`,
                } as CSSProperties
              }
            />
          ))}
          {scene.snowmen.map((snowman, index) => (
            <div
              key={index}
              className="snowman-bob absolute bottom-6 opacity-75 dark:opacity-80"
              style={{
                left: snowman.left,
                width: 120 * snowman.scale,
                height: 170 * snowman.scale,
                animationDelay: `${snowman.delay}s`,
              }}
            >
              <Snowman className="h-full w-full" />
            </div>
          ))}
        </>
      )}

      {season === "spring" && (
        <>
          <div className="spring-glow absolute -right-24 top-0 h-80 w-80 rounded-full" />
          <div className="spring-ground absolute inset-x-0 bottom-0 h-44" />
          {scene.saplings.map((tree, index) => (
            <Sapling
              key={index}
              style={
                {
                  left: tree.left,
                  bottom: "8px",
                  width: 100 * tree.scale,
                  height: 150 * tree.scale,
                  animationDelay: `${tree.delay}s`,
                } as CSSProperties
              }
            />
          ))}
          {scene.petals.map((petal, index) => (
            <span
              key={index}
              className="spring-petal"
              style={
                {
                  left: petal.left,
                  width: petal.size,
                  height: petal.size,
                  opacity: petal.opacity,
                  animationDuration: `${petal.duration}s`,
                  animationDelay: `${petal.delay}s`,
                  "--snow-drift": `${petal.drift}px`,
                } as CSSProperties
              }
            />
          ))}
          <div className="absolute inset-x-0 bottom-0 h-16 season-grass" />
        </>
      )}

      {season === "summer" && (
        <>
          <div className="summer-glow absolute -right-28 -top-20 h-96 w-96 rounded-full" />
          <div className="summer-ground absolute inset-x-0 bottom-0 h-40" />
          {scene.trees.map((tree, index) => (
            <Tree
              key={index}
              variant="summer"
              className={`season-tree summer-tree absolute bottom-2 h-[250px] w-[198px] ${
                tree.side === "left" ? "-left-8" : "-right-8"
              }`}
            />
          ))}
          {scene.wind.map((line, index) => (
            <span
              key={index}
              className="wind-line"
              style={
                {
                  top: line.top,
                  width: line.width,
                  animationDelay: `${line.delay}s`,
                  animationDuration: `${line.duration}s`,
                } as CSSProperties
              }
            />
          ))}
          {scene.summerLeaves.map((leaf, index) => (
            <span
              key={`leaf-${index}`}
              className="summer-leaf"
              style={
                {
                  top: leaf.top,
                  width: leaf.size,
                  height: leaf.size * 0.62,
                  animationDelay: `${leaf.delay}s`,
                  animationDuration: `${leaf.duration}s`,
                } as CSSProperties
              }
            />
          ))}
          <div className="absolute inset-x-0 bottom-0 h-16 season-grass summer-grass" />
        </>
      )}

      {season === "autumn" && (
        <>
          <div className="autumn-glow absolute -left-24 top-0 h-80 w-80 rounded-full" />
          <div className="autumn-ground absolute inset-x-0 bottom-0 h-44" />
          {scene.trees.map((tree, index) => (
            <Tree
              key={index}
              variant="autumn"
              className={`season-tree autumn-tree absolute bottom-1 h-[260px] w-[205px] ${
                tree.side === "left" ? "-left-8" : "-right-8"
              }`}
            />
          ))}
          {scene.maples.map((leaf, index) => (
            <MapleLeaf
              key={index}
              className="maple-leaf"
              style={
                {
                  left: leaf.left,
                  width: leaf.size,
                  height: leaf.size,
                  opacity: leaf.opacity,
                  animationDuration: `${leaf.duration}s`,
                  animationDelay: `${leaf.delay}s`,
                  "--leaf-drift": `${leaf.drift}px`,
                  "--leaf-rotate": `${leaf.rotate}deg`,
                } as CSSProperties
              }
            />
          ))}
          <div className="absolute inset-x-0 bottom-0 h-12 autumn-leaves-ground" />
        </>
      )}
    </div>
  );
}
