import * as T from "three";
// A half-resolution velocity buffer for moving car parts. Reconstruct the
// camera component independently from the opaque scene depth.
export function motionPass() {
  const target = new T.WebGLRenderTarget(1, 1, {
    type: T.HalfFloatType,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
  });
  const history = new WeakMap(),
    old = new T.Matrix4(),
    current = new T.Matrix4(),
    priorCamera = new T.Matrix4(),
    inverse = new T.Matrix4();
  let primed = false;
  const velocity = new T.ShaderMaterial({
    uniforms: { old: { value: old } },
    vertexShader: `uniform mat4 old;varying vec4 a,b;
 void main(){a=projectionMatrix*modelViewMatrix*vec4(position,1.);b=old*vec4(position,1.);gl_Position=a;}`,
    fragmentShader: `varying vec4 a,b;
 void main(){gl_FragColor=vec4(clamp((a.xy/a.w-b.xy/max(b.w,.001))*.5,-.07,.07),gl_FragCoord.z,1.);}`,
  });
  velocity.onBeforeRender = (gl, scene, camera, geometry, obj) => {
    let last = history.get(obj);
    if (!last) {
      last = new T.Matrix4().multiplyMatrices(current, obj.matrixWorld);
      history.set(obj, last);
    }
    old.copy(last);
    last.multiplyMatrices(current, obj.matrixWorld);
    velocity.uniformsNeedUpdate = true;
  };
  const clear = new T.Color();
  return {
    uniforms: {
      flow: { value: target.texture },
      prior: { value: priorCamera },
      inverseVP: { value: inverse },
    },
    render(gl, scene, camera, w, h, objects) {
      current.multiplyMatrices(
        camera.projectionMatrix,
        camera.matrixWorldInverse,
      );
      inverse.copy(current).invert();
      if (!primed) {
        priorCamera.copy(current);
        primed = true;
      }
      if (!objects) return;
      target.setSize(Math.ceil(w * 0.5), Math.ceil(h * 0.5));
      const mask = camera.layers.mask,
        bg = scene.background,
        alpha = gl.getClearAlpha(),
        shadow = gl.shadowMap.autoUpdate;
      gl.getClearColor(clear);
      gl.setClearColor(0, 0);
      gl.shadowMap.autoUpdate = false;
      scene.background = null;
      scene.overrideMaterial = velocity;
      camera.layers.set(2);
      gl.setRenderTarget(target);
      gl.render(scene, camera);
      camera.layers.mask = mask;
      scene.overrideMaterial = null;
      scene.background = bg;
      gl.shadowMap.autoUpdate = shadow;
      gl.setClearColor(clear, alpha);
    },
    complete() {
      priorCamera.copy(current);
    },
    dispose() {
      target.dispose();
      velocity.dispose();
    },
  };
}
export const cinematic = `
varying vec2 st;
uniform sampler2D frame,zBuffer,flow;
uniform mat4 prior,inverseVP;
uniform float speed,vignette,time,shutter,haze;
uniform vec3 sunSpot,heatSpot;
uniform bool objects;
vec3 reconstruct(vec2 uv,float depth){
 vec4 world=inverseVP*vec4(uv*2.-1.,depth*2.-1.,1.);
 return world.xyz/world.w;
}
void main(){
 vec2 offset=st-.5;
 float z=texture2D(zBuffer,st).x;
 vec2 uv=st;
 float lens=max(0.,1.-length((st-heatSpot.xy)*vec2(1.4,1.))/.18);
 float heat=heatSpot.z*lens*lens+haze*(1.-smoothstep(.03,.32,abs(st.y-.47)))*.23;
 uv+=heat*.002*vec2(sin(st.y*253.+time*11.),cos(st.x*107.+time*7.));
 vec3 c=texture2D(frame,uv).rgb;
 if(shutter>0.){
 vec4 prev=prior*vec4(reconstruct(st,z),1.);
 vec2 v=clamp(st-(prev.xy/max(prev.w,.01)*.5+.5),-.043,.043);
 if(objects){
 vec4 moving=texture2D(flow,st);
 if(moving.w>.5&&moving.z<z+.0009)v=moving.xy;
 }
 vec2 travel=v*shutter+offset*speed;
 for(int i=1;i<=6;i++)c=mix(c,texture2D(frame,uv-travel*(float(i)/6.)).rgb,.16);
 }
 vec3 glow=vec3(0.);
 for(int i=0;i<8;i++){
 float a=float(i)*.785398;
 vec2 delta=vec2(cos(a),sin(a))*.005;
 glow+=max(vec3(0.),texture2D(frame,uv+delta).rgb-1.);
 glow+=max(vec3(0.),texture2D(frame,uv+delta*2.9).rgb-1.);
 }
 c+=glow*.018;
 #ifdef SHAFTS
 if(sunSpot.z>0.){
 vec2 beam=sunSpot.xy-st;
 float scatter=0.;
 for(int i=0;i<14;i++){
 vec2 dir=st+beam*(float(i)/16.);
 scatter+=smoothstep(.99955,.99996,texture2D(zBuffer,dir).x);
 }
 c+=vec3(1.,.76,.47)*scatter*.012*sunSpot.z*exp(-dot(beam,beam)*4.);
 }
 #endif
 c*=1.08-dot(offset,offset)*vignette;
 float luminance=dot(c,vec3(.2126,.7152,.0722));
 c+=(vec3(.012,.006,-.006)-vec3(.008,.004,-.002)*(1.-smoothstep(.12,.78,luminance)));
 c=(c-.5)*1.035+.5;
 #ifdef FILM_GRAIN
 float grain=fract(sin(dot(gl_FragCoord.xy+time*37.,vec2(12.9898,78.233)))*43758.5453)-.5;
 c+=grain*.012;
 #endif
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
}`;
