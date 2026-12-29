import * as T from "three";
// Integrate density through the local volume of each instanced smoke puff.
export function plume() {
  return new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { clock: { value: 0 } },
    vertexShader: `
 varying vec3 eye;varying vec3 entry;varying vec3 tint;
 void main(){
 mat4 model=modelViewMatrix*instanceMatrix;
 entry=position;
 eye=(inverse(model)*vec4(0.,0.,0.,1.)).xyz;
 tint=instanceColor;
 gl_Position=projectionMatrix*model*vec4(entry,1.);
 }`,
    fragmentShader: `
 varying vec3 eye;varying vec3 entry;varying vec3 tint;uniform float clock;
 float hash(vec3 p){p=fract(p*.1031);p+=dot(p,p.yzx+33.33);return fract((p.x+p.y)*p.z);}
 float noise(vec3 p){
 vec3 a=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 vec2 u=vec2(mix(hash(a),hash(a+vec3(1,0,0)),f.x),mix(hash(a+vec3(0,1,0)),hash(a+vec3(1,1,0)),f.x));
 a.z+=1.;
 vec2 v=vec2(mix(hash(a),hash(a+vec3(1,0,0)),f.x),mix(hash(a+vec3(0,1,0)),hash(a+vec3(1,1,0)),f.x));
 vec2 m=mix(u,v,f.z);
 return mix(m.x,m.y,f.y);
 }
 void main(){
 vec3 d=normalize(entry-eye);float transmit=1.;vec3 scattering=vec3(0.);
 for(int i=0;i<9;i++){
 vec3 p=entry+d*(.12+.235*float(i));
 float density=max(0.,1.-dot(p,p))*noise(p*3.-vec3(.21,.64,0.)*clock);
 float absorb=1.-exp(-density*.42);
 scattering+=transmit*absorb*tint*(1.+.52*p.y);transmit*=1.-absorb;
 }
 gl_FragColor=vec4(scattering/max(.001,1.-transmit),1.-transmit);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
}
