import * as THREE from 'three';
import type { TerrainTextures } from './textures';

/**
 * Материалы на основе стандартного PBR-материала Three с дописанными кусками шейдера:
 * — земля смешивает 7 текстур по весам вершин с учётом «высоты» текстуры (травинки поверх земли,
 *   камни из-под травы), склоны — скала в трёхпланарной проекции;
 * — трёхпланарный материал для скал и стен (текстура без UV-развёртки);
 * — рельеф (bump) из яркости текстуры: швы кладки и трещины скал дают объём при боковом свете.
 */

const COMMON_VERT_HEAD = /* glsl */ `
varying vec3 vTpPos;
varying vec3 vTpN;
`;

/** Мировая (или локальная) позиция и нормаль для трёхпланарной выборки */
const vertBody = (space: 'world' | 'object') => /* glsl */ `
  {
    vec4 tpw = vec4(transformed, 1.0);
    vec3 tpn = objectNormal;
    ${
      space === 'world'
        ? `
    #ifdef USE_INSTANCING
      tpw = instanceMatrix * tpw;
      tpn = mat3(instanceMatrix) * tpn;
    #endif
    tpw = modelMatrix * tpw;
    tpn = mat3(modelMatrix) * tpn;`
        : ''
    }
    vTpPos = tpw.xyz;
    vTpN = normalize(tpn);
  }
`;

const BUMP_FN = /* glsl */ `
vec3 tpBump(vec3 surfPos, vec3 surfNorm, vec2 dHdxy, float faceDir) {
  vec3 sx = normalize(dFdx(surfPos));
  vec3 sy = normalize(dFdy(surfPos));
  vec3 r1 = cross(sy, surfNorm);
  vec3 r2 = cross(surfNorm, sx);
  float det = dot(sx, r1) * faceDir;
  vec3 grad = sign(det) * (dHdxy.x * r1 + dHdxy.y * r2);
  return normalize(abs(det) * surfNorm - grad);
}
float tpLum(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
`;

const BUMP_APPLY = /* glsl */ `
#include <normal_fragment_maps>
  {
    vec2 dH = vec2(dFdx(tpHeight), dFdy(tpHeight)) * uBump;
    normal = tpBump(-vViewPosition, normal, dH, faceDirection);
  }
`;

function inject(
  m: THREE.MeshStandardMaterial,
  opts: {
    key: string;
    uniforms: Record<string, THREE.IUniform>;
    vertHead?: string;
    vertExtra?: string;
    space: 'world' | 'object';
    fragHead: string;
    fragMap: string;
  },
) {
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, opts.uniforms);
    shader.vertexShader =
      COMMON_VERT_HEAD +
      (opts.vertHead ?? '') +
      shader.vertexShader.replace(
        '#include <project_vertex>',
        '#include <project_vertex>\n' + vertBody(opts.space) + (opts.vertExtra ?? ''),
      );
    shader.fragmentShader =
      COMMON_VERT_HEAD +
      'uniform float uBump;\n' +
      BUMP_FN +
      opts.fragHead +
      shader.fragmentShader
        .replace('#include <map_fragment>', 'float tpHeight = 0.0;\n' + opts.fragMap)
        .replace('#include <normal_fragment_maps>', BUMP_APPLY);
  };
  m.customProgramCacheKey = () => opts.key;
}

/** Материал ландшафта. Атрибуты вершин: aW0 = трава, сухая трава, земля, скала; aW1 = песок, снег, грязь */
export function terrainMaterial(t: TerrainTextures, cheap = false): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.93, metalness: 0 });
  if (cheap) m.defines = { TERRAIN_CHEAP: '' };
  const uniforms = {
    tGrass: { value: t.grass },
    tDry: { value: t.dry },
    tDirt: { value: t.dirt },
    tRock: { value: t.rock },
    tSand: { value: t.sand },
    tSnow: { value: t.snow },
    tMud: { value: t.mud },
    tMacro: { value: t.macro },
    uBump: { value: 0.9 },
  };
  inject(m, {
    key: cheap ? 'terrain-v3-cheap' : 'terrain-v3',
    uniforms,
    space: 'world',
    vertHead: 'attribute vec4 aW0;\nattribute vec4 aW1;\nvarying vec4 vW0;\nvarying vec4 vW1;\n',
    vertExtra: '  vW0 = aW0;\n  vW1 = aW1;\n',
    fragHead: /* glsl */ `
      uniform sampler2D tGrass, tDry, tDirt, tRock, tSand, tSnow, tMud, tMacro;
      varying vec4 vW0;
      varying vec4 vW1;
      vec3 twoScale(sampler2D t, vec2 a, vec2 b) {
        #ifdef TERRAIN_CHEAP
          return texture2D(t, a).rgb;
        #else
          return mix(texture2D(t, a).rgb, texture2D(t, b).rgb, 0.3);
        #endif
      }
    `,
    fragMap: /* glsl */ `
      vec2 uvA = vTpPos.xz * 0.23;
      vec2 uvB = vTpPos.xz * 0.067 + vec2(0.37, 0.71);
      vec3 macro = texture2D(tMacro, vTpPos.xz * 0.008).rgb;
      // Выборка только тех текстур, что видны в этой точке (обычно одна-две из семи)
      vec3 cGrass = vW0.x > 0.001 ? twoScale(tGrass, uvA, uvB) : vec3(0.0);
      vec3 cDry = vW0.y > 0.001 || vW0.x > 0.001 ? twoScale(tDry, uvA, uvB) : vec3(0.0);
      vec3 cDirt = vW0.z > 0.001 ? twoScale(tDirt, uvA, uvB) : vec3(0.0);
      vec3 cSand = vW1.x > 0.001 ? twoScale(tSand, uvA, uvB) : vec3(0.0);
      vec3 cSnow = vW1.y > 0.001 ? twoScale(tSnow, uvA, uvB) : vec3(0.0);
      vec3 cMud = vW1.z > 0.001 ? twoScale(tMud, uvA, uvB) : vec3(0.0);
      vec3 cRock = vec3(0.0);
      if (vW0.w > 0.001) {
        vec3 bw = pow(abs(vTpN), vec3(4.0));
        bw /= (bw.x + bw.y + bw.z);
        float rs = 0.21;
        cRock = texture2D(tRock, vTpPos.zy * rs).rgb * bw.x
              + texture2D(tRock, vTpPos.xz * rs).rgb * bw.y
              + texture2D(tRock, vTpPos.xy * rs).rgb * bw.z;
      }
      vec4 w0 = vW0;
      vec4 w1 = vW1;
      // Крупные пятна выжженной травы поверх зелени
      float dryK = smoothstep(0.5, 0.78, macro.r) * w0.x;
      w0.x -= dryK * 0.7;
      w0.y += dryK * 0.7;
      // Смешивание по «высоте»: где текстура светлее/выше, она проступает сквозь соседнюю
      vec4 h0 = vec4(tpLum(cGrass), tpLum(cDry), tpLum(cDirt), tpLum(cRock));
      vec4 h1 = vec4(tpLum(cSand), tpLum(cSnow), tpLum(cMud), 0.0);
      vec4 a0 = w0 + h0 * 0.45 * step(0.001, w0);
      vec4 a1 = w1 + h1 * 0.45 * step(0.001, w1);
      float mx = max(max(max(a0.x, a0.y), max(a0.z, a0.w)), max(max(a1.x, a1.y), a1.z)) - 0.18;
      a0 = max(a0 - mx, 0.0);
      a1 = max(a1 - mx, 0.0);
      float sum = a0.x + a0.y + a0.z + a0.w + a1.x + a1.y + a1.z + 1e-4;
      vec3 ground = (cGrass * a0.x + cDry * a0.y + cDirt * a0.z + cRock * a0.w
                   + cSand * a1.x + cSnow * a1.y + cMud * a1.z) / sum;
      ground *= 0.86 + 0.28 * macro.g;
      diffuseColor.rgb *= ground;
      tpHeight = tpLum(ground) * (0.35 + 0.9 * (a0.w + a0.z) / sum);
    `,
  });
  return m;
}

/** Трёхпланарный материал: скалы, кладка, черепица. Цвет вершин тонирует текстуру */
export function triplanarMaterial(
  tex: THREE.Texture,
  opts: { scale: number; space: 'world' | 'object'; bump?: number; roughness?: number; flat?: boolean },
): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: opts.roughness ?? 0.9,
    metalness: 0,
    flatShading: opts.flat ?? false,
  });
  inject(m, {
    key: `tri-${opts.space}-${opts.scale}-${tex.uuid}`,
    uniforms: { tTri: { value: tex }, uScale: { value: opts.scale }, uBump: { value: opts.bump ?? 1.2 } },
    space: opts.space,
    fragHead: 'uniform sampler2D tTri;\nuniform float uScale;\n',
    fragMap: /* glsl */ `
      vec3 bw = pow(abs(vTpN), vec3(5.0));
      bw /= (bw.x + bw.y + bw.z);
      vec3 c = texture2D(tTri, vTpPos.zy * uScale).rgb * bw.x
             + texture2D(tTri, vTpPos.xz * uScale).rgb * bw.y
             + texture2D(tTri, vTpPos.xy * uScale).rgb * bw.z;
      diffuseColor.rgb *= c * 1.15;
      tpHeight = tpLum(c);
    `,
  });
  return m;
}

/** Травяные карточки: альфа-тест, покачивание на ветру, без теней */
export function grassCardMaterial(tex: THREE.Texture): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    map: tex,
    alphaTest: 0.45,
    side: THREE.DoubleSide,
    roughness: 1,
    metalness: 0,
    vertexColors: true,
  });
  const uTime = { value: 0 };
  m.userData.time = uTime;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = uTime;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        /* glsl */ `#include <begin_vertex>
        {
          vec3 ip = vec3(0.0);
          #ifdef USE_INSTANCING
            ip = instanceMatrix[3].xyz;
          #endif
          float sway = sin(uTime * 1.7 + ip.x * 0.6 + ip.z * 0.45) * 0.07 + sin(uTime * 3.1 + ip.x * 1.3) * 0.025;
          transformed.x += sway * position.y;
          transformed.z += sway * 0.6 * position.y;
        }`,
      );
    // Нормаль травы — вверх: карточки освещаются как земля, без тёмной изнанки
    shader.vertexShader = shader.vertexShader.replace(
      '#include <beginnormal_vertex>',
      'vec3 objectNormal = vec3(0.0, 1.0, 0.0);\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(1.0, 0.0, 0.0);\n#endif',
    );
    // Двусторонняя карточка: изнанку не переворачивать, иначе трава с обратной стороны чёрная
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''),
    );
  };
  m.customProgramCacheKey = () => 'grass-card';
  return m;
}
