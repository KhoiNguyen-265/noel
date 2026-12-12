import { AspectMode, CardConfig } from '../config/palette';
import { DURATION, TimelineState, clamp } from '../config/timeline';
import { getVisibleCodeLines } from './CodeTerminalHUD';
import { computeTypedGreetingLines } from './GreetingOverlay';

export interface RecorderHooks {
  getAspectMode: () => AspectMode;
  getCardConfig: () => CardConfig;
  getWebGLCanvas: () => HTMLCanvasElement;
  renderFrameAt: (t: number, dt: number) => TimelineState;
  onProgress: (percent: number) => void;
  onComplete: () => void;
  onError: (msg: string) => void;
}

export class CompositeRecorder {
  private isRecording = false;
  private logoImg: HTMLImageElement;
  private logoLoaded = false;

  constructor() {
    this.logoImg = new Image();
    this.logoImg.crossOrigin = 'anonymous';
    this.logoImg.onload = () => {
      this.logoLoaded = true;
    };
    this.logoImg.src = '/itclub-logo.jpg';
  }

  public get active(): boolean {
    return this.isRecording;
  }

  public async recordFullTimeline(hooks: RecorderHooks): Promise<void> {
    if (this.isRecording) return;
    if (typeof MediaRecorder === 'undefined') {
      hooks.onError('Trình duyệt không hỗ trợ MediaRecorder để xuất video trực tiếp.');
      return;
    }

    this.isRecording = true;

    const mode = hooks.getAspectMode();
    const isPortrait = mode === '9:16';
    const outW = isPortrait ? 1080 : 1920;
    const outH = isPortrait ? 1920 : 1080;

    const compCanvas = document.createElement('canvas');
    compCanvas.width = outW;
    compCanvas.height = outH;
    const ctx = compCanvas.getContext('2d');
    if (!ctx) {
      this.isRecording = false;
      hooks.onError('Không thể khởi tạo Canvas 2D để ghép video.');
      return;
    }

    const mimeCandidates = [
      'video/webm;codecs=vp9',
      'video/webm;codecs=vp8',
      'video/webm',
    ];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) ?? '';
    const stream = compCanvas.captureStream(60);
    const recorder = new MediaRecorder(stream, {
      ...(mimeType ? { mimeType } : {}),
      videoBitsPerSecond: 10_000_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) chunks.push(ev.data);
    };

    const donePromise = new Promise<void>((resolve) => {
      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType || 'video/webm' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `ITClub-HUMG-Noel-${isPortrait ? '9x16' : '16x9'}.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 4000);
        resolve();
      };
    });

    recorder.start(150);

    const startWall = performance.now();
    let lastT = 0;

    const step = (now: number) => {
      if (!this.isRecording) return;
      const elapsed = (now - startWall) / 1000;
      const t = clamp(elapsed, 0, DURATION);
      const dt = Math.max(1 / 120, t - lastT);
      lastT = t;

      const state = hooks.renderFrameAt(t, dt);
      this.drawCompositeFrame(
        ctx,
        outW,
        outH,
        isPortrait,
        hooks.getWebGLCanvas(),
        state,
        hooks.getCardConfig()
      );

      hooks.onProgress(Math.round((t / DURATION) * 100));

      if (t < DURATION) {
        requestAnimationFrame(step);
      } else {
        // Hold final frame slightly for clean ending
        setTimeout(() => {
          recorder.stop();
          donePromise.then(() => {
            this.isRecording = false;
            hooks.onComplete();
          });
        }, 200);
      }
    };

    requestAnimationFrame(step);
  }

  private drawCompositeFrame(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    isPortrait: boolean,
    webglCanvas: HTMLCanvasElement,
    state: TimelineState,
    config: CardConfig
  ): void {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, w, h);

    // Draw WebGL canvas scaled to cover output canvas cleanly
    const srcW = webglCanvas.width;
    const srcH = webglCanvas.height;
    if (srcW > 0 && srcH > 0) {
      const srcAspect = srcW / srcH;
      const dstAspect = w / h;
      let drawW = w;
      let drawH = h;
      let dx = 0;
      let dy = 0;
      if (srcAspect > dstAspect) {
        drawH = h;
        drawW = h * srcAspect;
        dx = (w - drawW) / 2;
      } else {
        drawW = w;
        drawH = w / srcAspect;
        dy = (h - drawH) / 2;
      }
      ctx.drawImage(webglCanvas, dx, dy, drawW, drawH);
    }

    // 1. Draw Top-Left itclub_noel.js Terminal HUD
    this.drawTerminalHUD(ctx, w, isPortrait, state);

    // 2. Draw Vietnamese Greeting Overlay & Club Badge
    if (state.titleProgress > 0.01) {
      this.drawGreeting(ctx, w, h, isPortrait, state, config);
    }
  }

  private drawTerminalHUD(
    ctx: CanvasRenderingContext2D,
    w: number,
    isPortrait: boolean,
    state: TimelineState
  ): void {
    const scale = isPortrait ? w / 1080 : w / 1920;
    const padX = Math.round(44 * scale);
    const padY = Math.round(42 * scale);
    const cardW = Math.round((isPortrait ? 640 : 510) * scale);

    ctx.save();
    const innerX = padX + Math.round(12 * scale);
    const rightX = padX + cardW - Math.round(12 * scale);

    const codeInfo = getVisibleCodeLines(state.t);
    ctx.font = `500 ${Math.round(21 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = 'rgba(242, 255, 255, 0.92)';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('itclub_noel.js', innerX, padY + 24 * scale);

    ctx.textAlign = 'right';
    ctx.font = `400 ${Math.round(16 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = 'rgba(190, 235, 232, 0.65)';
    ctx.fillText(codeInfo.timerText, rightX, padY + 24 * scale);

    // Hairline divider (borderless floating editorial HUD)
    ctx.beginPath();
    ctx.moveTo(innerX, padY + 46 * scale);
    ctx.lineTo(rightX, padY + 46 * scale);
    ctx.strokeStyle = 'rgba(200, 255, 250, 0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Comment
    ctx.textAlign = 'left';
    ctx.font = `400 ${Math.round(16 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = 'rgba(130, 205, 200, 0.72)';
    ctx.fillText(state.scene.comment, innerX, padY + 72 * scale);

    // Code lines with left active indicator
    codeInfo.lines.forEach((line, idx) => {
      const ly = padY + (108 + idx * 26) * scale;
      ctx.font = `400 ${Math.round(16 * scale)}px "JetBrains Mono", monospace`;
      if (line.isActive) {
        ctx.fillStyle = '#1ae3d1';
        ctx.fillText('|', innerX - 10 * scale, ly);
      }
      ctx.fillStyle = 'rgba(128, 222, 215, 0.45)';
      ctx.fillText(line.num, innerX + 4 * scale, ly);

      ctx.fillStyle = line.isActive ? '#f4ffff' : 'rgba(208, 251, 250, 0.62)';
      const codeStr = line.visibleText + (line.showCursor ? '|' : '');
      ctx.fillText(codeStr, innerX + 38 * scale, ly);
    });

    ctx.restore();
  }

  private drawGreeting(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    isPortrait: boolean,
    state: TimelineState,
    config: CardConfig
  ): void {
    const scale = isPortrait ? w / 1080 : w / 1920;
    const alpha = state.titleProgress;

    ctx.save();
    ctx.globalAlpha = alpha;

    const anchorX = isPortrait ? w * 0.5 : w * 0.64;
    let cursorY = isPortrait ? h * 0.66 : h * 0.41;
    ctx.textAlign = isPortrait ? 'center' : 'left';
    ctx.textBaseline = 'alphabetic';

    if (config.recipient.trim()) {
      ctx.font = `500 ${Math.round(20 * scale)}px "Be Vietnam Pro", sans-serif`;
      ctx.fillStyle = '#64ffea';
      ctx.fillText(`Gửi ${config.recipient.trim()},`, anchorX, cursorY);
      cursorY += Math.round(44 * scale);
    }

    // Calligraphic Vietnamese title (refined scale matching right-third editorial framing)
    ctx.save();
    ctx.font = `700 ${Math.round((isPortrait ? 78 : 66) * scale)}px "Dancing Script", cursive`;
    ctx.shadowColor = 'rgba(26, 227, 209, 0.68)';
    ctx.shadowBlur = 20 * scale;
    ctx.fillStyle = '#f2ffff';
    ctx.fillText(config.title || 'Giáng Sinh An Lành', anchorX, cursorY);
    ctx.restore();

    cursorY += Math.round(44 * scale);

    // Typed 3 wish lines
    const typed = computeTypedGreetingLines(config.lines, state.wishProgress);
    ctx.font = `400 ${Math.round((isPortrait ? 25 : 21) * scale)}px "Be Vietnam Pro", sans-serif`;
    ctx.fillStyle = '#e2fffe';
    typed.forEach((line, idx) => {
      if (line) {
        ctx.fillText(line, anchorX, cursorY + idx * Math.round(34 * scale));
      }
    });

    cursorY += Math.round(116 * scale);

    if (config.sender.trim()) {
      ctx.font = `500 ${Math.round(22 * scale)}px "Be Vietnam Pro", sans-serif`;
      ctx.fillStyle = '#8ef9ec';
      ctx.fillText(`— Từ ${config.sender.trim()}`, anchorX, cursorY);
      cursorY += Math.round(42 * scale);
    }

    // Club signature pill
    const sigY = cursorY + Math.round(8 * scale);
    const avatarR = Math.round(24 * scale);
    const sigX = isPortrait ? anchorX - Math.round(215 * scale) : anchorX;

    if (this.logoLoaded) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(sigX + avatarR, sigY, avatarR, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(this.logoImg, sigX, sigY - avatarR, avatarR * 2, avatarR * 2);
      ctx.restore();

      ctx.beginPath();
      ctx.arc(sigX + avatarR, sigY, avatarR, 0, Math.PI * 2);
      ctx.lineWidth = 2 * scale;
      ctx.strokeStyle = '#1ae3d1';
      ctx.stroke();
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = `600 ${Math.round(20 * scale)}px "Be Vietnam Pro", sans-serif`;
    ctx.fillStyle = '#ecffff';
    ctx.fillText('CLB Công Nghệ Thông Tin - HUMG', sigX + avatarR * 2 + 14 * scale, sigY - 9 * scale);

    ctx.font = `700 ${Math.round(14 * scale)}px "JetBrains Mono", monospace`;
    ctx.fillStyle = '#1ae3d1';
    ctx.fillText('RISE UP · NOEL 2026', sigX + avatarR * 2 + 14 * scale, sigY + 14 * scale);

    ctx.restore();
  }
}
