import * as THREE from 'three';

/**
 * RTS-камера: смотрит на точку на земле под фиксированным наклоном (~50°), двигается,
 * приближается и (по желанию) поворачивается. Плавность — экспоненциальное догоняние цели.
 */
export class RtsCamera {
  /** Точка взгляда (x, z) и высота земли под ней */
  target = new THREE.Vector3();
  dist = 38;
  yaw = Math.PI / 4;
  readonly pitch = (50 * Math.PI) / 180;
  readonly minDist = 10;
  readonly maxDist = 120;
  private want = { x: 0, z: 0, dist: 38, yaw: Math.PI / 4 };

  constructor(
    private bounds: number,
    private ground: (x: number, z: number) => number,
  ) {}

  jumpTo(x: number, z: number) {
    this.want.x = x;
    this.want.z = z;
    this.target.set(x, this.ground(x, z), z);
  }
  moveTo(x: number, z: number) {
    this.want.x = Math.max(0, Math.min(this.bounds, x));
    this.want.z = Math.max(0, Math.min(this.bounds, z));
  }
  /** Сдвиг в осях экрана: dx — вправо, dz — «вверх» по экрану (вперёд) */
  pan(dx: number, dz: number) {
    const k = this.dist / 40;
    const s = Math.sin(this.yaw);
    const c = Math.cos(this.yaw);
    this.moveTo(this.want.x + (dx * c - dz * s) * k, this.want.z + (-dx * s - dz * c) * k);
  }
  zoom(delta: number) {
    this.want.dist = Math.max(this.minDist, Math.min(this.maxDist, this.want.dist * (1 + delta)));
  }
  rotate(delta: number) {
    this.want.yaw += delta;
  }
  get wantPos() {
    return this.want;
  }

  update(cam: THREE.PerspectiveCamera, dt: number) {
    const k = 1 - Math.exp(-dt * 10);
    this.target.x += (this.want.x - this.target.x) * k;
    this.target.z += (this.want.z - this.target.z) * k;
    const gh = this.ground(this.target.x, this.target.z);
    this.target.y += (gh - this.target.y) * (1 - Math.exp(-dt * 4));
    this.dist += (this.want.dist - this.dist) * k;
    this.yaw += (this.want.yaw - this.yaw) * k;
    this.pose(cam.position, cam.quaternion);
  }

  /** Положение и поворот камеры для текущего состояния (нужно и для перелёта к королю) */
  pose(pos: THREE.Vector3, quat: THREE.Quaternion) {
    const h = Math.cos(this.pitch) * this.dist;
    pos.set(
      this.target.x + Math.sin(this.yaw) * h,
      this.target.y + Math.sin(this.pitch) * this.dist,
      this.target.z + Math.cos(this.yaw) * h,
    );
    // Камера не уходит под землю на склонах
    const floor = this.ground(pos.x, pos.z) + 2;
    if (pos.y < floor) pos.y = floor;
    const m = new THREE.Matrix4().lookAt(pos, this.target, new THREE.Vector3(0, 1, 0));
    quat.setFromRotationMatrix(m);
  }
}
