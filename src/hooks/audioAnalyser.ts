import { convertFileSrc } from "@tauri-apps/api/core";

interface AnalyserState {
  ctx: AudioContext;
  analyser: AnalyserNode;
  audioEl: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  trackId: string;
  dataArray: Uint8Array;
  ready: boolean;
}

let _state: AnalyserState | null = null;

export function getAnalyserState() {
  return _state;
}

function teardown() {
  if (!_state) return;
  _state.audioEl.pause();
  _state.audioEl.src = "";
  _state.source.disconnect();
  _state = null;
}

export async function setupAnalyser(
  path: string,
  trackId: string,
  positionSecs: number,
  isPlaying: boolean,
) {
  // 同じトラックは再セットアップしない（位置だけ同期）
  if (_state?.trackId === trackId) {
    syncPosition(positionSecs, isPlaying);
    return;
  }

  teardown();

  const ctx = new AudioContext();
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  analyser.smoothingTimeConstant = 0.8;

  const dataArray = new Uint8Array(analyser.frequencyBinCount);

  // crossOrigin を設定しない（Tauri asset:// は CORS 不要）
  const audioEl = new Audio(convertFileSrc(path));
  audioEl.volume = 0;

  const source = ctx.createMediaElementSource(audioEl);
  source.connect(analyser);
  // analyser は出力先に接続しない（音を出さない）

  _state = { ctx, analyser, audioEl, source, trackId, dataArray, ready: false };

  audioEl.addEventListener(
    "canplay",
    () => {
      if (!_state || _state.trackId !== trackId) return;
      audioEl.currentTime = positionSecs;
      _state.ready = true;
      if (isPlaying) audioEl.play().catch(() => {});
    },
    { once: true },
  );

  audioEl.load();
}

export function syncPosition(positionSecs: number, isPlaying: boolean) {
  if (!_state?.ready) return;
  const { audioEl } = _state;
  const diff = Math.abs(audioEl.currentTime - positionSecs);
  if (diff > 1.5) audioEl.currentTime = positionSecs;
  if (isPlaying && audioEl.paused) audioEl.play().catch(() => {});
  else if (!isPlaying && !audioEl.paused) audioEl.pause();
}

export function getFrequencyData(): Uint8Array | null {
  if (!_state?.ready) return null;
  _state.analyser.getByteFrequencyData(_state.dataArray);
  return _state.dataArray;
}

export function teardownAnalyser() {
  teardown();
}
