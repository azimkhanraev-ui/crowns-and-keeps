import * as THREE from 'three';
import { FX, groundAt, type GameMap } from '@ck/shared';
import { SKY } from './palette';
import { buildTerrain, buildWater, toWorld } from './terrain';
import { buildProps } from './props';

/** Сцена мира: рендерер, свет, небо, туман, ландшафт и окружение */
export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.3, 900);
  readonly sun = new THREE.DirectionalLight(0xfff0d8, 2.4);
  readonly hemi = new THREE.HemisphereLight(0xc4dcff, 0x7a6a4c, 1.15);
  private sky: THREE.Mesh;
  terrain: THREE.Group | null = null;
  map: GameMap | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.scene.fog = new THREE.Fog(SKY.fog, 80, 260);
    this.scene.background = new THREE.Color(SKY.horizon);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.03;
    const sc = this.sun.shadow.camera;
    sc.left = -60;
    sc.right = 60;
    sc.top = 60;
    sc.bottom = -60;
    sc.near = 1;
    sc.far = 260;
    this.scene.add(this.sun, this.sun.target, this.hemi);

    // Небесный купол с градиентом от горизонта к зениту
    const skyGeo = new THREE.SphereGeometry(600, 24, 12);
    const top = new THREE.Color(SKY.top);
    const hor = new THREE.Color(SKY.horizon);
    const pos = skyGeo.getAttribute('position');
    const col = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const k = Math.max(0, pos.getY(i) / 600);
      c.copy(hor).lerp(top, Math.pow(k, 0.6));
      col.set([c.r, c.g, c.b], i * 3);
    }
    skyGeo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    this.sky = new THREE.Mesh(
      skyGeo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      }),
    );
    this.sky.renderOrder = -1;
    this.scene.add(this.sky);
  }

  setMap(m: GameMap) {
    this.map = m;
    this.terrain = buildTerrain(m);
    this.scene.add(this.terrain, buildWater(m), buildProps(m));
    if (m.climate === 'winter') {
      this.scene.fog = new THREE.Fog(0xd5dfe6, 70, 230);
      this.hemi.intensity = 1.1;
    } else if (m.climate === 'desert') {
      this.sun.color.set(0xffe6c0);
      this.sun.intensity = 2.8;
    }
  }

  /** Высота земли в мировых единицах */
  ground = (x: number, z: number): number => {
    if (!this.map) return 0;
    return toWorld(groundAt(this.map, Math.round(x * FX), Math.round(z * FX)));
  };

  resize(w: number, h: number) {
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / Math.max(1, h);
    this.camera.updateProjectionMatrix();
  }

  /** Тень и туман следуют за точкой интереса (центр взгляда RTS-камеры или король) */
  focus(x: number, y: number, z: number, viewDist: number) {
    this.sun.position.set(x - 45, y + 90, z - 25);
    this.sun.target.position.set(x, y, z);
    const span = Math.min(110, Math.max(30, viewDist * 1.1));
    const sc = this.sun.shadow.camera;
    if (sc.right !== span) {
      sc.left = -span;
      sc.right = span;
      sc.top = span;
      sc.bottom = -span;
      sc.updateProjectionMatrix();
    }
    const fog = this.scene.fog as THREE.Fog;
    fog.near = viewDist * 1.6 + 20;
    fog.far = viewDist * 4 + 140;
    this.sky.position.copy(this.camera.position);
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
    });
    this.renderer.dispose();
  }
}
