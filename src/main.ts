import * as THREE from 'three';
import './style.css';
import { loadGameData } from './core/data';
import { createRenderer } from './core/renderer';
import { Lights } from './core/lights';
import { CameraRig } from './core/cameraRig';

// 起動、読み込み、毎フレームの処理（3章）

async function start() {
  const container = document.getElementById('app')!;
  const data = await loadGameData();
  const { config, palette } = data;

  const renderer = createRenderer(container, config, palette);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(palette.background);

  const lights = new Lights(scene, config);
  const rig = new CameraRig(config);

  // --- 1段目の確認用（2段目で箱庭に置き換えて消す）---
  // 1階と同じ大きさの床と、プレイヤーと同じ身長の箱を置いて、光・影・カメラの見え方を確かめる
  const testGroup = new THREE.Group();
  const f1 = { w: 8.44, d: 4.59 };
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(f1.w, 0.05, f1.d),
    new THREE.MeshLambertMaterial({ color: palette.floorConcrete, flatShading: true }),
  );
  floor.position.set(f1.w / 2, -0.025, f1.d / 2);
  floor.receiveShadow = true;
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.4, 1.6, 0.3),
    new THREE.MeshLambertMaterial({ color: palette.player, flatShading: true }),
  );
  box.position.set(f1.w / 2, 0.8, f1.d / 2);
  box.castShadow = true;
  testGroup.add(floor, box);
  scene.add(testGroup);
  rig.target.set(f1.w / 2, 1.0, f1.d / 2);
  lights.fitShadowTo(new THREE.Box3().setFromObject(testGroup));
  // --- 確認用ここまで ---

  const onResize = () => {
    const w = container.clientWidth;
    const h = container.clientHeight;
    renderer.setSize(w, h, false);
    rig.resize(w, h);
  };
  window.addEventListener('resize', onResize);
  onResize();

  // タブが裏に回ったら描画を止める（11章）。setAnimationLoop は hidden のあいだ止める
  let running = true;
  document.addEventListener('visibilitychange', () => {
    running = document.visibilityState === 'visible';
    renderer.setAnimationLoop(running ? frame : null);
  });

  function frame() {
    rig.update();
    renderer.render(scene, rig.camera);
  }
  renderer.setAnimationLoop(frame);
}

start().catch((err) => {
  console.error(err);
  document.body.textContent = `読み込みに失敗しました：${err instanceof Error ? err.message : err}`;
});
