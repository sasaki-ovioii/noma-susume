import * as THREE from 'three';
import type { ObjSpec } from '../core/data';
import { bar, box, cyl, torus } from '../world/shapes';
import { pick } from '../world/random';
import type { BuildCtx, Frame } from './context';

// 店の前の小物（utility_pole, bike）

export function utilityPole(o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const r = o.radius ?? 0.15;
  f.group.add(cyl(ctx.mats.get('pole'), r * 0.85, r, o.h ?? 9, 0, 0, 0, 10));
}

/** 自転車の車体の色の候補（落ち着いた色。palette.json のキー） */
const BIKE_COLORS = ['ironBlack', 'pants', 'awning', 'neighborDoor', 'cushionBlue', 'curtainGrey'];

/** 自転車。細い輪の車輪2つ、細い箱のフレーム、サドル、ハンドル。正面（+z）が前輪 */
export function bike(_o: ObjSpec, f: Frame, ctx: BuildCtx) {
  const g = f.group;
  const tire = ctx.mats.get('ironBlack');
  const frame = ctx.mats.get(pick(f.rng, BIKE_COLORS));
  const r = 0.33;
  const rear = new THREE.Vector3(0, r, -0.52);
  const front = new THREE.Vector3(0, r, 0.52);
  for (const p of [rear, front]) {
    const w = torus(tire, r, 0.022);
    w.rotation.y = Math.PI / 2;
    w.position.copy(p);
    g.add(w);
  }
  const crank = new THREE.Vector3(0, 0.3, -0.05);
  const seat = new THREE.Vector3(0, 0.82, -0.22);
  const head = new THREE.Vector3(0, 0.85, 0.38);
  g.add(bar(frame, rear, crank, 0.03), bar(frame, rear, seat, 0.03), bar(frame, crank, seat, 0.035));
  g.add(bar(frame, crank, head, 0.035), bar(frame, seat, head, 0.03), bar(frame, head, front, 0.03));
  g.add(box(tire, 0.1, 0.05, 0.22, seat.x, seat.y, seat.z - 0.02));
  const stem = head.clone().add(new THREE.Vector3(0, 0.15, -0.03));
  g.add(bar(frame, head, stem, 0.03));
  g.add(bar(tire, stem.clone().add(new THREE.Vector3(-0.28, 0, 0)), stem.clone().add(new THREE.Vector3(0.28, 0, 0)), 0.025));
}
