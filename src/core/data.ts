// public/data の JSON 3つを読み込む。型は使う分だけ書き、段が進むごとに足していく

export interface Config {
  camera: {
    fovDeg: number;
    shortSideMeters: number;
    defaultYawDeg: number;
    pitchLevelsDeg: number[];
    defaultPitchIndex: number;
    pitchChangeSec: number;
    followLerp: number;
    wallHideDot: number;
    streetYawLimitDeg: number;
  };
  lighting: {
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    sunColor: string;
    sunIntensity: number;
    sunDir: [number, number, number];
  };
  graphics: {
    shadows: boolean;
    shadowMapSize: number;
    maxPixelRatio: number;
    lowFpsThreshold: number;
    lowFpsWindowSec: number;
  };
  worldOffsets: Record<string, [number, number, number]>;
  [key: string]: unknown;
}

export type Palette = Record<string, string> & { books: string[] };

// ---- layout.json ----

/** 家具など。type ごとに使う項目が違うので、ほかの項目はゆるく受ける */
export interface ObjSpec {
  id: string;
  type: string;
  label?: string;
  x?: number;
  z?: number;
  y?: number;
  w?: number;
  d?: number;
  h?: number;
  facing?: number;
  wall?: string;
  [key: string]: any;
}

export type Side = 'north' | 'east' | 'south' | 'west';

export interface WallSpec {
  side: Side;
  openings?: { x0?: number; x1?: number; z0?: number; z1?: number; note?: string }[];
  kind?: 'window' | 'storefront';
  hiddenFromStreet?: boolean;
  [key: string]: any;
}

export interface ExtraFloorSpec {
  id: string;
  label?: string;
  x: number;
  z: number;
  w: number;
  d: number;
  y?: number;
  walkable?: boolean;
  visualSteps?: { x0: number; x1: number; count: number; dir: 'north' };
  /** 2階の階段の上り口：その辺から下っていく見た目だけの段 */
  stairsDown?: { edge: Side; steps: number };
  /** 壁を立てない辺（2階の階段の出口とレジ裏のあいだ。レジをL字に延ばすため） */
  noWalls?: Side[];
}

export interface SpawnSpec {
  x: number;
  z: number;
  facing: number;
  /** true なら、入ったときにカメラを向き（facing）の正面に合わせる（2階に上がったとき。9章） */
  cameraFront?: boolean;
  /** このドアが開いていたら、入ったあとに自分で閉める（1階に店の前から入ったとき。9章） */
  closeDoor?: string;
  /** ドアを閉めたあとに向く先（その箱庭の triggers の id。その中心の方を向く） */
  thenFaceTo?: string;
  /** ドアを閉めたあとに向く向き（度。thenFaceTo がないとき） */
  thenFacing?: number;
  /** false なら、振り返るときにカメラは回さない（店の前。左右の回転の制限があるため） */
  cameraTurns?: boolean;
}

export interface TriggerSpec {
  id: string;
  to: string;
  spawn: string;
  x: number;
  z: number;
  w: number;
  d: number;
  needsDoorOpen?: string;
  firstTimeEvent?: string;
}

export interface RoomSpec {
  name: string;
  size: { w: number; d: number };
  wallHeight: number;
  walls: WallSpec[];
  extraFloors?: ExtraFloorSpec[];
  objects: ObjSpec[];
  spawns: Record<string, SpawnSpec>;
  triggers: TriggerSpec[];
}

/** 階段の箱庭の、線で表した壁。(x0,z0) から (x1,z1) へ */
export interface StairWallSpec {
  id: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  height: number;
  /**
   * 壁の上の端から、外側へ斜めに倒した板を伸ばす（入って右の壁A）。
   * 板は、壁の線から外側へ reach m 離れたところで、高さ topY（2階の床の高さ）に届く
   */
  lean?: { reach: number; topY: number };
  /** この壁の上の端を、lean のある壁（id）の斜めの板の縁に合わせる（壁B。板とのあいだのすき間を埋める） */
  topUnder?: string;
}

export interface StairsSpec {
  name: string;
  width: number;
  rise: number;
  run: number;
  flights: any[];
  topY: number;
  floors: { id: string; y: number; x0: number; x1: number; z0: number; z1: number }[];
  walls: StairWallSpec[];
  objects: ObjSpec[];
  spawns: Record<string, SpawnSpec>;
  triggers: TriggerSpec[];
}

export interface StreetSpec {
  name: string;
  building: any;
  deck: { x0: number; x1: number; z0: number; z1: number; y: number };
  steps: any;
  tiles: { x0: number; x1: number; z0: number; z1: number; y: number };
  paving: { z0: number; z1: number; y: number };
  road: { z0: number; z1: number; y: number };
  neighbors: any[];
  objects: ObjSpec[];
  spawns: Record<string, SpawnSpec>;
  triggers: TriggerSpec[];
  interactables: any[];
  bounds: { x0: number; x1: number; z0: number; z1: number };
  showsDiorama?: { id: string };
}

export interface Layout {
  start: { diorama: string; spawn: string };
  dioramas: {
    street: StreetSpec;
    floor1: RoomSpec;
    stairs: StairsSpec;
    floor2: RoomSpec;
  };
  [key: string]: any;
}

export interface GameData {
  config: Config;
  palette: Palette;
  layout: Layout;
}

async function loadJson<T>(name: string): Promise<T> {
  const res = await fetch(`${import.meta.env.BASE_URL}data/${name}`);
  if (!res.ok) throw new Error(`${name} を読み込めませんでした（${res.status}）`);
  return (await res.json()) as T;
}

export async function loadGameData(): Promise<GameData> {
  const [config, palette, layout] = await Promise.all([
    loadJson<Config>('config.json'),
    loadJson<Palette>('palette.json'),
    loadJson<Layout>('layout.json'),
  ]);
  return { config, palette, layout };
}
