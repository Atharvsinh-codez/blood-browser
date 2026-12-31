import * as THREE from 'three';

const Y_AXIS = new THREE.Vector3(0, 1, 0);
const X_AXIS = new THREE.Vector3(1, 0, 0);
const Z_AXIS = new THREE.Vector3(0, 0, 1);

const _m0 = new THREE.Matrix4();
const _m1 = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q0 = new THREE.Quaternion();
const _q1 = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v0 = new THREE.Vector3();
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _v5 = new THREE.Vector3();
const _v6 = new THREE.Vector3();
const _v7 = new THREE.Vector3();
const _e0 = new THREE.Euler();

function clamp01(v) {
  return Math.min(1, Math.max(0, v));
}

function smooth(v) {
  v = clamp01(v);
  return v * v * (3 - 2 * v);
}

function damp(current, target, lambda, dt) {
  return THREE.MathUtils.damp(current, target, lambda, dt);
}

function composeBasis(xAxis, yAxis, zAxis, target) {
  target.makeBasis(xAxis, yAxis, zAxis);
  return target;
}

function setCylinder(mesh, index, a, b, radius) {
  _v0.subVectors(b, a);
  const length = _v0.length();
  if (length < 1e-5) return index;
  _v1.copy(a).add(b).multiplyScalar(0.5);
  _q0.setFromUnitVectors(Y_AXIS, _v0.multiplyScalar(1 / length));
  _v2.set(radius, length, radius);
  _m0.compose(_v1, _q0, _v2);
  mesh.setMatrixAt(index, _m0);
  return index + 1;
}

function setSphere(mesh, index, position, sx, sy = sx, sz = sx) {
  _v0.set(sx, sy, sz);
  _m0.compose(position, _q0.identity(), _v0);
  mesh.setMatrixAt(index, _m0);
  return index + 1;
}

function setTorus(mesh, position, quaternion, scale) {
  _m0.compose(position, quaternion, scale);
  mesh.matrix.copy(_m0);
  mesh.matrixWorldNeedsUpdate = true;
}

function setMesh(mesh, position, quaternion, scale) {
  _m0.compose(position, quaternion, scale);
  mesh.matrix.copy(_m0);
  mesh.matrixWorldNeedsUpdate = true;
}

function localPoint(origin, basis, x, y, z, out) {
  const e = basis.elements;
  out.set(
    origin.x + e[0] * x + e[4] * y + e[8] * z,
    origin.y + e[1] * x + e[5] * y + e[9] * z,
    origin.z + e[2] * x + e[6] * y + e[10] * z,
  );
  return out;
}

function solveElbow(shoulder, wrist, upperLen, foreLen, bendHint, out) {
  _v0.subVectors(wrist, shoulder);
  let distance = _v0.length();
  if (distance < 1e-5) {
    return out.copy(shoulder).add(_v1.copy(bendHint).normalize().multiplyScalar(upperLen * 0.7));
  }

  const reach = upperLen + foreLen - 1e-4;
  distance = Math.min(distance, reach);
  _v0.multiplyScalar(1 / _v0.length());

  _v1.copy(bendHint).addScaledVector(_v0, -bendHint.dot(_v0));
  if (_v1.lengthSq() < 1e-5) {
    _v1.set(0, 0, 1).addScaledVector(_v0, -_v0.z);
  }
  _v1.normalize();

  const along = (upperLen * upperLen - foreLen * foreLen + distance * distance) / (2 * distance);
  const heightSq = Math.max(0, upperLen * upperLen - along * along);
  const height = Math.sqrt(heightSq);

  return out.copy(shoulder)
    .addScaledVector(_v0, along)
    .addScaledVector(_v1, height);
}

function poseFinger(segmentMesh, sphereMesh, segIndex, sphereIndex, wrist, handQuat, side, base, config) {
  const baseCurl = config.baseCurl;
  const knuckleCurl = config.knuckleCurl;
  const midCurl = config.midCurl;
  const tipCurl = config.tipCurl;
  const spread = config.spread;
  const twist = config.twist || 0;
  const lean = config.lean || 0;
  const radii = config.radii;
  const lengths = config.lengths;

  _m1.makeRotationFromQuaternion(handQuat);
  const joint0 = localPoint(wrist, _m1, base.x * side, base.y, base.z, _v3);

  _e0.set(baseCurl + lean, 0, spread * side + twist);
  _q0.setFromEuler(_e0);
  _q1.copy(handQuat).multiply(_q0);

  _v4.copy(Y_AXIS).applyQuaternion(_q1).multiplyScalar(lengths[0]);
  const joint1 = _v5.copy(joint0).add(_v4);
  segIndex = setCylinder(segmentMesh, segIndex, joint0, joint1, radii[0]);
  sphereIndex = setSphere(sphereMesh, sphereIndex, joint0, radii[0] * 1.14, radii[0] * 0.9, radii[0] * 1.04);

  _q1.multiply(_q2.setFromAxisAngle(X_AXIS, knuckleCurl));
  _v4.copy(Y_AXIS).applyQuaternion(_q1).multiplyScalar(lengths[1]);
  const joint2 = _v6.copy(joint1).add(_v4);
  segIndex = setCylinder(segmentMesh, segIndex, joint1, joint2, radii[1]);
  sphereIndex = setSphere(sphereMesh, sphereIndex, joint1, radii[1] * 1.08, radii[1] * 0.92, radii[1]);

  _q1.multiply(_q2.setFromAxisAngle(X_AXIS, midCurl));
  _v4.copy(Y_AXIS).applyQuaternion(_q1).multiplyScalar(lengths[2]);
  const joint3 = _v7.copy(joint2).add(_v4);
  segIndex = setCylinder(segmentMesh, segIndex, joint2, joint3, radii[2]);
  sphereIndex = setSphere(sphereMesh, sphereIndex, joint2, radii[2] * 1.04, radii[2] * 0.9, radii[2] * 0.96);

  _q1.multiply(_q2.setFromAxisAngle(X_AXIS, tipCurl));
  sphereIndex = setSphere(sphereMesh, sphereIndex, joint3, radii[2] * 0.98, radii[2] * 0.8, radii[2] * 0.9);

  return { segIndex, sphereIndex };
}

function poseThumb(segmentMesh, sphereMesh, segIndex, sphereIndex, wrist, handQuat, side, config) {
  _m1.makeRotationFromQuaternion(handQuat);
  const base = localPoint(wrist, _m1, 0.035 * side, 0.018, 0.012, _v3);

  _e0.set(-0.22, 0.18 * side, -2.58 * side + config.splay * 0.15 * side);
  _q0.setFromEuler(_e0);
  _q1.copy(handQuat).multiply(_q0);
  _q1.multiply(_q2.setFromAxisAngle(X_AXIS, config.baseCurl));

  _v4.copy(Y_AXIS).applyQuaternion(_q1).multiplyScalar(0.028);
  const joint1 = _v5.copy(base).add(_v4);
  segIndex = setCylinder(segmentMesh, segIndex, base, joint1, 0.013);
  sphereIndex = setSphere(sphereMesh, sphereIndex, base, 0.016, 0.014, 0.016);

  _q1.multiply(_q2.setFromAxisAngle(X_AXIS, config.midCurl));
  _v4.copy(Y_AXIS).applyQuaternion(_q1).multiplyScalar(0.021);
  const joint2 = _v6.copy(joint1).add(_v4);
  segIndex = setCylinder(segmentMesh, segIndex, joint1, joint2, 0.011);
  sphereIndex = setSphere(sphereMesh, sphereIndex, joint1, 0.013, 0.011, 0.013);

  _q1.multiply(_q2.setFromAxisAngle(X_AXIS, config.tipCurl));
  _v4.copy(Y_AXIS).applyQuaternion(_q1).multiplyScalar(0.017);
  const tip = _v7.copy(joint2).add(_v4);
  segIndex = setCylinder(segmentMesh, segIndex, joint2, tip, 0.0092);
  sphereIndex = setSphere(sphereMesh, sphereIndex, joint2, 0.011, 0.0095, 0.011);
  sphereIndex = setSphere(sphereMesh, sphereIndex, tip, 0.0095, 0.0075, 0.0085);

  return { segIndex, sphereIndex };
}

export function createHands(root, wheel) {
  const rig = new THREE.Group();
  rig.name = 'driver-hands-rig';
  rig.matrixAutoUpdate = false;
  rig.matrix.identity();
  root.add(rig);

  const skinMaterial = new THREE.MeshStandardMaterial({
    color: 0x593829,
    roughness: 0.9,
    metalness: 0.02,
  });
  skinMaterial.color.offsetHSL(0.01, -0.05, 0.02);

  const bandMaterial = new THREE.MeshStandardMaterial({
    color: 0x171a1f,
    roughness: 0.72,
    metalness: 0.08,
  });

  const watchCaseMaterial = new THREE.MeshStandardMaterial({
    color: 0xc3cad4,
    roughness: 0.33,
    metalness: 0.88,
  });

  const watchFaceMaterial = new THREE.MeshStandardMaterial({
    color: 0x0d1117,
    emissive: 0x0b1018,
    emissiveIntensity: 0.2,
    roughness: 0.18,
    metalness: 0.12,
  });

  const segmentGeometry = new THREE.CylinderGeometry(.91, 1.08, 1, 16);
  const sphereGeometry = new THREE.SphereGeometry(1, 14, 10);
  const watchRingGeometry = new THREE.TorusGeometry(1, 0.24, 10, 24);
  const watchCaseGeometry = new THREE.CylinderGeometry(1, 1, 0.62, 24, 1);
  const watchFaceGeometry = new THREE.CylinderGeometry(1, 1, 0.26, 24, 1);

  const segments = new THREE.InstancedMesh(segmentGeometry, skinMaterial, 48);
  const spheres = new THREE.InstancedMesh(sphereGeometry, skinMaterial, 64);
  segments.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  spheres.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  segments.frustumCulled = false;
  spheres.frustumCulled = false;
  rig.add(segments, spheres);

  const watchBand = new THREE.Mesh(watchRingGeometry, bandMaterial);
  const watchCase = new THREE.Mesh(watchCaseGeometry, watchCaseMaterial);
  const watchFace = new THREE.Mesh(watchFaceGeometry, watchFaceMaterial);
  watchBand.matrixAutoUpdate = false;
  watchCase.matrixAutoUpdate = false;
  watchFace.matrixAutoUpdate = false;
  rig.add(watchBand, watchCase, watchFace);

  const leftShoulder = new THREE.Vector3(-0.54, .99, .13);
  const rightShoulder = new THREE.Vector3(-0.14, .99, .13);
  const leftBend = new THREE.Vector3(-.28, -1, 0);
  const rightBend = new THREE.Vector3(.28, -1, 0);
  const shiftRest = new THREE.Vector3(-0.03, 0.76, -0.16);
  const shiftFar = new THREE.Vector3(0.04, 0.72, -0.08);

  const handBases = [
    { x: 0.027, y: 0.051, z: 0.004 },
    { x: 0.009, y: 0.057, z: 0.001 },
    { x: -0.01, y: 0.055, z: -0.001 },
    { x: -0.029, y: 0.049, z: -0.004 },
  ];

  const handState = {
    time: 0,
    steer: 0,
    shift: 0,
  };

  const wheelPos = new THREE.Vector3();
  const wheelQuat = new THREE.Quaternion();
  const wheelScale = new THREE.Vector3();
  const leftGripPos = new THREE.Vector3();
  const rightGripPos = new THREE.Vector3();
  const shiftPos = new THREE.Vector3();
  const rightHandPos = new THREE.Vector3();
  const leftBendTarget = new THREE.Vector3();
  const leftShoulderPose = new THREE.Vector3();
  const rightShoulderPose = new THREE.Vector3();
  const rightBendTarget = new THREE.Vector3();
  const watchPos = new THREE.Vector3();
  const leftGripQuat = new THREE.Quaternion();
  const rightGripQuat = new THREE.Quaternion();
  const shiftQuat = new THREE.Quaternion();
  const rightHandQuat = new THREE.Quaternion();
  const watchQuat = new THREE.Quaternion();
  const elbowPos = new THREE.Vector3();
  const palmCenter = new THREE.Vector3();
  const heel = new THREE.Vector3();
  const shiftBend = new THREE.Vector3(.36, -1, 0);

  function wheelPose(angle, side, outPosition, outQuaternion) {
    _m1.copy(root.matrixWorld).invert();
    _m2.multiplyMatrices(_m1, wheel.matrixWorld);
    _m2.decompose(wheelPos, wheelQuat, wheelScale);

    const radius = 0.19;
    const rim = _v0.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0).applyQuaternion(wheelQuat).add(wheelPos);
    const radial = _v1.set(Math.cos(angle), Math.sin(angle), 0).applyQuaternion(wheelQuat).normalize();
    const wheelNormal = _v3.set(0, 0, 1).applyQuaternion(wheelQuat).normalize();

    outPosition.copy(rim)
      .addScaledVector(radial, -.026)
      .addScaledVector(wheelNormal, .048);

    const yAxis = _v4.copy(radial);
    const zAxis = _v5.copy(wheelNormal).negate();
    const xAxis = _v6.crossVectors(yAxis, zAxis).normalize();
    zAxis.crossVectors(xAxis, yAxis).normalize();

    composeBasis(xAxis, yAxis, zAxis, _m0);
    outQuaternion.setFromRotationMatrix(_m0);
  }

  function poseArm(side, wrist, handQuat, bendTarget, shoulder, gripTension, segmentIndex, sphereIndex) {
    const upperLen = 0.335;
    const foreLen = 0.325;
    const elbow = solveElbow(shoulder, wrist, upperLen, foreLen, bendTarget, elbowPos);

    segmentIndex = setCylinder(segments, segmentIndex, shoulder, elbow, 0.041);
    segmentIndex = setCylinder(segments, segmentIndex, elbow, wrist, 0.033);
    sphereIndex = setSphere(spheres, sphereIndex, elbow, 0.046, 0.038, 0.042);
    sphereIndex = setSphere(spheres, sphereIndex, wrist, 0.032, 0.028, 0.03);

    _m1.makeRotationFromQuaternion(handQuat);
    localPoint(wrist, _m1, 0, 0.032, -0.006, palmCenter);
    localPoint(wrist, _m1, -0.008 * side, -0.004, -0.003, heel);
    const thumbPad = localPoint(wrist, _m1, 0.023 * side, 0.028, -0.002, _v3);
    const backHand = localPoint(wrist, _m1, 0, 0.048, 0.018 - gripTension * 0.004, _v4);
    const knuckleBar = localPoint(wrist, _m1, 0, 0.056, 0.006, _v5);

    segmentIndex = setCylinder(segments, segmentIndex, wrist, knuckleBar, 0.033);
    sphereIndex = setSphere(spheres, sphereIndex, heel, 0.036, 0.025, 0.034);
    sphereIndex = setSphere(spheres, sphereIndex, palmCenter, 0.038, 0.023, 0.032);
    sphereIndex = setSphere(spheres, sphereIndex, thumbPad, 0.026, 0.02, 0.025);
    sphereIndex = setSphere(spheres, sphereIndex, backHand, 0.034, 0.016, 0.028);

    const gripCurl = THREE.MathUtils.lerp(0.52, 1.14, gripTension);
    const midCurl = THREE.MathUtils.lerp(0.24, 0.9, gripTension);
    const tipCurl = THREE.MathUtils.lerp(0.14, 0.62, gripTension);

    const fingerConfigs = [
      {
        spread: -0.1,
        lean: -0.12,
        twist: -0.02,
        baseCurl: gripCurl * 0.9,
        knuckleCurl: midCurl * 0.95,
        midCurl: tipCurl,
        tipCurl: tipCurl * 0.28,
        lengths: [0.039, 0.025, 0.02],
        radii: [0.012, 0.0102, 0.0086],
      },
      {
        spread: -0.03,
        lean: -0.02,
        twist: 0.0,
        baseCurl: gripCurl,
        knuckleCurl: midCurl,
        midCurl: tipCurl,
        tipCurl: tipCurl * 0.3,
        lengths: [0.045, 0.029, 0.022],
        radii: [0.0124, 0.0106, 0.0089],
      },
      {
        spread: 0.03,
        lean: 0.04,
        twist: 0.01,
        baseCurl: gripCurl * 0.96,
        knuckleCurl: midCurl,
        midCurl: tipCurl * 0.96,
        tipCurl: tipCurl * 0.28,
        lengths: [0.042, 0.028, 0.021],
        radii: [0.0119, 0.0101, 0.0085],
      },
      {
        spread: 0.12,
        lean: 0.09,
        twist: 0.04,
        baseCurl: gripCurl * 0.9,
        knuckleCurl: midCurl * 0.86,
        midCurl: tipCurl * 0.92,
        tipCurl: tipCurl * 0.22,
        lengths: [0.034, 0.021, 0.018],
        radii: [0.0106, 0.0092, 0.0077],
      },
    ];

    for (let i = 0; i < handBases.length; i += 1) {
      const posed = poseFinger(segments, spheres, segmentIndex, sphereIndex, wrist, handQuat, side, handBases[i], fingerConfigs[i]);
      segmentIndex = posed.segIndex;
      sphereIndex = posed.sphereIndex;
    }

    const thumbPose = poseThumb(segments, spheres, segmentIndex, sphereIndex, wrist, handQuat, side, {
      splay: gripTension,
      baseCurl: THREE.MathUtils.lerp(0.1, 0.72, gripTension),
      midCurl: THREE.MathUtils.lerp(0.12, 0.56, gripTension),
      tipCurl: THREE.MathUtils.lerp(0.08, 0.34, gripTension),
    });
    segmentIndex = thumbPose.segIndex;
    sphereIndex = thumbPose.sphereIndex;

    return { segmentIndex, sphereIndex };
  }

  return function update(dt, steeringWheelAngleRadians = 0, shiftPulse0to1 = 0) {
    handState.time += Math.max(0, dt || 0);
    handState.steer = damp(handState.steer, steeringWheelAngleRadians, 12, Math.max(1 / 240, dt || 1 / 60));
    handState.shift = damp(handState.shift, clamp01(shiftPulse0to1), 10, Math.max(1 / 240, dt || 1 / 60));

    root.updateWorldMatrix(true, false);
    wheel.updateWorldMatrix(true, false);

    const t = handState.time;
    const steer = handState.steer;
    const shift = smooth(handState.shift);
    const roadHum = Math.sin(t * 5.4) * 0.0024 + Math.sin(t * 11.3) * 0.0012;
    const breath = Math.sin(t * 1.35) * 0.005;

    let segIndex = 0;
    let sphereIndex = 0;

    wheelPose(3.45, -1, leftGripPos, leftGripQuat);
    leftGripPos.y += roadHum + breath;
    leftGripPos.x += steer * -0.012;
    leftGripPos.z += Math.abs(steer) * 0.006;
    leftGripQuat.multiply(_q1.setFromAxisAngle(Z_AXIS, 0.12 + steer * 0.1));
    leftGripQuat.multiply(_q2.setFromAxisAngle(Y_AXIS, -0.09));

    leftBendTarget.copy(leftBend).add(_v0.set(steer * -0.04, roadHum * 4, 0.02 + Math.abs(steer) * 0.01));
    leftShoulderPose.copy(leftShoulder).add(_v1.set(0, breath * 0.55, 0));
    const leftPose = poseArm(-1, leftGripPos, leftGripQuat, leftBendTarget, leftShoulderPose, 1, segIndex, sphereIndex);
    watchPos.copy(leftGripPos).lerp(elbowPos,.18);
    watchQuat.setFromUnitVectors(_v0.set(0,0,1),_v1.subVectors(elbowPos,leftGripPos).normalize());
    setTorus(watchBand,watchPos,watchQuat,_v4.set(.034,.034,.044));
    watchPos.add(_v2.set(0,.034,0).applyQuaternion(watchQuat));
    setMesh(watchCase,watchPos,watchQuat,_v5.set(.022,.012,.022));
    watchPos.add(_v2.set(0,.004,0).applyQuaternion(watchQuat));
    setMesh(watchFace,watchPos,watchQuat,_v5.set(.019,.006,.019));
    segIndex = leftPose.segmentIndex;
    sphereIndex = leftPose.sphereIndex;

    wheelPose(-.31, 1, rightGripPos, rightGripQuat);
    rightGripPos.y += roadHum * 0.85 + breath * 0.8;
    rightGripPos.x += steer * 0.01;
    rightGripPos.z += Math.abs(steer) * 0.004;
    rightGripQuat.multiply(_q2.setFromAxisAngle(Z_AXIS, -0.1 - steer * 0.08));
    rightGripQuat.multiply(_q0.setFromAxisAngle(Y_AXIS, 0.12));

    const shiftArc = Math.sin(shift * Math.PI);
    shiftPos.copy(shiftRest).lerp(shiftFar, shift);
    shiftPos.y += 0.055 * shiftArc + roadHum * 0.6;
    shiftPos.z += 0.028 * shiftArc;
    shiftPos.x += 0.012 * shiftArc;

    shiftQuat.setFromEuler(_e0.set(-1.02 + shift * 0.12, -0.18 + shift * 0.14, -0.34 + shift * 0.18));
    rightHandPos.copy(rightGripPos).lerp(shiftPos, shift);
    rightHandQuat.slerpQuaternions(rightGripQuat, shiftQuat, shift);

    rightShoulderPose.copy(rightShoulder).add(_v2.set(shift * 0.028, breath * 0.5, 0.014 * shift));
    rightBendTarget.copy(rightBend).lerp(shiftBend, shift);
    const rightGripTension = THREE.MathUtils.lerp(1, 0.46, shift);
    const rightPose = poseArm(1, rightHandPos, rightHandQuat, rightBendTarget, rightShoulderPose, rightGripTension, segIndex, sphereIndex);
    segIndex = rightPose.segmentIndex;
    sphereIndex = rightPose.sphereIndex;

    segments.count = segIndex;
    spheres.count = sphereIndex;
    segments.instanceMatrix.needsUpdate = true;
    spheres.instanceMatrix.needsUpdate = true;

  };
}
