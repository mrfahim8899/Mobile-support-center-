(() => {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const renameCampaignLink = () => {
    const campaignLink = document.querySelector('#mscMarketingSubmenu button[data-page="marketing"]');
    if (!campaignLink) return false;
    campaignLink.textContent = "Campaigns";
    return true;
  };
  if (!renameCampaignLink() && $("nav")) {
    const navObserver = new MutationObserver(() => { if (renameCampaignLink()) navObserver.disconnect(); });
    navObserver.observe($("nav"), { childList: true, subtree: true });
  }
  const pageSize = 10;
  const tableIds = ["productsTable", "ordersTable", "repairsTable", "customersTable", "feedbackTable"];
  const pageState = new Map();
  const observers = [];
  const cleanText = (value) => String(value || "").replace(/\s+/g, " ").trim();
  const emptyRow = (row) => row.querySelector(".order-empty") || row.cells.length === 1 && Number(row.cells[0].colSpan) > 1;

  function makePager(table) {
    const wrap = table.closest(".table-wrap");
    if (!wrap) return null;
    const existing = wrap.nextElementSibling;
    if (existing?.matches('[data-msc-v4-pager="' + table.id + '"]')) return existing;
    const pager = document.createElement("div");
    pager.className = "msc-pagination";
    pager.dataset.mscV4Pager = table.id;
    wrap.after(pager);
    return pager;
  }

  function renderPager(table) {
    const body = table.tBodies[0];
    const wrap = table.closest(".table-wrap");
    const pager = makePager(table);
    if (!body || !wrap || !pager) return;
    const state = pageState.get(table.id) || { page: 1 };
    pageState.set(table.id, state);
    const rows = [...body.rows].filter((row) => !emptyRow(row));
    rows.forEach((row) => row.classList.remove("msc-v4-page-hidden"));
    const filtered = rows.filter((row) => !row.hidden);
    const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
    state.page = Math.min(state.page, totalPages);
    const start = (state.page - 1) * pageSize;
    filtered.forEach((row, index) => {
      if (index < start || index >= start + pageSize) row.classList.add("msc-v4-page-hidden");
    });
    pager.replaceChildren();
    if (filtered.length <= pageSize || wrap.classList.contains("hidden")) {
      pager.hidden = true;
      return;
    }
    pager.hidden = false;
    const info = document.createElement("span");
    info.textContent = (start + 1) + "–" + Math.min(start + pageSize, filtered.length) + " / " + filtered.length;
    const previous = document.createElement("button");
    previous.type = "button"; previous.textContent = "Previous"; previous.disabled = state.page <= 1;
    previous.addEventListener("click", () => { state.page--; renderPager(table); });
    const current = document.createElement("button");
    current.type = "button"; current.className = "msc-page-current"; current.textContent = state.page + " / " + totalPages; current.disabled = true;
    const next = document.createElement("button");
    next.type = "button"; next.textContent = "Next"; next.disabled = state.page >= totalPages;
    next.addEventListener("click", () => { state.page++; renderPager(table); });
    pager.append(info, previous, current, next);
  }

  function sortTable(table, header) {
    const index = [...header.parentElement.children].indexOf(header);
    if (index < 0) return;
    const body = table.tBodies[0];
    if (!body) return;
    const previous = header.dataset.sortDirection || "none";
    const direction = previous === "asc" ? "desc" : "asc";
    table.querySelectorAll("thead th").forEach((th) => {
      th.removeAttribute("aria-sort");
      th.querySelector(".msc-sort-indicator")?.remove();
      delete th.dataset.sortDirection;
    });
    header.dataset.sortDirection = direction;
    header.setAttribute("aria-sort", direction === "asc" ? "ascending" : "descending");
    const indicator = document.createElement("span");
    indicator.className = "msc-sort-indicator";
    indicator.textContent = direction === "asc" ? "▲" : "▼";
    header.append(indicator);
    const rows = [...body.rows].filter((row) => !emptyRow(row));
    const hidden = [...body.rows].filter(emptyRow);
    const value = (row) => cleanText(row.cells[index]?.innerText || row.cells[index]?.textContent);
    const dateValue = (raw) => {
      const iso = raw.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
      if (iso) return Date.UTC(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
      const dmy = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
      if (dmy) return Date.UTC(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
      return null;
    };
    rows.sort((a, b) => {
      const av = value(a), bv = value(b);
      const ad = dateValue(av), bd = dateValue(bv);
      const an = Number(av.replace(/[^\d.-]/g, "")), bn = Number(bv.replace(/[^\d.-]/g, ""));
      const numeric = av !== "" && bv !== "" && Number.isFinite(an) && Number.isFinite(bn) && /[\d]/.test(av) && /[\d]/.test(bv);
      const result = ad !== null && bd !== null ? ad - bd : numeric ? an - bn : av.localeCompare(bv, undefined, { numeric: true, sensitivity: "base" });
      return result * (direction === "asc" ? 1 : -1);
    });
    rows.forEach((row) => body.append(row));
    hidden.forEach((row) => body.append(row));
    pageState.set(table.id, { page: 1 });
    renderPager(table);
  }

  function renderProductGridPager() {
    const grid = $("mscProductGrid");
    if (!grid) return;
    let pager = grid.nextElementSibling;
    if (!pager?.matches('[data-msc-v4-grid-pager]')) {
      pager = document.createElement("div");
      pager.className = "msc-pagination";
      pager.dataset.mscV4GridPager = "true";
      grid.after(pager);
    }
    const cards = [...grid.querySelectorAll(".msc-product-card")];
    cards.forEach((card) => card.classList.remove("msc-v4-page-hidden"));
    const state = pageState.get("productsGrid") || { page: 1 };
    pageState.set("productsGrid", state);
    const totalPages = Math.max(1, Math.ceil(cards.length / pageSize));
    state.page = Math.min(state.page, totalPages);
    const start = (state.page - 1) * pageSize;
    cards.forEach((card, index) => {
      if (index < start || index >= start + pageSize) card.classList.add("msc-v4-page-hidden");
    });
    pager.replaceChildren();
    if (grid.classList.contains("hidden") || cards.length <= pageSize) {
      pager.hidden = true;
      return;
    }
    pager.hidden = false;
    const info = document.createElement("span");
    info.textContent = (start + 1) + "–" + Math.min(start + pageSize, cards.length) + " / " + cards.length;
    const previous = document.createElement("button");
    previous.type = "button"; previous.textContent = "Previous"; previous.disabled = state.page <= 1;
    previous.addEventListener("click", () => { state.page--; renderProductGridPager(); });
    const current = document.createElement("button");
    current.type = "button"; current.className = "msc-page-current"; current.textContent = state.page + " / " + totalPages; current.disabled = true;
    const next = document.createElement("button");
    next.type = "button"; next.textContent = "Next"; next.disabled = state.page >= totalPages;
    next.addEventListener("click", () => { state.page++; renderProductGridPager(); });
    pager.append(info, previous, current, next);
  }

  tableIds.forEach((id) => {
    const table = $(id);
    if (!table) return;
    pageState.set(id, { page: 1 });
    makePager(table);
    table.addEventListener("click", (event) => {
      const header = event.target.closest("th");
      if (!header || !table.contains(header)) return;
      const headerIndex = [...header.parentElement.children].indexOf(header);
      if (id === "productsTable" && headerIndex === 0) return;
      if (id !== "productsTable" && headerIndex === 0 && header.querySelector('input[type="checkbox"]')) return;
      sortTable(table, header);
    });
    const body = table.tBodies[0];
    if (body) {
      const observer = new MutationObserver(() => {
        const state = pageState.get(id);
        if (state) state.page = Math.min(state.page, Math.max(1, Math.ceil([...body.rows].filter((row) => !row.hidden && !emptyRow(row)).length / pageSize)));
        renderPager(table);
      });
      observer.observe(body, { childList: true, subtree: true });
      observers.push(observer);
    }
    renderPager(table);
  });

  let dynamicTableNumber = 0;
  const dynamicTableObservers = [];
  function registerDynamicTables() {
    const content = document.querySelector("#appView .content") || document.body;
    if (!content) return;
    content.querySelectorAll(".page .table-wrap table").forEach((table) => {
      if (tableIds.includes(table.id) || table.dataset.mscV4Enhanced === "true") return;
      table.dataset.mscV4Enhanced = "true";
      if (!table.id) table.id = "mscV4DataTable" + (++dynamicTableNumber);
      pageState.set(table.id, { page: 1 });
      makePager(table);
      table.addEventListener("click", (event) => {
        const header = event.target.closest("th");
        if (!header || !table.contains(header) || header.querySelector('input[type="checkbox"]')) return;
        sortTable(table, header);
      });
      const body = table.tBodies[0];
      if (body) {
        const observer = new MutationObserver(() => renderPager(table));
        observer.observe(body, { childList: true, subtree: true });
        dynamicTableObservers.push(observer);
      }
      renderPager(table);
    });
  }
  const appContent = document.querySelector("#appView .content") || document.body;
  if (appContent) {
    const dynamicTableObserver = new MutationObserver(registerDynamicTables);
    dynamicTableObserver.observe(appContent, { childList: true, subtree: true });
    dynamicTableObservers.push(dynamicTableObserver);
    registerDynamicTables();
  }

  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey) return;
    const target = event.target;
    if (target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    const search = $("mscGlobalSearch") || $("mscProductSearch");
    if (!search) return;
    event.preventDefault();
    search.focus();
  });

  document.addEventListener("input", (event) => {
    if (!event.target.matches("#mscGlobalSearch")) return;
    tableIds.forEach((id) => {
      const table = $(id);
      if (!table) return;
      pageState.set(id, { page: 1 });
      renderPager(table);
    });
    if ($("productsPage") && !$("productsPage").classList.contains("hidden")) {
      const localSearch = $("mscProductSearch");
      if (localSearch && localSearch.value !== event.target.value) {
        localSearch.value = event.target.value;
        localSearch.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  });

  const productGrid = $("mscProductGrid");
  if (productGrid) {
    const observer = new MutationObserver(renderProductGridPager);
    observer.observe(productGrid, { childList: true, subtree: true });
    observers.push(observer);
    document.addEventListener("input", (event) => {
      if (event.target.matches("#mscProductSearch")) {
        pageState.set("productsGrid", { page: 1 });
        pageState.set("productsTable", { page: 1 });
        setTimeout(() => { const table = $("productsTable"); if (table) renderPager(table); renderProductGridPager(); }, 0);
      }
    });
    document.addEventListener("change", (event) => {
      if (event.target.matches("#mscProductCategoryFilter")) {
        pageState.set("productsGrid", { page: 1 });
        pageState.set("productsTable", { page: 1 });
        setTimeout(() => { const table = $("productsTable"); if (table) renderPager(table); renderProductGridPager(); }, 0);
      }
    });
    document.addEventListener("click", (event) => {
      if (event.target.closest("#mscProductTabs [data-tab], [data-product-view]")) {
        pageState.set("productsGrid", { page: 1 });
        pageState.set("productsTable", { page: 1 });
        setTimeout(() => { const table = $("productsTable"); if (table) renderPager(table); renderProductGridPager(); }, 0);
      }
    });
    renderProductGridPager();
  }

  function addDashboardInsights() {
    const dashboard = $("dashboardPage");
    if (!dashboard || $("mscDashboardInsights")) return;
    const insights = document.createElement("section");
    insights.id = "mscDashboardInsights";
    const chart = document.createElement("article");
    chart.className = "msc-insight-card";
    chart.innerHTML = '<h3>বিক্রির চার্ট</h3><p>গত ৭ দিনের নিশ্চিত অনলাইন অর্ডার ও POS বিক্রয় · ৳</p><div id="mscSalesChart" class="msc-sales-chart" role="img" aria-label="গত সাত দিনের বিক্রির চার্ট"></div><div id="mscSalesChartStatus" class="msc-backup-status" role="status">Firestore থেকে ডেটা লোড হচ্ছে…</div>';
    const stock = document.createElement("article");
    stock.className = "msc-insight-card";
    stock.innerHTML = '<h3>কম স্টক সতর্কতা</h3><p>স্টক সীমার সমান বা কম পণ্যগুলো দেখানো হচ্ছে।</p><div id="mscLowStockList" class="msc-low-stock-list"><span class="muted">Firestore থেকে ডেটা লোড হচ্ছে…</span></div><label class="msc-stock-threshold">সতর্কতার সীমা <input id="mscLowStockThreshold" type="number" min="0" max="1000" step="1"> পিস</label>';
    insights.append(chart, stock);
    const recent = $("recentOrders")?.closest(".card");
    if (recent) recent.after(insights); else dashboard.append(insights);
    const threshold = $("mscLowStockThreshold");
    const savedValue = localStorage.getItem("msc-low-stock-threshold");
    const saved = savedValue === null ? 5 : Number(savedValue);
    threshold.value = Number.isInteger(saved) && saved >= 0 && saved <= 1000 ? saved : 5;
    threshold.addEventListener("change", () => {
      const next = Number(threshold.value);
      if (!Number.isInteger(next) || next < 0 || next > 1000) { threshold.value = "5"; return; }
      localStorage.setItem("msc-low-stock-threshold", String(next));
      window.dispatchEvent(new CustomEvent("msc:v4-stock-threshold"));
    });
  }
  addDashboardInsights();

  function asDate(value) {
    if (!value) return null;
    const date = typeof value.toDate === "function" ? value.toDate() : value instanceof Date ? value : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  function dayKey(date) {
    return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, "0"), String(date.getDate()).padStart(2, "0")].join("-");
  }
  function money(value) {
    return "৳" + Number(value || 0).toLocaleString("en-BD", { maximumFractionDigits: 0 });
  }

  async function startLiveDashboard() {
    try {
      const [{ getApp, getApps, initializeApp }, { getAuth, onAuthStateChanged }] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js")
      ]);
      const config = await fetch("./firebase-config.json", { cache: "no-store" }).then((response) => {
        if (!response.ok) throw new Error("Firebase config could not be loaded.");
        return response.json();
      });
      const app = getApps().length ? getApp() : initializeApp(config.firebaseConfig);
      const auth = getAuth(app);
      let liveUnsubs = [];
      let thresholdListenerAdded = false;
      onAuthStateChanged(auth, async (user) => {
        liveUnsubs.forEach((unsubscribe) => { try { unsubscribe(); } catch {} });
        liveUnsubs = [];
        thresholdListenerAdded = false;
        $("mscSalesChart")?.replaceChildren();
        if ($("mscLowStockList")) $("mscLowStockList").textContent = "Firestore থেকে ডেটা লোড হচ্ছে…";
        if ($("mscSalesChartStatus")) $("mscSalesChartStatus").textContent = "Firestore থেকে ডেটা লোড হচ্ছে…";
        if (!user) {
          $("mscSalesChart")?.replaceChildren();
          if ($("mscLowStockList")) $("mscLowStockList").textContent = "অ্যাডমিন লগইন প্রয়োজন।";
          if ($("mscSalesChartStatus")) $("mscSalesChartStatus").textContent = "অ্যাডমিন লগইন প্রয়োজন।";
          return;
        }
        try {
          const token = await user.getIdTokenResult(true);
          if (token.claims?.admin !== true) throw new Error("Admin claim required.");
          const chartStatus = $("mscSalesChartStatus");
          let orderRows = [], posRows = [], products = [];
          const drawChart = () => {
            const host = $("mscSalesChart");
            if (!host) return;
            const now = new Date();
            const days = [];
            for (let offset = 6; offset >= 0; offset--) {
              const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
              days.push({ date, key: dayKey(date), total: 0 });
            }
            const byDay = new Map(days.map((day) => [day.key, day]));
            orderRows.forEach((item) => {
              const status = String(item.status || item.trackingStatus || "");
              const accepted = status !== "Cancelled" && (item.paymentStatus === "Verified" || item.paymentMethod === "Cash on Delivery" && status === "Delivered");
              const date = asDate(item.createdAt);
              if (!accepted || !date || !byDay.has(dayKey(date))) return;
              byDay.get(dayKey(date)).total += Number(item.total) || 0;
            });
            posRows.forEach((item) => {
              const date = asDate(item.createdAt);
              if (!date || !byDay.has(dayKey(date)) || item.status === "Cancelled") return;
              byDay.get(dayKey(date)).total += Number(item.total) || 0;
            });
            const max = Math.max(1, ...days.map((day) => day.total));
            host.replaceChildren();
            days.forEach((day) => {
              const column = document.createElement("div"); column.className = "msc-sales-day";
              const value = document.createElement("span"); value.className = "msc-sales-value"; value.textContent = day.total ? money(day.total) : "৳0";
              const track = document.createElement("div"); track.className = "msc-sales-bar-track";
              const bar = document.createElement("div"); bar.className = "msc-sales-bar"; bar.style.height = Math.max(2, day.total / max * 100) + "%"; bar.title = day.date.toLocaleDateString("bn-BD") + ": " + money(day.total);
              track.append(bar);
              const label = document.createElement("span"); label.className = "msc-sales-label"; label.textContent = day.date.toLocaleDateString("bn-BD", { weekday: "short" });
              column.append(value, track, label); host.append(column);
            });
            if (chartStatus) chartStatus.textContent = "Firestore Snapshot · " + new Date().toLocaleTimeString("bn-BD");
          };
          const drawLowStock = () => {
            const host = $("mscLowStockList");
            if (!host) return;
            const limit = Number($("mscLowStockThreshold")?.value ?? 5);
            const low = products.map((item) => ({
              ...item,
              stockValue: Number(item.stockQuantity ?? item.stock ?? 0),
              normalizedStatus: String(item.productStatus || item.status || "published").toLowerCase()
            }))
              .filter((item) => item.normalizedStatus !== "archived" && item.normalizedStatus !== "draft" && item.stockValue <= limit)
              .sort((a, b) => a.stockValue - b.stockValue);
            host.replaceChildren();
            if (!low.length) {
              const empty = document.createElement("p"); empty.className = "muted"; empty.textContent = "এই সীমার মধ্যে কোনো কম স্টকের পণ্য নেই।"; host.append(empty); return;
            }
            low.slice(0, 30).forEach((item) => {
              const row = document.createElement("div"); row.className = "msc-low-stock-row";
              const copy = document.createElement("div"); const name = document.createElement("b"); name.textContent = item.name || item.id;
              const id = document.createElement("small"); id.textContent = "#" + item.id;
              copy.append(name, id);
              const count = document.createElement("span"); count.className = "msc-low-stock-count"; count.textContent = item.stockValue + " pcs";
              row.append(copy, count); host.append(row);
            });
            if (low.length > 30) {
              const more = document.createElement("small"); more.className = "muted"; more.textContent = "আরও " + (low.length - 30) + "টি পণ্য কম স্টকে আছে। Products পেজে সব দেখুন।"; host.append(more);
            }
          };
          // Reuse the single bounded snapshot fetched by admin-data-v3.js; do not issue duplicate reads.
          const applyDashboardSnapshot = (snapshot) => {
            if (!snapshot) {
              orderRows = [];
              posRows = [];
              products = [];
              drawChart();
              drawLowStock();
              if (chartStatus) chartStatus.textContent = "অ্যাডমিন ডেটার অপেক্ষায়…";
              return;
            }
            orderRows = Array.isArray(snapshot.orders) ? snapshot.orders : [];
            posRows = Array.isArray(snapshot.posSales) ? snapshot.posSales : [];
            products = Array.isArray(snapshot.products) ? snapshot.products : [];
            drawChart();
            drawLowStock();
            if (chartStatus && snapshot.limited) {
              chartStatus.textContent = "সীমিত Snapshot: Orders, POS Sales ও Products-এর প্রতিটি তালিকায় সর্বোচ্চ ১০০টি রেকর্ড। সম্পূর্ণ ইতিহাস নয়।";
            }
          };
          const handleDashboardSnapshot = (event) => applyDashboardSnapshot(event.detail);
          window.addEventListener("msc:dashboard-snapshot", handleDashboardSnapshot);
          liveUnsubs.push(() => window.removeEventListener("msc:dashboard-snapshot", handleDashboardSnapshot));
          if (window.__MSC_DASHBOARD_SNAPSHOT__) {
            applyDashboardSnapshot(window.__MSC_DASHBOARD_SNAPSHOT__);
          } else if (chartStatus) {
            chartStatus.textContent = "একটি শেয়ার্ড Firestore Snapshot-এর অপেক্ষায়…";
          }
          const handleAdminRefresh = () => {
            if (chartStatus) chartStatus.textContent = "ড্যাশবোর্ড ডেটা রিফ্রেশ হচ্ছে…";
          };
          window.addEventListener("msc:admin-refresh", handleAdminRefresh);
          liveUnsubs.push(() => window.removeEventListener("msc:admin-refresh", handleAdminRefresh));
          if (!thresholdListenerAdded) {
            window.addEventListener("msc:v4-stock-threshold", drawLowStock);
            liveUnsubs.push(() => window.removeEventListener("msc:v4-stock-threshold", drawLowStock));
            thresholdListenerAdded = true;
          }
        } catch (error) {
          liveUnsubs.forEach((unsubscribe) => { try { unsubscribe(); } catch {} });
          liveUnsubs = [];
          $("mscSalesChart")?.replaceChildren();
          if ($("mscLowStockList")) $("mscLowStockList").textContent = "Admin access ছাড়া স্টক ডেটা দেখানো যাবে না।";
          const status = $("mscSalesChartStatus");
          if (status) status.textContent = "ড্যাশবোর্ড ডেটা লোড হয়নি: " + error.message;
        }
      });
    } catch (error) {
      const status = $("mscSalesChartStatus");
      if (status) status.textContent = "লাইভ ডেটা মডিউল চালু হয়নি: " + error.message;
    }
  }

  function addBackupControls() {
    const settings = $("settingsPage");
    if (!settings || $("mscV4BackupCard")) return;
    const card = document.createElement("section");
    card.id = "mscV4BackupCard"; card.className = "msc-backup-card";
    card.innerHTML = '<h3>ডেটা ব্যাকআপ</h3><p>Products, Orders, Customers, Repairs, Reviews, Questions, POS Sales এবং Store Configuration-এর বর্তমান Firestore রেকর্ড JSON ফাইলে সংরক্ষণ করুন। কোনো ডেটা পরিবর্তন বা মুছে ফেলা হবে না।</p><div class="msc-backup-actions"><button type="button" id="mscV4BackupBtn" class="primary">এখনই ব্যাকআপ নিন</button><span id="mscV4BackupStatus" class="msc-backup-status" role="status"></span></div>';
    settings.append(card);
    $("mscV4BackupBtn").addEventListener("click", backupFirestoreData);
  }

  function jsonSafe(value) {
    if (value === null || value === undefined) return value ?? null;
    if (typeof value.toDate === "function") return value.toDate().toISOString();
    if (value instanceof Date) return value.toISOString();
    if (Array.isArray(value)) return value.map(jsonSafe);
    if (typeof value === "object") {
      if (typeof value.path === "string" && value.firestore) return { path: value.path };
      return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, jsonSafe(child)]));
    }
    return value;
  }

  async function backupFirestoreData() {
    const button = $("mscV4BackupBtn"), status = $("mscV4BackupStatus");
    if (!button || !status) return;
    button.disabled = true; status.textContent = "Admin access যাচাই ও Firestore ডেটা পড়া হচ্ছে…";
    try {
      const [{ getApp, getApps, initializeApp }, { getAuth }, { collection, collectionGroup, getDocs, getFirestore }] = await Promise.all([
        import("https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js"),
        import("https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js"),
        import("https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js")
      ]);
      const shared = await fetch("./firebase-config.json", { cache: "no-store" }).then((response) => response.json());
      const app = getApps().length ? getApp() : initializeApp(shared.firebaseConfig);
      const user = getAuth(app).currentUser;
      if (!user) throw new Error("Admin sign-in পাওয়া যায়নি।");
      const token = await user.getIdTokenResult(true);
      if (token.claims?.admin !== true) throw new Error("Admin claim ছাড়া backup নেওয়া যাবে না।");
      const db = getFirestore(app, shared.firestoreDatabaseId);
      const specs = [
        ["products", () => getDocs(collection(db, "products"))],
        ["orders_all_paths", () => getDocs(collectionGroup(db, "orders"))],
        ["customers", () => getDocs(collection(db, "users"))],
        ["repair_bookings", () => getDocs(collectionGroup(db, "repairOrders"))],
        ["reviews", () => getDocs(collectionGroup(db, "reviews"))],
        ["questions", () => getDocs(collectionGroup(db, "questions"))],
        ["pos_sales", () => getDocs(collection(db, "posSales"))],
        ["app_config", () => getDocs(collection(db, "app_config"))],
        ["product_import_jobs", () => getDocs(collection(db, "productImportJobs"))],
        ["product_import_drafts", () => getDocs(collection(db, "productImportDrafts"))],
        ["product_import_private", () => getDocs(collection(db, "productImportPrivate"))]
      ];
      const collections = {}, errors = [];
      await Promise.all(specs.map(async ([name, read]) => {
        try {
          const snapshot = await read();
          collections[name] = snapshot.docs.map((item) => ({ id: item.id, path: item.ref.path, data: jsonSafe(item.data()) }));
        } catch (error) {
          collections[name] = null;
          errors.push({ collection: name, error: error.message || String(error) });
        }
      }));
      const payload = {
        backupType: "mobile-service-center-admin-firestore",
        exportedAt: new Date().toISOString(),
        projectId: shared.firebaseConfig.projectId,
        databaseId: shared.firestoreDatabaseId,
        exportedBy: user.uid,
        collections,
        readErrors: errors,
        note: "Read-only export. Null collection values indicate collections that could not be read with current Firestore permissions."
      };
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url; link.download = "mobile-service-center-backup-" + new Date().toISOString().replace(/[:.]/g, "-") + ".json";
      document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
      status.textContent = "ব্যাকআপ ফাইল তৈরি হয়েছে। " + Object.values(collections).reduce((n, rows) => n + (Array.isArray(rows) ? rows.length : 0), 0) + "টি রেকর্ড; " + errors.length + "টি collection পড়া যায়নি।";
    } catch (error) {
      status.textContent = "ব্যাকআপ তৈরি হয়নি: " + (error.message || error);
    } finally { button.disabled = false; }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => { addBackupControls(); startLiveDashboard(); }, { once: true });
  } else {
    addBackupControls(); startLiveDashboard();
  }
})();