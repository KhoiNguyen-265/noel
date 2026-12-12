import {
  AspectMode,
  CardConfig,
  WISH_PRESETS,
  buildShareURL,
} from '../config/palette';
import { DURATION, SCENES, TimelineState } from '../config/timeline';

export interface StudioCallbacks {
  onTogglePlay: () => void;
  onReplay: () => void;
  onSeek: (t: number) => void;
  onToggleLoop: (loop: boolean) => void;
  onAspectChange: (mode: AspectMode) => void;
  onConfigChange: (config: CardConfig) => void;
  onStartExport: () => void;
}

export class StudioControls {
  private stageWrapper: HTMLElement;
  private controlsEl: HTMLElement;
  private showUiBtn: HTMLElement;
  private cardViewerBar: HTMLElement;

  private playIconEl: HTMLElement;
  private loopBtn: HTMLElement;
  private scrubber: HTMLInputElement;
  private sceneBadgeEl: HTMLElement;
  private timeReadoutEl: HTMLElement;
  private ratioBtns: NodeListOf<HTMLButtonElement>;
  private exportBtn: HTMLButtonElement;
  private recordBanner: HTMLElement;
  private recordStatus: HTMLElement;

  // Modal elements
  private modalEl: HTMLElement;
  private presetBtns: NodeListOf<HTMLButtonElement>;
  private inputRecipient: HTMLInputElement;
  private inputSender: HTMLInputElement;
  private inputTitle: HTMLInputElement;
  private inputLines: [HTMLInputElement, HTMLInputElement, HTMLInputElement];
  private shareUrlInput: HTMLInputElement;
  private copyFeedbackEl: HTMLElement;

  private config: CardConfig;
  private callbacks: StudioCallbacks;
  private isLooping = true;
  private isUiHidden = false;
  private isScrubbing = false;

  constructor(initialConfig: CardConfig, callbacks: StudioCallbacks) {
    this.config = initialConfig;
    this.callbacks = callbacks;

    this.stageWrapper = document.getElementById('stage-wrapper')!;
    this.controlsEl = document.getElementById('studio-controls')!;
    this.showUiBtn = document.getElementById('btn-show-ui')!;
    this.cardViewerBar = document.getElementById('card-viewer-bar')!;

    this.playIconEl = document.getElementById('play-icon')!;
    this.loopBtn = document.getElementById('btn-loop')!;
    this.scrubber = document.getElementById('timeline-scrubber') as HTMLInputElement;
    this.sceneBadgeEl = document.getElementById('scene-badge')!;
    this.timeReadoutEl = document.getElementById('time-readout')!;
    this.ratioBtns = document.querySelectorAll<HTMLButtonElement>('.ratio-btn');
    this.exportBtn = document.getElementById('btn-export-video') as HTMLButtonElement;
    this.recordBanner = document.getElementById('record-banner')!;
    this.recordStatus = document.getElementById('record-status')!;

    this.modalEl = document.getElementById('card-modal')!;
    this.presetBtns = document.querySelectorAll<HTMLButtonElement>('.preset-pill');
    this.inputRecipient = document.getElementById('input-recipient') as HTMLInputElement;
    this.inputSender = document.getElementById('input-sender') as HTMLInputElement;
    this.inputTitle = document.getElementById('input-title') as HTMLInputElement;
    this.inputLines = [
      document.getElementById('input-line-1') as HTMLInputElement,
      document.getElementById('input-line-2') as HTMLInputElement,
      document.getElementById('input-line-3') as HTMLInputElement,
    ];
    this.shareUrlInput = document.getElementById('share-url-output') as HTMLInputElement;
    this.copyFeedbackEl = document.getElementById('copy-feedback')!;

    this.renderSceneMarkers();
    this.bindEvents();
    this.syncModalFromConfig();
    this.applyAspectClass(initialConfig.ratio);

    if (initialConfig.isCardViewer) {
      this.enterCardViewerMode();
    }
  }

  private renderSceneMarkers(): void {
    const markersEl = document.getElementById('scene-markers')!;
    markersEl.innerHTML = SCENES.map((s) => {
      const pct = (s.startTime / DURATION) * 100;
      return `<button type="button" class="scene-marker" data-time="${s.startTime}" style="left: ${pct}%" title="Cảnh ${s.id}: ${s.name}"></button>`;
    }).join('');

    markersEl.querySelectorAll<HTMLButtonElement>('.scene-marker').forEach((btn) => {
      btn.addEventListener('click', () => {
        const t = Number.parseFloat(btn.dataset.time ?? '0');
        this.callbacks.onSeek(t);
      });
    });
  }

  private bindEvents(): void {
    document.getElementById('btn-play')!.addEventListener('click', () => this.callbacks.onTogglePlay());
    document.getElementById('btn-replay')!.addEventListener('click', () => this.callbacks.onReplay());

    this.loopBtn.addEventListener('click', () => {
      this.isLooping = !this.isLooping;
      this.loopBtn.classList.toggle('active', this.isLooping);
      this.callbacks.onToggleLoop(this.isLooping);
    });

    this.scrubber.addEventListener('pointerdown', () => {
      this.isScrubbing = true;
    });
    window.addEventListener('pointerup', () => {
      this.isScrubbing = false;
    });
    this.scrubber.addEventListener('input', () => {
      const t = Number.parseFloat(this.scrubber.value);
      this.callbacks.onSeek(t);
    });

    this.ratioBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = (btn.dataset.ratio as AspectMode) || '16:9';
        this.setAspectMode(mode);
      });
    });

    document.getElementById('btn-hide-ui')!.addEventListener('click', () => this.setUiHidden(true));
    this.showUiBtn.addEventListener('click', () => this.setUiHidden(false));
    this.exportBtn.addEventListener('click', () => this.callbacks.onStartExport());

    // Card viewer mode buttons
    document.getElementById('btn-card-replay')!.addEventListener('click', () => this.callbacks.onReplay());
    document.getElementById('btn-card-create-own')!.addEventListener('click', () => {
      this.exitCardViewerMode();
      this.openModal();
    });

    // Modal triggers
    document.getElementById('btn-card-modal')!.addEventListener('click', () => this.openModal());
    document.getElementById('btn-close-modal')!.addEventListener('click', () => this.closeModal());
    document.getElementById('btn-apply-modal')!.addEventListener('click', () => {
      this.pushModalConfig();
      this.closeModal();
    });
    document.getElementById('btn-preview-card')!.addEventListener('click', () => {
      this.pushModalConfig();
      this.closeModal();
      this.callbacks.onSeek(19.6);
    });

    this.modalEl.addEventListener('click', (e) => {
      if (e.target === this.modalEl) this.closeModal();
    });

    this.presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number.parseInt(btn.dataset.preset ?? '0', 10);
        const preset = WISH_PRESETS[idx];
        if (!preset) return;
        this.config.presetIndex = idx;
        this.inputTitle.value = preset.title;
        this.inputLines[0].value = preset.lines[0];
        this.inputLines[1].value = preset.lines[1];
        this.inputLines[2].value = preset.lines[2];
        this.updatePresetButtons(idx);
        this.pushModalConfig();
      });
    });

    [this.inputRecipient, this.inputSender, this.inputTitle, ...this.inputLines].forEach((inp) => {
      inp.addEventListener('input', () => this.pushModalConfig());
    });

    document.getElementById('btn-copy-link')!.addEventListener('click', async () => {
      this.pushModalConfig();
      const url = this.shareUrlInput.value;
      try {
        await navigator.clipboard.writeText(url);
        this.copyFeedbackEl.textContent = '✓ Đã sao chép link thiệp! Gửi ngay cho bạn bè hoặc thành viên CLB.';
      } catch {
        this.shareUrlInput.select();
        this.copyFeedbackEl.textContent = 'Hãy bôi đen và Ctrl+C để sao chép link phía trên.';
      }
      setTimeout(() => {
        this.copyFeedbackEl.textContent = '';
      }, 4000);
    });

    // Keyboard shortcuts (ignored while typing in inputs or modal open)
    window.addEventListener('keydown', (e) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (!this.modalEl.classList.contains('hidden')) {
        if (e.key === 'Escape') this.closeModal();
        return;
      }
      if (e.code === 'Space') {
        e.preventDefault();
        this.callbacks.onTogglePlay();
      } else if (e.key === 'r' || e.key === 'R') {
        this.callbacks.onReplay();
      } else if (e.key === 'h' || e.key === 'H') {
        if (!this.config.isCardViewer) {
          this.setUiHidden(!this.isUiHidden);
        }
      }
    });
  }

  private setAspectMode(mode: AspectMode): void {
    this.config.ratio = mode;
    this.applyAspectClass(mode);
    this.updateShareURL();
    this.callbacks.onAspectChange(mode);
  }

  private applyAspectClass(mode: AspectMode): void {
    this.stageWrapper.classList.remove('ratio-16-9', 'ratio-9-16', 'ratio-free');
    if (mode === '16:9') this.stageWrapper.classList.add('ratio-16-9');
    else if (mode === '9:16') this.stageWrapper.classList.add('ratio-9-16');
    else this.stageWrapper.classList.add('ratio-free');

    this.ratioBtns.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.ratio === mode);
    });
  }

  private enterCardViewerMode(): void {
    this.controlsEl.classList.add('hidden');
    this.showUiBtn.classList.add('hidden');
    this.cardViewerBar.classList.remove('hidden');
  }

  private exitCardViewerMode(): void {
    this.config.isCardViewer = false;
    this.cardViewerBar.classList.add('hidden');
    this.controlsEl.classList.remove('hidden');
  }

  public setUiHidden(hidden: boolean): void {
    this.isUiHidden = hidden;
    this.controlsEl.classList.toggle('hidden', hidden);
    this.showUiBtn.classList.toggle('hidden', !hidden);
  }

  public setPlaying(playing: boolean): void {
    this.playIconEl.textContent = playing ? '❚❚' : '▶';
  }

  public setRecordingState(recording: boolean, percent = 0): void {
    this.exportBtn.disabled = recording;
    this.recordBanner.classList.toggle('hidden', !recording);
    this.recordStatus.textContent = `Đang xuất video 60fps... ${percent}%`;
  }

  public updateTimelineUI(state: TimelineState): void {
    if (!this.isScrubbing) {
      this.scrubber.value = state.t.toFixed(2);
    }
    this.sceneBadgeEl.textContent = `Cảnh ${state.scene.id}/${SCENES.length} · ${state.scene.name}`;
    this.timeReadoutEl.textContent = `${state.t.toFixed(1).padStart(4, '0')}s / ${DURATION.toFixed(1)}s`;
  }

  private openModal(): void {
    this.syncModalFromConfig();
    this.modalEl.classList.remove('hidden');
  }

  private closeModal(): void {
    this.modalEl.classList.add('hidden');
  }

  private updatePresetButtons(activeIdx: number): void {
    this.presetBtns.forEach((b) => {
      b.classList.toggle('active', Number.parseInt(b.dataset.preset ?? '-1', 10) === activeIdx);
    });
  }

  private syncModalFromConfig(): void {
    this.inputRecipient.value = this.config.recipient;
    this.inputSender.value = this.config.sender;
    this.inputTitle.value = this.config.title;
    this.inputLines[0].value = this.config.lines[0];
    this.inputLines[1].value = this.config.lines[1];
    this.inputLines[2].value = this.config.lines[2];
    this.updatePresetButtons(this.config.presetIndex);
    this.updateShareURL();
  }

  private pushModalConfig(): void {
    this.config = {
      ...this.config,
      recipient: this.inputRecipient.value,
      sender: this.inputSender.value,
      title: this.inputTitle.value || 'Giáng Sinh An Lành',
      lines: [
        this.inputLines[0].value,
        this.inputLines[1].value,
        this.inputLines[2].value,
      ],
    };
    this.updateShareURL();
    this.callbacks.onConfigChange(this.config);
  }

  private updateShareURL(): void {
    this.shareUrlInput.value = buildShareURL(this.config);
  }
}
