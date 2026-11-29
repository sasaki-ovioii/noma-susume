import type { GameData } from '../core/data';
import type { BuildCtx } from '../objects/context';
import { BookBatch } from './books';
import type { Diorama } from './diorama';
import type { Materials } from './materials';
import { buildRoom } from './room';
import { buildStairs } from './stairs';
import { buildStreet } from './street';

export type DioramaId = 'street' | 'floor1' | 'stairs' | 'floor2';

/** 4つの箱庭をすべて組み立てる（11章：始める前に全部組み立てておく） */
export function buildWorld(data: GameData, mats: Materials): Record<DioramaId, Diorama> {
  const { config, palette, layout } = data;
  const ctx: BuildCtx = { mats, books: new BookBatch(), palette, config };
  const off = config.worldOffsets;
  const L = layout.dioramas;
  const sf = L.street.building.storefront;

  const roomOpt = {
    storefrontHeight: sf.y1 - L.street.building.floor1Y,
    storefrontText: sf.glassText?.text,
    stepRise: L.stairs.rise,
    stepRun: L.stairs.run,
  };

  const world = {
    street: buildStreet(L.street, off.street, ctx),
    floor1: buildRoom('floor1', L.floor1, off.floor1, ctx, roomOpt),
    stairs: buildStairs(L.stairs, off.stairs, ctx),
    floor2: buildRoom('floor2', L.floor2, off.floor2, ctx, roomOpt),
  };
  ctx.books.flush();
  for (const d of Object.values(world)) d.collectAnimated();
  return world;
}
