import * as THREE from 'three';
import './style.css';
import { loadGameData } from './core/data';
import { createRenderer } from './core/renderer';
import { Lights } from './core/lights';
import { CameraRig } from './core/cameraRig';
import { Input } from './core/input';
import { Doors } from './core/doors';
import { Switcher, type SwitchRequest } from './core/switcher';
import { LookAround } from './core/lookAround';
import { DoorAction, type DoorGestureConfig } from './core/doorAction';
import { CloseOnEnter, type CloseOnEnterConfig } from './core/closeOnEnter';
import type { ViewMode } from './core/cameraRig';
import { ViewSwitch, type ViewSwitchConfig } from './ui/viewSwitch';
import { buildWorld, type DioramaId } from './world/build';
import { Materials } from './world/materials';
import { Player } from './player/player';
import { Fade } from './ui/fade';
import { DoorButton } from './ui/doorButton';
import { Loading } from './ui/loading';
import { DebugPanel } from './ui/debug';
import { buildCollisionLines } from './ui/collisionLines';

// 起動、読み込み、毎フレームの処理（3章）

const DEG = Math.PI / 180;

/** ?debug=1&view=… で始めるときの出現位置（確認用） */
const DEBUG_SPAWN: Record<DioramaId, string> = {
  street: 'start',
  floor1: 'fromStreet',
  stairs: 'fromFloor1',
  floor2: 'fromStairs',
};

const loading = new Loading();

async function start() {
  const container = document.getElementById('app')!;
  // 読み込むのは JavaScript と JSON 3つだけ（11章）
  const data = await loadGameData();
  loading.set(0.15);
  const { config, palette, layout } = data;
  const params = new URLSearchParams(location.search);
  const debug = params.get('debug') === '1';

  const renderer = createRenderer(container, config, palette);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(palette.background);

  const lights = new Lights(scene, config);
  const rig = new CameraRig(config);
  const mats = new Materials(palette);
  const world = await buildWorld(data, mats, (p) => loading.set(0.15 + p * 0.8));
  for (const d of Object.values(world)) {
    d.root.visible = false;
    scene.add(d.root);
  }

  const player = new Player(mats, config);
  scene.add(player.root);
  const input = new Input(container, config);
  const doors = new Doors(config, Object.values(world));
  const switcher = new Switcher(config, new Fade(palette.background));
  const look = new LookAround(config, rig);
  /** 一度流れた演出（そのプレイ中は二度と流さない。記録は保存しない） */
  const playedEvents = new Set<string>();
  // ドアに手を伸ばす仕草と、1階に入ったら自分でドアを閉める流れ（8〜9章）
  const doorAction = new DoorAction(config.doorGesture as DoorGestureConfig, doors, player);
  const closeOnEnter = new CloseOnEnter(config.closeOnEnter as CloseOnEnterConfig, doorAction, player, rig);
  /** 今いる箱庭の、そのドアのガラス */
  const paneOf = (id: string) => world[current].doors.find((d) => d.id === id)?.pane ?? null;
  /** 自動で進む演出のあいだ（操作・ドアのボタン・切り替えを止める） */
  const inCutscene = () => look.running || closeOnEnter.running;

  // 三人称と一人称のスイッチ（右上）。演出のあいだは押せない
  const vsConfig = config.viewSwitch as ViewSwitchConfig;
  const viewSwitch = new ViewSwitch(vsConfig);
  /** プレイヤーが選んでいる視点（見回しの演出のあとは、この視点に戻る） */
  let chosenMode: ViewMode = 'third';
  const selectView = (mode: ViewMode) => {
    if (inCutscene()) return;
    chosenMode = mode;
    rig.setMode(mode);
  };
  viewSwitch.onSelect = selectView;
  const viewKey = `Key${vsConfig.pcKey.toUpperCase()}`;
  window.addEventListener('keydown', (e) => {
    if (e.code === viewKey && !e.repeat) selectView(chosenMode === 'third' ? 'first' : 'third');
  });

  const interact = config.interact as { radius: number; buttonWidthPx: number; buttonHeightPx: number; pcKey: string };
  const doorButton = new DoorButton(interact.buttonWidthPx, interact.buttonHeightPx);
  /** ドアのボタンの文字（店の前の interactables から） */
  const doorLabels = new Map<string, { open: string; close: string }>();
  for (const it of layout.dioramas.street.interactables ?? []) {
    if (it.kind === 'door') doorLabels.set(it.id, { open: it.labelOpen, close: it.labelClose });
  }

  let current: DioramaId = layout.start.diorama as DioramaId;

  /** 注視点を収める範囲（今いる箱庭の床の範囲。ワールドの座標） */
  const targetBounds = (id: DioramaId) => {
    const d = world[id];
    const o = d.root.position;
    return { x0: d.bounds.x0 + o.x, x1: d.bounds.x1 + o.x, z0: d.bounds.z0 + o.z, z1: d.bounds.z1 + o.z };
  };
  const goal = new THREE.Vector3();
  const playerGoal = () => goal.set(player.root.position.x, player.root.position.y + 1.0, player.root.position.z);

  /** 箱庭を表示して、プレイヤーを spawn に置く（9章の切り替えの 2〜3） */
  const enter = (id: DioramaId, spawnName: string) => {
    current = id;
    for (const d of Object.values(world)) {
      d.root.visible = false;
      d.viewedFromStreet = false;
    }
    const dio = world[id];
    dio.root.visible = true;
    const shown = [dio];
    // 店の前にいるあいだは、1階の箱庭も表示する（ガラス越しに中が見える）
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
    // yaw と pitch はそのまま引き継ぐ。店の前に戻るときは、制限の範囲に収める（7章）
    rig.setYawLimit(id === 'street' ? config.camera.streetYawLimitDeg * DEG : null);
    // cameraFront の出現位置では、カメラを向きの正面（プレイヤーの真後ろから見る）に合わせ直す
    if (sp.cameraFront) rig.yaw = -sp.facing * DEG;
    // カメラの注視点も、追従の遅れなしですぐプレイヤーに合わせる
    rig.snapTo(playerGoal(), targetBounds(id));
    const box = new THREE.Box3();
    for (const s of shown) box.expandByObject(s.root);
    lights.fitShadowTo(box);
  };

  switcher.onSwitch = (r: SwitchRequest) => enter(r.to as DioramaId, r.spawn);
  switcher.onFadeInStart = (r: SwitchRequest) => {
    // 初めて2階に上がったときだけ、フェードインと同時に見回しの演出を始める
    if (r.event === 'lookAround' && !playedEvents.has(r.event)) {
      playedEvents.add(r.event);
      const dio = world[r.to as DioramaId];
      const sp = dio.spawns[r.spawn];
      // 見回すのは、出現位置から2歩ほど前（レジが視野に入りすぎないように）。歩けない場所なら出現位置のまま
      const f = (sp.facing * Math.PI) / 180;
      const fx = sp.x + Math.sin(f) * look.forwardM;
      const fz = sp.z - Math.cos(f) * look.forwardM;
      if (dio.collision.canStand(fx, fz, (config.controls as { playerRadius: number }).playerRadius, doors.open)) {
        player.place(fx, fz, sp.facing, dio.collision);
        player.sync(dio.root.position);
        rig.snapTo(playerGoal(), targetBounds(current));
      }
      look.start(sp.facing, chosenMode);
    }
    // 入口のドアを通ったら、開いているドアを自分で閉めて振り返る（1階では階段の方へ、店の前では通りの方へ）
    const sp = world[r.to as DioramaId].spawns[r.spawn];
    const pane = sp.closeDoor ? paneOf(sp.closeDoor) : null;
    if (sp.closeDoor && pane && doors.isOpen(sp.closeDoor)) {
      const t = sp.thenFaceTo ? world[r.to as DioramaId].triggers.find((g) => g.id === sp.thenFaceTo) : undefined;
      const thenFacing = t ? (Math.atan2(t.x - sp.x, -(t.z - sp.z)) * 180) / Math.PI : (sp.thenFacing ?? sp.facing);
      closeOnEnter.start(sp.closeDoor, pane, thenFacing, sp.cameraTurns !== false);
    }
  };

  /** 近くにあるドア（中心から interact.radius 以内） */
  const nearDoor = () => {
    const dio = world[current];
    return dio.doorSpots.find((s) => Math.hypot(player.x - s.x, player.z - s.z) <= interact.radius) ?? null;
  };
  const pressDoor = () => {
    if (switcher.busy || inCutscene() || doorAction.running) return;
    const d = nearDoor();
    const pane = d ? paneOf(d.id) : null;
    if (d && pane) doorAction.start(d.id, pane);
  };
  doorButton.onPress = pressDoor;
  const pcKey = `Key${interact.pcKey.toUpperCase()}`;
  window.addEventListener('keydown', (e) => {
    if (e.code === pcKey && !e.repeat) pressDoor();
  });

  const startView = debug ? (params.get('view') as DioramaId | null) : null;
  if (startView && startView in world) enter(startView, DEBUG_SPAWN[startView]);
  else enter(current, layout.start.spawn);
  if (debug && params.has('yaw')) rig.rotate(Number(params.get('yaw')) - rig.yaw / DEG);

  // デバッグ表示（11章）：fps などを出し、C キーで当たり判定と切り替え場所の線を出す
  const debugPanel = debug ? new DebugPanel() : null;
  const collisionLines = debug ? Object.values(world).map((d) => buildCollisionLines(d)) : [];
  let showLines = false;
  if (debug) {
    window.addEventListener('keydown', (e) => {
      if (e.code !== 'KeyC' || e.repeat) return;
      showLines = !showLines;
      for (const l of collisionLines) l.visible = showLines;
    });
  }

  // ?debug=1 のときだけ、確認用にゲームの中身を外から触れるようにする
  if (debug) {
    (window as unknown as { __game: unknown }).__game = {
      world,
      player,
      rig,
      renderer,
      doors,
      switcher,
      look,
      enter,
      selectView,
      current: () => current,
      /** 箱庭の座標で (dx, dz) の向きへ seconds 秒歩かせる（切り替えは起こさない） */
      walk(dx: number, dz: number, seconds: number) {
        const dio = world[current];
        const v = new THREE.Vector2(dx, dz);
        for (let t = 0; t < seconds; t += 1 / 60) player.update(1 / 60, v, dio.collision, doors.open);
        player.sync(dio.root.position);
        return { x: player.x, y: player.y, z: player.z };
      },
      /** 歩きながら毎フレームの処理も進める（切り替えも起こる） */
      hold: { x: 0, y: 0 },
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

  // 3秒間の平均が28fpsを下回ったら、影を切って、画素の密度を1倍に下げる（11章。一度だけ）
  const g = config.graphics;
  let lowQuality = false;
  let fpsFrames = 0;
  let fpsTime = 0;
  const checkFps = (dt: number) => {
    if (lowQuality) return;
    fpsFrames++;
    fpsTime += dt;
    if (fpsTime < g.lowFpsWindowSec) return;
    const avg = fpsFrames / fpsTime;
    fpsFrames = 0;
    fpsTime = 0;
    if (avg >= g.lowFpsThreshold) return;
    lowQuality = true;
    renderer.shadowMap.enabled = false;
    lights.sun.castShadow = false;
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      if (m) (Array.isArray(m) ? m : [m]).forEach((x) => (x.needsUpdate = true));
    });
    renderer.setPixelRatio(1);
    onResize();
  };

  const toCamera = new THREE.Vector3();
  const moveDir = new THREE.Vector2();
  const debugHold = debug ? (window as unknown as { __game: { hold: { x: number; y: number } } }).__game.hold : null;
  function frame() {
    const rawDt = clock.getDelta();
    const dt = Math.min(rawDt, 0.1);
    checkFps(rawDt);
    switcher.update(dt);
    doors.update(dt);
    const dio = world[current];

    // 切り替えと演出のあいだは、操作を受け付けない
    input.enabled = !switcher.busy && !inCutscene() && !doorAction.holding;

    // カメラの左右の回転と、縦の角度（7章）
    rig.rotate(input.takeYawDeg());
    const steps = input.takePitchSteps();
    if (steps) rig.changePitch(steps);

    // スティックを上に倒すと、画面の奥の方向へ歩く（カメラの yaw を基準にする）
    const m = input.move();
    if (debugHold && input.enabled && (debugHold.x || debugHold.y)) {
      m.x = debugHold.x;
      m.y = debugHold.y;
    }
    const sy = Math.sin(rig.yaw);
    const cy = Math.cos(rig.yaw);
    // 画面の奥 = (-sin yaw, -cos yaw)、画面の右 = (cos yaw, -sin yaw)
    moveDir.set(m.x * cy - m.y * sy, -m.x * sy - m.y * cy);
    player.update(dt, moveDir, dio.collision, doors.open);
    closeOnEnter.update(dt);
    doorAction.update(dt);
    player.sync(dio.root.position);

    // 切り替え場所に入ったら、次の箱庭へ（9章）
    if (switcher.ready && !inCutscene()) {
      for (const t of dio.triggers) {
        const inside = Math.abs(player.x - t.x) <= t.w / 2 && Math.abs(player.z - t.z) <= t.d / 2;
        if (!inside) continue;
        if (t.needsDoorOpen && !doors.isOpen(t.needsDoorOpen)) continue;
        switcher.request({ to: t.to, spawn: t.spawn, event: t.firstTimeEvent });
        break;
      }
    }

    // 入口のドアのボタン（近づくと出る。開いていれば「閉める」）
    const near = !switcher.busy && !inCutscene() ? nearDoor() : null;
    if (near) {
      const lb = doorLabels.get(near.id);
      doorButton.show(doors.isOpen(near.id) ? (lb?.close ?? '閉める') : (lb?.open ?? '開ける'), doors.isMoving(near.id) || doorAction.running);
    } else doorButton.show(null);

    // カメラ。見回しの演出のあいだは、演出が向きと視点を動かす
    if (look.running) look.update(dt);
    rig.update(dt, playerGoal(), targetBounds(current), player.root.position);
    // 一人称に近いあいだは、プレイヤーの体を隠す
    player.root.visible = !rig.isFirstPersonish;
    viewSwitch.show(look.running ? 'first' : chosenMode, inCutscene());

    // 見えている箱庭だけ、植物の揺れなどを動かす
    const now = clock.elapsedTime;
    for (const d of Object.values(world)) if (d.root.visible) d.animate(now);

    // 手前の壁を消す（ドールハウス式。7章）。一人称の間は止めて、4つの壁をすべて表示する（9章）
    const toCam = rig.isFirstPersonish ? null : rig.toCamera(toCamera);
    for (const d of Object.values(world)) {
      if (d.root.visible) d.updateWallHiding(toCam, config.camera.wallHideDot);
    }
    renderer.render(scene, rig.camera);
    debugPanel?.update(rawDt, {
      diorama: current,
      x: player.x,
      y: player.y,
      z: player.z,
      calls: renderer.info.render.calls,
      triangles: renderer.info.render.triangles,
      lines: showLines,
      lowQuality,
    });
  }
  renderer.setAnimationLoop(frame);
  // 組み立てが終わったら、そのまま店の前から始める（タップを待たない）
  loading.set(1);
  loading.hide();
}

start().catch((err) => {
  console.error(err);
  loading.error(`読み込みに失敗しました：${err instanceof Error ? err.message : err}`);
});
