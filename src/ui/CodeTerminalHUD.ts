import { ALL_CODE_LINES, CodeLineSpec, TimelineState, clamp } from '../config/timeline';

export interface RenderedCodeLine {
  num: string;
  visibleText: string;
  isActive: boolean;
  showCursor: boolean;
}

export function getVisibleCodeLines(t: number): {
  comment: string;
  timerText: string;
  lines: RenderedCodeLine[];
} {
  // Show a sliding window of up to 4 lines that have started (or first line at t=0)
  const started: CodeLineSpec[] = ALL_CODE_LINES.filter((line) => t >= line.startTime - 0.08);
  const pool = started.length > 0 ? started : [ALL_CODE_LINES[0]];
  const windowLines = pool.slice(-4);

  const rendered: RenderedCodeLine[] = windowLines.map((spec, idx) => {
    const isLast = idx === windowLines.length - 1;
    const dur = Math.max(0.15, spec.endTime - spec.startTime);
    const prog = clamp((t - spec.startTime) / dur, 0, 1);
    const charCount = Math.floor(prog * spec.code.length);
    const visibleText = spec.code.slice(0, charCount);
    const isTyping = t >= spec.startTime && t <= spec.endTime + 0.35;
    return {
      num: spec.num,
      visibleText,
      isActive: isLast,
      showCursor: isLast && (isTyping || Math.floor(t * 2.2) % 2 === 0),
    };
  });

  return {
    comment: '',
    timerText: `${t.toFixed(1).padStart(4, '0')} s`,
    lines: rendered,
  };
}

function highlightCodeHTML(text: string): string {
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  return escaped
    .replace(/\b(const)\b/g, '<span class="tok-kw">$1</span>')
    .replace(/([a-zA-Z0-9_]+)(?=\()/g, '<span class="tok-fn">$1</span>')
    .replace(/\((t)\)/g, '(<span class="tok-arg">$1</span>)');
}

export class CodeTerminalHUD {
  private timerEl: HTMLElement;
  private commentEl: HTMLElement;
  private linesEl: HTMLElement;
  private lastKey = '';

  constructor() {
    this.timerEl = document.getElementById('hud-timer')!;
    this.commentEl = document.getElementById('hud-comment')!;
    this.linesEl = document.getElementById('hud-lines')!;
  }

  public update(state: TimelineState): void {
    const info = getVisibleCodeLines(state.t);
    this.timerEl.textContent = info.timerText;
    this.commentEl.textContent = state.scene.comment;

    const key = info.lines
      .map((l) => `${l.num}:${l.visibleText}:${l.showCursor ? 1 : 0}`)
      .join('|');
    if (key === this.lastKey) return;
    this.lastKey = key;

    this.linesEl.innerHTML = info.lines
      .map((line) => {
        const prefixBar = line.isActive ? '<span class="hud-active-bar">|</span>' : '<span class="hud-active-bar spacer"> </span>';
        const cursor = line.showCursor ? '<span class="hud-cursor">|</span>' : '';
        const activeClass = line.isActive ? ' active' : '';
        return `<div class="hud-line${activeClass}">${prefixBar}<span class="hud-ln">${line.num}</span><span class="hud-code">${highlightCodeHTML(line.visibleText)}${cursor}</span></div>`;
      })
      .join('');
  }
}
