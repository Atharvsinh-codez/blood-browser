import * as THREE from 'three'

export function createLights(scene, lamps) {
  const geometry = new THREE.InstancedBufferGeometry()
  const plane = new THREE.PlaneGeometry(9, 10.5)
  geometry.setIndex(plane.index)
  geometry.setAttribute('position', plane.attributes.position)
  const origins = new Float32Array(lamps.length * 3)
  lamps.forEach((lamp, i) => lamp.toArray(origins, i * 3))
  geometry.setAttribute('lamp', new THREE.InstancedBufferAttribute(origins, 3))
  geometry.instanceCount = lamps.length

  const material = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: true,
    uniforms: {
      ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog),
      time: { value: 0 },
    },
    vertexShader: `
      attribute vec3 lamp;
      uniform float time;
      uniform float fogNear, fogFar, fogDensity;
      varying vec2 local;
      varying float visibility;
      varying float drift;

      void main() {
        vec2 toEye = cameraPosition.xz - lamp.xz;
        float distanceXZ = length(toEye);
        visibility = smoothstep(1.0, 5.0, distanceXZ)
                   * (1.0 - smoothstep(110.0, 170.0, distanceXZ));
        #ifdef USE_FOG
          #ifdef FOG_EXP2
            float opticalDepth = fogDensity * distanceXZ;
            visibility *= exp(-opticalDepth * opticalDepth);
          #else
            visibility *= 1.0 - smoothstep(fogNear, fogFar, distanceXZ);
          #endif
        #endif
        if (visibility < 0.001) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }
        vec2 right = vec2(toEye.y, -toEye.x) / distanceXZ;
        local = vec2(position.x, 2.75 - position.y);
        vec3 world = lamp + vec3(right.x * local.x, -local.y, right.y * local.x);
        drift = 0.035 * sin(time * 0.58 + lamp.z * 0.31 + lamp.x);
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 local;
      varying float visibility;
      varying float drift;

      void main() {
        float drop = max(local.y, 0.0);
        float spread = 0.32 + 0.51 * drop;
        float x = (local.x - drift * drop) / spread;
        float beam = exp(-3.8 * x * x) * smoothstep(0.0, 0.26, drop)
                   * (1.0 - smoothstep(5.0, 8.0, drop)) / (1.0 + 0.38 * drop);
        float r2 = dot(local, local);
        float halo = 0.11 * exp(-1.35 * r2) + 0.32 * exp(-13.0 * r2);
        float core = 0.75 * exp(-48.0 * r2);
        float intensity = visibility * (core + halo + 0.16 * beam);
        gl_FragColor = vec4(1.0, 0.71, 0.39, intensity);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  })

  const lights = new THREE.Mesh(geometry, material)
  lights.frustumCulled = false
  scene.add(lights)

  return function update(camera, time) {
    material.uniforms.time.value = time
  }
}
