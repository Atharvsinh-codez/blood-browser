import * as T from 'three'
import {track,length} from './drive.js'
import {createMaterials} from './materials.js'

let seed = 822
const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
function paint(w,h,draw) {
  const canvas = document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d'))
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace=T.SRGBColorSpace
  texture.anisotropy=4
  return texture
}
function tower(i) {
  const map = paint(512,1024,c=>{
    c.fillStyle=['#9c9d99','#596675','#a18f83','#8a9392','#69777f'][i]
    c.fillRect(0,0,512,1024)
    const dx=512/[8,10,6,8,12][i]
    for(let y=0;y<1024;y+=64){
      c.fillStyle='#17212c66'
      c.fillRect(0,y,512,5)
      for(let x=0;x<511;x+=dx){
        const margin=[5,1,8,3,1][i]
        const h=[39,59,37,47,52][i]
        const g=c.createLinearGradient(0,y,0,y+h)
        g.addColorStop(0,'#26323d')
        g.addColorStop(1,i%2?'#7493ab':'#526574')
        c.fillStyle=g
        c.fillRect(x+margin,y+6,dx-margin*2,h)
        c.fillStyle=random()<.12?'#f9dfacb5':'#12192255'
        c.fillRect(x+margin,y+6,dx-margin*2,h*random())
        c.fillStyle='#ffffff4d'
        c.fillRect(x+margin,y+6,2,h)
        c.fillRect(x+margin,y+h+6,dx-2*margin,2)
      }
    }
    for(let j=0;j<3000;j++){
      c.fillStyle='#0a182809'
      c.fillRect(random()*512,random()*1024,random()*5,random()*60)
    }
  })
  return new T.MeshStandardMaterial({map,roughness:.4,metalness:.21})
}
function sign(text,color) {
  const map=paint(256,768,c=>{
    c.fillStyle=color
    c.fillRect(0,0,256,768)
    c.strokeStyle='#fff9'
    c.lineWidth=4
    c.strokeRect(12,12,232,744)
    c.textAlign='center'
    c.fillStyle='#fff'
    c.font='bold 136px sans-serif'
    Array.from(text).forEach((l,i)=>c.fillText(l,128,180+i*148))
    c.font='bold 32px sans-serif'
    c.fillText('HORIZON',128,711)
  })
  return new T.MeshBasicMaterial({map})
}

function foliage(){
  const map=paint(512,512,c=>{
    for(let i=0;i<120;i++){
      const angle=random()*Math.PI*2,r=Math.sqrt(random())*189
      const x=256+Math.cos(angle)*r,y=256+Math.sin(angle)*r
      const shade=48+random()*84+(460-y)*.19
      for(let j=0;j<100;j++){
        const a=random()*Math.PI*2,d=random()**.7*64
        const value=shade+random()*54
        c.fillStyle=`rgb(${value},${value},${value})`
        c.beginPath()
        c.ellipse(x+Math.cos(a)*d,y+Math.sin(a)*d,3+random()*7,3,a,0,Math.PI*2)
        c.fill()
      }
    }
  })
  return new T.MeshLambertMaterial({map,alphaTest:.4,side:T.DoubleSide})
}

export function city(scene) {
  const m=createMaterials(), lamps=[]
  const pos=[],uv=[],indices=[]
  for(let i=0;i<=length;i+=2) {
    const n=pos.length/3
    for(const side of [-12,12]) {
      const p=track(i,side)
      pos.push(p.x,0,p.z)
      uv.push(side/6,i/6)
    }
    if(i) indices.push(n-2,n-1,n,n,n-1,n+1)
  }
  const surface=new T.BufferGeometry()
  surface.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  surface.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  surface.setIndex(indices)
  surface.computeVertexNormals()
  const road=new T.Mesh(surface,m.road)
  scene.add(road)
  const towers=Array.from({length:5},(_,i)=>tower(i))
  const signs=['東京駅前','高速道路','新宿電気','青空銀行','未来都市','中央通り'].map((text,i)=>sign(text,['#da3446','#16836d','#e85b23','#205dbc','#d43a60','#307eaa'][i]))
  const cube=new T.BoxGeometry(), leaves=new T.PlaneGeometry()
  const matte=new T.MeshStandardMaterial(), leaf=foliage()
  const neon=new T.MeshBasicMaterial()
  const obj=new T.Object3D()
  const chunks=[]
  for(let base=0;base<length;base+=160) {
    const batches=new Map()
    function box(s,x,y,w,h,d,color,mat=matte,angle=0) {
      const p=track(s,x)
      obj.position.set(p.x,y,p.z)
      obj.rotation.set(0,p.yaw+angle,0)
      obj.scale.set(w,h,d)
      obj.updateMatrix()
      if(!batches.has(mat)) batches.set(mat,[])
      batches.get(mat).push([obj.matrix.clone(),new T.Color(color)])
    }
    for(let i=0;i<160;i+=8){
      const s=base+i, crossing=i>=96&&i<120
      if(!crossing) {
        for(const x of [-8,-4,4,8])box(s,x,.012,.14,.012,3.7,0x9ea7ac)
        box(s,0,.013,.14,.012,8.1,0xc4a782)
      }
      if(i===88||i===120)for(let j=-11;j<=11;j++)box(s,j,.018,.54,.01,3.6,0xe4e2d9)
      for(const side of [-1,1]){
        const b=(x,...args)=>box(s,x*side,...args)
        b(11.46,.014,.16,.014,8.2,0xd6d5ca)
        if(crossing) {
          b(22,-.06,21,.1,8.5,0x525860)
          continue
        }
        b(15,.06,6,.2,8.6,0xffffff,m.sidewalk)
        b(12.12,.18,.26,.12,8.6,0xc2c2b9)
        b(12.45,.62,.09,1.1,.09,0x737c7c)
        for(const y of [.51,.95])b(12.45,y,.07,.08,8.55,0x868e90)
        if(i%32===0){
          b(12.9,4,.15,8,.15,0x434b51)
          b(11.48,8.1,3,.12,.14,0x4a5359)
          b(10,8,1.35,.16,.44,0xffdfae,neon)
          const p=track(s,side*10)
          lamps.push(new T.Vector3(p.x,8,p.z))
        }else if(random()<.68) {
          b(14,2,.23,4,.23,0x342d25)
          const size=4+random()*2
          for(let k=0;k<4;k++)box(s+random()-.5,side*(13.7+random()*.6),2.3+size*.5+random()*.7,size,size,1,[0x3d6751,0x364e34,0x355649,0x5d7047][k],leaf,k*.78)
        }
      }
    }
    for(const side of [-1,1]){
      for(const j of [4,25,46,67,85,132,151]){
        const s=base+j,h=13+random()*(base%640<320?31:55)
        const x=side*(28+random()*3)
        box(s,x,h/2,20,h,19,0xffffff,towers[Math.floor(random()*5)])
        box(s,x,h+.3,20.3,.6,19.3,0xffffff,m.concrete)
        box(s,x,h+2,10,4,8,0x77818a)
        box(s,x-side*10,2.4,.55,4.8,18,0x72777e,m.glass)
        box(s,x-side*10,4.85,2,.3,18,0x6a6f76)
        box(s,x-side*10,3.8,1.6,.22,18,0x363d44)
        for(let k=-8;k<=8;k+=2){
          box(s+k,x-side*10,2,.95,4,.14,0x343938)
          box(s+k,x-side*10.36,3.46,.12,.07,1.6,random()<.32?0xf7d7a2:0x59656d,neon)
          if(random()<.5)box(s+k,x-side*10.4,1,.14,1.8,1.7,0xffffff,m.brick)
        }
        if(random()<.72) {
          box(s,side*17,11,3,10,.38,0xffffff,signs[Math.floor(random()*6)],side*-.4)
          box(s,x-side*10,5.4,.5,.55,16,[0xec5441,0xffdeab,0x6cded5][j%3],neon)
        }
        box(s,side*63,h*.65,28,h*1.3,29,0xb6c6d5,towers[j%5])
      }
      box(base+87,side*12.9,3.3,.2,6.6,.2,0x414e53)
      box(base+87,side*10,6.5,6,.15,.19,0x414e53)
      box(base+87,side*7,6.4,2,.78,.4,0x202d32)
      box(base+86.78,side*7-.6,6.4,.38,.38,.06,0x38ffbd,neon)
    }
    const group=new T.Group()
    for(const [mat,instances] of batches) {
      const mesh=new T.InstancedMesh(mat===leaf?leaves:cube,mat,instances.length)
      instances.forEach(([matrix,color],i)=>{
        mesh.setMatrixAt(i,matrix)
        mesh.setColorAt(i,color)
      })
      group.add(mesh)
    }
    scene.add(group)
    chunks.push(group)
  }
  return {road,lamps,update(s){
    chunks.forEach((group,i)=>{
      const gap=Math.abs((s%length+length)%length-i*160-80)
      group.visible=Math.min(gap,length-gap)<390
    })
  }}
}
