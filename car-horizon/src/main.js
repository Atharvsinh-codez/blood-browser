import * as T from 'three'
import {city} from './city.js'
import {start,step,track} from './drive.js'
import {createCar} from './car.js'
import {createHands} from './hands.js'
import {createRig} from './rig.js'
import {createRain} from './rain.js'
import {createReflection} from './reflection.js'
import {createLights} from './lights.js'
import {engine} from './sound.js'
import {mirrors} from './mirrors.js'
import {grade} from './grade.js'

const renderer=new T.WebGLRenderer({powerPreference:'high-performance'})
document.body.prepend(renderer.domElement)
const scene=new T.Scene()
const camera=new T.PerspectiveCamera(70,1,.035,420)
const sky=await new T.TextureLoader().loadAsync('/storm.jpg')
sky.mapping=T.EquirectangularReflectionMapping
sky.colorSpace=T.SRGBColorSpace
scene.background=scene.environment=sky
scene.backgroundIntensity=1.3
scene.environmentIntensity=.56
scene.fog=new T.FogExp2(0xabc8d5,.0086)
scene.add(new T.HemisphereLight(0xe5f3ff,0x514c52,1.65))
const sun=new T.DirectionalLight(0xfff7ef,1.55)
sun.position.set(-6,9,-4)
scene.add(sun)
const world=city(scene)
const lights=createLights(scene,world.lamps)
const car=createCar()
const vehicle=new T.Group()
scene.add(vehicle)
vehicle.add(car.root,camera)
const contact=new T.Mesh(new T.PlaneGeometry(3.3,6.2),new T.ShaderMaterial({
  transparent:true,depthWrite:false,
  vertexShader:`varying vec2 v;
    void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
  fragmentShader:`varying vec2 v;
    void main(){vec2 d=abs(v-.5)*2.;
    gl_FragColor=vec4(.002,.004,.008,.88*(1.-smoothstep(.45,1.,pow(d.x,3.)+pow(d.y,3.))));}`
}))
contact.rotation.x=-Math.PI/2
contact.position.y=.04
vehicle.add(contact)
const rig=createRig(car,createHands(car.root,car.wheel))
const rain=createRain(camera)
const rearView=mirrors(renderer,scene,vehicle,car,world.road)
const reflect=createReflection(renderer,scene,camera,world.road,vehicle)
const render=grade(renderer,scene,camera)
const help=document.querySelector('#help'),status=document.querySelector('#status')
status.hidden=true
let p=start(),chase=false,muted=false,sound,paused=false,notice
const keys=new Set()
function show(message){
  clearTimeout(notice)
  status.textContent=message
  status.hidden=false
  notice=setTimeout(()=>status.hidden=true,3200)
}
function press(code) {
  if(keys.has(code))return
  keys.add(code)
  if(code==='KeyC')chase=!chase
  if(code==='KeyR')p=start()
  if(code==='KeyM'){
    muted=!muted
    show(muted?'Sound off':'Sound on')
  }
  if(code==='Escape'){
    paused=!paused
    clearTimeout(notice)
    status.textContent='Paused  ·  Esc to resume'
    status.hidden=!paused
  }
  if(!sound && window.AudioContext)sound=engine()
  sound?.mute(muted||paused)
}
addEventListener('keydown',e=>{
  if(!e.repeat)press(e.code)
})
addEventListener('keyup',e=>keys.delete(e.code))
addEventListener('blur',()=>{keys.clear();sound?.mute(true)})
addEventListener('focus',()=>sound?.mute(muted||paused))
for(const button of document.querySelectorAll('button')){
  button.onpointerdown=e=>{
    button.setPointerCapture(e.pointerId)
    press(button.dataset.key)
  }
  button.onlostpointercapture=()=>keys.delete(button.dataset.key)
}
function resize(){
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5,1700/innerWidth))
  renderer.setSize(innerWidth,innerHeight,false)
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
}
resize()
addEventListener('resize',resize)
const damp=T.MathUtils.damp
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
let last=0,bank=0,lean=0,pitch=0,look=0
function frame(now){
  const dt=Math.min(.1,(now-last)*.001)
  last=now
  if(paused)return
  const down=(a,b)=>keys.has(a)||keys.has(b)
  const input={gas:down('KeyW','ArrowUp'),brake:down('KeyS','ArrowDown'),
    turn:Number(down('KeyA','ArrowLeft'))-Number(down('KeyD','ArrowRight')),slide:keys.has('Space')}
  const lap=p.lap
  bank+=dt
  while(bank>=1/120){
    step(p,input,1/120)
    bank-=1/120
  }
  if(lap!==p.lap){
    const best=Math.min(p.last,Number(localStorage.getItem('horizon-best'))||Infinity)
    localStorage.setItem('horizon-best',best)
    show(`LAP ${p.lap}   ${p.last.toFixed(2)}s  ·  BEST ${best.toFixed(2)}s`)
  }
  help.style.opacity=p.lapTime>1?'0':'1'
  const place=track(p.s,p.offset)
  vehicle.position.set(place.x,0,place.z)
  vehicle.rotation.y=place.yaw+p.heading
  const angle=rig(dt,p)
  const motion=reduce.matches?0:1
  lean=damp(lean,p.lateral*.005*motion,6,dt)
  pitch=damp(pitch,p.accel*.0028*motion,7,dt)
  look=damp(look,T.MathUtils.clamp(p.rate*.3,-.24,.24)*motion,7,dt)
  const bump=(car.root.position.y+p.impact*.032*Math.sin(p.time*72))*motion
  if(chase){
    camera.position.set(0,2.2+bump,5.7)
    camera.rotation.set(-.215,-look*.5,-lean*.23,'YXZ')
  }else{
    camera.position.set(-.35+lean,1.195+bump,.085+pitch)
    camera.rotation.set(-.225+pitch,look,-lean*.62,'YXZ')
  }
  camera.fov=(chase?61:68)+Math.min(4,Math.abs(p.speed)*.058)*motion
  camera.updateProjectionMatrix()
  camera.children.forEach(child=>child.visible=!chase)
  rain(dt,p.speed,angle)
  lights(camera,p.time)
  world.update(p.s)
  sound?.update(p,input.gas)
  if(!chase)rearView(p.time)
  reflect()
  render(p.speed*motion,chase)
}
renderer.setAnimationLoop(frame)
