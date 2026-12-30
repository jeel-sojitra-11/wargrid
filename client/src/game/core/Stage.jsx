import { cinematic, motionPass } from "../environment/motion";
import React, { useMemo, useEffect, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Sparkles } from "@react-three/drei";
import * as T from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { FullScreenQuad } from "three/examples/jsm/postprocessing/Pass.js";
import { game, ui, set, useUI } from "../../stores/session";
import { vehicle, dispose } from "../vehicles/model";
import { hangar, glow } from "../environment/hangar";
import { arena } from "../environment/arena";
import { nightProbe } from "../environment/materials";
import { audio } from "../audio/sound";
import { focus } from "../../../../shared/protocol";
function Studio({ settings }) {
  const q = settings.quality;
  const room = useMemo(() => hangar(q), [q]);
  const model = useMemo(() => {
    const m = vehicle(
      settings.car,
      settings.color,
      settings.stripe,
      true,
      settings.lights,
    );
    if (settings.lights)
      for (const sign of [-1, 1]) {
        const l = glow(0x99dfff, 1.9, 0.51, 0.58);
        l.position.set(
          0.718 * sign,
          [0.986, 0.68, 0.986, 0.986, 0.986, 0.986, 1.116, 0.68][settings.car],
          [3, 5].includes(settings.car)
            ? 3.12
            : [1, 7].includes(settings.car)
              ? 2.66
              : 2.58,
        );
        m.add(l);
      }
    return m;
  }, [settings.car, settings.color, settings.stripe, settings.lights]);
  useEffect(() => () => dispose(model), [model]);
  useEffect(
    () => () => {
      room.userData.floor.dispose?.();
      dispose(room);
    },
    [room],
  );
  useFrame(({ camera, size, clock }, dt) => {
    const w = size.width,
      h = size.height,
      mobile = w / h < 1.05;
    const garage = ui().page === "garage";
    const a = clock.elapsedTime;
    const dist = mobile ? 1.07 : Math.max(1.075, (1.65 * h) / w);
    camera.fov = mobile
      ? T.MathUtils.radToDeg(2 * Math.atan((0.376 * h) / w))
      : 34;
    camera.position
      .set(6.56, 2.88, 7.2)
      .multiplyScalar(
        dist * (settings.car === 3 || settings.car === 5 ? 1.09 : 1),
      );
    camera.lookAt(0, 1.07, 0);
    camera.setViewOffset(
      w,
      h,
      mobile ? 0 : -w * (garage ? 0.139 : 0.15),
      mobile ? h * (garage ? 0.08 : 0.105) : h * 0.033,
      w,
      h,
    );
    model.rotation.y = game.yaw + Math.sin(a * 0.22) * 0.069 - 0.13;
    const fire = game.preview > performance.now();
    model.userData.turret.rotation.y = fire ? Math.sin(a * 4) * 0.66 : 0.115;
    model.userData.turret.rotation.x = fire
      ? Math.abs(Math.sin(a * 22)) * 0.16
      : 0;
    model.userData.body.position.y =
      game.rev > performance.now() ? Math.sin(a * 64) * 0.012 : 0;
    audio.frame();
  });
  return (
    <>
      <primitive object={room} />
      <primitive object={model} />
      <Sparkles
        count={q < 2 ? 45 : 190}
        scale={[14, 6, 12]}
        color="#d3f3ff"
        size={2.6}
        speed={0.28}
        opacity={0.48}
      />
    </>
  );
}
function Match({ settings, sun }) {
  const { camera, gl } = useThree();
  const mapId = game.map || "foundry";
  const field = useMemo(
    () => arena(settings.quality, gl, mapId),
    [settings.quality, gl, mapId],
  );
  useEffect(() => {
    camera.clearViewOffset();
    return () => field.dispose();
  }, [field]);
  useFrame(({ clock }, delta) => {
    const s = game.state;
    if (!s || !sun.current) return;
    if (camera.view?.enabled) camera.clearViewOffset();
    field.frame(
      camera,
      s,
      Math.min(0.1, delta),
      clock.elapsedTime,
      sun.current,
    );
    audio.frame(focus(s, ui().me), s);
  });
  return <primitive object={field.root} />;
}
function Render({ match, settings }) {
  const { gl, scene, camera, setDpr } = useThree(),
    sun = useRef(),
    hemi = useRef(),
    q = settings.quality;
  const env = useMemo(() => {
    const pmrem = new T.PMREMGenerator(gl),
      room = new RoomEnvironment(),
      rt = pmrem.fromScene(room, 0.04);
    room.dispose();
    pmrem.dispose();
    return rt;
  }, [gl]);
  const nightMap = useMemo(
    () =>
      q >= 2 && gl.extensions.has("EXT_color_buffer_float")
        ? nightProbe(gl)
        : null,
    [q >= 2, gl],
  );
  useEffect(() => () => nightMap?.dispose(), [nightMap]);
  useEffect(() => {
    scene.environment = env.texture;
    return () => env.dispose();
  }, [env]);
  const post = useMemo(() => {
    const tex = new T.WebGLRenderTarget(1, 1, {
      type: T.HalfFloatType,
      samples: q >= 3 ? 2 : 0,
    });
    tex.depthTexture = new T.DepthTexture(1, 1);
    const motion = motionPass();
    const material = new T.ShaderMaterial({
      defines: {
        ...(q >= 3 ? { SHAFTS: 1 } : {}),
        ...(q >= 4 ? { FILM_GRAIN: 1 } : {}),
      },
      uniforms: {
        ...motion.uniforms,
        zBuffer: { value: tex.depthTexture },
        objects: { value: false },
        sunSpot: { value: new T.Vector3() },
        heatSpot: { value: new T.Vector3() },
        shutter: { value: 0 },
        time: { value: 0 },
        haze: { value: 0 },
        frame: { value: tex.texture },
        speed: { value: 0 },
        vignette: { value: 0 },
      },
      vertexShader:
        "varying vec2 st;void main(){st=uv;gl_Position=vec4(position.xy,0.,1.);}",
      fragmentShader: cinematic,
    });
    const quad = new FullScreenQuad(material);
    return { tex, material, quad, motion };
  }, [q]);
  useEffect(
    () => () => {
      post.motion.dispose();
      post.tex.dispose();
      post.material.dispose();
      post.quad.dispose();
    },
    [post],
  );
  const perf = useRef({ start: performance.now(), frames: 0, dpr: 1 });
  useEffect(() => {
    const target = Math.min(
      devicePixelRatio,
      [720, 900, 1080, 1440, 2160][q] / innerHeight,
    );
    perf.current = {
      max: Math.max(0.6, target),
      warmup: true,
      stable: 0,
      dpr: Math.max(0.6, target),
      start: performance.now(),
      frames: 0,
      reduced: false,
    };
    setDpr(perf.current.dpr);
    gl.shadowMap.enabled = match && q >= 2;
  }, [q, match, settings.adaptive]);
  useEffect(() => {
    const restore = () => location.reload();
    gl.domElement.addEventListener("webglcontextrestored", restore);
    return () =>
      gl.domElement.removeEventListener("webglcontextrestored", restore);
  }, [gl]);
  useFrame(({ clock }, dt) => {
    const s = match ? game.state : null;
    const mapId = s?.map || game.map || "foundry";
    const night = s?.event === 1,
      storm = s?.event === 2 || (s && Math.floor(s.tick / 1800) % 4 === 2);
    const day = night ? 0.09 : s ? 0.68 + 0.32 * Math.cos(s.tick / 810) : 1;
    scene.environment = day < 0.55 && nightMap ? nightMap.texture : env.texture;
    if (!match) sun.current.visible = true;
    const sky = scene.background;
    sky
      .set(
        !match
          ? 0x22303b
          : night
            ? 0x14243c
            : storm
              ? mapId === "alpine"
                ? 0x52677a
                : 0x687f8c
              : mapId === "alpine"
                ? 0xa9c3d4
                : mapId === "blackglass"
                  ? 0xd0a184
                  : 0x9dc8e1,
      )
      .multiplyScalar(match ? 0.6 + day * 0.6 : 1);
    scene.fog.color.copy(sky);
    scene.fog.density = match
      ? night
        ? 0.014
        : storm
          ? 0.007
          : 0.0026
      : 0.041;
    sun.current.color.set(
      mapId === "alpine" ? 0xd9eaff : mapId === "blackglass" ? 0xffd0a6 : 0xffecd2,
    );
    sun.current.intensity = match ? day * 2.75 : 1.16;
    hemi.current.intensity = match ? day * 1.3 : 0.93;
    scene.environmentIntensity = match
      ? day < 0.55 && nightMap
        ? 1.25
        : day * 0.48
      : 1.26;
    gl.toneMappingExposure = match ? 1.02 : 0.99;
    const f = perf.current;
    f.frames++;
    if (performance.now() - f.start > 1800) {
      game.fps = Math.round((f.frames * 1000) / (performance.now() - f.start));
      if (
        settings.adaptive &&
        !f.warmup &&
        !document.hidden &&
        game.fps < 27 &&
        f.dpr > 0.56
      ) {
        f.dpr = Math.max(0.55, f.dpr * (game.fps < 16 ? 0.67 : 0.85));
        setDpr(f.dpr);
      }
      if (
        settings.adaptive &&
        !f.warmup &&
        !document.hidden &&
        game.fps < 20 &&
        match &&
        f.dpr < 0.75
      ) {
        f.reduced = true;
        gl.shadowMap.enabled = false;
      }
      f.warmup = false;
      f.stable = game.fps >= 53 && !document.hidden ? f.stable + 1 : 0;
      if (settings.adaptive && f.stable >= 2 && f.dpr < f.max) {
        f.dpr = Math.min(f.max, f.dpr + 0.075);
        setDpr(f.dpr);
        f.stable = 0;
      }
      f.start = performance.now();
      f.frames = 0;
    }
    if (q >= 2 && !f.reduced && gl.extensions.has("EXT_color_buffer_float")) {
      const { tex, quad, material } = post;
      if (
        tex.width !== gl.domElement.width ||
        tex.height !== gl.domElement.height
      )
        tex.setSize(gl.domElement.width, gl.domElement.height);
      material.uniforms.speed.value =
        s && settings.blur
          ? Math.max(0, Math.abs(s.players[ui().me]?.speed || 0) - 29) * 0.00018
          : 0;
      material.uniforms.vignette.value = match ? 0.56 : 1.27;
      const u = material.uniforms;
      u.time.value = clock.elapsedTime;
      u.objects.value = !!(q >= 3 && s && settings.blur);
      u.shutter.value =
        s && settings.blur ? Math.min(0.49, 0.008 / Math.max(0.005, dt)) : 0;
      u.haze.value = s && !storm && q >= 3 ? day : 0;
      const sunUV = u.sunSpot.value
        .set(0.51, 0.31, -0.69)
        .multiplyScalar(800)
        .add(camera.position)
        .project(camera);
      sunUV.set(
        sunUV.x * 0.5 + 0.5,
        sunUV.y * 0.5 + 0.5,
        s && sunUV.z < 1 && Math.abs(sunUV.x) < 1.6 && Math.abs(sunUV.y) < 1.6
          ? day
          : 0,
      );
      const heat = u.heatSpot.value.set(0, 0, 0);
      const blast = s?.fx.find((e) => e.type === "blast");
      if (blast) {
        heat.set(blast.x, blast.y + 2, blast.z).project(camera);
        heat.set(
          heat.x * 0.5 + 0.5,
          heat.y * 0.5 + 0.5,
          heat.z < 1 ? Math.max(0, 1 - (s.tick - blast.tick) / 32) : 0,
        );
      }
      post.motion.render(
        gl,
        scene,
        camera,
        tex.width,
        tex.height,
        u.objects.value,
      );
      gl.setRenderTarget(tex);
      gl.render(scene, camera);
      gl.setRenderTarget(null);
      quad.render(gl);
      post.motion.complete();
    } else gl.render(scene, camera);
    if (ui().loading) set({ loading: false });
  }, 1);
  return (
    <>
      <color attach="background" args={["#14202d"]} />
      <fogExp2 attach="fog" args={["#1f2731", 0.05]} />
      <hemisphereLight ref={hemi} args={[0xe0f2ff, 0x95877b, 1]} />
      <directionalLight
        ref={sun}
        position={[6, 9, 3]}
        color="#ffecd2"
        castShadow={match && q >= 2}
        shadow-mapSize={[q >= 3 ? 2048 : 1024, q >= 3 ? 2048 : 1024]}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-bottom={-55}
        shadow-camera-top={55}
        shadow-camera-far={220}
        shadow-normalBias={0.08}
      />
      {match ? (
        <Match key={game.round} settings={settings} sun={sun} />
      ) : (
        <Studio settings={settings} />
      )}
    </>
  );
}
export default function Stage() {
  useUI((s) => s.round);
  const page = useUI((s) => s.page),
    settings = useUI((s) => s.settings),
    match = page === "match" || page === "result";
  return (
    <div
      className={
        "stage " +
        (match ? "battle " : "") +
        (settings.quality === 4 ? "cinematic" : "")
      }
      onPointerDown={(e) => {
        if (!match) game.drag = true;
        else if (e.pointerType === "mouse") {
          if (!e.button) game.input.fire = true;
          if (e.button === 2) set({ aiming: true });
        }
      }}
      onPointerMove={(e) => {
        if (game.drag && e.pointerType !== "mouse")
          game.yaw += e.movementX * 0.01;
      }}
    >
      <Canvas
        dpr={1}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          toneMapping: T.ACESFilmicToneMapping,
        }}
        camera={{ near: 0.11, far: 2000 }}
      >
        <Render match={match} settings={settings} />
      </Canvas>
    </div>
  );
}
