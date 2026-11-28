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

// layout.json はまだ中身を使わない（2段目で型を書く）
export type Layout = Record<string, unknown>;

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
