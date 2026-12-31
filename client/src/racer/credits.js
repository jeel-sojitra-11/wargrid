import "./credits.css";

export function createCredits() {
  const dialog = document.createElement("dialog");
  dialog.id = "credits";
  dialog.setAttribute("aria-labelledby", "credits-title");
  dialog.innerHTML = `
    <div class="credits-scroll">
      <h2 id="credits-title">Apex Drive <span>/</span> Credits</h2>
      <p class="credits-lead">Game Design &amp; Development by <strong>Jeel Sojitra</strong></p>
      <div class="credits-grid">
        <section><h3>Technology</h3><p>Three.js powers the 3D world with WebGPU and WebGL rendering. Vite builds the game for the browser.</p></section>
        <section><h3>Sound</h3><p>The Web Audio API synthesizes engine notes, exhaust pops and tire squeal as you drive.</p></section>
        <section><h3>Special Thanks</h3><p>To the open-source contributors behind these tools and everyone who takes a lap in Apex Drive.</p></section>
      </div>
    </div>
    <form method="dialog"><button autofocus>← &nbsp; Back to Menu</button></form>`;
  document.getElementById("hud").append(dialog);
  dialog.addEventListener("close", () => {
    dialog.querySelector(".credits-scroll").scrollTop = 0;
  });
  return dialog;
}
