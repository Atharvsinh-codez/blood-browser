import * as THREE from 'three'

export function createRain(camera) {
  const capacity = 1800
  const geometry = new THREE.InstancedBufferGeometry()
  const quad = new THREE.PlaneGeometry(2, 2)
  geometry.setIndex(quad.index)
  geometry.setAttribute('position', quad.attributes.position)
  const beads = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  const flow = new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  geometry.setAttribute('bead', beads.setUsage(THREE.DynamicDrawUsage))
  geometry.setAttribute('flow', flow.setUsage(THREE.DynamicDrawUsage))
  geometry.instanceCount = 0

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      attribute vec4 bead;
      attribute vec4 flow;
      varying vec2 p;
      varying vec3 shape;
      void main() {
        float aspect = projectionMatrix[1][1] / projectionMatrix[0][0];
        vec2 dir = flow.xy;
        p = position.xy * 1.28;
        p.y -= (1.0 - position.y) * flow.z * 0.5;
        shape = vec3(flow.zw, bead.w);
        vec2 offset = (vec2(dir.y, -dir.x) * p.x + dir * p.y) * bead.z;
        vec2 screen = bead.xy + offset / vec2(aspect, 1.0);
        float depth = 1.05 - (screen.y - 0.55) * 0.86;
        gl_Position = projectionMatrix * vec4(0.0, 0.0, -depth, 1.0);
        gl_Position.xy = (screen * 2.0 - 1.0) * gl_Position.w;
      }
    `,
    fragmentShader: `
      varying vec2 p;
      varying vec3 shape;
      void main() {
        float t = clamp(-p.y / max(shape.x, 0.01), 0.0, 1.0);
        vec2 q = p;
        q.x += 0.12 * sin(p.y * 1.7 + shape.y * 12.0);
        q.y *= 1.15 - shape.y * 0.45;
        float r = length(q);
        float aa = clamp(fwidth(r) * 0.55, 0.09, 0.52);
        float head = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
        float tail = (1.0 - smoothstep(0.0, 0.55, abs(q.x))) * (1.0 - t);
        tail *= smoothstep(0.0, 1.0, -p.y) * min(shape.x, 1.0);
        float rim = smoothstep(0.55, 0.92, r);
        float sky = smoothstep(-0.24, 0.25, q.y - q.x * q.x * 0.44);
        float glint = 1.0 - smoothstep(0.04, 0.44, length(q - vec2(-0.24, -0.52)));
        vec3 tint = mix(vec3(0.008, 0.018, 0.024), vec3(0.78, 0.93, 1.0), sky);
        tint *= 1.0 - rim * 0.9;
        tint += glint + tail * 0.5;
        float alpha = head * (0.26 + rim * 0.26 + sky * 0.16 + glint * 0.52);
        gl_FragColor = vec4(tint, (alpha + tail * 0.26) * shape.z);
        #include <colorspace_fragment>
      }
    `,
  })
  const rain = new THREE.Mesh(geometry, material)
  rain.frustumCulled = false
  rain.renderOrder = 20
  camera.add(rain)

  function spawn(drop, initial) {
    const size = Math.random() ** 2.8
    drop.x = Math.random()
    drop.y = 0.53 + Math.random() * 0.48
    drop.radius = 0.0012 + size * 0.0039
    drop.seed = Math.random()
    drop.life = 0.7 + Math.random() * 2.5
    drop.age = initial ? Math.random() * drop.life : 0
    drop.mobility = size > 0.62 ? (size - 0.62) * 0.42 : 0
  }

  const drops = Array.from({ length: capacity }, () => {
    const drop = {}
    spawn(drop, true)
    return drop
  })
  let previousAngle = 0
  return function update(dt, speedMps, wiperAngle) {
    const speed = Math.min(Math.abs(speedMps) / 55, 1.5)
    const start = Math.min(previousAngle, wiperAngle) - 0.018
    const end = Math.max(previousAngle, wiperAngle) + 0.018
    previousAngle = wiperAngle
    const count = Math.min(capacity, Math.round(750 * camera.aspect))
    let visible = 0
    for (let i = 0; i < count; ++i) {
      const drop = drops[i]
      drop.age += dt * (1 + speed * 0.45)
      if (drop.age < 0) continue
      if (drop.age >= drop.life) spawn(drop, false)
      const dx = (drop.x - 0.5) * camera.aspect
      const dy = drop.y - 0.55
      const distanceSq = dx * dx + dy * dy
      if (distanceSq < 0.54 ** 2 && distanceSq > 0.055 ** 2) {
        const angle = Math.atan2(dy, dx)
        if (angle >= start && angle <= end) {
          spawn(drop, false)
          drop.age = -0.08 - Math.random() * .8
          continue
        }
      }
      const vx = speed * dx * 1.9 + (drop.seed - 0.5) * 0.16
      const vy = speed * (0.8 + drop.seed) - 0.32
      const velocity = Math.sqrt(vx * vx + vy * vy)
      const slip = drop.mobility * Math.min(1, drop.age * 3)
      drop.x += vx * slip * dt / camera.aspect
      drop.y += vy * slip * dt
      if (drop.y < 0.53 || drop.y > 1.02 || drop.x < 0 || drop.x > 1) {
        spawn(drop, false)
        continue
      }
      const fade = Math.min(1, drop.age * 14, (drop.life - drop.age) * 4)
      const opacity = fade * Math.min(1, (drop.y - 0.53) * 25) * (0.65 + drop.seed * 0.35)
      beads.setXYZW(visible, drop.x, drop.y, drop.radius, opacity)
      const moving = slip > 0 && velocity > 0.1
      flow.setXYZW(visible, moving ? vx / velocity : 0, moving ? vy / velocity : 1,
        slip * velocity * 30, drop.seed)
      visible++
    }
    geometry.instanceCount = visible
    beads.needsUpdate = flow.needsUpdate = true
  }
}
