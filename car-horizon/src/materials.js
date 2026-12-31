import * as THREE from 'three'

function hash(x, y) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296 - 0.5
}

const smooth = t => t * t * (3 - 2 * t)
const mix = (a, b, t) => a + (b - a) * t
const clamp = t => Math.max(0, Math.min(1, t))

function noise(u, v, columns, rows = columns) {
  const x = u * columns
  const y = v * rows
  const i = Math.floor(x)
  const j = Math.floor(y)
  const nextI = (i + 1) % columns
  const nextJ = (j + 1) % rows
  const tx = smooth(x - i)
  return mix(
    mix(hash(i, j), hash(nextI, j), tx),
    mix(hash(i, nextJ), hash(nextI, nextJ), tx),
    smooth(y - j)
  )
}

function asphalt(u, v, grain) {
  const grit = noise(u, v, 180)
  const patch = noise(u, v, 6) + 0.48 * noise(u, v, 23) + 0.2 * noise(u, v, 70)
  const water = smooth(clamp(0.24 + patch * 1.6))
  const drift = 0.01 * noise(u, v, 3, 2)
  const track = Math.pow(0.5 - 0.5 * Math.cos(8 * Math.PI * (u + drift)), 4)
  const wear = track * (0.75 + noise(u, v, 90, 5))
  const stone = grain + grit * 0.7
  return [
    100 + 33 * stone + 14 * patch - 10 * water - 11 * wear,
    (0.19 * stone + 0.12 * patch) * (1 - 0.85 * water),
    0.35 + 0.12 * stone - 0.19 * water - 0.06 * wear
  ]
}

function masonry(columns, rows, stagger, tone, contrast, roughness) {
  return (u, v, grain) => {
    const y = v * rows
    const x = u * columns + (Math.floor(y) % 2) * stagger
    const block = hash(Math.floor(x) % columns, Math.floor(y))
    const dx = Math.abs(x - Math.round(x)) / columns
    const dy = Math.abs(y - Math.round(y)) / rows
    const joint = 1 - smooth(clamp(Math.min(dx, dy) * 225))
    const stain = noise(u, v, 32, 5) + 0.6 * noise(u, v, 60)
    return [
      tone + contrast * block + stain * 22 + grain * 20 - joint * 38,
      0.1 * grain + 0.12 * stain - 0.55 * joint,
      roughness + 0.15 * stain + 0.1 * grain + 0.16 * joint
    ]
  }
}

function glass(u, v, grain) {
  const runoff = noise(u, v, 108, 5)
  const haze = noise(u, v, 5, 3)
  return [135 + 18 * haze + 6 * runoff, 0.02 * haze + 0.008 * runoff,
    0.16 + 0.06 * runoff + 0.02 * grain]
}

function metal(u, v, grain) {
  const brush = noise(u, v, 4, 195)
  const tarnish = noise(u, v, 22, 6)
  return [162 + 24 * brush + 14 * tarnish + 10 * grain, 0.04 * brush + 0.018 * grain,
    0.34 + 0.14 * brush + 0.08 * tarnish]
}

function texture(data, size, colorSpace = THREE.NoColorSpace) {
  const map = new THREE.DataTexture(data, size, size)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.colorSpace = colorSpace
  map.generateMipmaps = true
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.anisotropy = 4
  map.needsUpdate = true
  return map
}

function surface(name, size, color, sample, metalness = 0) {
  const heights = new Float32Array(size * size)
  const albedo = new Uint8Array(size * size * 4)
  const normals = new Uint8Array(albedo.length)
  const roughness = new Uint8Array(albedo.length)

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const p = y * size + x
      const [tone, height, rough] = sample((x + 0.5) / size, (y + 0.5) / size, hash(x, y))
      heights[p] = height
      albedo[4 * p] = albedo[4 * p + 1] = albedo[4 * p + 2] = tone
      roughness[4 * p + 1] = clamp(rough) * 255
      albedo[4 * p + 3] = roughness[4 * p + 3] = 255
    }
  }

  for (let y = 0; y < size; y++) {
    const row = y * size
    const prev = ((y + size - 1) % size) * size
    const next = ((y + 1) % size) * size
    for (let x = 0; x < size; x++) {
      const dx = heights[row + (x + size - 1) % size] - heights[row + (x + 1) % size]
      const dy = heights[prev + x] - heights[next + x]
      const scale = 127.5 / Math.sqrt(dx * dx + dy * dy + 1)
      const i = (row + x) * 4
      normals[i] = Math.round(127.5 + dx * scale)
      normals[i + 1] = Math.round(127.5 + dy * scale)
      normals[i + 2] = Math.round(127.5 + scale)
      normals[i + 3] = 255
    }
  }

  return new THREE.MeshStandardMaterial({
    name, color, metalness,
    map: texture(albedo, size, THREE.SRGBColorSpace),
    normalMap: texture(normals, size),
    roughnessMap: texture(roughness, size)
  })
}

export function createMaterials() {
  return {
    road: surface('road', 512, 0xf4f9ff, asphalt),
    sidewalk: surface('sidewalk', 256, 0xfffaf3, masonry(10, 10, 0.5, 148, 22, 0.54)),
    concrete: surface('concrete', 256, 0xf9fbff, masonry(2, 4, 0, 175, 12, 0.72)),
    glass: surface('glass', 256, 0x90c5de, glass, 0.28),
    metal: surface('metal', 256, 0xe6eef5, metal, 0.64),
    brick: surface('brick', 512, 0xffb499, masonry(16, 40, 0.5, 148, 45, 0.68))
  }
}
