import * as THREE from 'three';
import './style.css';
import { loadGameData } from './core/data';
import { createRenderer } from './core/renderer';
import { Lights } from './core/lights';
import { CameraRig } from './core/cameraRig';
import { buildWorld, type DioramaId } from './world/build';
import { createCheckView } from './ui/checkView';

// 起動、読み込み、毎フレームの処理（3章）

const DEG = Math.PI / 180;

async function start() {
  const container = document.getElementById('app')!;
  const data = await loadGameData();
  const { config, palette, layout } = data;

  const renderer = createRenderer(container, config, palette);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(palette.background);

  const lights = new Lights(scene, config);
  const rig = new CameraRig(config);

  const world = buildWorld(data);
  for (const d of Object.values(world)) {
    d.root.visible = false;
    scene.add(d.root);
  }

  // --- 2段目の確認用（4段目でプレイヤーとカメラ操作に置き換える）---
  const params = new URLSearchParams(location.search);
  let current = (params.get('view') as DioramaId) || (layout.start.diorama as DioramaId);
  if (!(current in world)) current = 'street';
  let pitchIndex = Number(params.get('pitch') ?? config.camera.defaultPitchIndex);
  rig.pitch = config.camera.pitchLevelsDeg[pitchIndex] * DEG;
  if (params.has('yaw')) rig.yaw = Number(params.get('yaw')) * DEG;
  let wholeView = params.get('near') !== '1';

  const show = (id: DioramaId) => {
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
    const b = dio.bounds;
    const o = dio.root.position;
    rig.target.set(o.x + (b.x0 + b.x1) / 2, o.y + 1.0, o.z + (b.z0 + b.z1) / 2);
    rig.shortSideOverride = wholeView ? Math.max(b.x1 - b.x0, b.z1 - b.z0, 5) * 1.25 : params.has('zoom') ? Number(params.get('zoom')) : null;
    onResize();
    const box = new THREE.Box3();
    for (const s of shown) box.expandByObject(s.root);
    lights.fitShadowTo(box);
  };

  createCheckView(
    container,
    {
      select: show,
      rotate: (dx) => {
        rig.yaw -= dx * (config.controls as { yawDegPerPixel: number }).yawDegPerPixel * DEG;
      },
      pitch: (step) => {
        const n = config.camera.pitchLevelsDeg.length;
        pitchIndex = (pitchIndex + step + n) % n;
        rig.pitch = config.camera.pitchLevelsDeg[pitchIndex] * DEG;
      },
      zoom: () => {
        wholeView = !wholeView;
        show(current);
      },
    },
    current,
  );
  // --- 確認用ここまで ---

  function onResize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    rig.resize(w, h);
  }
  window.addEventListener('resize', onResize);
  show(current);

  // タブが裏に回ったら描画を止める（11章）
  document.addEventListener('visibilitychange', () => {
    renderer.setAnimationLoop(document.visibilityState === 'visible' ? frame : null);
  });

  const toCamera = new THREE.Vector3();
  function frame() {
    rig.update();
    toCamera.set(Math.sin(rig.yaw), 0, Math.cos(rig.yaw));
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
