const STORAGE_KEY = "myDashboard.v3";
const DEFAULT_QUOTES = [
  "Всё важное — в одном месте.",
  "Сегодня можно сделать один точный шаг.",
  "Идея становится делом, когда ей дают время.",
  "Сначала смысл. Потом — форма."
];
const DEFAULT_SUBTITLE = "Открывайте нужные места за один клик.";
const DEFAULT_SECTION = "Панель закладок";


const $ = (selector) => document.querySelector(selector);
const ui = {
  date: $("#date"), moon: $("#moonPhase"), count: $("#cardCount"), sections: $("#sections"), empty: $("#emptyState"),
  filter: $("#cardFilter"), webSearch: $("#webSearch"), dialog: $("#cardDialog"), form: $("#cardForm"),
  dialogTitle: $("#dialogTitle"), title: $("#titleInput"), url: $("#urlInput"), section: $("#sectionSelect"),
  newSectionLabel: $("#newSectionLabel"), newSection: $("#newSectionInput"), error: $("#formError"),
  deleteButton: $("#deleteButton"), toast: $("#toast")
};
const picker = {
  dialog: $("#bookmarksDialog"), search: $("#bookmarkSearch"),
  status: $("#bookmarkStatus"), results: $("#bookmarkResults")
};
const settings = {
  dialog: $("#settingsDialog"), list: $("#quoteList"), count: $("#quoteCount"),
  form: $("#quoteForm"), input: $("#newQuote"), subtitleInput: $("#newQuoteSubtitle"), backdrop: $(".backdrop"),
  preview: $("#backgroundPreview"), status: $("#backgroundStatus"), file: $("#backgroundFile")
};
const projectUi = {
  dialog: $("#projectDialog"), form: $("#projectForm"), title: $("#projectDialogTitle"),
  name: $("#projectNameInput"), error: $("#projectError")
};

let state = { cards: [], sections: [], quotes: [], dailyQuote: null, clocks: [] };
let editingId = null;
let editingProject = null;
let draggedId = null;
let toastTimer;
let allBookmarks = [];
let backgroundUrl = null;

function localDay() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function shuffled(items) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function initializeQuotes(saved) {
  const quotes = Array.isArray(saved?.quotes)
    ? saved.quotes.filter(quote => quote && typeof quote.id === "string" && typeof quote.text === "string" && quote.text.trim()).map(quote => ({
      id: quote.id,
      text: quote.text.trim().slice(0, 180),
      subtitle: typeof quote.subtitle === "string" ? quote.subtitle.trim().slice(0, 180) : DEFAULT_SUBTITLE
    }))
    : [];
  state.quotes = quotes.length ? quotes : DEFAULT_QUOTES.map(text => ({ id: id(), text, subtitle: DEFAULT_SUBTITLE }));
  const validIds = new Set(state.quotes.map(quote => quote.id));
  const daily = saved?.dailyQuote;
  if (daily && validIds.has(daily.currentId)) {
    state.dailyQuote = {
      date: typeof daily.date === "string" ? daily.date : "",
      currentId: daily.currentId,
      remainingIds: Array.isArray(daily.remainingIds) ? daily.remainingIds.filter(item => validIds.has(item) && item !== daily.currentId) : []
    };
  } else {
    const currentId = state.quotes[0].id;
    state.dailyQuote = { date: localDay(), currentId, remainingIds: shuffled(state.quotes.slice(1).map(quote => quote.id)) };
  }
}

function renderQuote() {
  const quote = state.quotes.find(item => item.id === state.dailyQuote?.currentId);
  const phrase = quote?.text || DEFAULT_QUOTES[0];
  const heading = $("#heroTitle");
  const subtitle = $("#heroSubtitle");
  subtitle.textContent = quote?.subtitle || "";
  subtitle.hidden = !quote?.subtitle;
  const dash = phrase.indexOf("—");
  const split = dash >= 0 && dash < phrase.length - 1 ? dash + 1 : phrase.lastIndexOf(" ");
  heading.replaceChildren();
  if (split < 0) {
    heading.textContent = phrase;
  } else {
    heading.append(document.createTextNode(`${phrase.slice(0, split).trimEnd()} `));
    const accent = document.createElement("em");
    accent.textContent = phrase.slice(split).trimStart();
    heading.append(accent);
  }
}

async function chooseDailyQuote(force = false) {
  if (!state.quotes.length) return;
  const today = localDay();
  if (!force && state.dailyQuote?.date === today && state.quotes.some(quote => quote.id === state.dailyQuote.currentId)) {
    renderQuote();
    return;
  }
  const previousId = state.dailyQuote?.currentId;
  const validIds = new Set(state.quotes.map(quote => quote.id));
  let remaining = (state.dailyQuote?.remainingIds || []).filter(item => validIds.has(item) && item !== previousId);
  if (!remaining.length) remaining = shuffled(state.quotes.map(quote => quote.id).filter(item => item !== previousId));
  const currentId = remaining.pop() || previousId || state.quotes[0].id;
  state.dailyQuote = { date: today, currentId, remainingIds: remaining };
  await store();
  renderQuote();
}

function renderQuotesList() {
  settings.count.textContent = `${state.quotes.length}`;
  settings.list.replaceChildren();
  for (const quote of state.quotes) {
    const row = document.createElement("div");
    row.className = `quote-row${quote.id === state.dailyQuote.currentId ? " current" : ""}`;
    const fields = document.createElement("div");
    fields.className = "quote-fields";
    const titleLabel = document.createElement("label");
    titleLabel.textContent = "Крупная фраза";
    const field = document.createElement("textarea");
    field.value = quote.text;
    field.rows = 2;
    field.maxLength = 180;
    titleLabel.append(field);
    const subtitleLabel = document.createElement("label");
    subtitleLabel.textContent = "Подпись под фразой";
    const subtitleField = document.createElement("input");
    subtitleField.type = "text";
    subtitleField.value = quote.subtitle || "";
    subtitleField.maxLength = 180;
    subtitleField.placeholder = "Можно оставить пустой";
    subtitleLabel.append(subtitleField);
    fields.append(titleLabel, subtitleLabel);
    const actions = document.createElement("div");
    actions.className = "quote-row-actions";
    const showToday = document.createElement("button");
    showToday.type = "button";
    showToday.className = "button button-ghost";
    showToday.textContent = quote.id === state.dailyQuote.currentId ? "Сегодня ✓" : "На сегодня";
    showToday.disabled = quote.id === state.dailyQuote.currentId;
    showToday.addEventListener("click", async () => {
      state.dailyQuote = {
        date: localDay(),
        currentId: quote.id,
        remainingIds: state.dailyQuote.remainingIds.filter(item => item !== quote.id)
      };
      await store(); renderQuote(); renderQuotesList(); showToast("Фраза на сегодня выбрана");
    });
    const save = document.createElement("button");
    save.type = "button";
    save.className = "button button-ghost";
    save.textContent = "Сохранить";
    save.addEventListener("click", async () => {
      const text = field.value.trim();
      if (!text) return showToast("Фраза не может быть пустой");
      quote.text = text;
      quote.subtitle = subtitleField.value.trim();
      await store(); renderQuote(); showToast("Фраза сохранена");
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "button button-danger";
    remove.textContent = "Удалить";
    remove.addEventListener("click", async () => {
      if (state.quotes.length === 1) return showToast("Оставьте хотя бы одну фразу");
      state.quotes = state.quotes.filter(item => item.id !== quote.id);
      state.dailyQuote.remainingIds = state.dailyQuote.remainingIds.filter(item => item !== quote.id);
      if (state.dailyQuote.currentId === quote.id) {
        state.dailyQuote.currentId = state.quotes[0].id;
        state.dailyQuote.date = "";
        await chooseDailyQuote();
      } else {
        await store();
      }
      renderQuotesList(); renderQuote(); showToast("Фраза удалена");
    });
    actions.append(showToday, save, remove);
    row.append(fields, actions);
    settings.list.append(row);
  }
}

function openAssetDatabase() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("myDashboardAssets", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("images");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function backgroundRecord(method, value) {
  const db = await openAssetDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction("images", method === "get" ? "readonly" : "readwrite");
      const request = transaction.objectStore("images")[method](...(method === "put" ? [value, "background"] : ["background"]));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      transaction.onerror = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

function showBackground(blob) {
  if (backgroundUrl) URL.revokeObjectURL(backgroundUrl);
  backgroundUrl = blob ? URL.createObjectURL(blob) : null;
  const image = backgroundUrl ? `url("${backgroundUrl}")` : "";
  settings.backdrop.style.backgroundImage = image;
  settings.preview.style.backgroundImage = image;
  settings.status.textContent = blob ? "Сейчас: ваша картинка" : "Сейчас: северное сияние";
}

async function loadBackground() {
  try { showBackground(await backgroundRecord("get")); }
  catch { showToast("Не удалось загрузить фон"); }
}

function id() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function normalizeUrl(value) {
  const raw = value.trim();
  if (!raw) return null;
  try {
    const parsed = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) return null;
    return parsed.href;
  } catch { return null; }
}

function domain(url) {
  try { return new URL(url).hostname.replace(/^www\./, ""); }
  catch { return ""; }
}

function sectionNames() {
  return [...new Set([...state.sections, ...state.cards.map(card => card.section)])].filter(Boolean);
}

function store() {
  if (globalThis.chrome?.storage?.local) {
    return new Promise(resolve => chrome.storage.local.set({ [STORAGE_KEY]: state }, resolve));
  }
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  return Promise.resolve();
}

function load() {
  if (globalThis.chrome?.storage?.local) {
    return new Promise(resolve => chrome.storage.local.get(STORAGE_KEY, data => resolve(data[STORAGE_KEY] || null)));
  }
  try { return Promise.resolve(JSON.parse(localStorage.getItem(STORAGE_KEY))); }
  catch { return Promise.resolve(null); }
}

function getBookmarks({ all = false } = {}) {
  if (!globalThis.chrome?.bookmarks?.getTree) return Promise.resolve([]);
  return new Promise(resolve => {
    chrome.bookmarks.getTree(tree => {
      if (chrome.runtime.lastError || !tree?.length) return resolve([]);
      const root = tree[0];
      const bar = root.children?.find(node => node.id === "1") || root.children?.[0];
      const result = [];
      function collect(nodes, section) {
        for (const node of nodes || []) {
          if (node.url) {
            const url = normalizeUrl(node.url);
            if (url) result.push({ title: node.title.trim() || domain(url), url, section });
          } else if (all && node.children) {
            collect(node.children, node.title.trim() || section);
          }
        }
      }
      collect(all ? root.children : (bar?.children || []).filter(node => node.url).slice(0, 16), DEFAULT_SECTION);
      resolve(result);
    });
  });
}

async function importBookmarks({ silent = false } = {}) {
  const bookmarks = await getBookmarks();
  const existing = new Set(state.cards.map(card => card.url));
  let added = 0;
  for (const bookmark of bookmarks) {
    if (existing.has(bookmark.url)) continue;
    existing.add(bookmark.url);
    state.cards.push({ ...bookmark, id: id() });
    if (!state.sections.includes(bookmark.section)) state.sections.push(bookmark.section);
    added++;
  }
  if (added) { await store(); render(); }
  if (!silent) showToast(added ? `Добавлено карточек: ${added}` : "Новых закладок не найдено");
  return added;
}

function createCard(card) {
  const wrapper = document.createElement("article");
  wrapper.className = "link-card";
  wrapper.draggable = true;
  wrapper.dataset.id = card.id;
  const anchor = document.createElement("a");
  anchor.className = "card-link";
  anchor.href = card.url;
  anchor.title = `${card.title} — ${card.url}`;
  const icon = document.createElement("span");
  icon.className = "card-icon";
  icon.textContent = "✦";
  icon.setAttribute("aria-hidden", "true");
  const text = document.createElement("span");
  const title = document.createElement("span");
  title.className = "card-title";
  title.textContent = card.title;
  const host = document.createElement("span");
  host.className = "card-domain";
  host.textContent = domain(card.url);
  text.append(title, host);
  anchor.append(icon, text);
  const edit = document.createElement("button");
  edit.className = "card-edit";
  edit.type = "button";
  edit.title = `Изменить ${card.title}`;
  edit.setAttribute("aria-label", `Изменить ${card.title}`);
  edit.textContent = "⋯";
  edit.addEventListener("click", () => openDialog(card));
  wrapper.append(anchor, edit);
  wrapper.addEventListener("dragstart", event => {
    draggedId = card.id;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", card.id);
    requestAnimationFrame(() => wrapper.classList.add("dragging"));
  });
  wrapper.addEventListener("dragend", () => {
    draggedId = null;
    document.querySelectorAll(".dragging,.drop-target").forEach(el => el.classList.remove("dragging", "drop-target"));
  });
  wrapper.addEventListener("dragover", event => {
    if (!draggedId || draggedId === card.id) return;
    event.preventDefault();
    wrapper.classList.add("drop-target");
  });
  wrapper.addEventListener("dragleave", () => wrapper.classList.remove("drop-target"));
  wrapper.addEventListener("drop", async event => {
    event.preventDefault();
    event.stopPropagation();
    wrapper.classList.remove("drop-target");
    if (!draggedId || draggedId === card.id) return;
    const from = state.cards.findIndex(item => item.id === draggedId);
    if (from < 0) return;
    const [moved] = state.cards.splice(from, 1);
    moved.section = card.section;
    const to = state.cards.findIndex(item => item.id === card.id);
    state.cards.splice(to, 0, moved);
    await store(); render();
  });
  return wrapper;
}

function render() {
  const query = ui.filter.value.trim().toLocaleLowerCase("ru");
  const filtered = state.cards.filter(card => `${card.title} ${card.url} ${card.section}`.toLocaleLowerCase("ru").includes(query));
  ui.count.textContent = state.cards.length;
  ui.sections.replaceChildren();
  for (const section of sectionNames()) {
    const cards = filtered.filter(card => card.section === section);
    if (!cards.length && query) continue;
    const group = document.createElement("section");
    group.className = "group";
    const head = document.createElement("div");
    head.className = "group-head";
    const title = document.createElement("h3");
    title.className = "group-title";
    title.textContent = section;
    const count = document.createElement("span");
    count.className = "group-count";
    count.textContent = `${cards.length}`;
    const rename = document.createElement("button");
    rename.type = "button";
    rename.className = "project-rename";
    rename.textContent = "✎";
    rename.title = `Переименовать проект ${section}`;
    rename.setAttribute("aria-label", rename.title);
    rename.addEventListener("click", () => openProjectDialog(section));
    const projectControls = document.createElement("div");
    projectControls.className = "project-controls";
    projectControls.append(count, rename);
    head.append(title, projectControls);
    const grid = document.createElement("div");
    grid.className = "card-grid";
    cards.forEach(card => grid.append(createCard(card)));
    if (!cards.length) {
      const empty = document.createElement("button");
      empty.type = "button";
      empty.className = "project-empty";
      empty.textContent = "＋ Добавить карточку в проект";
      empty.addEventListener("click", () => openDialog(null, section));
      grid.append(empty);
    }
    group.append(head, grid);
    group.addEventListener("dragover", event => {
      if (!draggedId || state.cards.find(card => card.id === draggedId)?.section === section) return;
      event.preventDefault();
      group.classList.add("project-drop-target");
    });
    group.addEventListener("dragleave", event => { if (!group.contains(event.relatedTarget)) group.classList.remove("project-drop-target"); });
    group.addEventListener("drop", async event => {
      event.preventDefault();
      group.classList.remove("project-drop-target");
      const card = state.cards.find(item => item.id === draggedId);
      if (!card || card.section === section) return;
      card.section = section;
      await store(); render(); showToast(`Карточка перемещена в «${section}»`);
    });
    ui.sections.append(group);
  }
  ui.empty.hidden = filtered.length > 0 || (!query && sectionNames().length > 0);
}

function fillSections(selected) {
  ui.section.replaceChildren();
  const names = sectionNames();
  if (!names.length) names.push("Мой проект");
  if (selected && !names.includes(selected)) names.push(selected);
  for (const name of names) {
    const option = document.createElement("option");
    option.value = name;
    option.textContent = name;
    ui.section.append(option);
  }
  const addOption = document.createElement("option");
  addOption.value = "__new__";
  addOption.textContent = "＋ Новый проект";
  ui.section.append(addOption);
  ui.section.value = selected || names[0];
  ui.newSectionLabel.hidden = ui.section.value !== "__new__";
}

function openDialog(card = null, selectedProject = null) {
  editingId = card?.id || null;
  ui.form.reset();
  ui.error.hidden = true;
  ui.dialogTitle.textContent = card ? "Изменить карточку" : "Новая карточка";
  ui.deleteButton.hidden = !card;
  ui.title.value = card?.title || "";
  ui.url.value = card?.url || "";
  fillSections(card?.section || selectedProject);
  ui.dialog.showModal();
  ui.title.focus();
}

function closeDialog() { ui.dialog.close(); editingId = null; }

function openProjectDialog(name = null) {
  editingProject = name;
  projectUi.form.reset();
  projectUi.error.hidden = true;
  projectUi.title.textContent = name ? "Переименовать проект" : "Новый проект";
  projectUi.name.value = name || "";
  projectUi.dialog.showModal();
  projectUi.name.focus();
}

function closeProjectDialog() { projectUi.dialog.close(); editingProject = null; }

async function saveProject(event) {
  event.preventDefault();
  const name = projectUi.name.value.trim();
  const wasRenaming = Boolean(editingProject);
  if (!name) {
    projectUi.error.textContent = "Введите название проекта.";
    projectUi.error.hidden = false;
    return;
  }
  if (sectionNames().some(existing => existing !== editingProject && existing.toLocaleLowerCase("ru") === name.toLocaleLowerCase("ru"))) {
    projectUi.error.textContent = "Проект с таким названием уже есть.";
    projectUi.error.hidden = false;
    return;
  }
  if (editingProject) {
    state.sections = state.sections.map(existing => existing === editingProject ? name : existing);
    state.cards.forEach(card => { if (card.section === editingProject) card.section = name; });
    if (!state.sections.includes(name)) state.sections.push(name);
  } else {
    state.sections.push(name);
  }
  await store();
  closeProjectDialog(); render();
  showToast(wasRenaming ? "Проект переименован" : "Проект создан");
}

async function saveCard(event) {
  event.preventDefault();
  const title = ui.title.value.trim();
  const url = normalizeUrl(ui.url.value);
  const section = ui.section.value === "__new__" ? ui.newSection.value.trim() : ui.section.value;
  if (!title || !url || !section) {
    ui.error.textContent = "Заполните название, корректную ссылку и проект.";
    ui.error.hidden = false;
    return;
  }
  if (ui.section.value === "__new__" && sectionNames().some(name => name.toLocaleLowerCase("ru") === section.toLocaleLowerCase("ru"))) {
    ui.error.textContent = "Такой проект уже есть — выберите его в списке.";
    ui.error.hidden = false;
    return;
  }
  if (editingId) {
    const card = state.cards.find(item => item.id === editingId);
    if (card) Object.assign(card, { title, url, section });
  } else {
    state.cards.push({ id: id(), title, url, section });
  }
  if (!state.sections.includes(section)) state.sections.push(section);
  await store();
  closeDialog(); render();
  showToast("Карточка сохранена");
}

function showToast(message) {
  clearTimeout(toastTimer);
  ui.toast.textContent = message;
  ui.toast.classList.add("show");
  toastTimer = setTimeout(() => ui.toast.classList.remove("show"), 3000);
}

function renderBookmarkResults() {
  const query = picker.search.value.trim().toLocaleLowerCase("ru");
  const matching = allBookmarks.filter(item => `${item.title} ${item.url} ${item.section}`.toLocaleLowerCase("ru").includes(query));
  picker.status.textContent = `Найдено: ${matching.length}. Показаны первые ${Math.min(matching.length, 40)}.`;
  picker.results.replaceChildren();
  const existing = new Set(state.cards.map(card => card.url));
  for (const bookmark of matching.slice(0, 40)) {
    const row = document.createElement("div");
    row.className = "bookmark-row";
    const info = document.createElement("div");
    info.className = "bookmark-info";
    const title = document.createElement("strong");
    title.textContent = bookmark.title;
    const detail = document.createElement("small");
    detail.textContent = `${bookmark.section} · ${domain(bookmark.url)}`;
    info.append(title, detail);
    const add = document.createElement("button");
    add.type = "button";
    add.className = "button button-ghost";
    add.textContent = existing.has(bookmark.url) ? "Добавлена" : "Добавить";
    add.disabled = existing.has(bookmark.url);
    add.addEventListener("click", async () => {
      state.cards.push({ ...bookmark, id: id(), section: state.sections[0] || "Мой проект" });
      await store(); render(); renderBookmarkResults(); showToast("Закладка добавлена");
    });
    row.append(info, add);
    picker.results.append(row);
  }
}

async function openBookmarkPicker() {
  picker.search.value = "";
  picker.status.textContent = "Загружаю закладки…";
  picker.results.replaceChildren();
  picker.dialog.showModal();
  allBookmarks = await getBookmarks({ all: true });
  renderBookmarkResults();
  picker.search.focus();
}

function updateDate() {
  const now = new Date();
  ui.date.textContent = new Intl.DateTimeFormat("ru", { weekday: "long", day: "numeric", month: "long" }).format(now);
  const { symbol, label } = moonPhase(now);
  ui.moon.textContent = `${symbol} ${label}`;
  ui.moon.setAttribute("aria-label", `Фаза Луны: ${label}`);
  renderWorldClocks(now);
}

function scheduleMinuteUpdate() {
  const now = new Date();
  const untilNextMinute = (60 - now.getSeconds()) * 1000 - now.getMilliseconds() + 30;
  setTimeout(() => {
    updateDate();
    chooseDailyQuote();
    scheduleMinuteUpdate();
  }, untilNextMinute);
}

function moonPhase(date) {
  // Approximate Sun and Moon ecliptic longitudes, counted from J2000.0.
  const days = (date.getTime() - Date.UTC(2000, 0, 1, 12)) / 86400000;
  const sin = degrees => Math.sin(degrees * Math.PI / 180);
  const sunMeanAnomaly = 357.5291 + 0.98560028 * days;
  const sunLongitude = 280.46646 + 0.98564736 * days
    + 1.9148 * sin(sunMeanAnomaly) + 0.0200 * sin(2 * sunMeanAnomaly);
  const moonMeanAnomaly = 134.963 + 13.064993 * days;
  const elongation = 297.850 + 12.190749 * days;
  const latitudeArgument = 93.272 + 13.229350 * days;
  const moonLongitude = 218.316 + 13.176396 * days
    + 6.289 * sin(moonMeanAnomaly)
    + 1.274 * sin(2 * elongation - moonMeanAnomaly)
    + 0.658 * sin(2 * elongation)
    + 0.214 * sin(2 * moonMeanAnomaly)
    - 0.186 * sin(sunMeanAnomaly)
    - 0.114 * sin(2 * latitudeArgument);
  const angle = ((moonLongitude - sunLongitude) % 360 + 360) % 360;
  if (angle < 6 || angle >= 354) return { symbol: "🌑", label: "Новолуние" };
  if (angle < 84) return { symbol: "🌒", label: "Растущий серп" };
  if (angle < 96) return { symbol: "🌓", label: "Первая четверть" };
  if (angle < 174) return { symbol: "🌔", label: "Растущая Луна" };
  if (angle < 186) return { symbol: "🌕", label: "Полнолуние" };
  if (angle < 264) return { symbol: "🌖", label: "Убывающая Луна" };
  if (angle < 276) return { symbol: "🌗", label: "Последняя четверть" };
  return { symbol: "🌘", label: "Убывающий серп" };
}

function readAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function buildBackup() {
  const image = await backgroundRecord("get");
  return { format: "my-dashboard-backup", version: 1, saved: new Date().toISOString(), state, background: image ? await readAsDataUrl(image) : null };
}

async function exportData() {
  try {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(await buildBackup())], { type: "application/json" }));
    link.download = `moi-pult-${localDay()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    showToast(`Сохранено карточек: ${state.cards.length}`);
  } catch { showToast("Не удалось сохранить файл"); }
}

async function applyBackup(data) {
  const saved = data?.state;
  if (data?.format !== "my-dashboard-backup" || !Array.isArray(saved?.cards) || !Array.isArray(saved?.sections)) throw new Error("format");
  state = {
    cards: saved.cards.filter(card => card.id && card.title && normalizeUrl(card.url) && card.section),
    sections: saved.sections.filter(section => typeof section === "string"),
    quotes: [], dailyQuote: null
  };
  initializeClocks(saved);
  initializeQuotes(saved);
  await store();
  if (typeof data.background === "string" && data.background.startsWith("data:image/")) {
    const [head, body] = data.background.split(",");
    const bytes = Uint8Array.from(atob(body), char => char.charCodeAt(0));
    await backgroundRecord("put", new Blob([bytes], { type: head.slice(5).split(";")[0] }));
  } else {
    await backgroundRecord("delete");
  }
  await chooseDailyQuote();
  await loadBackground();
  renderClockSettings();
  renderQuotesList();
  render();
}

async function init() {
  updateDate();
  const saved = await load();
  if (saved && Array.isArray(saved.cards) && Array.isArray(saved.sections)) {
    state = {
      cards: saved.cards.filter(card => card.id && card.title && normalizeUrl(card.url) && card.section),
      sections: saved.sections.filter(section => typeof section === "string"),
      quotes: [], dailyQuote: null
    };
  } else {
    state.cards = [];
    state.sections = ["Мой проект"];
    await store();
  }
  initializeClocks(saved);
  initializeQuotes(saved);
  await store();
  await chooseDailyQuote();
  await loadBackground();
  render();
}

$("#addButton").addEventListener("click", () => openDialog());
$("#exportData").addEventListener("click", exportData);
$("#importFile").addEventListener("change", async event => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  if (!confirm("Заменить проекты, карточки, часы, фразы и фон содержимым файла?")) return;
  try { await applyBackup(JSON.parse(await file.text())); showToast(`Загружено карточек: ${state.cards.length}`); }
  catch { showToast("Этот файл не подходит"); }
});
$("#addProjectButton").addEventListener("click", () => openProjectDialog());
$("#closeProjectDialog").addEventListener("click", closeProjectDialog);
$("#cancelProject").addEventListener("click", closeProjectDialog);
projectUi.dialog.addEventListener("click", event => { if (event.target === projectUi.dialog) closeProjectDialog(); });
projectUi.form.addEventListener("submit", saveProject);
$("#emptyAddButton").addEventListener("click", () => openDialog());
$("#importButton").addEventListener("click", openBookmarkPicker);
$("#settingsButton").addEventListener("click", () => {
  renderClockSettings();
  renderQuotesList();
  settings.dialog.showModal();
  $("#closeSettings").focus();
});
$("#closeSettings").addEventListener("click", () => settings.dialog.close());
settings.dialog.addEventListener("click", event => { if (event.target === settings.dialog) settings.dialog.close(); });
$("#nextQuoteButton").addEventListener("click", async () => {
  if (state.quotes.length < 2) return showToast("Добавьте ещё одну фразу в настройках");
  await chooseDailyQuote(true);
  showToast("Фраза на сегодня обновлена");
});
settings.form.addEventListener("submit", async event => {
  event.preventDefault();
  const text = settings.input.value.trim();
  if (!text) return;
  const quote = { id: id(), text, subtitle: settings.subtitleInput.value.trim() };
  state.quotes.push(quote);
  state.dailyQuote.remainingIds.push(quote.id);
  await store();
  settings.input.value = "";
  settings.subtitleInput.value = "";
  renderQuotesList();
  showToast("Фраза добавлена");
});
settings.file.addEventListener("change", async () => {
  const file = settings.file.files?.[0];
  if (!file) return;
  if (!file.type.startsWith("image/") || file.size > 25 * 1024 * 1024) {
    showToast("Выберите картинку до 25 МБ");
    settings.file.value = "";
    return;
  }
  try {
    await backgroundRecord("put", file);
    showBackground(file);
    showToast("Картинка сохранена");
  } catch { showToast("Не удалось сохранить картинку"); }
  settings.file.value = "";
});
$("#resetBackground").addEventListener("click", async () => {
  try {
    await backgroundRecord("delete");
    showBackground(null);
    showToast("Северное сияние возвращено");
  } catch { showToast("Не удалось вернуть фон"); }
});
$("#closeBookmarks").addEventListener("click", () => picker.dialog.close());
picker.dialog.addEventListener("click", event => { if (event.target === picker.dialog) picker.dialog.close(); });
picker.search.addEventListener("input", renderBookmarkResults);
$("#closeDialog").addEventListener("click", closeDialog);
$("#cancelButton").addEventListener("click", closeDialog);
ui.dialog.addEventListener("click", event => { if (event.target === ui.dialog) closeDialog(); });
ui.section.addEventListener("change", () => { ui.newSectionLabel.hidden = ui.section.value !== "__new__"; if (!ui.newSectionLabel.hidden) ui.newSection.focus(); });
ui.form.addEventListener("submit", saveCard);
ui.deleteButton.addEventListener("click", async () => {
  state.cards = state.cards.filter(card => card.id !== editingId);
  await store(); closeDialog(); render(); showToast("Карточка удалена");
});
ui.filter.addEventListener("input", render);
$("#webSearchForm").addEventListener("submit", event => {
  event.preventDefault();
  const query = ui.webSearch.value.trim();
  if (query) location.href = `https://www.google.com/search?q=${encodeURIComponent(query)}`;
});
document.addEventListener("keydown", event => {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault(); ui.filter.focus(); ui.filter.select();
  }
  if (event.key === "Escape" && document.activeElement === ui.filter) { ui.filter.value = ""; render(); ui.filter.blur(); }
});

const POPULAR_ZONES = [
  ["local", "Местное время"],
  ["Europe/Belgrade", "Белград / Нови-Сад"],
  ["Europe/Moscow", "Москва"],
  ["Asia/Yekaterinburg", "Екатеринбург / Сургут"],
  ["Asia/Novosibirsk", "Новосибирск"],
  ["Europe/London", "Лондон"],
  ["Europe/Paris", "Париж"],
  ["Europe/Berlin", "Берлин"],
  ["Asia/Tbilisi", "Тбилиси"],
  ["Asia/Dubai", "Дубай"],
  ["Asia/Bangkok", "Бангкок"],
  ["Asia/Tokyo", "Токио"],
  ["America/New_York", "Нью-Йорк"],
  ["America/Los_Angeles", "Лос-Анджелес"]
];

function validClockZone(zone) {
  if (zone === "local") return true;
  if (typeof zone !== "string" || !zone) return false;
  try { new Intl.DateTimeFormat("ru", { timeZone: zone }); return true; }
  catch { return false; }
}

function initializeClocks(saved) {
  state.clocks = Array.isArray(saved?.clocks)
    ? saved.clocks.filter(clock => clock && validClockZone(clock.zone)).slice(0, 12).map(clock => ({
      id: typeof clock.id === "string" ? clock.id : id(),
      zone: clock.zone,
      name: typeof clock.name === "string" && clock.name.trim() ? clock.name.trim().slice(0, 40) : clock.zone === "local" ? "Местное время" : clock.zone
    }))
    : [{ id: id(), zone: "local", name: "Местное время" }];
  renderWorldClocks();
}

function renderWorldClocks(now = new Date()) {
  const container = $(".world-clocks");
  container.replaceChildren();
  container.hidden = !state.clocks?.length;
  for (const clock of state.clocks || []) {
    const item = document.createElement("span");
    item.className = "world-clock";
    item.title = clock.zone === "local" ? "Часовой пояс устройства" : clock.zone;
    const name = document.createElement("span");
    name.textContent = clock.name;
    const time = document.createElement("time");
    time.textContent = new Intl.DateTimeFormat("ru-RU", {
      timeZone: clock.zone === "local" ? undefined : clock.zone,
      hour: "2-digit", minute: "2-digit", hourCycle: "h23"
    }).format(now);
    time.dateTime = now.toISOString();
    item.append(name, time);
    container.append(item);
  }
}

function renderClockSettings() {
  const list = $("#clockList");
  list.replaceChildren();
  if (!state.clocks.length) {
    const empty = document.createElement("p");
    empty.className = "settings-note";
    empty.textContent = "Часы скрыты. Добавьте город, чтобы показать его время.";
    list.append(empty);
  }
  for (const clock of state.clocks) {
    const row = document.createElement("div");
    row.className = "clock-row";
    const label = document.createElement("label");
    label.textContent = clock.zone === "local" ? "Время устройства" : clock.zone;
    const name = document.createElement("input");
    name.value = clock.name;
    name.maxLength = 40;
    label.append(name);
    const save = document.createElement("button");
    save.type = "button";
    save.className = "button button-ghost";
    save.textContent = "Сохранить";
    save.addEventListener("click", async () => {
      if (!name.value.trim()) return showToast("Введите название часов");
      clock.name = name.value.trim().slice(0, 40);
      await store(); renderWorldClocks(); showToast("Название часов сохранено");
    });
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "button button-danger";
    remove.textContent = "Удалить";
    remove.setAttribute("aria-label", `Удалить часы: ${clock.name}`);
    remove.addEventListener("click", async () => {
      state.clocks = state.clocks.filter(item => item !== clock);
      await store(); renderWorldClocks(); renderClockSettings();
    });
    row.append(label, save, remove);
    list.append(row);
  }
  const select = $("#clockZone");
  if (!select.children.length) {
    const popular = new Set(POPULAR_ZONES.map(([zone]) => zone));
    const zones = [...POPULAR_ZONES, ...(Intl.supportedValuesOf?.("timeZone") || []).filter(zone => !popular.has(zone)).map(zone => [zone, zone.replaceAll("_", " ")])];
    for (const [zone, title] of zones) {
      if (!validClockZone(zone)) continue;
      const option = document.createElement("option");
      option.value = zone;
      option.textContent = title;
      select.append(option);
    }
  }
}

$("#clockForm").addEventListener("submit", async event => {
  event.preventDefault();
  const zone = $("#clockZone").value;
  if (!validClockZone(zone)) return showToast("Выберите часовой пояс");
  if (state.clocks.length >= 12) return showToast("Можно добавить до 12 часов");
  const defaultName = POPULAR_ZONES.find(([value]) => value === zone)?.[1] || zone.split("/").pop().replaceAll("_", " ");
  state.clocks.push({ id: id(), zone, name: $("#clockName").value.trim().slice(0, 40) || defaultName });
  await store();
  $("#clockName").value = "";
  renderWorldClocks(); renderClockSettings(); showToast("Часы добавлены");
});

init();
scheduleMinuteUpdate();
