"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { catalogCounts, getCatalog } from "@/game/catalog";
import { createSave, emptyAttributes, pointsSpent, debuffPoints, BASE_POINTS, ATTR_MAX, ATTR_MIN } from "@/game/hero";
import { ATTRIBUTE_SV, CLASS_SV, DEBUFFS, KIND_SV, RACE_SV, RARITY_SV } from "@/game/names";
import { countExplored } from "@/game/fog";
import { drawFullMap, drawItemIcon, drawMinimap, drawWorld, type MapCamera } from "@/game/render";
import { loadLocalSave, localLeaderboard, writeLocalSave, type LeaderRow } from "@/game/save";
import { createSim, modeLabel, placeLabel, stepSim, type Sim } from "@/game/sim";
import { isInsideHouse } from "@/game/world";
import { ATTRIBUTE_IDS, type Attributes, type ClassId, type ItemDef, type RaceId, type SaveBlob } from "@/game/types";
import { formatXp } from "@/game/xp";

const RACES = Object.keys(RACE_SV) as RaceId[];
const CLASSES = Object.keys(CLASS_SV) as ClassId[];

type Panel = "stats" | "log" | "inventory" | "map" | "board" | "quests" | "level" | "attrs" | "minimap" | "battle";

const PANELS: Array<{ id: Panel; label: string; icon: string }> = [
  { id: "stats", label: "Stats", icon: "♥" },
  { id: "log", label: "Event log", icon: "≡" },
  { id: "inventory", label: "Inventory", icon: "▣" },
  { id: "map", label: "Map", icon: "⌖" },
  { id: "board", label: "Leaderboard", icon: "★" },
  { id: "quests", label: "Quests", icon: "!" },
  { id: "level", label: "Level", icon: "▲" },
  { id: "attrs", label: "Attributes", icon: "◆" },
  { id: "minimap", label: "Minimap", icon: "▦" },
  { id: "battle", label: "Battle", icon: "⚔" },
];

function ItemIcon({
  item,
  qty,
  equipped,
  selected,
  onClick,
}: {
  item: ItemDef | undefined;
  qty?: number;
  equipped?: boolean;
  selected?: boolean;
  onClick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    if (!item) {
      ctx.fillStyle = "#24180f";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return;
    }
    drawItemIcon(ctx, item.kind, item.id, item.rarity);
  }, [item]);
  return (
    <button
      type="button"
      className={`item-icon${selected ? " selected" : ""}${equipped ? " equipped" : ""}`}
      onClick={onClick}
      aria-label={item ? item.name : "Empty slot"}
      data-item={item?.id ?? ""}
      data-equipped={equipped ? "yes" : "no"}
    >
      <canvas ref={ref} width={32} height={32} />
      {qty && qty > 1 ? <span className="qty">{qty}</span> : null}
    </button>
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
        <p>Loading saved adventure…</p>
      </main>
    );
  }

  if (!save) {
    return <Creation onStart={(next) => {
      writeLocalSave(next);
      setSave(next);
    }} />;
  }

  return <Watch save={save} />;
}

function Creation({ onStart }: { onStart: (save: SaveBlob) => void }) {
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
      <h1>Random Quest</h1>
      <p className="muted">Create the hero. After that the world plays itself. You can only watch and read.</p>
      <section className="panel creation-panel">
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
        <p>Points left: {left} of {pool}</p>
        <div className="attr-grid">
          {ATTRIBUTE_IDS.map((id) => (
            <div key={id} className="attr-row">
              <span>{ATTRIBUTE_SV[id]}</span>
              <button type="button" onClick={() => bump(id, -1)} aria-label={`Lower ${ATTRIBUTE_SV[id]}`}>-</button>
              <span>{attrs[id]}</span>
              <button type="button" onClick={() => bump(id, 1)} aria-label={`Raise ${ATTRIBUTE_SV[id]}`}>+</button>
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
        <p>
          <button
            type="button"
            disabled={left < 0}
            onClick={() => {
              const worldSeed = (Math.random() * 0xffffffff) >>> 0;
              onStart(createSave({ race, classId, age, attributes: attrs, debuffs, worldSeed }));
            }}
          >
            Begin the adventure
          </button>
        </p>
      </section>
    </main>
  );
}

function Watch({ save }: { save: SaveBlob }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<Sim | null>(null);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [hud, setHud] = useState(save.hero);
  const [mode, setMode] = useState("Wandering");
  const [place, setPlace] = useState("Village");
  const [inside, setInside] = useState(false);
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
  const [selectedId, setSelectedId] = useState<number | null>(save.hero.weaponId);
  const counts = useMemo(() => catalogCounts(), []);

  useEffect(() => {
    const sim = createSim(structuredClone(save));
    simRef.current = sim;
    let frames = 0;
    const timer = window.setInterval(() => {
      const current = simRef.current;
      if (!current) return;
      stepSim(current);
      frames += 1;
      setHud({ ...current.save.hero, inventory: [...current.save.hero.inventory], attributes: { ...current.save.hero.attributes } });
      setMode(modeLabel(current.mode));
      setPlace(placeLabel(current));
      setInside(isInsideHouse(current.world, current.save.hero.x, current.save.hero.y));
      setLog([...current.save.log]);
      setBattle(current.battle ? { title: current.battle.title, lines: [...current.battle.lines] } : null);
      setExploredCount(countExplored(current.explored));
      setQuests([...(current.save.quests ?? [])]);
      setQuestsDone(current.save.questsDone ?? 0);
      if (frames % 8 === 0) {
        writeLocalSave(current.save);
        setBoard(localLeaderboard());
      }
    }, 280);
    setBoard(localLeaderboard());
    return () => {
      window.clearInterval(timer);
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
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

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

  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const sim = simRef.current;
      const canvas = canvasRef.current;
      const mini = miniRef.current;
      if (sim && canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) drawWorld(ctx, sim, canvas.width, canvas.height);
      }
      if (sim && mini) {
        const ctx = mini.getContext("2d");
        if (ctx) drawMinimap(ctx, sim.world, sim.explored, sim.save.hero.x, sim.save.hero.y, sim.monsters);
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
  }, []);

  const catalog = getCatalog();
  const weapon = catalog.itemById.get(hud.weaponId);
  const armor = hud.armorId ? catalog.itemById.get(hud.armorId) : undefined;
  const selected = selectedId ? catalog.itemById.get(selectedId) : undefined;
  const selectedSlot = hud.inventory.find((slot) => slot.itemId === selectedId);

  return (
    <main className="game" data-inside={inside ? "yes" : "no"} data-place={place}>
      <div className="stage-full" ref={stageRef}>
        <canvas ref={canvasRef} className="world-canvas" width={1280} height={800} aria-label="World map" />
      </div>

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
            }}
          >
            <span aria-hidden="true">{entry.icon}</span>
          </button>
        ))}
      </nav>

      {panel && panel !== "map" && (
        <section className="menu-panel" data-panel={panel}>
          <div className="menu-head">
            <strong>{PANELS.find((entry) => entry.id === panel)?.label}</strong>
            <button type="button" className="map-close" aria-label={`Close ${PANELS.find((entry) => entry.id === panel)?.label}`} onClick={() => setPanel(null)}>×</button>
          </div>
          {panel === "stats" && (
            <div>
              <p>{hud.name}, {RACE_SV[hud.race]} {CLASS_SV[hud.classId]}, age {hud.age}</p>
              <p>{mode} · {place} · {hud.x},{hud.y}</p>
              <p>Health {hud.hp}/{hud.maxHp}</p>
              <div className="bar"><span style={{ width: `${(hud.hp / hud.maxHp) * 100}%`, background: "var(--danger)" }} /></div>
              <p>Mana {hud.mp}/{hud.maxMp}</p>
              <div className="bar"><span style={{ width: `${(hud.mp / Math.max(1, hud.maxMp)) * 100}%`, background: "#3a4860" }} /></div>
              <p>Monsters felled: {hud.kills}</p>
              <p>Loot taken: {hud.lootCount}</p>
              <p>Village visits: {hud.villageVisits}</p>
              <p>Gold: {hud.gold}</p>
              <p>Poisoned: {hud.poisoned > 0 ? "yes" : "no"}</p>
              <p className="muted">World seed {save.worldSeed}. Catalog: {counts.monsters} monsters, {counts.items} items, {counts.weapons} weapons.</p>
            </div>
          )}
          {panel === "log" && (
            <div className="log" data-log="events">
              {log.map((line, index) => <div key={index}>{line}</div>)}
            </div>
          )}
          {panel === "quests" && (
            <div>
              <ul className="quests" data-quests={quests.length}>
                {quests.length === 0 && <li>No active quests.</li>}
                {quests.map((quest) => (
                  <li key={quest.id}>
                    {quest.complete ? "[x]" : "[ ]"} {quest.title}
                    {" "}({quest.progress}/{quest.needed}) · {quest.npc}
                    {" "}· reward {quest.rewardKind === "money" ? `${quest.rewardGold} gold` : quest.rewardKind === "weapon" ? "weapon" : "armor"}
                  </li>
                ))}
              </ul>
              <p className="muted">Quests finished: {questsDone}. At most 3 active.</p>
            </div>
          )}
          {panel === "minimap" && (
            <div>
              <p className="muted" data-explored={exploredCount}>Explored {exploredCount} of {96 * 96} tiles</p>
              <canvas ref={miniRef} className="mini-canvas" width={192} height={192} aria-label="Minimap" />
            </div>
          )}
          {panel === "battle" && (
            <div data-battle={battle ? "open" : "idle"}>
              {battle ? (
                <>
                  <strong>{battle.title}</strong>
                  {battle.lines.map((line, index) => <div key={index}>{line}</div>)}
                </>
              ) : (
                <p>No battle right now.</p>
              )}
            </div>
          )}
          {panel === "inventory" && (
            <div className="inventory" data-inventory="icons">
              <div className="equip-row" data-equipped="slots">
                <div>
                  <span className="muted">Weapon</span>
                  <ItemIcon item={weapon} equipped selected={selectedId === hud.weaponId} onClick={() => setSelectedId(hud.weaponId)} />
                </div>
                <div>
                  <span className="muted">Armor</span>
                  <ItemIcon item={armor} equipped={Boolean(armor)} selected={selectedId === hud.armorId} onClick={() => armor && setSelectedId(armor.id)} />
                </div>
              </div>
              <div className="icon-grid">
                {hud.inventory.map((slot) => {
                  const item = catalog.itemById.get(slot.itemId);
                  const equipped = slot.itemId === hud.weaponId || slot.itemId === hud.armorId;
                  return (
                    <ItemIcon
                      key={slot.itemId}
                      item={item}
                      qty={slot.qty}
                      equipped={equipped}
                      selected={selectedId === slot.itemId}
                      onClick={() => setSelectedId(slot.itemId)}
                    />
                  );
                })}
              </div>
              <div className="item-stats" data-item-stats={selected?.id ?? ""}>
                {selected ? (
                  <>
                    <strong>{selected.name}</strong>
                    <p>{KIND_SV[selected.kind] ?? selected.kind} · level {selected.level} · power {selected.power} · value {selected.value} gold</p>
                    <p>
                      {selected.rarity ? RARITY_SV[selected.rarity] : "common"}
                      {selected.unique ? ", unique name" : ""}
                      {selected.element ? ` · ${selected.element}` : ""}
                      {selectedSlot ? ` · carried ${selectedSlot.qty}` : ""}
                      {selected.id === hud.weaponId || selected.id === hud.armorId ? " · equipped" : ""}
                    </p>
                  </>
                ) : (
                  <p>Select an item to read its stats. Clicking only inspects.</p>
                )}
              </div>
            </div>
          )}
          {panel === "level" && (
            <div>
              <p>Level {hud.level}</p>
              <p>Total XP {formatXp(hud.xp)}</p>
              <p>The curve is non-linear: each level needs more XP than the last.</p>
              <p>The leaderboard shows only the hero saved in this browser.</p>
            </div>
          )}
          {panel === "attrs" && (
            <div className="attr-grid">
              {ATTRIBUTE_IDS.map((id) => (
                <div key={id}>{ATTRIBUTE_SV[id]}: {hud.attributes[id]}</div>
              ))}
            </div>
          )}
          {panel === "board" && (
            <div>
              <p className="muted">Local leaderboard from the cookie save. Other players' scores are not shown.</p>
              <table>
                <thead><tr><th>Player</th><th>Hero</th><th>Level</th><th>XP</th></tr></thead>
                <tbody>
                  {board.length === 0 && (
                    <tr><td colSpan={4}>No saved hero yet.</td></tr>
                  )}
                  {board.map((row, index) => (
                    <tr key={index}>
                      <td>{row.displayName}{row.you ? " (you)" : ""}</td>
                      <td>{row.heroName}</td>
                      <td>{row.level}</td>
                      <td>{formatXp(row.xp)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {mapOpen && panel === "map" && (
        <div className="mapbox" data-map="open">
          <p className="map-caption">Explored {exploredCount} tiles. The rest is hidden.</p>
          <button type="button" className="map-close" aria-label="Close map" onClick={() => { setMapOpen(false); setPanel(null); }}>×</button>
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
    </main>
  );
}
