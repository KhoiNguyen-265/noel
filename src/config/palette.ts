export type AspectMode = '16:9' | '9:16' | 'free';

export interface WishPreset {
  id: number;
  label: string;
  title: string;
  lines: [string, string, string];
}

export interface CardConfig {
  recipient: string;
  sender: string;
  title: string;
  lines: [string, string, string];
  presetIndex: number;
  ratio: AspectMode;
  isCardViewer: boolean;
}

export const BRAND_PALETTE = {
  bgDeep: '#021318',
  bgOuter: '#010a0d',
  auroraDark: '#04353e',
  auroraTeal: '#086972',
  jadePrimary: '#00d8c0',
  jadeBright: '#1ae3d1',
  mintGlow: '#64ffea',
  iceCore: '#ecffff',
  whiteHot: '#ffffff',
} as const;

export const WISH_PRESETS: WishPreset[] = [
  {
    id: 0,
    label: 'Ấm áp (Gốc)',
    title: 'Giáng Sinh An Lành',
    lines: [
      'Mong những người bạn thương yêu mùa đông này đều bình an.',
      'Khi gửi lời chúc cho mọi người,',
      'đừng quên giữ lại một điều ước cho riêng mình nhé.',
    ],
  },
  {
    id: 1,
    label: 'Chất IT Club - HUMG',
    title: 'Giáng Sinh An Lành',
    lines: [
      'Chúc mùa đông này không bug, deploy mượt mà mọi dự án.',
      'Chúc những dòng code luôn sáng và nhiệt huyết chẳng phai.',
      'Cùng IT Club HUMG bứt phá thật rực rỡ nhé!',
    ],
  },
  {
    id: 2,
    label: 'CLB & RISE UP',
    title: 'Giáng Sinh An Lành',
    lines: [
      'Gửi ánh sáng xanh ngọc ấm áp tới đại gia đình IT Club.',
      'Cảm ơn vì một năm đồng hành, sáng tạo và hết mình.',
      'Mùa lễ hội trọn vẹn — cùng nhau RISE UP!',
    ],
  },
];

export function getDefaultCardConfig(): CardConfig {
  const preset = WISH_PRESETS[0];
  return {
    recipient: '',
    sender: '',
    title: preset.title,
    lines: [...preset.lines] as [string, string, string],
    presetIndex: 0,
    ratio: '16:9',
    isCardViewer: false,
  };
}

export function parseCardConfigFromURL(search: string): CardConfig {
  const config = getDefaultCardConfig();
  const params = new URLSearchParams(search);

  const presetRaw = params.get('preset');
  if (presetRaw !== null) {
    const idx = Number.parseInt(presetRaw, 10);
    if (!Number.isNaN(idx) && idx >= 0 && idx < WISH_PRESETS.length) {
      config.presetIndex = idx;
      config.title = WISH_PRESETS[idx].title;
      config.lines = [...WISH_PRESETS[idx].lines] as [string, string, string];
    }
  }

  const to = params.get('to');
  if (to !== null) config.recipient = to.slice(0, 50);

  const from = params.get('from');
  if (from !== null) config.sender = from.slice(0, 50);

  const title = params.get('title');
  if (title !== null && title.trim().length > 0) config.title = title.slice(0, 40);

  const linesParam = params.get('lines');
  if (linesParam !== null) {
    const split = linesParam.split('\n');
    config.lines = [
      (split[0] ?? '').slice(0, 85),
      (split[1] ?? '').slice(0, 85),
      (split[2] ?? '').slice(0, 85),
    ];
  } else {
    const l1 = params.get('l1');
    const l2 = params.get('l2');
    const l3 = params.get('l3');
    if (l1 !== null || l2 !== null || l3 !== null) {
      config.lines = [
        (l1 ?? config.lines[0]).slice(0, 85),
        (l2 ?? config.lines[1]).slice(0, 85),
        (l3 ?? config.lines[2]).slice(0, 85),
      ];
    }
  }

  const ratio = params.get('ratio');
  if (ratio === '16:9' || ratio === '9:16' || ratio === 'free') {
    config.ratio = ratio;
  }

  const cardFlag = params.get('card');
  if (cardFlag === '1' || cardFlag === 'true') {
    config.isCardViewer = true;
  }

  return config;
}

export function buildShareURL(config: CardConfig): string {
  const url = new URL(window.location.href);
  const params = new URLSearchParams();

  params.set('card', '1');
  if (config.ratio !== '16:9') params.set('ratio', config.ratio);
  params.set('preset', String(config.presetIndex));
  if (config.recipient.trim()) params.set('to', config.recipient.trim());
  if (config.sender.trim()) params.set('from', config.sender.trim());
  if (config.title.trim()) params.set('title', config.title.trim());
  params.set('lines', config.lines.join('\n'));

  url.search = params.toString();
  return url.toString();
}
