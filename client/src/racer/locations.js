// URL selection keeps an open drive shareable without mutating saved games.
export const locations = [
  { id: "tokyo", name: "Mirai Bay", country: "Tokyo, Japan", time: 1122 },
  {
    id: "singapore",
    name: "Marina District",
    country: "Singapore",
    time: 1136,
    haze: 0xdcb9a0,
    water: 0x17606c,
    offset: 0.188,
    horizon: 0.3,
  },
  {
    id: "doha",
    name: "Luxury Coastline",
    country: "Doha, Qatar",
    time: 1078,
    haze: 0xd59886,
    water: 0x246f78,
    offset: 0.805,
    horizon: 0.306,
  },
  {
    id: "como",
    name: "Lake Como",
    country: "Lombardy, Italy",
    time: 483,
    haze: 0xb5cbd5,
    water: 0x194d65,
    offset: 0.38,
    horizon: 0.33,
  },
];
export const region =
  locations.find(
    (l) => l.id === new URLSearchParams(location.search).get("location"),
  ) || locations[0];
export const away = region !== locations[0];
export const panoramaPath = away
  ? "/racer/places/" + region.id + ".webp"
  : "/racer/sunset.webp";

const previewPath = (l) => "/racer/places/" + l.id + "-preview.webp";
export function destinations(panel, top, close) {
  const rows = locations
    .map(
      (l) => `
    <button class="destination" data-region="${l.id}" aria-pressed="false">
      <img src="${previewPath(l)}" alt="">
      <span>${l.name}<small>${l.country}</small></span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-10" fill="none" stroke="currentColor" stroke-width="3"/></svg>
    </button>`,
    )
    .join("");
  panel.innerHTML = `<div id="mapPicker" role="dialog" aria-modal="true" aria-labelledby="pickerHeading">
    ${top}
    <h1 id="pickerHeading">Change map</h1>
    <div class="atlas">
      <figure aria-live="polite">
        <button id="expandMap" type="button">
          <img id="scenery" alt="">
          <span>4K <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 8V2h6m4 0h6v6m0 4v6h-6m-4 0H2v-6"/></svg></span>
        </button>
        <figcaption>
        <small id="regionStatus"></small><strong id="regionName"></strong>
        <span id="regionCountry"></span>
      </figcaption></figure>
      <div class="choices">${rows}</div>
    </div>
    <dialog id="mapPhoto">
      <img alt="">
      <button aria-label="Close preview"><svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 5l14 14M19 5L5 19"/></svg></button>
    </dialog>
    <footer><button id="cancelPlace">Cancel</button><button id="begin"></button></footer></div>`;
  let choice;
  const buttons = panel.querySelectorAll("[data-region]");
  const scenery = panel.querySelector("#scenery");
  const expand = panel.querySelector("#expandMap");
  const photo = panel.querySelector("#mapPhoto");
  const full = photo.querySelector("img");
  expand.onclick = () => {
    full.src = scenery.src;
    full.alt = choice.name + ", " + choice.country;
    photo.setAttribute("aria-label", full.alt);
    photo.showModal();
  };
  photo.onkeydown = (event) => event.stopPropagation();
  photo.onclick = () => photo.close();
  photo.onclose = () => full.removeAttribute("src");
  scenery.onload = () => {
    expand.disabled = scenery.naturalWidth < 3840;
    if (!expand.disabled) expand.style.backgroundImage = "";
  };
  scenery.onerror = () => {
    if (!scenery.src.endsWith("-preview.webp"))
      scenery.src = previewPath(choice);
  };
  function select(l) {
    if (choice === l) return;
    choice = l;
    const current = l === region;
    // Only fetch the selected UHD shot, and only after opening the picker.
    expand.disabled = true;
    expand.style.backgroundImage = `url("${previewPath(l)}")`;
    expand.setAttribute("aria-label", "View " + l.name + " in 4K");
    scenery.src = "/racer/places/" + l.id + "-4k.webp";
    panel.querySelector("#regionName").textContent = l.name;
    panel.querySelector("#regionCountry").textContent = l.country;
    panel.querySelector("#regionStatus").textContent = current
      ? "Current map"
      : "Selected map";
    panel.querySelector("#begin").textContent = current
      ? "Resume drive"
      : "Drive here";
    for (const btn of buttons)
      btn.setAttribute("aria-pressed", btn.dataset.region === l.id);
  }
  buttons.forEach((button, i) => (button.onclick = () => select(locations[i])));
  select(region);
  panel.querySelector("[aria-pressed=true]").focus({ preventScroll: true });
  panel.querySelector("#close").onclick = panel.querySelector(
    "#cancelPlace",
  ).onclick = close;
  panel.querySelector("#begin").onclick = () => {
    if (choice === region) return close();
    const url = new URL(location.href);
    if (choice === locations[0]) url.searchParams.delete("location");
    else url.searchParams.set("location", choice.id);
    url.searchParams.set("drive","1");
    location.assign(url);
  };
}
