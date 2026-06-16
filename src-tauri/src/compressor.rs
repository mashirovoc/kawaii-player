use std::num::NonZero;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use rodio::Source;

#[derive(Clone, Debug)]
pub struct CompressorState {
    pub enabled: bool,
    pub threshold_db: f32, // -60..0
    pub ratio: f32,        // 1..20
    pub attack_ms: f32,    // 0.1..200
    pub release_ms: f32,   // 10..2000
    pub makeup_db: f32,    // -12..12
}

impl Default for CompressorState {
    fn default() -> Self {
        Self {
            enabled: false,
            threshold_db: -18.0,
            ratio: 4.0,
            attack_ms: 10.0,
            release_ms: 100.0,
            makeup_db: 0.0,
        }
    }
}

pub type SharedCompressor = Arc<Mutex<CompressorState>>;

pub struct CompressorSource<S: Source<Item = f32>> {
    inner: S,
    state: SharedCompressor,
    sample_rate: u32,
    channels: u16,
    envelopes: Vec<f32>,
    // Cached params
    enabled: bool,
    attack_coeff: f32,
    release_coeff: f32,
    threshold_db: f32,
    ratio: f32,
    makeup_gain: f32,
    check_counter: u32,
    channel_cursor: usize,
}

impl<S: Source<Item = f32>> CompressorSource<S> {
    pub fn new(inner: S, state: SharedCompressor) -> Self {
        let sample_rate = inner.sample_rate().get();
        let channels = inner.channels().get();
        let st = state.lock().unwrap().clone();
        let mut s = Self {
            inner,
            state,
            sample_rate,
            channels,
            envelopes: vec![0.0f32; channels as usize],
            enabled: st.enabled,
            attack_coeff: 0.0,
            release_coeff: 0.0,
            threshold_db: st.threshold_db,
            ratio: st.ratio,
            makeup_gain: 0.0,
            check_counter: 0,
            channel_cursor: 0,
        };
        s.recompute(&st);
        s
    }

    fn recompute(&mut self, st: &CompressorState) {
        let sr = self.sample_rate as f32;
        self.attack_coeff  = (-1.0 / (sr * (st.attack_ms  / 1000.0).max(0.0001))).exp();
        self.release_coeff = (-1.0 / (sr * (st.release_ms / 1000.0).max(0.001))).exp();
        self.threshold_db  = st.threshold_db;
        self.ratio         = st.ratio.max(1.0);
        self.makeup_gain   = 10.0f32.powf(st.makeup_db / 20.0);
        self.enabled       = st.enabled;
    }

    fn refresh(&mut self) {
        self.check_counter += 1;
        if self.check_counter < 512 { return; }
        self.check_counter = 0;
        let st = self.state.lock().unwrap().clone();
        self.recompute(&st);
    }
}

impl<S: Source<Item = f32>> Iterator for CompressorSource<S> {
    type Item = f32;

    fn next(&mut self) -> Option<f32> {
        self.refresh();
        let x = self.inner.next()?;

        if !self.enabled {
            return Some(x);
        }

        let ch = self.channel_cursor % self.envelopes.len().max(1);
        self.channel_cursor += 1;

        // Peak envelope follower with attack / release
        let abs_x = x.abs();
        let env = &mut self.envelopes[ch];
        let coeff = if abs_x > *env { self.attack_coeff } else { self.release_coeff };
        *env = *env * coeff + abs_x * (1.0 - coeff);

        // Level in dB
        let level_db = if *env > 1e-7 { 20.0 * env.log10() } else { -140.0 };

        // Gain reduction
        let gain_reduction_db = if level_db > self.threshold_db {
            let excess = level_db - self.threshold_db;
            excess - excess / self.ratio // positive = amount to reduce
        } else {
            0.0
        };

        let gain = 10.0f32.powf(-gain_reduction_db / 20.0) * self.makeup_gain;
        Some((x * gain).clamp(-1.0, 1.0))
    }
}

impl<S: Source<Item = f32>> Source for CompressorSource<S> {
    fn current_span_len(&self) -> Option<usize> { self.inner.current_span_len() }
    fn channels(&self) -> NonZero<u16> { NonZero::new(self.channels).unwrap() }
    fn sample_rate(&self) -> NonZero<u32> { NonZero::new(self.sample_rate).unwrap() }
    fn total_duration(&self) -> Option<Duration> { self.inner.total_duration() }
    fn try_seek(&mut self, pos: Duration) -> Result<(), rodio::source::SeekError> {
        self.envelopes.iter_mut().for_each(|e| *e = 0.0);
        self.inner.try_seek(pos)
    }
}
