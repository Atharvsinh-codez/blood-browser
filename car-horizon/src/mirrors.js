import * as T from 'three'

export function mirrors(renderer,scene,vehicle,car,road) {
  const rear=new T.PerspectiveCamera(34,3,.2,310)
  const target=new T.WebGLRenderTarget(384,128)
  const plain=road.material.clone()
  const face=new T.MeshBasicMaterial({map:target.texture,color:0x495465})
  function pane(x,y,z,w,h,rx,ry){
    const geom=new T.PlaneGeometry(w,h)
    const uv=geom.attributes.uv
    for(let i=0;i<4;i++)uv.setX(i,1-uv.getX(i))
    const mirror=new T.Mesh(geom,face)
    mirror.position.set(x,y,z)
    mirror.rotation.set(rx,ry,0,'YXZ')
    car.root.add(mirror)
  }
  pane(.041,1.333,-.358,.3,.076,-.09,-.15)
  for(const s of [-1,1])pane(s*1.048,1.018,-.501,.192,.094,0,-s*.28)
  let last=-1
  return time=>{
    if(time>=last && time-last<1/24)return
    last=time
    rear.position.copy(vehicle.position)
    rear.position.y=1.36
    rear.rotation.set(-.053,vehicle.rotation.y+Math.PI,0,'YXZ')
    const wet=road.material
    road.material=plain
    vehicle.visible=false
    renderer.setRenderTarget(target)
    renderer.render(scene,rear)
    renderer.setRenderTarget(null)
    vehicle.visible=true
    road.material=wet
  }
}
