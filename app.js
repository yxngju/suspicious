const demoTracks = [
  { id: "01", title: "After Hours", mood: "Soulful · Late night", moodKey: "track.mood.after-hours", style: "Soulful", bpm: 84, key: "F minor", source: null },
  { id: "02", title: "Blue Static", mood: "Atmospheric · Focused", moodKey: "track.mood.blue-static", style: "Atmospheric", bpm: 92, key: "A minor", source: null },
  { id: "03", title: "No Apologies", mood: "Hard · Unfiltered", moodKey: "track.mood.no-apologies", style: "Hard", bpm: 140, key: "C minor", source: null },
  { id: "04", title: "Project 83", moodKey: "track.mood.uploaded", style: null, bpm: null, key: null, source: "audio/Project_83.mp3", isLocal: true }
];
let tracks = demoTracks;

const trackList = document.querySelector("#track-list");
const audioNotice = document.querySelector("#audio-notice");
const serviceStatus = document.querySelector("#service-status");
const allTrackCount = document.querySelector("#all-track-count");
const heroTrackCount = document.querySelector("#hero-track-count");
const audio = document.querySelector("#audio-element");
const cdDisc = document.querySelector(".cd-disc");
const playerBar = document.querySelector("#player-bar");
const playerToggle = document.querySelector("#player-toggle");
const playerTitle = document.querySelector("#player-title");
const playerSubtitle = document.querySelector("#player-subtitle");
const playerCurrent = document.querySelector("#player-current");
const playerDuration = document.querySelector("#player-duration");
const playerProgress = document.querySelector("#player-progress");
let currentTrack = null;
let backend = null;
let backendSetupError = "";
const t = (key, values) => window.susboyI18n.t(key, values);

try {
  backend = window.createSusboySupabaseClient();
} catch (error) {
  backendSetupError = error.message;
}

function showServiceStatus(message, type = "info") {
  serviceStatus.textContent = message;
  serviceStatus.className = `service-status is-${type}`;
  serviceStatus.hidden = !message;
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds)) return "0:00";
  const minutes = Math.floor(seconds / 60);
  const remainder = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${remainder}`;
}

function formatTrackSubtitle(track) {
  const details = [
    track.bpm ? `${track.bpm} ${t("unit.bpm")}` : "",
    track.key || ""
  ].filter(Boolean);
  return details.join(" · ") || (track.moodKey ? t(track.moodKey) : track.mood || t("player.preview"));
}

function renderTracks(filter = "All") {
  const visibleTracks = tracks.filter((track) => filter === "All" || track.style === filter);
  trackList.replaceChildren();
  const localizedTrackCount = tracks.length.toLocaleString(window.susboyI18n.language === "fa" ? "fa-IR" : "en-US", {
    minimumIntegerDigits: 2
  });
  allTrackCount.textContent = localizedTrackCount;
  heroTrackCount.textContent = localizedTrackCount;

  visibleTracks.forEach((track) => {
    const row = document.createElement("article");
    row.className = "track-row";

    const index = document.createElement("span");
    index.className = "track-index";
    index.textContent = track.id;

    const details = document.createElement("div");
    const title = document.createElement("h3");
    title.className = "track-title";
    title.textContent = track.title;
    const mood = document.createElement("p");
    mood.className = "track-mood";
    mood.textContent = track.moodKey ? t(track.moodKey) : track.mood;
    details.append(title, mood);

    const bpm = document.createElement("span");
    bpm.className = "track-meta";
    bpm.textContent = track.bpm ? `${track.bpm} ${t("unit.bpm")}` : "—";
    const key = document.createElement("span");
    key.className = "track-meta";
    key.textContent = track.key || "—";
    const style = document.createElement("span");
    style.className = "track-meta";
    style.textContent = track.style ? t(`style.${track.style}`) : "—";

    const playButton = document.createElement("button");
    playButton.className = "track-play";
    playButton.type = "button";
    playButton.disabled = !track.source;
    playButton.setAttribute("aria-label", track.source
      ? t("track.play", { title: track.title })
      : t("track.soon-aria", { title: track.title }));
    const symbol = document.createElement("span");
    symbol.className = "play-symbol";
    symbol.setAttribute("aria-hidden", "true");
    symbol.textContent = track.source ? "▶" : "—";
    playButton.append(symbol, document.createTextNode(track.source ? t("track.preview") : t("track.soon")));
    if (track.source) playButton.addEventListener("click", () => selectTrack(track));

    row.append(index, details, bpm, key, style, playButton);
    trackList.append(row);
  });

  audioNotice.hidden = tracks.some((track) => track.source);
  if (visibleTracks.length === 0) {
    const emptyMessage = document.createElement("p");
    emptyMessage.className = "audio-notice";
    emptyMessage.textContent = t("track.empty");
    trackList.append(emptyMessage);
  }
}

async function selectTrack(track) {
  if (!track.source) return;
  currentTrack = track;
  audio.src = track.source;
  playerTitle.textContent = track.title;
  playerSubtitle.textContent = formatTrackSubtitle(track);
  playerBar.hidden = false;
  playerProgress.value = "0";
  playerCurrent.textContent = "0:00";
  playerDuration.textContent = "0:00";

  try {
    await audio.play();
    playerToggle.classList.add("is-playing");
    playerToggle.setAttribute("aria-label", t("player.pause"));
    if (backend && !track.isLocal) {
      const { error } = await backend.rpc("record_track_play", { target_track_id: track.id });
      if (error) showServiceStatus(t("track.count-error", { error: error.message }), "error");
    }
  } catch (error) {
    playerToggle.classList.remove("is-playing");
    playerToggle.setAttribute("aria-label", t("player.play"));
    audioNotice.hidden = false;
    audioNotice.textContent = t("track.play-error", { title: track.title, source: track.source });
  }
}

async function loadBackendData() {
  if (!backend) {
    if (backendSetupError) showServiceStatus(backendSetupError, "error");
    return;
  }

  const viewResult = await backend.rpc("record_page_view");
  const tracksResult = await backend
    .from("tracks")
    .select("id, title, mood, style, bpm, musical_key, audio_path")
    .order("created_at", { ascending: false });

  if (tracksResult.error) {
    tracks = tracks.filter((track) => track.isLocal);
    renderTracks();
    showServiceStatus(t("catalog.error", { error: tracksResult.error.message }), "error");
    return;
  }

  tracks = [
    ...tracks.filter((track) => track.isLocal),
    ...tracksResult.data.map((track) => ({
      id: track.id,
      title: track.title,
      mood: track.mood,
      style: track.style,
      bpm: track.bpm,
      key: track.musical_key,
      source: track.audio_path ? backend.storage.from("beats").getPublicUrl(track.audio_path).data.publicUrl : null
    }))
  ];
  renderTracks();

  if (viewResult.error) {
    showServiceStatus(t("catalog.views-error", { error: viewResult.error.message }), "error");
  } else {
    showServiceStatus("");
  }
}

document.querySelectorAll(".filter-chip").forEach((button) => {
  button.addEventListener("click", () => {
    document.querySelector(".filter-chip.is-active")?.classList.remove("is-active");
    button.classList.add("is-active");
    renderTracks(button.dataset.filter);
  });
});

playerToggle.addEventListener("click", async () => {
  if (!currentTrack) return;
  if (audio.paused) {
    try {
      await audio.play();
      playerToggle.classList.add("is-playing");
      playerToggle.setAttribute("aria-label", t("player.pause"));
    } catch (error) {
      audioNotice.hidden = false;
      audioNotice.textContent = t("track.play-error", { title: currentTrack.title, source: currentTrack.source });
    }
  } else {
    audio.pause();
    playerToggle.classList.remove("is-playing");
    playerToggle.setAttribute("aria-label", t("player.play"));
  }
});

audio.addEventListener("loadedmetadata", () => {
  playerDuration.textContent = formatTime(audio.duration);
});

audio.addEventListener("playing", () => {
  cdDisc.classList.add("is-playing");
});

audio.addEventListener("pause", () => {
  cdDisc.classList.remove("is-playing");
});

audio.addEventListener("timeupdate", () => {
  playerCurrent.textContent = formatTime(audio.currentTime);
  playerProgress.value = audio.duration ? String((audio.currentTime / audio.duration) * 100) : "0";
});

audio.addEventListener("ended", () => {
  cdDisc.classList.remove("is-playing");
  playerToggle.classList.remove("is-playing");
  playerToggle.setAttribute("aria-label", t("player.play"));
});

audio.addEventListener("error", () => {
  cdDisc.classList.remove("is-playing");
  if (!currentTrack) return;
  playerToggle.classList.remove("is-playing");
  playerToggle.setAttribute("aria-label", t("player.play"));
  audioNotice.hidden = false;
  audioNotice.textContent = t("track.load-error", { title: currentTrack.title, source: currentTrack.source });
});

playerProgress.addEventListener("input", () => {
  if (!audio.duration) return;
  audio.currentTime = (Number(playerProgress.value) / 100) * audio.duration;
});

const menuToggle = document.querySelector(".menu-toggle");
const mobileNav = document.querySelector("#mobile-nav");
menuToggle.addEventListener("click", () => {
  const isExpanded = menuToggle.getAttribute("aria-expanded") === "true";
  menuToggle.setAttribute("aria-expanded", String(!isExpanded));
  menuToggle.setAttribute("aria-label", t(isExpanded ? "nav.open" : "nav.close"));
  mobileNav.hidden = isExpanded;
});

mobileNav.querySelectorAll("a").forEach((link) => {
  link.addEventListener("click", () => {
    mobileNav.hidden = true;
    menuToggle.setAttribute("aria-expanded", "false");
    menuToggle.setAttribute("aria-label", t("nav.open"));
  });
});

document.querySelector("#year").textContent = String(new Date().getFullYear());
renderTracks();
loadBackendData();
document.addEventListener("susboy-language-change", () => {
  const activeFilter = document.querySelector(".filter-chip.is-active")?.dataset.filter || "All";
  renderTracks(activeFilter);
  if (currentTrack) {
    playerTitle.textContent = currentTrack.title;
    playerSubtitle.textContent = formatTrackSubtitle(currentTrack);
    playerToggle.setAttribute("aria-label", audio.paused ? t("player.play") : t("player.pause"));
  }
});
