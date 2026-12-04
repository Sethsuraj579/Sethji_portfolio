import React, { Component, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import {
  auth,
  googleProvider,
  saveDepotProgress,
  saveUserProfile,
  subscribeDepotProgress,
  subscribeUserProfile,
} from './firebase';
import { DepotController, type CardBox } from './depot/DepotScene';
import { BentoSection } from './components/BentoSection';
import { ProfileDrawer } from './components/ProfileDrawer';
import {
  buildCardOverridesFromProfile,
  CONTAINER_SPECS,
  DEFAULT_PROFILE,
  DEFAULT_PROGRESS,
  NADIA_PRESET_OVERRIDES,
  type DepotProgressData,
  type UserProfileData,
} from './profileData';

const LOCAL_PROFILE_KEY = 'suraj_depot_profile_v2';
const LOCAL_PROGRESS_KEY = 'suraj_depot_progress_v2';

function loadLocalProfile(): UserProfileData {
  try {
    const raw = localStorage.getItem(LOCAL_PROFILE_KEY);
    if (!raw) return DEFAULT_PROFILE;
    return { ...DEFAULT_PROFILE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PROFILE;
  }
}

function loadLocalProgress(): DepotProgressData {
  try {
    const raw = localStorage.getItem(LOCAL_PROGRESS_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw);
    return {
      openedContainers: Array.isArray(parsed.openedContainers) ? parsed.openedContainers : [],
      lastContainerId: typeof parsed.lastContainerId === 'string' ? parsed.lastContainerId : '',
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

class AppErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#E27657] p-6 text-white">
          <div className="max-w-md rounded-2xl bg-[#1A1D2B] p-6 shadow-xl">
            <h1 className="text-lg font-extrabold">Something went wrong</h1>
            <p className="mt-2 text-sm text-white/80">{this.state.message}</p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, message: '' })}
              className="mt-4 rounded-full bg-[#F0653F] px-5 py-2 text-sm font-bold text-white"
            >
              Reload View
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function DepotApp() {
  const stageRef = useRef<HTMLElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wordRef = useRef<HTMLSpanElement | null>(null);
  const pillRef = useRef<HTMLDivElement | null>(null);
  const controllerRef = useRef<DepotController | null>(null);
  const fadeTimerRef = useRef<number>(0);

  const [openId, setOpenId] = useState<string | null>(null);
  const [cardBox, setCardBox] = useState<CardBox | null>(null);
  const [cardVisible, setCardVisible] = useState(false);
  const [pillHidden, setPillHidden] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfileData>(() => loadLocalProfile());
  const [progress, setProgress] = useState<DepotProgressData>(() => loadLocalProgress());
  const [hasCloudProfile, setHasCloudProfile] = useState(false);
  const [hasCloudProgress, setHasCloudProgress] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'idle' | 'saving' | 'synced' | 'error'>('idle');
  const [syncError, setSyncError] = useState<string | null>(null);

  const userRef = useRef<User | null>(null);
  const hasCloudProgressRef = useRef(false);
  const progressRef = useRef(progress);

  useEffect(() => {
    userRef.current = user;
  }, [user]);
  useEffect(() => {
    hasCloudProgressRef.current = hasCloudProgress;
  }, [hasCloudProgress]);
  useEffect(() => {
    progressRef.current = progress;
  }, [progress]);

  // Auth listener + Firestore subscriptions
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    let unsubProfile: (() => void) | undefined;
    let unsubProgress: (() => void) | undefined;

    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      unsubProfile?.();
      unsubProgress?.();

      if (!nextUser) {
        setHasCloudProfile(false);
        setHasCloudProgress(false);
        setSyncStatus('idle');
        return;
      }

      unsubProfile = subscribeUserProfile(
        nextUser.uid,
        (cloudProfile) => {
          if (cloudProfile) {
            setHasCloudProfile(true);
            setProfile(cloudProfile);
            localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(cloudProfile));
            setSyncStatus('synced');
          } else {
            setHasCloudProfile(false);
            // Seed user's resume profile on first sign-in
            const local = loadLocalProfile();
            void saveUserProfile(nextUser.uid, local, false)
              .then(() => {
                setHasCloudProfile(true);
                setSyncStatus('synced');
              })
              .catch((err) => {
                setSyncStatus('error');
                setSyncError(err instanceof Error ? err.message : 'Unable to sync profile.');
              });
          }
        },
        (err) => {
          setSyncStatus('error');
          setSyncError(err instanceof Error ? err.message : 'Unable to read profile.');
        }
      );

      unsubProgress = subscribeDepotProgress(
        nextUser.uid,
        (cloudProg) => {
          if (cloudProg) {
            setHasCloudProgress(true);
            setProgress(cloudProg);
            localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(cloudProg));
          } else {
            setHasCloudProgress(false);
            const localProg = loadLocalProgress();
            void saveDepotProgress(nextUser.uid, localProg, false)
              .then(() => setHasCloudProgress(true))
              .catch(() => {
                // Handled by handleFirestoreError
              });
          }
        },
        () => {
          // Handled by handleFirestoreError
        }
      );
    });

    return () => {
      unsubAuth();
      unsubProfile?.();
      unsubProgress?.();
    };
  }, []);

  const recordContainerOpened = useCallback((id: string) => {
    const prev = progressRef.current;
    const nextOpened = Array.from(new Set([...prev.openedContainers, id])).slice(0, 7);
    const nextProgress: DepotProgressData = {
      openedContainers: nextOpened,
      lastContainerId: id,
    };
    setProgress(nextProgress);
    localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(nextProgress));

    const currentUser = userRef.current;
    if (currentUser) {
      void saveDepotProgress(currentUser.uid, nextProgress, hasCloudProgressRef.current)
        .then(() => setHasCloudProgress(true))
        .catch(() => {
          // Non-blocking error logged in firebase.ts
        });
    }
  }, []);

  // Initialize Three.js DepotScene once
  useEffect(() => {
    const canvas = canvasRef.current;
    const word = wordRef.current;
    if (!canvas || !word) return;

    const controller = new DepotController(canvas, word, pillRef.current, {
      onCardState: (nextId, nextBox) => {
        clearTimeout(fadeTimerRef.current);
        if (!nextId || !nextBox) {
          setCardVisible(false);
          setOpenId(null);
          setCardBox(null);
          return;
        }
        setOpenId(nextId);
        setCardBox(nextBox);
        const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (reduced) {
          setCardVisible(true);
        } else {
          setCardVisible(false);
          fadeTimerRef.current = window.setTimeout(() => {
            setCardVisible(true);
          }, 150);
        }
      },
      onPillOverlap: (hidden) => {
        setPillHidden(hidden);
      },
      onContainerOpened: (id) => {
        recordContainerOpened(id);
      },
    });

    controllerRef.current = controller;
    void controller.init();

    return () => {
      clearTimeout(fadeTimerRef.current);
      controller.dispose();
      controllerRef.current = null;
    };
  }, [recordContainerOpened]);

  // Entrance timeline (§8)
  useEffect(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const failsafe = window.setTimeout(() => {
      root.classList.add('ready');
    }, 2500);

    if (reduced) {
      root.classList.add('ready');
      return () => clearTimeout(failsafe);
    }

    const stage = stageRef.current;
    if (!stage) {
      root.classList.add('ready');
      return () => clearTimeout(failsafe);
    }

    const targets = Array.from(stage.querySelectorAll<HTMLElement>('.rv'));
    root.classList.add('ready');

    targets.forEach((el, i) => {
      const isWord = el.classList.contains('word');
      const duration = isWord ? 1100 : 850;
      const fromTransform = isWord ? 'translateY(18%)' : 'translateY(12px)';
      el.animate(
        [
          { opacity: 0, transform: fromTransform },
          { opacity: 1, transform: 'translateY(0)' },
        ],
        {
          duration,
          delay: 120 + i * 70,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'backwards',
        }
      );
    });

    return () => clearTimeout(failsafe);
  }, []);

  const handleSignIn = async () => {
    setSyncError(null);
    if (!auth) {
      setSyncError('Firebase env vars are not configured on this host yet.');
      return;
    }
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sign-in cancelled or failed.');
    }
  };

  const handleSignOut = async () => {
    setSyncError(null);
    if (!auth) return;
    await signOut(auth);
  };

  const handleSaveProfile = async (next: UserProfileData) => {
    setSyncError(null);
    setProfile(next);
    localStorage.setItem(LOCAL_PROFILE_KEY, JSON.stringify(next));

    if (user) {
      setSyncStatus('saving');
      try {
        await saveUserProfile(user.uid, next, hasCloudProfile);
        setHasCloudProfile(true);
        setSyncStatus('synced');
      } catch (err) {
        setSyncStatus('error');
        setSyncError(err instanceof Error ? err.message : 'Failed to sync profile.');
      }
    }
  };

  const handleResetProgress = async () => {
    const empty: DepotProgressData = { openedContainers: [], lastContainerId: '' };
    setProgress(empty);
    localStorage.setItem(LOCAL_PROGRESS_KEY, JSON.stringify(empty));
    if (user) {
      try {
        await saveDepotProgress(user.uid, empty, hasCloudProgress);
        setHasCloudProgress(true);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Failed to reset cloud progress.');
      }
    }
  };

  const activeSpec = useMemo(() => {
    if (!openId) return null;
    const base = CONTAINER_SPECS.find((c) => c.id === openId);
    if (!base) return null;
    if (profile.depotMode === 'nadia') {
      const overrides = NADIA_PRESET_OVERRIDES[openId];
      return overrides ? { ...base, ...overrides } : base;
    }
    const overrides = buildCardOverridesFromProfile(profile)[openId];
    return overrides ? { ...base, ...overrides } : base;
  }, [openId, profile]);

  const brandName =
    profile.depotMode === 'nadia'
      ? 'nadia'
      : (profile.fullName.trim().split(/\s+/)[0] || 'suraj').toLowerCase();

  const eyebrowText =
    profile.depotMode === 'nadia'
      ? 'NADIA’S DEPOT · 7 CONTAINERS · 2026'
      : `${(profile.fullName || 'SURAJ SETH').toUpperCase()} · 7 CONTAINERS · 2026`;

  const scrollToBento = useCallback(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('bento')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  }, []);

  const scrollToDepot = useCallback(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    document.getElementById('depot')?.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' });
  }, []);

  return (
    <>
      <main ref={stageRef} id="depot" className="stage">
      {/* 1. Giant cream word */}
      <div className="word rv" aria-hidden="true">
        <span ref={wordRef} id="word">
          PROJECTS
        </span>
      </div>

      {/* 2. Three.js WebGL canvas */}
      <canvas ref={canvasRef} id="gl" />

      {/* 3. Navigation */}
      <header className="nav">
        <button
          type="button"
          className="logo rv"
          onClick={() => void controllerRef.current?.closeIfOpen()}
          aria-label="Reset depot view"
        >
          {brandName}
        </button>

        <nav className="links rv" aria-label="Primary navigation">
          <button type="button" onClick={() => void controllerRef.current?.pick('work')}>
            projects
          </button>
          <button type="button" onClick={() => void controllerRef.current?.pick('about')}>
            about
          </button>
          <button type="button" onClick={() => void controllerRef.current?.pick('process')}>
            open source
          </button>
          <button type="button" onClick={() => void controllerRef.current?.pick('hello')}>
            contact
          </button>
        </nav>

        <div className="nav-right rv">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open profile form and sync settings"
          >
            profile
          </button>
          <button
            type="button"
            className="talk"
            onClick={() => void controllerRef.current?.pick('hello')}
          >
            Let’s Talk ↗
          </button>
        </div>
      </header>

      {/* 4. Pill */}
      <div
        ref={pillRef}
        className={`pill rv${pillHidden ? ' is-hidden' : ''}`}
        aria-hidden="true"
      >
        PICK A CONTAINER ↓
      </div>

      {/* 5. Eyebrow & scroll to Bento button */}
      <div className="eyebrow rv">{eyebrowText}</div>
      <button
        type="button"
        className="scroll-bento-btn rv"
        onClick={scrollToBento}
        aria-label="Scroll to Bento profile section"
      >
        Bento Profile ↓
      </button>

      {/* 6. Card inside open container */}
      {activeSpec && cardBox && (
        <section
          className={`card${cardBox.tight ? ' tight' : ''}${cardVisible ? ' is-open' : ''}`}
          style={
            {
              left: `${cardBox.left}px`,
              top: `${cardBox.top}px`,
              width: `${cardBox.width}px`,
              height: `${cardBox.height}px`,
              '--c': `${cardBox.scaleC}px`,
            } as React.CSSProperties
          }
          aria-live="polite"
        >
          <div className="eb">{activeSpec.eyebrow}</div>
          <h2>
            {activeSpec.titlePrefix}
            <em>{activeSpec.titleAccent}</em>
          </h2>
          {activeSpec.body && <p>{activeSpec.body}</p>}
          {activeSpec.chips && (
            <div className="chips">
              {activeSpec.chips.map((chip) => (
                <span key={chip} className="chip">
                  {chip}
                </span>
              ))}
            </div>
          )}
          {(activeSpec.mail || activeSpec.resumeUrl) && (
            <div className="card-actions">
              {activeSpec.mail && (
                <a className="mail" href={`mailto:${activeSpec.mail}`}>
                  {activeSpec.mail}
                </a>
              )}
              {activeSpec.resumeUrl && (
                <a
                  className="resume-link"
                  href={activeSpec.resumeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Resume PDF ↗
                </a>
              )}
            </div>
          )}
        </section>
      )}

      {/* 7. Visually hidden menu for keyboard and screen readers */}
      <nav id="menu" aria-label="Containers">
        {CONTAINER_SPECS.map((spec) => (
          <button
            key={spec.id}
            type="button"
            onClick={() => void controllerRef.current?.pick(spec.id)}
          >
            {spec.menuLabel}
          </button>
        ))}
      </nav>

      </main>

      {/* Page 2: Scaled 1440x960 Bento Profile Section */}
      <BentoSection
        profile={profile}
        onScrollToDepot={scrollToDepot}
        onOpenProfileDrawer={() => setDrawerOpen(true)}
      />

      {/* Profile & Sync Drawer (shared across both sections) */}
      <ProfileDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        user={user}
        authReady={authReady}
        profile={profile}
        progress={progress}
        syncStatus={syncStatus}
        syncError={syncError}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onSaveProfile={handleSaveProfile}
        onResetProgress={handleResetProgress}
        onJumpToContainer={(id) => {
          scrollToDepot();
          void controllerRef.current?.pick(id);
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <DepotApp />
    </AppErrorBoundary>
  );
}
