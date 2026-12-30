# APEX DRIVE

![Nightshift running in Edge with WebGPU](art/nightshift.jpg)

The default page launches a single-player Three.js street racer. Use Node.js 24, run `npm ci` once, then run `npm run race` and open [Nightshift](http://localhost:5180/). The production bundle is built with `npm run build`. Serve `client/dist` over HTTPS or localhost. Use a WebGPU browser with hardware acceleration. Three.js falls back to WebGL 2 where necessary.

Start in Mirai Bay and drive as far as you like in any direction. Press **Enter** to take on three AI rivals in Bayside 12K, an 11.9 km endurance race through 13 checkpoints. Open the map and select the race name to switch to Shinjuku Rush, River Express or Midnight Loop. Follow the yellow line, brake for corners, and pass through the gates in order. The fastest time for each course is saved on the device.

The [Aurora V12](art/aurora.jpg) is the only playable car in free roam and races. It starts in pearl white. Choose a paint color in the pause menu to save it on this device.

| Control | Action |
| --- | --- |
| WASD or arrows | Drive, brake and reverse |
| Shift | Hold for nitro boost. The bar turns amber while an empty tank recharges to 20%. |
| Space | Handbrake |
| Enter | Start the selected event |
| C | Chase, far chase and hood cameras |
| V | Inspect your car in free roam. Accelerate to return to driving |
| Drag the view | Orbit the car in either chase view |
| M or minimap | City map and course selection |
| R | Return to the start or last checkpoint |
| Escape or P | Pause, paint, audio, weather and graphics |
| H | Hide or show the HUD |

On touchscreens, hold Boost to accelerate and slide between the steering buttons to change direction. On a standard gamepad, steer with the left stick, accelerate with RT, brake or reverse with LT, boost with A or LB, and use B or X for the handbrake. To find the waterfall from the start, follow the canal north for three intersections and look east. The garden shrines are in the green blocks on the map.

## Models and rendering

The [Blender scene](art/nightshift.blend) contains the original mesh collections. [forge.py](tools/forge.py) builds the models, including the separate [Aurora body and turbine wheels](tools/aurora.py). [clouds.py](tools/clouds.py) generates the sky. The checked-in game assets work without Blender installed. To rebuild them with Blender 4.3.2, run the commands below.

```sh
blender -b --factory-startup -P tools/forge.py
blender -b --factory-startup -P tools/clouds.py
```

The first command writes a fresh editing scene to `.qa/nightshift.blend` and the mesh library to `client/public/racer/mesh.bin`. The second bakes a directional cloud density and lighting texture to `client/public/racer/cloud.png`. The browser constructs the city from reusable modules, articulates the characters and synthesizes audio with Web Audio.

After changing the source meshes or PNGs, run `node tools/pack-racer.mjs` with FFmpeg on your path. This produces the compressed mesh pack and WebP textures. After changing the sky or procedural surfaces, start `npm run race` on port 5180, then run `node tools/bake-light.mjs` in a second terminal. This uses Edge with WebGPU to bake the lighting, signs, asphalt, lawn and paving. Both sets of generated files are included for normal play.

On WebGPU, Adaptive and High Perf share a small set of shaders across the car, streets and planar reflections to speed up loading. Adaptive adjusts resolution under load. High Perf starts at 80% resolution with shorter sight lines and updates moving reflections every third or fourth frame. Detail uses the Three.js material renderer at full resolution up to the pixel cap with 4× multisampling on WebGPU. Detail and WebGL 2 can take longer to start. The game saves your graphics preference on this device.

The handling model uses a fixed 120 Hz step, front and rear tire slip, four damped corner springs and contact circles. At speed, tap the steering keys for small corrections and hold them for full steering.

The city streams a six-by-six window of blocks, with detailed street props in the closest four blocks. Block coordinates determine the skyline, gardens and canals, so revisiting an area restores its layout. Roads use a continuous rectangular grid and districts share modular scenery. The simulation tracks global distances while graphics use a moving origin to maintain precision.

## Testing

Run `npm test` for the simulation suite, including end-to-end laps driven with steering, throttle and brakes. With the local racer running, `npm run test:race` uses Playwright with Microsoft Edge. Set `BROWSER` to another installed Chromium channel or `NIGHTSHIFT_URL` to a local preview URL. Add `?webgl` to force WebGL 2. The browser checks save screenshots in `.qa`.

After `npm run build`, run `node tests/drive-performance.js` to measure a first launch and reload in Edge at 1366 × 768, then sample frame times during a 10.5-second drive. The test runs a local preview on port 4187 with service workers disabled. It reports splash removal and a separate two-frame timing estimate for presentation. Append `webgl` to test the fallback.

# WARGRID · Last Squad

A playable browser vehicle battle royale. Pick a car in the 3D garage and select **Quick Play** or **Practice**. No registration, database, asset CDN or paid API is needed. The project is ready for local play. There is no verified public deployment yet.

## Run locally

Use Node.js 24 and npm 11. In the repository root run

```sh
npm ci
npm run dev
```

For a local demo with the production assets, run `npm run build` and then `npm run showcase`. Open [the local game](http://127.0.0.1:5267/wargrid.html) in two browsers. Use the default client environment with VITE_SERVER_URL unset. The demo binds to loopback and serves both the compiled game and the live game server on the same port.

For development, open [WARGRID on port 5173](http://localhost:5173/wargrid.html). Node serves the [health endpoint](http://localhost:3001/health), anonymous sessions and Socket.IO on port 3001. Use a second browser tab to join the same queue within eight seconds, or copy a private invitation. Every tab gets its own ephemeral session. For LAN testing open the computer's private IP on port 5173 with the path `/wargrid.html` and allow both ports through the local firewall. HTTPS is required for offline caching outside localhost.

The client and server each have a .env.example file. Local defaults work without copying them. Use an origin with no trailing slash for VITE_SERVER_URL. An origin includes its scheme and the port if nonstandard. A VITE_ variable is publicly readable.

| Command from root | Purpose |
| --- | --- |
| `npm run dev -w client` | Run Vite alone and practice without a match server |
| `npm start` | Start the Node server |
| `npm run build` | Build the release client into client/dist |
| `npm run preview -w client` | Preview client/dist on port 4173 |
| `npm test` | Run the simulation and socket integration tests |
| `npm run e2e -- all --built` | Start a preview and an isolated local game server, then test the build in installed Chrome |
| `node tests/browser.js video --built` | Sample five seconds in Cinematic at fixed 1920 × 1080. Add `--adaptive` to allow scaling |
| `node tests/browser.js weather --direct` | Check controlled Blackout and Magnetic Storm events on the single-port build. Stop any running showcase first |
| `node tests/browser.js solo firefox --direct` | Smoke-test the compiled game in Playwright Firefox. Substitute webkit or msedge for the other engines |
| `node tests/measure.js` | Repeat a synthetic simulation and snapshot size measurement |

The browser harness uses Playwright with installed Chrome. To use installed Edge set the environment variable BROWSER to msedge. Browser screenshots are written to .qa and excluded from Git. The production service worker caches the game shell, fonts, scripts and effects on the first successful online visit. Wait for installation before taking the page offline. The initial visit needs connectivity to the static host. Sessions and match messages are never cached.

## Playing

- Choose **Solo**, **Duo** or **Squad**, select Foundry Basin, Alpine Pass or Blackglass Coast, then press **Quick Play**. Public arenas wait eight seconds, count down, and fill any remaining seats with labeled AI. Up to 16 drivers play. Players are grouped by arrival in teams of one, two or four. Friendly fire is disabled. The last surviving team wins.
- A private host can pick team size and the regular six-minute storm schedule or a three-minute rapid storm. Share the six-character code or invitation URL. The host starts the match. **Play again** from an online round enters a fresh public queue. Create a new private code for a private rematch.
- Practice runs the same simulation in the browser with 15 bots and three difficulty choices. Settings pause practice. Online rounds continue while menus are open. Watch a teammate or remaining opponent after elimination, or exit immediately.
- The cyan boundary damages vehicles outside it. The dashed circle previews the next contraction. The storm closes completely at the end of the schedule. A round can end much earlier. The compass faces north at zero. Open the map and click to place a shared team marker. Nearby contacts have red dots within 140 meters or 45 meters in a blackout.
- Drive through floating pickups. Green repairs, gold reloads, white reinforces armor, blue shields, orange refills boost, pink upgrades weapon damage, cyan adds an ability core, purple recharges abilities. Reverse or turn away from obstacles. Orange chevrons mark jumps on northbound highway lanes.
- A five-second warning precedes a GRID SHIFT. Low gravity changes jumps. Blackouts reduce vision. Magnetic storms drain boost. Live roads refill it. Overdrive boosts all vehicles. Stay close to the moving supply carrier or a gold beacon for periodic rewards. Flux walls interrupt east-west movement. Core rush adds energy pickups.
- The garage changes class, paint and stripes. Headlights, engine revs and turret demonstrations are local previews. Settings, nickname and win totals persist on the device. Clear site data to reset them.

| Desktop | Action |
| --- | --- |
| W / S, A / D | Accelerate or reverse, steer |
| Shift, Space | Boost, handbrake |
| Mouse, left and right buttons | Aim, fire, zoom |
| F, R | Cycle through four weapons, reload |
| Q, E | Timed defense shield, spend a core on the class ability |
| C, M, Tab, Esc | Cycle chase, gunner and overhead views, open map, hold standings, open settings |

On touchscreens use the steering pad, throttle, brake and action buttons. Drag the right side to aim. Landscape is recommended. Settings can mirror the layout. A standard gamepad uses the left stick for steering, right stick for aiming, triggers for throttle and brake, LB for boost, RB or A for fire, B for handbrake, X for reload and Y for camera. Use D-pad up, down and left for shield, core and weapon switch.

## Implementation

The React and Vite client uses Zustand, Tailwind, Three.js, React Three Fiber and Drei. It builds the environment and all eight vehicles from geometry and materials in client/src/game, with rounded body panels, clear-coated paint, detailed wheels and PBR glass. Three selectable biomes share the authoritative 30 Hz driving and combat simulation but use distinct terrain, road layouts, surfaces and obstacle fields. Each covers a two-kilometer square play area. Match seeds vary teams' starting positions, loot and events. Four wheel contacts sample map terrain for spring travel. Damping, weight transfer, tire slip, surface grip, drift, airborne control, impact impulses and crash damage feed the simulation. Snapshots carry suspension state for input replay. Rapier runs the optional local debris physics on High and above.

The Node, Express and Socket.IO process in server/src owns all live matches. shared contains driving, combat, AI, map generation and protocol validation. The server simulates at 30 Hz, normally emitting 15 snapshots per second. Inputs include a sequence number and controls. Clients predict local movement, replay unacknowledged controls and smooth rendered positions and angles. Distant rivals are omitted from positional data outside a relevance radius. A stricter HUD radius controls map detection. The server resolves ammunition, collision, projectiles, pickups, zones and winners. All rooms are held in a single process. Scaling past one replica requires room routing and shared session infrastructure.

WebGL 2 and hardware acceleration are recommended. Low and Medium use simpler geometry and lighting. High adds the reflective garage floor, sunlight shadows, a generated night HDR environment and depth-based camera blur. Ultra and Cinematic add cascaded shadows, moving vehicle blur, periodic vehicle reflections, ray-marched smoke, light shafts, heat distortion and road parallax. BC1 gravel uses a single-channel fallback when unsupported. Float render targets are required for the HDR effects. The adaptive setting lowers internal resolution under load and can disable shadows and post effects for the current match. Disable it to benchmark fixed resolution within the preset's pixel limit.

Sound begins after a user gesture. The original Web Audio score *Cold Ignition* changes with the match, combat and results. Motor synthesis uses vehicle-specific harmonics, gear changes and spatial cues for nearby cars. Music, engine and effects have separate sliders.

## Privacy and operation

The server issues a random UUID and a random 32-byte bearer token over POST /session. The token stays in tab memory. Sessions expire after an hour. Disconnected seats are reserved for about 30 seconds, then bots can take over. A refresh creates a new session. A process restart forgets all rooms and credentials. Finished rooms expire in a minute. The server stores room membership, nicknames, game state, timestamps and temporary rate counters in memory. Rate counters use the request IP and session ID. A reverse proxy may pool visitors behind one observed address. Configure proxy trust only for a verified deployment topology. The application logs startup and operational errors. The hosting providers may keep access logs.

Production requires a list of explicit HTTPS origins. Use TLS termination and secure WebSockets. Requests are capped at 60 session issuances per observed IP per minute, 80 events per session per second, 18 non-driving actions per second, and 2 KiB per inbound Socket.IO message. In-process guardrails are 48 rooms and 4,096 sessions. These limits are not measured hosting capacity. Monitor /health for RSS and rooms. SIGTERM and SIGINT close the listener. The application has no persistent secrets, accounts, analytics or payment code.

## Deployment on a zero budget

No deployment credentials are stored here. The source must be accessible to the hosting accounts. Use one backend instance. Keep the repository root as the project root for both services so shared modules are available.

1. Check [Vercel's Hobby terms](https://vercel.com/legal/terms) for this competition. Use Hobby only for an eligible personal or noncommercial project. Reserve a Vercel project and obtain its stable HTTPS production origin. Avoid automatic team upgrades.
2. Review [Render Free limits](https://render.com/docs/free) and [WebSocket support](https://render.com/docs/websocket). Use a free workspace without a payment method or billable resources. Render grants 750 shared free instance hours per workspace per month. An idle service can sleep after 15 minutes without incoming HTTP or WebSocket traffic. Outbound bandwidth and build minutes have separate limits. With no payment method, exceeding limits can suspend service or block builds. Confirm the dashboard shows a zero-cost plan before creating resources. Free hosting cannot guarantee continuous availability.
3. On Render create a Blueprint from render.yaml. Alternatively choose a free Node web service, install with `npm ci --omit=dev --workspace server`, start with `npm start`, and set the health path to /health. Set NODE_ENV to production and CLIENT_ORIGIN to the exact Vercel origin without a trailing slash. Render supplies PORT. Visit the backend /health over HTTPS.
4. On Vercel set VITE_SERVER_URL to the backend HTTPS origin. The root vercel.json runs npm ci and npm run build and serves client/dist. Redeploy after changing the environment variable. If the final domain differs, update CLIENT_ORIGIN on Render. The Socket.IO service must stay on the Node host.
5. Check the public lobby in two fresh browsers, confirm unique callsigns and Online status, then join a private Duo room, move, fire, place a shared waypoint and complete a match. Repeat with the backend offline and test cached practice. Run `node tests/live.js FRONTEND_ORIGIN BACKEND_ORIGIN` with the two HTTPS origins to verify fresh guest sessions, WebSockets and a private Duo waypoint. Publish the URLs to judges only after verification.

## Troubleshooting

- **Offline or reconnecting** — Check the health endpoint, exact allowed origin, build-time backend URL, WebSocket upgrade support and host limits. The lobby reports the backend URL and connection error when matchmaking is unavailable. Set `VITE_SERVER_URL` to the backend origin when building a separately hosted client. Sleeping services can take time to start. The client retries in the background.
- **Blank or slow scene** — Check WebGL 2 and hardware acceleration, then reduce quality. Browser context restoration reloads the app. Close extra game tabs on slower GPUs.
- **Old build** — Close all tabs for this origin so a waiting service worker can activate. If necessary clear site storage and reopen online.
- **Ports already in use** — Reuse the existing dev process or stop your own previous process. Changing the client port also requires an allowed origin on the backend.
- **Missing sound** — Click or tap in the tab and check independent music, engine and effects levels.

See [QA and remaining work](QA.md) for measured results, limitations and unverified features.

## License

Original project code and procedural assets use the MIT license in LICENSE. Dependencies retain their own licenses. Orbitron, Barlow Condensed and Rajdhani are bundled locally through Fontsource. The fonts use the SIL Open Font License and Lucide supplies the interface icons.
