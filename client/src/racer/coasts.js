import * as T from "three/webgpu";
import { seed, blockSeed, districtType } from "./drive";
import { box, quad, flare, shadow, cullBatches } from "./mesh";
import { streamedBlocks } from "./blocks";
import { region, night } from "./locations";


const italy=region.id==="como", gulf=region.id==="doha", tropic=region.id==="singapore";
const white=0xffffff, steel=0x727a84;
const stone=new T.MeshStandardMaterial({roughness:0.77});
const satin=new T.MeshStandardMaterial({roughness:0.3,metalness:0.5});
const lights=new T.Color(night?0xffdfaa:0xffefca).multiplyScalar(night?3.6:1.5);
const blue=new T.Color(0x9ddcff).multiplyScalar(3);
const textured=(g,x,y)=>{
  const uv=g.attributes.uv;
  for(let i=0;i<uv.count;i++) uv.setXY(i,x*uv.getX(i),y*uv.getY(i));
  return g;
};
const arcade=textured(new T.BoxGeometry(),3,1);
const hotel=textured(new T.BoxGeometry(),2,1);

const trim=new T.CylinderGeometry(1,1,1,32);
const shrub=new T.IcosahedronGeometry(1,1);
const roof=new T.CylinderGeometry(0.12,1,1,4).rotateY(Math.PI/4);
const hull=new T.CylinderGeometry(1,.68,1,18);

const axis=Math.PI/2;
function screenWall(b,mat,x,y,z,w,h,d,angle=0){
  b.add(mat.emissiveMap?arcade:hotel,mat,white,x,y,z,w,h,d,angle);
}
function block(b,col,x,y,z,w,h,d,a=0){
  b.add(box,stone,col,x,y,z,w,h,d,a);
}

// Continuous curved glass strips and balcony edges use the same section
// function so they stay concentric even on the twisting hotel elevations.
function profile(form,t){
  if(form===0)return [1-.17*t,.36*Math.sin(3*t),.19*t];
  if(form===1)return [.64+.42*Math.sin(t*2.86),-.42*t,t*.74];
  return [.96-.22*Math.sin(t*3.14),.19*Math.sin(5*t),t*1.7];
}
function curved(form){
  const g=new T.CylinderGeometry(1,1,1,28,22);
  const p=g.attributes.position;
  for(let i=0;i<p.count;i++){
    const [r,s,a]=profile(form,p.getY(i)+.5);
    const x=p.getX(i),z=p.getZ(i);
    p.setX(i,s+r*(x*Math.cos(a)+z*.72*Math.sin(a)));
    p.setZ(i,r*(z*.72*Math.cos(a)-x*Math.sin(a)));
  }
  g.computeVertexNormals();
  return textured(g,5,1);
}
const spires=[0,1,2].map(curved);
for(const shape of [hotel,trim,...spires,roof,hull])shape.userData.cullScale=1.55;
function tower(b,r,walls,x,z,H,form){
  const radius=8+r()*4;
  const floors=Math.round(H/4);
  const base=5.1;
  const glass=walls[night?3:0];
  const line=night?0x777d9e:gulf?0xffe6be:0xecf0ed;
  const accent=night?blue:lights;
  if(form<3){
    b.add(spires[form],glass,white,x,base+H*.5,z,radius,H,radius);
    for(let i=1;i<=floors;i+=gulf?2:1){
      const t=i/floors;
      const [f,q,a]=profile(form,t);
      const size=radius*f+.28;
      b.add(trim,stone,line,x+radius*q,base+t*H,z,size,.19,size*.72,a);
    }
    const [f,q,a]=profile(form,1);
    b.add(trim,satin,steel,x+q*radius,base+H+.75,z,radius*f*.94,1.5,radius*f*.66,a);
    b.add(trim,stone,line,x+q*radius,base+H+1.55,z,radius*f,.21,radius*f*.72,a);
    if(gulf||night)b.beam(accent,[x+q*radius,base+H+1.6,z],[x+q*radius,base+H+9,z],.105);
  }else{
    const w=radius*1.86;
    screenWall(b,night?glass:walls[form===4?1:0],x,base+H/2,z,w,H,w);
    for(const side of [-1,1]){
      block(b,line,x+w*.52*side,base+H/2,z,.42,H+1,w+.2);
      b.cube(accent,x+w*.49*side,base+H/2,z+w*.53,.087,H,.12);
    }
    const step=form===4?1:4;
    for(let f=1;f<=floors;f+=step){
      block(b,line,x,base+f*H/floors,z,w+1,.23,w+1);
      if(form===4) block(b,steel,x,base+f*H/floors+.79,z,w+.83,.063,w+.82);
    }
    screenWall(b,glass,x,base+H+2,z,w*.79,4,w*.8);
  }
  for(let k=0;k<3;k++)block(b,steel,x+k*2-2,base+H+2,z,1.8,2.8,3);
}

// Two raised decks with piers outside the road envelope. All intersections
// remain open on the street grid below.
function viaduct(b,j){
  const y=night?10:13;

  for(let k=0;k<12;k++){
    const u=k/12,v=(k+1)/12;
    const offset=t=>8*Math.sin((j+t)*Math.PI/2);
    const z=(u+v)*56-56,x=(offset(u)+offset(v))*.5;
    const a=Math.atan2(offset(v)-offset(u),112/12);
    for(const s of [-1,1]){
      block(b,0x7a828f,x+s*5,y,z,9.94,.96,9.85,a);
      block(b,0x474859,x+s*5,y+.5,z,9.92,.16,9.85,a);
      block(b,0xc1c6c7,x+s*10,y+.78,z,.29,.79,9.9,a);
      b.cube(night?blue:lights,x+s*10,y+.33,z,.17,.09,9.91,a);
      if(k%3===1)b.beam(steel,[x+s*9.8,y,z],[x+s*9.8,y+4.6,z],.08);
    }
  }
  for(const s of [-1,1]){
    const x=8*Math.sin((j+.5)*Math.PI/2);
    block(b,0xa3a5a0,x+s*7,y/2,0,1.76,y,2.4);
  }
}

function bridge(b){
  const top=night?37:24;
  for(const s of [-1,1]){
    const z=56+s*11;
    for(const end of [-1,1]){
      const x=end*30;
      block(b,0xb9c3cd,x,top/2,z,1.85,top,1.6);
      b.cube(blue,x,top/2,z+s*.86,.19,top,.08);
      if(s<0)block(b,0x94a2b4,x,top-4,56,1.8,1,23);
    }
    let last;
    for(let i=-15;i<=15;i++){
      const x=i*2.82;
      const h=9+(top-10)*(Math.min(1,Math.abs(x/30))**2)-Math.max(0,Math.abs(x)-30)*1.55;
      if(last)b.beam(night?blue:white,last,[x,h,z],.103);
      b.beam(night?0xb99764:steel,[x,.88,z],[x,h,z],.037);
      last=[x,h,z];
    }
    b.cube(lights,0,.91,z,87,.11,.11);
  }
}
function yacht(b,x,z,len){
  b.add(hull,stone,0xf3f6f9,x,.56,z,2.66,1.24,len);
  b.add(hull,satin,0x1e3a50,x,.65,z,2.76,.17,len+.04);
  for(let i=0;i<2;i++){
    const l=len*(.64-.17*i);
    b.add(hull,satin,0x1e3849,x,1.6+i*1.1,z+1,2.09-i*.53,.87,l);
    b.add(trim,stone,white,x,2.03+i*1.1,z+1,2.26-i*.55,.22,l+.13);
  }
  b.beam(white,[x,3.1,z+1],[x,5.5,z+1.58],.1);
  b.cube(white,x,5,z+1.46,2,.12,.24);
  for(const side of [-1,1])b.beam(steel,[x+side*2,1.62,z-3],[x+side*1.6,1.62,z+4],.03);
}
function tunnel(b,lib,r){
  const edge=-56;
  for(const s of [-1,1]){
    const x=edge+s*11.85;
    block(b,0x737781,x,3.62,0,2.3,7.4,74);
    block(b,0x646469,x-s*.7,6.67,0,2.4,2,74);
    b.cube(lights,x-s*1.2,1.1,0,.16,.12,74);
    for(let z=-33;z<=33;z+=6){
      b.cube(lights,edge+s*7,6.95,z,.48,.087,3.3);
      if(italy)b.add(lib.rock0,stone,0x9d8f7d,edge+s*17,3,z,3.5,5+r()*4,4);
    }
  }
  block(b,0x555866,edge,8.6,0,25,3,75);
  if(italy){
    for(let k=0;k<25;k++)b.add(k%2?lib.rock0:lib.rock1,stone,0x887968,edge+r()*22-11,11,r()*63-31,6,5+r()*12,6);
  }
}

export function seaside(scene,lib,{pavement,grass,palm,tree,fronts,windows}){
  const stream=streamedBlocks(scene,(b,i,j)=>{
    const r=seed(blockSeed(i,j)^region.time);
    const canal=i%9===0;
    const shore=(i-1)%9===0;
    const garden=districtType(i,j)==="garden";
    const sideY=.17;
    const imprint=(x,z,w,d,y=.19)=>b.add(quad,shadow,white,x,y,z,w,d,1,0,-axis);
    if(canal){
      for(const s of [-1,1]){
        b.add(box,pavement,white,s*39.75,.082,0,11.5,.164,91);
        for(let k=-3;k<=3;k++){
          if(!italy && k%2===0)palm(b,s*39,k*12,r);
          else if(italy && k%3===0)tree(b,s*40,k*12,r,false,.84);
          block(b,0x777981,s*36,.45,k*12,1,.64,4);
        }
        for(let n=-14;n<=14;n++){
          block(b,steel,s*34,.65,n*3,.091,1.3,.091);
          block(b,steel,n*3,.59,s*45.53,.094,1.16,.094);
        }
        for(const h of [.46,1.11]){
          block(b,steel,s*34,h,0,.08,.073,91);
          block(b,steel,0,h,s*45.54,91,.07,.075);
        }
        b.cube(night?blue:0x9d9f9d,0,.16,s*45.55,91,.31,.37);
        if(tropic||gulf||italy){
          block(b,0xa48e76,s*25,.47,10,18,.32,2);
          for(let k=0;k<(tropic?2:1);k++)yacht(b,s*(26-k*8),-2,italy?5.5:8+r()*2);
        }
      }
      if((tropic||night)&&j%4===-1)bridge(b);
      if((italy||night)&&j%5===-2)tunnel(b,lib,r);
    }else{
      b.add(box,garden?grass:pavement,white,0,.08,0,91,.16,91);
      if(!shore&&!garden&&!italy){
        // Street-level glazing, porticos, metal mullions and lobby doors.
        screenWall(b,windows,0,2.58,0,78,4.96,78);
        block(b,0xd8c8b4,0,5.06,0,79.5,.34,79.5);
        for(let a=0;a<4;a++){
          const u=Math.sin(a*axis),v=Math.cos(a*axis);
          for(let n=-6;n<=6;n++){
            const x=u*39.1+n*v*6,z=v*39.1-n*u*6;
            block(b,steel,x,2.5,z,.26,5,.26);
            if(n%3===0){
              block(b,0xadc0c8,x+u,3.77,z+v,5.2,.16,2.4,a*axis);
              b.cube(lights,x+u,3.65,z+v,5,.074,2.1,a*axis);
              for(const s of [-1,1])block(b,0xa6977b,x+v*s*1.4,1.86,z-u*s*1.4,.11,3.67,.11);
            }
          }
        }
        imprint(0,0,131,131);
        for(const x of [-19,19])for(const z of [-19,19]){
          const h=16+Math.floor(r()*(night?23:15))*4;
          tower(b,r,fronts,x,z,h,night?3:gulf?(r()>.5?1:4):r()>.5?2:0);
        }
      }else if(italy&&!shore){
        for(const side of [-1,1]){
          block(b,0x988976,side*36,1.6,0,1,3,75);
          block(b,0xd6c9ae,side*36,3.1,0,1.36,.21,75);
          for(let k=-1;k<=1;k++){
            const x=side*(21+r()*4),z=k*24+r()*3,h=8+4*Math.floor(r()*2);
            screenWall(b,fronts[2],x,h*.5+.2,z,16,h,13);
            b.add(roof,stone,0xa4492d,x,h+1.64,z,12.86,3.1,10.4);
            block(b,0xe5c5a4,x+4,h+2.4,z+2,1.25,3.5,1.25);
          }
        }
        for(let k=0;k<16;k++){
          const z=70*r()-35;
          b.add(lib.rock0,stone,0x6f7852,r()*9-4,4,z,9,12+r()*19,7);
        }
      }else{
        b.add(box,grass,0xd5deae,0,.1,0,78,.16,78);
        for(let n=0;n<7;n++)tree(b,(r()-.5)*60,(r()-.5)*62,r,false,.86+r()*.33);
        if(shore&&!italy&&j%3===1) {screenWall(b,windows,25,2.5,0,22,5,22); tower(b,r,fronts,25,0,48,4);}
      }
      for(let a=0;a<4;a++){
        const u=Math.sin(a*axis),v=Math.cos(a*axis);
        for(let k=-2;k<=2;k++){
          const x=u*42.1+v*k*16,z=v*42.1-u*k*16;
          if(italy||night){
            if(k%2===0)tree(b,x,z,r,false,italy?1.1:.73);
          }else palm(b,x,z,r);
          block(b,0x8a867e,x,.43,z,5.4,.56,1.37,a*axis);
          for(let m=-1;m<=1;m++) b.add(shrub,stone,0x507743,x+m*v*1.5,.99,z-m*u*1.5,1,.55,.79,a*axis);
          imprint(x,z,8,5);
        }
      }
    }
    for(let a=0;a<4;a++){
      const u=Math.sin(a*axis),v=Math.cos(a*axis);
      if(canal&&a%2===0)continue;
      block(b,0xe4e0d6,u*45.4,sideY,v*45.4,91,.18,.21,a*axis);
      for(let k=-1;k<=1;k++){
        const x=u*44+v*k*32,z=v*44-u*k*32;
        const h=italy?5.65:8.34;
        block(b,0x444852,x,h/2,z,.14,h,.14);
        b.beam(steel,[x,h-1,z],[x+u*2.4,h,z+v*2.4],.082);
        b.cube(lights,x+u*2.5,h,z+v*2.5,1.1,.17,.5,a*axis);
        if(night){
          b.add(quad,flare,0xffd799,x+u*2.5,h,z+v*2.5,4,4,1,a*axis);
          b.add(quad,flare,0x845638,x+u*4,.024,z+v*4,10,17,1,0,-axis);
        }
      }
    }
    if(shore&&!italy)viaduct(b,j);
  });
  stream.cull=(cam,economical)=>cullBatches(scene,cam,economical);
  return stream;
}
