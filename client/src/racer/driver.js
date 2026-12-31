import * as T from "three/webgpu";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

// Bake the fixed pieces of each articulated part once, including the colors.
export function sculpt(low=false){
  const pieces=[];
  function add(hex,g,x=0,y=0,z=0,rx=0,ry=0,rz=0){
    const part=g.index?g.toNonIndexed():g;
    part.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x,y,z);
    const count=part.attributes.position.count;
    const rgb=new Float32Array(count*3), color=new T.Color(hex);
    for(let i=0;i<count;i++)color.toArray(rgb,i*3);
    part.setAttribute("color",new T.BufferAttribute(rgb,3));
    pieces.push(part);
  }
  function oval(c,x,y,z,w,h,d,...angles){
    add(c,new T.SphereGeometry(1,low?8:18,low?6:12).scale(w,h,d),x,y,z,...angles);
  }
  function pad(c,x,y,z,w,h,d,r=.003,...angles){
    add(c,low||!r?new T.BoxGeometry(w,h,d):new RoundedBoxGeometry(w,h,d,2,r),x,y,z,...angles);
  }
  function link(c,a,b,r,s=r){
    const p=new T.Vector3(...a),q=new T.Vector3(...b);
    const axis=q.clone().sub(p);
    const geo=new T.CylinderGeometry(s,r,axis.length(),low?6:12);
    geo.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),axis.normalize()));
    add(c,geo,...p.lerp(q,.5).toArray());
  }
  return {add,oval,pad,link,finish:()=>mergeGeometries(pieces)};
}
const graphite=0x171b23, trim=0x505762, red=0xe43f29, ice=0xf1f0e6;
const fabric=new T.MeshStandardMaterial({vertexColors:true,roughness:.82});
const shell=new T.MeshStandardMaterial({vertexColors:true,roughness:.36,metalness:.18});
const visor=new T.MeshStandardMaterial({vertexColors:true,roughness:.2,metalness:.54});
const kits=new Map();
function parts(racing,low){
  const id=Number(racing)*2+Number(low);
  if(kits.has(id))return kits.get(id);
  const seat=sculpt(low),suit=sculpt(low),head=sculpt(low),wheel=sculpt(low);
  const skin=0xc48864,jacket=racing?0x36404f:0x678196;
  seat.pad(racing?0x9e4b27:graphite,0,-.32,.19,.418,.66,.115,.05,.23);
  seat.pad(racing?0xc47a45:0x252831,0,-.027,.166,.253,.22,.109,.043);
  seat.pad(graphite,0,-.666,-.085,.426,.097,.52,.033);
  suit.oval(jacket,0,-.35,.045,.199,.285,.124,.25);
  suit.oval(jacket,0,-.207,.047,.225,.107,.12);
  suit.link(skin,[0,-.203,.03],[0,-.06,0],.076,.064);
  for(const s of [-1,1]){
    seat.oval(racing?0xaf562e:trim,s*.2,-.319,.101,.042,.263,.081,.27);
    suit.oval(graphite,s*.101,-.576,-.144,.096,.096,.276,.27);
    suit.link(graphite,[s*.1,-.49,-.37],[s*.1,-.76,-.58],.072,.05);
    if(racing){
      suit.pad(red,s*.101,-.322,-.057,.048,.399,.013,.005,.26,0,.14*s);
      suit.pad(trim,s*.114,-.27,-.076,.054,.043,.015,.003,.26);
    }
  }
  if(!racing)suit.pad(graphite,0,-.31,-.069,.046,.53,.013,.002,.25,0,.68);
  suit.pad(0xbebfc3,0,-.49,-.033,.074,.057,.028,.01);
  if(racing){
    head.oval(ice,0,.002,0,.118,.131,.133);
    head.oval(graphite,0,-.003,-.047,.119,.079,.105);
    head.oval(0x152f4a,0,.004,-.057,.117,.063,.101);
    head.oval(ice,0,-.076,-.062,.102,.046,.091);
    head.oval(0x222834,0,-.074,-.146,.056,.018,.009);
    head.oval(red,0,.065,0,.113,.012,.12);
    for(const s of [-1,1])head.oval(red,s*.116,-.004,-.02,.007,.026,.026);
  }else{
    head.oval(skin,0,0,0,.091,.117,.103);
    head.oval(skin,0,-.056,-.039,.075,.07,.064);
    head.oval(0x2c201f,0,.062,.01,.097,.071,.106);
    head.oval(0x352520,0,.002,.067,.082,.088,.05);
    head.oval(skin,0,-.015,-.102,.016,.027,.018);
    head.oval(0x733f39,0,-.062,-.099,.029,.004,.005);
    for(const s of [-1,1]){
      head.oval(skin,s*.09,-.019,.008,.015,.03,.015);
      head.oval(0x291f20,s*.035,.006,-.096,.014,.006,.006);
      head.oval(0x453130,s*.036,.022,-.095,.022,.005,.005);
    }
  }
  wheel.add(0x17191f,new T.TorusGeometry(.151,.017,low?5:12,low?20:60));
  wheel.pad(0x242833,0,0,0,.126,.092,.067,.024);
  wheel.pad(0x9097a2,0,-.089,0,.033,.117,.016,.006);
  wheel.pad(graphite,0,-.091,.01,.021,.111,.01,.003);
  wheel.pad(0xfac265,0,.152,0,.013,.036,.038,.004);
  for(const s of [-1,1]){
    wheel.pad(trim,s*.098,.006,0,.098,.05,.025,.009,0,0,s*.14);
    wheel.pad(graphite,s*.091,.006,.014,.066,.041,.01,.005,0,0,s*.14);
    if(!low){
      for(let i=0;i<3;i++)wheel.pad(i===1?red:0xc1c7ce,s*(.075+.014*i),.007,.021,.009,.012,.004,.001);
      wheel.pad(0xf7b14f,s*.012,.002,.035,.008,.033,.003,.001,0,0,-.43);
      wheel.pad(0x83919c,s*.096,.034,-.043,.036,.116,.008,.003,0,0,s*.22);
    }
  }
  const hand=sculpt(low),glove=racing?0x292e39:skin;
  hand.oval(glove,0,0,.009,.036,.053,.039);
  for(let i=-1;i<=2;i++) hand.oval(glove,.009,i*.019-.01,-.018,.029,.011,.02);
  hand.oval(glove,-.022,.02,.012,.022,.032,.02,0,0,.44);
  if(racing){
    hand.pad(0xdcd6c8,0,.014,.046,.044,.027,.006,.003);
    hand.pad(red,0,-.005,.048,.046,.006,.006,.002);
    hand.oval(0xe64a32,.006,-.036,.046,.043,.021,.04);
  }
  const arm=sculpt(low);
  arm.link(jacket,[0,0,0],[0,1,0],.063,.041);
  arm.link(racing?red:0x4a657c,[0,.83,0],[0,.92,0],.047,.046);
  arm.oval(jacket,0,0,0,.062,.17,.062);
  const kit={seat:seat.finish(),suit:suit.finish(),head:head.finish(),wheel:wheel.finish(),hand:hand.finish(),arm:arm.finish()};
  kits.set(id,kit);
  return kit;
}
const up=new T.Vector3(0,1,0);
function bone(mesh,a,b){
  mesh.position.copy(a);
  mesh.scale.y=mesh.position.distanceTo(b);
  mesh.quaternion.setFromUnitVectors(up,mesh.userData.dir.subVectors(b,a).normalize());
}
export function driver(parent,racing=true,low=false){
  const kit=parts(racing,low);
  const rig=new T.Group();
  rig.name=racing?"Racing driver":"Civilian driver";
  parent.add(rig);
  function part(g,m=fabric,owner=rig){
    const o=new T.Mesh(g,m);
    o.layers.set(1);
    o.userData.dir=new T.Vector3();
    owner.add(o);
    return o;
  }
  part(kit.seat);
  const body=part(kit.suit),head=part(kit.head,visor);
  const column=new T.Group();
  rig.add(column);
  column.position.set(0,-.37,-.43);
  column.rotation.x=-.29;
  const wheel=part(kit.wheel,shell,column);
  wheel.name="Steering wheel";
  const arms=[-1,1].map(s=>{
    const hand=part(kit.hand);
    hand.scale.x=s;
    return {s,hand,upper:part(kit.arm),lower:part(kit.arm),
      shoulder:new T.Vector3(),elbow:new T.Vector3(),wrist:new T.Vector3()};
  });
  return {rig,wheel,head,update(angle,lean,force,shift,inside){
    head.visible=!inside;
    body.visible=!inside;
    head.rotation.set(force*.07,angle*.16,lean*.12);
    head.position.set(lean*.021,-Math.abs(force)*.006,-force*.014);
    body.rotation.z=lean*.054;
    body.position.x=lean*.012;
    wheel.rotation.z=-angle;
    for(const {s,hand,upper,lower,shoulder,elbow,wrist} of arms){
      const release=s>0?shift:0;
      const p=hand.position.set(.15*s,.014,0).applyQuaternion(wheel.quaternion).applyQuaternion(column.quaternion).add(column.position);
      p.x+=(.244-p.x)*release;
      p.y+=(-.483-p.y)*release;
      p.z+=(-.221-p.z)*release;
      hand.rotation.set(-.25,0,-angle*(1-release));
      shoulder.set(.18*s+lean*.01,-.203,.049-force*.013);
      elbow.set(.227*s,-.465+(p.y+.36)*.58,-.121);
      wrist.copy(p);wrist.z+=.036;wrist.y-=.026;
      bone(upper,shoulder,elbow);
      bone(lower,elbow,wrist);
    }
  }};
}

// Reuse articulated rigs for the nearest visible seats. Traffic never incurs
// the cockpit dashboard, glass display or mirror rendering cost.
export function occupants(parent){
  const pools=[[],[]],counts=[0,0],history=new WeakMap();
  return {
    begin(){counts.fill(0);},
    put(a,car,racer,q,t){
      const k=+racer,i=counts[k]++;
      const person=pools[k][i]??=driver(parent,racer,true);
      const seatX=-car.width*.188, seatZ=Math.min(car.roof+.315,car.pillar-.205);
      const y=car.height-(car.boxy?.29:.185);
      person.rig.visible=true;
      person.rig.position.set(a.x+seatX*Math.cos(q)+seatZ*Math.sin(q),y,a.z-seatX*Math.sin(q)+seatZ*Math.cos(q));
      person.rig.rotation.y=q;
      const old=history.get(a);
      const dt=old?t-old.t:0;
      const turn=dt>0&&dt<.15?T.MathUtils.clamp((q-old.q)/dt,-1,1):0;
      const speed=a.speed??a.v;
      const force=dt>0&&dt<.15?T.MathUtils.clamp((old.speed-speed)*.08/dt,-1,1):0;
      history.set(a,{q,t,speed});
      person.update(-turn,turn,force,0,false);
    },
    end(){
      pools.forEach((pool,k)=>{for(let i=counts[k];i<pool.length;i++)pool[i].rig.visible=false;});
    }
  };
}
