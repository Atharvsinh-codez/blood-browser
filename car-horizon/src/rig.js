import { MathUtils } from 'three';

const TAU = Math.PI * 2;

function suspension() {
  let position = 0;
  let velocity = 0;
  return (target, dt) => {
    const offset = position - target;
    const decay = Math.exp(-5 * dt);
    const phase = Math.sqrt(75) * dt;
    const c = decay * Math.cos(phase);
    const s = decay * Math.sin(phase) / Math.sqrt(75);
    position = target + offset * c + (velocity + 5 * offset) * s;
    velocity = velocity * c - (100 * offset + 5 * velocity) * s;
    return position;
  };
}

export function createRig(car, updateHands) {
  const { root, wheel, wheels, wiper } = car;
  const restHeight = root.position.y;
  const axleHeights = wheels.map(tire => tire.position.y);
  const reduced = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  const rollSpring = suspension();
  const pitchSpring = suspension();
  let distance = 0;
  let angle = 0;
  let lastGear;
  let shiftAge = 1;

  return (dt, { speed, steer, accel, lateral, rpm, gear, time }) => {
    if (lastGear !== undefined && gear !== lastGear) shiftAge = 0;
    lastGear = gear;
    shiftAge += dt;
    const shift = MathUtils.smoothstep(shiftAge, 0, 0.14)
      * (1 - MathUtils.smoothstep(shiftAge, 0.22, 0.46));

    distance += speed * dt;
    const motion = reduced?.matches ? 0.2 : 1;
    const road = MathUtils.smoothstep(Math.abs(speed), 0, 16);
    const heave = reduced?.matches ? 0 : road * (
      0.004 * Math.sin(distance * 0.41) + 0.0015 * Math.sin(distance * 1.13)
    );
    const roll = motion * rollSpring(-MathUtils.clamp(lateral, -12, 12) * 0.004, dt);
    const pitch = motion * pitchSpring(MathUtils.clamp(accel, -12, 12) * 0.0025 - shift * 0.006, dt);
    root.rotation.set(pitch, root.rotation.y, roll, 'YXZ');
    root.position.y = restHeight + heave;

    const spin = (-distance / 0.34) % TAU;
    const sinPitch = Math.sin(pitch);
    const cosPitch = Math.cos(pitch);
    const sinRoll = Math.sin(roll);
    const cosRoll = Math.cos(roll);
    for (let i = 0; i < wheels.length; i++) {
      const tire = wheels[i];
      const { x, z } = tire.position;
      tire.position.y = ((axleHeights[i] - heave + z * sinPitch) / cosPitch - x * sinRoll) / cosRoll;
      tire.rotation.set(spin, i < 2 ? steer : 0, 0, 'YXZ');
    }

    angle = MathUtils.damp(angle, MathUtils.clamp(steer * 10, -1.36, 1.36), 22, dt);
    wheel.rotation.z = angle;
    updateHands(dt, angle, shift);
    car.updateDash(Math.abs(speed) * 3.6, rpm, gear);

    const sweep = Math.min((time % 0.96) / 0.9, 1);
    wiper.rotation.z = 1.275 * (1 - Math.cos(TAU * sweep));
    return wiper.rotation.z;
  };
}
