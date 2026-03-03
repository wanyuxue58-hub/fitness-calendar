const STORAGE_KEY = "fitness_checkin_calendar_v1";

/** @typedef {{id:string,name:string,icon:string,color:string,desc:string}} Plan */

/** @type {Plan[]} */
const PLANS = [
  { id: "glutes_legs", name: "臀腿", icon: "🍑", color: "#ff7ab6", desc: "深蹲/硬拉/臀桥" },
  { id: "chest_shoulders", name: "胸肩", icon: "🏋️", color: "#7c5cff", desc: "卧推/推举/飞鸟" },
  { id: "back", name: "背部", icon: "🧗", color: "#22c55e", desc: "划船/引体/下拉" },
  { id: "cardio", name: "有氧", icon: "🏃", color: "#00d2ff", desc: "跑步/骑行/爬坡" },
  { id: "core", name: "核心", icon: "🧘", color: "#f59e0b", desc: "卷腹/平板/抗旋" },
  { id: "rest", name: "休息", icon: "🛌", color: "#94a3b8", desc: "恢复/拉伸/睡眠" },
];

const $ = (sel) => /** @type {HTMLElement} */ (document.querySelector(sel));

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toISODateLocal(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function parseISODate(iso) {
  const [y, m, d] = iso.split("-").map((x) => Number(x));
  return new Date(y, m - 1, d);
}

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function startOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function endOfMonth(d) {
  return new Date(d.getFullYear(), d.getMonth() + 1, 0);
}

function mondayIndex(jsDay) {
  // JS: 0=Sun..6=Sat  ->  0=Mon..6=Sun
  return (jsDay + 6) % 7;
}

function formatCNDate(iso) {
  const d = parseISODate(iso);
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`;
}

function loadData() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { byDate: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return { byDate: {} };
    if (!parsed.byDate || typeof parsed.byDate !== "object") return { byDate: {} };
    return parsed;
  } catch {
    return { byDate: {} };
  }
}

function saveData(data) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

function getSelectedPlanIds(data, iso) {
  const v = data.byDate?.[iso];
  if (!Array.isArray(v)) return [];
  return v.filter((x) => typeof x === "string");
}

function setSelectedPlanIds(data, iso, planIds) {
  const uniq = Array.from(new Set(planIds));
  if (uniq.length === 0) {
    delete data.byDate[iso];
  } else {
    data.byDate[iso] = uniq;
  }
}

function ensureDataShape(data) {
  if (!data.byDate) data.byDate = {};
  return data;
}

function buildLegend() {
  const legend = $("#legend");
  legend.innerHTML = "";
  for (const p of PLANS) {
    const item = document.createElement("div");
    item.className = "legendItem";
    const dot = document.createElement("span");
    dot.className = "legendDot";
    dot.style.background = p.color;
    const text = document.createElement("span");
    text.textContent = `${p.icon} ${p.name}`;
    item.append(dot, text);
    legend.appendChild(item);
  }
}

function renderCalendar(viewDate, data) {
  const monthTitle = $("#monthTitle");
  monthTitle.textContent = `${viewDate.getFullYear()}年 ${viewDate.getMonth() + 1}月`;

  const grid = $("#daysGrid");
  grid.innerHTML = "";

  const first = startOfMonth(viewDate);
  const last = endOfMonth(viewDate);

  // grid starts Monday
  const startOffset = mondayIndex(first.getDay());
  const start = new Date(first);
  start.setDate(first.getDate() - startOffset);

  const endOffset = 6 - mondayIndex(last.getDay());
  const end = new Date(last);
  end.setDate(last.getDate() + endOffset);

  const todayISO = toISODateLocal(new Date());
  const month = viewDate.getMonth();

  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    const iso = toISODateLocal(d);
    const isOutside = d.getMonth() !== month;
    const isToday = iso === todayISO;

    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "day" + (isOutside ? " is-outside" : "") + (isToday ? " is-today" : "");
    btn.dataset.iso = iso;
    btn.setAttribute("role", "gridcell");
    btn.setAttribute("aria-label", `${formatCNDate(iso)} 打卡`);

    const top = document.createElement("div");
    top.className = "day__top";

    const dayNum = document.createElement("div");
    dayNum.className = "dayNum";
    dayNum.textContent = String(d.getDate());

    const meta = document.createElement("div");
    meta.className = "dayMeta";
    meta.textContent = isToday ? "今天" : "";

    top.append(dayNum, meta);

    const badges = document.createElement("div");
    badges.className = "badges";

    const selected = getSelectedPlanIds(data, iso);
    for (const planId of selected) {
      const plan = PLANS.find((p) => p.id === planId);
      if (!plan) continue;
      const badge = document.createElement("div");
      badge.className = "badge";
      const icon = document.createElement("span");
      icon.className = "badge__icon";
      icon.style.background = plan.color + "22";
      icon.style.border = "1px solid " + plan.color + "55";
      icon.textContent = plan.icon;
      const text = document.createElement("span");
      text.className = "badge__text";
      text.textContent = plan.name;
      badge.append(icon, text);
      badges.appendChild(badge);
    }

    btn.append(top, badges);
    grid.appendChild(btn);
  }
}

function computeStats(data, scope, viewDate) {
  /** @type {Record<string, number>} */
  const counts = {};
  for (const p of PLANS) counts[p.id] = 0;

  const entries = Object.entries(data.byDate || {});
  const range = scope === "month" ? { start: startOfMonth(viewDate), end: endOfMonth(viewDate) } : null;

  for (const [iso, planIds] of entries) {
    if (!Array.isArray(planIds)) continue;
    if (range) {
      const d = startOfDay(parseISODate(iso));
      if (d < range.start || d > range.end) continue;
    }
    for (const pid of planIds) {
      if (typeof pid !== "string") continue;
      if (counts[pid] == null) counts[pid] = 0;
      counts[pid] += 1;
    }
  }

  const totalDays = new Set(
    entries
      .filter(([iso, planIds]) => Array.isArray(planIds) && planIds.length > 0)
      .filter(([iso]) => {
        if (!range) return true;
        const d = startOfDay(parseISODate(iso));
        return d >= range.start && d <= range.end;
      })
      .map(([iso]) => iso),
  ).size;

  const totalSelections = Object.values(counts).reduce((a, b) => a + b, 0);
  return { counts, totalDays, totalSelections };
}

function renderStats(data, scope, viewDate) {
  const { counts, totalDays, totalSelections } = computeStats(data, scope, viewDate);

  const scopeText = scope === "month" ? "本月" : "全部";
  $("#statsSummary").textContent = `${scopeText}已打卡 ${totalDays} 天 · 记录 ${totalSelections} 次计划`;

  const list = $("#statsList");
  list.innerHTML = "";

  const sorted = [...PLANS].sort((a, b) => (counts[b.id] || 0) - (counts[a.id] || 0));
  for (const p of sorted) {
    const c = counts[p.id] || 0;
    const row = document.createElement("div");
    row.className = "statRow";

    const left = document.createElement("div");
    left.className = "statLeft";
    const icon = document.createElement("div");
    icon.className = "statIcon";
    icon.style.background = p.color + "1f";
    icon.style.borderColor = p.color + "55";
    icon.textContent = p.icon;

    const textWrap = document.createElement("div");
    const name = document.createElement("div");
    name.className = "statName";
    name.textContent = p.name;
    const sub = document.createElement("div");
    sub.className = "statSub";
    sub.textContent = p.desc;
    textWrap.append(name, sub);

    left.append(icon, textWrap);

    const count = document.createElement("div");
    count.className = "statCount";
    count.textContent = String(c);

    row.append(left, count);
    list.appendChild(row);
  }
}

function renderTodayQuick(data) {
  const todayISO = toISODateLocal(new Date());
  const card = $("#todayCard");
  const selected = getSelectedPlanIds(data, todayISO);

  const top = document.createElement("div");
  top.className = "todayCard__top";

  const title = document.createElement("div");
  title.className = "todayCard__title";
  title.textContent = selected.length ? "今天已选择" : "今天还没打卡";

  const date = document.createElement("div");
  date.className = "todayCard__date";
  date.textContent = formatCNDate(todayISO);

  top.append(title, date);

  const badges = document.createElement("div");
  badges.className = "todayCard__badges";

  if (!selected.length) {
    const tip = document.createElement("div");
    tip.style.color = "rgba(255,255,255,0.70)";
    tip.style.fontSize = "13px";
    tip.textContent = "点击日历里的“今天”，选择训练计划。";
    badges.appendChild(tip);
  } else {
    for (const pid of selected) {
      const p = PLANS.find((x) => x.id === pid);
      if (!p) continue;
      const b = document.createElement("div");
      b.className = "badge";
      const i = document.createElement("span");
      i.className = "badge__icon";
      i.style.background = p.color + "22";
      i.style.border = "1px solid " + p.color + "55";
      i.textContent = p.icon;
      const t = document.createElement("span");
      t.className = "badge__text";
      t.textContent = p.name;
      b.append(i, t);
      badges.appendChild(b);
    }
  }

  card.innerHTML = "";
  card.append(top, badges);
  card.onclick = () => openPlanModal(todayISO);
  card.setAttribute("role", "button");
  card.tabIndex = 0;
  card.onkeydown = (e) => {
    if (e.key === "Enter" || e.key === " ") openPlanModal(todayISO);
  };
}

let viewDate = startOfMonth(new Date());
let data = ensureDataShape(loadData());
let statsScope = "month"; // "month" | "all"
let activeISO = null;

function refresh() {
  renderCalendar(viewDate, data);
  renderStats(data, statsScope, viewDate);
  renderTodayQuick(data);
}

function toggleScope(next) {
  statsScope = next;
  $("#scopeMonthBtn").classList.toggle("is-active", statsScope === "month");
  $("#scopeAllBtn").classList.toggle("is-active", statsScope === "all");
  renderStats(data, statsScope, viewDate);
}

function buildPlanGrid(selectedIds) {
  const grid = $("#planGrid");
  grid.innerHTML = "";

  for (const p of PLANS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "planBtn" + (selectedIds.includes(p.id) ? " is-selected" : "");
    btn.dataset.planId = p.id;

    const icon = document.createElement("div");
    icon.className = "planIcon";
    icon.style.background = p.color + "1f";
    icon.style.borderColor = p.color + "55";
    icon.textContent = p.icon;

    const text = document.createElement("div");
    const name = document.createElement("div");
    name.className = "planName";
    name.textContent = p.name;
    const desc = document.createElement("div");
    desc.className = "planDesc";
    desc.textContent = p.desc;
    text.append(name, desc);

    const check = document.createElement("div");
    check.className = "planCheck";
    check.textContent = "✓";

    btn.append(icon, text, check);
    btn.onclick = () => {
      const planId = p.id;
      const currentlySelected = selectedIds.includes(planId);
      if (currentlySelected) {
        selectedIds = selectedIds.filter((x) => x !== planId);
      } else {
        selectedIds = [...selectedIds, planId];
        // “休息”与其它计划互斥，减少歧义
        if (planId === "rest") selectedIds = ["rest"];
        if (planId !== "rest") selectedIds = selectedIds.filter((x) => x !== "rest");
      }
      buildPlanGrid(selectedIds);
      $("#modalNote").textContent = selectedIds.length ? "已选择：" + selectedIds.map(planName).join("、") : "尚未选择任何计划";
      // stash on grid
      grid.dataset.selected = JSON.stringify(selectedIds);
    };

    grid.appendChild(btn);
  }

  grid.dataset.selected = JSON.stringify(selectedIds);
}

function planName(planId) {
  return PLANS.find((p) => p.id === planId)?.name || planId;
}

function openPlanModal(iso) {
  activeISO = iso;
  const modal = /** @type {HTMLDialogElement} */ ($("#planModal"));
  modal.returnValue = "";
  const subtitle = $("#modalSubtitle");
  subtitle.textContent = `${formatCNDate(iso)} · 可多选`;

  const selected = getSelectedPlanIds(data, iso);
  buildPlanGrid(selected);
  $("#modalNote").textContent = selected.length ? "已选择：" + selected.map(planName).join("、") : "尚未选择任何计划";

  const clearBtn = $("#clearDayBtn");
  clearBtn.onclick = () => {
    setSelectedPlanIds(data, iso, []);
    saveData(data);
    buildPlanGrid([]);
    $("#modalNote").textContent = "已清空当天";
    refresh();
  };

  modal.showModal();
}

function attachEvents() {
  $("#prevMonthBtn").onclick = () => {
    viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() - 1, 1);
    refresh();
  };
  $("#nextMonthBtn").onclick = () => {
    viewDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + 1, 1);
    refresh();
  };
  $("#todayBtn").onclick = () => {
    const now = new Date();
    viewDate = new Date(now.getFullYear(), now.getMonth(), 1);
    refresh();
    // 顺便打开今天
    openPlanModal(toISODateLocal(now));
  };

  $("#clearMonthBtn").onclick = () => {
    const mStart = startOfMonth(viewDate);
    const mEnd = endOfMonth(viewDate);
    const keep = {};
    for (const [iso, planIds] of Object.entries(data.byDate || {})) {
      const d = startOfDay(parseISODate(iso));
      if (d < mStart || d > mEnd) keep[iso] = planIds;
    }
    data.byDate = keep;
    saveData(data);
    refresh();
  };

  $("#scopeMonthBtn").onclick = () => toggleScope("month");
  $("#scopeAllBtn").onclick = () => toggleScope("all");

  $("#daysGrid").addEventListener("click", (e) => {
    const t = /** @type {HTMLElement} */ (e.target);
    const dayBtn = t.closest?.(".day");
    if (!dayBtn) return;
    const iso = dayBtn.dataset.iso;
    if (!iso) return;
    openPlanModal(iso);
  });

  const modal = /** @type {HTMLDialogElement} */ ($("#planModal"));
  modal.addEventListener("close", () => {
    if (!activeISO) return;
    if (modal.returnValue !== "ok") {
      // 取消/关闭不保存：回到当前数据状态即可
      refresh();
      return;
    }
    const grid = $("#planGrid");
    const selectedRaw = grid.dataset.selected || "[]";
    let selected = [];
    try {
      selected = JSON.parse(selectedRaw);
    } catch {
      selected = [];
    }
    if (!Array.isArray(selected)) selected = [];
    selected = selected.filter((x) => typeof x === "string");
    setSelectedPlanIds(data, activeISO, selected);
    saveData(data);
    refresh();
  });
}

function init() {
  buildLegend();
  attachEvents();
  refresh();
}

init();

