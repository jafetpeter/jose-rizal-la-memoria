import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

gsap.registerPlugin(ScrollTrigger);

const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* --------------------------------------------------------------------------
   Silky Floaty Smooth Scroll (Single Layer: Lenis synced to GSAP Ticker)
   -------------------------------------------------------------------------- */
let anchorScrollY = window.scrollY || 0;
function updateMastheadVisibility(y) {
  const navEl = document.getElementById('masthead');
  if (!navEl) return;
  if (y <= 80) {
    navEl.classList.remove('is-hidden');
    anchorScrollY = y;
    return;
  }
  const delta = y - anchorScrollY;
  if (delta > 16) {
    navEl.classList.add('is-hidden');
    anchorScrollY = y;
  } else if (delta < -16) {
    navEl.classList.remove('is-hidden');
    anchorScrollY = y;
  }
}

let lenis = null;
if (!prefersReducedMotion) {
  lenis = new Lenis({
    duration: 1.0,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
    wheelMultiplier: 1.0,
    touchMultiplier: 1.25,
  });
  lenis.on('scroll', (e) => {
    ScrollTrigger.update();
    updateMastheadVisibility(e.scroll);
  });
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
} else {
  window.addEventListener('scroll', () => updateMastheadVisibility(window.scrollY), { passive: true });
}

// Smoothly route all in-page anchor links through Lenis
document.querySelectorAll('a[href^="#"]').forEach((link) => {
  link.addEventListener('click', (e) => {
    const href = link.getAttribute('href');
    if (!href || href === '#') return;
    const target = href === '#top' ? 0 : document.querySelector(href);
    if (target === null) return;
    e.preventDefault();
    if (lenis) {
      lenis.scrollTo(target, { duration: 1.35 });
    } else if (target === 0) {
      window.scrollTo({ top: 0, behavior: 'auto' });
    } else {
      target.scrollIntoView({ behavior: 'auto' });
    }
  });
});

/* --------------------------------------------------------------------------
   Tactile Web Audio API "tick" micro-sounds (opt-in, zero external files)
   -------------------------------------------------------------------------- */
let soundEnabled = false;
let audioCtx = null;
const soundToggle = document.getElementById('soundToggle');
const bgMusic = document.getElementById('bgMusic');

function playTick(freq = 620, peak = 0.036) {
  if (!soundEnabled) return;
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.42, now + 0.025);
    gain.gain.setValueAtTime(peak, now);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.03);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + 0.034);
  } catch {
    // Audio silently skipped
  }
}

const canPlayOgg = Boolean(
  bgMusic && bgMusic.canPlayType && bgMusic.canPlayType('audio/ogg; codecs="vorbis"') !== ''
);
let fallbackNodes = null;

function startAmbientFallback() {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    if (fallbackNodes) return;
    const master = audioCtx.createGain();
    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 620;
    master.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    master.gain.linearRampToValueAtTime(0.045, audioCtx.currentTime + 1.8);
    filter.connect(master);
    master.connect(audioCtx.destination);
    // Warm A-major harmonic pad (A2 + E3 + C#4) for browsers without Ogg Vorbis (iOS Safari)
    const freqs = [110, 164.81, 277.18];
    const oscs = freqs.map((f, i) => {
      const osc = audioCtx.createOscillator();
      osc.type = i === 0 ? 'sine' : 'triangle';
      osc.frequency.value = f;
      osc.detune.value = (i - 1) * 4;
      osc.connect(filter);
      osc.start();
      return osc;
    });
    fallbackNodes = { oscs, master };
  } catch {
    // Audio silently skipped
  }
}

function stopAmbientFallback() {
  if (!fallbackNodes || !audioCtx) return;
  const { oscs, master } = fallbackNodes;
  fallbackNodes = null;
  try {
    const now = audioCtx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setValueAtTime(master.gain.value, now);
    master.gain.linearRampToValueAtTime(0.0001, now + 0.55);
    setTimeout(() => {
      oscs.forEach((o) => {
        try { o.stop(); o.disconnect(); } catch {}
      });
      try { master.disconnect(); } catch {}
    }, 620);
  } catch {}
}

if (soundToggle) {
  soundToggle.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    soundToggle.setAttribute('aria-pressed', String(soundEnabled));
    soundToggle.textContent = soundEnabled ? 'Sound: On' : 'Sound: Off';
    if (soundEnabled) {
      playTick(760, 0.055);
      if (canPlayOgg && bgMusic) {
        bgMusic.volume = 0;
        bgMusic.play().catch(() => startAmbientFallback());
        gsap.to(bgMusic, { volume: 0.18, duration: 1.8, ease: 'power2.out', overwrite: true });
      } else {
        startAmbientFallback();
      }
    } else if (canPlayOgg && bgMusic) {
      gsap.to(bgMusic, {
        volume: 0,
        duration: 0.55,
        ease: 'power2.inOut',
        overwrite: true,
        onComplete: () => bgMusic.pause(),
      });
      stopAmbientFallback();
    } else {
      stopAmbientFallback();
    }
  });
}

document.addEventListener('visibilitychange', () => {
  if (!soundEnabled) return;
  if (document.hidden) {
    if (canPlayOgg && bgMusic) bgMusic.pause();
    stopAmbientFallback();
  } else if (canPlayOgg && bgMusic) {
    bgMusic.volume = 0;
    bgMusic.play().catch(() => startAmbientFallback());
    gsap.to(bgMusic, { volume: 0.18, duration: 1.0, ease: 'power2.out', overwrite: true });
  } else {
    startAmbientFallback();
  }
});

document.querySelectorAll('[data-tick]').forEach((el) => {
  el.addEventListener('pointerenter', () => playTick(880, 0.016));
  if (el !== soundToggle) {
    el.addEventListener('click', () => playTick(540, 0.038));
  }
});

/* --------------------------------------------------------------------------
   Masthead Theme Switching (Crimson → Parchment → Crimson → Parchment → Midnight)
   -------------------------------------------------------------------------- */
const masthead = document.getElementById('masthead');
function setMastheadTheme(theme) {
  if (!masthead) return;
  masthead.classList.remove('is-parchment', 'is-crimson', 'is-midnight');
  if (theme) masthead.classList.add(theme);
}

const sectionsForNav = [
  { el: '#hero', theme: '', start: 'top 72px', end: 'bottom 72px' },
  { el: '.hero-dissolve', theme: 'is-crimson', start: 'top 72px', end: 'bottom 72px' },
  { el: '#life', theme: 'is-parchment', start: 'top 72px', end: 'bottom 72px' },
  { el: '#voyages', theme: 'is-midnight', start: 'top 72px', end: 'bottom 72px' },
  { el: '#works', theme: 'is-parchment', start: 'top 72px', end: 'bottom 72px' },
  { el: '#timeline', theme: 'is-parchment', start: 'top 72px', end: 'bottom 45%' },
  { el: '#legacy', theme: 'is-midnight', start: 'top 55%', end: 'bottom bottom' },
];

sectionsForNav.forEach(({ el, theme, start, end }) => {
  const target = document.querySelector(el);
  if (!target) return;
  ScrollTrigger.create({
    trigger: target,
    start,
    end,
    onEnter: () => setMastheadTheme(theme),
    onEnterBack: () => setMastheadTheme(theme),
  });
});

/* --------------------------------------------------------------------------
   ACT 1: Poster-Scale 2.5D Hero — Typography Sink + Dual Portrait Swap
   -------------------------------------------------------------------------- */
const hero = document.getElementById('hero');
const heroBackdrop = document.getElementById('heroBackdrop');
const heroBgPrimary = document.getElementById('heroBgPrimary');
const heroBgAlt = document.getElementById('heroBgAlt');
const heroLightShaft = document.getElementById('heroLightShaft');
const heroRailMarker = document.getElementById('heroRailMarker');
const posterPhase1 = document.getElementById('posterPhase1');
const posterPhase2 = document.getElementById('posterPhase2');
const posterTop = document.getElementById('posterTop');
const posterBottom = document.getElementById('posterBottom');
const posterPhase1Front = document.getElementById('posterPhase1Front');
const posterPhase2Front = document.getElementById('posterPhase2Front');
const posterTopFront = document.getElementById('posterTopFront');
const posterBottomFront = document.getElementById('posterBottomFront');
const phase1Group = [posterPhase1, posterPhase1Front].filter(Boolean);
const phase2Group = [posterPhase2, posterPhase2Front].filter(Boolean);
const topWords = [posterTop, posterTopFront].filter(Boolean);
const bottomWords = [posterBottom, posterBottomFront].filter(Boolean);
const portraitWrap = document.getElementById('heroPortraitWrap');
const portraitPrimary = document.getElementById('heroPortraitPrimary');
const portraitAlt = document.getElementById('heroPortraitAlt');
const lampHalo = document.getElementById('heroLampHalo');
const phaseLabel = document.getElementById('heroPhaseLabel');
const phaseQuote = document.getElementById('heroPhaseQuote');
const progressFill = document.getElementById('heroProgressFill');
const topEyebrow = document.getElementById('heroTopEyebrow');

const HERO_CHAPTERS = [
  {
    label: '01 / 02 — Calamba to Madrid',
    quote: '“Ang hindi marunong lumingon sa pinanggalingan ay hindi makararating sa paroroonan.”',
  },
  {
    label: '02 / 02 — The Midnight Writer',
    quote: 'In winter exile in Berlin, he lifted a lamp of ink so an archipelago could see its own dawn.',
  },
];

let heroPhaseIdx = 0;

if (!prefersReducedMotion && hero && posterPhase1 && posterPhase2 && portraitPrimary && portraitAlt) {
  // Opening masked entrance choreography (synced back solid + front outline layers)
  gsap
    .timeline({ defaults: { ease: 'power4.out' } })
    .from(topWords, {
      yPercent: 110,
      duration: 1.05,
    }, 0)
    .from(bottomWords, {
      yPercent: 110,
      duration: 1.05,
    }, 0.08)
    .from(
      portraitWrap,
      { y: 54, opacity: 0, duration: 1.15, ease: 'power3.out' },
      0.16
    )
    .from(
      ['.masthead__inner', '.hero__eyebrow-top', '.hero__foot'],
      { y: 14, opacity: 0, duration: 0.72, stagger: 0.08 },
      0.36
    );

  // Subtle cursor-reactive 2.5D depth strictly on portrait & type (keeps backdrop GPU-static)
  if (window.matchMedia('(pointer: fine)').matches) {
    const pX = gsap.quickTo(portraitWrap, 'x', { duration: 0.72, ease: 'power3.out' });
    const pY = gsap.quickTo(portraitWrap, 'y', { duration: 0.72, ease: 'power3.out' });
    const tX = gsap.quickTo('.hero__type-layer', 'x', { duration: 0.9, ease: 'power3.out' });

    hero.addEventListener('pointermove', (e) => {
      const rect = hero.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
      pX(nx * 12);
      pY(ny * 4);
      tX(nx * -16);
    });

    hero.addEventListener('pointerleave', () => {
      pX(0);
      pY(0);
      tX(0);
    });
  }

  // Initial states for Phase 2 (back + front depth layers)
  gsap.set(phase2Group, { autoAlpha: 0, y: 90, scale: 0.94 });

  // Master scrubbed Hero timeline locked 1:1 to Lenis (zero double-smoothing lag)
  const heroTl = gsap.timeline({
    scrollTrigger: {
      trigger: hero,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onUpdate: (self) => {
        const p = self.progress;
        if (progressFill) {
          progressFill.style.transform = `scaleX(${Math.max(0.06, p)})`;
        }
        if (heroRailMarker) {
          heroRailMarker.style.transform = `translateY(${(p * 82).toFixed(1)}px)`;
        }
        const idx = p < 0.48 ? 0 : 1;
        if (idx !== heroPhaseIdx) {
          heroPhaseIdx = idx;
          if (phaseLabel) phaseLabel.textContent = HERO_CHAPTERS[idx].label;
          if (phaseQuote) phaseQuote.textContent = HERO_CHAPTERS[idx].quote;
          playTick(idx === 1 ? 680 : 520, 0.024);
        }
      },
    },
  });

  heroTl.to(topEyebrow, { y: -38, autoAlpha: 0, duration: 0.35, ease: 'none' }, 0);

  // Subtle architectural photo Ken Burns push-in + cross-dissolve (pure compositor opacity + scale)
  if (heroBgPrimary) {
    heroTl.to(heroBgPrimary, { scale: 1.09, opacity: 0.1, duration: 0.55, ease: 'power1.inOut' }, 0.18);
  }
  if (heroBgAlt) {
    heroTl.to(heroBgAlt, { opacity: 0.42, scale: 1.02, duration: 0.45, ease: 'power2.out' }, 0.36);
  }
  if (heroLightShaft) {
    heroTl.to(heroLightShaft, { x: 55, opacity: 0.72, duration: 1, ease: 'none' }, 0);
  }

  // Atmospheric golden dust motes drift upward at differential speeds
  document.querySelectorAll('.hero__motes .mote').forEach((mote) => {
    const speed = Number(mote.dataset.speed || 1);
    heroTl.to(mote, { y: -160 * speed, duration: 1, ease: 'none' }, 0);
  });

  // Differential downward sink of giant JOSÉ RIZAL behind + stroke across the bust
  heroTl
    .to(topWords, { y: 120, duration: 0.42, ease: 'none' }, 0)
    .to(bottomWords, { y: 95, duration: 0.42, ease: 'none' }, 0)
    .to(phase1Group, { autoAlpha: 0, scale: 0.95, duration: 0.2, ease: 'power2.in' }, 0.32)
    .to(phase2Group, { autoAlpha: 1, y: 0, scale: 1, duration: 0.28, ease: 'power2.out' }, 0.44);

  // Pure GPU compositor crossfade to Berlin lamp portrait (zero clip-path repaint!)
  heroTl
    .to(portraitPrimary, { opacity: 0, scale: 1.02, duration: 0.28, ease: 'power2.inOut' }, 0.36)
    .to(portraitAlt, { opacity: 1, scale: 1, duration: 0.32, ease: 'power2.out' }, 0.36)
    .to(lampHalo, { opacity: 1, scale: 1.08, duration: 0.38, ease: 'power2.out' }, 0.38)
    .to(portraitWrap, { scale: 1.04, duration: 1, ease: 'none' }, 0);

  // Scroll-rotating 8-ray Philippine Sun Crest
  gsap.to('#sunCrest', {
    rotation: 150,
    ease: 'none',
    scrollTrigger: {
      trigger: '.hero-dissolve',
      start: 'top bottom',
      end: 'bottom top',
      scrub: true,
    },
  });

  // Masked tilted upward sweeps for section headers
  gsap.utils.toArray('.sweep-word').forEach((el) => {
    gsap.from(el, {
      yPercent: 112,
      rotate: 3,
      duration: 0.95,
      ease: 'power4.out',
      scrollTrigger: {
        trigger: el.parentElement,
        start: 'top 88%',
        once: true,
      },
    });
  });

  // Scroll-driven rising golden Bagumbayan dawn in Act 6 (preserve xPercent centering)
  gsap.set(['#dawnGlow', '#dawnRays'], { xPercent: -50 });
  gsap.fromTo(
    '#dawnGlow',
    { y: 120, opacity: 0.35, scale: 0.9 },
    {
      y: -30,
      opacity: 1,
      scale: 1.12,
      ease: 'none',
      scrollTrigger: {
        trigger: '#legacy',
        start: 'top bottom',
        end: 'bottom bottom',
        scrub: true,
      },
    }
  );

  gsap.to('#dawnRays', {
    rotation: 24,
    ease: 'none',
    scrollTrigger: {
      trigger: '#legacy',
      start: 'top bottom',
      end: 'bottom top',
      scrub: true,
    },
  });

  // Subtle reveal blocks
  gsap.utils.toArray('.reveal-block').forEach((block) => {
    gsap.from(block, {
      y: 26,
      opacity: 0,
      duration: 0.8,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: block,
        start: 'top 88%',
        once: true,
      },
    });
  });
}

/* --------------------------------------------------------------------------
   ACT 3: Scroll-Driven Pinned Full-Bleed Location Photography Cinema
   -------------------------------------------------------------------------- */
const VOYAGE_STOPS = [
  {
    id: 'calamba',
    short: 'Calamba',
    year: '1861',
    city: 'Calamba, Laguna',
    copy: 'Born beneath Mount Makiling beside Laguna de Bay—where his mother Teodora Alonso sparked his love of poetry, sketching, and the dignity of the Tagalog tongue.',
    note: 'Origin · Childhood & First Verses',
  },
  {
    id: 'madrid',
    short: 'Madrid',
    year: '1882',
    city: 'Madrid, Spain',
    copy: 'Completed degrees in medicine and philosophy at Universidad Central while writing essays calling for equality, representation, and civic dignity for Filipinos.',
    note: 'Propaganda Movement · La Solidaridad',
  },
  {
    id: 'paris',
    short: 'Paris',
    year: '1885',
    city: 'Paris, France',
    copy: 'Apprenticed under renowned eye surgeon Dr. Louis de Wecker while sketching, fencing, and drafting pivotal chapters of Noli Me Tángere alongside Juan Luna.',
    note: 'Ophthalmology & Ilustrado Circle',
  },
  {
    id: 'heidelberg',
    short: 'Heidelberg',
    year: '1886',
    city: 'Heidelberg, Germany',
    copy: 'Trained at the University Eye Hospital and wrote the tender poem “A las flores de Heidelberg,” longing for the riverbanks and blooms of Calamba.',
    note: 'Eye Clinic · Neckar River',
  },
  {
    id: 'berlin',
    short: 'Berlin',
    year: '1887',
    city: 'Berlin, Germany',
    copy: 'Through a freezing winter with support from Máximo Viola, Rizal published 2,000 copies of Noli Me Tángere—the book that reshaped Philippine history.',
    note: 'First Edition · Noli Me Tángere',
  },
  {
    id: 'dapitan',
    short: 'Dapitan',
    year: '1892',
    city: 'Dapitan, Zamboanga',
    copy: 'Spent four years in quiet exile building a tuition-free school, practicing surgery, engineering a town waterworks, and documenting rare Philippine species.',
    note: 'Exile · Living Blueprint for Reform',
  },
  {
    id: 'manila',
    short: 'Bagumbayan',
    year: '1896',
    city: 'Bagumbayan, Manila',
    copy: 'Walked steadily into the December 30 dawn after concealing Mi Último Adiós inside an alcohol lamp—his voice permanently outliving empire.',
    note: 'Dec 30, 1896 · 7:03 AM',
  },
];

const voyagesSection = document.getElementById('voyages');
const voyagesStage = document.getElementById('voyagesStage');
const voyagesBgStack = document.getElementById('voyagesBgStack');
const voyageBgs = Array.from(document.querySelectorAll('.voyage-bg'));
const voyageTabs = document.getElementById('voyageTabs');
const voyageDetail = document.getElementById('voyageDetail');
const voyageYear = document.getElementById('voyageYear');
const voyageCity = document.getElementById('voyageCity');
const voyageCopy = document.getElementById('voyageCopy');
const voyageNote = document.getElementById('voyageNote');
const voyagesCounter = document.getElementById('voyagesCounter');
const voyagesProgressFill = document.getElementById('voyagesProgressFill');

let activeVoyageIdx = 0;
let voyageZCounter = 2;

function activateVoyageStop(idx, withSound = false) {
  if (idx === activeVoyageIdx) return;
  const prevIdx = activeVoyageIdx;
  const dir = idx > prevIdx ? 1 : -1;
  activeVoyageIdx = idx;
  const stop = VOYAGE_STOPS[idx];

  // Layered z-index crossfade with delayed outgoing fade (zero black flash up or down)
  voyageBgs.forEach((img, i) => {
    if (i === idx) {
      img.classList.add('is-active');
      img.style.zIndex = String(++voyageZCounter);
      if (!prefersReducedMotion) {
        gsap.to(img, { autoAlpha: 1, duration: 0.65, ease: 'power2.out', overwrite: 'auto' });
      } else {
        gsap.set(img, { autoAlpha: 1 });
      }
    } else if (i === prevIdx) {
      img.classList.remove('is-active');
      if (!prefersReducedMotion) {
        gsap.to(img, { autoAlpha: 0, duration: 0.7, delay: 0.12, ease: 'power2.inOut', overwrite: 'auto' });
      } else {
        gsap.set(img, { autoAlpha: 0 });
      }
    } else {
      img.classList.remove('is-active');
      gsap.set(img, { autoAlpha: 0 });
    }
  });

  // Crisp direction-aware editorial text swap
  if (voyageYear) voyageYear.textContent = stop.year;
  if (voyageCity) voyageCity.textContent = stop.city;
  if (voyageCopy) voyageCopy.textContent = stop.copy;
  if (voyageNote) voyageNote.textContent = stop.note;
  if (voyagesCounter) voyagesCounter.textContent = `0${idx + 1} / 0${VOYAGE_STOPS.length}`;

  if (voyageDetail && !prefersReducedMotion) {
    gsap.fromTo(
      voyageDetail,
      { y: dir * 16, opacity: 0 },
      { y: 0, opacity: 1, duration: 0.42, ease: 'power3.out', overwrite: 'auto' }
    );
  }

  document.querySelectorAll('.voyage-tab').forEach((btn, i) => {
    const active = i === idx;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
    if (active && voyageTabs) {
      const targetLeft = Math.max(0, btn.offsetLeft - voyageTabs.clientWidth / 2 + btn.clientWidth / 2);
      voyageTabs.scrollTo({ left: targetLeft, behavior: 'smooth' });
    }
  });

  if (withSound) playTick(520 + idx * 45, 0.022);
}

if (voyageTabs && voyagesSection) {
  VOYAGE_STOPS.forEach((stop, i) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = `voyage-tab${i === 0 ? ' is-active' : ''}`;
    tab.role = 'tab';
    tab.dataset.stop = stop.id;
    tab.dataset.cursor = 'VIEW';
    tab.setAttribute('aria-selected', String(i === 0));
    tab.textContent = stop.short;
    tab.addEventListener('click', () => {
      playTick(640, 0.04);
      const maxScroll = Math.max(1, voyagesSection.offsetHeight - window.innerHeight);
      const sectionTop = voyagesSection.getBoundingClientRect().top + window.scrollY;
      const targetProgress = (i + 0.5) / VOYAGE_STOPS.length;
      const targetTop = sectionTop + maxScroll * targetProgress;
      if (lenis) {
        lenis.scrollTo(targetTop, { duration: 1.25 });
      } else {
        window.scrollTo({ top: targetTop, behavior: 'smooth' });
      }
    });
    tab.addEventListener('pointerenter', () => playTick(880, 0.015));
    voyageTabs.appendChild(tab);
  });

  // Scroll-driven pinned chapter switching across the 340vh runway
  ScrollTrigger.create({
    trigger: voyagesSection,
    start: 'top top',
    end: 'bottom bottom',
    onUpdate: (self) => {
      const p = self.progress;
      if (voyagesProgressFill) {
        voyagesProgressFill.style.transform = `scaleX(${Math.max(0.08, p)})`;
      }
      const scaled = p * VOYAGE_STOPS.length;
      const idx = Math.min(VOYAGE_STOPS.length - 1, Math.floor(scaled));
      if (idx !== activeVoyageIdx) {
        activateVoyageStop(idx, true);
      }
      if (!prefersReducedMotion && voyageBgs[idx]) {
        const localP = Math.max(0, Math.min(1, scaled - idx));
        const driftY = ((localP - 0.5) * -2.5).toFixed(2);
        const zoom = (1 + localP * 0.055).toFixed(4);
        voyageBgs[idx].style.transform = `translate3d(0, ${driftY}%, 0) scale(${zoom})`;
      }
    },
  });

  // Subtle cursor-reactive parallax on the full-bleed city photo
  if (voyagesStage && voyagesBgStack && !prefersReducedMotion && window.matchMedia('(pointer: fine)').matches) {
    const bgX = gsap.quickTo(voyagesBgStack, 'x', { duration: 0.9, ease: 'power3.out' });
    const bgY = gsap.quickTo(voyagesBgStack, 'y', { duration: 0.9, ease: 'power3.out' });
    voyagesStage.addEventListener('pointermove', (e) => {
      const r = voyagesStage.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      bgX(nx * -14);
      bgY(ny * -10);
    });
    voyagesStage.addEventListener('pointerleave', () => {
      bgX(0);
      bgY(0);
    });
  }
}

/* --------------------------------------------------------------------------
   ACT 4: Subtle Cursor-Reactive Tilt on Woodcut Pillar Plates
   -------------------------------------------------------------------------- */
if (!prefersReducedMotion && window.matchMedia('(pointer: fine)').matches) {
  document.querySelectorAll('[data-pillar-card]').forEach((card) => {
    const img = card.querySelector('.pillar-art img');
    if (!img) return;
    const xTo = gsap.quickTo(img, 'x', { duration: 0.6, ease: 'power3.out' });
    const yTo = gsap.quickTo(img, 'y', { duration: 0.6, ease: 'power3.out' });

    card.addEventListener('pointermove', (e) => {
      const r = card.getBoundingClientRect();
      const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
      const ny = ((e.clientY - r.top) / r.height) * 2 - 1;
      xTo(nx * -8);
      yTo(ny * -6);
    });

    card.addEventListener('pointerleave', () => {
      xTo(0);
      yTo(0);
    });
  });
}

/* --------------------------------------------------------------------------
   ACT 5: Pivotal Moments Timeline + Floating Hover Preview Plate
   -------------------------------------------------------------------------- */
const timelineItems = Array.from(document.querySelectorAll('[data-timeline-item]'));
const hoverPreview = document.getElementById('hoverPreview');
const hoverPreviewImg = document.getElementById('hoverPreviewImg');

let hpX = null;
let hpY = null;
if (hoverPreview && !prefersReducedMotion && window.matchMedia('(pointer: fine)').matches) {
  hpX = gsap.quickTo(hoverPreview, 'x', { duration: 0.32, ease: 'power3.out' });
  hpY = gsap.quickTo(hoverPreview, 'y', { duration: 0.32, ease: 'power3.out' });
}

timelineItems.forEach((item) => {
  const trigger = item.querySelector('.timeline-trigger');
  if (!trigger) return;

  trigger.addEventListener('click', () => {
    const isOpen = item.classList.contains('is-open');
    timelineItems.forEach((other) => {
      other.classList.remove('is-open');
      const otherTrigger = other.querySelector('.timeline-trigger');
      if (otherTrigger) otherTrigger.setAttribute('aria-expanded', 'false');
    });
    if (!isOpen) {
      item.classList.add('is-open');
      trigger.setAttribute('aria-expanded', 'true');
      playTick(480, 0.045);
    } else {
      playTick(360, 0.032);
    }
    if (hoverPreview) hoverPreview.style.opacity = '0';
  });

  if (hoverPreview && hoverPreviewImg && hpX && hpY) {
    trigger.addEventListener('pointerenter', () => {
      if (item.classList.contains('is-open')) return;
      const src = item.dataset.preview;
      if (src) hoverPreviewImg.src = src;
      hoverPreview.style.opacity = '1';
      gsap.to(hoverPreview, { scale: 1, duration: 0.28, ease: 'power3.out' });
    });

    trigger.addEventListener('pointermove', (e) => {
      if (item.classList.contains('is-open')) {
        hoverPreview.style.opacity = '0';
        return;
      }
      const previewW = 240;
      const previewH = 180;
      let px = e.clientX + 24;
      if (px + previewW + 12 > window.innerWidth) {
        px = Math.max(12, e.clientX - previewW - 24);
      }
      const py = Math.max(76, Math.min(e.clientY - previewH / 2, window.innerHeight - previewH - 16));
      hpX(px);
      hpY(py);
    });

    trigger.addEventListener('pointerleave', () => {
      hoverPreview.style.opacity = '0';
      gsap.to(hoverPreview, { scale: 0.88, duration: 0.24, ease: 'power2.out' });
    });
  }
});

/* --------------------------------------------------------------------------
   Act 2 & Act 4 Scroll Kinetic Polish (Staggered Dossier + Woodcut Parallax)
   -------------------------------------------------------------------------- */
if (!prefersReducedMotion) {
  const dossierItems = gsap.utils.toArray('.dossier-item');
  if (dossierItems.length) {
    gsap.from(dossierItems, {
      y: 20,
      opacity: 0,
      duration: 0.7,
      stagger: 0.08,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: '.dossier-grid',
        start: 'top 86%',
        once: true,
      },
    });
  }

  document.querySelectorAll('[data-pillar-card]').forEach((card) => {
    const img = card.querySelector('.pillar-art img');
    if (!img) return;
    gsap.fromTo(
      img,
      { yPercent: -4 },
      {
        yPercent: 4,
        ease: 'none',
        scrollTrigger: {
          trigger: card,
          start: 'top bottom',
          end: 'bottom top',
          scrub: true,
        },
      }
    );
  });
}

/* --------------------------------------------------------------------------
   Option B: Quill Ink Trail Custom Cursor & Archival Stamp Hover
   -------------------------------------------------------------------------- */
const quillCanvas = document.getElementById('quillCursor');
if (quillCanvas && !prefersReducedMotion && window.matchMedia('(pointer: fine)').matches) {
  const ctx = quillCanvas.getContext('2d');
  if (ctx) {
    document.documentElement.classList.add('has-quill-cursor');

    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let inside = false;
    let targetX = -100;
    let targetY = -100;
    let cx = -100;
    let cy = -100;
    let hoverLabel = '';
    let hoverAmt = 0;
    let onDark = true;
    let rafId = null;
    const trail = [];

    function resizeQuill() {
      vw = window.innerWidth;
      vh = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      quillCanvas.width = Math.round(vw * dpr);
      quillCanvas.height = Math.round(vh * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resizeQuill();
    window.addEventListener('resize', resizeQuill, { passive: true });

    function scheduleFrame() {
      if (rafId === null) {
        rafId = requestAnimationFrame(renderQuill);
      }
    }

    function detectDarkSurface(el) {
      if (!el || typeof el.closest !== 'function') return false;
      return Boolean(
        el.closest('#hero, .hero-dissolve, #voyages, #legacy, .timeline-item.is-open, .masthead:not(.is-parchment)')
      );
    }

    function renderQuill() {
      rafId = null;
      ctx.clearRect(0, 0, vw, vh);

      if (!inside) {
        trail.length = 0;
        return;
      }

      cx += (targetX - cx) * 0.28;
      cy += (targetY - cy) * 0.28;
      const targetHover = hoverLabel ? 1 : 0;
      hoverAmt += (targetHover - hoverAmt) * 0.18;

      const dist = Math.hypot(targetX - cx, targetY - cy);
      if (dist > 0.35 || trail.length === 0) {
        trail.unshift({ x: cx, y: cy });
        if (trail.length > 12) trail.pop();
      } else if (trail.length > 0) {
        trail.pop();
      }

      const primaryInk = onDark ? '#D4A853' : '#8C1C18';
      const slitColor = onDark ? '#F5EFE2' : '#1A1410';

      // Whisper-soft fading ink ribbon trail
      if (trail.length > 1) {
        ctx.save();
        ctx.lineCap = 'round';
        for (let i = 0; i < trail.length - 1; i++) {
          const p0 = trail[i];
          const p1 = trail[i + 1];
          const fade = 1 - i / trail.length;
          const alpha = fade * 0.44 * (1 - hoverAmt * 0.45);
          ctx.strokeStyle = onDark
            ? `rgba(212, 168, 83, ${alpha})`
            : `rgba(140, 28, 24, ${alpha})`;
          ctx.lineWidth = Math.max(0.6, fade * 3.0);
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      ctx.save();
      ctx.translate(cx, cy);

      // Angled brass fountain nib when idle
      if (hoverAmt < 0.96) {
        ctx.save();
        ctx.globalAlpha = 1 - hoverAmt;
        ctx.rotate(-0.68);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(-5, 13);
        ctx.lineTo(0, 10.5);
        ctx.lineTo(5, 13);
        ctx.closePath();
        ctx.fillStyle = primaryInk;
        ctx.fill();
        ctx.strokeStyle = slitColor;
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(0, 1.5);
        ctx.lineTo(0, 7.5);
        ctx.stroke();
        ctx.restore();
      }

      // Sharp 0px double-rule crimson archival stamp on hover
      if (hoverAmt > 0.04) {
        const w = 18 + (76 - 18) * hoverAmt;
        const h = 14 + (28 - 14) * hoverAmt;
        ctx.globalAlpha = hoverAmt;
        ctx.fillStyle = '#8C1C18';
        ctx.fillRect(-w / 2, -h / 2, w, h);
        ctx.strokeStyle = '#F5EFE2';
        ctx.lineWidth = 1;
        ctx.strokeRect(-w / 2 + 2.5, -h / 2 + 2.5, w - 5, h - 5);
        if (hoverLabel && hoverAmt > 0.35) {
          ctx.fillStyle = '#F5EFE2';
          ctx.font = '700 10px "DM Sans", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(hoverLabel.toUpperCase(), 0, 0.5);
        }
      }

      ctx.restore();

      // Idle-pausing rAF: stop when nib, hover transition, and ink trail settle
      const hoverDiff = Math.abs(targetHover - hoverAmt);
      if (dist >= 0.25 || hoverDiff >= 0.01 || trail.length > 0) {
        scheduleFrame();
      }
    }

    window.addEventListener(
      'pointermove',
      (e) => {
        if (!inside) {
          cx = e.clientX;
          cy = e.clientY;
        }
        inside = true;
        targetX = e.clientX;
        targetY = e.clientY;
        onDark = detectDarkSurface(e.target);
        scheduleFrame();
      },
      { passive: true }
    );

    document.documentElement.addEventListener('pointerleave', () => {
      inside = false;
      hoverLabel = '';
      scheduleFrame();
    });

    document.addEventListener('pointerover', (e) => {
      const target = e.target && e.target.closest ? e.target.closest('[data-cursor]') : null;
      if (!target) return;
      hoverLabel = target.dataset.cursor || '';
      scheduleFrame();
    });

    document.addEventListener('pointerout', (e) => {
      const target = e.target && e.target.closest ? e.target.closest('[data-cursor]') : null;
      if (!target) return;
      if (e.relatedTarget && target.contains(e.relatedTarget)) return;
      hoverLabel = '';
      scheduleFrame();
    });
  }
}
