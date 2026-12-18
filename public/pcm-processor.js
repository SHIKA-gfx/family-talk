class PcmCaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetRate = 16000;
    this.ratio = sampleRate / this.targetRate;
    this.acc = 0;
    this.accCount = 0;
    this.nextThreshold = this.ratio;
    this.sampleCursor = 0;
    this.buffer = [];
    this.chunkSamples = 800; // 50ms at 16kHz for faster VAD response
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0]) return true;
    const channel = input[0];

    // Compute RMS for visual waveform
    let sumSq = 0;
    for (let i = 0; i < channel.length; i++) {
      const sample = channel[i];
      sumSq += sample * sample;

      // Anti-aliased boxcar averaging downsample (prevents consonant smearing on 48kHz iPhone mics)
      this.acc += sample;
      this.accCount += 1;
      this.sampleCursor += 1;

      if (this.sampleCursor >= this.nextThreshold) {
        const avg = this.accCount > 0 ? this.acc / this.accCount : sample;
        // Gentle boost + soft clip for quiet conversational speech
        const boosted = Math.max(-1, Math.min(1, avg * 1.25));
        this.buffer.push(boosted < 0 ? boosted * 0x8000 : boosted * 0x7fff);
        this.acc = 0;
        this.accCount = 0;
        this.nextThreshold += this.ratio;
      }
    }

    // Keep cursor bounded to avoid floating-point drift on long sessions
    if (this.sampleCursor > 1e6) {
      this.nextThreshold -= this.sampleCursor;
      this.sampleCursor = 0;
    }

    const rms = Math.sqrt(sumSq / channel.length);

    while (this.buffer.length >= this.chunkSamples) {
      const pcm = new Int16Array(this.buffer.splice(0, this.chunkSamples));
      this.port.postMessage({ pcm: pcm.buffer, rms }, [pcm.buffer]);
    }
    this.port.postMessage({ rms });
    return true;
  }
}

registerProcessor('pcm-capture-processor', PcmCaptureProcessor);
