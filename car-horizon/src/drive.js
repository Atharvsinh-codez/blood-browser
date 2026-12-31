export const length = 3200
const points = []
let x = 0, z = 0, yaw = 0
for (let i = 0; i <= length; i++) {
  points.push({x,z,yaw})
  const s = i % 1600
  const k = s >= 900 ? Math.PI / 700 : .0016 * Math.sin(s * Math.PI / 450)
  x -= Math.sin(yaw + k / 2)
  z -= Math.cos(yaw + k / 2)
  yaw += k
}

export function track(s, offset = 0) {
  const d = (s % length + length) % length
  const i = Math.floor(d), t = d - i
  const a = points[i], b = points[i+1]
  const yaw = a.yaw + (b.yaw - a.yaw) * t
  return {x:a.x + (b.x-a.x)*t + Math.cos(yaw)*offset,
    z:a.z + (b.z-a.z)*t - Math.sin(yaw)*offset, yaw}
}

const clamp = (v,m) => Math.min(m,Math.max(-m,v))
export function start() {
  return {s:0,offset:-2,speed:0,steer:0,heading:0,rate:0,side:0,gear:1,rpm:940,
    accel:0,lateral:0,time:0,lapTime:0,lap:0,impact:0}
}
export function step(p,input,dt) {
  p.time += dt
  const v = p.speed, u = Math.abs(v)
  const target = input.turn * (.48 / (1 + .012*u*u) + .014)
  p.steer += (target-p.steer)*(1-Math.exp(-dt*(input.turn ? 7 : 11)))
  const drive = input.gas ? (v < -1 ? 11 : 9.6/(1+u*.019)) : 0
  const brake = input.brake ? (v > .2 ? 12 : v > -10 ? 4 : 0) : 0
  let accel = drive - brake - v*u*.00062
  const grip = input.slide ? 5 : 10.6
  const front = clamp((p.steer*v - p.side - 1.29*p.rate)*50/(u+3),grip*.55)
  const rear = clamp((-p.side + 1.41*p.rate)*(input.slide ? 12 : 56)/(u+3),grip*.55)
  const lateral = front + rear
  p.rate += ((1.29*front-1.41*rear)/1.64 - p.rate*.58)*dt
  p.side += (lateral - v*p.rate - p.side*.36)*dt
  if (u<1) {
    p.side *= Math.exp(-12*dt)
    p.rate *= Math.exp(-12*dt)
  }
  accel += p.side*p.rate
  const drag = (.38 + (input.slide ? 4 : 0))*dt
  const next = v + accel*dt
  p.speed = Math.sign(next)*Math.max(0,Math.abs(next)-drag)
  p.accel += (accel-p.accel)*dt*8
  p.lateral += (lateral-p.lateral)*dt*9
  const before = track(p.s)
  p.s += (v*Math.cos(p.heading)+p.side*Math.sin(p.heading))*dt
  p.offset += (p.side*Math.cos(p.heading)-v*Math.sin(p.heading))*dt
  const delta = before.yaw-track(p.s).yaw
  p.heading += p.rate*dt + Math.atan2(Math.sin(delta),Math.cos(delta))
  p.impact *= Math.exp(-dt*6)
  if (Math.abs(p.offset)>11) {
    p.impact = Math.min(1,Math.abs(p.side-v*Math.sin(p.heading))*.12)
    p.offset = Math.sign(p.offset)*10.98
    p.heading = Math.sign(p.offset)*Math.sign(v)*.04
    p.side = p.rate = 0
    p.speed *= .91-p.impact*.39
  }
  const limits = [0,12,20,29,38,49,59,78]
  if (v<-.1) p.gear = -1
  else if (p.gear<1) p.gear = 1
  else if (u>limits[p.gear] && p.gear<7) p.gear++
  else if (p.gear>1 && u<limits[p.gear-1]*.82) p.gear--
  p.rpm += (Math.max(940,u*7950/(limits[p.gear]||12))-p.rpm)*dt*13
  if (p.lapTime || u>.01) p.lapTime += dt
  if (p.s >= (p.lap+1)*length) {
    p.lap++
    p.last = p.lapTime
    p.lapTime = 0
  }
}
