const DEFAULT_PCM_SAMPLE_RATE = 24000;
const DEFAULT_CHANNELS = 1;
const DEFAULT_BITS_PER_SAMPLE = 16;

function parseSampleRateFromMime(mimeType) {
  if (typeof mimeType !== 'string') return DEFAULT_PCM_SAMPLE_RATE;
  const match = /rate=(\d+)/i.exec(mimeType);
  if (!match) return DEFAULT_PCM_SAMPLE_RATE;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 96000
    ? parsed
    : DEFAULT_PCM_SAMPLE_RATE;
}

/**
 * Wraps raw signed 16-bit little-endian PCM data into a standard RIFF WAVE buffer.
 */
function wrapPcmAsWav(pcmBuffer, options = {}) {
  const sampleRate = options.sampleRate || DEFAULT_PCM_SAMPLE_RATE;
  const numChannels = options.channels || DEFAULT_CHANNELS;
  const bitsPerSample = options.bitsPerSample || DEFAULT_BITS_PER_SAMPLE;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16); // PCM subchunk size
  header.writeUInt16LE(1, 20); // AudioFormat = 1 (PCM)
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write('data', 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

function ensureAudioContainerBuffer(audioBuffer, mimeType = '') {
  const normalizedMime = String(mimeType || '').toLowerCase();

  // If already starts with RIFF/WAVE header, keep as WAV
  if (
    audioBuffer.length >= 12 &&
    audioBuffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    audioBuffer.subarray(8, 12).toString('ascii') === 'WAVE'
  ) {
    return { buffer: audioBuffer, mimeType: 'audio/wav' };
  }

  // Raw PCM (e.g., audio/L16;codec=pcm;rate=24000) -> wrap in standard WAV container
  if (normalizedMime.includes('l16') || normalizedMime.includes('pcm')) {
    const sampleRate = parseSampleRateFromMime(normalizedMime);
    return {
      buffer: wrapPcmAsWav(audioBuffer, { sampleRate }),
      mimeType: 'audio/wav',
    };
  }

  return {
    buffer: audioBuffer,
    mimeType: normalizedMime || 'audio/wav',
  };
}

/**
 * Extracts PCM format metadata and raw audio payload from a standard RIFF WAVE buffer.
 */
function extractWavPcmInfo(wavBuffer) {
  if (
    !Buffer.isBuffer(wavBuffer) ||
    wavBuffer.length < 44 ||
    wavBuffer.subarray(0, 4).toString('ascii') !== 'RIFF' ||
    wavBuffer.subarray(8, 12).toString('ascii') !== 'WAVE'
  ) {
    return null;
  }

  let sampleRate = DEFAULT_PCM_SAMPLE_RATE;
  let channels = DEFAULT_CHANNELS;
  let bitsPerSample = DEFAULT_BITS_PER_SAMPLE;
  let pcm = null;

  let offset = 12;
  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.subarray(offset, offset + 4).toString('ascii');
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = Math.min(wavBuffer.length, dataStart + chunkSize);

    if (chunkId === 'fmt ' && dataEnd - dataStart >= 16) {
      channels = wavBuffer.readUInt16LE(dataStart + 2) || DEFAULT_CHANNELS;
      sampleRate =
        wavBuffer.readUInt32LE(dataStart + 4) || DEFAULT_PCM_SAMPLE_RATE;
      bitsPerSample =
        wavBuffer.readUInt16LE(dataStart + 14) || DEFAULT_BITS_PER_SAMPLE;
    } else if (chunkId === 'data') {
      pcm = wavBuffer.subarray(dataStart, dataEnd);
      break;
    }

    // RIFF chunks are word-aligned (padded to even byte boundary)
    offset = dataStart + chunkSize + (chunkSize % 2);
  }

  if (!pcm || pcm.length === 0) {
    return null;
  }

  return { sampleRate, channels, bitsPerSample, pcm };
}

/**
 * Concatenates multiple WAV buffers into a single valid RIFF WAVE buffer,
 * inserting a brief natural pause between speech segments.
 */
function concatWavBuffers(wavBuffers, pauseMs = 250) {
  if (!Array.isArray(wavBuffers) || wavBuffers.length === 0) {
    throw new Error('Cannot concatenate empty WAV list');
  }
  if (wavBuffers.length === 1) {
    return wavBuffers[0];
  }

  const parsedParts = wavBuffers.map(extractWavPcmInfo);
  if (parsedParts.some((p) => p === null)) {
    throw new Error('Invalid WAV chunk encountered during concatenation');
  }

  const { sampleRate, channels, bitsPerSample } = parsedParts[0];
  const bytesPerSample = Math.max(1, Math.floor(bitsPerSample / 8));
  const pauseSamples = Math.round((sampleRate * Math.max(0, pauseMs)) / 1000);
  const pauseBytes = pauseSamples * channels * bytesPerSample;
  const silenceBuffer = pauseBytes > 0 ? Buffer.alloc(pauseBytes) : null;

  const pcmSegments = [];
  for (let i = 0; i < parsedParts.length; i += 1) {
    pcmSegments.push(parsedParts[i].pcm);
    if (silenceBuffer && i < parsedParts.length - 1) {
      pcmSegments.push(silenceBuffer);
    }
  }

  return wrapPcmAsWav(Buffer.concat(pcmSegments), {
    sampleRate,
    channels,
    bitsPerSample,
  });
}

module.exports = {
  wrapPcmAsWav,
  ensureAudioContainerBuffer,
  extractWavPcmInfo,
  concatWavBuffers,
};
