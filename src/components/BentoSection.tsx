import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Briefcase,
  Code2,
  Disc3,
  ExternalLink,
  Layers,
  MapPin,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { BentoAudioEngine } from '../audio/bentoAudio';
import { RESUME_PDF_PATH, type UserProfileData } from '../profileData';

interface BentoSectionProps {
  profile: UserProfileData;
  onScrollToDepot: () => void;
  onOpenProfileDrawer: () => void;
}

const TRACKS = [
  { title: 'DEEP FOCUS', artist: 'Suraj · Late Night Code', duration: 192, startAt: 34 },
  { title: 'SLOW BLOOM', artist: 'Juno Vale', duration: 192, startAt: 34 },
  { title: 'BUILD & SHIP', artist: 'Open Source Sessions', duration: 178, startAt: 22 },
];

const HOW_STEPS = [
  {
    label: 'Step 01',
    title: '01 Data & Discovery',
    body: 'I clean and explore datasets with Python, Pandas, and Scikit-Learn to uncover clear patterns before writing production code.',
  },
  {
    label: 'Step 02',
    title: '02 API & Architecture',
    body: 'I design clean Django, Node.js, and REST APIs paired with modular React interfaces built for reliability and speed.',
  },
  {
    label: 'Step 03',
    title: '03 AI & Containers',
    body: 'I integrate Gemini models, RAG pipelines, and Google ADK agents, then package services cleanly with Docker.',
  },
  {
    label: 'Step 04',
    title: '04 Testing & Open Source',
    body: 'I verify endpoints with pytest and Postman, and collaborate globally via Gerrit, Phabricator, and GitHub pull requests.',
  },
];

// Deterministic 78-bar waveform with two loud bursts
const WAVE_HEIGHTS = Array.from({ length: 78 }, (_, i) => {
  const burst1 = Math.exp(-Math.pow((i - 22) / 5.5, 2)) * 13;
  const burst2 = Math.exp(-Math.pow((i - 54) / 6.5, 2)) * 14;
  const seed = Math.abs(Math.sin(i * 12.9898 + 4.1414) * 43758.5453) % 1;
  return Math.round(Math.min(26, 4 + seed * 8 + burst1 + burst2));
});

const VOICE_DURATION = 32;

function formatTime(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

function formatTrackTime(sec: number): string {
  const clamped = Math.max(0, Math.floor(sec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
}

export const BentoSection: React.FC<BentoSectionProps> = ({
  profile,
  onScrollToDepot,
  onOpenProfileDrawer,
}) => {
  const sectionRef = useRef<HTMLElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const clockElRef = useRef<HTMLDivElement | null>(null);

  const timelineListRef = useRef<HTMLDivElement | null>(null);
  const timelineTrackRef = useRef<HTMLDivElement | null>(null);
  const haloRef = useRef<HTMLSpanElement | null>(null);
  const waveBarsRef = useRef<(HTMLSpanElement | null)[]>([]);
  const voiceTimeRef = useRef<HTMLSpanElement | null>(null);
  const trackFillRef = useRef<HTMLDivElement | null>(null);
  const trackTimeRef = useRef<HTMLSpanElement | null>(null);

  const audioRef = useRef<BentoAudioEngine | null>(null);

  const [entered, setEntered] = useState(false);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [trackIdx, setTrackIdx] = useState(0);
  const [trackPlaying, setTrackPlaying] = useState(true);
  const [trackMuted, setTrackMuted] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);
  const [activeStep, setActiveStep] = useState(0);

  // Mutable animation state read/written inside the single rAF clock loop
  const stateRef = useRef({
    enteredAt: null as number | null,
    voiceStartedAuto: false,
    voicePlaying: false,
    voicePos: 0,
    trackPlaying: true,
    trackPos: TRACKS[0].startAt,
    trackDuration: TRACKS[0].duration,
    lastClockSec: 0,
    stepTimer: 0,
    holdRemaining: 0,
    activeStep: 0,
  });

  useEffect(() => {
    const engine = new BentoAudioEngine();
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    stateRef.current.trackPlaying = trackPlaying;
  }, [trackPlaying]);

  useEffect(() => {
    audioRef.current?.setMuted(trackMuted);
  }, [trackMuted]);

  useEffect(() => {
    stateRef.current.trackPos = TRACKS[trackIdx].startAt;
    stateRef.current.trackDuration = TRACKS[trackIdx].duration;
    if (trackTimeRef.current) {
      trackTimeRef.current.textContent = formatTrackTime(TRACKS[trackIdx].startAt);
    }
    if (trackFillRef.current) {
      trackFillRef.current.style.width = `${(TRACKS[trackIdx].startAt / TRACKS[trackIdx].duration) * 100}%`;
    }
    if (audioUnlocked && trackPlaying) {
      void audioRef.current?.playTrack(trackIdx);
    }
  }, [trackIdx, audioUnlocked, trackPlaying]);

  // Scale 1440x960 stage cleanly to fit desktop viewport without cropping
  useEffect(() => {
    const updateScale = () => {
      const stage = stageRef.current;
      if (!stage) return;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (vw <= 820) {
        stage.style.transform = '';
      } else {
        const scale = Math.min(vw / 1440, vh / 960);
        stage.style.transform = `scale(${scale})`;
      }
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  // Trigger entrance stagger when Bento section enters viewport
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setEntered(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setEntered(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Single Web Animation clock + single requestAnimationFrame loop
  useEffect(() => {
    const clockEl = clockElRef.current;
    if (!clockEl) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setEntered(true);
      if (trackFillRef.current) {
        trackFillRef.current.style.width = `${(TRACKS[0].startAt / TRACKS[0].duration) * 100}%`;
      }
      return;
    }

    const clockAnim = clockEl.animate(
      [{ transform: 'translateX(0px)' }, { transform: 'translateX(1px)' }],
      { duration: 1_000_000_000, iterations: Infinity }
    );

    let raf = 0;

    const tick = () => {
      const tSec = Number(clockAnim.currentTime ?? 0) / 1000;
      const st = stateRef.current;
      const dt = Math.max(0, Math.min(0.1, tSec - st.lastClockSec));
      st.lastClockSec = tSec;

      if (entered && st.enteredAt === null) {
        st.enteredAt = tSec;
      }

      const sinceEnter = st.enteredAt !== null ? tSec - st.enteredAt : 0;

      // 1. Available dot pulsing halo (1 -> 2.4 every 1.8s)
      if (haloRef.current) {
        const p = (tSec % 1.8) / 1.8;
        haloRef.current.style.transform = `scale(${1 + 1.4 * p})`;
        haloRef.current.style.opacity = `${Math.max(0, 0.65 * (1 - p))}`;
      }

      // 2. Experience timeline continuous upward drift at 9px/s
      if (timelineListRef.current && timelineTrackRef.current) {
        const listH = timelineListRef.current.offsetHeight;
        if (listH > 0) {
          const offset = (tSec * 9) % listH;
          timelineTrackRef.current.style.transform = `translate3d(0, ${-offset}px, 0)`;
        }
      }

      // 3. Voice note auto-starts at 1.3s after entering and plays for 32s
      if (entered && !st.voiceStartedAuto && sinceEnter >= 1.3) {
        st.voiceStartedAuto = true;
        st.voicePlaying = true;
        setVoicePlaying(true);
      }
      if (st.voicePlaying) {
        st.voicePos += dt;
        if (st.voicePos >= VOICE_DURATION) {
          st.voicePos = 0;
          st.voicePlaying = false;
          setVoicePlaying(false);
          if (audioRef.current?.getActiveKind() === 'voice') {
            audioRef.current.stop();
          }
        }
      }
      const voiceFrac = st.voicePos / VOICE_DURATION;
      const playheadIndex = voiceFrac * WAVE_HEIGHTS.length;
      for (let i = 0; i < WAVE_HEIGHTS.length; i++) {
        const bar = waveBarsRef.current[i];
        if (!bar) continue;
        const passed = i <= playheadIndex;
        bar.style.backgroundColor = passed ? '#2A2624' : '#CFCBC4';
        if (st.voicePlaying) {
          const dist = Math.abs(i - playheadIndex);
          if (dist < 4) {
            const proximity = 1 - dist / 4;
            const bounce = 1 + 0.55 * proximity * Math.abs(Math.sin(tSec * 9 + i * 0.7));
            bar.style.transform = `scaleY(${bounce.toFixed(3)})`;
          } else {
            bar.style.transform = 'scaleY(1)';
          }
        } else {
          bar.style.transform = 'scaleY(1)';
        }
      }
      if (voiceTimeRef.current) {
        voiceTimeRef.current.textContent = formatTime(st.voicePos);
      }

      // 4. Song timer ticking from 00:34 through 3:12
      if (st.trackPlaying) {
        st.trackPos += dt;
        if (st.trackPos >= st.trackDuration) {
          st.trackPos = 0;
        }
      }
      if (trackFillRef.current) {
        trackFillRef.current.style.width = `${(st.trackPos / st.trackDuration) * 100}%`;
      }
      if (trackTimeRef.current) {
        trackTimeRef.current.textContent = formatTrackTime(st.trackPos);
      }

      // 5. How I work auto-advance every 1.9s (hold 6s after manual click)
      if (entered) {
        if (st.holdRemaining > 0) {
          st.holdRemaining = Math.max(0, st.holdRemaining - dt);
        } else {
          st.stepTimer += dt;
          if (st.stepTimer >= 1.9) {
            st.stepTimer -= 1.9;
            st.activeStep = (st.activeStep + 1) % HOW_STEPS.length;
            setActiveStep(st.activeStep);
          }
        }
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      clockAnim.cancel();
    };
  }, [entered]);

  const toggleVoice = () => {
    const st = stateRef.current;
    st.voiceStartedAuto = true;
    const engine = audioRef.current;
    if (!audioUnlocked && st.voicePlaying) {
      // First tap while silent auto-play is active unlocks sound immediately
      setAudioUnlocked(true);
      setTrackMuted(false);
      setTrackPlaying(false);
      engine?.setMuted(false);
      void engine?.playVoiceNote();
      return;
    }

    const nextPlaying = !st.voicePlaying;
    st.voicePlaying = nextPlaying;
    setVoicePlaying(nextPlaying);
    setAudioUnlocked(true);
    setTrackMuted(false);
    engine?.setMuted(false);
    if (nextPlaying) {
      setTrackPlaying(false);
      void engine?.playVoiceNote();
    } else if (engine?.getActiveKind() === 'voice') {
      engine.stop();
    }
  };

  const seekVoice = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    stateRef.current.voicePos = frac * VOICE_DURATION;
    stateRef.current.voiceStartedAuto = true;
    stateRef.current.voicePlaying = true;
    setVoicePlaying(true);
    setAudioUnlocked(true);
    setTrackMuted(false);
    setTrackPlaying(false);
    audioRef.current?.setMuted(false);
    void audioRef.current?.playVoiceNote();
  };

  const stopVoiceIfPlaying = () => {
    if (stateRef.current.voicePlaying) {
      stateRef.current.voicePlaying = false;
      setVoicePlaying(false);
    }
  };

  const handleToggleTrackPlay = () => {
    const engine = audioRef.current;
    stopVoiceIfPlaying();
    if (!audioUnlocked && trackPlaying) {
      setAudioUnlocked(true);
      setTrackMuted(false);
      engine?.setMuted(false);
      void engine?.playTrack(trackIdx);
      return;
    }
    const next = !trackPlaying;
    setTrackPlaying(next);
    setAudioUnlocked(true);
    if (next) {
      setTrackMuted(false);
      engine?.setMuted(false);
      void engine?.playTrack(trackIdx);
    } else {
      engine?.stop();
    }
  };

  const handleSelectTrack = (delta: number) => {
    stopVoiceIfPlaying();
    const nextIdx = (trackIdx + delta + TRACKS.length) % TRACKS.length;
    setTrackIdx(nextIdx);
    setTrackPlaying(true);
    setAudioUnlocked(true);
    setTrackMuted(false);
    audioRef.current?.setMuted(false);
    void audioRef.current?.playTrack(nextIdx);
  };

  const handleToggleMute = () => {
    const engine = audioRef.current;
    if (!audioUnlocked) {
      stopVoiceIfPlaying();
      setAudioUnlocked(true);
      setTrackMuted(false);
      setTrackPlaying(true);
      engine?.setMuted(false);
      void engine?.playTrack(trackIdx);
      return;
    }
    const nextMuted = !trackMuted;
    setTrackMuted(nextMuted);
    engine?.setMuted(nextMuted);
  };

  const selectStep = (idx: number) => {
    stateRef.current.activeStep = idx;
    stateRef.current.stepTimer = 0;
    stateRef.current.holdRemaining = 6;
    setActiveStep(idx);
  };

  const experienceItems = useMemo(
    () => [
      { title: 'IEEE UPCON 2026 — Paper #1520', years: 'IIT Kanpur' },
      { title: 'AITO — Hyperledger & FastAPI', years: 'Aug 2026 – Now' },
      { title: 'EdiGlobe — ML Intern', years: 'Jun – Aug 2026' },
      { title: 'Wikimedia — MediaWiki Core', years: 'Jan – Sep 2026' },
      { title: 'Rocket.Chat — Contributor', years: 'Mar – Apr 2026' },
      { title: 'AI Project Analyzer', years: 'Jan – Mar 2026' },
      { title: 'IBM — Cloud Virtual Intern', years: 'Jul – Aug 2025' },
      { title: 'B.Tech CSE — Prasad Inst.', years: '2023 – 2027' },
    ],
    []
  );

  const cityLabel = useMemo(() => {
    const first = profile.location.split(',')[0]?.replace(/\d+/g, '').trim();
    return first || 'Jaunpur';
  }, [profile.location]);

  const displayName = profile.fullName.trim() || 'Suraj Seth';
  const currentTrack = TRACKS[trackIdx];

  return (
    <section
      id="bento"
      ref={sectionRef}
      className={`bento-viewport${entered ? ' is-entered' : ''}`}
      aria-label="Suraj Seth profile bento overview"
    >
      {/* Hidden Web Animation master clock */}
      <div
        ref={clockElRef}
        aria-hidden="true"
        style={{ position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' }}
      />

      <div ref={stageRef} className="bento-stage">
        {/* Top-right navigation link back to 3D Depot + Profile drawer */}
        <div
          className="bento-top-controls bento-reveal"
          style={{ transitionDelay: '0ms' }}
        >
          <button type="button" className="bento-top-btn" onClick={onScrollToDepot}>
            <ArrowUp className="h-3.5 w-3.5" />
            3D Depot
          </button>
          <button type="button" className="bento-top-btn" onClick={onOpenProfileDrawer}>
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Edit &amp; Sync
          </button>
          <a
            className="bento-top-btn"
            href={RESUME_PDF_PATH}
            target="_blank"
            rel="noopener noreferrer"
          >
            Resume
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>

        {/* Avatar (136, 82) */}
        <div
          className="bento-avatar bento-reveal"
          style={{ transitionDelay: '80ms' }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 145 145" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
            <rect width="145" height="145" fill="#EE6A1F" />
            {/* Minimalist geometric portrait of Suraj Seth */}
            <path d="M24 145 C26 112 48 98 72.5 98 C97 98 119 112 121 145 Z" fill="#1E1C1A" />
            <path d="M58 98 L72.5 114 L87 98" fill="none" stroke="#F5F3EF" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="63" y="80" width="19" height="22" rx="8" fill="#E8B89A" />
            <ellipse cx="72.5" cy="60" rx="23" ry="26" fill="#E8B89A" />
            <path
              d="M49 57 C49 38 60 28 73 28 C87 28 97 38 97 56 C93 46 84 42 73 43 C62 43 54 47 49 57 Z"
              fill="#1E1C1A"
            />
            <circle cx="64" cy="60" r="2.2" fill="#1E1C1A" />
            <circle cx="81" cy="60" r="2.2" fill="#1E1C1A" />
            <path
              d="M66 71 Q72.5 75.5 79 71"
              fill="none"
              stroke="#1E1C1A"
              strokeWidth="2.2"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Headline (321, 92) */}
        <h1
          className="bento-headline bento-reveal"
          style={{ transitionDelay: '160ms' }}
        >
          Hi I’m {displayName} — I’m a Software Developer &amp;{' '}
          <span>CS Undergrad.</span>
          <span className="bento-headline-muted"> Open Source &amp; AI Builder.</span>
        </h1>

        {/* Bio (321, 203) */}
        <p
          className="bento-bio bento-reveal"
          style={{ transitionDelay: '240ms' }}
        >
          {profile.summary.length > 175
            ? `${profile.summary.slice(0, 172).trim()}...`
            : profile.summary}
        </p>

        {/* Voice-note pill (321, 287) */}
        <div
          className="bento-voice-pill bento-reveal"
          style={{ transitionDelay: '320ms' }}
        >
          <button
            type="button"
            className="bento-voice-play"
            onClick={toggleVoice}
            aria-label={
              !audioUnlocked || !voicePlaying ? 'Play intro voice note' : 'Pause intro voice note'
            }
          >
            {audioUnlocked && voicePlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="h-3.5 w-3.5 translate-x-[1px] fill-current" />
            )}
          </button>

          <div
            className="bento-waveform"
            onClick={seekVoice}
            role="slider"
            aria-label="Voice note progress"
            aria-valuemin={0}
            aria-valuemax={VOICE_DURATION}
            aria-valuenow={0}
            tabIndex={0}
          >
            {WAVE_HEIGHTS.map((h, i) => (
              <span
                key={i}
                ref={(el) => {
                  waveBarsRef.current[i] = el;
                }}
                className="bento-wave-bar"
                style={{ height: `${h}px` }}
              />
            ))}
          </div>

          <span ref={voiceTimeRef} className="bento-voice-time">
            0:00
          </span>
        </div>

        {/* Available for Work pill (841, 287) */}
        <a
          href={`mailto:${profile.email || 'sethsuraj520@gmail.com'}`}
          className="bento-avail-pill bento-reveal"
          style={{ transitionDelay: '400ms' }}
        >
          <span className="bento-avail-dot-wrap" aria-hidden="true">
            <span ref={haloRef} className="bento-avail-halo" />
            <span className="bento-avail-dot" />
          </span>
          Available for Work
        </a>

        {/* Row 1, Card 1: Experience (76, 390, 370x258) */}
        <article
          className="bento-card bento-exp bento-reveal"
          style={{ transitionDelay: '480ms' }}
        >
          <span className="bento-chip">
            <Briefcase className="h-3.5 w-3.5 stroke-[1.75]" />
            Experience
          </span>

          <div className="bento-timeline-mask">
            <div ref={timelineTrackRef} className="bento-timeline-track">
              <div ref={timelineListRef} className="bento-timeline-list">
                {experienceItems.map((item) => (
                  <div key={`a-${item.title}`} className="bento-timeline-item">
                    <span className="bento-timeline-dot" />
                    <span className="bento-timeline-title">{item.title}</span>
                    <span className="bento-timeline-years">{item.years}</span>
                  </div>
                ))}
              </div>
              <div className="bento-timeline-list" aria-hidden="true">
                {experienceItems.map((item) => (
                  <div key={`b-${item.title}`} className="bento-timeline-item">
                    <span className="bento-timeline-dot" />
                    <span className="bento-timeline-title">{item.title}</span>
                    <span className="bento-timeline-years">{item.years}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </article>

        {/* Row 1, Card 2: What I'm listening (463, 390, 513x258) */}
        <article
          className="bento-card bento-listen bento-reveal"
          style={{ transitionDelay: '560ms' }}
        >
          <span className="bento-chip">
            <Disc3 className="h-3.5 w-3.5 stroke-[1.75]" />
            What I’m listening
          </span>

          <div className="bento-listen-body">
            <div className="bento-album" aria-hidden="true">
              <svg viewBox="0 0 165 173" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
                <rect width="165" height="173" fill="#F4DCE4" />
                <g transform="translate(82.5, 86.5)">
                  {Array.from({ length: 16 }, (_, idx) => (
                    <ellipse
                      key={idx}
                      cx="0"
                      cy="-28"
                      rx="9.5"
                      ry="28"
                      fill={idx % 2 === 0 ? '#E8739A' : '#F29BB8'}
                      transform={`rotate(${idx * 22.5})`}
                    />
                  ))}
                  <circle cx="0" cy="0" r="14" fill="#63263A" />
                  <circle cx="0" cy="0" r="7" fill="#EE6A1F" opacity="0.85" />
                </g>
              </svg>
            </div>

            <div className="bento-track-info">
              <div className="bento-track-title">{currentTrack.title}</div>
              <div className="bento-track-artist">{currentTrack.artist}</div>

              <div className="bento-progress-wrap">
                <div
                  className="bento-progress-bar"
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    stateRef.current.trackPos = frac * stateRef.current.trackDuration;
                    stopVoiceIfPlaying();
                    setAudioUnlocked(true);
                    setTrackMuted(false);
                    setTrackPlaying(true);
                    audioRef.current?.setMuted(false);
                    void audioRef.current?.playTrack(trackIdx);
                  }}
                >
                  <div ref={trackFillRef} className="bento-progress-fill" style={{ width: '18%' }} />
                </div>
                <div className="bento-progress-times">
                  <span ref={trackTimeRef}>{formatTrackTime(currentTrack.startAt)}</span>
                  <span>{formatTrackTime(currentTrack.duration)}</span>
                </div>
              </div>

              <div className="bento-player-controls">
                <div className="bento-player-btns">
                  <button
                    type="button"
                    className="bento-ctrl-btn"
                    onClick={() => handleSelectTrack(-1)}
                    aria-label="Previous track"
                  >
                    <SkipBack className="h-4 w-4 fill-current" />
                  </button>
                  <button
                    type="button"
                    className="bento-ctrl-btn"
                    onClick={handleToggleTrackPlay}
                    aria-label={
                      !audioUnlocked
                        ? 'Play track sound'
                        : trackPlaying
                          ? 'Pause track'
                          : 'Play track'
                    }
                  >
                    {!audioUnlocked || !trackPlaying ? (
                      <Play className="h-4 w-4 fill-current" />
                    ) : (
                      <Pause className="h-4 w-4 fill-current" />
                    )}
                  </button>
                  <button
                    type="button"
                    className="bento-ctrl-btn"
                    onClick={() => handleSelectTrack(1)}
                    aria-label="Next track"
                  >
                    <SkipForward className="h-4 w-4 fill-current" />
                  </button>
                </div>

                <button
                  type="button"
                  className="bento-ctrl-btn bento-sound-toggle"
                  onClick={handleToggleMute}
                  aria-label={trackMuted || !audioUnlocked ? 'Turn on music sound' : 'Mute music'}
                >
                  {trackMuted || !audioUnlocked ? (
                    <>
                      <VolumeX className="h-4 w-4" />
                      {!audioUnlocked && <span className="bento-sound-hint">Tap for sound</span>}
                    </>
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </article>

        {/* Row 1, Card 3: What I'm reading (993, 390, 371x258) */}
        <article
          className="bento-card bento-read bento-reveal"
          style={{ transitionDelay: '640ms' }}
        >
          <span className="bento-chip">
            <BookOpen className="h-3.5 w-3.5 stroke-[1.75]" />
            What I’m reading
          </span>

          <div className="bento-read-content">
            <div className="bento-read-text">
              <h2 className="bento-book-title">Engineering AI Agents</h2>
              <div className="bento-book-author">Google ADK &amp; RAG</div>
            </div>

            <div className="bento-book-cover" aria-hidden="true">
              <svg viewBox="0 0 148 204" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg">
                <rect width="148" height="204" fill="#FFFFFF" />
                <rect x="10" y="6" width="128" height="192" rx="4" fill="#C93B2B" />
                <rect x="10" y="6" width="12" height="192" rx="2" fill="#A62B1E" />
                <line x1="25" y1="6" x2="25" y2="198" stroke="#E05C4B" strokeWidth="1" opacity="0.6" />
                <text
                  x="34"
                  y="44"
                  fill="#F6EDE1"
                  fontFamily="Inter, sans-serif"
                  fontSize="12"
                  fontWeight="700"
                  letterSpacing="0.8"
                >
                  ENGINEERING
                </text>
                <text
                  x="34"
                  y="62"
                  fill="#F6EDE1"
                  fontFamily="Inter, sans-serif"
                  fontSize="12"
                  fontWeight="700"
                  letterSpacing="0.8"
                >
                  AI AGENTS
                </text>
                <circle cx="80" cy="116" r="22" fill="none" stroke="#F6EDE1" strokeWidth="1.8" opacity="0.8" />
                <circle cx="80" cy="116" r="7" fill="#F6EDE1" opacity="0.9" />
                <text
                  x="34"
                  y="174"
                  fill="#F6EDE1"
                  fontFamily="Inter, sans-serif"
                  fontSize="8.5"
                  fontWeight="600"
                  letterSpacing="1.1"
                  opacity="0.9"
                >
                  GOOGLE ADK · PYTHON
                </text>
              </svg>
            </div>
          </div>
        </article>

        {/* Row 2, Card 1: Map (76, 665, 370x242) */}
        <article
          className="bento-card bento-map bento-reveal"
          style={{ transitionDelay: '720ms' }}
        >
          <div className="bento-inset-frame">
            <svg viewBox="0 0 348 220" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <rect width="348" height="220" fill="#ECEAE5" />
              {/* Gomti River estuary */}
              <path
                d="M-10 148 Q70 112 146 138 T280 120 T360 156 L360 225 L-10 225 Z"
                fill="#DFDDD7"
              />
              {/* Fine street grid */}
              <g stroke="#F8F7F4" strokeWidth="2.5" fill="none">
                <path d="M18 0 L54 220" />
                <path d="M98 0 L132 138" />
                <path d="M184 0 L172 135" />
                <path d="M266 0 L248 220" />
                <path d="M0 36 L348 54" />
                <path d="M0 84 L348 76" />
                <path d="M0 122 L290 106" />
              </g>
              <g stroke="#D5D2CB" strokeWidth="1" fill="none">
                <path d="M58 18 L192 26 L210 92 L72 98 Z" />
                <path d="M214 28 L312 18 L302 98 L210 92 Z" />
                <circle cx="174" cy="82" r="9" />
              </g>
            </svg>

            <div className="bento-map-title">{cityLabel}</div>

            <span className="bento-float-pill">
              <MapPin className="h-3.5 w-3.5 text-[#EE6A1F]" />
              {cityLabel}, UP
            </span>
          </div>
        </article>

        {/* Row 2, Card 2: Open Source / Photo slot (463, 665, 330x242) */}
        <article
          className="bento-card bento-photo bento-reveal"
          style={{ transitionDelay: '800ms' }}
        >
          <div className="bento-inset-frame">
            <svg viewBox="0 0 308 220" width="100%" height="100%" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <defs>
                <linearGradient id="osGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#1F2E5C" />
                  <stop offset="100%" stopColor="#1A1D2B" />
                </linearGradient>
              </defs>
              <rect width="308" height="220" fill="url(#osGrad)" />
              {/* Subtle contribution grid */}
              <g opacity="0.22">
                {Array.from({ length: 14 }, (_, col) =>
                  Array.from({ length: 7 }, (_, row) => {
                    const active = (col * 7 + row * 3) % 5 === 0 || (col + row) % 4 === 0;
                    return (
                      <rect
                        key={`${col}-${row}`}
                        x={24 + col * 19}
                        y={22 + row * 19}
                        width="13"
                        height="13"
                        rx="3"
                        fill={active ? '#EE6A1F' : '#F6EDE1'}
                      />
                    );
                  })
                )}
              </g>
              {/* Commit / PR flow lines */}
              <path
                d="M42 152 C92 152 108 88 158 88 C206 88 218 122 268 122"
                fill="none"
                stroke="#8FC3E6"
                strokeWidth="3"
                strokeLinecap="round"
              />
              <circle cx="42" cy="152" r="6" fill="#EE6A1F" />
              <circle cx="158" cy="88" r="6" fill="#F6EDE1" />
              <circle cx="268" cy="122" r="6" fill="#3BC45E" />
            </svg>

            <span className="bento-float-pill">
              <Code2 className="h-3.5 w-3.5 text-[#EE6A1F]" />
              I love open-source &amp; AI
            </span>
          </div>
        </article>

        {/* Row 2, Card 3: How I work (810, 665, 554x242) */}
        <article
          className="bento-card bento-how bento-reveal"
          style={{ transitionDelay: '880ms' }}
        >
          <span className="bento-chip">
            <Layers className="h-3.5 w-3.5 stroke-[1.75]" />
            How I work
          </span>

          <div className="bento-how-stage">
            {HOW_STEPS.map((step, idx) => {
              const isCurrent = idx === activeStep;
              const isPast = idx < activeStep;
              return (
                <div
                  key={step.label}
                  className="bento-how-step"
                  style={{
                    opacity: isCurrent ? 1 : 0,
                    transform: isCurrent
                      ? 'translateY(0)'
                      : isPast
                        ? 'translateY(-14px)'
                        : 'translateY(14px)',
                    pointerEvents: isCurrent ? 'auto' : 'none',
                  }}
                >
                  <h3 className="bento-how-title">{step.title}</h3>
                  <p className="bento-how-body">{step.body}</p>
                </div>
              );
            })}
          </div>

          <div className="bento-seg" role="tablist" aria-label="How I work steps">
            <div
              className="bento-seg-pill"
              style={{ transform: `translateX(${activeStep * 100}%)` }}
            />
            {HOW_STEPS.map((step, idx) => (
              <button
                key={step.label}
                type="button"
                role="tab"
                aria-selected={idx === activeStep}
                className={`bento-seg-btn${idx === activeStep ? ' is-active' : ''}`}
                onClick={() => selectStep(idx)}
              >
                {step.label}
              </button>
            ))}
          </div>
        </article>
      </div>
    </section>
  );
};
