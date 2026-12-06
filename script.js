const API_KEY = "c6566da8"; // Получите бесплатно: https://www.omdbapi.com/apikey.aspx
const BASE_URL = "https://www.omdbapi.com/";

// Рекомендованные фильмы (IMDb ID): The Batman, Spider-Man: No Way Home, Avatar: The Way of Water, Oppenheimer
const RECOMMENDED = ["tt1877830", "tt10872600", "tt1630029", "tt15398776"];

const RATINGS = {
  G: "0+", "TV-G": "0+", PG: "6+", "TV-PG": "6+", "PG-13": "13+",
  "TV-14": "14+", R: "18+", "NC-17": "18+", "TV-MA": "18+",
};

const $ = (id) => document.getElementById(id);
const mainScreen = $("main-screen");
const detailsScreen = $("details-screen");
const listEl = $("list");
const listTitle = $("list-title");
const statusEl = $("status");
const searchToggle = $("search-toggle");
const searchForm = $("search-form");
const searchInput = $("search-input");
const detailsHero = $("details-hero");
const detailsBody = $("details-body");
const backBtn = $("back-btn");

const cache = new Map();

const hasPoster = (p) => Boolean(p) && p !== "N/A";

const esc = (s = "") =>
  String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));

async function api(params) {
  const url = new URL(BASE_URL);
  url.search = new URLSearchParams({ apikey: API_KEY, ...params }).toString();
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Ошибка сети: ${res.status}`);
  const data = await res.json();
  if (data.Response === "False") throw new Error(data.Error || "Ничего не найдено");
  return data;
}

function getDetails(imdbID, plot = "short") {
  const key = `${imdbID}:${plot}`;
  if (!cache.has(key)) {
    const request = api({ i: imdbID, plot }).catch((err) => {
      cache.delete(key);
      throw err;
    });
    cache.set(key, request);
  }
  return cache.get(key);
}

function setStatus(text = "") {
  statusEl.textContent = text;
}

function buildTags(d) {
  return [
    RATINGS[d.Rated] ?? (hasPoster(d.Rated) ? d.Rated : null),
    d.Genre && d.Genre !== "N/A" ? d.Genre.split(",")[0].trim() : null,
    d.imdbRating && d.imdbRating !== "N/A" ? `★ ${d.imdbRating}` : null,
  ].filter(Boolean);
}

function formatRuntime(runtime) {
  const minutes = parseInt(runtime, 10);
  if (!minutes) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h}h ${m}m` : `${m}m`;
}

/* ===== Список фильмов ===== */
function renderCards(items) {
  listEl.innerHTML = items
    .map((m) => `
      <button class="card" data-id="${esc(m.imdbID)}">
        ${hasPoster(m.Poster) ? `<img src="${esc(m.Poster)}" alt="${esc(m.Title)}" loading="lazy">` : ""}
        <div class="card-info">
          <p class="card-title">${esc(m.Title)}</p>
          <p class="card-meta">${esc(m.Year)}</p>
        </div>
      </button>`)
    .join("");
}

listEl.addEventListener("click", (e) => {
  const card = e.target.closest(".card");
  if (card) openDetails(card.dataset.id);
});

async function loadRecommended() {
  listTitle.textContent = "Coming Soon";
  setStatus("Загрузка...");

  const results = await Promise.allSettled(RECOMMENDED.map((id) => getDetails(id)));
  const items = results.filter((r) => r.status === "fulfilled").map((r) => r.value);

  if (!items.length) {
    setStatus("Не удалось загрузить фильмы. Проверьте API-ключ.");
    return;
  }
  setStatus("");
  renderCards(items);
}

async function searchMovies(query) {
  listTitle.textContent = "Результаты";
  listEl.innerHTML = "";
  setStatus("Загрузка...");

  try {
    const data = await api({ s: query, type: "movie" });
    const items = data.Search.filter((m) => hasPoster(m.Poster));
    if (!items.length) {
      setStatus("Фильмы с постерами не найдены");
      return;
    }
    setStatus("");
    renderCards(items);
  } catch (err) {
    setStatus(err.message);
  }
}

/* ===== Поиск ===== */
searchToggle.addEventListener("click", () => {
  searchForm.classList.toggle("open");
  if (searchForm.classList.contains("open")) searchInput.focus();
});

searchForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const query = searchInput.value.trim();
  searchForm.classList.remove("open");
  if (query) searchMovies(query);
  else loadRecommended();
});

/* ===== Экран деталей ===== */
async function openDetails(imdbID) {
  mainScreen.hidden = true;
  detailsScreen.hidden = false;
  detailsBody.innerHTML = `<p class="loading">Загрузка...</p>`;
  detailsHero.removeAttribute("src");

  try {
    const d = await getDetails(imdbID, "full");
    if (hasPoster(d.Poster)) detailsHero.src = d.Poster;
    detailsHero.alt = d.Title;

    const tags = buildTags(d);
    const runtime = formatRuntime(d.Runtime);
    const plot = d.Plot && d.Plot !== "N/A" ? d.Plot : "Описание отсутствует";

    detailsBody.innerHTML = `
      <div class="meta-row">
        <div class="tags">${tags.map((t) => `<span class="tag">${esc(t)}</span>`).join("")}</div>
        ${runtime ? `<div class="runtime"><span>${runtime}</span></div>` : ""}
      </div>
      <h2 class="details-title">${esc(d.Title)}</h2>
      <p class="plot clamp" id="plot">${esc(plot)}</p>
      <button class="more" id="more">More</button>
    `;
  } catch (err) {
    console.error(err);
    detailsBody.innerHTML = `<p class="loading">Не удалось загрузить информацию</p>`;
  }
}

function closeDetails() {
  detailsScreen.hidden = true;
  mainScreen.hidden = false;
}

detailsBody.addEventListener("click", (e) => {
  if (e.target.id !== "more") return;
  const plot = $("plot");
  const expanded = !plot.classList.toggle("clamp");
  e.target.textContent = expanded ? "Less" : "More";
});

backBtn.addEventListener("click", closeDetails);

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && !detailsScreen.hidden) closeDetails();
});

/* ===== Старт ===== */
loadRecommended();