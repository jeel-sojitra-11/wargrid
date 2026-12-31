// Surface and texture type are constant within each draw.
diagnostic(off, derivative_uniformity);
// Shared WebGPU pipelines for the instanced city and the planar reflection.
// Keep model transforms separate so a change of paint or lighting never needs
// another shader variant. All lighting is linear until the final film pass.
struct Frame {
  vp: mat4x4f, reflected: mat4x4f, eye: vec4f, weather: vec4f, fog: vec4f, place: vec4f, water: vec4f,
}
struct Draw {
  world: mat4x4f, color: vec4f, surface: vec4f, effect: vec4f, offset: vec4f,
}
struct Instance { model: mat4x4f, tint: vec4f }
@group(0) @binding(0) var<uniform> f: Frame;
@group(0) @binding(1) var<storage,read> draws:array<Draw>;
@group(0) @binding(2) var<storage,read> instances:array<Instance>;
@group(0) @binding(3) var linear:sampler;
@group(0) @binding(4) var backdrop:texture_2d<f32>;
@group(0) @binding(5) var ripples:texture_2d<f32>;
@group(0) @binding(6) var reflection:texture_2d<f32>;
@group(0) @binding(7) var clouds:texture_2d<f32>;
@group(0) @binding(8) var surfaceSampler:sampler;
@group(1) @binding(0) var albedo:texture_2d<f32>;
struct Vertex {
  @builtin(position) clip:vec4f, @location(0) pos:vec3f, @location(1) n:vec3f,
  @location(2) uv:vec2f, @location(3) color:vec4f, @location(4) @interpolate(flat) id:u32,
}
@vertex fn vs(@location(0) pos:vec3f, @location(1) normal:vec3f, @location(2) uv:vec2f, @location(3) color:vec3f, @builtin(instance_index) index:u32)->Vertex {
  let item=instances[index];
  let id=u32(item.tint.w);
  let d=draws[id];
  let m=d.world*item.model;
  let world=m*vec4f(pos,1);
  let scales=vec3f(dot(m[0].xyz,m[0].xyz),dot(m[1].xyz,m[1].xyz),dot(m[2].xyz,m[2].xyz));
  let n=normalize((m*vec4f(normal/max(scales,vec3f(0.000001)),0)).xyz);
  var coords=uv+d.offset.xy;
  if(d.surface.x==8){coords.y=1.-coords.y;}
  if(d.surface.x==2){coords.y=(world.y-d.offset.y)/(16.5-0.5*f.place.z);}
  if(d.surface.x==3){coords=world.xz/8;}
  if(d.surface.x==4){coords=world.xz/4;}
  let rgb=d.color.rgb*item.tint.rgb*mix(vec3f(1),color,d.effect.z);
  var clip=f.vp*world;
  clip.z=(clip.z+clip.w)*0.5;
  return Vertex(clip,world.xyz,n,coords,vec4f(rgb,d.color.a),id);
}
const sun=vec3f(0.1155,0.26191,-0.95814);
const warm=vec3f(1,0.59,0.27);
fn panorama(dir:vec3f)->vec2f {
  return vec2f(atan2(dir.x,-dir.z)*0.159155+0.45,asin(clamp(dir.y,-1.,1.))*0.5+0.427);
}
fn sky(dir:vec3f,rain:f32)->vec3f{
  let uv=panorama(dir);
  let c=textureSampleLevel(clouds,linear,vec2f(uv.x+f.weather.x*0.00055,(uv.y-0.452)*1.316),0);
  let storm=mix(vec3f(0.32,0.38,0.49),vec3f(0.037,0.065,0.11),clamp(c.g*0.75+c.r*0.3,0.,1.));
  let twilight=mix(vec3f(0.95,0.72,0.74),vec3f(0.085,0.12,0.31),smoothstep(0.035,0.32,dir.y));
  if(f.place.z>0.5) {
    let u=1.-abs(fract(uv.x-0.45+f.place.x*0.5)*2.-1.);
    let v=(uv.y-0.427)*1.909859+f.place.y;
    let shore=textureSampleLevel(albedo,linear,clamp(vec2f(u,v),vec2f(0.001),vec2f(0.999)),0).rgb;
    let overcast=rain*smoothstep(f.place.y+0.015,f.place.y+0.34,v);
    let distant=mix(shore*1.36*(1.-rain*0.50),storm,overcast);
    return mix(f.fog.rgb,distant*twilight,0.59+0.41*smoothstep(0.,0.22,abs(dir.y)));
  }
  let sunset=textureSampleLevel(albedo,linear,vec2f(uv.x,clamp(uv.y,0.001,0.999)),0).rgb;
  let base=mix(sunset*1.16,storm,rain*0.96)*twilight;
  let cosine=max(dot(dir,sun),0.);
  let disk=9*smoothstep(0.99984,0.99989,cosine)+.62*pow(cosine,3600)+0.08*pow(cosine,62);
  let haze=mix(vec3f(0.62,0.46,0.38),vec3f(0.23,0.29,0.36),rain);
  return mix(haze,base,smoothstep(-0.02,0.064,dir.y))+warm*disk*pow(1-rain,3);
}
// Dry aggregate gets diffuse illumination only. Rain darkens the binder.
fn asphalt(p:vec2f,scale:f32)->vec3f {
  let local=(fract(p/112.+0.5)-0.5)*112.;
  let roadUV=p-local*(1.-1./scale)*(1.-smoothstep(vec2f(16.),vec2f(54.),abs(local)));
  let tile=textureSample(albedo,surfaceSampler,roadUV*vec2f(1.,-1.)/112.+0.5).rgb;
  let grit=textureSample(ripples,linear,p*0.093).rg-0.5;
  let wear=textureSample(ripples,linear,p*0.0025).b-0.5;
  let lane=abs(local)/scale;
  let edge=min(lane.x,lane.y);
  let grain=1.+grit.x*0.57+grit.y*0.33+wear*0.095;
  let occlusion=1.-0.35*smoothstep(7.9,10.5,edge);
  let light=mix(vec3f(1.06,1.,0.99),vec3f(0.82,0.86,0.97),smoothstep(4.,10.,edge));
  return tile*light*grain*occlusion*(1.-0.24*f.weather.y);
}
fn waterColor(p:vec2f,dir:vec3f,screen:vec4f)->vec3f {
  let uv=screen.xy/max(0.001,screen.w)*vec2f(0.5,-0.5)+0.5;
  let edge=pow(clamp(1.+dir.y,0.,1.),3.);
  let margin=abs(uv-0.5);
  let coverage=1.-smoothstep(0.455,0.50,max(margin.x,margin.y));
  let waves=textureSample(ripples,linear,p*vec2f(0.0018,0.009)+f.weather.x*0.00028).rg-0.5;
  let light=textureSampleLevel(reflection,linear,clamp(uv+waves*vec2f(0.018,0.106),vec2f(0.001),vec2f(0.999)),0).rgb;
  return mix(mix(vec3f(0.009,0.071,0.091),f.water.rgb,f.place.z),light,(edge*0.54+0.34)*coverage);
}

@fragment fn fs(v:Vertex,@builtin(front_facing) front:bool)->@location(0) vec4f {
  let d=draws[v.id];
  let kind=d.surface.x;
  let delta=v.pos-f.eye.xyz;
  let dist=length(delta);
  let dir=delta/max(dist,0.001);
  let rain=f.weather.y;
  if(kind==5){return vec4f(sky(dir,rain),1);}
  var rgb=v.color.rgb;
  var alpha=v.color.a;
  if(kind==6){
    rgb=asphalt(v.pos.xz,d.offset.x);
  }else if(kind==7){
    rgb=waterColor(v.pos.xz,dir,f.reflected*vec4f(v.pos,1));
  }else{
    if(d.offset.z>0){
      let tex=textureSample(albedo,surfaceSampler,v.uv);
      rgb*=tex.rgb;
      alpha*=tex.a;
      if(alpha<d.effect.x){discard;}
    }
    if(kind>0 && kind!=8){
      let n=normalize(v.n)*select(1.,-1.,d.offset.w>0 && !front);
      let ndl=max(dot(n,sun),0.);
      let fill=mix(vec3f(0.16,0.12,0.15),vec3f(0.34,0.41,0.54),n.y*0.5+0.5);
      let radiance=fill*(1.-rain*0.37)+ndl*warm*(1.15-rain)+max(dot(n,vec3f(0.74,0.37,0.55)),0.)*vec3f(0.1,0.15,0.21);
      let metal=d.surface.y;
      let rough=d.surface.z;
      let base=rgb;
      rgb=base*(radiance*(1.-0.74*metal)+d.effect.y);
      if(d.surface.w>0.){
        let r=reflect(dir,n);
        let envUV=vec2f(atan2(r.z,r.x)*0.159155,asin(clamp(r.y,-1.,1.))*0.31831)+0.5;
        let env=textureSampleLevel(backdrop,linear,envUV,rough*6).rgb;
        let f0=mix(vec3f(0.045),base,metal);
        let fresnel=f0+(1.-f0)*pow(clamp(1.+dot(dir,n),0.,1.),5.);
        let gloss=1.-rough;
        let spec=pow(max(0.,dot(r,sun)),min(750.,2./max(0.002,rough*rough*rough*rough)));
        let highlight=warm*spec*smoothstep(0.,0.10,ndl)*gloss*gloss;
        if(kind==9){
          // Clear lacquer over the metallic paint. Keep a neutral specular
          // layer on tinted paint and conserve energy at grazing angles.
          let coat=0.04+0.76*pow(1.-clamp(dot(-dir,n),0.,1.),5.);
          let clear=textureSampleLevel(backdrop,linear,envUV,1.75).rgb;
          let glint=pow(max(0.,dot(r,sun)),1600.)*smoothstep(0.,0.18,ndl);
          let pearl=base*vec3f(.058,.078,.112)*smoothstep(-.5,.6,n.y);
          let under=rgb+pearl+env*fresnel*d.surface.w+highlight*fresnel*2.4;
          rgb=mix(under,clear*1.12+warm*glint*27.,coat)*(1.-rain*0.34);
          rgb*=0.57+0.43*smoothstep(.09,.64,v.pos.y);
        }else{
          rgb+=(env*(fresnel+0.035)*(1.25-rough*0.78)*d.surface.w+highlight*(fresnel+0.10)*5.)*(1.-rain*0.55);
        }
      }
      if(kind==2){
        // Warm interiors behind cooler glass with deep reveals near street level.
        let cell=floor(v.uv*vec2f(6.,5.-f.place.z));
        let blinds=fract(sin(dot(cell,vec2f(27.14,61.5)))*126.74);
        let room=smoothstep(0.18,0.72,base.g)*(0.54+0.84*blinds);
        rgb=(rgb+base*room*vec3f(0.86,0.72,0.57))*mix(0.65,1.,smoothstep(4.,16.,v.pos.y));
      }

      if(kind==4){
        // The curb catches more skylight than the walkway under the awnings.
        let block=abs(fract(v.pos.xz/112.+0.5)-0.5)*112.;
        let recess=smoothstep(10.,15.8,min(block.x,block.y));
        rgb*=1.-0.57*recess;
      }
    }
  }
  let haze=1.-exp(-dist*dist*f.fog.w*f.fog.w);
  rgb=mix(rgb,f.fog.rgb,haze*d.effect.w);
  return vec4f(rgb,alpha);
}
