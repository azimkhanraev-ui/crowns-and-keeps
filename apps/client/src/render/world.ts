import * as THREE from 'three';
import { FX, groundAt, type GameMap } from '@ck/shared';
import { SKY } from './palette';
import { buildTerrain, buildWater, toWorld } from './terrain';
import { buildProps } from './props';
import { cloudTexture } from './textures';
import { resolveQuality, type Quality } from '../config';

/** Сцена мира: рендерер, свет, небо, туман, ландшафт и окружение */
export class World {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(45, 1, 0.3, 900);
  readonly sun = new THREE.DirectionalLight(0xffe6c4, 2.7);
  readonly hemi = new THREE.HemisphereLight(0xc4dcff, 0x6e5f44, 0.55);
  readonly quality: Quality;
  private water: THREE.Group | null = null;
  private frame = 0;
  private sky: THREE.Mesh;
  terrain: THREE.Group | null = null;
  private grass: THREE.Group | null = null;
  private lods: THREE.InstancedMesh[] = [];
  private grassTime: { value: number } | null = null;
  private t0 = performance.now();
  private clouds: THREE.Mesh;
  private cloudUniforms: {
    tClouds: { value: THREE.Texture };
    uTime: { value: number };
    uSun: { value: THREE.Vector3 };
  };
  map: GameMap | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const q = (this.quality = resolveQuality(this.renderer.getContext()));
    this.renderer.setPixelRatio(
      q === 'high'
        ? Math.min(window.devicePixelRatio, 2)
        : q === 'medium'
          ? Math.min(window.devicePixelRatio, 1) * 0.9
          : 0.75,
    );
    if (import.meta.env.DEV) (window as unknown as { __ckWorld: World }).__ckWorld = this;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.scene.fog = new THREE.Fog(SKY.fog, 80, 260);
    this.scene.background = new THREE.Color(SKY.horizon);

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(q === 'low' ? 1024 : 2048, q === 'low' ? 1024 : 2048);
    // Тени пересчитываются через кадр — заметно дешевле, глазу не видно
    this.renderer.shadowMap.autoUpdate = false;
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
    // Облака: отдельный купол с шейдером — облачный слой как плоскость высоко над землёй,
    // к горизонту тает в дымке; плывут по ветру
    this.cloudUniforms = {
      tClouds: { value: cloudTexture() },
      uTime: { value: 0 },
      uSun: { value: new THREE.Vector3(-0.45, 0.8, -0.25).normalize() },
    };
    this.clouds = new THREE.Mesh(
      new THREE.SphereGeometry(560, 32, 16),
      new THREE.ShaderMaterial({
        uniforms: this.cloudUniforms,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          uniform sampler2D tClouds;
          uniform float uTime;
          uniform vec3 uSun;
          varying vec3 vDir;
          void main() {
            vec3 d = normalize(vDir);
            if (d.y <= 0.0) discard;
            vec2 p = d.xz / (d.y + 0.08) * 0.22 + vec2(uTime * 0.004, uTime * 0.0015);
            float c = texture2D(tClouds, p).a;
            float c2 = texture2D(tClouds, p * 2.3 + 0.37).a;
            float dens = smoothstep(0.15, 0.85, c * 0.75 + c2 * 0.35);
            float fade = smoothstep(0.02, 0.22, d.y);
            float sunLit = pow(max(dot(d, uSun), 0.0), 3.0);
            vec3 col = mix(vec3(0.78, 0.80, 0.84), vec3(1.0, 0.99, 0.96), clamp(1.0 - c2 * 0.6 + sunLit * 0.4, 0.0, 1.0));
            gl_FragColor = vec4(col, dens * fade * 0.92);
          }`,
        transparent: true,
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
      }),
    );
    this.clouds.renderOrder = -1;
    this.sky.add(this.clouds);
    // Окружение (отражённый свет неба и земли) — мягкий объём вместо плоской заливки
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(skyGeo, (this.sky.material as THREE.Material).clone()));
    const groundDisk = new THREE.Mesh(
      new THREE.CircleGeometry(500, 24).rotateX(-Math.PI / 2).translate(0, -20, 0),
      new THREE.MeshBasicMaterial({ color: 0x5d6a3a, side: THREE.DoubleSide }),
    );
    envScene.add(groundDisk);
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(envScene, 0.04).texture;
    this.scene.environmentIntensity = 0.95;
    pmrem.dispose();
  }

  setMap(m: GameMap) {
    this.map = m;
    this.terrain = buildTerrain(m, this.quality !== 'high');
    const { props, grass } = buildProps(m);
    this.grass = grass;
    this.grassTime = props.userData.grassMat?.userData.time ?? null;
    this.lods = props.children.filter((c) => c.userData.lod) as THREE.InstancedMesh[];
    this.water = buildWater(m);
    if (this.quality === 'low') grass.visible = false;
    this.scene.add(this.terrain, this.water, props, grass);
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
    // Трава — только рядом с камерой (дальше её не видно, а рисовать дорого)
    if (this.grass) {
      const cam = this.camera.position;
      for (const g of this.grass.children) {
        const s = (g as THREE.Mesh).geometry.boundingSphere;
        const ig = g as THREE.InstancedMesh;
        const bs = ig.boundingSphere ?? s;
        g.visible =
          this.quality !== 'low' &&
          !!bs &&
          bs.center.distanceTo(cam) - bs.radius < (this.quality === 'high' ? 70 : 45);
      }
    }
    // Деревья: детальные — в пределах 60 единиц от камеры, дальше — упрощённые
    for (const t of this.lods) {
      const bs = t.boundingSphere;
      const lodDist = this.quality === 'high' ? 60 : this.quality === 'medium' ? 42 : 28;
      const near = !!bs && bs.center.distanceTo(this.camera.position) - bs.radius < lodDist;
      t.visible = t.userData.lod === 'hi' ? near : !near;
    }
    const time = (performance.now() - this.t0) / 1000;
    if (this.grassTime) this.grassTime.value = time;
    const wn = this.water?.userData.normals as THREE.Texture | undefined;
    if (wn) wn.offset.set(time * 0.006, time * 0.004);
    this.cloudUniforms.uTime.value = time;
  }

  render() {
    // Тени: на высоком — через кадр, ниже — раз в три кадра
    if (this.frame++ % (this.quality === 'high' ? 2 : 3) === 0) this.renderer.shadowMap.needsUpdate = true;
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
