// Original interpretations with arcade tuning. Dimensions are in game metres.
// Shape: length, width, roof height, wheelbase, tire radius, belt height,
// start/end of windshield, start/end of rear glass, nose and deck heights.
function model(id, make, name, engine, layout, color, shape, tuning, features) {
  const [
    length,
    width,
    height,
    base,
    radius,
    belt,
    windshield,
    roof,
    pillar,
    rear,
    nose,
    deck,
  ] = shape;
  const [accel, limit, grip, pulses] = tuning;
  return {
    id,
    make,
    name,
    engine,
    layout,
    color,
    length,
    width,
    height,
    base,
    radius,
    belt,
    windshield,
    roof,
    pillar,
    rear,
    nose,
    deck,
    accel,
    limit,
    grip,
    pulses,
    track: width / 2 - radius * 0.34,
    ...features,
  };
}

export const fleet = [
  model(
    "r34",
    "Nissan",
    "Skyline GT-R R34",
    "Twin-turbo I6",
    "AWD",
    0x2065ed,
    [
      4.61, 1.87, 1.36, 2.665, 0.342, 0.925, -1.01, -0.32, 0.61, 1.35, 0.768,
      0.964,
    ],
    [13.1, 85, 1.04, 3],
    { lights: "rings", wing: 0.24, pipe: [-0.64], boxy: true },
  ),
  model(
    "a80",
    "Toyota",
    "Supra Mk IV",
    "Twin-turbo I6",
    "RWD",
    0xff580b,
    [
      4.53, 1.89, 1.27, 2.55, 0.344, 0.894, -1.02, -0.23, 0.41, 1.64, 0.646,
      0.884,
    ],
    [12.8, 84, 0.99, 3],
    { lights: "quad", wing: 0.335, pipe: [-0.6], round: true },
  ),
  model(
    "fd",
    "Mazda",
    "RX-7 FD",
    "Twin-rotor turbo",
    "RWD",
    0xffc319,
    [
      4.32, 1.8, 1.23, 2.43, 0.326, 0.833, -0.9, -0.13, 0.38, 1.49, 0.623,
      0.835,
    ],
    [11.8, 78, 1.02, 2],
    {
      lights: "rotary",
      wing: 0.16,
      pipe: [-0.62, -0.5],
      round: true,
      pop: true,
    },
  ),
  model(
    "nsx",
    "Honda",
    "NSX NA1",
    "V6",
    "RWD",
    0xee1826,
    [
      4.43, 1.86, 1.18, 2.53, 0.325, 0.815, -1.23, -0.48, 0.37, 1.24, 0.595,
      0.853,
    ],
    [11.9, 79, 1.11, 3],
    { lights: "wrap", wing: 0.115, pipe: [-0.61, 0.61], pop: true, mid: true },
  ),
  model(
    "s15",
    "Nissan",
    "Silvia S15",
    "Turbo I4",
    "RWD",
    0xd5e1e8,
    [
      4.46, 1.8, 1.28, 2.525, 0.321, 0.875, -1.04, -0.34, 0.49, 1.33, 0.693,
      0.911,
    ],
    [11.2, 76, 0.96, 2],
    { lights: "blade", wing: 0.055, pipe: [-0.62] },
  ),
  model(
    "ae86",
    "Toyota",
    "Sprinter Trueno",
    "I4",
    "RWD",
    0xf8f6eb,
    [4.2, 1.69, 1.3, 2.4, 0.298, 0.848, -0.88, -0.27, 0.66, 1.8, 0.711, 0.906],
    [9.3, 66, 0.94, 2],
    {
      lights: "retro",
      wing: 0.08,
      pipe: [-0.5],
      boxy: true,
      pop: true,
      panda: true,
    },
  ),
  model(
    "sti",
    "Subaru",
    "WRX STI",
    "Turbo flat-four",
    "AWD",
    0x2065ed,
    [
      4.55, 1.84, 1.444, 2.64, 0.347, 0.975, -1.18, -0.44, 0.795, 1.46, 0.791,
      0.99,
    ],
    [12.2, 77, 1.14, 2],
    {
      lights: "split",
      wing: 0.35,
      pipe: [-0.68, -0.56, 0.56, 0.68],
      doors: 4,
      scoop: true,
    },
  ),
  model(
    "ek9",
    "Honda",
    "Civic Type R EK9",
    "I4",
    "FWD",
    0xfaf7f0,
    [
      4.13, 1.72, 1.367, 2.62, 0.305, 0.866, -1.12, -0.38, 1.32, 1.938, 0.666,
      0.883,
    ],
    [9.9, 68, 1.05, 2],
    { lights: "hatch", wing: 0.045, pipe: [0.51], hatch: true },
  ),
  model(
    "r35",
    "Nissan",
    "GT-R R35",
    "Twin-turbo V6",
    "AWD",
    0x6c7581,
    [
      4.71, 1.95, 1.37, 2.78, 0.363, 0.975, -1.04, -0.33, 0.54, 1.55, 0.765,
      1.02,
    ],
    [14.6, 89, 1.13, 3],
    { lights: "rings", wing: 0.14, pipe: [-0.72, -0.55, 0.55, 0.72] },
  ),
  model(
    "gt3",
    "Porsche",
    "911 GT3",
    "Flat-six",
    "RWD",
    0x39c5ed,
    [
      4.55, 1.94, 1.274, 2.46, 0.352, 0.878, -1.145, -0.52, 0.23, 1.61, 0.674,
      0.842,
    ],
    [13.6, 88, 1.16, 3],
    {
      lights: "strip",
      wing: 0.29,
      pipe: [-0.093, 0.093],
      round: true,
      oval: true,
    },
  ),
  model(
    "mustang",
    "Ford",
    "Mustang GT",
    "V8",
    "RWD",
    0x12836a,
    [
      4.79, 1.97, 1.368, 2.72, 0.354, 0.977, -0.899, -0.147, 0.52, 1.54, 0.827,
      0.963,
    ],
    [12.4, 82, 0.98, 4],
    {
      lights: "triple",
      wing: 0.054,
      pipe: [-0.7, -0.555, 0.555, 0.7],
      boxy: true,
    },
  ),
  model(
    "evo",
    "Mitsubishi",
    "Lancer Evo IX",
    "Turbo I4",
    "AWD",
    0xc01b33,
    [
      4.49, 1.81, 1.409, 2.625, 0.336, 0.919, -1.12, -0.398, 0.73, 1.415, 0.753,
      0.944,
    ],
    [12.1, 76, 1.12, 2],
    { lights: "evo", wing: 0.334, pipe: [0.612], doors: 4, boxy: true },
  ),
  model(
    "aurora",
    "Apex",
    "Aurora V12",
    "V12",
    "RWD",
    0x8492a2,
    [4.98, 2.19, 1.16, 2.84, 0.381, 0.84, -1.32, -0.44, 0.32, 1.51, 0.61, 0.89],
    [15.7, 115, 1.08, 6],
    { highSpeedThrust: 7, pipe: [-0.108, 0.108] },
  ),
  model("formula","Apex","Formula 01","Hybrid V6","RWD",0xf02032,
    [5.54,2,1,3.56,.362,.56,-.91,-.55,.31,1.32,.36,.59],
    [19,125,1.32,3],{highSpeedThrust:8,formula:true,track:.828,pipe:[0]}),
];

// Keep traffic indices independent of the garage order.
export const garageCars = ["aurora","formula"]
  .map(id=>fleet.find(v=>v.id===id));
export const rimStyles=["Turbine","Five spoke","Split Y","Classic"];
export const compounds=["Street","Sport","Slick"];
export function tireGrip(base,setup,wet){
  const tire=setup.tire===2?1.095-.24*wet:setup.tire===1?1.045-.058*wet:1;
  return base.grip*tire;
}
export function buildSpec(base,setup,wet){
  return {...base,accel:base.accel*(1+.065*(setup.engine-1)),
    limit:base.limit*(1+.022*(setup.engine-1)),grip:tireGrip(base,setup,wet),
    braking:1+.085*(setup.brakes-1)};
}

export const commuter = model(
  "sedan",
  "City",
  "Sedan",
  "I4",
  "FWD",
  0x282934,
  [4.59, 1.81, 1.44, 2.68, 0.322, 0.936, -1.17, -0.46, 0.79, 1.54, 0.75, 0.964],
  [8, 60, 1, 2],
  { lights: "split", doors: 4, pipe: [0.58] },
);
export const shuttle = model(
  "van",
  "City",
  "Shuttle",
  "I4",
  "FWD",
  0xeeeeee,
  [4.78, 1.89, 1.89, 2.91, 0.336, 1.04, -1.83, -1.06, 1.93, 2.325, 0.885, 1.05],
  [7, 50, 1, 2],
  { lights: "hatch", doors: 4, pipe: [0.56], boxy: true, hatch: true },
);

export const paints = [
  ["Pearl", 0xfaf7f0],
  ["Obsidian", 0x1d222e],
  ["Titanium", 0x8492a2],
  ["Scarlet", 0xf02032],
  ["Tangerine", 0xff580b],
  ["Sunburst", 0xffc319],
  ["Lime", 0xd5fa2d],
  ["Jade", 0x12836a],
  ["Glacier", 0x39c5ed],
  ["Cobalt", 0x2065ed],
  ["Amethyst", 0x8653ed],
  ["Rose", 0xfa4197],
];

export function selectedModel(storage) {
  return Math.max(
    0,
    fleet.findIndex((v) => v.id === storage.getItem("apexdrive-car")),
  );
}
export function selectedColor(storage, v) {
  const color = storage.getItem("apexdrive-paint-" + v.id);
  return paints.find(([, hex]) => String(hex) === color)?.[1] ?? v.color;
}
