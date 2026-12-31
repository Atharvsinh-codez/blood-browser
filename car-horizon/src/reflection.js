import * as THREE from 'three';

const _plane = new THREE.Plane();
const _normal = new THREE.Vector3();
const _reflectorWorldPosition = new THREE.Vector3();
const _cameraWorldPosition = new THREE.Vector3();
const _rotationMatrix = new THREE.Matrix4();
const _lookAtPosition = new THREE.Vector3(0, 0, -1);
const _clipPlane = new THREE.Vector4();
const _view = new THREE.Vector3();
const _target = new THREE.Vector3();
const _q = new THREE.Vector4();
const _textureMatrix = new THREE.Matrix4();
const _biasMatrix = new THREE.Matrix4().set(
  0.5, 0.0, 0.0, 0.5,
  0.0, 0.5, 0.0, 0.5,
  0.0, 0.0, 0.5, 0.5,
  0.0, 0.0, 0.0, 1.0,
);
const _size = new THREE.Vector2();
const _lastSize = new THREE.Vector2();
const _clock = new THREE.Clock();

function patchRoadMaterial(road, renderTarget) {
  const material = road.material;
  if (!material || material.userData.__wetReflectionPatched) return material;

  material.userData.__wetReflectionPatched = true;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.tReflection = { value: renderTarget.texture };
    shader.uniforms.uReflectionMatrix = { value: _textureMatrix };
    shader.uniforms.uReflectionTexelSize = { value: new THREE.Vector2(1 / renderTarget.width, 1 / renderTarget.height) };
    shader.uniforms.uReflectionTime = { value: 0 };
    shader.uniforms.uReflectionStrength = { value: 0.82 };

    material.userData.__wetReflectionShader = shader;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform mat4 uReflectionMatrix;
        varying vec4 vReflectionUv;
        varying vec3 vReflectionWorldPos;`,
      )
      .replace(
        '#include <worldpos_vertex>',
        `#include <worldpos_vertex>
        vec4 reflectionWorldPosition = modelMatrix * vec4(transformed, 1.0);
        vReflectionWorldPos = reflectionWorldPosition.xyz;
        vReflectionUv = uReflectionMatrix * reflectionWorldPosition;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D tReflection;
        uniform vec2 uReflectionTexelSize;
        uniform float uReflectionTime;
        uniform float uReflectionStrength;
        varying vec4 vReflectionUv;
        varying vec3 vReflectionWorldPos;

        float wetHash(vec2 p) {
          p = fract(p * vec2(0.1031, 0.1030));
          p += dot(p, p.yx + 33.33);
          return fract((p.x + p.y) * p.x);
        }

        float wetNoise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          float a = wetHash(i);
          float b = wetHash(i + vec2(1.0, 0.0));
          float c = wetHash(i + vec2(0.0, 1.0));
          float d = wetHash(i + vec2(1.0, 1.0));
          return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
        }

        vec3 sampleWetReflection(vec2 uv, vec2 ripple, float blurRadius) {
          vec2 r0 = ripple * blurRadius;
          vec2 r1 = vec2(-ripple.y, ripple.x) * blurRadius * 0.7;
          vec2 r2 = ripple * blurRadius * 2.2;
          vec3 s0 = texture2D(tReflection, uv).rgb;
          vec3 s1 = texture2D(tReflection, uv + r0).rgb;
          vec3 s2 = texture2D(tReflection, uv - r0).rgb;
          vec3 s3 = texture2D(tReflection, uv + r1).rgb;
          vec3 s4 = texture2D(tReflection, uv - r1).rgb;
          vec3 s5 = texture2D(tReflection, uv + r2).rgb;
          return (s0 * 0.34) + ((s1 + s2) * 0.2) + ((s3 + s4) * 0.11) + (s5 * 0.04);
        }`,
      )
      .replace(
        'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',
        `vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
        vec3 reflectionSample = vec3(0.0);
        vec3 reflectionNdc = vReflectionUv.xyz / max(vReflectionUv.w, 0.0001);
        vec2 reflectionUv = reflectionNdc.xy;
        float reflectionMask = step(0.0, reflectionUv.x) * step(reflectionUv.x, 1.0) * step(0.0, reflectionUv.y) * step(reflectionUv.y, 1.0) * step(0.0, reflectionNdc.z) * step(reflectionNdc.z, 1.0);
        if (reflectionMask > 0.0) {
          vec3 viewDir = normalize(cameraPosition - vReflectionWorldPos);
          vec2 rainUv = vReflectionWorldPos.xz * 0.55;
          float n0 = wetNoise(rainUv + vec2(uReflectionTime * 0.18, -uReflectionTime * 0.11));
          float n1 = wetNoise(rainUv * 1.9 - vec2(uReflectionTime * 0.07, uReflectionTime * 0.16));
          vec2 ripple = normalize(vec2(n0 - 0.5, n1 - 0.5) + vec2(0.0001, 0.0));
          float puddles = smoothstep(0.28, 0.92, wetNoise(rainUv * 0.38 + 8.0));
          float roughBlur = mix(1.1, 5.5, clamp(roughnessFactor, 0.0, 1.0));
          float blurRadius = roughBlur * max(uReflectionTexelSize.x, uReflectionTexelSize.y);
          blurRadius *= mix(0.65, 1.3, puddles);
          blurRadius += wetNoise(rainUv * 3.2 + uReflectionTime * 0.35) * max(uReflectionTexelSize.x, uReflectionTexelSize.y) * 3.0;
          reflectionSample = sampleWetReflection(reflectionUv, ripple, blurRadius);
          reflectionSample *= mix(vec3(0.9, 0.94, 1.0), vec3(1.0), puddles * 0.6);
          float fresnel = pow(1.0 - saturate(dot(inverseTransformDirection(normal, viewMatrix), viewDir)), 4.0);
          float wetness = mix(0.18, 0.85, puddles);
          float reflectionStrength = uReflectionStrength * wetness * mix(0.35, 1.0, fresnel) * mix(1.0, 0.72, roughnessFactor);
          reflectionStrength *= reflectionMask;
          outgoingLight = mix(outgoingLight, reflectionSample, clamp(reflectionStrength, 0.0, 0.9));
          outgoingLight += reflectionSample * (0.1 * reflectionStrength);
        }`,
      );
  };

  material.customProgramCacheKey = () => 'wet-road-planar-reflection-v1';
  material.needsUpdate = true;
  return material;
}

function setBranchVisibility(root, visible, saved) {
  if (!root) return;
  root.traverse((object) => {
    if (visible) {
      const previous = saved.get(object.uuid);
      if (previous !== undefined) object.visible = previous;
      return;
    }
    saved.set(object.uuid, object.visible);
    object.visible = false;
  });
}

export function createReflection(renderer, scene, camera, road, vehicle) {
  const renderTarget = new THREE.WebGLRenderTarget(2, 2, {
    depthBuffer: true,
    stencilBuffer: false,
    colorSpace: THREE.SRGBColorSpace,
    type: THREE.HalfFloatType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });

  renderTarget.texture.name = 'WetRoadReflection';
  renderTarget.texture.generateMipmaps = false;

  const mirrorCamera = new THREE.PerspectiveCamera();
  const hidden = new Map();
  const material = patchRoadMaterial(road, renderTarget);

  function resizeTarget() {
    renderer.getSize(_size);
    const pixelRatio = renderer.getPixelRatio();
    const width = Math.max(2, Math.min(1024, Math.round(_size.x * pixelRatio * 0.5)));
    const height = Math.max(2, Math.min(1024, Math.round(_size.y * pixelRatio * 0.5)));

    if (_lastSize.x === width && _lastSize.y === height) return;

    _lastSize.set(width, height);
    renderTarget.setSize(width, height);

    const shader = material.userData.__wetReflectionShader;
    if (shader) shader.uniforms.uReflectionTexelSize.value.set(1 / width, 1 / height);
  }

  function updateMirrorCamera() {
    road.updateWorldMatrix(true, false);
    camera.updateWorldMatrix(true, false);

    _reflectorWorldPosition.setFromMatrixPosition(road.matrixWorld);
    _cameraWorldPosition.setFromMatrixPosition(camera.matrixWorld);
    _rotationMatrix.extractRotation(road.matrixWorld);
    _normal.set(0, 1, 0).applyMatrix4(_rotationMatrix).normalize();

    _view.subVectors(_reflectorWorldPosition, _cameraWorldPosition);
    if (_view.dot(_normal) > 0) return false;

    _view.reflect(_normal).negate().add(_reflectorWorldPosition);

    _rotationMatrix.extractRotation(camera.matrixWorld);
    _lookAtPosition.set(0, 0, -1).applyMatrix4(_rotationMatrix).add(_cameraWorldPosition);
    _target.subVectors(_reflectorWorldPosition, _lookAtPosition).reflect(_normal).negate().add(_reflectorWorldPosition);

    mirrorCamera.position.copy(_view);
    mirrorCamera.up.set(0, 1, 0).applyMatrix4(_rotationMatrix).reflect(_normal).negate();
    mirrorCamera.near = camera.near;
    mirrorCamera.far = camera.far;
    mirrorCamera.fov = camera.fov;
    mirrorCamera.aspect = camera.aspect;
    mirrorCamera.zoom = camera.zoom;
    mirrorCamera.lookAt(_target);
    mirrorCamera.updateMatrixWorld();
    mirrorCamera.projectionMatrix.copy(camera.projectionMatrix);
    mirrorCamera.layers.mask = camera.layers.mask;
    mirrorCamera.filmGauge = camera.filmGauge;
    mirrorCamera.filmOffset = camera.filmOffset;

    _textureMatrix.copy(_biasMatrix)
      .multiply(mirrorCamera.projectionMatrix)
      .multiply(mirrorCamera.matrixWorldInverse)
      .multiply(road.matrixWorld);

    _plane.setFromNormalAndCoplanarPoint(_normal, _reflectorWorldPosition);
    _plane.applyMatrix4(mirrorCamera.matrixWorldInverse);
    _clipPlane.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);

    const projectionMatrix = mirrorCamera.projectionMatrix;
    const elements = projectionMatrix.elements;

    _q.x = (Math.sign(_clipPlane.x) + elements[8]) / elements[0];
    _q.y = (Math.sign(_clipPlane.y) + elements[9]) / elements[5];
    _q.z = -1.0;
    _q.w = (1.0 + elements[10]) / elements[14];

    _clipPlane.multiplyScalar(2.0 / _clipPlane.dot(_q));

    elements[2] = _clipPlane.x;
    elements[6] = _clipPlane.y;
    elements[10] = _clipPlane.z + 1.0;
    elements[14] = _clipPlane.w;
    mirrorCamera.projectionMatrixInverse.copy(mirrorCamera.projectionMatrix).invert();

    return true;
  }

  function update() {
    if (!renderer || !scene || !camera || !road || !road.material) return;
    if (!updateMirrorCamera()) return;

    resizeTarget();

    const shader = material.userData.__wetReflectionShader;
    if (shader) {
      shader.uniforms.uReflectionTime.value = _clock.getElapsedTime();
      shader.uniforms.tReflection.value = renderTarget.texture;
    }

    const currentTarget = renderer.getRenderTarget();
    const currentXr = renderer.xr.enabled;
    const currentShadowAutoUpdate = renderer.shadowMap.autoUpdate;

    renderer.xr.enabled = false;
    renderer.shadowMap.autoUpdate = false;

    hidden.clear();
    setBranchVisibility(vehicle, false, hidden);
    hidden.set(road.uuid, road.visible);
    road.visible = false;

    renderer.setRenderTarget(renderTarget);
    renderer.state.buffers.depth.setMask(true);
    if (renderer.autoClear === false) renderer.clear();
    renderer.render(scene, mirrorCamera);

    road.visible = hidden.get(road.uuid);
    setBranchVisibility(vehicle, true, hidden);

    renderer.xr.enabled = currentXr;
    renderer.shadowMap.autoUpdate = currentShadowAutoUpdate;
    renderer.setRenderTarget(currentTarget);
  }

  update.dispose = () => {
    renderTarget.dispose();
  };

  return update;
}
