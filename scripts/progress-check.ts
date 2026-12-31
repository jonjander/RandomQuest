import { createSave, emptyAttributes } from "../game/hero";
import { packProgress, parseProgressPart, ProgressCollector, unpackProgressText } from "../game/progress";
import { createSim, stepSim } from "../game/sim";

const save = createSave({
  race: "elf",
  classId: "ranger",
  age: 27,
  attributes: emptyAttributes(),
  debuffs: [],
  worldSeed: 424242,
});

const sim = createSim(structuredClone(save));
for (let i = 0; i < 900; i++) stepSim(sim);

async function main() {
  const snapshot = structuredClone(sim.save);
  const packed = await packProgress(snapshot);
  if (packed.parts.length < 1) throw new Error("export produced no QR parts");
  for (const [index, part] of packed.parts.entries()) {
    const parsed = parseProgressPart(part);
    if (!parsed) throw new Error(`part ${index + 1} did not parse`);
    if (parsed.part !== index + 1 || parsed.total !== packed.parts.length) {
      throw new Error(`part label mismatch on ${index + 1}`);
    }
  }

  const restored = await unpackProgressText(packed.text);
  if (!restored) throw new Error("full export text did not restore");

  const collector = new ProgressCollector();
  for (const part of packed.parts) {
    const added = collector.add(part);
    if (!added.ok) throw new Error(added.message);
  }
  const fromParts = await collector.finish();
  if (!fromParts) throw new Error("QR parts did not restore");

  function assertSame(label: string, left: unknown, right: unknown): void {
    if (JSON.stringify(left) !== JSON.stringify(right)) {
      throw new Error(`${label} changed across QR export`);
    }
  }

  assertSame("hero", restored.hero, snapshot.hero);
  assertSame("position", { x: restored.hero.x, y: restored.hero.y }, { x: snapshot.hero.x, y: snapshot.hero.y });
  assertSame("inventory", restored.hero.inventory, snapshot.hero.inventory);
  assertSame("quests", restored.quests, snapshot.quests);
  assertSame("worldSeed", restored.worldSeed, snapshot.worldSeed);
  assertSame("explored", restored.explored, snapshot.explored);
  assertSame("log", restored.log, snapshot.log);
  assertSame("foundVillages", restored.foundVillages, snapshot.foundVillages);
  assertSame("stashes", restored.stashes ?? [], snapshot.stashes ?? []);
  assertSame("portalRecovery", restored.portalRecovery ?? null, snapshot.portalRecovery ?? null);
  assertSame("part restore hero", fromParts.hero, snapshot.hero);

  const resumed = createSim(structuredClone(restored));
  if (Math.abs(resumed.save.hero.x - snapshot.hero.x) > 0.001 || Math.abs(resumed.save.hero.y - snapshot.hero.y) > 0.001) {
    throw new Error(`restore moved the hero from ${snapshot.hero.x},${snapshot.hero.y} to ${resumed.save.hero.x},${resumed.save.hero.y}`);
  }

  console.log(JSON.stringify({
    parts: packed.parts.length,
    textBytes: packed.text.length,
    hero: snapshot.hero.name,
    level: snapshot.hero.level,
    x: snapshot.hero.x,
    y: snapshot.hero.y,
    gold: snapshot.hero.gold,
    inventory: snapshot.hero.inventory.length,
    quests: snapshot.quests?.length ?? 0,
  }, null, 2));
}

void main();
