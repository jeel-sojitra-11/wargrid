# WARGRID · Competition build audit

**Release status on 29 December 2026** — The local game passed its build and gameplay checks. Public competition submission remains blocked by hosting access. No paid service was created.

## Feature audit

| Area | Status | What ships and what remains |
| --- | --- | --- |
| Vehicle handling | Implemented with limits | Four terrain contacts, spring travel and damping, pitch, roll, heave, weight transfer, surface grip, lateral slip, handbrake drifting, reduced airborne steering and rotating wheels. The same 30 Hz model drives the server and local prediction. It is an arcade simulation with no independent tire rigid bodies, rollover or full buoyancy. |
| Damage and destruction | Implemented with limits | Mass-dependent separation and impulses, impact damage, scorched bodywork, tilted wrecks, turret collapse, smoke, particles and local Rapier fragments. Deformable chassis and detachable functional parts remain open. |
| Models and environment | Partial | All eight procedural vehicles have new mechanical detail. Factories, roofs, roads, bridge rails, skid marks, tree branches, terrain, layered ridges and turbines add detail to the existing map. The models retain a stylized look. Photoreal production assets, interior spaces and a detailed cockpit remain open. |
| Lighting and materials | Implemented with limits | Physically based materials, emissive maps, paint flakes, procedural night HDR environment, projected headlights, periodic cube-map reflections on the player vehicle, planar garage floor, road parallax occlusion, foliage backlighting and cascaded shadows. The night environment is generated. The game does not use a photographed panorama or full-scene real-time reflections. |
| Effects | Implemented with limits | Animated water normals, rain, particles, ray-integrated smoke, overhead light volumes in the hangar, screen-space light shafts, heat distortion, bloom, camera depth reprojection and a vehicle motion buffer. Water has no fluid solver. Lighting volumes are local. Moving-object blur is scoped to vehicles. |
| Audio | Implemented with limits | Original 104 BPM Web Audio score *Cold Ignition* responds to combat and results. Synthesized engines vary with vehicle, RPM and gear. Nearby engines use HRTF panning and distance cues. Wind, rain and weapons have separate effects. Recorded engine fidelity and physical speaker or headphone testing remain open. |
| Interface | Implemented | Updated lobby, vehicle selection, queue seats, terrain and direction cues on the tactical map, combat readouts and results. Nicknames, settings, private invitations, offline practice and zero-login play are preserved. |
| Performance | Partial | Five presets, adaptive resolution with recovery, sector detail reduction, batching, instancing and BC1 mipmapped gravel with uncompressed fallback. Expensive effects depend on quality and GPU capabilities. Compression covers selected textures. Sustained native 1080p60 and mobile frame-rate targets remain unverified. |
| Multiplayer | Tested locally | Solo, Duo, Squad, private rooms, team waypoints, server-resolved shots, short reconnections and results. Match state is in one process. Sessions expire after an hour and disconnected seats are held for about 30 seconds. No cross-region load, real WAN latency, page-refresh recovery or multi-instance persistence tests. |
| Devices | Partial | Windows headless Chrome, Edge, Playwright Firefox and Playwright WebKit. Chromium touch emulation covered phone layouts. Physical Android, iPhone, iPad, tablet, gamepad and native Safari testing remain pending. |
| Public hosting | Blocked | Vercel and Render configuration is present. The prior Vercel credential was rejected. No authenticated provider connection was available. No verified public frontend URL, backend URL, public WebSocket session or public guest-access result exists. |

## Reproduced checks

- `npm test` passed **15 of 15** with zero skips. The ten existing cases cover driving, ramps, combat, hidden opponents, zones, AI rounds, session validation, room authority, rate limits, reconnect, matchmaking and sixteen live socket clients. Five additions check braking and suspension recovery, surface grip, mass and momentum, prediction after snapshot quantization and BC1 mipmaps.
- `npm run build` passed. Vite reported large chunks. Compressed main JavaScript was 377.19 kB and the separate debris module was 830.56 kB. The offline worker caches both.
- `node tests/browser.js all --built` passed on Chrome. A fresh production preview cached the client and reopened offline for practice. The harness redirects session and socket destinations to a local server with shorter matchmaking timers. Two independent browser contexts joined each public mode. Both were human-controlled browser seats with bots filling other seats. The Solo test positioned players in a clear lane, fired via browser mouse input and verified server damage and the victim's HUD. Duo closed one transport and verified a new socket and renewed input on the same seat. Duo and Squad shared waypoints.
- The private room check used an invitation link, verified the teammate, then eliminated opposing teams on the isolated server to exercise the victory and play-again UI. Separate simulation tests completed natural bot victories. The sixteen-socket test did not use sixteen full browsers.
- `node tests/live.js` passed on [the local showcase](http://127.0.0.1:5267). Two fresh Chrome contexts used the compiled client, default server timers and normal routes. Both acquired unique anonymous sessions, opened real WebSockets, joined a private Duo via invitation, entered combat and shared a waypoint. No traffic rewriting, forced outcomes or login were used in this check.
- Chromium multi-touch emulation exercised throttle, steering and fire together, plus map, waypoint and camera taps. Tested layouts were 390 × 844 portrait and 844 × 390 landscape. The Chrome garage check also detected nonzero audio after interaction at the score compressor.
- `node tests/browser.js weather --direct` passed with a nearby wreck and two controlled server events. Blackout and Magnetic Storm screenshots showed lighting changes, rain and smoke. These are visual checks, without pixel-level assertions for every effect.
- Edge completed the production offline and Solo practice flows. Firefox and WebKit completed the compiled garage, Solo practice, driving, shooting, map, graphics and camera checks. WebKit showed a 1 FPS startup HUD reading on this Windows host. Firefox reported font glyph corrections and an instancing viewport warning. Rapier emitted an initialization deprecation warning. No fatal shader errors occurred in the passing runs.

## Measured performance

Five-second headless Chrome animation-frame samples during practice on Intel UHD Graphics 630 through ANGLE D3D11, with a 1920 × 1080 viewport. The adaptive buffer size is its final reading. The renderer can reduce shadows and post effects as well as pixels. Match scenes differed and neither run establishes sustained throughput.

| Cinematic mode | Final drawing buffer | Mean FPS | 95th percentile frame interval |
| --- | --- | --- | --- |
| Fixed | 1920 × 1080 | 16.0 | 129.2 ms |
| Adaptive | 1344 × 756 | 60.0 | 18.7 ms |

Run `node tests/browser.js video --built` and repeat with `--adaptive`. Earlier fixed-resolution development builds varied up to 21.7 FPS. For this hardware leave adaptive resolution on and use a lower preset for steadier play.

The Chrome production run took 1.69 s to reach the desktop lobby and 0.76 s for the emulated phone lobby on localhost. These timings include font readiness and exclude internet latency. Natural AI matches on seed 684 lasted 280.5 s in Solo, 256.1 s in Duo and 267.7 s in Squad.

`node tests/measure.js` simulated 60 seconds with one observer in 0.490 seconds of wall time. Node heap measured 12.7 MiB. Snapshots used 45,860 bytes per simulated second before compression and 21,539 bytes with independent raw deflate. These figures exclude input, Socket.IO framing and TLS.

## Release handoff

Use `npm run build` followed by `npm run showcase` to serve the local game. Stop that process before using a test with `--direct`, which binds the same port. For public deployment see [the hosting instructions](README.md#deployment-on-a-zero-budget). Once the exact origins are available, run `node tests/live.js FRONTEND_ORIGIN BACKEND_ORIGIN` to test the published services with fresh guest sessions. The client archive contains static files with same-origin defaults. Rebuild from source with VITE_SERVER_URL for split hosting.
