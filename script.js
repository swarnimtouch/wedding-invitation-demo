/* ==========================================================================
   Blush Pink Photo Booth Wedding Invitation — Script
   Handles envelope opening, photo strip trigger, romantic audio, live
   countdown, scroll reveals, ICS calendar export, multilingual toggle & RSVP
   ========================================================================== */

(() => {
  "use strict";

  // Ensure page always starts from the very top across reloads & bfcache restores
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }
  window.scrollTo(0, 0);

  window.addEventListener("pageshow", () => {
    if (!document.body.classList.contains("is-open")) {
      window.scrollTo(0, 0);
    }
  });

  // Prevent fallback-font flash (FOUT) on opening card with safe 650ms ceiling
  function markFontsReady() {
    document.documentElement.classList.remove("fonts-loading");
  }

  if (document.fonts && document.fonts.ready) {
    Promise.race([
      Promise.allSettled([
        document.fonts.ready,
        document.fonts.load('italic 400 1em "Playfair Display"'),
        document.fonts.load('400 1em "Cormorant Garamond"')
      ]),
      new Promise((resolve) => window.setTimeout(resolve, 650))
    ]).then(markFontsReady);
  } else {
    markFontsReady();
  }

  // Target Wedding Date: December 20, 2026 at 16:00 IST (Shubh Vivah, Ahmedabad)
  const WEDDING_DATE = new Date("2026-12-20T16:00:00+05:30");

  // DOM Elements
  const body = document.body;
  const envelopeOverlay = document.getElementById("envelopeOverlay");
  const waxSealBtn = document.getElementById("waxSealBtn");
  const musicToggleBtn = document.getElementById("musicToggleBtn");
  const bgAudio = document.getElementById("bgAudio");
  const addToCalendarBtn = document.getElementById("addToCalendarBtn");

  // Countdown elements
  const cdDays = document.getElementById("cdDays");
  const cdHours = document.getElementById("cdHours");
  const cdMinutes = document.getElementById("cdMinutes");
  const cdSeconds = document.getElementById("cdSeconds");

  // Language switcher elements
  const langBtn = document.getElementById("langBtn");
  const langMenu = document.getElementById("langMenu");
  const langCode = document.getElementById("langCode");

  // RSVP elements
  const rsvpForm = document.getElementById("rsvpForm");
  const attendanceSelect = document.getElementById("attendance");
  const guestCountSelect = document.getElementById("guestCount");
  const customGuestWrap = document.getElementById("customGuestWrap");
  const customGuestCountInput = document.getElementById("customGuestCount");
  const guestCountDecBtn = document.getElementById("guestCountDec");
  const guestCountIncBtn = document.getElementById("guestCountInc");
  const rsvpSuccess = document.getElementById("rsvpSuccess");
  const rsvpSummaryText = document.getElementById("rsvpSummaryText");

  /* ========================================================================
     1. AMBIENT WEDDING AUDIO ENGINE
        Plays audio/bgmusic.mp3 continuously in a loop after the initial tap
        on the wax seal, with safe cross-browser/iOS playback handling and
        a Web Audio fallback if no file source is available.
     ======================================================================== */

  let isMusicPlaying = false;
  let userPausedMusic = false;
  let audioCtx = null;
  let synthInterval = null;
  let masterGain = null;
  let delayedMusicTimer = null;

  const hasCustomAudioSource = () => {
    const source = bgAudio.querySelector("source");
    return Boolean(bgAudio.currentSrc || bgAudio.getAttribute("src") || (source && source.getAttribute("src")));
  };

  function syncMusicButton(playing) {
    isMusicPlaying = playing;
    musicToggleBtn.classList.toggle("is-playing", playing);
    musicToggleBtn.setAttribute("aria-pressed", String(playing));
  }

  // Gentle fallback chord progression (Fmaj7 -> Dm7 -> Bbmaj7 -> C9)
  const melodyNotes = [
    349.23, 440.0, 523.25, 659.25, 523.25, 440.0,
    293.66, 349.23, 440.0, 523.25, 440.0, 349.23,
    233.08, 293.66, 349.23, 440.0, 349.23, 293.66,
    261.63, 329.63, 392.0, 523.25, 392.0, 329.63
  ];
  let noteIndex = 0;

  function playSoftNote(freq) {
    if (!audioCtx || !masterGain) return;
    const now = audioCtx.currentTime;

    const osc = audioCtx.createOscillator();
    const oscHarmonic = audioCtx.createOscillator();
    const noteGain = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);

    oscHarmonic.type = "triangle";
    oscHarmonic.frequency.setValueAtTime(freq * 2, now);

    const harmonicGain = audioCtx.createGain();
    harmonicGain.gain.setValueAtTime(0.08, now);

    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.exponentialRampToValueAtTime(0.18, now + 0.08);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 2.2);

    osc.connect(noteGain);
    oscHarmonic.connect(harmonicGain);
    harmonicGain.connect(noteGain);
    noteGain.connect(masterGain);

    osc.start(now);
    oscHarmonic.start(now);
    osc.stop(now + 2.3);
    oscHarmonic.stop(now + 2.3);
  }

  function startFallbackSynth() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) return;

    if (!audioCtx) {
      audioCtx = new AudioContextClass();
      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(0.32, audioCtx.currentTime);
      masterGain.connect(audioCtx.destination);
    }

    if (audioCtx.state === "suspended") {
      audioCtx.resume();
    }

    if (synthInterval) {
      clearInterval(synthInterval);
    }

    playSoftNote(melodyNotes[noteIndex % melodyNotes.length]);
    noteIndex += 1;

    synthInterval = window.setInterval(() => {
      playSoftNote(melodyNotes[noteIndex % melodyNotes.length]);
      noteIndex += 1;
    }, 850);

    syncMusicButton(true);
  }

  function unlockAudio() {
    if (hasCustomAudioSource()) {
      bgAudio.muted = true;
      const unlockPromise = bgAudio.play();
      if (unlockPromise && typeof unlockPromise.then === "function") {
        unlockPromise
          .then(() => {
            if (delayedMusicTimer !== null && !isMusicPlaying) {
              bgAudio.pause();
              bgAudio.currentTime = 0;
              bgAudio.muted = false;
            }
          })
          .catch(() => {
            bgAudio.muted = false;
          });
      } else {
        bgAudio.pause();
        bgAudio.currentTime = 0;
        bgAudio.muted = false;
      }
      return;
    }

    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass && !audioCtx) {
      audioCtx = new AudioContextClass();
      masterGain = audioCtx.createGain();
      masterGain.gain.setValueAtTime(0.32, audioCtx.currentTime);
      masterGain.connect(audioCtx.destination);
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
    }
  }

  function startMusic() {
    userPausedMusic = false;

    if (hasCustomAudioSource()) {
      bgAudio.muted = false;
      bgAudio.loop = true;
      try {
        bgAudio.volume = 0.55;
      } catch (_) {
        // Volume is hardware-controlled on iOS Safari
      }
      const playPromise = bgAudio.play();

      if (playPromise && typeof playPromise.then === "function") {
        playPromise
          .then(() => {
            syncMusicButton(true);
          })
          .catch(() => {
            syncMusicButton(false);
          });
      } else {
        syncMusicButton(!bgAudio.paused);
      }
      return;
    }

    if (isMusicPlaying) return;
    startFallbackSynth();
  }

  function stopMusic() {
    userPausedMusic = true;

    if (hasCustomAudioSource()) {
      bgAudio.pause();
      syncMusicButton(false);
    } else {
      if (synthInterval) {
        clearInterval(synthInterval);
        synthInterval = null;
      }
      if (audioCtx && audioCtx.state === "running") {
        audioCtx.suspend();
      }
      syncMusicButton(false);
    }
  }

  // Keep button state synced with OS media controls & ensure continuous loop
  bgAudio.addEventListener("play", () => {
    if (!bgAudio.muted) syncMusicButton(true);
  });
  bgAudio.addEventListener("pause", () => {
    if (!bgAudio.muted) syncMusicButton(false);
  });
  bgAudio.addEventListener("ended", () => {
    if (!userPausedMusic) {
      bgAudio.currentTime = 0;
      bgAudio.play().catch(() => {});
    }
  });

  // Resume smoothly if mobile browser suspended playback transiently while open
  document.addEventListener("visibilitychange", () => {
    if (
      !document.hidden &&
      body.classList.contains("is-open") &&
      !userPausedMusic &&
      hasCustomAudioSource() &&
      bgAudio.paused
    ) {
      bgAudio.play().catch(() => {});
    }
  });

  musicToggleBtn.addEventListener("click", () => {
    if (delayedMusicTimer) {
      window.clearTimeout(delayedMusicTimer);
      delayedMusicTimer = null;
    }
    if (isMusicPlaying) {
      stopMusic();
    } else {
      startMusic();
    }
  });

  /* ========================================================================
     2. ENVELOPE OPENING SEQUENCE
     ======================================================================== */

  function openInvitation() {
    if (envelopeOverlay.classList.contains("is-opening")) return;

    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: "instant" });
    envelopeOverlay.classList.add("is-opening");
    body.classList.remove("locked");
    body.classList.add("is-open");
    document.documentElement.scrollTop = 0;
    window.scrollTo({ top: 0, behavior: "instant" });

    // Unlock audio on user gesture, then start music once envelope opens & inside page reveals
    unlockAudio();
    delayedMusicTimer = window.setTimeout(() => {
      delayedMusicTimer = null;
      if (!userPausedMusic) {
        startMusic();
      }
    }, 1550);

    // Remove overlay from accessibility tree after 3D opening sequence finishes
    window.setTimeout(() => {
      envelopeOverlay.setAttribute("aria-hidden", "true");
    }, 2100);
  }

  waxSealBtn.addEventListener("click", openInvitation);

  /* ========================================================================
     3. LIVE COUNTDOWN TIMER
     ======================================================================== */

  function pad(num) {
    return String(Math.max(0, num)).padStart(2, "0");
  }

  function updateCountdown() {
    const now = new Date();
    const diff = WEDDING_DATE.getTime() - now.getTime();

    if (diff <= 0) {
      cdDays.textContent = "00";
      cdHours.textContent = "00";
      cdMinutes.textContent = "00";
      cdSeconds.textContent = "00";
      return;
    }

    const totalSeconds = Math.floor(diff / 1000);
    const days = Math.floor(totalSeconds / 86400);
    const hours = Math.floor((totalSeconds % 86400) / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    cdDays.textContent = pad(days);
    cdHours.textContent = pad(hours);
    cdMinutes.textContent = pad(minutes);
    cdSeconds.textContent = pad(seconds);
  }

  updateCountdown();
  window.setInterval(updateCountdown, 1000);

  /* ========================================================================
     4. SVG PATH-DRAW INIT, SCROLL REVEAL & FALLBACK CHOREOGRAPHY
     ======================================================================== */

  document.querySelectorAll(".draw-path").forEach((pathEl) => {
    if (typeof pathEl.getTotalLength === "function") {
      try {
        const len = Math.ceil(pathEl.getTotalLength());
        if (len > 0) {
          pathEl.style.setProperty("--path-len", String(len));
        }
      } catch (_) {
        // Keep CSS fallback length if element is hidden/unmeasured
      }
    }
  });

  const revealElements = document.querySelectorAll(".reveal");

  if ("IntersectionObserver" in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      {
        threshold: 0.14,
        rootMargin: "0px 0px -36px 0px"
      }
    );

    revealElements.forEach((el) => observer.observe(el));
  } else {
    revealElements.forEach((el) => el.classList.add("is-visible"));
  }

  // Scroll-driven fallback for browsers without native view()/scroll() timelines
  const supportsScrollTimelines =
    typeof CSS !== "undefined" &&
    typeof CSS.supports === "function" &&
    CSS.supports("(animation-timeline: view()) and (animation-range: entry)");
  const prefersNoReducedMotion =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(prefers-reduced-motion: no-preference)").matches;

  if (!supportsScrollTimelines && prefersNoReducedMotion) {
    const scrollProgressEl = document.getElementById("scrollProgress");
    const countdownSection = document.getElementById("countdown");
    const mandalaBg = document.querySelector(".mandala-bg");
    let ticking = false;

    const updateScrollMotion = () => {
      ticking = false;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (scrollProgressEl && docHeight > 0) {
        const ratio = Math.min(1, Math.max(0, window.scrollY / docHeight));
        scrollProgressEl.style.setProperty("--scroll-progress", ratio.toFixed(4));
      }

      if (countdownSection && mandalaBg) {
        const rect = countdownSection.getBoundingClientRect();
        const vh = window.innerHeight || 1;
        if (rect.bottom >= 0 && rect.top <= vh) {
          const progress = (vh - rect.top) / (vh + rect.height);
          const yOffset = (0.5 - progress) * 52;
          const rot = (progress - 0.5) * 32;
          mandalaBg.style.setProperty("--mandala-y", `${yOffset.toFixed(1)}px`);
          mandalaBg.style.setProperty("--mandala-rot", `${rot.toFixed(1)}deg`);
        }
      }
    };

    window.addEventListener(
      "scroll",
      () => {
        if (!ticking) {
          ticking = true;
          window.requestAnimationFrame(updateScrollMotion);
        }
      },
      { passive: true }
    );
    updateScrollMotion();
  }

  /* ========================================================================
     5. ADD TO CALENDAR (.ICS FILE GENERATOR)
     ======================================================================== */

  addToCalendarBtn.addEventListener("click", () => {
    const icsContent = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//Aarav & Ananya Shubh Lagna//EN",
      "BEGIN:VEVENT",
      "DTSTART:20261220T103000Z",
      "DTEND:20261220T180000Z",
      "SUMMARY:Aarav & Ananya's Shubh Lagna",
      "DESCRIPTION:Jaan Aagaman & Varmala at 4:00 PM, Hast Melap & Mangal Fera at 5:30 PM, Swaruchi Bhojan & Ashirwad at 8:00 PM.",
      "LOCATION:ITC Narmada, Survey No. 104 A, Judges Bungalow Road, Vastrapur, Ahmedabad, Gujarat 380015, India",
      "END:VEVENT",
      "END:VCALENDAR"
    ].join("\r\n");

    const blob = new Blob([icsContent], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "Aarav-and-Ananya-Shubh-Vivah.ics";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  });

  /* ========================================================================
     6. MULTILINGUAL SWITCHER (EN / GU / HI)
     ======================================================================== */

  const nameHeartSvg =
    '<svg class="name-heart-svg" viewBox="0 0 28 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">' +
    '<path d="M14 21.6 C14 21.6 2.2 14.3 2.2 7.1 C2.2 3.4 5.1 1.1 8.5 1.1 C10.7 1.1 12.6 2.3 14 4.1 C15.4 2.3 17.3 1.1 19.5 1.1 C22.9 1.1 25.8 3.4 25.8 7.1 C25.8 14.3 14 21.6 14 21.6 Z" fill="url(#maroonVelvet)" stroke="url(#goldFoil)" stroke-width="1.35" stroke-linejoin="round"/>' +
    '<path d="M8.6 4.8 C7 5 5.8 6.3 5.8 7.9" stroke="#f7e2b2" stroke-width="1.2" stroke-linecap="round" opacity="0.72"/>' +
    '</svg>';

  const translations = {
    en: {
      code: "EN",
      pageTitle: "Aarav & Ananya — Shubh Lagna",
      coupleNames: `Aarav ${nameHeartSvg} Ananya`,
      envelopeBlessing: "|| SHRI GANESHAYA NAMAH ||",
      envelopeCardKicker: "SHUBH LAGNA",
      tapHint: "TAP THE SEAL TO OPEN",
      heroEyebrow: "|| SHRI GANESHAYA NAMAH ||<br />WITH ELDERS’ BLESSINGS &amp; KULDEVI’S GRACE, WE INVITE YOU TO THE SHUBH LAGNA OF",
      countdownTitle: "Shubh Muhurat",
      countdownSub: "Counting every sacred moment to our Hast Melap",
      days: "DAYS",
      hours: "HOURS",
      minutes: "MINUTES",
      seconds: "SECONDS",
      venueKicker: "SHUBH LAGNA STHAL",
      venueTitle: "ITC Narmada",
      venueAddress: "Survey No. 104 A, Judges Bungalow Road<br />Vastrapur, Ahmedabad, Gujarat 380015",
      getDirections: "GET DIRECTIONS",
      addToCalendar: "ADD TO CALENDAR",
      scheduleTitle: "Shubh Vivah",
      weddingDate: "Sunday, December 20, 2026",
      time1: "4:00 PM",
      ceremonyLabel: "Jaan Aagaman &amp; Varmala",
      ceremonyDesc: "A joyous dhol-shehnai welcome for the groom’s Jaan with playful Ponkhvu rituals, followed by Varmala.",
      time2: "5:30 PM",
      dinnerLabel: "Hast Melap &amp; Mangal Fera",
      dinnerDesc: "Vedic mantras beneath the sacred Mandap — Kanyadaan, Hast Melap, four Mangal Feras around the Agni, and Saptapadi.",
      time3: "8:00 PM",
      partyLabel: "Swaruchi Bhojan &amp; Ashirwad",
      partyDesc: "An authentic Gujarati wedding feast (Swaruchi Bhojan) with Kansar sweetness and heartfelt Ashirwad for the newlyweds.",
      festivitiesKicker: "Manglik Prasang",
      festivitiesSub: "Three days of sacred Gujarati traditions, Pithi warmth &amp; Garba joy",
      festDate1: "FRIDAY, DEC 18, 2026 · 10:30 AM",
      festTitle1: "Ganesh Sthapana &amp; Pithi",
      festDesc1: "Auspicious Ganesh Sthapana, Mandap Muhurat, and joyful Pithi rituals adorned with fragrant turmeric, rosewater, and folk wedding geets.",
      festDate2: "SATURDAY, DEC 19, 2026 · 6:30 PM",
      festTitle2: "Mehendi, Mameru &amp; Raas-Garba",
      festDesc2: "Heartwarming maternal blessings of Mameru, bridal Mehendi hues, and an energetic evening of traditional Gujarati Raas-Garba &amp; Dandiya.",
      festDate3: "SUNDAY, DEC 20, 2026",
      festTitle3: "Panetar, Safas &amp; Ashirwad",
      festDesc3: "Grace the Mandap in Panetar, Bandhani, Gharcholu, or Safa — your warm presence and blessings are our most treasured shagun.",
      rsvpKicker: "SAHARSH PRATYUTTAR",
      rsvpTitle: "Bless us with your Presence",
      nameLabel: "FULL NAME",
      namePlaceholder: "Your full name",
      emailLabel: "EMAIL ADDRESS",
      emailPlaceholder: "you@example.com",
      attendanceLabel: "ATTENDING",
      attendingYes: "Yes, Attending",
      attendingNo: "Unable to Attend",
      guestsLabel: "FAMILY MEMBERS",
      customGuestsLabel: "ENTER FAMILY MEMBERS (7–100)",
      dietaryLabel: "ASHIRWAD OR MESSAGE",
      dietaryPlaceholder: "Share your arrival details, warm wishes, or blessings for the couple...",
      sendRsvp: "CONFIRM PRESENCE",
      thankYou: "Dhanyavaad",
      footerSignoffTitle: "WITH LOVE &amp; BLESSINGS · BOTH FAMILIES",
      footerSignoffSub: "Awaiting your warm presence &amp; Ashirwad",
      rsvpYesPrefix: "With elders’ blessings, we joyfully await your family’s presence,",
      rsvpNoPrefix: "Thank you for your warm blessings,"
    },
    gu: {
      code: "GU",
      pageTitle: "આરવ અને અનન્યા — શુભ લગ્ન કંકોત્રી",
      coupleNames: `આરવ ${nameHeartSvg} અનન્યા`,
      envelopeBlessing: "|| શ્રી ગણેશાય નમઃ ||",
      envelopeCardKicker: "શુભ લગ્ન કંકોત્રી",
      tapHint: "કંકોત્રી ખોલવા સીલ પર ટેપ કરો",
      heroEyebrow: "|| શ્રી ગણેશાય નમઃ ||<br />શ્રી કુળદેવી માતા તથા વડીલોના આશીર્વાદ સહ શુભ લગ્ન પ્રસંગે સહકુટુંબ પધારવા ભાવભર્યું આમંત્રણ",
      countdownTitle: "શુભ મુહૂર્ત",
      countdownSub: "હસ્ત મેળાપની પાવન ઘડીની આતુર પ્રતીક્ષામાં",
      days: "દિવસ",
      hours: "કલાક",
      minutes: "મિનિટ",
      seconds: "સેકન્ડ",
      venueKicker: "શુભ લગ્ન સ્થળ",
      venueTitle: "આઈટીસી નર્મદા",
      venueAddress: "સર્વે નં. 104 એ, જજીસ બંગલો રોડ<br />વસ્ત્રાપુર, અમદાવાદ, ગુજરાત 380015",
      getDirections: "દિશા નિર્દેશ મેળવો",
      addToCalendar: "કેલેન્ડરમાં ઉમેરો",
      scheduleTitle: "શુભ વિવાહ",
      weddingDate: "રવિવાર, 20 ડિસેમ્બર, 2026",
      time1: "સાંજે 4:00",
      ceremonyLabel: "જાન આગમન અને વરમાળા",
      ceremonyDesc: "ઢોલ-શરણાઈના તાલે ભવ્ય જાનનું સ્વાગત, પરંપરાગત પોંખણું અને ત્યારબાદ મધુર વરમાળા વિધિ.",
      time2: "સાંજે 5:30",
      dinnerLabel: "હસ્ત મેળાપ અને મંગળ ફેરા",
      dinnerDesc: "પવિત્ર અગ્નિની સાક્ષીએ વૈદિક મંત્રોચ્ચાર, કન્યાદાન, હસ્ત મેળાપ, ચાર મંગળ ફેરા અને સપ્તપદી.",
      time3: "રાત્રે 8:00",
      partyLabel: "સ્વરુચિ ભોજન અને શુભાશીર્વાદ",
      partyDesc: "કંસારની મીઠાશ સાથે પરંપરાગત ગુજરાતી સ્વરુચિ ભોજન અને નવદંપતીને હૃદયપૂર્વક શુભાશીર્વાદ.",
      festivitiesKicker: "માંગલિક પ્રસંગો",
      festivitiesSub: "ગણેશ સ્થાપના, પીઠી, મામેરું અને રાસ-ગરબાના ત્રણ પાવન દિવસો",
      festDate1: "શુક્રવાર, 18 ડિસેમ્બર 2026 · સવારે 10:30",
      festTitle1: "ગણેશ સ્થાપના, મંડપ મુહૂર્ત અને પીઠી",
      festDesc1: "માંગલિક ગણેશ સ્થાપના, શુભ મંડપ મુહૂર્ત અને લગ્નગીતોની રમઝટ સાથે હરખભરી પીઠી વિધિ.",
      festDate2: "શનિવાર, 19 ડિસેમ્બર 2026 · સાંજે 6:30",
      festTitle2: "મામેરું, મહેંદી અને રાસ-ગરબા",
      festDesc2: "મામા પક્ષ તરફથી સ્નેહભર્યું મામેરું, સૌભાગ્યવતી મહેંદી અને ઢોલના તાલે રંગીલી રાસ-ગરબા તથા દાંડિયા રાસની રમઝટ.",
      festDate3: "રવિવાર, 20 ડિસેમ્બર 2026",
      festTitle3: "પાનેતર, ઘરચોળું અને શુભાશીર્વાદ",
      festDesc3: "પાનેતર, બાંધણી, ઘરચોળું કે સાફા જેવા પરંપરાગત પરિધાનમાં પધારશો — આપની સ્નેહભરી ઉપસ્થિતિ અને આશીર્વાદ જ અમારો શ્રેષ્ઠ શુકન છે.",
      rsvpKicker: "સહર્ષ પ્રત્યુત્તર",
      rsvpTitle: "આપના સહકુટુંબ આગમનની પ્રતીક્ષા",
      nameLabel: "પૂરું નામ",
      namePlaceholder: "આપનું પૂરું નામ",
      emailLabel: "ઈમેઈલ સરનામું",
      emailPlaceholder: "aapnu@example.com",
      attendanceLabel: "ઉપસ્થિતિ",
      attendingYes: "હા, સહકુટુંબ પધારીશું",
      attendingNo: "આવી શકીશું નહીં",
      guestsLabel: "પરિવારના સભ્યો",
      customGuestsLabel: "કુલ સભ્યોની સંખ્યા લખો (7–100)",
      dietaryLabel: "આશીર્વાદ કે સંદેશ",
      dietaryPlaceholder: "આપના આગમનની વિગતો, શુભેચ્છાઓ અથવા નવદંપતી માટે આશીર્વાદ લખો...",
      sendRsvp: "ઉપસ્થિતિ નોંધાવો",
      thankYou: "ખૂબ ખૂબ આભાર",
      footerSignoffTitle: "સ્નેહાધીન · સમસ્ત પરિવારજનો",
      footerSignoffSub: "આપના સ્નેહ અને શુભાશીર્વાદની આતુર પ્રતીક્ષામાં",
      rsvpYesPrefix: "વડીલોના આશીર્વાદ સહ આપના સહકુટુંબ સ્વાગતની આતુરતાથી રાહ જોઈશું,",
      rsvpNoPrefix: "આપના સ્નેહભર્યા આશીર્વાદ બદલ હૃદયપૂર્વક આભાર,"
    },
    hi: {
      code: "HI",
      pageTitle: "आरव एवं अनन्या — शुभ लग्न पत्रिका",
      coupleNames: `आरव ${nameHeartSvg} अनन्या`,
      envelopeBlessing: "|| श्री गणेशाय नमः ||",
      envelopeCardKicker: "शुभ लग्न पत्रिका",
      tapHint: "आमंत्रण खोलने के लिए सील पर टैप करें",
      heroEyebrow: "|| श्री गणेशाय नमः ||<br />कुलदेवी माँ एवं बड़ों के आशीर्वाद से शुभ विवाह के पावन प्रसंग में सपरिवार पधारने का स्नेहमय आमंत्रण",
      countdownTitle: "शुभ मुहूर्त",
      countdownSub: "हस्त मिलाप के पावन क्षणों की मंगल प्रतीक्षा में",
      days: "दिन",
      hours: "घंटे",
      minutes: "मिनट",
      seconds: "सेकंड",
      venueKicker: "शुभ विवाह स्थल",
      venueTitle: "आईटीसी नर्मदा",
      venueAddress: "सर्वे नं. 104 ए, जजेस बंगलो रोड<br />वस्त्रापुर, अहमदाबाद, गुजरात 380015",
      getDirections: "लोकेशन देखें",
      addToCalendar: "कैलेंडर में जोड़ें",
      scheduleTitle: "शुभ विवाह",
      weddingDate: "रविवार, 20 दिसंबर 2026",
      time1: "शाम 4:00",
      ceremonyLabel: "जान आगमन एवं वरमाला",
      ceremonyDesc: "ढोल-शहनाई की गूँज के साथ भव्य जान का स्वागत, पारंपरिक पोंखणु और पावन वरमाला विधि।",
      time2: "शाम 5:30",
      dinnerLabel: "हस्त मिलाप एवं मंगल फेरे",
      dinnerDesc: "पवित्र अग्नि के समक्ष वैदिक मंत्रोच्चार, कन्यादान, हस्त मिलाप, चार मंगल फेरे और सप्तपदी।",
      time3: "रात 8:00",
      partyLabel: "स्वरुचि भोज एवं शुभाशीर्वाद",
      partyDesc: "कंसार की मिठास संग पारंपरिक गुजराती स्वरुचि भोज और नवदंपति को हृदय से शुभाशीष।",
      festivitiesKicker: "मांगलिक प्रसंग",
      festivitiesSub: "गणेश स्थापना, पीठी, मामेरु और रास-गरबा के तीन पावन दिन",
      festDate1: "शुक्रवार, 18 दिसंबर 2026 · सुबह 10:30",
      festTitle1: "गणेश स्थापना, मंडप मुहूर्त एवं पीठी",
      festDesc1: "मांगलिक गणेश स्थापना, शुभ मंडप मुहूर्त और पारंपरिक मंगल गीतों के साथ आनंदमयी पीठी रस्म।",
      festDate2: "शनिवार, 19 दिसंबर 2026 · शाम 6:30",
      festTitle2: "मामेरु, मेहंदी एवं रास-गरबा",
      festDesc2: "मामा पक्ष के स्नेह का मामेरु, सौभाग्यवती मेहंदी और ढोल की थाप पर पारंपरिक गुजराती रास-गरबा व डांडिया।",
      festDate3: "रविवार, 20 दिसंबर 2026",
      festTitle3: "पानेतर, घरचोलु एवं शुभाशीर्वाद",
      festDesc3: "पानेतर, बांधनी, घरचोलु या साफा जैसे पारंपरिक परिधान में पधारें — आपका स्नेह और आशीर्वाद ही हमारा सबसे बड़ा शगुन है।",
      rsvpKicker: "सहर्ष प्रत्युत्तर",
      rsvpTitle: "आपके सपरिवार आगमन की प्रतीक्षा",
      nameLabel: "पूरा नाम",
      namePlaceholder: "आपका पूरा नाम",
      emailLabel: "ईमेल पता",
      emailPlaceholder: "aapka@example.com",
      attendanceLabel: "उपस्थिति",
      attendingYes: "हाँ, सपरिवार पधारेंगे",
      attendingNo: "नहीं आ पाएँगे",
      guestsLabel: "परिवार के सदस्य",
      customGuestsLabel: "कुल सदस्यों की संख्या लिखें (7–100)",
      dietaryLabel: "आशीर्वाद या संदेश",
      dietaryPlaceholder: "अपने आगमन का विवरण, शुभकामनाएँ या नवदंपति के लिए आशीर्वाद लिखें...",
      sendRsvp: "उपस्थिति दर्ज करें",
      thankYou: "हार्दिक धन्यवाद",
      footerSignoffTitle: "स्नेहाधीन · समस्त परिवारजन",
      footerSignoffSub: "आपके स्नेह एवं शुभाशीष की मंगल प्रतीक्षा में",
      rsvpYesPrefix: "बड़ों के आशीर्वाद से हम आपके सपरिवार स्वागत की प्रतीक्षा कर रहे हैं,",
      rsvpNoPrefix: "आपके स्नेहमय आशीर्वाद के लिए हृदय से धन्यवाद,"
    }
  };

  function applyLanguage(lang) {
    const dict = translations[lang] || translations.en;
    langCode.textContent = dict.code;
    document.documentElement.lang = lang;
    if (dict.pageTitle) {
      document.title = dict.pageTitle;
    }

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      const key = el.getAttribute("data-i18n");
      if (dict[key]) {
        el.innerHTML = dict[key];
      }
    });

    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (dict[key]) {
        el.setAttribute("placeholder", dict[key]);
      }
    });
  }

  langBtn.addEventListener("click", () => {
    const isExpanded = langBtn.getAttribute("aria-expanded") === "true";
    langBtn.setAttribute("aria-expanded", String(!isExpanded));
    langMenu.hidden = isExpanded;
  });

  langMenu.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-lang]");
    if (!btn) return;
    applyLanguage(btn.dataset.lang);
    langBtn.setAttribute("aria-expanded", "false");
    langMenu.hidden = true;
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#langSwitcher")) {
      langBtn.setAttribute("aria-expanded", "false");
      langMenu.hidden = true;
    }
  });

  /* ========================================================================
     7. RSVP FORM HANDLING (WITH LOCAL STORAGE PERSISTENCE)
     ======================================================================== */

  const MIN_CUSTOM_GUESTS = 7;
  const MAX_CUSTOM_GUESTS = 100;
  let lastGuestCount = guestCountSelect.value || "1";

  function syncStepperButtons() {
    const isCustomActive = attendanceSelect.value === "yes" && guestCountSelect.value === "custom";
    if (!isCustomActive) {
      guestCountDecBtn.disabled = true;
      guestCountIncBtn.disabled = true;
      return;
    }
    const parsed = parseInt(customGuestCountInput.value, 10);
    guestCountDecBtn.disabled = !Number.isNaN(parsed) && parsed <= MIN_CUSTOM_GUESTS;
    guestCountIncBtn.disabled = !Number.isNaN(parsed) && parsed >= MAX_CUSTOM_GUESTS;
  }

  function syncGuestCountState(focusCustomInput = false) {
    const isNotAttending = attendanceSelect.value === "no";
    if (isNotAttending) {
      if (guestCountSelect.value !== "0") {
        lastGuestCount = guestCountSelect.value;
      }
      guestCountSelect.value = "0";
      guestCountSelect.disabled = true;
      customGuestWrap.hidden = true;
      customGuestCountInput.required = false;
      customGuestCountInput.disabled = true;
      syncStepperButtons();
      return;
    }

    guestCountSelect.disabled = false;
    if (guestCountSelect.value === "0") {
      guestCountSelect.value = lastGuestCount || "1";
    }

    const isCustom = guestCountSelect.value === "custom";
    customGuestWrap.hidden = !isCustom;
    customGuestCountInput.disabled = !isCustom;
    customGuestCountInput.required = isCustom;

    if (isCustom) {
      const currentVal = parseInt(customGuestCountInput.value, 10);
      if (Number.isNaN(currentVal) || currentVal < MIN_CUSTOM_GUESTS || currentVal > MAX_CUSTOM_GUESTS) {
        customGuestCountInput.value = String(MIN_CUSTOM_GUESTS);
      }
      if (focusCustomInput) {
        customGuestCountInput.focus();
        customGuestCountInput.select();
      }
    }
    syncStepperButtons();
  }

  function stepCustomGuestCount(delta) {
    const parsed = parseInt(customGuestCountInput.value, 10);
    const current = Number.isNaN(parsed) ? MIN_CUSTOM_GUESTS : parsed;
    const next = Math.min(MAX_CUSTOM_GUESTS, Math.max(MIN_CUSTOM_GUESTS, current + delta));
    customGuestCountInput.value = String(next);
    syncStepperButtons();
  }

  attendanceSelect.addEventListener("change", () => syncGuestCountState(false));
  guestCountSelect.addEventListener("change", () => {
    if (guestCountSelect.value !== "0") {
      lastGuestCount = guestCountSelect.value;
    }
    syncGuestCountState(true);
  });
  guestCountDecBtn.addEventListener("click", () => stepCustomGuestCount(-1));
  guestCountIncBtn.addEventListener("click", () => stepCustomGuestCount(1));
  customGuestCountInput.addEventListener("input", () => {
    const raw = customGuestCountInput.value.replace(/[^\d]/g, "").slice(0, 3);
    if (raw !== customGuestCountInput.value) {
      customGuestCountInput.value = raw;
    }
    syncStepperButtons();
  });
  customGuestCountInput.addEventListener("blur", () => {
    if (guestCountSelect.value !== "custom" || attendanceSelect.value !== "yes") return;
    const parsed = parseInt(customGuestCountInput.value, 10);
    if (Number.isNaN(parsed) || parsed < MIN_CUSTOM_GUESTS) {
      customGuestCountInput.value = String(MIN_CUSTOM_GUESTS);
    } else if (parsed > MAX_CUSTOM_GUESTS) {
      customGuestCountInput.value = String(MAX_CUSTOM_GUESTS);
    }
    syncStepperButtons();
  });
  syncGuestCountState(false);

  rsvpForm.addEventListener("submit", (e) => {
    e.preventDefault();

    const name = document.getElementById("guestName").value.trim();
    const email = document.getElementById("guestEmail").value.trim();
    const attendance = attendanceSelect.value;
    const isCustom = attendance === "yes" && guestCountSelect.value === "custom";
    const parsedCustom = parseInt(customGuestCountInput.value, 10);
    const guests =
      attendance === "yes"
        ? isCustom
          ? String(Number.isFinite(parsedCustom) ? parsedCustom : "")
          : guestCountSelect.value
        : "0";
    const dietary = document.getElementById("dietary").value.trim();

    if (
      !name ||
      !email ||
      (isCustom && (!parsedCustom || parsedCustom < MIN_CUSTOM_GUESTS || parsedCustom > MAX_CUSTOM_GUESTS))
    ) {
      rsvpForm.reportValidity();
      return;
    }

    const rsvpEntry = {
      name,
      email,
      attendance,
      guests: Number(guests),
      dietary,
      submittedAt: new Date().toISOString()
    };

    try {
      const existing = JSON.parse(localStorage.getItem("wedding_rsvps") || "[]");
      existing.push(rsvpEntry);
      localStorage.setItem("wedding_rsvps", JSON.stringify(existing));
    } catch (_) {
      // Ignore storage errors in restricted contexts
    }

    const currentLang = document.documentElement.lang || "en";
    const dict = translations[currentLang] || translations.en;

    rsvpForm.hidden = true;
    rsvpSuccess.hidden = false;
    rsvpSummaryText.textContent =
      attendance === "yes"
        ? `${dict.rsvpYesPrefix} ${name} (${guests}).`
        : `${dict.rsvpNoPrefix} ${name}.`;
  });
})();