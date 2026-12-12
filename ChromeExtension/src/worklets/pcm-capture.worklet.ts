declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>
  ): boolean;
}

declare function registerProcessor(
  name: string,
  processorCtor: new () => AudioWorkletProcessor
): void;

class EchoPcmCaptureProcessor extends AudioWorkletProcessor {
  private buffer: Float32Array;
  private offset: number;
  private readonly chunkSize = 2048;

  constructor() {
    super();
    this.buffer = new Float32Array(this.chunkSize);
    this.offset = 0;
  }

  process(inputs: Float32Array[][]): boolean {
    const input = inputs[0]?.[0];
    if (!input || input.length === 0) return true;

    let readIdx = 0;
    while (readIdx < input.length) {
      const space = this.chunkSize - this.offset;
      const take = Math.min(space, input.length - readIdx);
      this.buffer.set(input.subarray(readIdx, readIdx + take), this.offset);
      this.offset += take;
      readIdx += take;

      if (this.offset >= this.chunkSize) {
        const out = this.buffer.slice();
        this.port.postMessage(out, [out.buffer]);
        this.offset = 0;
      }
    }
    return true;
  }
}

registerProcessor('echo-pcm-capture', EchoPcmCaptureProcessor);
