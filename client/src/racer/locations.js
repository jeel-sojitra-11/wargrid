// URL selection keeps an open drive shareable without mutating saved games.
export const locations = [
  {id:"tokyo", name:"Mirai Bay", country:"Tokyo, Japan", time:1122},
  {id:"singapore",name:"Marina District",country:"Singapore", time:1136, haze:0xdcb9a0, water:0x17606c, offset:0.188, horizon:0.30},
  {id:"doha",name:"Luxury Coastline",country:"Doha, Qatar",time:1078,haze:0xd59886, water:0x246f78, offset:0.805, horizon:0.306},
  {id:"como",name:"Lake Como",country:"Lombardy, Italy",time:483,haze:0xb5cbd5, water:0x194d65, offset:0.38, horizon:0.33},
  {id:"busan",name:"Night City",country:"Busan, South Korea",time:1224,haze:0x324569, water:0x0c1d3f, offset:0.65, horizon:0.276},
];
export const region = locations.find(l=>l.id===new URLSearchParams(location.search).get("location")) || locations[0];
export const away = region!==locations[0];
export const night = region.id==="busan";
export const panoramaPath = away ? "/racer/places/"+region.id+".webp" : "/racer/sunset.webp";

export function destinations(panel,top,close) {
  panel.innerHTML=top+'<h1>Choose location</h1><img id="scenery" alt="">'+locations.map(l=>
    '<button class="destination" data-region="'+l.id+'" aria-pressed="false"><span>'+l.name+'<small>'+l.country+'</small></span><b>'+(l===region?"Current":"")+'</b></button>'
  ).join("")+'<footer><button id="cancelPlace">Cancel</button><button id="begin">Drive</button></footer>';
  let choice;
  const buttons=panel.querySelectorAll("[data-region]");
  function select(l){
    choice=l;
    const preview=panel.querySelector("#scenery");
    preview.src="/racer/places/"+l.id+"-preview.webp";
    preview.alt=l.name+" · "+l.country;
    for(const btn of buttons) btn.setAttribute("aria-pressed",btn.dataset.region===l.id);
  }
  buttons.forEach((button,i)=>button.onclick=()=>select(locations[i]));
  select(region);
  panel.querySelector("#close").onclick=panel.querySelector("#cancelPlace").onclick=close;
  panel.querySelector("#begin").onclick=()=>{
    if(choice===region)return close();
    // A fresh world frees all GPU buffers, including the previous panorama.
    const url=new URL(location.href);
    if(choice===locations[0]) url.searchParams.delete("location");
    else url.searchParams.set("location",choice.id);
    location.assign(url);
  };
}
