export const DURATION = 22.0;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function easeOutCubic(x: number): number {
  const t = clamp(x, 0, 1);
  return 1 - Math.pow(1 - t, 3);
}

export function easeInOutCubic(x: number): number {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeOutQuart(x: number): number {
  const t = clamp(x, 0, 1);
  return 1 - Math.pow(1 - t, 4);
}

export function easeInOutQuart(x: number): number {
  const t = clamp(x, 0, 1);
  return t < 0.5 ? 8 * t * t * t * t : 1 - Math.pow(-2 * t + 2, 4) / 2;
}

export interface CodeLineSpec {
  num: string;
  code: string;
  startTime: number;
  endTime: number;
}

export interface SceneDefinition {
  id: number;
  name: string;
  startTime: number;
  endTime: number;
  comment: string;
  lines: CodeLineSpec[];
}

export const SCENES: SceneDefinition[] = [
  {
    id: 1,
    name: 'Xuyên cổng sao',
    startTime: 0.0,
    endTime: 2.35,
    comment: '// Xuyên cổng sao xanh ngọc',
    lines: [
      { num: '03', code: 'const portal = crossGate(t);', startTime: 0.05, endTime: 1.25 },
    ],
  },
  {
    id: 2,
    name: 'Mở hộp quà & dựng cây',
    startTime: 2.35,
    endTime: 5.25,
    comment: '// Mở hộp quà & kết tinh cành thông',
    lines: [
      { num: '04', code: 'const lid = openGift(t);', startTime: 2.35, endTime: 3.1 },
      { num: '05', code: 'const pine = formTree(t);', startTime: 3.15, endTime: 4.5 },
    ],
  },
  {
    id: 3,
    name: 'Hộp quà hóa bụi sao',
    startTime: 5.25,
    endTime: 8.0,
    comment: '// Hộp quà hóa luồng bụi sao vào cây',
    lines: [
      { num: '06', code: 'const flecks = unwrapGift(t);', startTime: 5.3, endTime: 6.4 },
    ],
  },
  {
    id: 4,
    name: 'Nạp băng & Nổ pha lê',
    startTime: 8.0,
    endTime: 11.4,
    comment: '// Nạp băng tinh & bung vòng pha lê',
    lines: [
      { num: '07', code: 'const charge = chargeIce(t);', startTime: 8.0, endTime: 8.75 },
      { num: '08', code: 'const dust = scatter(t);', startTime: 8.8, endTime: 10.1 },
    ],
  },
  {
    id: 5,
    name: 'Tụ tuyết tái tạo cây',
    startTime: 11.4,
    endTime: 14.3,
    comment: '// Tụ tuyết kết lại tán thông',
    lines: [
      { num: '09', code: 'const snow = gather(t);', startTime: 11.45, endTime: 13.1 },
    ],
  },
  {
    id: 6,
    name: 'Dải lụa & Thắp trái tim',
    startTime: 14.3,
    endTime: 17.0,
    comment: '// Dải sáng quấn cây & thắp trái tim',
    lines: [
      { num: '10', code: 'const silk = windRibbon(t);', startTime: 14.35, endTime: 15.8 },
      { num: '11', code: 'const heart = lightHeart(t);', startTime: 15.85, endTime: 16.8 },
    ],
  },
  {
    id: 7,
    name: 'Lời chúc & Nhịp đập',
    startTime: 17.0,
    endTime: 22.0,
    comment: '// Viết lời chúc & nhịp đập êm dịu',
    lines: [
      { num: '12', code: 'const ink = writeWish(t);', startTime: 16.85, endTime: 18.2 },
      { num: '13', code: 'const beat = pulseHeart(t);', startTime: 18.4, endTime: 19.45 },
    ],
  },
];

export const ALL_CODE_LINES: CodeLineSpec[] = SCENES.flatMap((s) => s.lines);

export interface TimelineState {
  t: number;
  scene: SceneDefinition;
  // Scene 1: Massive 2-ring portal center fly-through (0.0 -> 1.72s)
  portalAlpha: number;
  portalZoom: number;
  // Scene 1->2: Dark high-contrast S-spiral -> horizontal galaxy wings (1.18 -> 3.05s)
  vortexStrength: number;
  vortexPhase: number;
  warpStrength: number;
  // Delicate thin organic shockwave ring (1.62 -> 2.38s)
  shockwaveProgress: number;
  centerOrbAlpha: number;
  // Scene 2-3: Compact gift box enters (1.42 -> 2.35s), opens (2.50 -> 3.00s), comet spirals (2.82 -> 5.15s), dissolves into stardust stream (5.28 -> 6.55s)
  giftEnter: number;
  giftVisible: number;
  giftOpen: number;
  giftUnwrap: number;
  giftStreamProgress: number;
  cometProgress: number;
  // Scene 2: Disc -> sphere -> lush forming bush (3.80s) -> locked-in feathery pine (4.22s)
  burstToTree: number;
  treePresence: number;
  // Scene 4-5: Charge (7.95 -> 8.72s) -> Swell+Tapered Arc Rings+Chunky Crystals (8.48 -> 11.25s) -> Bottom-to-top Gather (11.25 -> 13.55s)
  chargeIce: number;
  shatterRingT: number;
  scatterFactor: number;
  gatherFactor: number;
  // Particle/leaf morph weights (sum = 1.0)
  wBurst: number;
  wTree: number;
  wScatter: number;
  // Scene 6-7: Subtle poise shift (14.9 -> 16.3s), Occluded Silk Ribbon (14.45 -> 16.65s), Star -> Heart (16.05 -> 16.80s)
  treeShift: number;
  ribbonProgress: number;
  starOpacity: number;
  heartReveal: number;
  beatPulse: number;
  // Refined right-third greeting typography
  titleProgress: number;
  wishProgress: number;
}

/**
 * Calm, natural cardiac lub-dub pulse (used ONLY for gentle heart scale breathing — ZERO blinding strobe!).
 */
export function computeBeatPulse(t: number): number {
  if (t < 17.0) return 0;
  const env = smoothstep(17.0, 17.8, t);
  const period = 1.18;
  const phase = ((t - 17.0) % period) / period;
  const lub = Math.exp(-Math.pow((phase - 0.14) / 0.068, 2));
  const dub = 0.62 * Math.exp(-Math.pow((phase - 0.34) / 0.075, 2));
  return env * clamp(lub + dub, 0, 1);
}

export function getSceneAtTime(t: number): SceneDefinition {
  const clamped = clamp(t, 0, DURATION);
  for (let i = SCENES.length - 1; i >= 0; i--) {
    if (clamped >= SCENES[i].startTime) return SCENES[i];
  }
  return SCENES[0];
}

export function getTimelineState(rawT: number): TimelineState {
  const t = clamp(rawT, 0, DURATION);
  const scene = getSceneAtTime(t);

  // Scene 1: 2-ring crystal portal center fly-through — exits cleanly BEFORE t=1.72s (ZERO leftover rings at 1.80s!)
  const portalZoom = clamp(t / 1.72, 0, 1);
  const portalAlpha = smoothstep(0.0, 0.14, t) * (1 - smoothstep(1.48, 1.72, t));

  // Scene 1->2: Dark moody S-spiral nebula (1.2->1.95s) unwinding into horizontal Milky-Way wings (2.05->2.85s)
  const vortexStrength = smoothstep(1.16, 1.72, t) * (1 - smoothstep(2.65, 3.08, t));
  const vortexPhase = smoothstep(1.65, 2.35, t);
  const warpStrength = smoothstep(0.85, 1.50, t) * (1 - smoothstep(2.60, 3.05, t));

  // Delicate ultra-thin organic shockwave ring (1.62 -> 2.38s)
  const shockwaveProgress = clamp((t - 1.62) / 0.76, 0, 1);

  // Crisp glowing white-jade center energy orb after diamond dissolves (1.52 -> 3.30s)
  const centerOrbAlpha = smoothstep(1.48, 1.78, t) * (1 - smoothstep(2.90, 3.35, t));

  // Compact Jewel Gift Box: glides in (1.42 -> 2.35s), pops open (2.50 -> 3.00s), dissolves into stardust stream (5.28 -> 6.55s)
  const giftEnter = easeOutCubic(clamp((t - 1.42) / 0.93, 0, 1));
  const giftAppear = smoothstep(1.38, 1.74, t);
  const giftOpen = easeOutCubic(clamp((t - 2.50) / 0.50, 0, 1));
  const giftUnwrap = smoothstep(5.32, 5.88, t);
  const giftVisible = giftAppear * (1 - giftUnwrap);
  const giftStreamProgress = clamp((t - 5.26) / 1.32, 0, 1);

  // Spiral sculpting comet launches out of open gift box (2.82 -> 5.15s — reaches top star peak by 4.45s!)
  const cometProgress = clamp((t - 2.82) / 2.33, 0, 1);

  // Scene 2: Disc cloud (2.7->3.2s) -> dense sphere (3.5s) -> lush forming bush (3.8s!) -> crisp tree (4.22s!)
  const treePresence = smoothstep(1.88, 2.52, t);
  const burstToTree = easeInOutCubic(clamp((t - 2.90) / 1.32, 0, 1));

  // Scene 4-5: Full-360° charge (7.95->8.72s) -> C-infinity continuous shatter (8.50->10.15s, ZERO velocity kink!) -> Gather (11.25->13.55s)
  const chargeIce = smoothstep(7.95, 8.66, t) * (1 - smoothstep(8.72, 9.10, t));
  const shatterRingT = clamp((t - 8.55) / 1.38, 0, 1);

  // Single C-infinity monotonic curve: smooth organic swell -> peak blast -> graceful zero-G coast (ZERO brake or snap at 8.85s!)
  const rawU = clamp((t - 8.50) / 1.65, 0, 1);
  const skew = 1.0 - Math.pow(1.0 - rawU, 2.2);
  const scatterIn = skew * skew * (3.0 - 2.0 * skew);

  // Gather completes briskly so by t=13.00s the tree silhouette is already clearly built from bottom up!
  const gatherIn = easeInOutCubic(clamp((t - 11.25) / 2.30, 0, 1));

  let wBurst = 1 - burstToTree;
  let wTree = burstToTree;
  let wScatter = 0;

  if (t >= 8.50 && t < 11.25) {
    wBurst = 0;
    wTree = 1 - scatterIn;
    wScatter = scatterIn;
  } else if (t >= 11.25) {
    wBurst = 0;
    wTree = gatherIn;
    wScatter = 1 - gatherIn;
  }

  const scatterFactor = scatterIn * (1 - gatherIn);

  // Scene 6-7: Subtle poise shift (14.9->16.3s), Occluded Silk Ribbon (14.45->16.65s)
  const treeShift = easeInOutCubic(clamp((t - 14.90) / 1.45, 0, 1));
  const ribbonProgress = easeInOutCubic(clamp((t - 14.45) / 2.15, 0, 1));

  // 6-Pointed Star Topper (4.15 -> 16.45s, dips during shatter 8.55 -> 13.35s)
  const starIn = smoothstep(4.10, 4.55, t);
  const starDip = 1 - smoothstep(8.55, 8.90, t) * (1 - smoothstep(13.00, 13.55, t));
  const starOut = 1 - smoothstep(16.05, 16.50, t);
  const starOpacity = starIn * starDip * starOut;

  // Hollow Sparkling Heart Topper (16.12 -> 16.82s)
  const heartReveal = easeOutCubic(clamp((t - 16.12) / 0.70, 0, 1));
  const beatPulse = computeBeatPulse(t);

  // Greeting Typography (15.35 -> 16.55s title, 16.10 -> 19.55s wishes)
  const titleProgress = easeOutCubic(clamp((t - 15.35) / 1.20, 0, 1));
  const wishProgress = clamp((t - 16.10) / 3.45, 0, 1);

  return {
    t,
    scene,
    portalAlpha,
    portalZoom,
    vortexStrength,
    vortexPhase,
    warpStrength,
    shockwaveProgress,
    centerOrbAlpha,
    giftEnter,
    giftVisible,
    giftOpen,
    giftUnwrap,
    giftStreamProgress,
    cometProgress,
    burstToTree,
    treePresence,
    chargeIce,
    shatterRingT,
    scatterFactor,
    gatherFactor: gatherIn,
    wBurst,
    wTree,
    wScatter,
    treeShift,
    ribbonProgress,
    starOpacity,
    heartReveal,
    beatPulse,
    titleProgress,
    wishProgress,
  };
}
