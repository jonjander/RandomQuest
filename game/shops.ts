import { getCatalog } from "./catalog";
import { HEAL_POTION_KINDS, isHealPotion } from "./potions";
import { questItemIds } from "./quests";
import { rngFrom } from "./rng";
import type { Hero, ItemDef, SaveBlob, ShopKind } from "./types";

const ITEM_BAG_LIMIT = 11;

export const SHOP_KINDS: ShopKind[] = ["weaponsmith", "druid", "baker", "mage", "shieldmaker", "alchemist"];

export function shopPrice(item: ItemDef): number {
  if (item.kind === "potion" || item.kind === "poison" || item.kind === "scroll") {
    return Math.max(item.value + 6, Math.round(item.value * 1.5));
  }
  return Math.max(item.value + 48, item.value * 6);
}

export function shopBuys(kind: ShopKind, item: ItemDef): boolean {
  if (kind === "weaponsmith") return item.kind === "weapon" || item.kind === "material" || item.kind === "trinket";
  if (kind === "shieldmaker") return item.kind === "armor" || item.kind === "material" || item.kind === "trinket";
  if (kind === "baker") return item.kind === "potion" || item.kind === "material";
  if (kind === "druid") return item.kind === "potion" || item.kind === "material";
  if (kind === "mage") return item.kind === "scroll" || item.kind === "potion" || item.kind === "trinket";
  return item.kind === "poison" || item.kind === "material" || item.kind === "potion";
}

function poolFor(kind: ShopKind): ItemDef[] {
  const catalog = getCatalog();
  if (kind === "weaponsmith") return catalog.weapons;
  if (kind === "shieldmaker") {
    const shields = catalog.items.filter((item) => item.kind === "armor" && item.name.toLowerCase().includes("shield"));
    const armor = catalog.items.filter((item) => item.kind === "armor");
    return shields.length >= 8 ? [...shields, ...armor] : armor;
  }
  if (kind === "baker") return catalog.items.filter((item) => item.kind === "potion");
  if (kind === "druid") return catalog.items.filter((item) => item.kind === "potion" || item.kind === "material");
  if (kind === "mage") return catalog.items.filter((item) => item.kind === "scroll" || (item.kind === "potion" && item.name.toLowerCase().includes("mana")));
  return catalog.items.filter((item) => item.kind === "poison" || item.kind === "potion");
}

function bestUpgrade(kind: ShopKind, hero: Hero, source: ItemDef[]): ItemDef | null {
  const catalog = getCatalog();
  if (kind === "weaponsmith") {
    const power = catalog.itemById.get(hero.weaponId)?.power ?? 0;
    return source.filter((item) => item.kind === "weapon" && item.power > power).sort((a, b) => b.power - a.power || b.value - a.value)[0] ?? null;
  }
  if (kind === "shieldmaker") {
    const power = hero.armorId ? catalog.itemById.get(hero.armorId)?.power ?? 0 : 0;
    return source.filter((item) => item.kind === "armor" && item.power > power).sort((a, b) => b.power - a.power || b.value - a.value)[0] ?? null;
  }
  return null;
}

export function shopStock(kind: ShopKind, hero: Hero, seed: number, visit: number): ItemDef[] {
  const pool = poolFor(kind).filter((item) => item.level <= hero.level + 3);
  const source = pool.length > 0 ? pool : poolFor(kind);
  const rng = rngFrom(seed, `shop:${kind}:${visit}:${hero.level}`);
  const picked: ItemDef[] = [];
  const used = new Set<number>();
  const upgrade = bestUpgrade(kind, hero, source);
  if (upgrade) {
    picked.push(upgrade);
    used.add(upgrade.id);
  }
  if (kind === "baker" || kind === "druid") {
    const heals = source.filter((item) => isHealPotion(item));
    for (const healKind of HEAL_POTION_KINDS) {
      if (picked.length >= 5) break;
      const options = heals.filter((item) => item.healKind === healKind.id && !used.has(item.id));
      if (options.length === 0) continue;
      const item = options[Math.floor(rng() * options.length)]!;
      used.add(item.id);
      picked.push(item);
    }
  }
  let guard = 0;
  while (picked.length < 5 && guard < 80 && source.length > 0) {
    guard += 1;
    const item = source[Math.floor(rng() * source.length)]!;
    if (used.has(item.id)) continue;
    used.add(item.id);
    picked.push(item);
  }
  return picked.sort((a, b) => a.value - b.value || a.id - b.id);
}

export function keptPotionCount(hero: Hero): number {
  const catalog = getCatalog();
  return hero.inventory.reduce((sum, slot) => {
    const item = catalog.itemById.get(slot.itemId);
    return isHealPotion(item) ? sum + slot.qty : sum;
  }, 0);
}

export function sellableSlots(save: SaveBlob, keepPotions = 3): Array<{ itemId: number; qty: number; value: number }> {
  const catalog = getCatalog();
  const hero = save.hero;
  const quests = questItemIds(save);
  let potionsKept = 0;
  const out: Array<{ itemId: number; qty: number; value: number }> = [];
  for (const slot of hero.inventory) {
    const item = catalog.itemById.get(slot.itemId);
    if (!item || slot.qty <= 0) continue;
    if (slot.itemId === hero.weaponId || slot.itemId === hero.armorId) continue;
    if (quests.has(slot.itemId)) continue;
    if (isHealPotion(item)) {
      const keep = Math.min(slot.qty, Math.max(0, keepPotions - potionsKept));
      potionsKept += keep;
      if (slot.qty > keep) out.push({ itemId: slot.itemId, qty: slot.qty - keep, value: item.value });
      continue;
    }
    if (item.kind === "potion") {
      out.push({ itemId: slot.itemId, qty: slot.qty, value: item.value });
      continue;
    }
    out.push({ itemId: slot.itemId, qty: slot.qty, value: item.value });
  }
  return out;
}

export function spareGoods(save: SaveBlob): boolean {
  return sellableSlots(save).length > 0;
}

function canCarry(hero: Hero, itemId: number): boolean {
  return hero.inventory.some((slot) => slot.itemId === itemId) || hero.inventory.length < ITEM_BAG_LIMIT;
}

export function wantedItem(kind: ShopKind, hero: Hero, stock: ItemDef[], save?: SaveBlob): ItemDef | null {
  const catalog = getCatalog();
  const weaponPower = catalog.itemById.get(hero.weaponId)?.power ?? 0;
  const armorPower = hero.armorId ? catalog.itemById.get(hero.armorId)?.power ?? 0 : 0;
  const purse = save ? goldAfterSelling(save) : hero.gold;
  if (kind === "weaponsmith") {
    return stock
      .filter((item) => item.kind === "weapon" && item.power > weaponPower && shopPrice(item) <= purse)
      .sort((a, b) => b.power - a.power || a.value - b.value)[0] ?? null;
  }
  if (kind === "shieldmaker") {
    return stock
      .filter((item) => item.kind === "armor" && item.power > armorPower && shopPrice(item) <= purse)
      .sort((a, b) => b.power - a.power || a.value - b.value)[0] ?? null;
  }
  if (kind === "baker" || kind === "druid") {
    if (keptPotionCount(hero) >= 3) return null;
    return stock.filter((item) => isHealPotion(item)).sort((a, b) => shopPrice(a) - shopPrice(b) || a.value - b.value)[0]
      ?? stock.filter((item) => item.kind === "potion").sort((a, b) => shopPrice(a) - shopPrice(b) || a.value - b.value)[0]
      ?? null;
  }
  if (kind === "mage") {
    const hasScroll = hero.inventory.some((slot) => catalog.itemById.get(slot.itemId)?.kind === "scroll");
    if (hasScroll) return stock.filter((item) => item.kind === "potion").sort((a, b) => a.value - b.value)[0] ?? null;
    return stock.filter((item) => item.kind === "scroll").sort((a, b) => b.power - a.power)[0] ?? stock[0] ?? null;
  }
  const hasPoison = hero.inventory.some((slot) => catalog.itemById.get(slot.itemId)?.kind === "poison");
  if (hasPoison && keptPotionCount(hero) >= 2) return null;
  return stock.filter((item) => item.kind === (hasPoison ? "potion" : "poison")).sort((a, b) => a.value - b.value)[0] ?? stock[0] ?? null;
}

export function pickShopKind(save: SaveBlob, available?: ShopKind[]): ShopKind {
  const hero = save.hero;
  const catalog = getCatalog();
  const weaponPower = catalog.itemById.get(hero.weaponId)?.power ?? 0;
  const armorPower = hero.armorId ? catalog.itemById.get(hero.armorId)?.power ?? 0 : 0;
  const visit = hero.villageVisits;
  const weaponUpgrade = catalog.weapons
    .filter((item) => item.level <= hero.level + 3 && item.power > weaponPower)
    .sort((a, b) => b.power - a.power || b.value - a.value)[0];
  const armorUpgrade = catalog.items
    .filter((item) => item.kind === "armor" && item.level <= hero.level + 3 && item.power > armorPower)
    .sort((a, b) => b.power - a.power || b.value - a.value)[0];
  const pick = (kind: ShopKind): ShopKind => {
    if (!available || available.length === 0 || available.includes(kind)) return kind;
    if ((kind === "baker" || kind === "druid") && available.includes("baker")) return "baker";
    if ((kind === "baker" || kind === "druid") && available.includes("druid")) return "druid";
    if (kind === "weaponsmith" && available.includes("shieldmaker")) return "shieldmaker";
    if (kind === "shieldmaker" && available.includes("weaponsmith")) return "weaponsmith";
    return available[visit % available.length]!;
  };
  if (keptPotionCount(hero) < 3) return pick(visit % 2 === 0 ? "baker" : "druid");
  if (weaponUpgrade && hero.gold < shopPrice(weaponUpgrade)) return pick("weaponsmith");
  if (armorUpgrade && hero.gold < shopPrice(armorUpgrade)) return pick("shieldmaker");
  if (hero.inventory.length >= ITEM_BAG_LIMIT - 1) {
    if (weaponUpgrade) return pick("weaponsmith");
    if (armorUpgrade) return pick("shieldmaker");
    return pick(spareGoods(save) ? SHOP_KINDS[visit % SHOP_KINDS.length]! : "weaponsmith");
  }
  if (weaponUpgrade && visit % 3 !== 2) return pick("weaponsmith");
  if (armorUpgrade) return pick("shieldmaker");
  if (!hero.inventory.some((slot) => catalog.itemById.get(slot.itemId)?.kind === "scroll")) return pick("mage");
  if (!hero.inventory.some((slot) => catalog.itemById.get(slot.itemId)?.kind === "poison")) return pick("alchemist");
  return pick(SHOP_KINDS[visit % SHOP_KINDS.length]!);
}

export function sellOne(hero: Hero, itemId: number): number {
  const catalog = getCatalog();
  const item = catalog.itemById.get(itemId);
  const slot = hero.inventory.find((entry) => entry.itemId === itemId);
  if (!item || !slot || slot.qty <= 0) return 0;
  slot.qty -= 1;
  if (slot.qty <= 0) hero.inventory = hero.inventory.filter((entry) => entry.qty > 0);
  hero.gold += item.value;
  return item.value;
}

export function buyItem(hero: Hero, item: ItemDef): boolean {
  const price = shopPrice(item);
  if (hero.gold < price || !canCarry(hero, item.id)) return false;
  hero.gold -= price;
  const slot = hero.inventory.find((entry) => entry.itemId === item.id);
  if (slot) slot.qty += 1;
  else hero.inventory.push({ itemId: item.id, qty: 1 });
  if (item.kind === "weapon" && item.power > (getCatalog().itemById.get(hero.weaponId)?.power ?? 0)) hero.weaponId = item.id;
  if (item.kind === "armor" && item.power > (hero.armorId ? getCatalog().itemById.get(hero.armorId)?.power ?? 0 : 0)) hero.armorId = item.id;
  return true;
}

export function goldAfterSelling(save: SaveBlob): number {
  return save.hero.gold + sellableSlots(save).reduce((sum, slot) => sum + slot.value * slot.qty, 0);
}

export function canCarryItem(hero: Hero, itemId: number): boolean {
  return hero.inventory.some((slot) => slot.itemId === itemId) || hero.inventory.length < ITEM_BAG_LIMIT;
}

export function wantsUpgradeTrip(save: SaveBlob): boolean {
  const hero = save.hero;
  const catalog = getCatalog();
  if (!spareGoods(save) || hero.lootCount < 1) return false;
  const weaponPower = catalog.itemById.get(hero.weaponId)?.power ?? 0;
  const armorPower = hero.armorId ? catalog.itemById.get(hero.armorId)?.power ?? 0 : 0;
  const weapon = catalog.weapons
    .filter((item) => item.level <= hero.level + 3 && item.power > weaponPower)
    .sort((a, b) => b.power - a.power || b.value - a.value)[0];
  const armor = catalog.items
    .filter((item) => item.kind === "armor" && item.level <= hero.level + 3 && item.power > armorPower)
    .sort((a, b) => b.power - a.power || b.value - a.value)[0];
  const target = weapon ?? armor;
  if (!target) return false;
  return hero.gold < shopPrice(target) && goldAfterSelling(save) >= shopPrice(target);
}

export function sellQueueFor(save: SaveBlob, item: ItemDef | null, copies = 1): number[] {
  const queue: number[] = [];
  const stacked = Boolean(item && save.hero.inventory.some((slot) => slot.itemId === item.id));
  const needCopies = Math.max(1, copies);
  const fill = (slots: Array<{ itemId: number; qty: number; value: number }>, goldStart: number, bagStart: number) => {
    let gold = goldStart;
    let bag = bagStart;
    for (const slot of slots) {
      for (let i = 0; i < slot.qty; i++) {
        const needGold = Boolean(item && gold < shopPrice(item) * needCopies);
        const needSpace = Boolean(item && !stacked && bag >= ITEM_BAG_LIMIT);
        const overflow = !item && bag >= ITEM_BAG_LIMIT;
        const makeRoom = !item && bag > ITEM_BAG_LIMIT - 3;
        if (!needGold && !needSpace && !overflow && !makeRoom) return { gold, bag };
        queue.push(slot.itemId);
        gold += slot.value;
        const remaining = slot.qty - i - 1;
        if (remaining <= 0) bag -= 1;
      }
    }
    return { gold, bag };
  };
  const first = fill(sellableSlots(save), save.hero.gold, save.hero.inventory.length);
  if (first.bag >= ITEM_BAG_LIMIT || (item && !stacked && first.bag >= ITEM_BAG_LIMIT) || (item && first.gold < shopPrice(item) * needCopies)) {
    const sold = new Map<number, number>();
    for (const itemId of queue) sold.set(itemId, (sold.get(itemId) ?? 0) + 1);
    const extra = sellableSlots(save, 0)
      .map((slot) => ({ ...slot, qty: slot.qty - (sold.get(slot.itemId) ?? 0) }))
      .filter((slot) => slot.qty > 0);
    fill(extra, first.gold, first.bag);
  }
  return queue;
}
