import { useEffect, useRef, useState } from 'react';
import { useApp } from '../state/appContext';
import { TRACKS_BY_ID } from '../data/tracks';
import { PALETTES } from '../data/palettes';
import type { Difficulty, TrackChart } from '../engine/chartTypes';
import { loadChart } from '../engine/chartLoader';
import { AudioClock } from '../engine/audioClock';
import { GameEngine, type HudState, type RunResult } from '../engine/gameEngine';
import { recordRun, type BestRecord } from '../state/storage';
import { rgbCss } from '../engine/colors';
import { IconPause } from '../components/icons';
import { WordArt } from '../components/WordArt';
import { sfx, speakThen } from '../audio/sfx';
import { submitScore } from '../online/leaderboard';

/** Ring target shown on a pad button — matches the round disco-ball notes. */
function PadTarget() {
  return (
    <svg className="pad-target" viewBox="-52 -52 104 104" aria-hidden>
      <circle className="pad-ring" cx="0" cy="0" r="34" />
      <circle className="pad-pip" cx="0" cy="0" r="9" />
    </svg>
  );
}

type Phase = 'loading' | 'error' | 'countdown' | 'playing' | 'paused';

const KEY_MAP = ['d', 'f', 'j', 'k', 'l'];
const KB_PTR_BASE = 100000; // synthetic pointer ids for keyboard keys (one per lane)

/** Score as at least six digits ("000,302"), marking the unlit leading zeros. */
function padScore(score: number): { ch: string; lead: boolean }[] {
  const digits = String(Math.max(0, Math.round(score)));
  const padded = digits.padStart(6, '0');
  const firstReal = padded.length - digits.length;
  const out: { ch: string; lead: boolean }[] = [];
  for (let i = 0; i < padded.length; i++) {
    const fromEnd = padded.length - i;
    if (i > 0 && fromEnd % 3 === 0) out.push({ ch: ',', lead: i <= firstReal });
    out.push({ ch: padded[i], lead: i < firstReal });
  }
  return out;
}

export function GameplayScreen({ trackId, difficulty, challenge }: { trackId: string; difficulty: Difficulty; challenge?: import('../online/leaderboard').Challenge }) {
  const { navigate, settings } = useApp();
  const track = TRACKS_BY_ID[trackId];
  const pal = PALETTES[track.paletteKey];

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const clockRef = useRef<AudioClock | null>(null);
  const chartRef = useRef<TrackChart | null>(null);

  const [phase, setPhase] = useState<Phase>('loading');
  const [count, setCount] = useState(-1);
  const [fallback, setFallback] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [hud, setHud] = useState<HudState>({
    score: 0, combo: 0, accuracy: 0, progress: 0, perfect: 0, great: 0, good: 0, miss: 0,
  });
  const [laneCount, setLaneCount] = useState(4);
  const [titleIntro, setTitleIntro] = useState(false);
  const laneElsRef = useRef<(HTMLButtonElement | null)[]>([]);
  const keyDownRef = useRef<Set<number>>(new Set());
  const laneControlsRef = useRef<HTMLDivElement | null>(null);
  const pointerLaneRef = useRef<Map<number, number>>(new Map());
  const laneCountsRef = useRef<number[]>([]); // press-count per lane (for multi-touch + drag)

  const accent: [string, string, string] = ['#ffffff', rgbCss(pal.high.note), rgbCss(pal.high.glow)];

  // ---- load chart + audio ----
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const chart = await loadChart(trackId);
        if (cancelled) return;
        chartRef.current = chart;
        setLaneCount(chart.difficulties[difficulty].laneCount);
        laneElsRef.current = new Array(chart.difficulties[difficulty].laneCount).fill(null);

        const clock = new AudioClock(chart.durationMs);
        clock.setMusicVolume(settings.musicVolume);
        clockRef.current = clock;
        const url = `${import.meta.env.BASE_URL}audio/${track.audioFile}`;
        const res = await clock.load(url);
        if (cancelled) return;
        setFallback(res.isFallback);
        setPhase('countdown');
      } catch (e) {
        if (cancelled) return;
        setErrorMsg(e instanceof Error ? e.message : 'Failed to load chart');
        setPhase('error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [trackId, difficulty, track.audioFile]);

  // ---- "Are you ready?" → deliberate pause → countdown → start ----
  useEffect(() => {
    if (phase !== 'countdown') return;
    let cancelled = false;
    let started = false; // guards against the TTS callback and the safety timer both firing
    let iv: number | undefined;
    const timers: number[] = [];
    setCount(-1); // -1 = the pre-song "ARE YOU READY?" moment (voice plays, no number yet)

    const runCountdown = () => {
      if (cancelled || started) return;
      started = true;
      setCount(3);
      let n = 3;
      sfx.play('countdown');
      iv = window.setInterval(() => {
        n -= 1;
        if (n > 0) {
          setCount(n);
          sfx.play('countdown');
        } else {
          if (iv) clearInterval(iv);
          setCount(0);
          sfx.play('countdownGo');
          startEngine();
        }
      }, 750);
    };

    // Make sure the audio path is unlocked, then speak the DDR cue. We hold on the
    // "ARE YOU READY?" moment for a deliberate beat (a real pause) BEFORE the 3-2-1 begins,
    // whether or not the device's TTS actually spoke — so the moment always lands.
    sfx.unlock();
    speakThen('Are you ready?', Math.max(0.9, settings.sfxVolume), () => {
      timers.push(window.setTimeout(runCountdown, 700)); // the pause after the voice
    });
    // Hard safety: if the TTS callback never fires (some WebViews), start the countdown anyway.
    timers.push(window.setTimeout(runCountdown, 2600));

    return () => {
      cancelled = true;
      if (iv) clearInterval(iv);
      timers.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const startEngine = () => {
    const canvas = canvasRef.current;
    const chart = chartRef.current;
    const clock = clockRef.current;
    if (!canvas || !chart || !clock) return;

    const engine = new GameEngine({
      canvas,
      chart,
      difficulty,
      palette: pal,
      clock,
      latencyOffsetMs: settings.latencyOffsetMs,
      visualIntensity: settings.visualIntensity,
      hapticsEnabled: settings.haptics,
      sfxVolume: settings.sfxVolume,
      onHud: setHud,
      onFinish: handleFinish,
    });
    engineRef.current = engine;
    // Dev-only perf/debug handle (stripped from production builds).
    if (import.meta.env.DEV) (window as unknown as { __rrEngine?: GameEngine }).__rrEngine = engine;
    void clock.start().then(() => {
      engine.start();
      setPhase('playing');
      // Big song-title splash that fades out before the notes reach the hit zone.
      setTitleIntro(true);
      window.setTimeout(() => setTitleIntro(false), 2100);
    });
  };

  const handleFinish = (result: RunResult) => {
    const record: BestRecord = {
      score: result.totals.score,
      accuracy: result.accuracy,
      vibeScore: result.vibeScore,
      grade: result.grade,
      stars: result.stars,
      perfectPercent: result.perfectPercent,
      maxCombo: result.totals.maxCombo,
      playedAt: Date.now(),
    };
    const sub = recordRun(trackId, difficulty, record, {
      perfect: result.totals.perfect,
      great: result.totals.great,
      good: result.totals.good,
      miss: result.totals.miss,
      durationMs: chartRef.current?.durationMs ?? 0,
    });
    if (sub.expertJustUnlocked) sfx.play('unlock');
    else if (sub.isNewRecord) sfx.play('record');
    // Push new personal bests to the online leaderboard (fire-and-forget; silent if offline).
    if (sub.isNewRecord) {
      void submitScore({
        trackId,
        difficulty,
        score: result.totals.score,
        accuracy: result.accuracy,
        perfectPercent: result.perfectPercent,
        maxCombo: result.totals.maxCombo,
        grade: String(result.grade),
      });
    }
    navigate({
      name: 'results',
      result,
      isNewRecord: sub.isNewRecord,
      expertJustUnlocked: sub.expertJustUnlocked,
      challenge,
    });
  };

  // ---- resize ----
  useEffect(() => {
    const onResize = () => engineRef.current?.resize();
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
    };
  }, []);

  // ---- keyboard (desktop): keydown = press, keyup = release (for holds) ----
  useEffect(() => {
    const onDown = (e: KeyboardEvent) => {
      if (phase !== 'playing') return;
      const idx = KEY_MAP.indexOf(e.key.toLowerCase());
      if (idx >= 0 && idx < laneCount) {
        e.preventDefault();
        if (keyDownRef.current.has(idx)) return; // ignore auto-repeat
        keyDownRef.current.add(idx);
        engineRef.current?.pointerDown(KB_PTR_BASE + idx, idx);
        setPadActive(idx, true);
      }
    };
    const onUp = (e: KeyboardEvent) => {
      const idx = KEY_MAP.indexOf(e.key.toLowerCase());
      if (idx >= 0 && idx < laneCount) {
        keyDownRef.current.delete(idx);
        engineRef.current?.pointerUp(KB_PTR_BASE + idx);
        setPadActive(idx, false);
      }
    };
    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    return () => {
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, laneCount]);

  // ---- cleanup ----
  useEffect(() => {
    return () => {
      engineRef.current?.destroy();
      clockRef.current?.stop();
    };
  }, []);

  // Imperative pad visuals (no React re-render per tap → lower input latency).
  const setPadActive = (lane: number, on: boolean) => {
    const el = laneElsRef.current[lane];
    if (el) el.classList.toggle('active', on);
  };
  // ---- per-finger pad input: each finger is tracked by id, so a single finger can be pressed on
  //      the start orb and DRAGGED across lanes to follow a slide (and lifting mid-slide fails). ---
  const ensureCounts = () => {
    if (laneCountsRef.current.length !== laneCount) laneCountsRef.current = new Array(laneCount).fill(0);
    return laneCountsRef.current;
  };
  const padVisualDown = (lane: number) => {
    const c = ensureCounts();
    if (c[lane] === 0) setPadActive(lane, true);
    c[lane] += 1;
  };
  const padVisualUp = (lane: number) => {
    const c = ensureCounts();
    if (c[lane] > 0) {
      c[lane] -= 1;
      if (c[lane] === 0) setPadActive(lane, false);
    }
  };
  const laneFromClientX = (clientX: number) => {
    const el = laneControlsRef.current;
    if (!el) return -1;
    const r = el.getBoundingClientRect();
    return Math.max(0, Math.min(laneCount - 1, Math.floor((clientX - r.left) / (r.width / laneCount))));
  };
  const onPadDown = (e: React.PointerEvent) => {
    if (phase !== 'playing') return;
    e.preventDefault();
    laneControlsRef.current?.setPointerCapture?.(e.pointerId);
    const lane = laneFromClientX(e.clientX);
    if (lane < 0) return;
    pointerLaneRef.current.set(e.pointerId, lane);
    engineRef.current?.pointerDown(e.pointerId, lane);
    padVisualDown(lane);
  };
  const onPadMove = (e: React.PointerEvent) => {
    const map = pointerLaneRef.current;
    if (!map.has(e.pointerId)) return;
    const lane = laneFromClientX(e.clientX);
    const prev = map.get(e.pointerId)!;
    if (lane !== prev && lane >= 0) {
      engineRef.current?.pointerMove(e.pointerId, lane); // drag → follow the slide's moving point
      padVisualUp(prev);
      padVisualDown(lane);
      map.set(e.pointerId, lane);
    }
  };
  const onPadUp = (e: React.PointerEvent) => {
    const map = pointerLaneRef.current;
    const prev = map.get(e.pointerId);
    if (prev !== undefined) {
      engineRef.current?.pointerUp(e.pointerId); // lifting resolves/fails any slide this finger held
      padVisualUp(prev);
      map.delete(e.pointerId);
    }
  };

  const doPause = () => {
    if (phase !== 'playing') return;
    engineRef.current?.pause();
    clockRef.current?.pause();
    setPhase('paused');
  };
  const doResume = () => {
    // Resume directly — do NOT route through the 'countdown' phase, which would
    // re-run the countdown effect and spawn a second engine.
    clockRef.current?.resume();
    engineRef.current?.resume();
    setPhase('playing');
  };
  const doQuit = () => {
    engineRef.current?.destroy();
    clockRef.current?.stop();
    navigate({ name: 'songselect' });
  };

  return (
    <div className="gameplay">
      {/* Pre-roll stage: the song's own colors, lanes and grid, so loading and the countdown sit on
          the playfield instead of a black void. The engine's canvas paints over it once the song starts. */}
      {phase !== 'playing' && phase !== 'paused' && (
        <div
          className="stage-backdrop"
          aria-hidden
          style={{
            ['--sb-glow' as string]: rgbCss(pal.high.bgGlow, 0.42),
            ['--sb-base' as string]: rgbCss(pal.low.bgGlow),
            ['--sb-deep' as string]: rgbCss(pal.low.bgDeep),
            ['--sb-lane' as string]: rgbCss(pal.high.lane, 0.55),
            ['--sb-hit' as string]: rgbCss(pal.high.glow),
            ['--lanes' as string]: laneCount,
          }}
        >
          <div className="sb-grid" />
          {Array.from({ length: laneCount - 1 }).map((_, i) => (
            <span key={i} className="sb-lane" style={{ left: `${((i + 1) / laneCount) * 100}%` }} />
          ))}
          <div className="sb-beam" />
        </div>
      )}
      <canvas ref={canvasRef} className="game-canvas" />

      {/* HUD */}
      {(phase === 'playing' || phase === 'paused' || phase === 'countdown') && (
        <div className="hud">
          <div className="hud-top">
            <div className="hud-score">
              <div className="hud-score-val" aria-label={`Score ${hud.score}`}>
                {/* Arcade-style fixed-width counter: unlit leading zeros keep the HUD from shifting
                    as the score grows. */}
                {padScore(hud.score).map((f, i) =>
                  f.ch === ',' ? (
                    <span key={i} className={`flap-sep${f.lead ? ' is-lead' : ''}`}>,</span>
                  ) : (
                    <span key={i} className={`flap${f.lead ? ' is-lead' : ''}`}>{f.ch}</span>
                  ),
                )}
              </div>
            </div>
            {/* Accuracy sits over the progress bar, clear of the GROOVE gauge drawn just below the HUD. */}
            <div className="hud-mid">
              <div className="hud-acc">{hud.accuracy.toFixed(1)}%</div>
              <div className="hud-progress">
                <div className="hud-progress-fill" style={{ width: `${hud.progress * 100}%`, background: `linear-gradient(90deg, ${rgbCss(pal.low.glow)}, ${rgbCss(pal.high.glow)})` }} />
              </div>
            </div>
            <button className="icon-btn" onClick={doPause} aria-label="Pause">
              <IconPause size={20} />
            </button>
          </div>
        </div>
      )}

      {/* Lane controls */}
      {(phase === 'playing' || phase === 'paused' || phase === 'countdown') && (
        <div
          className="lane-controls"
          ref={laneControlsRef}
          style={{ '--lanes': laneCount } as React.CSSProperties}
          onPointerDown={onPadDown}
          onPointerMove={onPadMove}
          onPointerUp={onPadUp}
          onPointerCancel={onPadUp}
          onLostPointerCapture={onPadUp}
        >
          {Array.from({ length: laneCount }).map((_, i) => (
            <button
              key={i}
              ref={(el) => { laneElsRef.current[i] = el; }}
              className="lane-btn"
              style={{ ['--pad' as string]: rgbCss(pal.high.glow) }}
              tabIndex={-1}
              aria-label={`Lane ${i + 1}`}
            >
              <PadTarget />
            </button>
          ))}
        </div>
      )}

      {/* Loading */}
      {phase === 'loading' && (
        <div className="overlay center">
          <div className="loader-ring" />
          <div style={{ height: 40, marginTop: 20, width: 260 }}>
            <WordArt text="LOADING" size={26} colors={accent} fitHeight />
          </div>
          <div className="subtle" style={{ marginTop: 6 }}>{track.title}</div>
        </div>
      )}

      {/* Error */}
      {phase === 'error' && (
        <div className="overlay center">
          <div style={{ height: 44, width: 280 }}>
            <WordArt text="TRACK ERROR" size={26} colors={['#ffd9df', '#ff9db0', '#ff5d73']} fitHeight />
          </div>
          <div className="subtle" style={{ marginTop: 10, maxWidth: 300, textAlign: 'center' }}>{errorMsg}</div>
          <button className="btn btn-primary" style={{ marginTop: 20 }} onClick={doQuit}>
            Back to Songs
          </button>
        </div>
      )}

      {/* "Are you ready?" pre-song moment (voice plays here, before the 3-2-1) */}
      {phase === 'countdown' && count === -1 && (
        <div className="overlay center countdown">
          <div style={{ height: 90, width: 'min(520px, 88vw)' }}>
            <WordArt text="ARE YOU READY?" size={40} colors={accent} tilt={-3} fitHeight />
          </div>
        </div>
      )}

      {/* Countdown */}
      {phase === 'countdown' && count > 0 && (
        <div className="overlay center countdown">
          <div style={{ height: 140, width: 200 }}>
            <WordArt text={`${count}`} size={120} colors={accent} tilt={0} fitHeight />
          </div>
        </div>
      )}
      {phase === 'countdown' && count === 0 && (
        <div className="overlay center countdown">
          <div style={{ height: 120, width: 260 }}>
            <WordArt text="GO!" size={96} colors={['#fff', '#8bff9b', '#22d3ee']} fitHeight />
          </div>
        </div>
      )}

      {/* Song-title splash — big word-art intro that fades before notes arrive */}
      {titleIntro && (
        <div className="song-splash" aria-hidden>
          <div className="song-splash-inner">
            <div className="song-splash-kicker">NOW PLAYING</div>
            <div style={{ width: '100%' }}>
              <WordArt text={track.title} size={48} colors={accent} tilt={-4} />
            </div>
          </div>
        </div>
      )}

      {/* Audio fallback banner */}
      {fallback && phase === 'playing' && (
        <div className="fallback-banner">
          Silent mode — drop <b>{track.audioFile}</b> into public/audio to hear it
        </div>
      )}

      {/* Pause overlay */}
      {phase === 'paused' && (
        <div className="overlay center pause-menu">
          <div style={{ height: 60, width: 240 }}>
            <WordArt text="PAUSED" size={40} colors={accent} fitHeight />
          </div>
          <div className="stack" style={{ width: 240, marginTop: 20 }}>
            <button className="btn btn-primary btn-block" onClick={doResume}>Resume</button>
            <button className="btn btn-ghost btn-block" onClick={() => navigate({ name: 'ready', trackId, difficulty })}>Restart</button>
            <button className="btn btn-ghost btn-block" onClick={doQuit}>Quit to Songs</button>
          </div>
        </div>
      )}
    </div>
  );
}
