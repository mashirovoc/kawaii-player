use std::num::NonZero;
use std::sync::{Arc, Mutex};
use std::sync::mpsc::SyncSender;
use std::time::Duration;
use std::f32::consts::PI;
use rodio::Source;
use rustfft::{FftPlanner, num_complex::Complex};

pub const EQ_FREQS: [f32; 10] = [
    32.0, 64.0, 125.0, 250.0, 500.0,
    1000.0, 2000.0, 4000.0, 8000.0, 16000.0,
];
const Q: f32 = 1.41;

const FFT_SIZE: usize = 1024;
pub const N_BANDS: usize = 32;

#[derive(Clone, Debug)]
pub struct EqState {
    pub gains_db: [f32; 10],
    pub enabled: bool,
}

impl Default for EqState {
    fn default() -> Self {
        Self { gains_db: [0.0; 10], enabled: true }
    }
}

pub type SharedEq = Arc<Mutex<EqState>>;

// ────────────────────────────────────────
// Biquad Peaking EQ フィルタ（1チャンネル分）
// ────────────────────────────────────────
#[derive(Clone)]
struct Biquad {
    b0: f32, b1: f32, b2: f32,
    a1: f32, a2: f32,
    z1: f32, z2: f32,
}

impl Biquad {
    fn identity() -> Self {
        Self { b0: 1.0, b1: 0.0, b2: 0.0, a1: 0.0, a2: 0.0, z1: 0.0, z2: 0.0 }
    }

    fn peaking_eq(fc: f32, fs: f32, gain_db: f32, q: f32) -> Self {
        if gain_db.abs() < 0.01 {
            return Self::identity();
        }
        let a = 10f32.powf(gain_db / 40.0);
        let w0 = 2.0 * PI * fc / fs;
        let alpha = w0.sin() / (2.0 * q);
        let cos_w0 = w0.cos();

        let b0 = 1.0 + alpha * a;
        let b1 = -2.0 * cos_w0;
        let b2 = 1.0 - alpha * a;
        let a0 = 1.0 + alpha / a;
        let a1 = -2.0 * cos_w0;
        let a2 = 1.0 - alpha / a;

        Self {
            b0: b0 / a0, b1: b1 / a0, b2: b2 / a0,
            a1: a1 / a0, a2: a2 / a0,
            z1: 0.0, z2: 0.0,
        }
    }

    #[inline(always)]
    fn process(&mut self, x: f32) -> f32 {
        let y = self.b0 * x + self.z1;
        self.z1 = self.b1 * x - self.a1 * y + self.z2;
        self.z2 = self.b2 * x - self.a2 * y;
        y
    }
}

// ────────────────────────────────────────
// EqSource: EQ フィルタ適用 + FFT 分析
// ────────────────────────────────────────
pub struct EqSource<S: Source<Item = f32>> {
    inner: S,
    eq: SharedEq,
    filters: Vec<[Biquad; 10]>,
    sample_rate: u32,
    channels: u16,
    last_gains: [f32; 10],
    last_enabled: bool,
    check_counter: u32,
    channel_cursor: usize,
    // FFT analysis
    fft_plan: Arc<dyn rustfft::Fft<f32>>,
    fft_buf: Vec<f32>,
    fft_complex: Vec<Complex<f32>>,
    fft_tx: SyncSender<Vec<f32>>,
    mono_accum: f32,
    mono_count: u16,
}

impl<S: Source<Item = f32>> EqSource<S> {
    pub fn new(inner: S, eq: SharedEq, fft_tx: SyncSender<Vec<f32>>) -> Self {
        let sample_rate = inner.sample_rate().get();
        let channels = inner.channels().get();
        let state = eq.lock().unwrap().clone();
        let filters = Self::build_filters(channels, sample_rate, &state.gains_db);
        let last_gains = state.gains_db;
        let last_enabled = state.enabled;

        let mut planner = FftPlanner::<f32>::new();
        let fft_plan = planner.plan_fft_forward(FFT_SIZE);

        Self {
            inner, eq, filters, sample_rate, channels,
            last_gains, last_enabled,
            check_counter: 0,
            channel_cursor: 0,
            fft_plan,
            fft_buf: Vec::with_capacity(FFT_SIZE),
            fft_complex: vec![Complex::new(0.0, 0.0); FFT_SIZE],
            fft_tx,
            mono_accum: 0.0,
            mono_count: 0,
        }
    }

    fn build_filters(channels: u16, sample_rate: u32, gains: &[f32; 10]) -> Vec<[Biquad; 10]> {
        let fs = sample_rate as f32;
        (0..channels as usize).map(|_| {
            std::array::from_fn(|i| Biquad::peaking_eq(EQ_FREQS[i], fs, gains[i], Q))
        }).collect()
    }

    fn rebuild_if_changed(&mut self) {
        self.check_counter += 1;
        if self.check_counter < 512 { return; }
        self.check_counter = 0;
        let state = self.eq.lock().unwrap().clone();
        if state.gains_db != self.last_gains || state.enabled != self.last_enabled {
            self.last_gains = state.gains_db;
            self.last_enabled = state.enabled;
            self.filters = Self::build_filters(self.channels, self.sample_rate, &self.last_gains);
        }
    }

    fn run_fft(&mut self) {
        // Apply Hann window
        for (i, (&s, c)) in self.fft_buf.iter().zip(self.fft_complex.iter_mut()).enumerate() {
            let w = 0.5 * (1.0 - (2.0 * PI * i as f32 / (FFT_SIZE as f32 - 1.0)).cos());
            *c = Complex::new(s * w, 0.0);
        }
        self.fft_plan.process(&mut self.fft_complex);

        // Magnitude of positive-frequency bins
        let half = FFT_SIZE / 2;
        let magnitudes: Vec<f32> = self.fft_complex[1..=half]
            .iter()
            .map(|c| c.norm() * 2.0 / FFT_SIZE as f32)
            .collect();

        // Group into N_BANDS log-spaced bands from 40 Hz to 16 kHz
        let sr = self.sample_rate as f32;
        let f_min: f32 = 40.0;
        let f_max: f32 = (16000.0f32).min(sr * 0.45);
        let log_ratio = (f_max / f_min).ln() / N_BANDS as f32;

        let bands: Vec<f32> = (0..N_BANDS).map(|i| {
            let f_lo = f_min * (i as f32 * log_ratio).exp();
            let f_hi = f_min * ((i + 1) as f32 * log_ratio).exp();
            let bin_lo = ((f_lo / sr * FFT_SIZE as f32) as usize).max(1);
            let bin_hi = ((f_hi / sr * FFT_SIZE as f32) as usize).min(magnitudes.len() - 1);
            if bin_lo > bin_hi {
                return (magnitudes[bin_lo.min(magnitudes.len() - 1)] * 8.0).min(1.0);
            }
            let count = (bin_hi - bin_lo + 1) as f32;
            let sum: f32 = magnitudes[bin_lo..=bin_hi].iter().sum();
            ((sum / count) * 8.0).min(1.0)
        }).collect();

        // Non-blocking: skip if consumer is busy
        let _ = self.fft_tx.try_send(bands);
    }
}

impl<S: Source<Item = f32>> Iterator for EqSource<S> {
    type Item = f32;

    fn next(&mut self) -> Option<f32> {
        self.rebuild_if_changed();
        let sample = self.inner.next()?;

        let filtered = if self.last_enabled {
            let ch = self.channel_cursor % self.filters.len().max(1);
            let out = self.filters[ch].iter_mut().fold(sample, |s, f| f.process(s));
            self.channel_cursor += 1;
            out.clamp(-1.0, 1.0)
        } else {
            sample
        };

        // Mono downmix for FFT
        self.mono_accum += filtered;
        self.mono_count += 1;
        if self.mono_count >= self.channels {
            let mono = self.mono_accum / self.channels as f32;
            self.mono_accum = 0.0;
            self.mono_count = 0;
            self.fft_buf.push(mono);
            if self.fft_buf.len() >= FFT_SIZE {
                self.run_fft();
                self.fft_buf.clear();
            }
        }

        Some(filtered)
    }
}

impl<S: Source<Item = f32>> Source for EqSource<S> {
    fn current_span_len(&self) -> Option<usize> { self.inner.current_span_len() }
    fn channels(&self) -> NonZero<u16> { NonZero::new(self.channels).unwrap() }
    fn sample_rate(&self) -> NonZero<u32> { NonZero::new(self.sample_rate).unwrap() }
    fn total_duration(&self) -> Option<Duration> { self.inner.total_duration() }
    fn try_seek(&mut self, pos: Duration) -> Result<(), rodio::source::SeekError> {
        self.inner.try_seek(pos)
    }
}
