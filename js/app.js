/**
 * SHADOW MONARCH SYSTEM PORTFOLIO — CORE ENGINE
 * Handles data hydration, routing & dagger wipe transitions, mana wisps,
 * custom System cursor, Web Audio OST synth, project carousels & GitHub sync,
 * and the playable 2D Shadow Extraction canvas platformer.
 */
(() => {
  const DATA = window.PORTFOLIO_DATA;
  if (!DATA) return;

  const SCREENS = ["home", "projects", "skills", "about", "contact"];
  const SECTOR_LABELS = {
    home: "SECTOR 00 // MAIN GATE",
    projects: "SECTOR 01 // PROJECTS",
    skills: "SECTOR 02 // SKILLS",
    about: "SECTOR 03 // ABOUT",
    contact: "SECTOR 04 // CONTACT",
  };

  let activeScreen = "home";
  let selectedMenuIndex = 0;
  let isTransitioning = false;
  let wipeSwapTimer = null;
  let wipeEndTimer = null;
  let activeProjectFilter = "all";
  let wheelCooldown = 0;

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  /* ========================================================================
     TOAST UTILITY
     ======================================================================== */
  let toastTimer = null;
  function showToast(message) {
    const toast = $("#toast");
    if (!toast) return;
    toast.textContent = message;
    toast.classList.add("is-visible");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("is-visible"), 2600);
  }

  /* ========================================================================
     WEB AUDIO API — MONARCH AMBIENT OST & SFX
     ======================================================================== */
  const audioEngine = (() => {
    let ctx = null;
    let masterGain = null;
    let loopTimer = null;
    let playing = false;
    let step = 0;
    // Atmospheric A minor heroic synth intervals
    const scale = [110.0, 130.81, 164.81, 196.0, 220.0, 261.63, 293.66, 329.63];
    const pattern = [0, 2, 4, 5, 4, 2, 3, 1, 0, 4, 7, 5, 4, 3, 2, 0];

    function ensureContext() {
      if (!ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        ctx = new AudioCtx();
        masterGain = ctx.createGain();
        masterGain.gain.value = 0.14;
        masterGain.connect(ctx.destination);
      }
      if (ctx.state === "suspended") ctx.resume();
      return ctx;
    }

    function playTone(freq, duration = 0.95, gainAmt = 0.24) {
      if (!ctx || !masterGain) return;
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const sub = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const env = ctx.createGain();

      osc.type = "sawtooth";
      osc.frequency.setValueAtTime(freq, now);
      sub.type = "sine";
      sub.frequency.setValueAtTime(freq * 0.5, now);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1100, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + duration);

      env.gain.setValueAtTime(0.001, now);
      env.gain.linearRampToValueAtTime(gainAmt, now + 0.03);
      env.gain.exponentialRampToValueAtTime(0.001, now + duration);

      osc.connect(filter);
      sub.connect(filter);
      filter.connect(env);
      env.connect(masterGain);

      osc.start(now);
      sub.start(now);
      osc.stop(now + duration + 0.05);
      sub.stop(now + duration + 0.05);
    }

    function playChime() {
      if (!playing) return;
      ensureContext();
      playTone(523.25, 0.2, 0.2);
      setTimeout(() => playTone(783.99, 0.28, 0.18), 65);
    }

    function playSlash() {
      if (!playing) return;
      ensureContext();
      playTone(196, 0.14, 0.15);
    }

    function toggle() {
      const btn = $("#ost-toggle");
      if (!playing) {
        if (!ensureContext()) {
          showToast("Web Audio unavailable in this browser");
          return;
        }
        playing = true;
        btn?.classList.add("is-playing");
        btn?.setAttribute("aria-pressed", "true");
        step = 0;
        const tick = () => {
          if (!playing) return;
          const noteFreq = scale[pattern[step % pattern.length]];
          playTone(noteFreq, 1.2, 0.2);
          if (step % 4 === 0) playTone(55.0, 1.9, 0.22); // deep A1 shadow bass
          step += 1;
        };
        tick();
        loopTimer = setInterval(tick, 640);
        showToast("OST // ARISE ACTIVATED");
      } else {
        playing = false;
        clearInterval(loopTimer);
        loopTimer = null;
        btn?.classList.remove("is-playing");
        btn?.setAttribute("aria-pressed", "false");
        showToast("OST MUTED");
      }
    }

    return { toggle, playChime, playSlash };
  })();

  /* ========================================================================
     SVG ICON HELPERS
     ======================================================================== */
  function monarchCrestSVG() {
    return `<svg class="monarch-crest" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <polygon points="18,2 32,10 32,26 18,34 4,26 4,10" stroke="#8b5cf6" stroke-width="2" fill="rgba(34,211,238,0.08)"/>
      <path d="M18 8L21 15L28 18L21 21L18 28L15 21L8 18L15 15L18 8Z" fill="currentColor"/>
    </svg>`;
  }

  function sparkleSVG() {
    return `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M8 0L9.9 6.1L16 8L9.9 9.9L8 16L6.1 9.9L0 8L6.1 6.1L8 0Z"/></svg>`;
  }

  function pillarSVG(type) {
    if (type === "systemEye") {
      return `<svg class="pillar-icon" viewBox="0 0 36 36" fill="none"><rect x="4" y="7" width="28" height="22" rx="3" stroke="currentColor" stroke-width="2.2"/><circle cx="18" cy="18" r="5" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="18" r="1.8" fill="currentColor"/></svg>`;
    }
    if (type === "daggers") {
      return `<svg class="pillar-icon" viewBox="0 0 36 36" fill="none"><path d="M7 29L27 9M19 7L29 7L29 17M10 17L7 29L19 26" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    }
    if (type === "crown") {
      return `<svg class="pillar-icon" viewBox="0 0 36 36" fill="none"><path d="M5 26L8 12L15 18L18 8L21 18L28 12L31 26H5Z" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/></svg>`;
    }
    return `<svg class="pillar-icon" viewBox="0 0 36 36" fill="none"><ellipse cx="18" cy="18" rx="11" ry="14" stroke="currentColor" stroke-width="2.2"/><ellipse cx="18" cy="18" rx="5.5" ry="9" stroke="currentColor" stroke-width="1.6"/></svg>`;
  }

  function channelSVG(icon) {
    const map = {
      github: `<path d="M12 2C6.48 2 2 6.58 2 12.23C2 16.75 4.87 20.58 8.84 21.93C9.34 22.02 9.52 21.71 9.52 21.44V19.55C6.74 20.17 6.15 18.34 6.15 18.34C5.7 17.17 5.04 16.86 5.04 16.86C4.14 16.23 5.11 16.24 5.11 16.24C6.11 16.31 6.64 17.29 6.64 17.29C7.53 18.85 8.97 18.4 9.55 18.14C9.64 17.48 9.9 17.03 10.18 16.78C7.96 16.52 5.63 15.65 5.63 11.73C5.63 10.61 6.02 9.7 6.66 8.99C6.56 8.73 6.21 7.68 6.76 6.26C6.76 6.26 7.6 5.99 9.51 7.31C10.31 7.08 11.16 6.97 12.01 6.97C12.86 6.97 13.71 7.08 14.51 7.31C16.42 5.99 17.26 6.26 17.26 6.26C17.81 7.68 17.46 8.73 17.36 8.99C18 9.7 18.39 10.61 18.39 11.73C18.39 15.66 16.05 16.52 13.83 16.77C14.19 17.09 14.5 17.71 14.5 18.67V21.44C14.5 21.71 14.68 22.03 15.19 21.93C19.14 20.58 22 16.75 22 12.23C22 6.58 17.52 2 12 2Z" fill="currentColor"/>`,
      linkedin: `<path d="M6.94 8.5H3.56V19.5H6.94V8.5ZM5.25 3.5C4.14 3.5 3.25 4.39 3.25 5.5C3.25 6.6 4.14 7.5 5.25 7.5C6.35 7.5 7.25 6.6 7.25 5.5C7.25 4.39 6.35 3.5 5.25 3.5ZM20.44 13.02C20.44 9.88 18.76 8.22 16.25 8.22C14.37 8.22 13.48 9.25 13 9.99V8.5H9.63C9.68 9.5 9.63 19.5 9.63 19.5H13V13.36C13 13.02 13.03 12.69 13.13 12.45C13.4 11.78 14.01 11.09 15.04 11.09C16.38 11.09 17.06 12.11 17.06 13.61V19.5H20.44V13.02Z" fill="currentColor"/>`,
      instagram: `<path d="M12 2.2C14.7 2.2 15 2.2 16.1 2.3C18.5 2.4 19.8 3.7 19.9 6.1C20 7.2 20 7.5 20 10.2V13.8C20 16.5 20 16.8 19.9 17.9C19.8 20.3 18.5 21.6 16.1 21.7C15 21.8 14.7 21.8 12 21.8C9.3 21.8 9 21.8 7.9 21.7C5.5 21.6 4.2 20.3 4.1 17.9C4 16.8 4 16.5 4 13.8V10.2C4 7.5 4 7.2 4.1 6.1C4.2 3.7 5.5 2.4 7.9 2.3C9 2.2 9.3 2.2 12 2.2ZM12 7.2A4.8 4.8 0 1 0 12 16.8A4.8 4.8 0 1 0 12 7.2ZM12 15A3 3 0 1 1 12 9A3 3 0 1 1 12 15ZM18.1 6.9A1.1 1.1 0 1 1 15.9 6.9A1.1 1.1 0 1 1 18.1 6.9Z" fill="currentColor"/>`,
      youtube: `<path d="M21.6 7.2C21.4 6.3 20.7 5.6 19.8 5.4C18.2 5 12 5 12 5C12 5 5.8 5 4.2 5.4C3.3 5.6 2.6 6.3 2.4 7.2C2 8.8 2 12 2 12C2 12 2 15.2 2.4 16.8C2.6 17.7 3.3 18.4 4.2 18.6C5.8 19 12 19 12 19C12 19 18.2 19 19.8 18.6C20.7 18.4 21.4 17.7 21.6 16.8C22 15.2 22 12 22 12C22 12 22 8.8 21.6 7.2ZM10 15V9L15.2 12L10 15Z" fill="currentColor"/>`,
      globe: `<path d="M12 2C6.48 2 2 6.48 2 12C2 17.52 6.48 22 12 22C17.52 22 22 17.52 22 12C22 6.48 17.52 2 12 2ZM19.93 11H16.95C16.79 8.7 16.12 6.56 15.08 4.86C17.77 5.95 19.65 8.27 19.93 11ZM12 4.04C13.34 5.79 14.37 8.24 14.55 11H9.45C9.63 8.24 10.66 5.79 12 4.04ZM4.07 13H7.05C7.21 15.3 7.88 17.44 8.92 19.14C6.23 18.05 4.35 15.73 4.07 13ZM7.05 11H4.07C4.35 8.27 6.23 5.95 8.92 4.86C7.88 6.56 7.21 8.7 7.05 11ZM12 19.96C10.66 18.21 9.63 15.76 9.45 13H14.55C14.37 15.76 13.34 18.21 12 19.96ZM15.08 19.14C16.12 17.44 16.79 15.3 16.95 13H19.93C19.65 15.73 17.77 18.05 15.08 19.14Z" fill="currentColor"/>`,
    };
    return `<svg class="channel-icon" viewBox="0 0 24 24" aria-hidden="true">${map[icon] || map.github}</svg>`;
  }

  /* ========================================================================
     PROFILE & HERO HYDRATION
     ======================================================================== */
  function hydrateProfile() {
    const p = DATA.profile;
    document.title = DATA.meta.title;
    $("#hud-initials").textContent = p.brandInitials;
    $("#hero-kanji-seal").textContent = p.kanjiSeal;
    $("#hero-eyebrow-text").textContent = p.eyebrow;
    $("#hero-first-name").textContent = p.firstName;
    $("#hero-last-name").textContent = p.lastName;
    $("#hero-role-text").textContent = p.rolePill;
    $("#hero-greeting-seal").textContent = p.greetingSeal;
    $("#hero-greeting-text").textContent = p.greetingBadge;
    $("#hero-cta-text").textContent = p.heroCTA;
    $("#ost-label").textContent = p.ostLabel;
    $("#bg-katakana").textContent = p.backdropKatakana;
    $("#game-hunter-name").textContent = p.brandInitials;

    const bgImg = $("#bg-art-img");
    if (bgImg && p.heroBackgroundImage) {
      bgImg.src = p.heroBackgroundImage;
    }

    const avatarImg = $("#about-profile-img");
    if (avatarImg && p.profilePhoto) {
      avatarImg.src = p.profilePhoto;
    }
  }

  /* ========================================================================
     NAVIGATION & DAGGER WIPE TRANSITION
     ======================================================================== */
  function updateMenuSelectionUI() {
    const btns = $$(".menu-btn");
    btns.forEach((btn, idx) => {
      btn.classList.toggle("is-selected", idx === selectedMenuIndex);
    });
  }

  function updateBackgroundForScreen(screenId) {
    const bgImg = $("#bg-art-img");
    const nextSrc = DATA.profile.sectionBackgrounds?.[screenId] || DATA.profile.heroBackgroundImage;
    if (bgImg && nextSrc && bgImg.getAttribute("src") !== nextSrc) {
      bgImg.setAttribute("src", nextSrc);
    }
  }

  function applyActiveScreen(screenId) {
    activeScreen = screenId;
    document.body.classList.toggle("is-home", screenId === "home");
    $$(".screen").forEach((sec) => {
      sec.classList.toggle("is-active", sec.dataset.screen === screenId);
    });
    $$("#mobile-nav .dock-btn").forEach((btn) => {
      btn.classList.toggle("is-active", btn.dataset.nav === screenId);
    });
    const locEl = $("#hud-location");
    if (locEl) locEl.textContent = SECTOR_LABELS[screenId] || "SECTOR // ARCHIVE";
    updateBackgroundForScreen(screenId);
    window.scrollTo({ top: 0, behavior: "instant" });

    if (screenId === "skills") {
      skillWorld.resume();
    } else {
      skillWorld.pause();
    }
  }

  function navigateTo(target, { skipWipe = false, updateHash = true } = {}) {
    const screenId = SCREENS.includes(target) ? target : "home";
    if (screenId === activeScreen && !skipWipe) return;

    if (updateHash && window.location.hash !== `#${screenId}`) {
      history.replaceState(null, "", `#${screenId}`);
    }

    if (skipWipe || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      applyActiveScreen(screenId);
      return;
    }

    if (isTransitioning) {
      clearTimeout(wipeSwapTimer);
      clearTimeout(wipeEndTimer);
    }
    isTransitioning = true;
    audioEngine.playSlash();

    const wipe = $("#wipe");
    wipe.classList.remove("is-running");
    void wipe.offsetWidth;
    wipe.classList.add("is-running");

    wipeSwapTimer = setTimeout(() => {
      applyActiveScreen(screenId);
    }, 250);

    wipeEndTimer = setTimeout(() => {
      wipe.classList.remove("is-running");
      isTransitioning = false;
    }, 640);
  }

  function setupNavigation() {
    document.addEventListener("click", (e) => {
      const navTrigger = e.target.closest("[data-nav]");
      if (navTrigger) {
        const dest = navTrigger.dataset.nav;
        if (navTrigger.dataset.index !== undefined) {
          selectedMenuIndex = Number(navTrigger.dataset.index);
          updateMenuSelectionUI();
        }
        navigateTo(dest);
      }
    });

    $("#hud-home-btn")?.addEventListener("click", () => navigateTo("home"));
    $("#hero-scroll-cta")?.addEventListener("click", () => navigateTo("projects"));
    $("#hero-title")?.addEventListener("click", () => {
      audioEngine.playChime();
      navigateTo("about");
    });

    $$(".menu-btn").forEach((btn, idx) => {
      btn.addEventListener("mouseenter", () => {
        selectedMenuIndex = idx;
        updateMenuSelectionUI();
      });
    });

    window.addEventListener("hashchange", () => {
      const hashScreen = window.location.hash.replace("#", "").toLowerCase();
      if (SCREENS.includes(hashScreen)) {
        navigateTo(hashScreen, { updateHash: false });
      }
    });

    window.addEventListener(
      "wheel",
      (e) => {
        if (activeScreen !== "home" || isTransitioning) return;
        const now = Date.now();
        if (now - wheelCooldown < 900) return;
        const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24;
        if (e.deltaY > 42 && atBottom) {
          wheelCooldown = now;
          navigateTo("projects");
        }
      },
      { passive: true }
    );

    window.addEventListener("keydown", (e) => {
      const tag = document.activeElement?.tagName;
      const isTyping = tag === "INPUT" || tag === "TEXTAREA";
      const modal = $("#dossier-modal");
      const arcadeModal = $("#arcade-modal");

      if (e.key === "Escape") {
        if (arcadeModal?.open) {
          closeArcadeModal();
          return;
        }
        if (modal?.open) {
          modal.close();
          return;
        }
        if (activeScreen !== "home" && !isTyping) {
          navigateTo("home");
        }
        return;
      }

      if (isTyping || modal?.open || arcadeModal?.open) return;

      if (e.key >= "1" && e.key <= "5") {
        navigateTo(SCREENS[Number(e.key) - 1]);
        return;
      }

      if (e.key.toLowerCase() === "m") {
        audioEngine.toggle();
        return;
      }

      if (activeScreen === "home") {
        const menuBtns = $$(".menu-btn");
        if (e.key === "ArrowDown" || e.key === "ArrowRight") {
          e.preventDefault();
          selectedMenuIndex = (selectedMenuIndex + 1) % menuBtns.length;
          updateMenuSelectionUI();
        } else if (e.key === "ArrowUp" || e.key === "ArrowLeft") {
          e.preventDefault();
          selectedMenuIndex = (selectedMenuIndex - 1 + menuBtns.length) % menuBtns.length;
          updateMenuSelectionUI();
        } else if (e.key === "Enter" && document.activeElement?.tagName !== "BUTTON") {
          const target = menuBtns[selectedMenuIndex]?.dataset.nav;
          if (target) navigateTo(target);
        }
      }
    });
  }

  /* ========================================================================
     CLOCK & OST BUTTON
     ======================================================================== */
  function setupClockAndOst() {
    const updateClock = () => {
      const now = new Date();
      const timeStr = now.toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
      const clockEl = $("#clock-text");
      if (clockEl) clockEl.textContent = `${DATA.profile.clockLabel || "LOCAL"} ${timeStr}`;
    };
    updateClock();
    setInterval(updateClock, 1000);

    $("#ost-toggle")?.addEventListener("click", () => audioEngine.toggle());
  }

  /* ========================================================================
     CUSTOM MONARCH SIGIL CURSOR
     ======================================================================== */
  function setupCursor() {
    const cursor = $("#cursor");
    if (!cursor) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine) and (min-width: 769px)").matches) return;

    window.addEventListener("mousemove", (e) => {
      cursor.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
      const interactive = e.target.closest("a, button, input, textarea, [role='tab'], .skill-chip-card, .gate-tab-btn");
      cursor.classList.toggle("is-link", Boolean(interactive));
    });

    document.addEventListener("mouseleave", () => {
      cursor.style.opacity = "0";
    });
    document.addEventListener("mouseenter", () => {
      cursor.style.opacity = "1";
    });
  }

  /* ========================================================================
     BACKGROUND MANA WISPS CANVAS
     ======================================================================== */
  function setupEmberCanvas() {
    const canvas = $("#bg-ember-canvas");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const colors = ["#22d3ee", "#8b5cf6", "#c084fc"];
    let wisps = [];

    function resize() {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }

    function createWisp(randomY = false) {
      return {
        x: Math.random() * canvas.width,
        y: randomY ? Math.random() * canvas.height : canvas.height + 16,
        r: 1 + Math.random() * 2.5,
        vy: 0.32 + Math.random() * 0.85,
        vx: (Math.random() - 0.5) * 0.32,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.3 + Math.random() * 0.65,
        color: colors[Math.floor(Math.random() * colors.length)],
      };
    }

    function init() {
      resize();
      const count = window.innerWidth < 768 ? 24 : 46;
      wisps = Array.from({ length: count }, () => createWisp(true));
    }

    function tick() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of wisps) {
        p.y -= p.vy;
        p.phase += 0.02;
        p.x += p.vx + Math.sin(p.phase) * 0.28;
        if (p.y < -18) Object.assign(p, createWisp(false));

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.shadowBlur = 12;
        ctx.shadowColor = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      if (!reduced) requestAnimationFrame(tick);
    }

    init();
    window.addEventListener("resize", init);
    tick();
  }

  /* ========================================================================
     PROJECTS SECTION + SLIDE CAROUSEL + DOSSIER MODAL + GITHUB SYNC
     ======================================================================== */
  function renderProjectSlideHTML(slide, index) {
    if (slide.kind === "blueprint") {
      const stats = (slide.stats || []).map((s) => `<span>${s}</span>`).join("");
      return `
        <div class="carousel-slide ${index === 0 ? "is-active" : ""}" data-slide-idx="${index}">
          <div class="blueprint-slide" style="--slide-accent:${slide.accent || "#22d3ee"}">
            <div class="blueprint-badge">${slide.badge || "SYSTEM BLUEPRINT"}</div>
            <h4 class="blueprint-title">${slide.title}</h4>
            <p class="blueprint-desc">${slide.description}</p>
            <div class="blueprint-stats">${stats}</div>
          </div>
        </div>
      `;
    }
    return `
      <div class="carousel-slide ${index === 0 ? "is-active" : ""}" data-slide-idx="${index}">
        <img src="${slide.image}" alt="${slide.caption || "Project preview"}" loading="lazy" />
      </div>
    `;
  }

  function renderProjects() {
    const filtersEl = $("#project-filters");
    const gridEl = $("#featured-projects-grid");
    if (!filtersEl || !gridEl) return;

    filtersEl.innerHTML = DATA.projects.filters
      .map(
        (f) => `
      <button class="filter-tab ${activeProjectFilter === f.id ? "is-active" : ""}" type="button" role="tab" aria-selected="${activeProjectFilter === f.id}" data-filter="${f.id}">
        <span>${f.label}</span>
      </button>`
      )
      .join("");

    const filtered =
      activeProjectFilter === "all"
        ? DATA.projects.featured
        : DATA.projects.featured.filter((p) => p.category === activeProjectFilter);

    gridEl.innerHTML = filtered
      .map((proj) => {
        const slides = proj.slides || [];
        const slidesHTML = slides.map((s, i) => renderProjectSlideHTML(s, i)).join("");
        const dotsHTML =
          slides.length > 1
            ? `<div class="carousel-dots">${slides
                .map(
                  (_, i) =>
                    `<button class="carousel-dot ${i === 0 ? "is-active" : ""}" type="button" aria-label="Slide ${i + 1}" data-slide-to="${i}"></button>`
                )
                .join("")}</div>`
            : "";

        const navControls =
          slides.length > 1
            ? `<div class="carousel-nav-controls">
                <button class="carousel-arrow-btn" type="button" aria-label="Previous slide" data-carousel-dir="-1">‹</button>
                ${dotsHTML}
                <button class="carousel-arrow-btn" type="button" aria-label="Next slide" data-carousel-dir="1">›</button>
              </div>`
            : "";

        const firstCaption = slides[0]?.caption || slides[0]?.title || proj.title;
        const playOverlay = proj.playableEmbedUrl
          ? `<button class="play-badge-overlay" type="button" data-play-game="${proj.id}">▶ PLAY ON SITE</button>`
          : "";

        let primaryCTA = `<button class="primary-slash-btn" type="button" data-open-dossier="${proj.id}">Inspect Build ↗</button>`;
        if (proj.playableEmbedUrl) {
          primaryCTA = `<button class="primary-slash-btn" type="button" data-play-game="${proj.id}">▶ Play Game</button>`;
        } else if (proj.liveUrl && proj.liveUrl !== "#") {
          primaryCTA = `<a class="primary-slash-btn" href="${proj.liveUrl}" target="_blank" rel="noopener noreferrer">Launch Live ↗</a>`;
        }

        return `
        <article class="project-card ${proj.flagship ? "project-card--flagship" : ""}" data-project-id="${proj.id}">
          <div class="project-media-box" data-current-slide="0" data-total-slides="${slides.length}">
            ${playOverlay}
            <div class="carousel-track">${slidesHTML}</div>
            <div class="carousel-caption-bar">
              <span class="carousel-caption-text">${firstCaption}</span>
              ${navControls}
            </div>
          </div>

          <div class="project-body">
            <div class="project-rank-badge"><span>${proj.rank}</span></div>
            <div class="project-title-row">
              ${monarchCrestSVG()}
              <h4 class="project-title">${proj.title}</h4>
            </div>
            <div class="project-tagline">${proj.tagline}</div>
            <p class="project-summary">${proj.summary}</p>
            <div class="tech-chips">
              ${proj.tech.map((t) => `<span class="tech-chip">${sparkleSVG()} ${t}</span>`).join("")}
            </div>
            <div class="project-actions">
              ${primaryCTA}
              <button class="ghost-slash-btn" type="button" data-open-dossier="${proj.id}">Unroll Dossier</button>
            </div>
          </div>
        </article>`;
      })
      .join("");
  }

  function openArcadeModal(title, url) {
    const arcadeModal = $("#arcade-modal");
    const iframe = $("#arcade-iframe");
    const loader = $("#arcade-loader");
    if (!arcadeModal || !iframe || !url) return;

    const dossierModal = $("#dossier-modal");
    if (dossierModal?.open) dossierModal.close();

    $("#arcade-game-title").textContent = title || "Arcade Game";
    const newTabLink = $("#arcade-newtab-link");
    if (newTabLink) newTabLink.href = url;

    loader?.classList.remove("is-hidden");
    iframe.onload = () => {
      loader?.classList.add("is-hidden");
      try {
        iframe.focus();
      } catch {
        /* ignore cross-origin focus restrictions */
      }
    };
    iframe.src = url;
    arcadeModal.showModal();
  }

  function closeArcadeModal() {
    const arcadeModal = $("#arcade-modal");
    const iframe = $("#arcade-iframe");
    const loader = $("#arcade-loader");
    if (iframe) iframe.src = "about:blank";
    loader?.classList.remove("is-hidden");
    if (arcadeModal?.open) arcadeModal.close();
  }

  function setupProjectsInteractions() {
    $("#project-filters")?.addEventListener("click", (e) => {
      const tab = e.target.closest("[data-filter]");
      if (!tab) return;
      activeProjectFilter = tab.dataset.filter;
      renderProjects();
    });

    document.addEventListener("click", (e) => {
      const playCardBtn = e.target.closest("[data-play-game]");
      if (playCardBtn) {
        const proj = DATA.projects.featured.find((p) => p.id === playCardBtn.dataset.playGame);
        if (proj?.playableEmbedUrl) {
          openArcadeModal(proj.title, proj.playableEmbedUrl);
        }
        return;
      }

      const playRepoBtn = e.target.closest("[data-play-url]");
      if (playRepoBtn) {
        openArcadeModal(playRepoBtn.dataset.playTitle || "Arcade Game", playRepoBtn.dataset.playUrl);
      }
    });

    $("#featured-projects-grid")?.addEventListener("click", (e) => {
      const dossierBtn = e.target.closest("[data-open-dossier]");
      if (dossierBtn) {
        openProjectModal(dossierBtn.dataset.openDossier);
        return;
      }

      const dirBtn = e.target.closest("[data-carousel-dir]");
      const dotBtn = e.target.closest("[data-slide-to]");
      if (!dirBtn && !dotBtn) return;

      const mediaBox = e.target.closest(".project-media-box");
      const projCard = e.target.closest("[data-project-id]");
      const proj = DATA.projects.featured.find((p) => p.id === projCard?.dataset.projectId);
      if (!mediaBox || !proj) return;

      const total = Number(mediaBox.dataset.totalSlides);
      let cur = Number(mediaBox.dataset.currentSlide);
      if (dirBtn) {
        cur = (cur + Number(dirBtn.dataset.carouselDir) + total) % total;
      } else {
        cur = Number(dotBtn.dataset.slideTo);
      }

      mediaBox.dataset.currentSlide = String(cur);
      $$(".carousel-slide", mediaBox).forEach((s, idx) => s.classList.toggle("is-active", idx === cur));
      $$(".carousel-dot", mediaBox).forEach((d, idx) => d.classList.toggle("is-active", idx === cur));
      const slideObj = proj.slides[cur];
      const capEl = $(".carousel-caption-text", mediaBox);
      if (capEl && slideObj) capEl.textContent = slideObj.caption || slideObj.title || proj.title;
    });
  }

  function openProjectModal(projectId) {
    const proj = DATA.projects.featured.find((p) => p.id === projectId);
    const modal = $("#dossier-modal");
    if (!proj || !modal) return;

    $("#modal-project-rank").textContent = proj.rank;
    $("#modal-project-title").textContent = proj.title;
    $("#modal-summary").textContent = proj.summary;
    $("#modal-highlights").innerHTML = proj.highlights.map((h) => `<li>${h}</li>`).join("");
    $("#modal-tech").innerHTML = proj.tech.map((t) => `<span class="tech-chip">${sparkleSVG()} ${t}</span>`).join("");

    const firstSlide = proj.slides[0];
    const mediaContainer = $("#modal-media");
    if (firstSlide?.image) {
      mediaContainer.innerHTML = `<img src="${firstSlide.image}" alt="${proj.title} preview" />`;
    } else if (firstSlide) {
      mediaContainer.innerHTML = renderProjectSlideHTML(firstSlide, 0);
    }

    const actions = [];
    if (proj.playableEmbedUrl) {
      actions.push(`<button class="primary-slash-btn" type="button" data-play-game="${proj.id}">▶ Play Game Now</button>`);
    }
    if (proj.liveUrl && proj.liveUrl !== "#") {
      const liveBtnClass = proj.playableEmbedUrl ? "ghost-slash-btn" : "primary-slash-btn";
      actions.push(`<a class="${liveBtnClass}" href="${proj.liveUrl}" target="_blank" rel="noopener noreferrer">Open Live Site ↗</a>`);
    }
    if (proj.repoUrl) {
      actions.push(`<a class="ghost-slash-btn" href="${proj.repoUrl}" target="_blank" rel="noopener noreferrer">Source Code ↗</a>`);
    }
    $("#modal-actions").innerHTML = actions.join("");

    modal.showModal();
  }

  function setupModal() {
    const modal = $("#dossier-modal");
    $("#modal-close-btn")?.addEventListener("click", () => modal?.close());
    modal?.addEventListener("click", (e) => {
      if (e.target === modal) modal.close();
    });

    const arcadeModal = $("#arcade-modal");
    $("#arcade-close-btn")?.addEventListener("click", closeArcadeModal);
    arcadeModal?.addEventListener("click", (e) => {
      if (e.target === arcadeModal) closeArcadeModal();
    });
    arcadeModal?.addEventListener("cancel", (e) => {
      e.preventDefault();
      closeArcadeModal();
    });

    $("#arcade-restart-btn")?.addEventListener("click", () => {
      const iframe = $("#arcade-iframe");
      const loader = $("#arcade-loader");
      if (!iframe || !iframe.src || iframe.src === "about:blank") return;
      const currentUrl = iframe.src;
      loader?.classList.remove("is-hidden");
      iframe.src = "about:blank";
      requestAnimationFrame(() => {
        iframe.src = currentUrl;
      });
    });

    $("#arcade-fullscreen-btn")?.addEventListener("click", () => {
      const stage = $("#arcade-stage");
      if (!stage) return;
      if (document.fullscreenElement) {
        document.exitFullscreen?.();
      } else {
        stage.requestFullscreen?.().catch(() => {
          showToast("Fullscreen blocked — use OPEN TAB ↗ for full window.");
        });
      }
    });
  }

  /* ========================================================================
     GITHUB REPOSITORY SYNC
     ======================================================================== */
  function getLanguageMeta(lang) {
    const map = {
      TypeScript: { color: "#22d3ee", badge: "TS" },
      JavaScript: { color: "#8b5cf6", badge: "JS" },
      Python: { color: "#38bdf8", badge: "PY" },
      HTML: { color: "#c084fc", badge: "UI" },
      CSS: { color: "#a855f7", badge: "FX" },
      Java: { color: "#60a5fa", badge: "JV" },
      "C++": { color: "#22d3ee", badge: "C++" },
    };
    return map[lang] || { color: "#22d3ee", badge: "◈" };
  }

  function renderReposList(repos, statusText) {
    const grid = $("#github-repos-grid");
    const status = $("#github-status-line");
    if (status) status.textContent = statusText;
    if (!grid) return;

    const knownDescriptions = {
      "COLLEGE-BUDDY": "Full-stack student campus companion deployed live on Vercel.",
      "SHIWANT-GOYAL": "Personal developer portfolio showcase deployed live on Vercel.",
      portfolionew: "Portfolio iteration and web design workspace.",
    };

    grid.innerHTML = repos
      .map((repo) => {
        const meta = getLanguageMeta(repo.language);
        const desc = (repo.description || "").trim() || knownDescriptions[repo.name] || "Public repository archived on GitHub.";
        const liveBtn = repo.homepage
          ? `<a class="repo-link repo-link--live" href="${repo.homepage}" target="_blank" rel="noopener noreferrer">LIVE SITE ↗</a>`
          : "";
        const playBtn =
          repo.name.toUpperCase() === "TURBO-LANE-3" && repo.homepage
            ? `<button class="repo-link repo-link--live" type="button" data-play-url="${repo.homepage}" data-play-title="${repo.name}">▶ PLAY</button>`
            : "";
        return `
        <article class="repo-card" style="--repo-accent:${meta.color}">
          <div class="repo-top">
            <span class="repo-lang">
              <span class="repo-kanji">${meta.badge}</span>
              <span>${repo.language || "Web"}</span>
            </span>
            <span>★ ${repo.stargazers_count ?? 0}</span>
          </div>
          <h4 class="repo-title">${repo.name}</h4>
          <p class="repo-desc">${desc}</p>
          <div class="repo-links-row">
            ${playBtn}
            <a class="repo-link" href="${repo.html_url}" target="_blank" rel="noopener noreferrer">VIEW REPO ↗</a>
            ${liveBtn}
          </div>
        </article>`;
      })
      .join("");
  }

  async function syncGitHubRepos(username) {
    const clean = (username || "").trim().replace(/^@/, "");
    if (!clean) {
      renderReposList(
        DATA.projects.fallbackRepos,
        "Showing starter quest logs (college-buddy, turbo-lane-3). Enter your GitHub username or set profile.githubUsername in js/data.js to sync live."
      );
      return;
    }

    const status = $("#github-status-line");
    if (status) status.textContent = `Syncing public repositories for @${clean}...`;

    try {
      const res = await fetch(`https://api.github.com/users/${encodeURIComponent(clean)}/repos?per_page=100&sort=updated`);
      if (!res.ok) throw new Error(`GitHub HTTP ${res.status}`);
      const all = await res.json();
      const filtered = all.filter((r) => !r.fork).slice(0, 9);
      if (!filtered.length) {
        renderReposList(DATA.projects.fallbackRepos, `No public non-fork repositories found for @${clean}; showing featured starters.`);
        return;
      }
      renderReposList(filtered, `Live synced ${filtered.length} public repositories from github.com/${clean}.`);
    } catch (err) {
      renderReposList(
        DATA.projects.fallbackRepos,
        `Could not reach GitHub API (${err.message}). Showing local starter logs.`
      );
    }
  }

  function setupGitHubSync() {
    const input = $("#github-handle-input");
    if (input && DATA.profile.githubUsername) {
      input.value = DATA.profile.githubUsername;
    }
    syncGitHubRepos(DATA.profile.githubUsername);

    $("#github-sync-form")?.addEventListener("submit", (e) => {
      e.preventDefault();
      syncGitHubRepos(input?.value || "");
    });
  }

  /* ========================================================================
     SKILLS TELEMETRY DECK + TURBO-LANE MINI (3-LANE NEON DODGE)
     ======================================================================== */
  let activeSkillGate = "all";
  let skillSearchQuery = "";

  const TELEMETRY_ACCENTS = {
    technical: "#10b981",
    "ai-modern-tech": "#06b6d4",
    "software-tools": "#f59e0b",
    "web-dev-skills": "#34d399",
    "creative-other": "#fbbf24",
    "soft-skills": "#2dd4bf",
  };

  function flattenSkills() {
    const list = [];
    DATA.skills.scrolls.forEach((scroll, sIdx) => {
      const themeAccent = TELEMETRY_ACCENTS[scroll.id] || "#10b981";
      scroll.items.forEach((item) => {
        list.push({
          ...item,
          scrollId: scroll.id,
          scrollNumeral: scroll.scrollNumeral,
          scrollIndex: sIdx,
          scrollTitle: scroll.title,
          scrollKanji: scroll.kanji,
          stage: scroll.stage,
          accent: themeAccent,
        });
      });
    });
    return list;
  }

  const allSkills = flattenSkills();

  function updateReadout(skill) {
    if (!skill) return;
    $("#readout-rank").textContent = skill.rank;
    $("#readout-name").textContent = skill.name;
    $("#readout-element").textContent = `${skill.scrollTitle.toUpperCase()} · ${skill.chakra}%`;
    $("#readout-desc").textContent = skill.description;
    $("#readout-projects").innerHTML = (skill.usedIn || []).map((u) => `<span>${u}</span>`).join("");

    $$(".skill-chip-card").forEach((c) => {
      c.classList.toggle("is-selected", c.dataset.skillId === skill.id);
    });
  }

  function renderSkillScrolls() {
    const tabsEl = $("#skills-gate-tabs");
    const container = $("#skill-scrolls-container");
    const countEl = $("#skills-visible-count");
    if (!container) return;

    if (tabsEl) {
      const allTab = `<button class="gate-tab-btn ${activeSkillGate === "all" ? "is-active" : ""}" type="button" role="tab" aria-selected="${activeSkillGate === "all"}" data-skill-gate="all">ALL (${allSkills.length})</button>`;
      const gateTabs = DATA.skills.scrolls
        .map((g) => {
          const accent = TELEMETRY_ACCENTS[g.id] || "#10b981";
          const shortTitle = g.title.replace(" Skills", "").replace(" (Soft Skills)", "");
          return `<button class="gate-tab-btn ${activeSkillGate === g.id ? "is-active" : ""}" type="button" role="tab" aria-selected="${activeSkillGate === g.id}" data-skill-gate="${g.id}" style="--gate-accent:${accent}">${shortTitle}</button>`;
        })
        .join("");
      tabsEl.innerHTML = allTab + gateTabs;
    }

    const q = skillSearchQuery.trim().toLowerCase();
    const visibleSkills = allSkills.filter((s) => {
      const matchGate = activeSkillGate === "all" || s.scrollId === activeSkillGate;
      const matchQuery =
        !q ||
        s.name.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.scrollTitle.toLowerCase().includes(q);
      return matchGate && matchQuery;
    });

    if (countEl) {
      countEl.textContent = `${visibleSkills.length} / ${allSkills.length}`;
    }

    if (!visibleSkills.length) {
      container.innerHTML = `<div class="skills-empty-state">No skills found for "<strong>${skillSearchQuery}</strong>". Try another keyword or switch to ALL.</div>`;
      return;
    }

    container.innerHTML = visibleSkills
      .map(
        (skill) => `
        <button class="skill-chip-card" type="button" data-skill-id="${skill.id}" style="--chip-accent:${skill.accent}">
          <div class="chip-top-row">
            <span class="chip-gate-tag">${skill.scrollTitle.replace(" Skills", "").replace(" (Soft Skills)", "")}</span>
            <span class="chip-rank-tag">${skill.rank} · ${skill.chakra}%</span>
          </div>
          <div class="chip-title">${skill.name}</div>
          <div class="chip-bar"><span style="width:${skill.chakra}%"></span></div>
          <div class="chip-desc">${skill.description}</div>
        </button>`
      )
      .join("");

    const currentSelected = $(".skill-chip-card.is-selected")?.dataset.skillId;
    const targetSkill = allSkills.find((s) => s.id === currentSelected) || visibleSkills[0] || allSkills[0];
    updateReadout(targetSkill);
  }

  const skillWorld = (() => {
    const canvas = $("#monarch-canvas");
    if (!canvas) return { pause: () => {}, resume: () => {}, focusSkill: () => {} };
    const ctx = canvas.getContext("2d");

    const W = canvas.width;
    const H = canvas.height;
    const lanes = [W * 0.25, W * 0.5, W * 0.75];

    let rafId = null;
    let running = false;
    let autoMode = false;
    let score = 0;
    let speedMult = 1.0;
    let nitroTimer = 0;
    let roadOffset = 0;
    let spawnTimer = 0;
    let orbCursor = 0;
    let crashFlash = 0;
    let collectedSet = new Set();
    let entities = [];
    let sparks = [];

    const car = {
      lane: 1,
      x: lanes[1],
      y: H - 52,
      w: 36,
      h: 54,
    };

    function syncHud() {
      const orbsEl = $("#game-scrolls-count");
      const xpEl = $("#game-xp");
      const stageEl = $("#game-stage");
      if (orbsEl) orbsEl.textContent = `${collectedSet.size} / ${allSkills.length}`;
      if (xpEl) xpEl.textContent = String(Math.floor(score)).padStart(5, "0");
      if (stageEl) stageEl.textContent = `${speedMult.toFixed(1)}X`;
    }

    function spawnSparks(x, y, color) {
      for (let i = 0; i < 12; i += 1) {
        sparks.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 5,
          vy: (Math.random() - 0.5) * 5,
          life: 24 + Math.random() * 12,
          color,
        });
      }
    }

    function shiftLane(delta) {
      if (!running || autoMode) return;
      const next = Math.max(0, Math.min(2, car.lane + delta));
      if (next !== car.lane) {
        car.lane = next;
        audioEngine.playSlash();
      }
    }

    function triggerNitro() {
      if (!running || autoMode || nitroTimer > 0) return;
      nitroTimer = 36;
      score += 75;
      audioEngine.playChime();
      spawnSparks(car.x, car.y + car.h / 2, "#f59e0b");
      syncHud();
    }

    function spawnWave() {
      const orbLane = Math.floor(Math.random() * 3);
      const skill = allSkills[orbCursor % allSkills.length];
      orbCursor += 1;

      entities.push({
        kind: "orb",
        lane: orbLane,
        x: lanes[orbLane],
        y: -26,
        r: 15,
        skill,
      });

      const hazardLanes = [0, 1, 2].filter((l) => l !== orbLane);
      const hazardLane = hazardLanes[Math.floor(Math.random() * hazardLanes.length)];
      entities.push({
        kind: "hazard",
        lane: hazardLane,
        x: lanes[hazardLane],
        y: -70,
        w: 34,
        h: 52,
      });
    }

    function reset() {
      car.lane = 1;
      car.x = lanes[1];
      score = 0;
      speedMult = 1.0;
      nitroTimer = 0;
      crashFlash = 0;
      spawnTimer = 0;
      collectedSet.clear();
      entities = [];
      sparks = [];
      spawnWave();
      syncHud();
      updateReadout(allSkills[0]);
    }

    function focusSkill(skillId) {
      const skill = allSkills.find((s) => s.id === skillId);
      if (!skill) return;
      if (!collectedSet.has(skill.id)) {
        collectedSet.add(skill.id);
        score += 250;
      }
      audioEngine.playChime();
      spawnSparks(car.x, car.y, skill.accent);
      updateReadout(skill);
      syncHud();
    }

    function step() {
      if (autoMode) {
        const threat = entities.find(
          (e) => e.kind === "hazard" && e.lane === car.lane && e.y > car.y - 125 && e.y < car.y + 30
        );
        const orb = entities.find((e) => e.kind === "orb" && e.y > 20 && e.y < car.y + 20);
        if (threat) {
          const safe = [0, 1, 2].find(
            (l) =>
              l !== car.lane &&
              !entities.some((e) => e.kind === "hazard" && e.lane === l && e.y > car.y - 140 && e.y < car.y + 40)
          );
          if (safe !== undefined) car.lane = safe;
        } else if (orb) {
          car.lane = orb.lane;
        }
      }

      const targetX = lanes[car.lane];
      car.x += (targetX - car.x) * 0.28;

      if (nitroTimer > 0) nitroTimer -= 1;
      if (crashFlash > 0) crashFlash -= 1;

      speedMult = Math.min(2.6, 1.0 + collectedSet.size * 0.03 + score / 4500);
      const fallSpeed = (nitroTimer > 0 ? 7.6 : 4.2) * speedMult;
      roadOffset = (roadOffset + fallSpeed * 2.2) % 36;
      score += 0.18 * speedMult;

      spawnTimer -= 1;
      if (spawnTimer <= 0) {
        spawnWave();
        spawnTimer = Math.max(28, Math.round(52 / Math.sqrt(speedMult)));
      }

      const nextEntities = [];
      for (const ent of entities) {
        ent.y += fallSpeed;

        if (ent.kind === "orb") {
          const hitOrb =
            Math.abs(ent.x - car.x) < 28 &&
            Math.abs(ent.y - (car.y + car.h / 2)) < 34;
          if (hitOrb) {
            if (!collectedSet.has(ent.skill.id)) {
              collectedSet.add(ent.skill.id);
              score += 250;
            } else {
              score += 50;
            }
            audioEngine.playChime();
            spawnSparks(ent.x, ent.y, ent.skill.accent);
            updateReadout(ent.skill);
            continue;
          }
        } else {
          const hitHazard =
            Math.abs(ent.x - car.x) < 30 &&
            Math.abs(ent.y - car.y) < 46;
          if (hitHazard) {
            if (nitroTimer > 0) {
              score += 120;
              spawnSparks(ent.x, ent.y, "#f59e0b");
              continue;
            }
            score = Math.max(0, score - 150);
            crashFlash = 14;
            audioEngine.playSlash();
            spawnSparks(car.x, car.y, "#ef4444");
            continue;
          }
        }

        if (ent.y < H + 60) nextEntities.push(ent);
      }
      entities = nextEntities;

      sparks = sparks.filter((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= 1;
        return p.life > 0;
      });

      syncHud();
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);

      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, "#050b12");
      bgGrad.addColorStop(1, "#0a1622");
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      const roadLeft = W * 0.14;
      const roadW = W * 0.72;
      ctx.fillStyle = "rgba(8, 15, 25, 0.94)";
      ctx.fillRect(roadLeft, 0, roadW, H);

      // Emerald neon highway guardrails
      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(roadLeft, 0);
      ctx.lineTo(roadLeft, H);
      ctx.moveTo(roadLeft + roadW, 0);
      ctx.lineTo(roadLeft + roadW, H);
      ctx.stroke();

      // Dashed telemetry lane markers
      ctx.save();
      ctx.strokeStyle = "rgba(16, 185, 129, 0.34)";
      ctx.setLineDash([16, 20]);
      ctx.lineDashOffset = -roadOffset;
      ctx.lineWidth = 1.6;
      [W * 0.375, W * 0.625].forEach((lx) => {
        ctx.beginPath();
        ctx.moveTo(lx, 0);
        ctx.lineTo(lx, H);
        ctx.stroke();
      });
      ctx.restore();

      for (const ent of entities) {
        if (ent.kind === "orb") {
          ctx.save();
          ctx.fillStyle = "rgba(16, 185, 129, 0.18)";
          ctx.strokeStyle = ent.skill.accent || "#10b981";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(ent.x, ent.y, ent.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "#ecfdf5";
          ctx.font = "700 8px 'Chakra Petch', sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(ent.skill.short.slice(0, 6), ent.x, ent.y);
          ctx.restore();
        } else {
          ctx.save();
          ctx.fillStyle = "#1f1408";
          ctx.strokeStyle = "#f59e0b";
          ctx.lineWidth = 2;
          ctx.fillRect(ent.x - ent.w / 2, ent.y - ent.h / 2, ent.w, ent.h);
          ctx.strokeRect(ent.x - ent.w / 2, ent.y - ent.h / 2, ent.w, ent.h);
          ctx.fillStyle = "#f59e0b";
          ctx.fillRect(ent.x - 10, ent.y - ent.h / 2 + 5, 20, 8);
          ctx.restore();
        }
      }

      // Player Carbon-Emerald Turbo Car
      ctx.save();
      ctx.translate(car.x, car.y);
      if (nitroTimer > 0) {
        ctx.fillStyle = "rgba(245, 158, 11, 0.65)";
        ctx.beginPath();
        ctx.moveTo(-10, car.h / 2);
        ctx.lineTo(0, car.h / 2 + 24);
        ctx.lineTo(10, car.h / 2);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = crashFlash > 0 ? "#ef4444" : "#071a1c";
      ctx.strokeStyle = "#10b981";
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -car.h / 2);
      ctx.lineTo(car.w / 2, -car.h / 4);
      ctx.lineTo(car.w / 2, car.h / 2);
      ctx.lineTo(-car.w / 2, car.h / 2);
      ctx.lineTo(-car.w / 2, -car.h / 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#34d399";
      ctx.fillRect(-10, -8, 20, 9);
      ctx.restore();

      for (const p of sparks) {
        ctx.fillStyle = p.color;
        ctx.globalAlpha = Math.max(0, p.life / 34);
        ctx.fillRect(p.x, p.y, 4, 4);
        ctx.globalAlpha = 1;
      }
    }

    function loop() {
      if (!running) return;
      step();
      draw();
      rafId = requestAnimationFrame(loop);
    }

    $("#ctrl-left")?.addEventListener("click", () => shiftLane(-1));
    $("#ctrl-right")?.addEventListener("click", () => shiftLane(1));
    $("#ctrl-jump")?.addEventListener("click", triggerNitro);

    window.addEventListener("keydown", (e) => {
      if (activeScreen !== "skills") return;
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") {
        e.preventDefault();
        shiftLane(-1);
      } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") {
        e.preventDefault();
        shiftLane(1);
      } else if (e.key === " " || e.key === "ArrowUp" || e.key.toLowerCase() === "w") {
        e.preventDefault();
        triggerNitro();
      }
    });

    $("#game-auto-btn")?.addEventListener("click", (e) => {
      autoMode = !autoMode;
      e.currentTarget.classList.toggle("is-active", autoMode);
      e.currentTarget.setAttribute("aria-pressed", String(autoMode));
      e.currentTarget.textContent = autoMode ? "MANUAL" : "AUTO-PILOT";
    });

    $("#game-reset-btn")?.addEventListener("click", reset);

    $("#skills-gate-tabs")?.addEventListener("click", (e) => {
      const tab = e.target.closest("[data-skill-gate]");
      if (!tab) return;
      activeSkillGate = tab.dataset.skillGate;
      renderSkillScrolls();
    });

    $("#skills-search-input")?.addEventListener("input", (e) => {
      skillSearchQuery = e.target.value || "";
      renderSkillScrolls();
    });

    $("#skill-scrolls-container")?.addEventListener("click", (e) => {
      const card = e.target.closest("[data-skill-id]");
      if (card) focusSkill(card.dataset.skillId);
    });

    reset();
    draw();

    return {
      pause() {
        running = false;
        cancelAnimationFrame(rafId);
      },
      resume() {
        if (running) return;
        running = true;
        loop();
      },
      focusSkill,
    };
  })();

  /* ========================================================================
     ABOUT & CONTACT HYDRATION
     ======================================================================== */
  function renderAbout() {
    $("#about-quote").textContent = `"${DATA.about.quote}"`;
    $("#about-bio").innerHTML = DATA.about.bio.map((p) => `<p>${p}</p>`).join("");
    $("#about-attributes").innerHTML = DATA.about.attributes
      .map(
        (attr) => `
      <div class="attribute-row">
        <dt>${attr.label}</dt>
        <dd>${attr.value}</dd>
      </div>`
      )
      .join("");

    const accentColor = {
      cyan: "#22d3ee",
      violet: "#8b5cf6",
      blue: "#38bdf8",
      orchid: "#c084fc",
    };

    $("#about-pillars").innerHTML = DATA.about.pillars
      .map(
        (p) => `
      <article class="pillar-card" style="--pillar-accent:${accentColor[p.accent] || "#22d3ee"}">
        <div class="pillar-top">
          <span class="pillar-code">${p.code}</span>
          ${pillarSVG(p.icon)}
        </div>
        <h4 class="pillar-title">${p.title}</h4>
        <p class="pillar-desc">${p.description}</p>
      </article>`
      )
      .join("");

    $("#download-cv-btn")?.addEventListener("click", () => {
      if (DATA.profile.cvUrl) {
        window.open(DATA.profile.cvUrl, "_blank", "noopener,noreferrer");
      } else {
        showToast("Set profile.cvUrl in js/data.js to link your PDF resume!");
      }
    });
  }

  function bindCopyAction(btnEl, getValue, fallbackLabel) {
    btnEl?.addEventListener("click", async () => {
      const val = getValue();
      if (!val) return;
      try {
        await navigator.clipboard.writeText(val);
        btnEl.textContent = "Copied ✓";
        setTimeout(() => {
          btnEl.textContent = "Copy";
        }, 1800);
        showToast(`Copied ${val}`);
      } catch {
        showToast(`${fallbackLabel}: ${val}`);
      }
    });
  }

  function renderContact() {
    const emailBox = $("#email-copy-box");
    if (DATA.profile.email) {
      $("#contact-email-display").textContent = DATA.profile.email;
    } else if (emailBox) {
      emailBox.style.display = "none";
    }

    const phoneBox = $("#phone-copy-box");
    const phoneEl = $("#contact-phone-display");
    if (DATA.profile.phone && phoneEl) {
      phoneEl.textContent = DATA.profile.phone;
      phoneEl.href = `tel:${DATA.profile.phone.replace(/\s+/g, "")}`;
    } else if (phoneBox) {
      phoneBox.style.display = "none";
    }

    const renderGroup = (group) =>
      DATA.profile.socials
        .filter((s) => s.group === group)
        .map(
          (s) => `
        <a class="channel-link" href="${s.url}" target="_blank" rel="noopener noreferrer">
          <span class="channel-link-left">
            ${channelSVG(s.icon)}
            <span>
              <div class="channel-name">${s.name}</div>
              <div class="channel-handle">${s.handle}</div>
            </span>
          </span>
          <span aria-hidden="true">↗</span>
        </a>`
        )
        .join("");

    $("#channels-engineering").innerHTML = renderGroup("engineering");
    $("#channels-broadcast").innerHTML = renderGroup("broadcast");

    bindCopyAction($("#copy-email-btn"), () => DATA.profile.email, "Email");
    bindCopyAction($("#copy-phone-btn"), () => DATA.profile.phone, "Phone");

    let cachedWeb3FormsKey = (DATA.profile.web3formsKey || "").trim();

    async function getWeb3FormsKey() {
      if (cachedWeb3FormsKey) return cachedWeb3FormsKey;

      const configRes = await fetch("/api/contact", {
        method: "GET",
        headers: { Accept: "application/json" },
      });
      const rawConfig = await configRes.text();
      let configData = {};
      try {
        configData = rawConfig ? JSON.parse(rawConfig) : {};
      } catch {
        throw new Error(`Mail config endpoint returned HTTP ${configRes.status}`);
      }

      const key = typeof configData.accessKey === "string" ? configData.accessKey.trim() : "";
      if (!configRes.ok || !configData.success || !key) {
        throw new Error(configData.message || `Unable to load mail config (HTTP ${configRes.status})`);
      }

      cachedWeb3FormsKey = key;
      return cachedWeb3FormsKey;
    }

    $("#contact-form")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const nameInput = $("#msg-name");
      const emailInput = $("#msg-email");
      const bodyInput = $("#msg-body");
      const submitBtn = e.target.querySelector('button[type="submit"]');
      const feedback = $("#form-feedback");

      const name = nameInput.value.trim();
      const email = emailInput.value.trim();
      const body = bodyInput.value.trim();

      if (!name || !email || !body) {
        feedback.textContent = "Please fill in your name, email, and message.";
        return;
      }

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        feedback.textContent = "Please enter a valid email address.";
        return;
      }

      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = "SENDING DISPATCH...";
      }
      feedback.textContent = "Transmitting message to command inbox...";

      try {
        const accessKey = await getWeb3FormsKey();

        // Web3Forms rejects server-side Vercel IPs with 403; submit directly from browser.
        const res = await fetch("https://api.web3forms.com/submit", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            access_key: accessKey,
            subject: `New Portfolio Dispatch from ${name}`,
            from_name: "Shiwant Goyal Portfolio",
            replyto: email,
            name,
            email,
            message: body,
          }),
        });

        const rawText = await res.text();
        let result = {};
        try {
          result = rawText ? JSON.parse(rawText) : {};
        } catch {
          throw new Error(`Endpoint returned HTTP ${res.status} (backend API unavailable)`);
        }

        if (res.ok && result.success) {
          feedback.textContent = "";
          const strongName = document.createElement("strong");
          strongName.textContent = name;
          feedback.append(
            "Dispatch sent successfully! Thank you, ",
            strongName,
            " — I will reply to your email soon."
          );
          showToast("System dispatch delivered!");
          e.target.reset();
        } else {
          throw new Error(result.message || `Submission failed (HTTP ${res.status})`);
        }
      } catch (err) {
        const subject = encodeURIComponent(`Portfolio Inquiry from ${name}`);
        const mailBody = encodeURIComponent(`${body}\n\n— ${name} (${email})`);
        const mailtoHref = `mailto:${DATA.profile.email}?subject=${subject}&body=${mailBody}`;
        feedback.textContent = "";
        const mailLink = document.createElement("a");
        mailLink.href = mailtoHref;
        mailLink.style.color = "#22d3ee";
        mailLink.style.textDecoration = "underline";
        mailLink.textContent = "Click here to send via email app ↗";
        feedback.append(`Could not send automatically (${err.message}). `, mailLink, ".");
        showToast("Dispatch fallback ready");
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = "SEND DISPATCH";
        }
      }
    });
  }

  /* ========================================================================
     BOOT SEQUENCE
     ======================================================================== */
  function init() {
    hydrateProfile();
    renderProjects();
    setupProjectsInteractions();
    setupModal();
    setupGitHubSync();
    renderSkillScrolls();
    renderAbout();
    renderContact();
    setupNavigation();
    setupClockAndOst();
    setupCursor();
    setupEmberCanvas();

    const initialHash = window.location.hash.replace("#", "").toLowerCase();
    applyActiveScreen(SCREENS.includes(initialHash) ? initialHash : "home");
  }

  init();
})();