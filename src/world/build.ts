import type { GameData } from '../core/data';
import type { BuildCtx } from '../objects/context';
import { BookBatch } from './books';
import type { Diorama } from './diorama';
import type { Materials } from './materials';
import { mergeStatic } from './optimize';
import { buildRoom } from './room';
import { buildStairs } from './stairs';
import { buildStreet } from './street';

export type DioramaId = 'street' | 'floor1' | 'stairs' | 'floor2';

/** 画面を描き直す機会を作る（読み込み画面の進み具合を見せるため） */
const yieldFrame = () => new Promise<void>((r) => setTimeout(r, 0));

/**
 * 4つの箱庭をすべて組み立てる（11章：始める前に全部組み立てておく。切り替えのときに待たせないため）。
 * onProgress には 0〜1 の進み具合を渡す
 */
export async function buildWorld(data: GameData, mats: Materials, onProgress: (p: number) => void = () => {}): Promise<Record<DioramaId, Diorama>> {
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

  const steps: [DioramaId, () => Diorama][] = [
    ['street', () => buildStreet(L.street, off.street, ctx)],
    ['floor1', () => buildRoom('floor1', L.floor1, off.floor1, ctx, roomOpt)],
    ['stairs', () => buildStairs(L.stairs, off.stairs, ctx)],
    ['floor2', () => buildRoom('floor2', L.floor2, off.floor2, ctx, roomOpt)],
  ];
  const world = {} as Record<DioramaId, Diorama>;
  for (let i = 0; i < steps.length; i++) {
    const [id, make] = steps[i];
    world[id] = make();
    onProgress((i + 1) / (steps.length + 1));
    await yieldFrame();
  }
  ctx.books.flush();
  for (const d of Object.values(world)) {
    mergeStatic(d);
    d.collectAnimated();
  }
  onProgress(1);
  return world;
}
