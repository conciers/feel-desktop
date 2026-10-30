// DSP settings adapted from the signal path documented in:
// https://github.com/1valdis/bass-booster/blob/master/index.html
// This is a realtime filter stage; it does not import the app or its FFmpeg exporter.
export const BASS_BOOST_DB = 18;
export const BASS_BOOST_FREQUENCY = 230;
export const BASS_BOOST_DETUNE = 650;
// Half-dB samples of this shelf's response at the ten displayed EQ frequencies.
export const BASS_BOOST_GAINS = [18, 18, 17.5, 13, 4, 0.5, 0, 0, 0, 0];
export function configureBassBoost(filter: BiquadFilterNode, now: number): void {
  filter.type = "lowshelf";
  filter.frequency.setTargetAtTime(BASS_BOOST_FREQUENCY, now, 0.02);
  filter.detune.setTargetAtTime(BASS_BOOST_DETUNE, now, 0.02);
  filter.gain.setTargetAtTime(BASS_BOOST_DB, now, 0.02);
}
export function createBassClipCurve(): Float32Array<ArrayBuffer> {
  // WaveShaper clamps out-of-range input to its endpoint values, matching
  // the reference's sample clamp without an asynchronous AudioWorklet load.
  return new Float32Array([-1, 1]);
}

