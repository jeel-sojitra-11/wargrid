// Resolve lighting, edge contrast and glow in a single fullscreen pass.
@group(0) @binding(0) var frame:texture_2d<f32>;
@group(0) @binding(1) var linear:sampler;
@vertex fn vs(@builtin(vertex_index) id:u32)->@builtin(position) vec4f {
  return vec4f(f32(id&1u)*4.-1.,f32(id>>1u)*4.-1.,0.,1.);
}
fn sampleAt(uv:vec2f)->vec3f{return textureSampleLevel(frame,linear,uv,0).rgb;}
@fragment fn fs(@builtin(position) pixel:vec4f)->@location(0) vec4f {
  let unit=1./vec2f(textureDimensions(frame));
  let uv=pixel.xy*unit;
  let center=sampleAt(uv);
  let x=vec2f(unit.x,0.);
  let y=vec2f(0.,unit.y);
  let neighbors=(sampleAt(uv+x)+sampleAt(uv-x)+sampleAt(uv+y)+sampleAt(uv-y))*0.25;
  let detail=center-neighbors;
  let contrast=dot(abs(detail),vec3f(0.2126,0.7152,0.0722));
  let edge=smoothstep(0.015,0.115,contrast);
  var glow=vec3f(0);
  for(var i=0;i<4;i++){
    let dir=vec2f(f32(i&1)*2.-1.,f32(i>>1)*2.-1.);
    let shine=sampleAt(uv+unit*dir*vec2f(4.5,2.5));
    glow+=clamp(shine-0.76,vec3f(0),vec3f(5))*0.049;
  }
  let delta=uv-0.5;
  let sides=smoothstep(.19,.44,abs(delta.x));
  let base=max(vec3f(0),(center+detail*mix(0.16+0.26*sides,-0.53+0.29*sides,edge)+glow)*(1.06-0.52*dot(delta,delta)));
  let color=base*mix(vec3f(0.9,1.005,1.11),vec3f(1.035,1.005,0.975),smoothstep(0.025,0.38,base.g));
  let shoulder=max(color-0.38,vec3f(0));
  let film=min(color,vec3f(0.38))+shoulder*0.68/(shoulder+0.68);
  return vec4f(max(1.055*pow(film,vec3f(1./2.4))-0.055,vec3f(0)),1.);
}
