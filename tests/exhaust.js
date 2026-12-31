// Render a repeatable drive through the game's Web Audio graph without a sound device.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";

const browser = await chromium.launch({
  channel: process.env.BROWSER || "msedge",
});
try {
  const page = await browser.newPage();
  await page.route("http://localhost/**", (route) => {
    const file = new URL(route.request().url()).pathname;
    if (file === "/")
      return route.fulfill({
        contentType: "text/html",
        body: "<!doctype html>",
      });
    if (!["/audio.js", "/drive.js", "/fleet.js"].includes(file))
      return route.abort();
    return route.fulfill({
      contentType: "text/javascript",
      body: readFileSync(
        new URL("../client/src/racer" + file, import.meta.url),
      ),
    });
  });
  await page.goto("http://localhost/");
  const rate = 48000;
  const signatures=await page.evaluate(async rate=>{
    const {engineMix}=await import("/audio.js");
    const {garageCars}=await import("/fleet.js");
    const {spawn}=await import("/drive.js");
    const signatures=[];
    for(const {id} of garageCars){
      const ctx=new OfflineAudioContext(1,rate/2,rate);
      const mix=engineMix(ctx);
      mix({...spawn(),rpm:3400,pedal:.65},{carId:id,sound:true,rain:0},1/60,0);
      const samples=(await ctx.startRendering()).getChannelData(0);
      if(samples.some(x=>Math.abs(x)>=1))throw Error(id+" clipped");
      const rms=Math.sqrt(samples.reduce((sum,x)=>sum+x*x,0)/samples.length);
      signatures.push(rms);
    }
    return signatures;
  },rate);
  assert.equal(signatures.length,2);
  assert.equal(new Set(signatures).size,signatures.length);
  assert.ok(signatures.every(x=>x>.005 && x<1));
  const { stats, encoded } = await page.evaluate(async (rate) => {
    const { engineMix } = await import("/audio.js");
    const { spawn, drive } = await import("/drive.js");
    const { fleet } = await import("/fleet.js");
    const spec = fleet.find((v) => v.id === "aurora");
    const ctx = new OfflineAudioContext(1, rate * 10, rate);
    const mix = engineMix(ctx),
      c = spawn();
    let shift = false,
      lift = false;
    for (let frame = 0; frame < 600; frame++) {
      const t = frame / 60;
      const go = (t >= 1 && t < 4.1) || (t >= 5 && t < 7.3);
      const input = { go, boost: t >= 5 && go, back: t >= 7.9 };
      const old = c.gear;
      for (let i = 0; i < 2; i++) drive(c, input, 0.6, spec);
      const flash = mix(
        c,
        { carId:spec.id, sound: t < 9.5, paused: t >= 8.5 && t < 9, rain: 0 },
        1 / 60,
        t,
      );
      if (c.gear > old && flash > 0.5) shift = true;
      if (t > 4.1 && t < 4.25 && flash > 0.5) lift = true;
    }
    const wave = (await ctx.startRendering()).getChannelData(0);
    const rms = (a, b) =>
      Math.sqrt(
        wave.subarray(a * rate, b * rate).reduce((s, v) => s + v * v, 0) /
          ((b - a) * rate),
      );
    const stats = {
      shift,
      lift,
      peak: wave.reduce((s, v) => Math.max(s, Math.abs(v)), 0),
      idle: rms(0.25, 0.85),
      pull: rms(1.7, 3.9),
      boost: rms(5.35, 7.2),
      paused: rms(8.8, 9),
      resume: rms(9.28, 9.48),
      muted: rms(9.75, 10),
    };
    const pcm = Int16Array.from(wave, (v) =>
      Math.round(Math.min(1, Math.max(-1, v)) * 32767),
    );
    const bytes = new Uint8Array(pcm.buffer);
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192)
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    return { stats, encoded: btoa(binary) };
  }, rate);
  console.log(stats);
  const pcm = Buffer.from(encoded, "base64");
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(pcm.length + 36, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(pcm.length, 40);
  mkdirSync(".qa", { recursive: true });
  writeFileSync(".qa/aurora-exhaust.wav", Buffer.concat([header, pcm]));
  assert.ok(stats.shift && stats.lift);
  assert.ok(
    stats.idle > 0.005 &&
      stats.pull > stats.idle * 1.5 &&
      stats.boost > stats.idle * 1.5,
  );
  assert.ok(
    stats.peak < 1 &&
      stats.paused < 1e-5 &&
      stats.muted < 1e-5 &&
      stats.resume > 0.01,
  );
} finally {
  await browser.close();
}
