import * as T from "three";
export function atmosphere(mapId = "foundry") {
  const biome =
    mapId === "alpine" ? 1 : mapId === "blackglass" ? 2 : 0;
  const material = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: {
      day: { value: 1 },
      time: { value: 0 },
      rain: { value: 0 },
      biome: { value: biome },
    },
    vertexShader: `
 varying vec3 dir;
 void main(){
 dir=position;
 gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
 }`,
    fragmentShader: `
 varying vec3 dir;
 uniform float time,day,rain;
 uniform float biome;
 float hash(vec2 p){
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
 }
 float noise(vec2 p){
 vec2 a=floor(p),b=fract(p);
 b=b*b*(3.-2.*b);
 return mix(mix(hash(a),hash(a+vec2(1,0)),b.x),mix(hash(a+vec2(0,1)),hash(a+1.),b.x),b.y);
 }
 void main(){
 vec3 d=normalize(dir);
 float e=max(0.,d.y);
 float sun=max(dot(d,normalize(vec3(.51,.31,-.69))),0.);
 vec3 horizon=mix(vec3(.55,.77,.91),vec3(.82,.51,.33),1.-day);
 vec3 zenith=vec3(.048,.24,.49);
 if(biome>.5&&biome<1.5){horizon=mix(vec3(.64,.79,.9),vec3(.82,.64,.5),1.-day);zenith=vec3(.105,.27,.48);}
 if(biome>1.5){horizon=mix(vec3(.78,.58,.43),vec3(.87,.35,.2),1.-day);zenith=vec3(.24,.3,.39);}
 vec3 sky=mix(horizon,zenith,smoothstep(-.08,.58,e));
 vec2 uv=d.xz/(e+.035)*1.6+vec2(.014*time,0.);
 float clouds=noise(uv)*.58+noise(uv*2.63)*.25+noise(uv*6.4)*.12+noise(uv*16.)*.05;
 sky=mix(sky,mix(vec3(.42,.48,.54),vec3(1.4),clouds),smoothstep(.46,.7,clouds)*smoothstep(.01,.14,e));
 sky+=vec3(1.,.78,.53)*(.5*pow(sun,17.)+2.*pow(sun,320.)+10.*pow(sun,4600.));
 sky=mix(sky,vec3(.14,.2,.24)*(.4+clouds),rain*.82);
 sky=mix(vec3(.01,.025,.052),sky,day*day);
 gl_FragColor=vec4(sky,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  });
  const sky = new T.Mesh(new T.SphereGeometry(1560, 32, 16), material);
  sky.renderOrder = -1;
  return sky;
}
