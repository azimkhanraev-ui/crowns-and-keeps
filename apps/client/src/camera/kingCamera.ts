import * as THREE from 'three';

/**
 * Камера от третьего лица: за правым плечом короля, поворот мышью, приближение колесом,
 * упор в рельеф (камера не проваливается в холм), захват цели.
 * Углы в той же системе, что и в симуляции: yaw 0 — вдоль +X, рост — к +Z.
 */
export class KingCamera {
  yaw = 0;
  pitch = 0.32;
  dist = 4.6;
  readonly minDist = 2.2;
  readonly maxDist = 9;
  private wantDist = 4.6;
  private actualDist = 4.6;
  readonly pivot = new THREE.Vector3();

  constructor(
    private ground: (x: number, z: number) => number,
    /** Твёрдые постройки (крепости): камера в них не заходит */
    private solid: (x: number, y: number, z: number) => boolean = () => false,
  ) {}

  look(dx: number, dy: number, sens: number, invert: boolean) {
    this.yaw += dx * 0.0032 * sens;
    this.pitch = Math.max(-0.35, Math.min(1.1, this.pitch + dy * 0.0026 * sens * (invert ? -1 : 1)));
  }

  zoom(delta: number) {
    this.wantDist = Math.max(this.minDist, Math.min(this.maxDist, this.wantDist * (1 + delta)));
  }

  /** Направление взгляда по горизонтали (единичный вектор в xz) */
  forward(out = new THREE.Vector3()): THREE.Vector3 {
    return out.set(Math.cos(this.yaw), 0, Math.sin(this.yaw));
  }

  /** Поворот к цели захвата (мягко) */
  trackTarget(from: THREE.Vector3, to: THREE.Vector3, dt: number) {
    const want = Math.atan2(to.z - from.z, to.x - from.x);
    let d = want - this.yaw;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    this.yaw += d * (1 - Math.exp(-dt * 8));
    this.pitch += (0.28 - this.pitch) * (1 - Math.exp(-dt * 4));
  }

  /** Положение камеры за королём, стоящим в точке king */
  pose(king: THREE.Vector3, dt: number, pos: THREE.Vector3, quat: THREE.Quaternion) {
    this.dist += (this.wantDist - this.dist) * (1 - Math.exp(-dt * 10));
    const right = new THREE.Vector3(-Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.pivot.set(king.x, king.y + 1.25, king.z).addScaledVector(right, 0.42);
    const back = new THREE.Vector3(
      -Math.cos(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.sin(this.yaw) * Math.cos(this.pitch),
    );
    // Упор в рельеф и стены: камера подтягивается к королю, если между ними холм или крепость
    let d = this.dist;
    const p = new THREE.Vector3();
    for (let s = 0.4; s <= this.dist; s += 0.25) {
      p.copy(this.pivot).addScaledVector(back, s);
      if (p.y < this.ground(p.x, p.z) + 0.35 || this.solid(p.x, p.y, p.z)) {
        d = Math.max(0.8, s - 0.3);
        break;
      }
    }
    // Приближение к препятствию — сразу, отдаление — плавно
    this.actualDist =
      d < this.actualDist ? d : this.actualDist + (d - this.actualDist) * (1 - Math.exp(-dt * 4));
    pos.copy(this.pivot).addScaledVector(back, this.actualDist);
    const floor = this.ground(pos.x, pos.z) + 0.3;
    if (pos.y < floor) pos.y = floor;
    const look = new THREE.Vector3().copy(this.pivot).addScaledVector(back, -6);
    const m = new THREE.Matrix4().lookAt(pos, look, new THREE.Vector3(0, 1, 0));
    quat.setFromRotationMatrix(m);
  }
}
