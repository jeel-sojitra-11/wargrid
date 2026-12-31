import * as T from "three/webgpu";
import { driver, sculpt } from "./driver";
import { paint } from "./art";
import { clamp, damp, seed, rpmLimit, redline } from "./drive";

// The original closed loft has a painted cap below the Aurora's glass blister.
// Drop only its interior vertices to form a footwell inside the unchanged sill.
export function openCabin(geometry){
  const p=geometry.attributes.position;
  for(const key of ["body","glass"]){
    const [first,count]=geometry.userData.parts[key];
    for(let i=first;i<first+count;i++){
      const x=Math.abs(p.getX(i)),y=p.getY(i),z=p.getZ(i);
      if(z<-.92||z>.83||x>.68)continue;
      if(key==="body" && y>.61 && y<.79)p.setY(i,.29);
      if(key==="glass" && y<.66)p.setY(i,.31);
    }
  }
}

function cluster(){
  const map=paint(768,224,()=>{});
  map.generateMipmaps=false;
  map.minFilter=T.LinearFilter;
  map.userData.instruments=true;
  const ctx=map.image.getContext("2d");
  function refresh(reading) {
    const { speed, rpm, gear, boost } = reading;
    const prev = map.userData.reading;
    if (prev && prev.speed === speed && prev.rpm === rpm &&
        prev.gear === gear && prev.boost === boost) return;
    const ink="#e7f5ff",gold="#ffc36b";
    ctx.fillStyle="#060c14";ctx.fillRect(0,0,768,224);
    function type(text,x,y,size,col=ink){
      ctx.font="bold "+size+"px Arial";ctx.textAlign="center";ctx.fillStyle=col;ctx.fillText(text,x,y);
    }
    const segments = rpmLimit / 100;
    const pitch = 684 / segments;
    for (let i = 0; i < segments; i++) {
      const x = 42 + i * pitch;
      const lit = i < Math.round(rpm / 100);
      const hot = i * 100 >= redline;
      ctx.fillStyle = lit ? (hot ? "#ff3636" : gold) : "#2c3e53";
      ctx.fillRect(x, 37, pitch - 1.6, i % 10 === 0 ? 30 : 22);
      if (i % 10 === 0) type(i / 10, x + 3, 29, 23, hot ? "#ff6666" : ink);
    }
    type(speed,384,166,112);
    type("KM/H",384,201,25);
    type(gear,615,163,88,gold);
    type(gear === "R" ? "REVERSE" : "GEAR",615,199,23);
    type(rpm,150,135,49);
    type("RPM",150,166,22);
    ctx.fillStyle="#2a3540";ctx.fillRect(72,187,156,8);
    ctx.fillStyle="#44daff";ctx.fillRect(72,187,boost*1.56,8);
    map.userData.reading = reading;
    map.needsUpdate=true;
  }
  return {map,refresh};
}

function details(parent,x){
  const liner=sculpt(),trim=sculpt(),ink=0x161a20,alloy=0x9da4aa,rubber=0x0e1016,amber=0xe7973f;
  const add=(g,m,px=0,py=0,pz=0)=>{
    const o=new T.Mesh(g,m);o.position.set(px,py,pz);o.layers.set(1);parent.add(o);return o;
  };
  // Wrapped fascia, the top of the binnacle and recessed diffuser slots.
  trim.pad(ink,0,.593,-.664,1.39,.234,.395,.085);
  trim.pad(0x35383d,0,.685,-.661,1.386,.082,.374,.038);
  trim.pad(rubber,x,.814,-.601,.49,.172,.154,.042,-.16);
  trim.pad(alloy,x,.814,-.523,.437,.139,.017,.008,-.16);
  trim.pad(ink,x,.894,-.57,.479,.019,.158,.009,-.07);
  trim.pad(ink,.29,.605,-.442,.74,.22,.086,.043);
  trim.pad(amber,.305,.686,-.402,.721,.006,.01);
  trim.pad(alloy,.305,.664,-.402,.721,.006,.012);
  for(const dx of [-.56,.11,.49]){
    trim.pad(alloy,dx,.689,-.451,.158,.068,.033,.015);
    trim.pad(rubber,dx,.689,-.433,.149,.059,.017,.009);
    for(let k=-2;k<=2;k++)trim.pad(0x646a73,dx,.688+k*.01,-.422,.136,.003,.011,0);
    trim.pad(alloy,dx,.69,-.412,.021,.009,.015);
  }
  for(const s of [-1,1]){
    trim.pad(ink,s*.693,.536,-.07,.076,.348,1.19,.034);
    trim.pad(0x59463c,s*.656,.62,-.05,.042,.082,.71,.02);
    trim.link(alloy,[s*.625,.64,-.246],[s*.64,.57,-.054],.012);
    trim.link(ink,[s*.654,.696,-.897],[s*.564,1.12,-.209],.041,.033);
    trim.link(0x41434b,[s*.617,.7,-.897],[s*.543,1.115,-.209],.012);
    liner.link(ink,[s*.561,1.12,-.209],[s*.552,1.098,.44],.041);
    liner.pad(ink,s*.569,.866,.453,.059,.42,.097,.022,-.16);
    trim.pad(amber,s*.646,.697,-.122,.005,.007,.82);
  }
  liner.pad(ink,0,1.146,.131,1.078,.045,.66,.022);
  trim.pad(ink,0,1.126,-.193,1.115,.045,.055,.014);
  trim.pad(0x3c424d,0,1.111,-.184,1.105,.009,.038,.004);
  for(const s of [-1,1]){
    trim.link(ink,[s*.77,.783,-.764],[s*.651,.731,-.873],.032);
    trim.pad(ink,s*.692,.723,-.662,.164,.069,.47,.027,.104,s*.21);
  }
  trim.pad(ink,.016,.455,-.083,.179,.193,.687,.037,-.25);
  trim.pad(alloy,.014,.565,-.235,.153,.019,.292,.009,-.26);
  for(let i=0;i<5;i++)trim.pad(i===0?redSwitch:ink,.016,.596-i*.012,-.329+i*.046,.119,.018,.032,.007,-.26);
  trim.link(alloy,[.004,.497,-.122],[.004,.566,-.106],.016);
  trim.oval(ink,.004,.578,-.108,.042,.039,.056);
  trim.pad(0x9e4b27,.286,.716,.338,.41,.699,.079,.038,.2);
  trim.pad(0xc47a45,.286,.96,.354,.221,.188,.076,.025);
  for(const side of [-1,1]){
    trim.oval(0xaf562e,.286+side*.186,.696,.264,.055,.244,.078,.2);
    trim.link(0xf4d1a1,[.286+side*.142,.52,.242],[.286+side*.142,.91,.323],.004);
  }
  for(let j=-3;j<=3;j++)trim.pad(0xc27a4d,.286+j*.037,.713,.288,.034,.392,.026,.012,.2);
  trim.pad(rubber,0,.432,.54,1.22,.43,.14,.044);
  trim.pad(ink,.014,1.037,-.472,.249,.071,.033,.015);
  trim.link(ink,[.014,1.061,-.484],[.014,1.124,-.193],.01);
  const roof=add(liner.finish(),new T.MeshStandardMaterial({vertexColors:true,roughness:.8}));
  add(trim.finish(),new T.MeshStandardMaterial({vertexColors:true,metalness:.21,roughness:.49}));
  const weave=paint(256,256,p=>{
    const r=seed(199);
    for(let i=0;i<256;i+=4)for(let j=0;j<256;j+=4){
      const shade=36+Math.floor(r()*11)+(((i+j)%8)?8:0);
      p.fillStyle="rgb("+[shade,shade+4,shade+9]+")";p.fillRect(i,j,4,4);
      p.fillStyle="#ffffff10";p.fillRect(i,j,3,1);
    }
  });
  const strip=new T.PlaneGeometry(.66,.065);
  const uv=strip.attributes.uv;
  for(let i=0;i<4;i++)uv.setX(i,uv.getX(i)*7);
  add(strip,new T.MeshStandardMaterial({map:weave,roughness:.39}),.312,.602,-.397);
  const screen=cluster();
  const display=add(new T.PlaneGeometry(.423,.125),new T.MeshBasicMaterial({map:screen.map,fog:false}),x,.812,-.51);
  display.name="Aurora instruments";
  display.rotation.x=-.16;
  const target=new T.RenderTarget(480,128);
  const mirror=new T.MeshBasicMaterial({map:target.texture,fog:false});
  mirror.userData.rear=true;
  mirror.userData.surface=8;
  const mirrors=[];
  function glass(w,h,px,py,pz,u,span){
    const plane=new T.PlaneGeometry(w,h);
    const tex=plane.attributes.uv;
    for(let i=0;i<4;i++)tex.setX(i,u+(1-tex.getX(i))*span);
    const item=add(plane,mirror,px,py,pz);mirrors.push(item);return item;
  }
  glass(.232,.055,.014,1.037,-.454,.12,.76);
  for(const side of [-1,1]){
    glass(.19,.064,side*1.104,.947,-.535,side<0?.72:0,.28).rotation.y=-side*.46;
  }
  return {screen,target,display,mirrors,roof};
}
const redSwitch=0xc73123;

export function cockpit(shell){
  const x=-.265;
  const person=driver(shell);
  person.rig.position.set(x,1.023,.125);
  const interior=new T.Group();
  interior.name="Aurora cockpit";shell.add(interior);
  let roofOpen=false;
  let cabin,previous,gear,release=0,force=0;
  const rear=new T.PerspectiveCamera(37,3.75,.15,790);
  const eye=new T.Vector3();
  return {
    setRoofOpen(open){roofOpen=open;},
    update(c,inside,dt,gauges){
      const acceleration=previous==null||!dt?0:(previous-c.v)/dt;
      force=damp(force,clamp(acceleration/16,-1,1),8,dt);
      previous=c.v;
      if(gear!=null&&gear!==c.gear&&c.v>1)release=1;
      gear=c.gear;
      release=Math.max(0,release-dt*3.1);
      const angle=clamp(c.steer*3.6,-1.39,1.39);
      person.update(angle,clamp(c.spin,-1,1),force,Math.sin(release*Math.PI),inside);
      cabin??=details(interior,x);
      cabin.roof.visible=!roofOpen;
      cabin.display.visible=inside;
      for(const mirror of cabin.mirrors)mirror.visible=inside;
      if(inside)cabin.screen.refresh(gauges);
    },
    place(camera,c,t){
      const roll=clamp(c.spin,-1,1);
      const pulse=Math.sin(c.travel*1.85)*Math.min(1,Math.abs(c.v)/32);
      eye.set(x-roll*.022,1.028+pulse*.0016,.153-force*.024);
      shell.localToWorld(eye);
      camera.position.copy(eye);
      camera.rotation.set(-.205-force*.022+c.pitch*.65,-c.yaw-roll*.026,c.roll*.56+roll*.015,"YXZ");
      camera.fov=camera.aspect<1?88:74;
      rear.position.set(c.x-Math.sin(c.yaw)*2.64,1.17+c.height,c.z+Math.cos(c.yaw)*2.64);
      rear.rotation.set(-.05,Math.PI-c.yaw,0,"YXZ");
      rear.updateMatrixWorld();
      return rear;
    },
    reflect(renderer,scene){
      // WebGPU and WebGL render targets have opposite vertical origins.
      if(renderer.backend.isWebGPUBackend){
        cabin.target.texture.repeat.y=-1;
        cabin.target.texture.offset.y=1;
      }
      renderer.setRenderTarget(cabin.target);
      renderer.render(scene,rear);
      renderer.setRenderTarget(null);
    }
  };
}
