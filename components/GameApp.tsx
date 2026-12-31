"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { catalogCounts, getCatalog } from "@/game/catalog";
import { createSave, emptyAttributes, pointsSpent, debuffPoints, BASE_POINTS, ATTR_MAX, ATTR_MIN } from "@/game/hero";
import { ATTRIBUTE_SV, CLASS_SV, DEBUFFS, RACE_SV, catalogItemNames, itemClass, itemClassLabel, itemShortStat, itemStatLines, plainName, splitNamedText } from "@/game/names";
import { countExplored } from "@/game/fog";
import { drawEmptySlot, drawFullMap, drawItemIcon, drawMenuIcon, drawMinimap, drawWorld, type MapCamera } from "@/game/render";
import { loadLocalSave, localLeaderboard, writeLocalSave, type LeaderRow } from "@/game/save";
import { BAG_CAPACITY, GOLD_SLOT_ID, createSim, modeLabel, placeLabel, recoveryLabel, setSimView, stepSim, type ShopVisit, type Sim } from "@/game/sim";
import { shopPrice } from "@/game/shops";
import { isInsideHouse } from "@/game/world";
import { ATTRIBUTE_IDS, type Attributes, type ClassId, type ItemDef, type RaceId, type SaveBlob, type ShopKind } from "@/game/types";
import { formatXp, levelFromXp } from "@/game/xp";
import { ProgressPanel } from "@/components/ProgressPanel";

const RACES = Object.keys(RACE_SV) as RaceId[];
const CLASSES = Object.keys(CLASS_SV) as ClassId[];
const BAG_SLOTS = BAG_CAPACITY;

type Panel = "stats" | "log" | "inventory" | "map" | "board" | "quests" | "level" | "attrs" | "minimap" | "battle";

function nearestStashCoord(sim: Sim | null, axis: "x" | "y"): number | "" {
  const hero = sim?.save.hero;
  const stashes = sim?.save.stashes ?? [];
  if (!hero || stashes.length === 0) return "";
  let best = stashes[0]!;
  let bestDist = Math.hypot(best.x - hero.x, best.y - hero.y);
  for (const stash of stashes) {
    const gap = Math.hypot(stash.x - hero.x, stash.y - hero.y);
    if (gap >= bestDist) continue;
    best = stash;
    bestDist = gap;
  }
  return best[axis];
}

const PANELS: Array<{ id: Panel; label: string }> = [
  { id: "stats", label: "Stats" },
  { id: "log", label: "Event log" },
  { id: "inventory", label: "Inventory" },
  { id: "map", label: "Map" },
  { id: "board", label: "Leaderboard" },
  { id: "quests", label: "Quests" },
  { id: "level", label: "Level" },
  { id: "attrs", label: "Attributes" },
  { id: "minimap", label: "Minimap" },
  { id: "battle", label: "Battle" },
];

function Glyph({ id, size = 32 }: { id: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    drawMenuIcon(ctx, id);
  }, [id, size]);
  return <canvas ref={ref} className="glyph" width={size} height={size} aria-hidden="true" data-icon={id} />;
}

function CloseButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="map-close" aria-label={label} onClick={onClick}>
      <Glyph id="close" />
    </button>
  );
}

function ItemName({ item }: { item: ItemDef }) {
  const rarity = itemClass(item);
  return (
    <span className={`item-name rarity-${rarity}`} data-item-name={plainName(item.name)} data-rarity={rarity}>
      {plainName(item.name)}
    </span>
  );
}

function SpectatorText({ text, names }: { text: string; names: ReturnType<typeof catalogItemNames> }) {
  return (
    <>
      {splitNamedText(text, names).map((part, index) => (
        part.rarity
          ? <span key={index} className={`item-name rarity-${part.rarity}`} data-item-name={part.text} data-rarity={part.rarity}>{part.text}</span>
          : <span key={index}>{part.text}</span>
      ))}
    </>
  );
}

function GoldIcon({
  gold,
  selected,
  caption,
  onClick,
}: {
  gold: number;
  selected?: boolean;
  caption?: boolean;
  onClick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    drawItemIcon(ctx, "gold", 0, undefined, "Gold");
  }, []);
  return (
    <button
      type="button"
      className={`item-icon${caption ? " has-caption" : ""}${selected ? " selected" : ""}`}
      onClick={onClick}
      aria-label={`Gold, ${gold}`}
      data-item="gold"
      data-gold={gold}
    >
      <canvas ref={ref} width={96} height={96} />
      {caption ? (
        <span className="item-caption">
          <span className="item-name gold-name">Gold</span>
          <span className="item-stat" data-gold-amount={gold}>{gold} gold</span>
        </span>
      ) : null}
    </button>
  );
}

function ItemIcon({
  item,
  qty,
  equipped,
  selected,
  caption,
  onClick,
}: {
  item: ItemDef | undefined;
  qty?: number;
  equipped?: boolean;
  selected?: boolean;
  caption?: boolean;
  onClick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (!item) {
      drawEmptySlot(ctx);
      return;
    }
    drawItemIcon(ctx, item.kind, item.id, item.rarity, item.name, item.element);
  }, [item]);
  const rarity = item ? itemClass(item) : undefined;
  return (
    <button
      type="button"
      className={`item-icon${selected ? " selected" : ""}${equipped ? " equipped" : ""}${item ? "" : " empty"}${caption && item ? " has-caption" : ""}`}
      onClick={onClick}
      aria-label={item ? `${plainName(item.name)}, ${itemClassLabel(item)}, ${itemShortStat(item)}` : "Empty slot"}
      data-item={item?.id ?? ""}
      data-equipped={equipped ? "yes" : "no"}
      data-rarity={rarity ?? ""}
    >
      <canvas ref={ref} width={96} height={96} />
      {qty && qty > 1 ? <span className="qty">{qty}</span> : null}
      {caption && item ? (
        <span className="item-caption">
          <ItemName item={item} />
          <span className="item-stat" data-item-stat={itemShortStat(item)}>{itemShortStat(item)}</span>
        </span>
      ) : null}
    </button>
  );
}

function publicUrl(path: string): string {
  if (typeof window !== "undefined" && window.location.pathname.startsWith("/RandomQuest")) return `/RandomQuest${path}`;
  return path;
}

function shopArt(kind: ShopKind, piece: "scene" | "portrait"): string {
  return publicUrl(`/shops/${piece}-${kind}.jpg`);
}

function ShopWare({
  item,
  mark,
  price,
}: {
  item: ItemDef | undefined;
  mark?: "look" | "chosen" | "sell" | "buy";
  price?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !item) return;
    drawItemIcon(ctx, item.kind, item.id, item.rarity, item.name, item.element);
  }, [item]);
  if (!item) return null;
  return (
    <div className={`shop-ware${mark ? ` ${mark}` : ""}`} data-shop-ware={item.id} data-shop-mark={mark ?? ""}>
      <canvas ref={ref} width={96} height={96} />
      {mark ? <span className="shop-ware-mark">{mark === "look" ? "LOOK" : mark === "chosen" ? "CHOSEN" : mark === "sell" ? "SELL" : "BUY"}</span> : null}
      {price != null ? (
        <span className="shop-ware-caption">
          <ItemName item={item} />
          {item.kind === "potion" ? <span className="item-stat" data-item-stat={itemShortStat(item)}>{itemShortStat(item)}</span> : null}
          <span className="shop-price">{price} gold</span>
        </span>
      ) : null}
    </div>
  );
}

function shopPhaseLabel(visit: ShopVisit): string {
  if (visit.phase === "enter") return "Talking";
  if (visit.phase === "browse") return "Browsing";
  if (visit.phase === "select") return "Choosing";
  if (visit.phase === "sell") return visit.neededSell ? "Selling to raise gold" : "Selling";
  if (visit.phase === "buy") return "Buying";
  return visit.phase;
}

function shopDialog(visit: ShopVisit): string {
  if (visit.phase === "enter") return `${visit.npc}: Welcome to the ${visit.title.toLowerCase()}. Look over the stock.`;
  if (visit.phase === "browse") return visit.caption;
  if (visit.phase === "select") {
    const held = visit.caption.replace(/^.*? holds up /, "").replace(/\.$/, "");
    return held && held !== visit.caption ? `${visit.npc}: Take a close look at ${held}.` : visit.caption;
  }
  if (visit.phase === "sell") return visit.caption;
  if (visit.phase === "buy") return visit.caption;
  return visit.caption;
}

function ShopScreen({ visit, gold }: { visit: ShopVisit; gold: number }) {
  const catalog = getCatalog();
  const stock = visit.stock.map((id) => catalog.itemById.get(id)).filter((item): item is ItemDef => Boolean(item));
  const looking = visit.phase === "browse" ? catalog.itemById.get(visit.stock[visit.browseIndex] ?? -1) : undefined;
  const chosen = visit.selectedId ? catalog.itemById.get(visit.selectedId) : undefined;
  const selling = visit.sellingId ? catalog.itemById.get(visit.sellingId) : undefined;
  const focus = visit.phase === "sell" ? selling : visit.phase === "browse" ? looking : chosen ?? looking;
  const showTrade = visit.phase === "enter" || visit.phase === "browse" || visit.phase === "select" || visit.phase === "sell" || visit.phase === "buy";
  const needed = chosen ? shopPrice(chosen) : 0;
  return (
    <section className="shop-screen" data-shop-screen={visit.phase} data-shop-kind={visit.shop}>
      <img className="shop-scene" src={shopArt(visit.shop, "scene")} alt={`${visit.title} interior`} />
      <div className="shop-screen-shade" />
      <div className="shop-stage">
        <div className="shop-talk">
          <img className="shop-portrait" src={shopArt(visit.shop, "portrait")} alt={visit.npc} />
          <div className="shop-dialog parchment">
            <strong>{visit.npc}</strong>
            <p>{shopDialog(visit)}</p>
            <small>{visit.title} · {shopPhaseLabel(visit)} · Gold {gold}{chosen && visit.phase !== "buy" ? ` · wants ${plainName(chosen.name)} for ${needed}` : ""}</small>
          </div>
        </div>
        {showTrade ? (
          <div className="shop-trade" data-shop-trade-panel={visit.phase}>
            <div className="shop-phase-banner" data-shop-phase-label={shopPhaseLabel(visit)}>{shopPhaseLabel(visit)}</div>
            <div className="shop-wares" aria-label="Shop wares">
              {stock.map((item, index) => {
                const mark = visit.phase === "browse" && visit.browseIndex === index
                  ? "look"
                  : visit.selectedId === item.id && (visit.phase === "select" || visit.phase === "sell" || visit.phase === "buy")
                    ? "chosen"
                    : undefined;
                return <ShopWare key={item.id} item={item} mark={mark} price={shopPrice(item)} />;
              })}
            </div>
            {focus ? (
              <div className={`shop-focus ${visit.phase}`} data-shop-focus={plainName(focus.name)}>
                <ShopWare key={focus.id} item={focus} mark={visit.phase === "sell" ? "sell" : visit.phase === "buy" ? "buy" : visit.phase === "select" ? "chosen" : visit.phase === "enter" ? undefined : "look"} />
                <div className="shop-focus-copy">
                  <ItemName item={focus} />
                  <span className="item-stat">{itemClassLabel(focus)} · {itemShortStat(focus)}</span>
                  <span className="shop-price">{visit.phase === "sell" ? `${focus.value} gold` : `${shopPrice(focus)} gold`}</span>
                  {visit.phase === "enter" ? <span>Stock on the counter</span> : null}
                  {visit.phase === "browse" ? <span>Looking at this ware</span> : null}
                  {visit.phase === "select" ? <span>Hero holds this item up</span> : null}
                  {visit.phase === "sell" ? <span>Selling this to {visit.npc}{visit.neededSell ? " to raise gold" : ""}</span> : null}
                  {visit.phase === "buy" ? <span>Buying this from {visit.npc} for {shopPrice(focus)} gold · purse {gold}</span> : null}
                </div>
              </div>
            ) : null}
            {visit.phase === "sell" && chosen && selling && chosen.id !== selling.id ? (
              <div className="shop-pending">
                <ShopWare key={chosen.id} item={chosen} mark="chosen" />
                <span>Still chosen: {plainName(chosen.name)}{gold < shopPrice(chosen) ? ` · needs ${shopPrice(chosen)} gold · has ${gold}` : ` · purse ${gold} gold`}</span>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function GameApp() {
  const [ready, setReady] = useState(false);
  const [save, setSave] = useState<SaveBlob | null>(null);

  useEffect(() => {
    setSave(loadLocalSave());
    setReady(true);
  }, []);

  if (!ready) {
    return (
      <main className="boot">
        <div className="title-card">
          <h1>Random Quest</h1>
          <p>Loading saved adventure…</p>
        </div>
      </main>
    );
  }

  if (!save) {
    return <Creation onStart={(next) => {
      writeLocalSave(next);
      setSave(next);
    }} onRestore={(next) => {
      writeLocalSave(next);
      setSave(next);
    }} />;
  }

  return <Watch key={`${save.createdAt}-${save.savedAt ?? 0}-${save.hero.name}-${save.hero.xp}`} save={save} onRestore={(next) => {
    writeLocalSave(next);
    setSave(next);
  }} />;
}

function Creation({ onStart, onRestore }: { onStart: (save: SaveBlob) => void; onRestore: (save: SaveBlob) => void }) {
  const [loadOpen, setLoadOpen] = useState(false);
  const [race, setRace] = useState<RaceId>("human");
  const [classId, setClassId] = useState<ClassId>("warrior");
  const [age, setAge] = useState(22);
  const [attrs, setAttrs] = useState<Attributes>(emptyAttributes);
  const [debuffs, setDebuffs] = useState<string[]>([]);
  const pool = BASE_POINTS + debuffPoints(debuffs);
  const spent = pointsSpent(attrs);
  const left = pool - spent;

  function bump(id: keyof Attributes, delta: number) {
    setAttrs((prev) => {
      const nextValue = prev[id] + delta;
      if (nextValue < ATTR_MIN || nextValue > ATTR_MAX) return prev;
      if (delta > 0 && left <= 0) return prev;
      return { ...prev, [id]: nextValue };
    });
  }

  return (
    <main className="creation">
      <div className="title-card">
        <h1>Random Quest</h1>
        <p>Create the hero. After that the world plays itself. You can only watch and read.</p>
      </div>
      <section className="game-frame creation-panel">
        <div className="row creation-fields">
          <label>
            Race
            <select value={race} onChange={(event) => setRace(event.target.value as RaceId)}>
              {RACES.map((id) => (
                <option key={id} value={id}>{RACE_SV[id]}</option>
              ))}
            </select>
          </label>
          <label>
            Class
            <select value={classId} onChange={(event) => setClassId(event.target.value as ClassId)}>
              {CLASSES.map((id) => (
                <option key={id} value={id}>{CLASS_SV[id]}</option>
              ))}
            </select>
          </label>
          <label>
            Age
            <input type="number" min={16} max={80} value={age} onChange={(event) => setAge(Math.max(16, Math.min(80, Number(event.target.value) || 16)))} />
          </label>
        </div>
        <h2>Attributes</h2>
        <p className="points-left">Points left {left} of {pool}</p>
        <div className="attr-grid">
          {ATTRIBUTE_IDS.map((id) => (
            <div key={id} className="attr-row">
              <span>{ATTRIBUTE_SV[id]}</span>
              <button type="button" className="step-btn" onClick={() => bump(id, -1)} aria-label={`Lower ${ATTRIBUTE_SV[id]}`}>
                <Glyph id="minus" size={16} />
              </button>
              <span className="attr-value">{attrs[id]}</span>
              <button type="button" className="step-btn" onClick={() => bump(id, 1)} aria-label={`Raise ${ATTRIBUTE_SV[id]}`}>
                <Glyph id="plus" size={16} />
              </button>
            </div>
          ))}
        </div>
        <h2>Debuffs</h2>
        <p className="muted">Optional. Each debuff grants extra attribute points.</p>
        {DEBUFFS.map((debuff) => (
          <label key={debuff.id} className="debuff">
            <input
              type="checkbox"
              checked={debuffs.includes(debuff.id)}
              onChange={(event) => {
                setDebuffs((prev) => event.target.checked ? [...prev, debuff.id] : prev.filter((id) => id !== debuff.id));
              }}
            />
            <span>{debuff.name} (+{debuff.points})</span>
          </label>
        ))}
        <p className="creation-actions">
          <button
            type="button"
            className="start-btn"
            disabled={left < 0}
            onClick={() => {
              const worldSeed = (Math.random() * 0xffffffff) >>> 0;
              onStart(createSave({ race, classId, age, attributes: attrs, debuffs, worldSeed }));
            }}
          >
            Begin the adventure
          </button>
          <button type="button" className="load-btn" data-progress-toggle="load" onClick={() => setLoadOpen(true)}>
            Load progress
          </button>
        </p>
      </section>
      {loadOpen ? (
        <ProgressPanel
          save={null}
          allowExport={false}
          onClose={() => setLoadOpen(false)}
          onRestore={(next) => {
            setLoadOpen(false);
            onRestore(next);
          }}
        />
      ) : null}
    </main>
  );
}

function Watch({ save, onRestore }: { save: SaveBlob; onRestore: (save: SaveBlob) => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<Sim | null>(null);
  const lastStepRef = useRef(0);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [hud, setHud] = useState(save.hero);
  const [mode, setMode] = useState("Wandering");
  const [engaged, setEngaged] = useState(0);
  const [place, setPlace] = useState("Village");
  const [inside, setInside] = useState(false);
  const [shop, setShop] = useState("");
  const [shopPhase, setShopPhase] = useState("");
  const [shopTrade, setShopTrade] = useState("");
  const [shopCaption, setShopCaption] = useState("");
  const [shopVisit, setShopVisit] = useState<ShopVisit | null>(null);
  const [log, setLog] = useState(save.log);
  const [battle, setBattle] = useState<{ title: string; lines: string[] } | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const mapCam = useRef<MapCamera>({ x: 48.5, y: 48.5, scale: 10 });
  const mapPointers = useRef(new Map<number, { x: number; y: number }>());
  const pinchRef = useRef<{ dist: number; scale: number } | null>(null);
  const [exploredCount, setExploredCount] = useState(0);
  const [quests, setQuests] = useState(save.quests ?? []);
  const [questsDone, setQuestsDone] = useState(save.questsDone ?? 0);
  const [board, setBoard] = useState<LeaderRow[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [itemOpen, setItemOpen] = useState(false);
  const [lowPower, setLowPower] = useState(false);
  const lowPowerRef = useRef(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [progressSave, setProgressSave] = useState<SaveBlob | null>(null);
  const skipPersistRef = useRef(false);
  const counts = useMemo(() => catalogCounts(), []);
  const itemNames = useMemo(() => catalogItemNames(getCatalog().items), []);

  function syncHudFromSim() {
    const current = simRef.current;
    if (!current) return;
    setHud({ ...current.save.hero, inventory: [...current.save.hero.inventory], attributes: { ...current.save.hero.attributes } });
    setMode(recoveryLabel(current) ?? modeLabel(current.mode));
    setEngaged(current.engagedKeys.filter((key) => current.monsters.some((actor) => actor.key === key && actor.alive)).length);
    setPlace(placeLabel(current));
    setInside(isInsideHouse(current.world, current.save.hero.x, current.save.hero.y));
    setShop(current.shopVisit?.shop ?? "");
    setShopPhase(current.shopVisit?.phase ?? "");
    setShopTrade(current.shopVisit?.trade ?? "");
    setShopCaption(current.shopVisit?.caption ?? "");
    setShopVisit(current.shopVisit ? { ...current.shopVisit, stock: [...current.shopVisit.stock], sellQueue: [...current.shopVisit.sellQueue] } : null);
    setLog([...current.save.log]);
    setBattle(current.battle ? { title: current.battle.title, lines: [...current.battle.lines] } : null);
    setExploredCount(countExplored(current.explored));
    setQuests([...(current.save.quests ?? [])]);
    setQuestsDone(current.save.questsDone ?? 0);
  }

  function enterLowPower() {
    setPanel(null);
    setMapOpen(false);
    setItemOpen(false);
    setProgressOpen(false);
    lowPowerRef.current = true;
    setLowPower(true);
  }

  function openProgress() {
    const current = simRef.current?.save ?? save;
    setProgressSave(structuredClone(current));
    setPanel(null);
    setMapOpen(false);
    setItemOpen(false);
    setProgressOpen(true);
  }

  function leaveLowPower() {
    syncHudFromSim();
    lowPowerRef.current = false;
    setLowPower(false);
  }

  useEffect(() => {
    const latest = loadLocalSave() ?? save;
    const sim = createSim(structuredClone(latest));
    const canvas = canvasRef.current;
    if (canvas) setSimView(sim, canvas.width, canvas.height);
    simRef.current = sim;
    writeLocalSave(sim.save);
    let frames = 0;
    const persist = () => {
      if (skipPersistRef.current) return;
      const current = simRef.current;
      if (current) writeLocalSave(current.save);
    };
    const onHide = () => {
      if (document.visibilityState === "hidden") persist();
    };
    lastStepRef.current = performance.now();
    const timer = window.setInterval(() => {
      const current = simRef.current;
      if (!current) return;
      stepSim(current);
      lastStepRef.current = performance.now();
      frames += 1;
      persist();
      if (lowPowerRef.current) {
        setHud({ ...current.save.hero, inventory: [...current.save.hero.inventory], attributes: { ...current.save.hero.attributes } });
        setMode(recoveryLabel(current) ?? modeLabel(current.mode));
        setPlace(placeLabel(current));
        setLog([...current.save.log]);
        return;
      }
      setHud({ ...current.save.hero, inventory: [...current.save.hero.inventory], attributes: { ...current.save.hero.attributes } });
      setMode(recoveryLabel(current) ?? modeLabel(current.mode));
      setEngaged(current.engagedKeys.filter((key) => current.monsters.some((actor) => actor.key === key && actor.alive)).length);
      setPlace(placeLabel(current));
      setInside(isInsideHouse(current.world, current.save.hero.x, current.save.hero.y));
      setShop(current.shopVisit?.shop ?? "");
      setShopPhase(current.shopVisit?.phase ?? "");
      setShopTrade(current.shopVisit?.trade ?? "");
      setShopCaption(current.shopVisit?.caption ?? "");
      setShopVisit(current.shopVisit ? { ...current.shopVisit, stock: [...current.shopVisit.stock], sellQueue: [...current.shopVisit.sellQueue] } : null);
      setLog([...current.save.log]);
      setBattle(current.battle ? { title: current.battle.title, lines: [...current.battle.lines] } : null);
      setExploredCount(countExplored(current.explored));
      setQuests([...(current.save.quests ?? [])]);
      setQuestsDone(current.save.questsDone ?? 0);
      if (frames % 8 === 0) {
        setBoard(localLeaderboard());
      }
    }, 280);
    window.addEventListener("pagehide", persist);
    window.addEventListener("beforeunload", persist);
    document.addEventListener("visibilitychange", onHide);
    setBoard(localLeaderboard());
    return () => {
      persist();
      window.clearInterval(timer);
      window.removeEventListener("pagehide", persist);
      window.removeEventListener("beforeunload", persist);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [save]);

  useEffect(() => {
    const resize = () => {
      const canvas = canvasRef.current;
      const stage = stageRef.current;
      if (!canvas || !stage) return;
      const width = Math.max(1, Math.floor(stage.clientWidth));
      const height = Math.max(1, Math.floor(stage.clientHeight));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      if (simRef.current) setSimView(simRef.current, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [lowPower]);

  useEffect(() => {
    if (!mapOpen) return;
    const canvas = mapRef.current;
    if (!canvas) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const factor = event.deltaY < 0 ? 1.12 : 0.9;
      mapCam.current.scale = Math.max(3, Math.min(36, mapCam.current.scale * factor));
    };
    canvas.addEventListener("wheel", onWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", onWheel);
  }, [mapOpen]);

  useLayoutEffect(() => {
    if (lowPower) return;
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    const sim = simRef.current;
    if (!canvas || !stage) return;
    const width = Math.max(1, Math.floor(stage.clientWidth));
    const height = Math.max(1, Math.floor(stage.clientHeight));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    if (!sim) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    sim.drawBlend = 1;
    drawWorld(ctx, sim, canvas.width, canvas.height);
  }, [lowPower]);

  useEffect(() => {
    if (lowPower) return;
    let raf = 0;
    const draw = () => {
      const sim = simRef.current;
      const canvas = canvasRef.current;
      const mini = miniRef.current;
      if (sim && canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          sim.drawBlend = Math.max(0, Math.min(1, (performance.now() - lastStepRef.current) / 280));
          drawWorld(ctx, sim, canvas.width, canvas.height);
        }
      }
      if (sim && mini) {
        const ctx = mini.getContext("2d");
        if (ctx) {
          const t = Math.max(0, Math.min(1, sim.drawBlend ?? 1));
          const hx = (sim.heroFromX ?? sim.save.hero.x) + (sim.save.hero.x - (sim.heroFromX ?? sim.save.hero.x)) * t;
          const hy = (sim.heroFromY ?? sim.save.hero.y) + (sim.save.hero.y - (sim.heroFromY ?? sim.save.hero.y)) * t;
          drawMinimap(ctx, sim.world, sim.explored, hx, hy, sim.monsters);
        }
      }
      if (sim && mapRef.current) {
        const canvas = mapRef.current;
        const width = Math.max(1, Math.floor(canvas.clientWidth));
        const height = Math.max(1, Math.floor(canvas.clientHeight));
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) drawFullMap(ctx, sim, mapCam.current);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [lowPower]);

  const catalog = getCatalog();
  const weapon = hud.weaponId > 0 ? catalog.itemById.get(hud.weaponId) : undefined;
  const armor = hud.armorId ? catalog.itemById.get(hud.armorId) : undefined;
  const goldOpen = itemOpen && selectedId === GOLD_SLOT_ID;
  const selected = selectedId && selectedId !== GOLD_SLOT_ID ? catalog.itemById.get(selectedId) : undefined;
  const selectedSlot = hud.inventory.find((slot) => slot.itemId === selectedId);
  const progress = levelFromXp(hud.xp);
  const bag = hud.inventory.slice(0, BAG_SLOTS - 1);
  while (bag.length < BAG_SLOTS - 1) bag.push({ itemId: -bag.length - 1, qty: 0 });
  const panelLabel = PANELS.find((entry) => entry.id === panel)?.label ?? "";

  return (
    <main className={`game${lowPower ? " low-power" : ""}`} data-low-power={lowPower ? "yes" : "no"} data-inside={inside ? "yes" : "no"} data-place={place} data-hero-x={hud.x} data-hero-y={hud.y} data-hero-level={hud.level} data-hero-hp={hud.hp} data-hero-max-hp={hud.maxHp} data-fx-level={simRef.current?.fx.some((entry) => entry.kind === "level" && Date.now() - entry.at < 2400) ? "yes" : "no"} data-fx-heal={simRef.current?.fx.some((entry) => entry.kind === "heal" && Date.now() - entry.at < 2400) ? "yes" : "no"} data-fx-heal-label={simRef.current?.fx.filter((entry) => entry.kind === "heal" && Date.now() - entry.at < 2400).at(-1)?.label ?? ""} data-mode={mode} data-engaged={engaged} data-shop={shop} data-shop-phase={shopPhase} data-shop-trade={shopTrade} data-shop-caption={shopCaption} data-shop-buys={simRef.current?.shopBuys ?? 0} data-shop-sell-buys={simRef.current?.shopSellBuys ?? 0} data-hero-kills={hud.kills} data-living-mobs={simRef.current?.monsters.filter((actor) => actor.alive).length ?? 0} data-onscreen-mobs={simRef.current ? simRef.current.monsters.filter((actor) => actor.alive && Math.abs(actor.x - hud.x) <= (simRef.current?.viewHalfW ?? 14) + 2.5 && Math.abs(actor.y - hud.y) <= (simRef.current?.viewHalfH ?? 16) + 2.5).length : 0} data-spawn-on-screen={simRef.current?.spawnedOnScreen ?? 0} data-hero-gold={hud.gold} data-hero-items={hud.inventory.length} data-hero-weapon={hud.weaponId} data-deaths={simRef.current?.save.deaths ?? 0} data-stash-count={simRef.current?.save.stashes?.length ?? 0} data-stash-x={nearestStashCoord(simRef.current, "x")} data-stash-y={nearestStashCoord(simRef.current, "y")} data-flee-x={simRef.current?.fleeGoal?.x ?? ""} data-flee-y={simRef.current?.fleeGoal?.y ?? ""} data-portal-phase={simRef.current?.save.portalRecovery?.phase ?? ""} data-portal-dest={simRef.current?.save.portalRecovery ? `${simRef.current.save.portalRecovery.destX},${simRef.current.save.portalRecovery.destY}` : ""} data-portal-origin={simRef.current?.save.portalRecovery ? `${simRef.current.save.portalRecovery.originX},${simRef.current.save.portalRecovery.originY}` : ""}>
      <div className="stage-full" ref={stageRef}>
        <canvas ref={canvasRef} className="world-canvas" width={1280} height={800} aria-label="World map" />
      </div>

      {!lowPower && shopVisit && shopVisit.phase !== "walk" && shopVisit.phase !== "leave" ? (
        <ShopScreen visit={shopVisit} gold={hud.gold} />
      ) : null}

      {!lowPower ? (
      <button type="button" className="progress-btn" data-progress-toggle="open" onClick={openProgress}>
        Progress
      </button>
      ) : null}

      {!lowPower ? (
      <button type="button" className="low-power-btn" data-low-power-toggle="enter" onClick={enterLowPower}>
        Low power
      </button>
      ) : null}

      {!lowPower ? (
      <nav className="icon-dock" aria-label="Game panels">
        {PANELS.map((entry) => (
          <button
            key={entry.id}
            type="button"
            className={panel === entry.id ? "icon-btn active" : "icon-btn"}
            aria-label={entry.label}
            data-open={entry.id}
            onClick={() => {
              const next = panel === entry.id ? null : entry.id;
              if (next === "map") {
                const hero = simRef.current?.save.hero;
                mapCam.current = { x: (hero?.x ?? 48) + 0.5, y: (hero?.y ?? 48) + 0.5, scale: 10 };
              }
              setMapOpen(next === "map");
              setPanel(next);
              if (next !== "inventory") setItemOpen(false);
            }}
          >
            <Glyph id={entry.id} />
          </button>
        ))}
      </nav>
      ) : null}

      {!lowPower && panel && panel !== "map" && (
        <section className="menu-panel game-frame" data-panel={panel}>
          <div className="menu-head">
            <Glyph id={panel} size={32} />
            <strong>{panelLabel}</strong>
            <CloseButton label={`Close ${panelLabel}`} onClick={() => { setPanel(null); setItemOpen(false); }} />
          </div>
          {panel === "stats" && (
            <div className="sheet">
              <div className="sheet-name">{hud.name}</div>
              <div className="sheet-sub">{RACE_SV[hud.race]} {CLASS_SV[hud.classId]} · age {hud.age}</div>
              <div className="sheet-sub">{mode} · {place}</div>
              <div className="meter hp">
                <span style={{ width: `${(hud.hp / Math.max(1, hud.maxHp)) * 100}%` }} />
                <b>HP {hud.hp}/{hud.maxHp}</b>
              </div>
              <div className="meter mp">
                <span style={{ width: `${(hud.mp / Math.max(1, hud.maxMp)) * 100}%` }} />
                <b>MP {hud.mp}/{hud.maxMp}</b>
              </div>
              <div className="chip-row">
                <div className="chip"><small>Gold</small><strong>{hud.gold}</strong></div>
                <div className="chip"><small>Kills</small><strong>{hud.kills}</strong></div>
                <div className="chip"><small>Loot</small><strong>{hud.lootCount}</strong></div>
                <div className="chip"><small>Visits</small><strong>{hud.villageVisits}</strong></div>
              </div>
              <p className="muted">{hud.poisoned > 0 ? "Poisoned" : "Unpoisoned"} · seed {save.worldSeed} · {counts.monsters} monsters, {counts.items} items</p>
            </div>
          )}
          {panel === "log" && (
            <div className="log parchment" data-log="events">
              {log.map((line, index) => <div key={index}><SpectatorText text={line} names={itemNames} /></div>)}
            </div>
          )}
          {panel === "quests" && (
            <div className="quest-board" data-quests={quests.length}>
              {quests.length === 0 && <p>No active quests.</p>}
              {quests.map((quest) => (
                <article key={quest.id} className={quest.complete ? "quest-card done" : "quest-card"}>
                  <strong><SpectatorText text={quest.title} names={itemNames} /></strong>
                  <div className="meter quest">
                    <span style={{ width: `${Math.min(100, (quest.progress / Math.max(1, quest.needed)) * 100)}%` }} />
                    <b>{quest.progress}/{quest.needed}</b>
                  </div>
                  <small>
                    {quest.npc}
                    {" · "}
                    {quest.rewardKind === "money" || !quest.rewardItemId
                      ? `${quest.rewardGold} gold`
                      : (() => {
                        const reward = catalog.itemById.get(quest.rewardItemId);
                        if (!reward) return quest.rewardKind;
                        return (
                          <>
                            <ItemName item={reward} />
                            {` · ${itemClassLabel(reward)} · ${itemShortStat(reward)}`}
                          </>
                        );
                      })()}
                  </small>
                </article>
              ))}
              <p className="muted">Finished {questsDone}. At most 3 active.</p>
            </div>
          )}
          {panel === "minimap" && (
            <div className="map-well">
              <p className="muted" data-explored={exploredCount}>Explored {exploredCount} tiles</p>
              <canvas ref={miniRef} className="mini-canvas" width={192} height={192} aria-label="Minimap" />
            </div>
          )}
          {panel === "battle" && (
            <div className="battle-plate" data-battle={battle ? "open" : "idle"}>
              {battle ? (
                <>
                  <strong><SpectatorText text={battle.title} names={itemNames} /></strong>
                  {battle.lines.map((line, index) => <div key={index}><SpectatorText text={line} names={itemNames} /></div>)}
                </>
              ) : (
                <p>No battle right now.</p>
              )}
            </div>
          )}
          {panel === "inventory" && (
            <div className="inventory" data-inventory="icons">
              <div className="paperdoll" data-equipped="slots">
                <div className="equip-slot">
                  <span>Weapon</span>
                  <ItemIcon item={weapon} equipped caption selected={itemOpen && selectedId === hud.weaponId} onClick={() => { setSelectedId(hud.weaponId); setItemOpen(true); }} />
                </div>
                <div className="equip-slot">
                  <span>Armor</span>
                  <ItemIcon item={armor} equipped={Boolean(armor)} caption selected={itemOpen && selectedId === hud.armorId} onClick={() => { if (!armor) return; setSelectedId(armor.id); setItemOpen(true); }} />
                </div>
              </div>
              <div className="bag-grid">
                <GoldIcon gold={hud.gold} caption selected={goldOpen} onClick={() => { setSelectedId(GOLD_SLOT_ID); setItemOpen(true); }} />
                {bag.map((slot) => {
                  const item = slot.qty > 0 ? catalog.itemById.get(slot.itemId) : undefined;
                  const equipped = Boolean(item && (item.id === hud.weaponId || item.id === hud.armorId));
                  return (
                    <ItemIcon
                      key={item?.id ?? slot.itemId}
                      item={item}
                      qty={item ? slot.qty : undefined}
                      equipped={equipped}
                      caption
                      selected={Boolean(item && itemOpen && selectedId === item.id)}
                      onClick={() => { if (!item) return; setSelectedId(item.id); setItemOpen(true); }}
                    />
                  );
                })}
              </div>
             
            </div>
          )}
          {panel === "level" && (
            <div className="level-plate">
              <div className="level-badge">{hud.level}</div>
              <div>
                <strong>Level {hud.level}</strong>
                <div className="meter xp">
                  <span style={{ width: `${Math.min(100, (progress.into / Math.max(1, progress.need)) * 100)}%` }} />
                  <b>{formatXp(progress.into)} / {formatXp(progress.need)}</b>
                </div>
                <p>Total XP {formatXp(hud.xp)}</p>
              </div>
            </div>
          )}
          {panel === "attrs" && (
            <div className="attr-tiles">
              {ATTRIBUTE_IDS.map((id) => (
                <div key={id} className="attr-tile">
                  <small>{ATTRIBUTE_SV[id]}</small>
                  <strong>{hud.attributes[id]}</strong>
                </div>
              ))}
            </div>
          )}
          {panel === "board" && (
            <div className="board-list">
              <p className="muted">Local leaderboard from this browser. Other players are not shown.</p>
              {board.length === 0 && <p>No saved hero yet.</p>}
              {board.map((row, index) => (
                <div key={index} className="board-row">
                  <span>{row.displayName}{row.you ? " (you)" : ""}</span>
                  <span>{row.heroName}</span>
                  <span>Lv {row.level}</span>
                  <span>{formatXp(row.xp)} XP</span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {!lowPower && goldOpen && panel === "inventory" && (
        <section className="item-dialog game-frame" data-item-dialog="gold" role="dialog" aria-label="Gold">
          <CloseButton label="Close item" onClick={() => setItemOpen(false)} />
          <div className="item-dialog-body">
            <GoldIcon gold={hud.gold} selected onClick={() => setItemOpen(true)} />
            <div>
              <strong><span className="item-name gold-name">Gold</span></strong>
              <p data-gold-amount={hud.gold}>{hud.gold} gold</p>
              <p>The purse fills one bag slot.</p>
            </div>
          </div>
        </section>
      )}

      {!lowPower && itemOpen && selected && panel === "inventory" && (
        <section className="item-dialog game-frame" data-item-dialog={selected.id} role="dialog" aria-label={plainName(selected.name)}>
          <CloseButton label="Close item" onClick={() => setItemOpen(false)} />
          <div className="item-dialog-body">
            <ItemIcon item={selected} selected onClick={() => setItemOpen(true)} />
            <div>
              <strong><ItemName item={selected} /></strong>
              <p className={`item-class rarity-${itemClass(selected)}`} data-rarity={itemClass(selected)}>{itemClassLabel(selected)} {selected.kind}</p>
              {itemStatLines(selected).filter((line) => line !== selected.kind && line !== itemClassLabel(selected)).map((line) => (
                <p key={line} data-item-stat={line}>{line}</p>
              ))}
              <p>
                {selectedSlot ? `carried ${selectedSlot.qty}` : "not in bag"}
                {selected.id === hud.weaponId || selected.id === hud.armorId ? " · equipped" : ""}
              </p>
            </div>
          </div>
        </section>
      )}

      {!lowPower && mapOpen && panel === "map" && (
        <div className="mapbox" data-map="open">
          <p className="map-caption game-frame">Explored {exploredCount} tiles</p>
          <CloseButton label="Close map" onClick={() => { setMapOpen(false); setPanel(null); }} />
          <canvas
            ref={mapRef}
            className="map-canvas"
            width={1280}
            height={800}
            aria-label="Explored map"
            onPointerDown={(event) => {
              event.currentTarget.setPointerCapture(event.pointerId);
              mapPointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
              if (mapPointers.current.size === 2) {
                const pts = [...mapPointers.current.values()];
                const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
                pinchRef.current = { dist, scale: mapCam.current.scale };
              }
            }}
            onPointerMove={(event) => {
              const prev = mapPointers.current.get(event.pointerId);
              if (!prev) return;
              mapPointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
              if (mapPointers.current.size >= 2 && pinchRef.current) {
                const pts = [...mapPointers.current.values()];
                const dist = Math.hypot(pts[0]!.x - pts[1]!.x, pts[0]!.y - pts[1]!.y);
                if (pinchRef.current.dist > 0) {
                  mapCam.current.scale = Math.max(3, Math.min(36, pinchRef.current.scale * (dist / pinchRef.current.dist)));
                }
                return;
              }
              mapCam.current.x -= (event.clientX - prev.x) / mapCam.current.scale;
              mapCam.current.y -= (event.clientY - prev.y) / mapCam.current.scale;
            }}
            onPointerUp={(event) => {
              mapPointers.current.delete(event.pointerId);
              if (mapPointers.current.size < 2) pinchRef.current = null;
            }}
            onPointerCancel={(event) => {
              mapPointers.current.delete(event.pointerId);
              if (mapPointers.current.size < 2) pinchRef.current = null;
            }}
          />
        </div>
      )}

      {!lowPower && progressOpen ? (
        <ProgressPanel
          save={progressSave}
          allowExport
          onClose={() => setProgressOpen(false)}
          onRestore={(next) => {
            skipPersistRef.current = true;
            setProgressOpen(false);
            onRestore(next);
          }}
        />
      ) : null}

      {lowPower ? (
        <section className="low-power-screen" data-low-power-screen="on" aria-live="polite">
          <div className="low-power-card">
            <h1>Low power</h1>
            <p>The adventure keeps going. Drawing is paused to save energy.</p>
            <p className="low-power-status" data-low-power-status="yes">
              {hud.name} · {mode} · {place}
              <br />
              Position {hud.x.toFixed(2)}, {hud.y.toFixed(2)} · HP {hud.hp}/{hud.maxHp} · Lv {hud.level}
            </p>
            <p className="low-power-log" data-low-power-log="yes">{log.at(-1) ?? "Waiting for the next event."}</p>
            <button type="button" className="low-power-leave" data-low-power-toggle="leave" onClick={leaveLowPower}>
              Leave low power
            </button>
          </div>
        </section>
      ) : null}
    </main>
  );
}
