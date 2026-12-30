class Capture extends AudioWorkletProcessor {
  constructor() {
    super();
    this.pending = new Float32Array(Math.round(sampleRate * 0.04));
    this.used = 0;
  }
  process([inputs]) {
    const mono = inputs?.[0];
    if (!mono) return true;
    for (const value of mono) {
      this.pending[this.used++] = value;
      if (this.used === this.pending.length) {
        const samples = this.pending;
        this.pending = new Float32Array(samples.length);
        this.used = 0;
        this.port.postMessage(samples, [samples.buffer]);
      }
    }
    return true;
  }
}
registerProcessor("capture", Capture);
