import {test} from 'node:test'
import assert from 'node:assert/strict'
import {start,step,track,length} from '../src/drive.js'

function drive(p,frames,input) {
  for(let i=0;i<frames;i++)step(p,{turn:0,...input},1/120)
}

test('circuit closes without a jump or tangent discontinuity',()=>{
  const a=track(length-.001),b=track(.001)
  assert.ok(Math.hypot(a.x-b.x,a.z-b.z)<.0021)
  assert.ok(Math.cos(a.yaw-b.yaw)>.999999)
})

test('acceleration shifts up, braking stops then reverses',()=>{
  const p=start()
  drive(p,480,{gas:true})
  assert.ok(p.speed>25 && p.gear>=3)
  drive(p,400,{brake:true})
  assert.ok(p.speed<0 && p.gear===-1)
})

test('opposite steering inputs produce opposite yaw',()=>{
  for(const turn of [-1,1]){
    const p=start()
    p.speed=22
    drive(p,60,{turn})
    assert.ok(p.rate*turn>0)
    assert.ok(p.lateral*turn>0)
  }
})

test('side impact dissipates speed and keeps the car inside the rail',()=>{
  const p={...start(),heading:-.4,offset:10.99,speed:50}
  drive(p,1,{})
  assert.ok(p.speed<40 && p.impact>0 && p.offset<=11)
})

test('lap rolls over once when crossing the seam',()=>{
  const p={...start(),s:length-.1,lapTime:80,speed:30}
  drive(p,60,{})
  assert.equal(p.lap,1)
  assert.ok(p.last>=80 && p.lapTime<.5)
  assert.ok(Math.abs(p.heading)<.01)
})
