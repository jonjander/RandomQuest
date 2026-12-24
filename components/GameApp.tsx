"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { catalogCounts, getCatalog } from "@/game/catalog";
import { createSave, emptyAttributes, pointsSpent, debuffPoints, BASE_POINTS, ATTR_MAX, ATTR_MIN } from "@/game/hero";
import { ATTRIBUTE_SV, CLASS_SV, DEBUFFS, KIND_SV, RACE_SV, RARITY_SV } from "@/game/names";
import { countExplored } from "@/game/fog";
import { drawFullMap, drawMinimap, drawWorld } from "@/game/render";
import { loadLocalSave, localLeaderboard, writeLocalSave, type LeaderRow } from "@/game/save";
import { createSim, modeLabel, placeLabel, stepSim, type Sim } from "@/game/sim";
import { ATTRIBUTE_IDS, type Attributes, type ClassId, type RaceId, type SaveBlob } from "@/game/types";
import { formatXp, levelFromXp } from "@/game/xp";

const RACES = Object.keys(RACE_SV) as RaceId[];
const CLASSES = Object.keys(CLASS_SV) as ClassId[];

type Tab = "inventory" | "level" | "stats" | "attrs" | "board";

export function GameApp() {
  const [ready, setReady] = useState(false);
  const [save, setSave] = useState<SaveBlob | null>(null);

  useEffect(() => {
    setSave(loadLocalSave());
    setReady(true);
  }, []);

  if (!ready) {
    return (
      <main className="shell">
        <p>Laddar sparat äventyr…</p>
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
    <main className="shell">
      <h1>Random Quest</h1>
      <p className="muted">Skapa hjälten. Därefter spelar världen själv. Du kan bara titta och läsa.</p>
      <section className="panel">
        <div className="row creation-fields">
          <label>
            Ras
            <select value={race} onChange={(event) => setRace(event.target.value as RaceId)}>
              {RACES.map((id) => (
                <option key={id} value={id}>{RACE_SV[id]}</option>
              ))}
            </select>
          </label>
          <label>
            Klass
            <select value={classId} onChange={(event) => setClassId(event.target.value as ClassId)}>
              {CLASSES.map((id) => (
                <option key={id} value={id}>{CLASS_SV[id]}</option>
              ))}
            </select>
          </label>
          <label>
            Ålder
            <input type="number" min={16} max={80} value={age} onChange={(event) => setAge(Math.max(16, Math.min(80, Number(event.target.value) || 16)))} />
          </label>
        </div>
        <h2>Egenskaper</h2>
        <p>Poäng kvar: {left} av {pool}</p>
        <div className="attr-grid">
          {ATTRIBUTE_IDS.map((id) => (
            <div key={id} className="attr-row">
              <span>{ATTRIBUTE_SV[id]}</span>
              <button type="button" onClick={() => bump(id, -1)} aria-label={`Sänk ${ATTRIBUTE_SV[id]}`}>-</button>
              <span>{attrs[id]}</span>
              <button type="button" onClick={() => bump(id, 1)} aria-label={`Höj ${ATTRIBUTE_SV[id]}`}>+</button>
            </div>
          ))}
        </div>
        <h2>Nackdelar</h2>
        <p className="muted">Valfria. Varje nackdel ger extra egenskapspoäng.</p>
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
            Börja äventyret
          </button>
        </p>
      </section>
    </main>
  );
}

function Watch({ save }: { save: SaveBlob }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const miniRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const simRef = useRef<Sim | null>(null);
  const [tab, setTab] = useState<Tab>("inventory");
  const [hud, setHud] = useState(save.hero);
  const [mode, setMode] = useState("Vandrar");
  const [place, setPlace] = useState("By");
  const [log, setLog] = useState(save.log);
  const [battle, setBattle] = useState<{ title: string; lines: string[] } | null>(null);
  const [mapOpen, setMapOpen] = useState(false);
  const [exploredCount, setExploredCount] = useState(0);
  const [quests, setQuests] = useState(save.quests ?? []);
  const [questsDone, setQuestsDone] = useState(save.questsDone ?? 0);
  const [board, setBoard] = useState<LeaderRow[]>([]);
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
        const ctx = mapRef.current.getContext("2d");
        if (ctx) drawFullMap(ctx, sim);
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const progress = levelFromXp(hud.xp);
  const catalog = getCatalog();
  const weapon = catalog.itemById.get(hud.weaponId);

  return (
    <main className="shell">
      <h1>Random Quest</h1>
      <p className="muted">
        {hud.name}, {RACE_SV[hud.race]} {CLASS_SV[hud.classId]}, {hud.age} år.
        Världsfrö {save.worldSeed}. Katalogen har {counts.monsters} monster, {counts.items} föremål och {counts.weapons} vapen.
      </p>
      <div className="play">
        <section className={mapOpen ? "panel stage map-open" : "panel stage"}>
          <canvas ref={canvasRef} className="world-canvas" width={640} height={448} aria-label="Världskarta" />
          {battle && !mapOpen && (
            <div className="turnbox">
              <strong>{battle.title}</strong>
              {battle.lines.map((line, index) => <div key={index}>{line}</div>)}
            </div>
          )}
          {mapOpen && (
            <div className="mapbox">
              <div className="row maphead">
                <strong>Karta</strong>
                <span className="muted">Utforskat: {exploredCount} rutor. Resten är dold.</span>
                <button type="button" onClick={() => setMapOpen(false)}>Stäng kartan</button>
              </div>
              <div className="map-frame">
                <canvas ref={mapRef} className="map-canvas" width={384} height={384} aria-label="Utforskad karta" />
              </div>
            </div>
          )}
        </section>
        <section className="panel side">
          <h2>{mode}</h2>
          {battle && (
            <div className="battlepanel" data-battle="open">
              <strong>{battle.title}</strong>
              {battle.lines.map((line, index) => <div key={index}>{line}</div>)}
            </div>
          )}
          <p>{place} · ruta {hud.x},{hud.y}</p>
          <p>Liv {hud.hp}/{hud.maxHp}</p>
          <div className="bar"><span style={{ width: `${(hud.hp / hud.maxHp) * 100}%`, background: "var(--danger)" }} /></div>
          <p>Mana {hud.mp}/{hud.maxMp}</p>
          <div className="bar"><span style={{ width: `${(hud.mp / Math.max(1, hud.maxMp)) * 100}%`, background: "#3a4860" }} /></div>
          <p>Nivå {hud.level} · EP {formatXp(hud.xp)}</p>
          <p className="muted">Till nästa nivå: {formatXp(progress.into)} / {formatXp(progress.need)}</p>
          <div className="bar"><span style={{ width: `${(progress.into / progress.need) * 100}%`, background: "var(--ok)" }} /></div>
          <p>Guld {hud.gold} · vapen {weapon?.name ?? "Inget"}{weapon?.rarity ? ` (${RARITY_SV[weapon.rarity]})` : ""}</p>
          <h3>Uppdrag</h3>
          <ul className="quests" data-quests={quests.length}>
            {quests.length === 0 && <li>Inga aktiva uppdrag.</li>}
            {quests.map((quest) => (
              <li key={quest.id}>
                {quest.complete ? "[x]" : "[ ]"} {quest.title}
                {" "}({quest.progress}/{quest.needed}) · {quest.npc}
                {" "}· belöning {quest.rewardKind === "money" ? `${quest.rewardGold} guld` : quest.rewardKind === "weapon" ? "vapen" : "rustning"}
              </li>
            ))}
          </ul>
          <p className="muted">Klara uppdrag: {questsDone}. Högst 3 aktiva.</p>
          <h3>Minikarta</h3>
          <p className="muted" data-explored={exploredCount}>Utforskat {exploredCount} av {96 * 96} rutor</p>
          <canvas ref={miniRef} className="mini-canvas" width={192} height={192} aria-label="Minikarta" />
          <p>
            <button type="button" onClick={() => setMapOpen(true)}>Öppna kartan</button>
          </p>
          <h3>Händelser</h3>
          <div className="log" data-log="events">
            {log.map((line, index) => <div key={index}>{line}</div>)}
          </div>
        </section>
      </div>
      <section className="panel" style={{ marginTop: 10 }}>
        <div className="tabs">
          <button type="button" className={tab === "inventory" ? "active" : ""} onClick={() => setTab("inventory")}>Inventering</button>
          <button type="button" className={tab === "level" ? "active" : ""} onClick={() => setTab("level")}>Nivå</button>
          <button type="button" className={tab === "stats" ? "active" : ""} onClick={() => setTab("stats")}>Statistik</button>
          <button type="button" className={tab === "attrs" ? "active" : ""} onClick={() => setTab("attrs")}>Egenskaper</button>
          <button type="button" className={tab === "board" ? "active" : ""} onClick={() => setTab("board")}>Topplista</button>
        </div>
        {tab === "inventory" && (
          <div className="table-wrap">
          <table>
            <thead><tr><th>Föremål</th><th>Sort</th><th>Rang</th><th>Antal</th></tr></thead>
            <tbody>
              {hud.inventory.map((slot) => {
                const item = catalog.itemById.get(slot.itemId);
                return (
                  <tr key={slot.itemId}>
                    <td>{item?.name ?? slot.itemId}</td>
                    <td>{item ? KIND_SV[item.kind] ?? item.kind : "?"}</td>
                    <td>{item?.rarity ? `${RARITY_SV[item.rarity]}${item.unique ? ", unikt namn" : ""}` : "—"}</td>
                    <td>{slot.qty}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
        {tab === "level" && (
          <div>
            <p>Nivå {hud.level}</p>
            <p>Samlad EP {formatXp(hud.xp)}</p>
            <p>Kurvan är icke-linjär: varje nivå kräver mer EP än den förra.</p>
            <p>Topplistan visar bara hjälten som är sparad i den här webbläsaren.</p>
          </div>
        )}
        {tab === "stats" && (
          <div>
            <p>Fällda monster: {hud.kills}</p>
            <p>Plockade byten: {hud.lootCount}</p>
            <p>Besök i byn: {hud.villageVisits}</p>
            <p>Guld: {hud.gold}</p>
            <p>Förgiftad: {hud.poisoned > 0 ? "ja" : "nej"}</p>
            <p>Biomer: by, slätt, skog, träsk, öken, tundra, berg, kust.</p>
          </div>
        )}
        {tab === "attrs" && (
          <div className="attr-grid">
            {ATTRIBUTE_IDS.map((id) => (
              <div key={id}>{ATTRIBUTE_SV[id]}: {hud.attributes[id]}</div>
            ))}
          </div>
        )}
        {tab === "board" && (
          <div className="table-wrap">
          <p className="muted">Lokal topplista från kaksparningen. Andra spelares resultat visas inte.</p>
          <table>
            <thead><tr><th>Spelare</th><th>Hjälte</th><th>Nivå</th><th>EP</th></tr></thead>
            <tbody>
              {board.length === 0 && (
                <tr><td colSpan={4}>Ingen sparad hjälte ännu.</td></tr>
              )}
              {board.map((row, index) => (
                <tr key={index}>
                  <td>{row.displayName}{row.you ? " (du)" : ""}</td>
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
    </main>
  );
}
