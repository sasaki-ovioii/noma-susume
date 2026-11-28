import * as THREE from 'three';
import './style.css';
import { loadGameData } from './core/data';
import { createRenderer } from './core/renderer';
import { Lights } from './core/lights';
import { CameraRig } from './core/cameraRig';
import { Input } from './core/input';
import { buildWorld, type DioramaId } from './world/build';
import { Materials } from './world/materials';
import { Player } from './player/player';
import { createCheckView } from './ui/checkView';

// 起動、読み込み、毎フレームの処理（3章）

const DEG = Math.PI / 180;

/** 確認用：箱庭ごとに、ボタンで移ったときの出現位置 */
const CHECK_SPAWN: Record<DioramaId, string> = {
  street: 'start',
  floor1: 'fromStreet',
  stairs: 'fromFloor1',
  floor2: 'fromStairs',
};

async function start() {
  const container = document.getElementById('app')!;
  const data = await loadGameData();
  const { config, palette, layout } = data;

  const renderer = createRenderer(container, config, palette);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(palette.background);

  const lights = new Lights(scene, config);
  const rig = new CameraRig(config);
  const mats = new Materials(palette);
  const world = buildWorld(data, mats);
  for (const d of Object.values(world)) {
    d.root.visible = false;
    scene.add(d.root);
  }

  const player = new Player(mats, config);
  scene.add(player.root);
  const input = new Input(container, config);
  /** 開いているドア（5段目で開け閉めする。いまは全部閉まっている） */
  const openDoors = new Set<string>();

  let current: DioramaId = layout.start.diorama as DioramaId;
  let pitchIndex = config.camera.defaultPitchIndex;
  rig.pitch = config.camera.pitchLevelsDeg[pitchIndex] * DEG;

  /** 箱庭を表示して、プレイヤーを spawn に置く */
  const enter = (id: DioramaId, spawnName: string) => {
    current = id;
    for (const d of Object.values(world)) {
      d.root.visible = false;
      d.viewedFromStreet = false;
    }
    const dio = world[id];
    dio.root.visible = true;
    const shown = [dio];
    const extra = id === 'street' ? layout.dioramas.street.showsDiorama?.id : undefined;
    if (extra && extra in world) {
      const e = world[extra as DioramaId];
      e.root.visible = true;
      e.viewedFromStreet = true;
      shown.push(e);
    }
    const sp = dio.spawns[spawnName];
    player.place(sp.x, sp.z, sp.facing, dio.collision);
    player.sync(dio.root.position);
    const box = new THREE.Box3();
    for (const s of shown) box.expandByObject(s.root);
    lights.fitShadowTo(box);
  };

  const params = new URLSearchParams(location.search);
  const startId = (params.get('view') as DioramaId) || current;
  createCheckView((id) => enter(id, CHECK_SPAWN[id]), startId in world ? startId : current);
  if (startId in world && startId !== current) enter(startId, CHECK_SPAWN[startId]);
  else enter(current, layout.start.spawn);
  if (params.has('yaw')) rig.yaw = Number(params.get('yaw')) * DEG;

  // ?debug=1 のときだけ、確認用にゲームの中身を外から触れるようにする（11章のデバッグ表示で使う）
  if (params.get('debug') === '1') {
    (window as unknown as { __game: unknown }).__game = {
      world,
      player,
      openDoors,
      enter,
      current: () => current,
      /** 箱庭の座標で (dx, dz) の向きへ seconds 秒歩かせる */
      walk(dx: number, dz: number, seconds: number) {
        const dio = world[current];
        const v = new THREE.Vector2(dx, dz);
        for (let t = 0; t < seconds; t += 1 / 60) player.update(1 / 60, v, dio.collision, openDoors);
        player.sync(dio.root.position);
        return { x: player.x, y: player.y, z: player.z };
      },
    };
  }

  function onResize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    rig.resize(w, h);
  }
  window.addEventListener('resize', onResize);
  onResize();

  // タブが裏に回ったら描画を止める（11章）
  const clock = new THREE.Clock();
  document.addEventListener('visibilitychange', () => {
    const visible = document.visibilityState === 'visible';
    renderer.setAnimationLoop(visible ? frame : null);
    if (visible) clock.getDelta();
  });

  const toCamera = new THREE.Vector3();
  const moveDir = new THREE.Vector2();
  function frame() {
    const dt = Math.min(clock.getDelta(), 0.1);
    const dio = world[current];

    // カメラの回転と角度（なめらかな切り替えと、追従の遅れは4段目で）
    rig.yaw += input.takeYawDeg() * DEG;
    const steps = input.takePitchSteps();
    if (steps) {
      const n = config.camera.pitchLevelsDeg.length;
      pitchIndex = Math.max(0, Math.min(n - 1, pitchIndex + steps));
      rig.pitch = config.camera.pitchLevelsDeg[pitchIndex] * DEG;
    }

    // スティックを上に倒すと、画面の奥の方向へ歩く（カメラの yaw を基準にする）
    const m = input.move();
    const sy = Math.sin(rig.yaw);
    const cy = Math.cos(rig.yaw);
    // 画面の奥 = (-sin yaw, -cos yaw)、画面の右 = (cos yaw, -sin yaw)
    moveDir.set(m.x * cy - m.y * sy, -m.x * sy - m.y * cy);
    player.update(dt, moveDir, dio.collision, openDoors);
    player.sync(dio.root.position);

    rig.target.set(player.root.position.x, player.root.position.y + 1.0, player.root.position.z);
    rig.update();
    toCamera.set(sy, 0, cy);
    for (const d of Object.values(world)) {
      if (d.root.visible) d.updateWallHiding(toCamera, config.camera.wallHideDot);
    }
    renderer.render(scene, rig.camera);
  }
  renderer.setAnimationLoop(frame);
}

start().catch((err) => {
  console.error(err);
  document.body.textContent = `読み込みに失敗しました：${err instanceof Error ? err.message : err}`;
});
