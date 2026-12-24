/**
 * 裁掉 16-bit PCM WAV 首尾静音。
 *
 * TTS 返回的固定词语音通常带有 150~400ms 的首尾静音。像“对 + 3”这种
 * 两段拼接的播报，会把前一段的尾部静音和后一段的首部静音叠加起来，
 * 听起来像“对……3”。这里只保留语音前后各一小段安全边距，让片段可以
 * 自然衔接，同时避免切到辅音或产生爆音。
 */

const RIFF = "RIFF";
const WAVE = "WAVE";
const FORMAT_PCM = 1;

function readTag(buffer, offset) {
  return buffer.toString("ascii", offset, offset + 4);
}

function parseWav(buffer) {
  if (buffer.length < 12 || readTag(buffer, 0) !== RIFF || readTag(buffer, 8) !== WAVE) {
    throw new Error("不是 RIFF/WAVE 文件");
  }

  let format = null;
  let dataOffset = -1;
  let dataSize = 0;
  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const id = readTag(buffer, offset);
    const size = buffer.readUInt32LE(offset + 4);
    const start = offset + 8;
    if (id === "fmt ") {
      format = {
        audioFormat: buffer.readUInt16LE(start),
        channels: buffer.readUInt16LE(start + 2),
        sampleRate: buffer.readUInt32LE(start + 4),
        blockAlign: buffer.readUInt16LE(start + 12),
        bitsPerSample: buffer.readUInt16LE(start + 14),
      };
    } else if (id === "data") {
      dataOffset = start;
      dataSize = Math.min(size, buffer.length - start);
      break;
    }
    offset = start + size + (size % 2);
  }

  if (!format) throw new Error("WAV 缺少 fmt 块");
  if (dataOffset < 0) throw new Error("WAV 缺少 data 块");
  if (format.audioFormat !== FORMAT_PCM || format.bitsPerSample !== 16) {
    throw new Error(
      `只支持 16-bit PCM WAV（当前 format=${format.audioFormat}, bits=${format.bitsPerSample}）`,
    );
  }
  if (format.blockAlign <= 0 || format.channels <= 0) {
    throw new Error("WAV fmt 参数不完整");
  }
  return { format, dataOffset, dataSize };
}

function speechBounds(buffer, options) {
  const { format, dataOffset, dataSize } = parseWav(buffer);
  const frames = Math.floor(dataSize / format.blockAlign);
  const threshold =
    (options.threshold ?? 0.01) * (format.bitsPerSample === 16 ? 32767 : 1);
  let first = -1;
  let last = -1;
  for (let frame = 0; frame < frames; frame++) {
    const base = dataOffset + frame * format.blockAlign;
    let peak = 0;
    for (let channel = 0; channel < format.channels; channel++) {
      peak = Math.max(peak, Math.abs(buffer.readInt16LE(base + channel * 2)));
    }
    if (peak > threshold) {
      if (first < 0) first = frame;
      last = frame;
    }
  }
  return { format, dataOffset, frames, first, last };
}

/** 返回 WAV 时长和当前首尾静音长度，便于测试和命令行日志。 */
export function wavSilenceStats(buffer, options = {}) {
  const { format, frames, first, last } = speechBounds(buffer, options);
  const toMs = (samples) => (samples / format.sampleRate) * 1000;
  return {
    durationMs: toMs(frames),
    leadingMs: first < 0 ? toMs(frames) : toMs(first),
    trailingMs: first < 0 ? 0 : toMs(frames - last - 1),
    hasSpeech: first >= 0,
  };
}

/**
 * 返回裁剪后的 WAV。默认保留首尾各 20ms、并在边界做 5ms 淡入淡出。
 * 参数可按需调整；数字阈值是相对满幅的比例。
 */
export function trimWavSilence(buffer, options = {}) {
  const { format, dataOffset, frames, first, last } = speechBounds(buffer, options);
  if (first < 0) throw new Error("没有检测到语音，拒绝裁剪");

  const paddingFrames = Math.round(
    format.sampleRate * ((options.paddingMs ?? 20) / 1000),
  );
  const fadeFrames = Math.max(
    0,
    Math.min(
      Math.round(format.sampleRate * ((options.fadeMs ?? 5) / 1000)),
      paddingFrames,
    ),
  );
  const startFrame = Math.max(0, first - paddingFrames);
  const endFrame = Math.min(frames, last + 1 + paddingFrames);
  const frameCount = endFrame - startFrame;
  const dataSize = frameCount * format.blockAlign;
  const output = Buffer.alloc(44 + dataSize);

  output.write(RIFF, 0, 4, "ascii");
  output.writeUInt32LE(36 + dataSize, 4);
  output.write(WAVE, 8, 4, "ascii");
  output.write("fmt ", 12, 4, "ascii");
  output.writeUInt32LE(16, 16);
  output.writeUInt16LE(FORMAT_PCM, 20);
  output.writeUInt16LE(format.channels, 22);
  output.writeUInt32LE(format.sampleRate, 24);
  output.writeUInt32LE(format.sampleRate * format.blockAlign, 28);
  output.writeUInt16LE(format.blockAlign, 32);
  output.writeUInt16LE(16, 34);
  output.write("data", 36, 4, "ascii");
  output.writeUInt32LE(dataSize, 40);

  buffer.copy(
    output,
    44,
    dataOffset + startFrame * format.blockAlign,
    dataOffset + endFrame * format.blockAlign,
  );

  for (let frame = 0; frame < fadeFrames; frame++) {
    const gain = frame / fadeFrames;
    const tailFrame = frameCount - 1 - frame;
    for (let channel = 0; channel < format.channels; channel++) {
      fadeSample(output, 44 + frame * format.blockAlign + channel * 2, gain);
      fadeSample(output, 44 + tailFrame * format.blockAlign + channel * 2, gain);
    }
  }

  return output;
}

function fadeSample(buffer, offset, gain) {
  const value = Math.round(buffer.readInt16LE(offset) * gain);
  buffer.writeInt16LE(Math.max(-32768, Math.min(32767, value)), offset);
}
