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

  // Subtle reveal blocks (exclude .dossier-item which has its own staggered fromTo)
  gsap.utils.toArray('.reveal-block:not(.dossier-item)').forEach((block) => {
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
    copyFil: 'Ipinanganak sa paanan ng Bundok Makiling sa tabi ng Laguna de Bay—kung saan pinukaw ng kanyang inang si Teodora Alonso ang pag-ibig niya sa tula, pagguhit, at dangal ng wikang Tagalog.',
    work: 'Childhood verses & “Sa Aking Mga Kabata” heritage',
    workFil: 'Mga unang tula at likhang-luwad sa baybayin ng Laguna de Bay',
    note: 'Origin · Childhood & First Verses',
    noteFil: 'Pinagmulan · Kabataan at Mga Unang Tula',
  },
  {
    id: 'madrid',
    short: 'Madrid',
    year: '1882',
    city: 'Madrid, Spain',
    copy: 'Completed degrees in medicine and philosophy at Universidad Central while writing essays calling for equality, representation, and civic dignity for Filipinos.',
    copyFil: 'Nagtapos ng medisina at pilosopiya sa Universidad Central habang nagsusulat ng mga sanaysay na nananawagan ng pagkakapantay-pantay, kinatawan, at dangal para sa mga Pilipino.',
    work: '“El Amor Patrio” (1882) & “Brindis” toast for Luna and Hidalgo (1884)',
    workFil: '“El Amor Patrio” (1882) at talumpating “Brindis” para kina Luna at Hidalgo (1884)',
    note: 'Propaganda Movement · La Solidaridad',
    noteFil: 'Kilusang Propaganda · La Solidaridad',
  },
  {
    id: 'paris',
    short: 'Paris',
    year: '1885',
    city: 'Paris, France',
    copy: 'Apprenticed under renowned eye surgeon Dr. Louis de Wecker while sketching, fencing, and drafting pivotal chapters of Noli Me Tángere alongside Juan Luna.',
    copyFil: 'Nagsanay sa ilalim ng tanyag na siruhano sa mata na si Dr. Louis de Wecker habang gumuguhit, nag-eeskrima, at sumusulat ng mahahalagang kabanata ng Noli Me Tángere kasama si Juan Luna.',
    work: 'Mid-draft chapters of Noli Me Tángere & anatomical sketches',
    workFil: 'Mga gitnang kabanata ng Noli Me Tángere at mga guhit-anatomiya',
    note: 'Ophthalmology & Ilustrado Circle',
    noteFil: 'Optalmolohiya at Samahang Ilustrado',
  },
  {
    id: 'heidelberg',
    short: 'Heidelberg',
    year: '1886',
    city: 'Heidelberg, Germany',
    copy: 'Trained at the University Eye Hospital and wrote the tender poem “A las flores de Heidelberg,” longing for the riverbanks and blooms of Calamba.',
    copyFil: 'Nagsanay sa University Eye Hospital at isinulat ang madamdaming tulang “A las flores de Heidelberg,” habang nangungulila sa mga ilog at bulaklak ng Calamba.',
    work: '“A las flores de Heidelberg” (April 1886)',
    workFil: '“A las flores de Heidelberg” (Abril 1886)',
    note: 'Eye Clinic · Neckar River',
    noteFil: 'Klinika sa Mata · Ilog Neckar',
  },
  {
    id: 'berlin',
    short: 'Berlin',
    year: '1887',
    city: 'Berlin, Germany',
    copy: 'Through a freezing winter with support from Máximo Viola, Rizal published 2,000 copies of Noli Me Tángere—the book that reshaped Philippine history.',
    copyFil: 'Sa gitna ng maginaw na taglamig at sa tulong ni Máximo Viola, nailimbag ni Rizal ang 2,000 kopya ng Noli Me Tángere—ang aklat na bumago sa kasaysayan ng Pilipinas.',
    work: 'Noli Me Tángere — first edition (2,000 copies, March 1887)',
    workFil: 'Noli Me Tángere — unang edisyon (2,000 kopya, Marso 1887)',
    note: 'First Edition · Noli Me Tángere',
    noteFil: 'Unang Edisyon · Noli Me Tángere',
  },
  {
    id: 'dapitan',
    short: 'Dapitan',
    year: '1892',
    city: 'Dapitan, Zamboanga',
    copy: 'Spent four years in quiet exile building a tuition-free school, practicing surgery, engineering a town waterworks, and documenting rare Philippine species.',
    copyFil: 'Apat na taong destiyero na nagtayo ng libreng paaralan, nanggamot ng mga mata, nagpagawa ng patubig ng bayan, at nagtala ng mga natatanging hayop at halaman ng Pilipinas.',
    work: '“Mi Retiro” (1895), town aqueduct & 3 discovered species',
    workFil: '“Mi Retiro” (1895), patubig ng bayan at 3 bagong espesyeng natuklasan',
    note: 'Exile · Living Blueprint for Reform',
    noteFil: 'Destiyero · Buhay na Huwaran ng Reporma',
  },
  {
    id: 'manila',
    short: 'Bagumbayan',
    year: '1896',
    city: 'Bagumbayan, Manila',
    copy: 'Walked steadily into the December 30 dawn after concealing Mi Último Adiós inside an alcohol lamp—his voice permanently outliving empire.',
    copyFil: 'Matatag na lumakad sa bukang-liwayway ng Disyembre 30 matapos itago ang Mi Último Adiós sa loob ng lamparang alkohol—isang tinig na mas mahaba ang buhay kaysa imperyo.',
    work: 'Mi Último Adiós — concealed inside the alcohol lamp',
    workFil: 'Mi Último Adiós — itinago sa loob ng lamparang alkohol',
    note: 'Dec 30, 1896 · 7:03 AM',
    noteFil: 'Dis 30, 1896 · 7:03 AM',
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
const voyageWorkLabel = document.getElementById('voyageWorkLabel');
const voyageWorkText = document.getElementById('voyageWorkText');
const voyageNote = document.getElementById('voyageNote');
const voyagesCounter = document.getElementById('voyagesCounter');
const voyagesProgressFill = document.getElementById('voyagesProgressFill');

let activeVoyageIdx = 0;
let voyageZCounter = 2;
let currentLang = 'en';

function renderVoyageText(idx) {
  const stop = VOYAGE_STOPS[idx];
  const isFil = currentLang === 'fil';
  if (voyageYear) voyageYear.textContent = stop.year;
  if (voyageCity) voyageCity.textContent = stop.city;
  if (voyageCopy) voyageCopy.textContent = isFil ? stop.copyFil : stop.copy;
  if (voyageWorkLabel) voyageWorkLabel.textContent = isFil ? 'Pangunahing Akda' : 'Key Work';
  if (voyageWorkText) voyageWorkText.textContent = isFil ? stop.workFil : stop.work;
  if (voyageNote) voyageNote.textContent = isFil ? stop.noteFil : stop.note;
  if (voyagesCounter) voyagesCounter.textContent = `0${idx + 1} / 0${VOYAGE_STOPS.length}`;
}

function activateVoyageStop(idx, withSound = false) {
  if (idx === activeVoyageIdx) return;
  const prevIdx = activeVoyageIdx;
  const dir = idx > prevIdx ? 1 : -1;
  activeVoyageIdx = idx;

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
  renderVoyageText(idx);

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
    gsap.fromTo(
      dossierItems,
      { y: 20, opacity: 0 },
      {
        y: 0,
        opacity: 1,
        duration: 0.7,
        stagger: 0.08,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: '.dossier-grid',
          start: 'top 86%',
          once: true,
        },
      }
    );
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

/* --------------------------------------------------------------------------
   Archival Reading Drawer (Act 4 Progressive Disclosure: EN & FIL)
   -------------------------------------------------------------------------- */
const DOSSIERS = {
  pen: {
    en: {
      kicker: 'Archival Dossier · 01',
      title: 'The Pen & The Lamp',
      lead: 'Without raising a sword, Rizal held up a mirror to colonial society—using wit, realism, and unflinching empathy to awaken national consciousness.',
      sections: [
        {
          type: 'cards',
          label: 'Noli Me Tángere (Berlin, 1887) — Key Figures',
          items: [
            { title: 'Crisóstomo Ibarra', role: 'The Idealist', desc: 'A young European-educated Filipino who returns to San Diego hoping to build a school through peaceful reform.' },
            { title: 'María Clara', role: 'The Mirror of Grace & Grief', desc: 'Symbol of both Filipino devotion and the quiet suffering inflicted by secrecy and unchecked clerical authority.' },
            { title: 'Elías', role: 'The Voice of the Wounded', desc: 'A fugitive who guides Ibarra toward understanding the lived pain of ordinary townsfolk beyond elite salons.' },
            { title: 'Padre Dámaso', role: 'The Emblem of Abuse', desc: 'A prideful friar whose manipulation exposes how institutional power silenced truth in 19th-century towns.' },
          ],
        },
        {
          type: 'text',
          label: 'El Filibusterismo (Ghent, 1891)',
          text: 'Dedicated to the three martyred priests Mariano Gómez, José Burgos, and Jacinto Zamora (GOMBURZA). Written in darker, sharper prose, it traces Ibarra’s return as the enigmatic jeweler Simoun—warning how despair and tyranny breed bitterness when reform is denied.',
        },
        {
          type: 'list',
          label: 'Major Essays & Poems',
          items: [
            '“El Amor Patrio” (1882) — His first essay in Spain, written under the pen name Laong Laan.',
            '“The Philippines a Century Hence” (1889–1890) — Predicted the rise of Filipino self-determination and global shifts in the Pacific.',
            '“The Indolence of the Filipinos” (1890) — Dismantled colonial stereotypes with economic and historical evidence.',
            '“Mi Último Adiós” (1896) — Concealed inside an alcohol lamp given to his sister Trinidad with the whispered hint: “There is something inside.”',
          ],
        },
      ],
    },
    fil: {
      kicker: 'Dossier ng Arkibo · 01',
      title: 'Ang Panulat at ang Lampara',
      lead: 'Nang hindi humahawak ng espada, nagharap si Rizal ng salamin sa lipunang kolonyal—gamit ang talino, katotohanan, at malasakit upang gisingin ang kamalayan ng bayan.',
      sections: [
        {
          type: 'cards',
          label: 'Noli Me Tángere (Berlin, 1887) — Mga Pangunahing Tauhan',
          items: [
            { title: 'Crisóstomo Ibarra', role: 'Ang Idealista', desc: 'Isang binatang nag-aral sa Europa na umuwi sa San Diego upang magtayo ng paaralan sa pamamagitan ng mapayapang reporma.' },
            { title: 'María Clara', role: 'Salamin ng Dangal at Pighati', desc: 'Sagisag ng katapatan at ng tahimik na pagdurusa sa ilalim ng lihim at pang-aabuso sa kapangyarihan.' },
            { title: 'Elías', role: 'Tinig ng mga Sugatan', desc: 'Isang takas na nagbukas ng mata ni Ibarra sa tunay na kalagayan at sakit ng mga karaniwang mamamayan.' },
            { title: 'Padre Dámaso', role: 'Larawan ng Pang-aabuso', desc: 'Isang mapagmataas na prayle na nagpapakita kung paano sinisiil ng kapangyarihan ang katotohanan.' },
          ],
        },
        {
          type: 'text',
          label: 'El Filibusterismo (Ghent, 1891)',
          text: 'Inialay sa tatlong paring martir na sina Mariano Gómez, José Burgos, at Jacinto Zamora (GOMBURZA). Mas madilim at mas matalim ang himig nito—sinusundan ang pagbabalik ni Ibarra bilang si Simoun upang magbabala sa bungang hatid ng kawalang-katarungan.',
        },
        {
          type: 'list',
          label: 'Mga Pangunahing Sanaysay at Tula',
          items: [
            '“El Amor Patrio” (1882) — Unang sanaysay niya sa Espanya sa ilalim ng sagisag na Laong Laan.',
            '“Ang Pilipinas sa Darating na Isang Daang Taon” (1889–1890) — Pagsusuri sa kinabukasan ng kalayaan at pagkakakilanlan ng bansa.',
            '“Tungkol sa Katamaran ng mga Pilipino” (1890) — Pinabulaanan ang maling paratang ng mga mananakop gamit ang kasaysayan.',
            '“Mi Último Adiós” (1896) — Itinago sa loob ng lamparang alkohol na ibinigay sa kapatid niyang si Trinidad.',
          ],
        },
      ],
    },
  },
  polymath: {
    en: {
      kicker: 'Archival Dossier · 02',
      title: 'The Global Polymath',
      lead: 'Scholar, eye surgeon, naturalist, engineer, and educator—Rizal proved that nation-building begins in everyday competence, curiosity, and service.',
      sections: [
        {
          type: 'text',
          label: 'Ophthalmology & Healing',
          text: 'Driven by his mother Teodora Alonso’s failing eyesight, Rizal trained in Paris under Dr. Louis de Wecker and in Heidelberg under Dr. Otto Becker. He successfully removed his mother’s cataracts in Hong Kong and Calamba, restoring her sight.',
        },
        {
          type: 'list',
          label: 'Exile Turned Blueprint — Dapitan (1892–1896)',
          items: [
            'Three species named in his honor from specimens he collected: Draco rizali (flying lizard), Apogonia rizali (beetle), and Rhacophorus rizali (tree frog).',
            'Built a tuition-free school for boys emphasizing math, languages, nature study, and craftsmanship.',
            'Engineered a gravity-fed town aqueduct and public lighting system alongside local townspeople.',
          ],
        },
        {
          type: 'languages',
          label: '22 Languages & Dialects Attributed to Rizal',
          text: 'Tagalog · Ilokano · Cebuano · Bisayan · Subanon · Spanish · Latin · Greek · English · French · German · Italian · Portuguese · Dutch · Swedish · Russian · Arabic · Hebrew · Sanskrit · Chinese · Japanese · Catalan',
        },
        {
          type: 'cards',
          label: 'People Who Shaped Him',
          items: [
            { title: 'Teodora Alonso', role: 'Mother & First Teacher', desc: 'Taught him to read at age three, nurtured his love of poetry, and inspired his pursuit of ophthalmology.' },
            { title: 'Paciano Rizal', role: 'Brother & Quiet Architect', desc: 'Funded José’s studies in Europe, protected the family, and later served as a general in the Philippine Revolution.' },
            { title: 'Ferdinand Blumentritt', role: 'Austrian Confidant', desc: 'Lifelong correspondent and scholar whose empathy and letters anchored Rizal through lonely European winters.' },
            { title: 'Juan Luna', role: 'Master Painter & Friend', desc: 'Fellow Ilustrado in Madrid and Paris whose Spoliarium echoed Rizal’s own indictment of empire.' },
            { title: 'Marcelo H. del Pilar', role: 'La Solidaridad Editor', desc: 'Partner and sometime rival in the Propaganda Movement—united by the dream of Philippine dignity.' },
            { title: 'Josephine Bracken', role: 'Companion in Dapitan', desc: 'Shared Rizal’s quiet final years in Mindanao and stood with him through his final hours in Intramuros.' },
          ],
        },
      ],
    },
    fil: {
      kicker: 'Dossier ng Arkibo · 02',
      title: 'Ang Pandaigdigang Pantas',
      lead: 'Iskolar, siruhano sa mata, naturalista, inhinyero, at guro—pinatunayan ni Rizal na nagsisimula ang pagbubuo ng bayan sa husay, pag-aaral, at araw-araw na paglilingkod.',
      sections: [
        {
          type: 'text',
          label: 'Optalmolohiya at Panggagamot',
          text: 'Dahil sa humihinang paningin ng kanyang inang si Teodora Alonso, nag-aral si Rizal sa Paris kay Dr. Louis de Wecker at sa Heidelberg kay Dr. Otto Becker. Matagumpay niyang inoperahan ang katarata ng kanyang ina at naibalik ang paningin nito.',
        },
        {
          type: 'list',
          label: 'Destiyerong Naging Huwaran — Dapitan (1892–1896)',
          items: [
            'Tatlong espesyeng ipinangalan sa kanya mula sa kanyang koleksyon: Draco rizali (lumilipad na butiki), Apogonia rizali (salagubang), at Rhacophorus rizali (palakang-puno).',
            'Nagtayo ng libreng paaralan para sa kabataan na nagtuturo ng matematika, wika, agham, at sining.',
            'Nagpagawa ng sistema ng patubig at mga ilaw sa bayan kasama ang mga mamamayan ng Dapitan.',
          ],
        },
        {
          type: 'languages',
          label: '22 Wika at Diyalektong Naiuugnay kay Rizal',
          text: 'Tagalog · Ilokano · Cebuano · Bisaya · Subanon · Espanyol · Latin · Griyego · Ingles · Pranses · Aleman · Italyano · Portuges · Olandes · Suweko · Ruso · Arabe · Hebreo · Sanskrito · Tsino · Hapones · Catalan',
        },
        {
          type: 'cards',
          label: 'Mga Taong Humubog sa Kanya',
          items: [
            { title: 'Teodora Alonso', role: 'Ina at Unang Guro', desc: 'Nagturo sa kanya magbasa sa edad na tatlo, humubog sa pag-ibig niya sa tula, at nagbunsod sa kanya mag-aral ng medisina.' },
            { title: 'Paciano Rizal', role: 'Kapatid at Haligi', desc: 'Sumuporta sa pag-aaral ni José sa Europa at naging heneral ng Himagsikang Pilipino.' },
            { title: 'Ferdinand Blumentritt', role: 'Kaibigang Iskolar', desc: 'Ka-liham at karamay ni Rizal mula Austria na nagsilbing sandigan niya sa Europa.' },
            { title: 'Juan Luna', role: 'Pintor at Kaibigan', desc: 'Kasamang Ilustrado sa Madrid at Paris na ang Spoliarium ay sumasalamin din sa daing ng bayan.' },
            { title: 'Marcelo H. del Pilar', role: 'Patnugot ng La Solidaridad', desc: 'Katuwang sa Kilusang Propaganda na nagkakaisa sa adhikain ng dangal para sa Pilipinas.' },
            { title: 'Josephine Bracken', role: 'Katuwang sa Dapitan', desc: 'Nakasama ni Rizal sa kanyang mga huling taon sa Mindanao at sa huling araw niya sa Intramuros.' },
          ],
        },
      ],
    },
  },
};

const dossierDrawer = document.getElementById('dossierDrawer');
const drawerKicker = document.getElementById('drawerKicker');
const drawerBody = document.getElementById('drawerBody');
const drawerClose = document.getElementById('drawerClose');
let activeDossierKey = null;

function renderDrawerContent(key) {
  const data = DOSSIERS[key]?.[currentLang];
  if (!data || !drawerBody || !drawerKicker) return;
  drawerKicker.textContent = data.kicker;
  if (drawerClose) drawerClose.textContent = currentLang === 'fil' ? 'Isara ×' : 'Close ×';

  const sectionsHtml = data.sections
    .map((sec) => {
      if (sec.type === 'text') {
        return `<section class="drawer-section"><h4 class="drawer-section__label">${sec.label}</h4><p class="drawer-section__text">${sec.text}</p></section>`;
      }
      if (sec.type === 'languages') {
        return `<section class="drawer-section"><h4 class="drawer-section__label">${sec.label}</h4><p class="drawer-languages">${sec.text}</p></section>`;
      }
      if (sec.type === 'list') {
        return `<section class="drawer-section"><h4 class="drawer-section__label">${sec.label}</h4><ul class="drawer-list">${sec.items.map((item) => `<li>${item}</li>`).join('')}</ul></section>`;
      }
      if (sec.type === 'cards') {
        return `<section class="drawer-section"><h4 class="drawer-section__label">${sec.label}</h4><div class="drawer-grid">${sec.items.map((c) => `<div class="drawer-card"><p class="drawer-card__role">${c.role}</p><h5 class="drawer-card__title">${c.title}</h5><p class="drawer-card__desc">${c.desc}</p></div>`).join('')}</div></section>`;
      }
      return '';
    })
    .join('');

  drawerBody.innerHTML = `<h3 class="drawer-title" id="drawerTitle">${data.title}</h3><p class="drawer-lead">${data.lead}</p>${sectionsHtml}`;
}

function openDossier(key) {
  if (!dossierDrawer || !DOSSIERS[key]) return;
  activeDossierKey = key;
  renderDrawerContent(key);
  dossierDrawer.hidden = false;
  requestAnimationFrame(() => dossierDrawer.classList.add('is-open'));
  document.body.classList.add('drawer-open');
  if (lenis) lenis.stop();
  if (drawerClose) drawerClose.focus({ preventScroll: true });
  playTick(620, 0.042);
}

function closeDossier() {
  if (!dossierDrawer || dossierDrawer.hidden) return;
  dossierDrawer.classList.remove('is-open');
  document.body.classList.remove('drawer-open');
  if (lenis) lenis.start();
  activeDossierKey = null;
  playTick(420, 0.03);
  setTimeout(() => {
    if (!activeDossierKey) dossierDrawer.hidden = true;
  }, 420);
}

document.querySelectorAll('[data-dossier]').forEach((card) => {
  card.addEventListener('click', () => openDossier(card.dataset.dossier));
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openDossier(card.dataset.dossier);
    }
  });
});

document.querySelectorAll('[data-drawer-close]').forEach((el) => {
  el.addEventListener('click', closeDossier);
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && activeDossierKey) closeDossier();
});

/* --------------------------------------------------------------------------
   EN / FIL Bilingual Switcher (Instant Zero-Reload Translation)
   -------------------------------------------------------------------------- */
const langToggle = document.getElementById('langToggle');

const I18N = {
  en: {
    nav: ['Life', 'Voyages', 'Pillars', 'Timeline', 'Legacy'],
    soundOff: 'Sound: Off',
    soundOn: 'Sound: On',
    heroChapters: [
      { label: '01 / 02 — Calamba to Madrid', quote: '“Ang hindi marunong lumingon sa pinanggalingan ay hindi makararating sa paroroonan.”' },
      { label: '02 / 02 — The Midnight Writer', quote: 'In winter exile in Berlin, he lifted a lamp of ink so an archipelago could see its own dawn.' },
    ],
    thesisHeading: 'A physician who cured with light, and a novelist who awakened an entire archipelago with ink.',
    thesisBody: 'In just thirty-five years, José Protacio Rizal Mercado y Alonso Realonda traveled from the shores of Laguna de Bay to the printing presses of Berlin—leaving behind novels, poems, sketches, and letters that gave the Filipino people a mirror and a voice.',
    dossier: [
      { label: 'Born', value: 'June 19, 1861', note: 'Calamba, Laguna' },
      { label: 'Major Novels', value: 'Noli & El Fili', note: 'Berlin, 1887 · Ghent, 1891' },
      { label: 'Languages', value: '22 Spoken', note: 'Tagalog, Spanish, German & more' },
      { label: 'Final Dawn', value: 'Dec 30, 1896', note: 'Bagumbayan, Manila' },
    ],
    voyagesKicker: 'Act III · Global Voyages',
    pillarsKicker: 'Act IV · Two Enduring',
    pillars: [
      { title: 'The Pen & The Lamp', desc: 'Noli Me Tángere (1887), El Filibusterismo (1891), and Mi Último Adiós—how a physician’s quiet wit, moral courage, and ink awakened an entire archipelago.', cta: 'Read Archival Dossier →' },
      { title: 'The Global Polymath', desc: 'Across Madrid, Paris, Heidelberg, Berlin, and four years of exile in Dapitan—twenty-two languages, ophthalmology, free schooling, and a living blueprint for nationhood.', cta: 'Read Archival Dossier →' },
    ],
    timelineKicker: 'Act V · Pivotal',
    timelineTitles: ['Calamba Awakening', 'First Voyage to Europe', 'Noli Me Tángere in Berlin', 'Four Years in Dapitan', 'Dawn at Bagumbayan'],
    codaSub: 'To die is to rest — and in remembering, a nation stays awake.',
    footerNote: 'A tribute to Dr. José Protacio Rizal (1861–1896) for the Filipino people.',
    creditPrefix: 'Designed & built by',
    backTop: 'Back to Top ↑',
  },
  fil: {
    nav: ['Buhay', 'Paglalakbay', 'Haligi', 'Kasaysayan', 'Pamana'],
    soundOff: 'Tunog: Off',
    soundOn: 'Tunog: On',
    heroChapters: [
      { label: '01 / 02 — Calamba hanggang Madrid', quote: '“Ang hindi marunong lumingon sa pinanggalingan ay hindi makararating sa paroroonan.”' },
      { label: '02 / 02 — Ang Manunulat sa Hatinggabi', quote: 'Sa taglamig ng destiyero sa Berlin, itinaas niya ang lampara ng tinta upang makita ng kapuluan ang sarili nitong bukang-liwayway.' },
    ],
    thesisHeading: 'Isang manggagamot na nagpagaling gamit ang liwanag, at nobelistang gumising sa buong kapuluan gamit ang tinta.',
    thesisBody: 'Sa loob lamang ng tatlumpu’t limang taon, naglakbay si José Protacio Rizal Mercado y Alonso Realonda mula Laguna de Bay hanggang sa mga imprenta ng Berlin—nag-iwan ng mga nobela, tula, guhit, at liham na nagbigay ng salamin at tinig sa sambayanang Pilipino.',
    dossier: [
      { label: 'Kapanganakan', value: 'Hunyo 19, 1861', note: 'Calamba, Laguna' },
      { label: 'Mga Nobela', value: 'Noli at El Fili', note: 'Berlin, 1887 · Ghent, 1891' },
      { label: 'Mga Wika', value: '22 Wika', note: 'Tagalog, Espanyol, Aleman at iba pa' },
      { label: 'Huling Umaga', value: 'Dis 30, 1896', note: 'Bagumbayan, Maynila' },
    ],
    voyagesKicker: 'Yugto III · Mga Paglalakbay',
    pillarsKicker: 'Yugto IV · Dalawang Haligi',
    pillars: [
      { title: 'Ang Panulat at ang Lampara', desc: 'Noli Me Tángere (1887), El Filibusterismo (1891), at Mi Último Adiós—kung paano ginising ng tapang at tinta ng isang manggagamot ang buong bayan.', cta: 'Basahin ang Dossier →' },
      { title: 'Ang Pandaigdigang Pantas', desc: 'Mula Madrid, Paris, Heidelberg, Berlin, hanggang apat na taong destiyero sa Dapitan—dalawampu’t dalawang wika, optalmolohiya, libreng paaralan, at buhay na huwaran.', cta: 'Basahin ang Dossier →' },
    ],
    timelineKicker: 'Yugto V · Mahalagang',
    timelineTitles: ['Paggising sa Calamba', 'Unang Paglalakbay sa Europa', 'Noli Me Tángere sa Berlin', 'Apat na Taon sa Dapitan', 'Bukang-liwayway sa Bagumbayan'],
    codaSub: 'Ang mamatay ay ang magpahinga — at sa pag-alala, nananatiling gising ang bayan.',
    footerNote: 'Isang pagpupugay kay Dr. José Protacio Rizal (1861–1896) para sa sambayanang Pilipino.',
    creditPrefix: 'Dinisenyo at binuo ni',
    backTop: 'Bumalik sa Itaas ↑',
  },
};

function applyLanguage(lang) {
  currentLang = lang;
  const t = I18N[lang];
  document.documentElement.lang = lang === 'fil' ? 'tl' : 'en';

  document.querySelectorAll('.masthead__link').forEach((link, i) => {
    if (t.nav[i]) link.textContent = t.nav[i];
  });
  if (soundToggle) {
    soundToggle.textContent = soundEnabled ? t.soundOn : t.soundOff;
  }
  if (langToggle) {
    langToggle.textContent = lang === 'en' ? 'FIL' : 'EN';
    langToggle.setAttribute('aria-pressed', String(lang === 'fil'));
  }

  HERO_CHAPTERS[0] = t.heroChapters[0];
  HERO_CHAPTERS[1] = t.heroChapters[1];
  if (phaseLabel) phaseLabel.textContent = HERO_CHAPTERS[heroPhaseIdx].label;
  if (phaseQuote) phaseQuote.textContent = HERO_CHAPTERS[heroPhaseIdx].quote;

  const th = document.querySelector('.thesis-heading');
  const tb = document.querySelector('.thesis-body');
  if (th) th.textContent = t.thesisHeading;
  if (tb) tb.textContent = t.thesisBody;

  document.querySelectorAll('.dossier-item').forEach((item, i) => {
    const d = t.dossier[i];
    if (!d) return;
    const dl = item.querySelector('.dossier-label');
    const dv = item.querySelector('.dossier-value');
    const dn = item.querySelector('.dossier-note');
    if (dl) dl.textContent = d.label;
    if (dv) dv.textContent = d.value;
    if (dn) dn.textContent = d.note;
  });

  const vk = document.querySelector('.voyages-kicker');
  if (vk) vk.textContent = t.voyagesKicker;
  renderVoyageText(activeVoyageIdx);

  const pk = document.querySelector('#works .section-kicker');
  if (pk) pk.textContent = t.pillarsKicker;
  document.querySelectorAll('[data-pillar-card]').forEach((card, i) => {
    const p = t.pillars[i];
    if (!p) return;
    const pt = card.querySelector('.pillar-title');
    const pd = card.querySelector('.pillar-desc');
    const pc = card.querySelector('.pillar-cta');
    if (pt) pt.textContent = p.title;
    if (pd) pd.textContent = p.desc;
    if (pc) pc.textContent = p.cta;
  });

  const tk = document.querySelector('#timeline .section-kicker');
  if (tk) tk.textContent = t.timelineKicker;
  document.querySelectorAll('.timeline-name').forEach((el, i) => {
    if (t.timelineTitles[i]) el.textContent = t.timelineTitles[i];
  });

  const cs = document.querySelector('.legacy-coda__sub');
  const fn = document.querySelector('.final-footer__note');
  const fc = document.getElementById('footerCreditPrefix');
  const ft = document.querySelector('.final-footer__top');
  if (cs) cs.textContent = t.codaSub;
  if (fn) fn.textContent = t.footerNote;
  if (fc) fc.textContent = t.creditPrefix;
  if (ft) ft.textContent = t.backTop;

  if (activeDossierKey) renderDrawerContent(activeDossierKey);
}

if (langToggle) {
  langToggle.addEventListener('click', () => {
    applyLanguage(currentLang === 'en' ? 'fil' : 'en');
    playTick(700, 0.04);
  });
}

console.log(
  '%c LA MEMORIA %c Crafted by Japit — https://github.com/jafetpeter ',
  'background:#8C1C18;color:#F5EFE2;font-weight:700;padding:3px 7px;letter-spacing:0.12em;',
  'background:#160505;color:#D4A853;padding:3px 7px;'
);
