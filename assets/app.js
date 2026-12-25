const buttons = Array.from(document.querySelectorAll("[data-filter]"));
const navSectorLinks = Array.from(document.querySelectorAll("[data-nav-sector]"));
const breakdownTriggers = Array.from(document.querySelectorAll("[data-breakdown-sector]"));
const cards = Array.from(document.querySelectorAll(".article-card[data-sector]"));
const search = document.querySelector("[data-search]");
const countrySelect = document.querySelector("[data-country-filter]");
const empty = document.querySelector("[data-empty]");
const resultsCount = document.querySelector("[data-results-count]");
const resetButtons = Array.from(document.querySelectorAll("[data-reset], [data-empty-reset]"));
const latestSection = document.getElementById("latest");

const validSectors = new Set(buttons.map((b) => b.dataset.filter));
const validCountries = new Set(
  countrySelect ? Array.from(countrySelect.options).map((o) => o.value) : ["all"]
);

let activeSector = "all";
let activeCountry = "all";

function scrollBehavior() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
}

function syncUrl() {
  const url = new URL(window.location.href);
  if (activeSector !== "all") url.searchParams.set("sector", activeSector);
  else url.searchParams.delete("sector");
  if (activeCountry !== "all") url.searchParams.set("country", activeCountry);
  else url.searchParams.delete("country");
  const q = (search?.value || "").trim();
  if (q) url.searchParams.set("q", q);
  else url.searchParams.delete("q");
  window.history.replaceState(null, "", url.pathname + url.search + url.hash);
}

function updateControls(query) {
  const countsBySector = { all: 0 };
  cards.forEach((card) => {
    const matchesCountry = activeCountry === "all" || card.dataset.country === activeCountry;
    const matchesQuery = !query || card.textContent.toLowerCase().includes(query);
    if (matchesCountry && matchesQuery) {
      countsBySector.all += 1;
      countsBySector[card.dataset.sector] = (countsBySector[card.dataset.sector] || 0) + 1;
    }
  });

  buttons.forEach((item) => {
    const key = item.dataset.filter;
    const active = key === activeSector;
    item.classList.toggle("is-active", active);
    item.setAttribute("aria-pressed", active ? "true" : "false");
    const badge = item.querySelector(".btn-count");
    if (badge) badge.textContent = String(countsBySector[key] || 0);
  });

  breakdownTriggers.forEach((item) => {
    const active = item.dataset.breakdownSector === activeSector;
    item.classList.toggle("is-active", active);
    item.setAttribute("aria-pressed", active ? "true" : "false");
  });

  navSectorLinks.forEach((link) => {
    const active = link.dataset.navSector === activeSector;
    if (active) link.setAttribute("aria-current", "true");
    else link.removeAttribute("aria-current");
  });

  if (countrySelect && countrySelect.value !== activeCountry) {
    countrySelect.value = activeCountry;
  }
}

function applyFilters({ pushUrl = true } = {}) {
  const query = (search?.value || "").trim().toLowerCase();
  let visible = 0;

  cards.forEach((card) => {
    const matchesSector = activeSector === "all" || card.dataset.sector === activeSector;
    const matchesCountry = activeCountry === "all" || card.dataset.country === activeCountry;
    const matchesQuery = !query || card.textContent.toLowerCase().includes(query);
    const show = matchesSector && matchesCountry && matchesQuery;
    card.hidden = !show;
    if (show) visible += 1;
  });

  if (empty) empty.hidden = visible > 0;

  if (resultsCount) {
    const total = Number(resultsCount.dataset.total || cards.length);
    const zh = resultsCount.dataset.locale === "zh-TW";
    resultsCount.textContent = zh
      ? `顯示 ${visible} / ${total} 筆已驗證事件`
      : `Showing ${visible} of ${total} verified events`;
  }

  const isFiltered = activeSector !== "all" || activeCountry !== "all" || Boolean(query);
  resetButtons.forEach((btn) => {
    if (btn.hasAttribute("data-reset")) btn.hidden = !isFiltered;
  });

  updateControls(query);
  if (pushUrl) syncUrl();
}

function selectSector(sector, { scroll = false, clearOther = false } = {}) {
  activeSector = validSectors.has(sector) ? sector : "all";
  if (clearOther) {
    activeCountry = "all";
    if (search) search.value = "";
  }
  applyFilters();
  if (scroll && latestSection) {
    latestSection.scrollIntoView({ behavior: scrollBehavior(), block: "start" });
  }
}

function resetAll() {
  activeSector = "all";
  activeCountry = "all";
  if (search) search.value = "";
  applyFilters();
}

buttons.forEach((button) => {
  button.addEventListener("click", () => selectSector(button.dataset.filter));
});

breakdownTriggers.forEach((trigger) => {
  trigger.addEventListener("click", () => {
    const target = trigger.dataset.breakdownSector;
    selectSector(activeSector === target ? "all" : target);
  });
});

navSectorLinks.forEach((link) => {
  link.addEventListener("click", (event) => {
    if (!latestSection) return;
    event.preventDefault();
    selectSector(link.dataset.navSector, { scroll: true, clearOther: true });
  });
});

countrySelect?.addEventListener("change", () => {
  activeCountry = validCountries.has(countrySelect.value) ? countrySelect.value : "all";
  applyFilters();
});

search?.addEventListener("input", () => applyFilters());

resetButtons.forEach((btn) => {
  btn.addEventListener("click", resetAll);
});

const params = new URLSearchParams(window.location.search);
const initialSector = params.get("sector");
const initialCountry = params.get("country");
const initialQuery = params.get("q");
if (initialSector && validSectors.has(initialSector)) activeSector = initialSector;
if (initialCountry && validCountries.has(initialCountry)) activeCountry = initialCountry;
if (initialQuery && search) search.value = initialQuery;
applyFilters({ pushUrl: false });
