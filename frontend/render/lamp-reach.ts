// Where a lamp's light gets to: walls stop it, open doors and windows let it through.
//
// Walls stand upright, so this is worked out once on the plan, not in every frame: a small map
// per lamp says for each spot around it from which height to which height the light arrives
// (behind a wall: nowhere; behind a window: a slanted band). It is made again only when a door,
// a shutter or the lamp moves; colour and brightness never need a new one.
import * as THREE from "three";
import type { Vec2 } from "../model/types";

/** Metres a lamp's light reaches: half a map's width. */
export const LAMP_RANGE = 7;
/** Spots along a map's side: about 7 cm each. */
const SIZE = 192;
/** Behind an opening it is brighter than the lamp alone makes it: the lit room's walls shine through too. */
const BOUNCE = 2;

/** A wall, with what light gets through: stretches (metres from `a`), open between two heights. */
export interface Blocker {
  a: Vec2;
  b: Vec2;
  gaps: { start: number; end: number; from: number; to: number }[];
}

/** Whether a wall is near enough to a lamp to matter. */
export function inRange(at: Vec2, w: Blocker): boolean {
  const [dx, dy] = [w.b[0] - w.a[0], w.b[1] - w.a[1]];
  const t = Math.max(0, Math.min(1, ((at[0] - w.a[0]) * dx + (at[1] - w.a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(at[0] - w.a[0] - t * dx, at[1] - w.a[1] - t * dy) < LAMP_RANGE;
}

/**
 * The map of a lamp at a plan point and height, between the heights `low` and `high` (its floor
 * and ceiling). Four numbers a spot: lowest and highest lit height above the lamp, each times the
 * third, whether light arrives at all (so spots can be blended); then how strong it is.
 */
export function reachMap(at: Vec2, height: number, blockers: Blocker[], low: number, high: number, size = SIZE): Float32Array {
  const map = new Float32Array(size * size * 4);
  const walls = blockers.flatMap((w) => {
    const len = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]);
    if (len < 0.01) return [];
    const u: Vec2 = [(w.b[0] - w.a[0]) / len, (w.b[1] - w.a[1]) / len];
    const d: Vec2 = [at[0] - w.a[0], at[1] - w.a[1]];
    // the lamp from the wall's start: along it, and beside it
    const along = d[0] * u[0] + d[1] * u[1];
    const beside = d[1] * u[0] - d[0] * u[1];
    return [{ len, u, along, beside, gaps: w.gaps }];
  });
  const step = (2 * LAMP_RANGE) / size;
  for (let j = 0; j < size; j++)
    for (let i = 0; i < size; i++) {
      const x = (i + 0.5) * step - LAMP_RANGE;
      const y = (j + 0.5) * step - LAMP_RANGE;
      let from = low - height;
      let to = high - height;
      let strength = 1;
      for (const w of walls) {
        const beside = w.beside + y * w.u[0] - x * w.u[1];
        if (beside > 0 === w.beside > 0) continue;
        // how far on the way from the lamp to the spot the wall is met, and where along it
        const t = w.beside / (w.beside - beside);
        const s = w.along + t * (x * w.u[0] + y * w.u[1]);
        if (s < -0.05 || s > w.len + 0.05) continue;
        const gap = w.gaps.find((g) => s >= g.start && s <= g.end);
        if (!gap) {
          to = from;
          break;
        }
        // seen from the lamp, the opening's edges lie further up and down the further behind it
        from = Math.max(from, (gap.from - height) / t);
        to = Math.min(to, (gap.to - height) / t);
        strength = BOUNCE;
        if (to <= from) break;
      }
      if (to <= from) continue;
      const k = (j * size + i) * 4;
      map[k] = from;
      map[k + 1] = to;
      map[k + 2] = 1;
      map[k + 3] = strength;
    }
  return map;
}

/** Soft edges: each spot the mean of itself and its neighbours (the numbers are made to be blended). */
export function soften(map: Float32Array, size = SIZE): Float32Array {
  for (const step of [4, size * 4]) {
    const from = map;
    map = new Float32Array(from.length);
    // (nothing is lit at a map's very edge: out of the lamp's range)
    for (let k = step; k < map.length - step; k++) map[k] = (from[k - step] + from[k] + from[k + step]) / 3;
  }
  return map;
}

/** Every material reads these; a renderer sets them to its own before it draws. */
const uniforms = { lampReach: { value: null as THREE.Texture | null }, lampPlaces: { value: [] as THREE.Vector4[] } };

/** A renderer's maps, one for each of its lights. */
export class LampReach {
  private data: Uint8Array<ArrayBuffer>;
  private texture: THREE.DataArrayTexture;
  /** Where each light's map is centred (in the scene), and whether it has one. */
  private places: THREE.Vector4[];
  private keys: string[] = [];

  constructor(count: number) {
    this.data = new Uint8Array(SIZE * SIZE * 4 * count);
    this.texture = new THREE.DataArrayTexture(this.data, SIZE, SIZE, count);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
    this.texture.needsUpdate = true;
    // (more than any scene has: a shader with fewer lights reads the first ones)
    this.places = Array.from({ length: Math.max(8, count) }, () => new THREE.Vector4());
  }

  /** Gives light `i` its map; `make` is only asked for when `key` (all it depends on) is a new one. */
  set(i: number, centre: THREE.Vector3, key: string, make: () => Float32Array) {
    this.places[i].set(centre.x, centre.y, centre.z, 1);
    if (this.keys[i] === key) return;
    this.keys[i] = key;
    const map = soften(make());
    const offset = i * map.length;
    // in bytes: heights from −range to +range (about 5 cm a step), strength up to 2
    for (let k = 0; k < map.length; k += 4) {
      const lit = map[k + 2];
      for (const c of [0, 1]) this.data[offset + k + c] = 255 * Math.min(1, Math.max(0, map[k + c] / (2 * LAMP_RANGE) + lit / 2));
      this.data[offset + k + 2] = 255 * lit;
      this.data[offset + k + 3] = (255 * map[k + 3]) / BOUNCE;
    }
    this.texture.addLayerUpdate(i);
    this.texture.needsUpdate = true;
  }

  /** For tests: how much of light `i` arrives at a point of the scene (0 … 1), at whatever height. */
  arrives(i: number, x: number, z: number): number {
    const p = this.places[i];
    const [u, v] = [x - p.x, z - p.z].map((d) => Math.floor(((d + LAMP_RANGE) / (2 * LAMP_RANGE)) * SIZE));
    return Math.min(u, v) < 0 || Math.max(u, v) >= SIZE ? 0 : this.data[(i * SIZE * SIZE + v * SIZE + u) * 4 + 2] / 255;
  }

  /** Before drawing: this renderer's maps are the ones to read. */
  use() {
    uniforms.lampReach.value = this.texture;
    uniforms.lampPlaces.value = this.places;
  }

  dispose() {
    this.texture.dispose();
  }
}

/** Lets a material read the maps (every material does by itself; one with its own onBeforeCompile calls this). */
export function readsLampReach(shader: { uniforms: Record<string, THREE.IUniform> }) {
  Object.assign(shader.uniforms, uniforms);
}

// three.js' own light code asks the map for each point light: so it holds for every lit
// material, furniture models included, without touching them one by one
THREE.Material.prototype.onBeforeCompile = readsLampReach;
THREE.ShaderChunk.lights_pars_begin += /* glsl */ `
#if NUM_POINT_LIGHTS > 0
uniform highp sampler2DArray lampReach;
uniform vec4 lampPlaces[ NUM_POINT_LIGHTS ];
/** How much of light i arrives at a point of the scene, on a surface facing n. */
float lampArrives( const in int i, const in vec4 place, const in vec3 p, const in vec3 n ) {
  if ( place.w == 0.0 ) return 1.0;
  // a wall's face reads a little in front of itself, not inside the wall
  vec2 uv = ( p.xz + n.xz * 0.12 - place.xz ) / ${(2 * LAMP_RANGE).toFixed(1)} + 0.5;
  vec4 m = texture( lampReach, vec3( uv, float( i ) ) );
  if ( m.z < 0.1 ) return 0.0;
  // the lowest and highest lit height here; soft edges there and along the walls
  vec2 band = ( m.xy / m.z - 0.5 ) * ${(2 * LAMP_RANGE).toFixed(1)};
  float h = p.y - place.y;
  vec3 edge = clamp( vec3( ( h - band.x ) * 6.25 + 0.5, ( band.y - h ) * 6.25 + 0.5, m.z * 1.25 - 0.125 ), 0.0, 1.0 );
  return m.w / m.z * ${BOUNCE.toFixed(1)} * edge.x * edge.y * edge.z;
}
#endif
`;
const chunk = (from: string, to: string) => (THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replace(from, to));
chunk(
  "PointLight pointLight;",
  /* glsl */ `PointLight pointLight;
	mat3 toScene = transpose( mat3( viewMatrix ) );
	vec3 sceneAt = toScene * ( geometryPosition - viewMatrix[ 3 ].xyz );
	vec3 sceneNormal = toScene * geometryNormal;`,
);
// (not for lamps that are off, too far away or behind the surface: most of them, everywhere)
const asked = "getPointLightInfo( pointLight, geometryPosition, directLight );";
chunk(
  asked,
  /* glsl */ `${asked}
		if ( directLight.visible && dot( geometryNormal, directLight.direction ) > 0.0 ) directLight.color *= lampArrives( UNROLLED_LOOP_INDEX, lampPlaces[ i ], sceneAt, sceneNormal );`,
);
