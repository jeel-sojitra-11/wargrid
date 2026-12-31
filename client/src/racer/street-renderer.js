import * as T from "three/webgpu";
import { region, away } from "./locations";
import street from "./street.wgsl?raw";
import film from "./film.wgsl?raw";
import { environment } from "./art";

// Keep Three's scene, materials, texture uploads and camera transforms. Batch
// draw parameters into two writes, sharing pipelines across all vehicle parts.
export function streetRenderer(renderer, scene, sky) {
  const { device, context } = renderer.backend;
  const queue = device.queue;
  const buffer = (size, type) =>
    device.createBuffer({ size, usage: type | GPUBufferUsage.COPY_DST });
  const filters = {
    magFilter: "linear",
    minFilter: "linear",
    mipmapFilter: "linear",
    addressModeU: "repeat",
    addressModeV: "repeat",
  };
  const sampler = device.createSampler(filters);
  // Preserve lettering and lane paint at grazing angles without increasing
  // the sampling cost of full-screen effects or water reflections.
  const surfaceSampler = device.createSampler({ ...filters, maxAnisotropy: 8 });
  const vertex = GPUShaderStage.VERTEX,
    fragment = GPUShaderStage.FRAGMENT;
  const layout = (entries) =>
    device.createBindGroupLayout({
      entries: entries.map((entry, binding) => ({
        binding,
        visibility: fragment,
        ...entry,
      })),
    });
  const globalLayout = layout([
    { visibility: vertex | fragment, buffer: {} },
    { visibility: vertex | fragment, buffer: { type: "read-only-storage" } },
    { visibility: vertex, buffer: { type: "read-only-storage" } },
    { sampler: {} },
    ...Array.from({ length: 4 }, () => ({ texture: {} })),
    { sampler: {} },
  ]);
  const textureLayout = layout([{ texture: {} }]);
  const pipelineLayout = device.createPipelineLayout({
    bindGroupLayouts: [globalLayout, textureLayout],
  });
  const shader = device.createShaderModule({
    code: street,
    label: "City surfaces",
  });
  const format = "rgba16float";
  const pipeline = (mode) => {
    const line = mode === "line";
    const solid = mode === "solid";
    return device.createRenderPipeline({
      layout: pipelineLayout,
      vertex: {
        module: shader,
        entryPoint: "vs",
        buffers: [
          {
            arrayStride: 44,
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x3" },
              { shaderLocation: 1, offset: 12, format: "float32x3" },
              { shaderLocation: 2, offset: 24, format: "float32x2" },
              { shaderLocation: 3, offset: 32, format: "float32x3" },
            ],
          },
        ],
      },
      fragment: {
        module: shader,
        entryPoint: "fs",
        targets: [
          {
            format,
            blend: solid
              ? undefined
              : {
                  color: {
                    srcFactor: "src-alpha",
                    dstFactor: mode === "add" ? "one" : "one-minus-src-alpha",
                  },
                  alpha: { srcFactor: "zero", dstFactor: "one" },
                },
          },
        ],
      },
      depthStencil: {
        format: "depth24plus",
        depthCompare: "less-equal",
        depthWriteEnabled: solid,
      },
      primitive: { topology: line ? "line-list" : "triangle-list" },
    });
  };
  const passes = {
    solid: pipeline("solid"),
    alpha: pipeline("alpha"),
    add: pipeline("add"),
  };
  const outputShader = device.createShaderModule({
    code: film,
    label: "Street film",
  });
  const output = device.createRenderPipeline({
    layout: "auto",
    vertex: { module: outputShader, entryPoint: "vs" },
    fragment: {
      module: outputShader,
      entryPoint: "fs",
      targets: [{ format: context.getConfiguration().format }],
    },
  });
  const identity = new T.Matrix4(),
    vp = new T.Matrix4(),
    reflected = new T.Matrix4();
  const views = new WeakMap(),
    materials = new WeakMap(),
    geometry = new WeakMap();
  const bind = (layout, resources) =>
    device.createBindGroup({
      layout,
      entries: resources.map((resource, binding) => ({ resource, binding })),
    });
  function view(tex) {
    if (!views.has(tex)) {
      renderer.initTexture(tex);
      views.set(tex, renderer.backend.get(tex).texture.createView());
    }
    return views.get(tex);
  }
  let instrumentVersion = -1;
  function textureGroup(texture) {
    if (
      texture?.userData.instruments &&
      instrumentVersion !== texture.version
    ) {
      renderer.initTexture(texture);
      instrumentVersion = texture.version;
    }
    const key = texture || sky.dirt;
    if (!materials.has(key))
      materials.set(key, bind(textureLayout, [view(key)]));
    return materials.get(key);
  }
  const cityLight = sky.probe || environment(sky.panorama.image, 0.12);
  const maps = [sampler, view(cityLight), view(sky.dirt)];
  const globals = buffer(208, GPUBufferUsage.UNIFORM),
    mirrorGlobals = buffer(208, GPUBufferUsage.UNIFORM);
  const uniform = new Float32Array(52);
  uniform[44] = region.offset ?? 0;
  uniform[45] = region.horizon ?? 0;
  uniform[46] = away ? 1 : 0;
  new T.Color(region.water ?? 0x19505a).toArray(uniform, 48);
  const drawData = new Float32Array(32 * 1024);
  const transforms = new Float32Array(20 * 32768);
  const draws = buffer(drawData.byteLength, GPUBufferUsage.STORAGE);
  const instances = buffer(transforms.byteLength, GPUBufferUsage.STORAGE);
  const group = (data, reflection) =>
    bind(globalLayout, [
      { buffer: data },
      { buffer: draws },
      { buffer: instances },
      ...maps,
      reflection,
      view(sky.clouds),
      surfaceSampler,
    ]);
  // All three mirrors sample slices of a single wide rear camera.
  const rearGlobals = buffer(208, GPUBufferUsage.UNIFORM);
  let rear, rearMap, rearGroup;
  const mirrorGroup = group(mirrorGlobals, view(sky.dirt));
  let frame, mirror, sceneGroup, filmGroup, reflectCamera;
  function target(width, height) {
    const size = [
      Math.max(1, Math.floor(width)),
      Math.max(1, Math.floor(height)),
    ];
    const color = device.createTexture({
      size,
      format,
      usage:
        GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    });
    const depth = device.createTexture({
      size,
      format: "depth24plus",
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    });
    const view = color.createView();
    return {
      view,
      pass: {
        colorAttachments: [
          { view, loadOp: "clear", storeOp: "store", clearValue: [0, 0, 0, 1] },
        ],
        depthStencilAttachment: {
          view: depth.createView(),
          depthLoadOp: "clear",
          depthStoreOp: "discard",
          depthClearValue: 1,
        },
      },
      destroy() {
        color.destroy();
        depth.destroy();
      },
    };
  }
  function resize(width, height, budget) {
    frame?.destroy();
    mirror?.destroy();
    frame = target(width, height);
    const scale = budget ? 0.38 : 0.52;
    mirror = target(width * scale, height * scale);
    sceneGroup = group(globals, mirror.view);
    rearGroup = group(rearGlobals, mirror.view);
    filmGroup = bind(output.getBindGroupLayout(0), [frame.view, sampler]);
  }
  function vertices(g) {
    const { position, normal, uv, color } = g.attributes;
    let entry = geometry.get(g);
    if (entry?.version === position.version && entry.colorVersion === color?.version) return entry;
    if (!entry) {
      const data = new Float32Array(11 * position.count);
      const v = buffer(data.byteLength, GPUBufferUsage.VERTEX);
      const index = g.index;
      let ib;
      if (index) {
        const indices =
          index.array.byteLength % 4
            ? new Uint16Array(index.count + 1)
            : index.array;
        if (indices !== index.array) indices.set(index.array);
        ib = buffer(indices.byteLength, GPUBufferUsage.INDEX);
        queue.writeBuffer(ib, 0, indices);
      }
      entry = {
        data,
        v,
        ib,
        indexType: index?.array.BYTES_PER_ELEMENT === 4 ? "uint32" : "uint16",
        count: index?.count ?? position.count,
      };
      geometry.set(g, entry);
      g.addEventListener("dispose", () => {
        v.destroy();
        ib?.destroy();
        geometry.delete(g);
      });
    }
    const a = entry.data;
    for (let i = 0, j = 0; i < position.count; i++, j += 11) {
      a[j] = position.getX(i);
      a[j + 1] = position.getY(i);
      a[j + 2] = position.getZ(i);
      a[j + 3] = normal?.getX(i) ?? 0;
      a[j + 4] = normal?.getY(i) ?? 1;
      a[j + 5] = normal?.getZ(i) ?? 0;
      a[j + 6] = uv?.getX(i) ?? 0;
      a[j + 7] = uv?.getY(i) ?? 0;
      a[j + 8] = color?.getX(i) ?? 1;
      a[j + 9] = color?.getY(i) ?? 1;
      a[j + 10] = color?.getZ(i) ?? 1;
    }
    entry.version = position.version;
    entry.colorVersion = color?.version;
    queue.writeBuffer(entry.v, 0, a);
    return entry;
  }
  const batches = { solid: [], sky: [], alpha: [], add: [], line: [] };
  let n = 0,
    total = 0;
  function submit(o, m, g, first = 0, count = g.count) {
    const amount = o.isInstancedMesh ? o.count : 1;
    if (!amount || !m.visible || !m.opacity || !count) return;
    const tex = m.userData.texture || m.map;
    const kind =
      m.userData.surface ?? (m.isMeshBasicMaterial || o.isLine ? 0 : 1);
    const offset = 32 * n;
    o.matrixWorld.toArray(drawData, offset);
    m.color.toArray(drawData, offset + 16);
    drawData[offset + 19] = m.opacity;
    drawData[offset + 20] = kind;
    drawData[offset + 21] = m.metalness ?? 0;
    drawData[offset + 22] = m.roughness ?? 1;
    drawData[offset + 23] =
      m.isMeshStandardMaterial && m.roughness < 0.65 ? m.envMapIntensity : 0;
    drawData[offset + 24] = m.alphaTest;
    drawData[offset + 25] = m.emissiveMap ? m.emissiveIntensity : 0;
    drawData[offset + 26] = m.vertexColors ? 1 : 0;
    drawData[offset + 27] = m.fog ? 1 : 0;
    drawData[offset + 28] = m.userData.roadScale ?? tex?.offset.x ?? 0;
    drawData[offset + 29] = m.userData.baseHeight ?? tex?.offset.y ?? 0;
    drawData[offset + 30] = tex ? 1 : 0;
    drawData[offset + 31] = m.side === T.DoubleSide ? 1 : 0;
    const matrices = o.instanceMatrix?.array,
      colors = o.instanceColor?.array;
    for (let i = 0, j = 20 * total; i < amount; i++, j += 20) {
      if (matrices)
        for (let k = 0; k < 16; k++) transforms[j + k] = matrices[i * 16 + k];
      else identity.toArray(transforms, j);
      transforms[j + 16] = colors?.[i * 3] ?? 1;
      transforms[j + 17] = colors?.[i * 3 + 1] ?? 1;
      transforms[j + 18] = colors?.[i * 3 + 2] ?? 1;
      transforms[j + 19] = n;
    }
    const mode =
      kind === 5
        ? "sky"
        : o.isLine
          ? "line"
          : !m.transparent
            ? "solid"
            : m.blending === T.AdditiveBlending
              ? "add"
              : "alpha";
    batches[mode].push({
      g,
      first,
      count,
      amount,
      base: total,
      map: m.userData.rear ? rearMap : textureGroup(tex),
      behind: o.layers.isEnabled(0) && !m.userData.rear,
      reflect: (kind < 6 || kind === 9) && o.layers.isEnabled(0),
    });
    n++;
    total += amount;
  }
  function collect(o) {
    if (!o.geometry || !o.material || o.count === 0) return;
    const g = vertices(o.geometry);
    if (Array.isArray(o.material)) {
      for (const { start, count, materialIndex } of o.geometry.groups)
        submit(o, o.material[materialIndex], g, start, count);
    } else submit(o, o.material, g);
  }
  function draw(encoder, cam, state, mirrored, back = false) {
    vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    if (mirrored) reflected.copy(vp);
    vp.toArray(uniform);
    reflected.toArray(uniform, 16);
    cam.position.toArray(uniform, 32);
    uniform[36] = state.t;
    uniform[37] = state.cloudCover;

    scene.fog.color.toArray(uniform, 40);
    uniform[43] = scene.fog.density;
    queue.writeBuffer(
      back ? rearGlobals : mirrored ? mirrorGlobals : globals,
      0,
      uniform,
    );
    const pass = encoder.beginRenderPass(
      back ? rear.pass : mirrored ? mirror.pass : frame.pass,
    );
    pass.setBindGroup(
      0,
      back ? rearGroup : mirrored ? mirrorGroup : sceneGroup,
    );
    for (const mode in batches) {
      if (!batches[mode].length) continue;
      const name = mode === "sky" ? "solid" : mode;
      passes[name] ??= pipeline(name);
      pass.setPipeline(passes[name]);
      for (const {
        g,
        first,
        count,
        amount,
        base,
        map,
        reflect,
        behind,
      } of batches[mode]) {
        if ((mirrored && !reflect) || (back && !behind)) continue;
        pass.setVertexBuffer(0, g.v);
        pass.setBindGroup(1, map);
        if (g.ib) {
          pass.setIndexBuffer(g.ib, g.indexType);
          pass.drawIndexed(count, amount, first, 0, base);
        } else pass.draw(count, amount, first, base);
      }
    }
    pass.end();
  }
  return {
    resize,
    mirror(cam) {
      reflectCamera = cam;
    },
    render(camera, state, rearCamera) {
      if (rearCamera && !rear) {
        rear = target(480, 128);
        rearMap = bind(textureLayout, [rear.view]);
      }
      scene.updateMatrixWorld();
      n = total = 0;
      for (const key in batches) batches[key].length = 0;
      scene.traverseVisible(collect);
      queue.writeBuffer(draws, 0, drawData, 0, n * 32);
      queue.writeBuffer(instances, 0, transforms, 0, total * 20);
      const commands = device.createCommandEncoder();
      if (reflectCamera) {
        draw(commands, reflectCamera, state, true);
        reflectCamera = null;
      }
      if (rearCamera) draw(commands, rearCamera, state, false, true);
      draw(commands, camera, state, false);
      const pass = commands.beginRenderPass({
        colorAttachments: [
          {
            view: context.getCurrentTexture().createView(),
            loadOp: "clear",
            storeOp: "store",
          },
        ],
      });
      pass.setPipeline(output);
      pass.setBindGroup(0, filmGroup);
      pass.draw(3);
      pass.end();
      queue.submit([commands.finish()]);
    },
    release() {
      frame?.destroy();
      mirror?.destroy();
      rear?.destroy();
      rear = rearMap = null;
      frame = mirror = null;
    },
  };
}
