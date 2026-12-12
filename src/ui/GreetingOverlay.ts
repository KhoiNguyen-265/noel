import { CardConfig } from '../config/palette';
import { TimelineState, clamp } from '../config/timeline';

export function computeTypedGreetingLines(
  lines: [string, string, string],
  wishProgress: number
): [string, string, string] {
  const totalChars = lines[0].length + lines[1].length + lines[2].length;
  if (totalChars === 0 || wishProgress <= 0) return ['', '', ''];

  let remaining = Math.floor(clamp(wishProgress, 0, 1) * totalChars);
  const out: [string, string, string] = ['', '', ''];

  for (let i = 0; i < 3; i++) {
    const len = lines[i].length;
    if (remaining <= 0) break;
    const take = Math.min(len, remaining);
    out[i] = lines[i].slice(0, take);
    remaining -= take;
  }
  return out;
}

export class GreetingOverlay {
  private container: HTMLElement;
  private recipientEl: HTMLElement;
  private titleEl: HTMLElement;
  private linesEl: HTMLElement;
  private senderEl: HTMLElement;
  private signatureEl: HTMLElement;
  private config: CardConfig;
  private lastRenderKey = '';

  constructor(initialConfig: CardConfig) {
    this.container = document.getElementById('greeting-overlay')!;
    this.recipientEl = document.getElementById('greeting-recipient')!;
    this.titleEl = document.getElementById('greeting-title')!;
    this.linesEl = document.getElementById('greeting-lines')!;
    this.senderEl = document.getElementById('greeting-sender')!;
    this.signatureEl = this.container.querySelector('.club-signature')!;
    this.config = initialConfig;
    this.applyConfig(initialConfig);
  }

  public applyConfig(config: CardConfig): void {
    this.config = config;
    this.titleEl.textContent = config.title || 'Giáng Sinh An Lành';

    if (config.recipient.trim()) {
      this.recipientEl.textContent = `Gửi ${config.recipient.trim()},`;
      this.recipientEl.classList.remove('hidden');
    } else {
      this.recipientEl.textContent = '';
      this.recipientEl.classList.add('hidden');
    }

    if (config.sender.trim()) {
      this.senderEl.textContent = `— Từ ${config.sender.trim()}`;
      this.senderEl.classList.remove('hidden');
    } else {
      this.senderEl.textContent = '';
      this.senderEl.classList.add('hidden');
    }

    this.lastRenderKey = '';
  }

  public update(state: TimelineState): void {
    const tp = state.titleProgress;
    const visible = tp > 0.01;
    this.container.style.visibility = visible ? 'visible' : 'hidden';
    this.container.style.opacity = String(tp);
    this.container.style.pointerEvents = visible ? 'auto' : 'none';
    this.container.style.transform = `translateY(${(1 - tp) * 14}px)`;

    const typed = computeTypedGreetingLines(this.config.lines, state.wishProgress);
    const isTyping = state.wishProgress > 0 && state.wishProgress < 0.995;
    const key = `${typed.join('|')}:${isTyping ? 1 : 0}:${this.config.sender}`;
    if (key !== this.lastRenderKey) {
      this.lastRenderKey = key;
      const lastNonEmpty = typed[2] ? 2 : typed[1] ? 1 : 0;
      this.linesEl.innerHTML = typed
        .map((txt, idx) => {
          const cursor = isTyping && idx === lastNonEmpty ? '<span class="wish-cursor">|</span>' : '';
          return `<p class="greeting-line">${this.escapeHTML(txt)}${cursor}</p>`;
        })
        .join('');
    }

    const sigAlpha = clamp((state.wishProgress - 0.65) / 0.35, 0, 1);
    this.senderEl.style.opacity = String(sigAlpha);
    this.signatureEl.style.opacity = String(clamp((tp - 0.25) / 0.75, 0, 1));
  }

  private escapeHTML(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
