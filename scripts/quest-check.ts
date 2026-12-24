import { createSave, emptyAttributes } from "../game/hero";
import { getCatalog } from "../game/catalog";
import { createSim, stepSim } from "../game/sim";

const catalog = getCatalog();
if (catalog.weapons.some((weapon) => !weapon.rarity)) throw new Error("rarity missing");

const save = createSave({
  race: "human",
  classId: "warrior",
  age: 24,
  attributes: emptyAttributes(),
  debuffs: [],
  worldSeed: 424242,
});
const sim = createSim(save);
if ((sim.save.quests?.length ?? 0) < 1 || (sim.save.quests?.length ?? 0) > 3) {
  throw new Error(`quest count ${sim.save.quests?.length}`);
}

let progressed = false;
let rewarded = false;
for (let i = 0; i < 12000; i++) {
  stepSim(sim);
  if ((sim.save.quests ?? []).some((quest) => quest.progress > 0 || quest.complete)) progressed = true;
  if ((sim.save.questsDone ?? 0) > 0) rewarded = true;
  if ((sim.save.quests?.length ?? 0) > 3) throw new Error("more than 3 quests");
  if (sim.save.hero.hp < 1) throw new Error("hero died");
}

const summary = {
  offered: sim.save.log.filter((line) => line.includes(" asks ")).length,
  done: sim.save.questsDone,
  active: sim.save.quests?.map((quest) => `${quest.title} ${quest.progress}/${quest.needed}`),
  progressed,
  rewarded,
  rewardLog: sim.save.log.find((line) => line.includes(" thanks ") || line.includes(" gives ")) ?? "",
};
console.log(JSON.stringify(summary, null, 2));
if (!progressed || !rewarded) throw new Error("quests were not completed by the simulation");
