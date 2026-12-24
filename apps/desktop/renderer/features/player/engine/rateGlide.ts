/** how the music sounds: its speed, and how much higher or lower than recorded */
export interface Sound {
  rate: number;
  semitones: number;
}

/** settles in about a second, without a jolt at the start */
const PULL = 5.2;
const CLOSE = 0.02;
const STEP_MS = 30;
/** a phone that was busy for a moment does not leap */
const LONGEST_STEP_MS = 400;

export const semitonesOf = (rate: number): number => 12 * Math.log2(rate);

/** a spring that never swings past its goal */
export class Spring {
  private speed = 0;
  constructor(public at: number) {}

  step(goal: number, seconds: number): number {
    const away = this.at - goal;
    const push = (this.speed + PULL * away) * seconds;
    const fade = Math.exp(-PULL * seconds);
    this.speed = (this.speed - PULL * push) * fade;
    this.at = goal + (away + push) * fade;
    return this.at;
  }

  rests(goal: number): boolean {
    return Math.abs(this.at - goal) < CLOSE && Math.abs(this.speed) < CLOSE * 5;
  }
}

/**
 * Slides the music from one speed and pitch to another, like a record that is
 * slowed down by hand. Speed is counted in semitones as well, that is how an
 * ear hears it. A new goal on the way keeps the momentum.
 */
export class RateGlide {
  private timer: ReturnType<typeof setInterval> | null = null;
  private goal: Sound = { rate: 1, semitones: 0 };
  private rate = new Spring(0);
  private pitch = new Spring(0);
  private last = 0;

  constructor(
    private readonly apply: (sound: Sound) => void,
    private readonly now: () => number = () => performance.now(),
  ) {}

  get active(): boolean {
    return this.timer !== null;
  }

  get sound(): Sound {
    return { rate: 2 ** (this.rate.at / 12), semitones: this.pitch.at };
  }

  /** `done` runs once it has arrived, not when it is stopped */
  to(from: Sound, goal: Sound, done: () => void): void {
    if (!this.active) {
      this.rate = new Spring(semitonesOf(from.rate));
      this.pitch = new Spring(from.semitones);
      this.last = this.now();
    } else clearInterval(this.timer!);
    this.goal = goal;
    this.timer = setInterval(() => this.step(done), STEP_MS);
  }

  stop(): void {
    if (this.timer !== null) clearInterval(this.timer);
    this.timer = null;
  }

  private step(done: () => void): void {
    const now = this.now();
    const seconds = Math.min(LONGEST_STEP_MS, now - this.last) / 1000;
    this.last = now;
    const speed = semitonesOf(this.goal.rate);
    const rate = 2 ** (this.rate.step(speed, seconds) / 12);
    const semitones = this.pitch.step(this.goal.semitones, seconds);
    if (this.rate.rests(speed) && this.pitch.rests(this.goal.semitones)) {
      this.stop();
      done();
    } else this.apply({ rate, semitones });
  }
}
