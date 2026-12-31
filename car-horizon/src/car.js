import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const V = (x,y,z) => new T.Vector3(x,y,z)
const black = 0x090a0d, hide = 0x20232b, trim = 0x454a53, silver = 0xb7bfc4, red = 0xb90920

export function createCar() {
  const root = new T.Group(), wheels = []
  const group = (x,y,z,parent=root) => {
    const g = new T.Group()
    g.position.set(x,y,z)
    parent.add(g)
    return g
  }
  const wheel = group(-.34,.906,-.42)
  wheel.rotation.x = -.32
  const pivot = group(-.31,.993,-1.105)
  pivot.rotation.x = .85
  const wiper = group(0,0,0,pivot)
  const matte = new T.MeshStandardMaterial({ vertexColors:true, roughness:.68, side:T.DoubleSide })
  const paint = new T.MeshStandardMaterial({ vertexColors:true, roughness:.21, metalness:.32, side:T.DoubleSide })
  const light = new T.MeshBasicMaterial({ vertexColors:true, toneMapped:false })
  const batches = new Map()
  let target = root
  function part(geo,color,mat = color === red || color === silver ? paint : matte) {
    if (geo.index) geo = geo.toNonIndexed()
    geo.deleteAttribute('uv')
    const colors = new Float32Array(geo.attributes.position.count*3)
    const c = new T.Color(color)
    for (let i=0;i<colors.length;i+=3) c.toArray(colors,i)
    geo.setAttribute('color',new T.BufferAttribute(colors,3))
    if (!batches.has(target)) batches.set(target,new Map())
    const batch = batches.get(target)
    if (!batch.has(mat)) batch.set(mat,[])
    batch.get(mat).push(geo)
  }
  function box(c,x,y,z,w,h,d,r=0,rx=0,ry=0,rz=0,mat) {
    const g = r ? new RoundedBoxGeometry(w,h,d,2,r) : new T.BoxGeometry(w,h,d)
    part(g.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x,y,z),c,mat)
  }
  function tube(c,r,points,mat) {
    const curve = new T.CatmullRomCurve3(points.map(p=>V(...p)))
    part(new T.TubeGeometry(curve,points.length*4,r,10),c,mat)
  }
  function disk(c,x,y,z,r,d,rx=0) {
    part(new T.CylinderGeometry(r,r,d,40).rotateZ(Math.PI/2).rotateY(rx).translate(x,y,z),c)
  }
  function skin(c,rows) {
    const p = []
    for (let i=1;i<rows.length;i++) {
      const a=rows[i-1], b=rows[i]
      for (let j=1;j<a.length;j++) p.push(...a[j-1],...b[j-1],...b[j],...a[j-1],...b[j],...a[j])
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.computeVertexNormals()
    part(g,c)
  }

  const sections = [
    [-2.28,.76,.45,.47],[-2.1,.94,.56,.62],[-1.72,1,.68,.84],
    [-1.55,1,.73,.962],[-1.36,1,.79,.984],[-1.18,.978,.84,.981],[-1.05,.96,.91,.97],[-.76,.94,.92,.91],
    [.2,.95,.88,.89],[.82,1.02,.93,.99],[1.38,1.04,.98,1.02],
    [1.9,1,.94,.96],[2.18,.94,.9,.91]
  ]
  for (const s of [-1,1]) {
    skin(red,sections.map(([z,w,y,f])=>{
      const arch = Math.min(Math.abs(z+1.36),Math.abs(z-1.38))
      const low = arch<.55 ? f-.045 : .17
      return [[s*.64,y-.05,z],[s*w*.78,f,z],[s*w*.95,f-.018,z],[s*w,f-.045,z],[s*w,low,z]]
    }))
    for (const range of [sections.slice(0,7),sections.slice(9)]) {
      skin(red,range.map(([z,w,y])=>[[0,y,z],[s*.45,y-.014,z],[s*.64,y-.05,z]]))
    }
    box(black,s*.88,.16,0,.19,.105,1.93,.035)
    box(red,s*.96,.215,0,.052,.06,1.86,.02)
    box(black,s*.954,.55,.63,.065,.48,.4,.03,.28)
    box(black,s*.77,.711,-1.925,.34,.052,.43,.025,-.51,s*.09)
    for (let j=0;j<3;j++) box(0xd5faff,s*(.68+.075*j),.735,-1.94,.026,.02,.32,0,-.51,s*.09,0,light)
    for(const z of [-1.36,1.38]) {
      const arc=Array.from({length:21},(_,i)=>Math.PI*(i/16-.125))
      skin(red,arc.map(t=>{
        const dz=.416*Math.cos(t)
        return [[s*1.039,.37+.416*Math.sin(t),z+dz],[s*.969,z<0?.81:.952,z+dz]]
      }))
      tube(red,.023,arc.map(t=>[s*1.039,.37+.416*Math.sin(t),z+.416*Math.cos(t)]))
    }
    box(red,s*.8,.39,-2.11,.23,.38,.28,.1)
    tube(red,.042,[[s*.85,.9,-1.08],[s*.73,1.31,-.4],[s*.62,1.46,-.15],[s*.64,1.43,.56],[s*.86,.96,1.38]])
    tube(black,.065,[[s*.79,.89,-.99],[s*.7,1.28,-.42],[s*.59,1.42,-.18],[s*.61,1.4,.5],[s*.76,.91,.96]])
    skin(black,[[[s*.81,.88,-1],[s*.81,1.04,-.54]],[[s*.71,1.29,-.42],[s*.74,1.34,-.21]],[[s*.59,1.42,-.18],[s*.72,1.42,.02]]])
    box(hide,s*.814,.66,.02,.18,.47,1.84,.075)
    box(black,s*.764,.896,.077,.178,.147,1.55,.046)
    tube(hide,.052,[[s*.795,.93,-1.02],[s*.789,.949,-.6],[s*.781,.957,-.25],[s*.74,.955,.16]])
    tube(trim,.014,[[s*.73,.87,-.89],[s*.72,.89,-.48],[s*.74,.81,.1],[s*.75,.78,.62]])
    tube(black,.028,[[s*.83,.9,-.61],[s*1.06,.99,-.59]])
    box(red,s*1.075,1.018,-.59,.253,.14,.15,.067,0,-s*.28)
    box(0x495563,s*1.053,1.018,-.516,.21,.108,.025,.012,0,-s*.28,0,paint)
    box(black,s*.36,.78,.49,.53,.98,.19,.09,.15)
    box(hide,s*.36,1.18,.524,.34,.34,.21,.08,.15)
    box(black,s*.44,.78,2.182,.89,.18,.05,.024)
    for(let j=0;j<2;j++) box(0xff1836,s*.48,.755+.058*j,2.21,.78,.019,.015,0,0,0,s*.055,light)
    disk(silver,s*.51,.37,2.19,.107,.15,Math.PI/2)
    disk(black,s*.51,.37,2.27,.086,.01,Math.PI/2)
    box(black,s*.58,1.016,1.98,.045,.23,.1,0,-.3)
  }
  box(black,0,.36,0,1.47,.5,4.38,.12)
  box(black,0,.295,-2.21,1.71,.27,.19,.065)
  box(black,0,.155,-2.23,1.91,.055,.31,.023)
  box(red,0,.467,-2.21,1.58,.095,.18,.045)
  box(red,0,.595,2.115,1.897,.6,.16,.074)
  box(black,0,.327,2.14,1.66,.265,.173,.07)
  for(let i=-3;i<=3;i++) box(black,i*.117,.239,2.19,.022,.186,.24)
  for(let i=0;i<6;i++) box(black,0,1.012-.013*i,1.36+i*.11,1.17,.025,.096,0,.15)
  box(black,0,1.125,2,1.95,.052,.25,.023,.09)
  box(red,0,1.467,.186,1.34,.083,.88,.04)
  box(black,0,1.418,.154,1.35,.08,.95,.039)
  box(black,0,1.085,.8,1.53,.54,.115,.055,.32)
  box(0x16202a,0,1.194,.956,1.29,.052,1.04,.022,.48,0,0,paint)
  for(const s of [-1,1])box(red,s*.643,1.203,.971,.096,.074,1.06,.031,.48)

  box(black,0,1.37,-.435,.042,.19,.04,.012,.4)
  box(black,.05,1.328,-.409,.355,.127,.09,.028,-.09,-.15)
  box(0x303944,.043,1.332,-.368,.309,.083,.013,.006,-.09,-.15,0,paint)
  box(black,0,.797,-.813,1.66,.36,.628,.117)
  box(black,-.31,.977,-1.104,.105,.063,.103,.022)
  skin(hide,[-.83,-.71,-.61,-.51,-.34,-.17,-.08,.09,.26,.64,.81].map(x=>{
    const rise = .084*Math.exp(-(((x+.34)/.24)**2))
    const inset= x>=-.61 && x<=-.08 ? .15 : 0
    return [[x,.964,-1.14],[x,.991+rise*.25,-.9],[x,.985+rise,-.68],[x,.944+rise,-.56-inset*.55],[x,.826,-.476-inset]]
  }))
  for (const x of [-.706,.166,.594]) {
    box(black,x,.97,-.657,.158,.024,.128,.011,.25)
    for(let j=0;j<5;j++) box(trim,x,.972+j*.005,-.612-j*.02,.144,.009,.007)
  }
  tube(trim,.005,[[-.798,.976,-.581],[-.59,.99,-.6],[-.34,1.064,-.634],[-.105,.99,-.603],[.17,.945,-.565],[.73,.934,-.553]])
  box(black,-.34,.968,-.547,.393,.183,.109,.028,-.27)
  box(trim,-.34,.98,-.489,.358,.154,.013,.006,-.27)
  box(black,.014,.706,-.385,.251,.43,.217,.05,-.49,-.27)
  box(hide,.014,.735,-.295,.221,.328,.047,.021,-.49,-.27)
  function display(x,y,z,w,h,rx,ry,width,height) {
    const canvas = document.createElement('canvas')
    canvas.width=width
    canvas.height=height
    const map = new T.CanvasTexture(canvas)
    map.colorSpace=T.SRGBColorSpace
    map.generateMipmaps=false
    map.minFilter=T.LinearFilter
    const mesh = new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}))
    mesh.position.set(x,y,z)
    mesh.rotation.set(rx,ry,0,'YXZ')
    root.add(mesh)
    return [canvas.getContext('2d'),map]
  }
  const [a,main] = display(-.34,.983,-.477,.346,.143,-.27,0,720,300)
  const [b,aux] = display(-.006,.797,-.266,.179,.27,-.49,-.27,360,540)
  function label(ctx,t,x,y,size,color='#f4fdff') {
    ctx.fillStyle=color
    ctx.font=`italic bold ${size}px Arial,sans-serif`
    ctx.fillText(t,x,y)
  }
  const sky = a.createLinearGradient(0,0,0,300)
  sky.addColorStop(0,'#0d213a')
  sky.addColorStop(.35,'#183853')
  sky.addColorStop(.63,'#04080f')
  sky.addColorStop(1,'#000203')
  let last
  function updateDash(speedKmh,rpm,gear) {
    const speed=Math.round(Math.abs(speedKmh)), rev=Math.min(80,Math.round(rpm/100))
    const key=`${speed}:${rev}:${gear}`
    if(key===last) return
    last=key
    a.fillStyle=sky
    a.fillRect(0,0,720,300)
    for(let i=0;i<80;i++) {
      const y=81+Math.max(0,17-i)**2*.42
      a.fillStyle=i<rev ? i>64?'#ff3146':'#98faff' : '#354e60'
      a.fillRect(24+8.22*i,y,7.5,22)
      if (i%10===0) label(a,i/10,24+8.22*i,y-12,23,i>=70?'#ff4051':'#deefff')
    }
    label(a,speed,151,196,76)
    label(a,'KM/H',286,195,20,'#8cb6d2')
    label(a,gear,490,205,96)
    label(a,'SPORT',592,151,21,'#fd5262')
    label(a,'ESC ON',592,185,18,'#9dd9ff')
    label(a,'OIL   94°C           WATER   87°C            BOOST   '+(rev/52).toFixed(1)+' BAR',75,265,19,'#a0bdd3')
    b.fillStyle='#06070b'
    b.fillRect(0,0,360,540)
    for(let j=0;j<37;j++){
      b.fillStyle=j<rev*.46?'#ff3446':'#532735'
      b.fillRect(17+j*9,28+.0017*(j*9-162)**2,7,21)
    }
    label(b,speed,47,151,75)
    label(b,gear,257,151,75)
    label(b,'KM/H                    GEAR',58,188,19,'#98a4ba')
    for(let j=0;j<16;j++){
      const x=49+(j%4)*86,y=254+65*Math.floor(j/4)
      b.strokeStyle=j===7?'#ff1830':'#777e8b'
      b.lineWidth=3
      b.beginPath()
      b.arc(x,y,22,0,Math.PI*2)
      b.stroke()
      label(b,['+','−','M','R','P','A','S','!','1','2','3','4','L','H','N','D'][j],x-8,y+7,22)
    }
    main.needsUpdate=aux.needsUpdate=true
  }
  updateDash(0,900,'N')

  target=wheel
  part(new T.TorusGeometry(.183,.021,14,72),black)
  part(new T.TorusGeometry(.183,.022,12,6,.102).rotateZ(1.52),red)
  box(hide,0,-.009,.006,.163,.119,.073,.036)
  for (const s of [-1,1]) {
    box(black,s*.126,.006,0,.107,.065,.042,.018,0,0,s*.13)
    box(trim,s*.124,-.024,.019,.103,.009,.013,.004,0,0,s*.13)
    box(hide,s*.171,.021,.003,.043,.092,.048,.02,0,0,s*.19)
    box(silver,s*.132,.049,-.039,.034,.132,.01,.004,0,0,s*.24)
    box(trim,s*.039,-.103,0,.022,.144,.029,.009,0,0,s*.29)
    for(let j=0;j<3;j++) box(j===0?red:trim,s*(.092+j*.021),.012,.024,.015,.019,.009,.004)
    box(silver,s*.01,.002,.045,.008,.041,.003,0,0,0,-s*.48)
  }
  target=wiper
  tube(black,.014,[[-.04,0,0],[.11,-.026,0],[.22,.025,0],[.35,.07,0]])
  tube(black,.008,[[.04,0,0],[.14,.012,0],[.28,.06,0],[.4,.07,0]])
  box(black,.394,.07,0,.585,.021,.02,.007)
  box(black,.367,.071,.006,.11,.044,.041,.009)
  for (const z of [-1.36,1.38]) for (const s of [-1,1]) {
    target=group(s*.888,.37,z)
    target.rotation.order='YXZ'
    wheels.push(target)
    disk(black,0,0,0,.367,.284)
    disk(trim,s*.145,0,0,.278,.012)
    disk(black,s*.153,0,0,.26,.011)
    disk(trim,s*.16,0,0,.202,.011)
    for(let i=0;i<10;i++) {
      const t=i*Math.PI/5
      box(hide,s*.176,.147*Math.cos(t),.147*Math.sin(t),.025,.234,.037,0,t+.15)
    }
    disk(red,s*.19,0,0,.059,.021)
  }
  for(const [obj,batch] of batches) for (const [mat,geos] of batch) {
    obj.add(new T.Mesh(mergeGeometries(geos),mat))
  }
  return {root,wheel,wheels,wiper,updateDash}
}
