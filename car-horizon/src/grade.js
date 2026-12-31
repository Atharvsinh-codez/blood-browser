import * as T from 'three'
import {FullScreenQuad} from 'three/addons/postprocessing/Pass.js'

export function grade(renderer,scene,camera){
  const buffer=new T.WebGLRenderTarget(1,1,{samples:2,colorSpace:T.SRGBColorSpace})
  const size=new T.Vector2()
  const uniforms={image:{value:buffer.texture},speed:{value:0},cockpit:{value:1}}
  const quad=new FullScreenQuad(new T.ShaderMaterial({
    depthTest:false,depthWrite:false,uniforms,
    vertexShader:`varying vec2 coord;
      void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`
      uniform sampler2D image;
      uniform float speed,cockpit;
      varying vec2 coord;
      void main(){
        vec2 r=coord-vec2(.5,.65);
        float edges=dot(r,r);
        float windscreen=mix(1.,smoothstep(.46,.60,coord.y),cockpit);
        vec2 drift=r*speed*edges*.085*windscreen;
        vec3 c=texture2D(image,coord).rgb*.4;
        c+=texture2D(image,coord+drift*.33).rgb*.24;
        c+=texture2D(image,coord+drift*.66).rgb*.21;
        c+=texture2D(image,coord+drift).rgb*.15;
        float l=dot(c,vec3(.2126,.7152,.0722));
        c=mix(vec3(l),c,.87);
        c*=mix(vec3(.82,.97,1.08),vec3(.96,1.25,1.17),smoothstep(.22,.65,l));
        c*=mix(.36,1.06,windscreen);
        c=mix(c,vec3(.47,.88,.9),smoothstep(.76,1.,coord.y)*smoothstep(.17,.53,l)*.42);
        c*=1.-.82*edges;
        c=pow(max(c,vec3(0.)),vec3(1.1));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`
  }))
  return (speed,chase)=>{
    renderer.getDrawingBufferSize(size)
    buffer.setSize(size.x,size.y)
    uniforms.speed.value=Math.min(1,Math.abs(speed)/65)
    uniforms.cockpit.value=chase?0:1
    renderer.setRenderTarget(buffer)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    quad.render(renderer)
  }
}
