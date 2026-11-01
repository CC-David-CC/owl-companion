export class SynthAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  muted = true;

  unlock(): void {
    if (typeof AudioContext === "undefined") return;
    if (this.context === null) {
      this.context = new AudioContext();
      this.master = this.context.createGain();
      this.master.connect(this.context.destination);
    }
    if (this.context.state === "suspended") void this.context.resume();
    this.muted = false;
    this.applyMute();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applyMute();
  }

  private applyMute(): void {
    if (this.master !== null) this.master.gain.value = this.muted ? 0 : 0.07;
  }

  private tone(frequency: number, durationMs: number): void {
    if (this.context === null || this.master === null || this.muted) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(1, this.context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, this.context.currentTime + durationMs / 1000);
    oscillator.connect(gain);
    gain.connect(this.master);
    oscillator.start();
    oscillator.stop(this.context.currentTime + durationMs / 1000);
  }

  correct(): void {
    this.tone(660, 70);
  }

  wrong(): void {
    this.tone(180, 120);
  }

  dispose(): void {
    if (this.context !== null) void this.context.close();
    this.context = null;
    this.master = null;
  }
}
