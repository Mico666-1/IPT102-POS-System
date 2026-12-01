// ============================================================================
// 1. MONEY & API HELPERS
// ============================================================================
function toCentavosFromPesoInput(value) {
  if (typeof value === "number") {
    if (!Number.isFinite(value) || value < 0) return null;
    return Math.round(value * 100);
  }
  if (typeof value === "string") {
    const cleaned = value.replace(/[^0-9.-]/g, "").trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    if (!Number.isFinite(num) || num < 0) return null;
    return Math.round(num * 100);
  }
  return null;
}

function formatPesoFromCentavos(centavos) {
  const safe = Number.isFinite(centavos) ? centavos : 0;
  const pesos = safe / 100;
  return "₱" + pesos.toLocaleString("en-PH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

async function requestJson(url, options) {
  const fetchOptions = Object.assign(
    {
      headers: { "Content-Type": "application/json" }
    },
    options || {}
  );

  const response = await fetch(url, fetchOptions);
  let payload = null;

  try {
    payload = await response.json();
  } catch (err) {
    payload = null;
  }

  if (response.status === 401 && url !== "/api/auth/login") {
    handleSessionExpired();
    throw new Error("Session expired. Please sign in again.");
  }

  if (!response.ok || !payload || payload.ok === false) {
    const message =
      payload && payload.error ? payload.error : `Request failed (${response.status})`;
    throw new Error(message);
  }

  return payload.data;
}

const api = {
  getSession: function () {
    return requestJson("/api/auth/session");
  },

  login: function (username, password) {
    return requestJson("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ username: username, password: password })
    });
  },

  logout: function () {
    return requestJson("/api/auth/logout", {
      method: "POST"
    });
  },

  getItems: function (params) {
    const search = new URLSearchParams();
    if (params && params.category && params.category !== "ALL") {
      search.set("category", params.category);
    }
    if (params && params.q && params.q.trim() !== "") {
      search.set("q", params.q.trim());
    }
    const qs = search.toString();
    return requestJson("/api/items" + (qs ? "?" + qs : ""));
  },

  createItem: function (itemPayload) {
    return requestJson("/api/items", {
      method: "POST",
      body: JSON.stringify(itemPayload)
    });
  },

  restockItem: function (id, delta) {
    return requestJson(`/api/items/${id}/restock`, {
      method: "POST",
      body: JSON.stringify({ delta: delta })
    });
  },

  createOrder: function (orderPayload) {
    return requestJson("/api/orders", {
      method: "POST",
      body: JSON.stringify(orderPayload)
    });
  },

  getOrders: function () {
    return requestJson("/api/orders?limit=30");
  },

  getTodaySummary: function () {
    return requestJson("/api/orders/summary");
  }
};

// ============================================================================
// 2. STATE & RENDERING
// ============================================================================
const state = {
  authenticated: false,
  username: null,
  items: [],
  cart: new Map(),
  orders: [],
  summary: {
    orderCount: 0,
    grossSalesCentavos: 0,
    itemsSoldCount: 0
  },
  activeView: "pos"
};

let bannerTimeout = null;

function showBanner(message, type) {
  const el = document.getElementById("bannerMessage");
  el.textContent = message;
  el.className = "banner " + (type === "error" ? "error" : "info");

  if (bannerTimeout) {
    clearTimeout(bannerTimeout);
  }
  bannerTimeout = setTimeout(function () {
    el.className = "banner hidden";
  }, 4000);
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function setPreAuthScreen(screenName) {
  const loginSection = document.getElementById("view-login");
  const aboutSection = document.getElementById("view-about");

  if (screenName === "about") {
    loginSection.classList.add("hidden");
    aboutSection.classList.remove("hidden");
  } else {
    aboutSection.classList.add("hidden");
    loginSection.classList.remove("hidden");
  }
}

function renderAuthShell() {
  const aboutSection = document.getElementById("view-about");
  const mainNav = document.getElementById("mainNav");
  const sessionBar = document.getElementById("sessionBar");
  const userLabel = document.getElementById("currentUserLabel");

  if (state.authenticated) {
    document.getElementById("view-login").classList.add("hidden");
    aboutSection.classList.add("hidden");
    mainNav.classList.remove("hidden");
    sessionBar.classList.remove("hidden");
    userLabel.textContent = state.username || "staff";
    switchView(state.activeView || "pos");
  } else {
    mainNav.classList.add("hidden");
    sessionBar.classList.add("hidden");
    document.querySelectorAll(".view").forEach(function (sec) {
      sec.classList.remove("active");
    });
    setPreAuthScreen("login");
  }
}

function handleSessionExpired() {
  state.authenticated = false;
  state.username = null;
  state.items = [];
  state.cart.clear();
  state.orders = [];
  renderAuthShell();
}

function getStockBadge(item) {
  if (!item.isAvailable || item.stockQty <= 0) {
    return '<span class="badge badge-out">Out of Stock</span>';
  }
  if (item.stockQty <= item.lowStockThreshold) {
    return `<span class="badge badge-low">Low (${item.stockQty})</span>`;
  }
  return `<span class="badge badge-ok">In Stock (${item.stockQty})</span>`;
}

function getCartTotalCentavos() {
  let total = 0;
  state.cart.forEach(function (entry) {
    total += entry.item.priceCentavos * entry.qty;
  });
  return total;
}

function renderSummary() {
  const el = document.getElementById("todaySummary");
  el.innerHTML =
    `<span>Today: <strong>${state.summary.orderCount}</strong> orders</span>` +
    `<span>Sales: <strong>${formatPesoFromCentavos(state.summary.grossSalesCentavos)}</strong></span>` +
    `<span>Sold: <strong>${state.summary.itemsSoldCount}</strong> pcs</span>`;
}

function renderPosMenu() {
  const grid = document.getElementById("posMenuGrid");
  if (!state.items.length) {
    grid.innerHTML = '<p class="empty-text">No matching menu items found.</p>';
    return;
  }

  grid.innerHTML = state.items
    .map(function (item) {
      const canAdd = item.isAvailable && item.stockQty > 0;
      return `
        <article class="menu-card">
          <div>
            <div class="menu-meta">${escapeHtml(item.category)}</div>
            <h3>${escapeHtml(item.name)}</h3>
            <div>${getStockBadge(item)}</div>
          </div>
          <div>
            <div class="menu-price">${formatPesoFromCentavos(item.priceCentavos)}</div>
            <button
              type="button"
              class="btn btn-soft btn-block btn-sm add-to-cart-btn"
              data-id="${item._id}"
              ${canAdd ? "" : "disabled"}
            >
              ${canAdd ? "Add to Order" : "Unavailable"}
            </button>
          </div>
        </article>
      `;
    })
    .join("");
}

function renderCart() {
  const listEl = document.getElementById("cartItemsList");
  const totalEl = document.getElementById("cartTotalDisplay");
  const changeEl = document.getElementById("changeDisplay");
  const cashInput = document.getElementById("cashTenderedInput");

  const entries = Array.from(state.cart.values());
  const totalCentavos = getCartTotalCentavos();
  totalEl.textContent = formatPesoFromCentavos(totalCentavos);

  if (!entries.length) {
    listEl.innerHTML = '<p class="empty-text">No items added yet.</p>';
    changeEl.textContent = formatPesoFromCentavos(0);
    return;
  }

  listEl.innerHTML = entries
    .map(function (entry) {
      const lineTotal = entry.item.priceCentavos * entry.qty;
      return `
        <div class="cart-row">
          <div>
            <div><strong>${escapeHtml(entry.item.name)}</strong></div>
            <div class="menu-meta">${formatPesoFromCentavos(entry.item.priceCentavos)} each · ${formatPesoFromCentavos(lineTotal)}</div>
          </div>
          <div class="qty-controls">
            <button type="button" class="btn btn-ghost btn-sm qty-dec" data-id="${entry.item._id}">-</button>
            <span><strong>${entry.qty}</strong></span>
            <button type="button" class="btn btn-ghost btn-sm qty-inc" data-id="${entry.item._id}">+</button>
          </div>
        </div>
      `;
    })
    .join("");

  const cashCentavos = toCentavosFromPesoInput(cashInput.value);
  if (cashCentavos !== null && cashCentavos >= totalCentavos) {
    changeEl.textContent = formatPesoFromCentavos(cashCentavos - totalCentavos);
  } else {
    changeEl.textContent = formatPesoFromCentavos(0);
  }
}

function renderInventoryTable() {
  const tbody = document.getElementById("inventoryTableBody");
  if (!state.items.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-text">No inventory items yet.</td></tr>';
    return;
  }

  tbody.innerHTML = state.items
    .map(function (item) {
      return `
        <tr>
          <td><strong>${escapeHtml(item.name)}</strong></td>
          <td>${escapeHtml(item.category)}</td>
          <td>${formatPesoFromCentavos(item.priceCentavos)}</td>
          <td>${item.stockQty}</td>
          <td>${getStockBadge(item)}</td>
          <td>
            <button type="button" class="btn btn-soft btn-sm restock-btn" data-id="${item._id}" data-delta="5">+5</button>
            <button type="button" class="btn btn-soft btn-sm restock-btn" data-id="${item._id}" data-delta="10">+10</button>
          </td>
        </tr>
      `;
    })
    .join("");
}

function renderOrdersTable() {
  const tbody = document.getElementById("ordersTableBody");
  if (!state.orders.length) {
    tbody.innerHTML = '<tr><td colspan="6" class="empty-text">No orders recorded yet.</td></tr>';
    return;
  }

  tbody.innerHTML = state.orders
    .map(function (order) {
      const timeLabel = new Date(order.createdAt).toLocaleTimeString("en-PH", {
        hour: "2-digit",
        minute: "2-digit"
      });
      const itemsText = order.items
        .map(function (line) {
          return `${line.name} x${line.qty}`;
        })
        .join(", ");

      return `
        <tr>
          <td><strong>${escapeHtml(order.orderNumber)}</strong></td>
          <td>${escapeHtml(timeLabel)}</td>
          <td>${escapeHtml(itemsText)}</td>
          <td>${escapeHtml(order.customerNote || "-")}</td>
          <td><strong>${formatPesoFromCentavos(order.totalCentavos)}</strong></td>
          <td>${formatPesoFromCentavos(order.cashReceivedCentavos)} / ${formatPesoFromCentavos(order.changeCentavos)}</td>
        </tr>
      `;
    })
    .join("");
}

// ============================================================================
// 3. ACTIONS & EVENT BINDING
// ============================================================================
function switchView(viewName) {
  if (!state.authenticated) return;
  state.activeView = viewName;
  document.querySelectorAll(".tab-btn").forEach(function (btn) {
    btn.classList.toggle("active", btn.dataset.view === viewName);
  });
  document.querySelectorAll(".view").forEach(function (sec) {
    sec.classList.toggle("active", sec.id === "view-" + viewName);
  });

  if (viewName === "orders") {
    loadOrders();
  } else {
    loadItems();
  }
}

async function loadWorkspaceData() {
  if (!state.authenticated) return;
  await Promise.all([loadItems(), loadSummary(), loadOrders()]);
}

async function loadItems() {
  try {
    const q = document.getElementById("posSearchInput").value;
    const category = document.getElementById("posCategorySelect").value;
    const items = await api.getItems({ q: q, category: category });
    state.items = items;

    state.cart.forEach(function (entry, id) {
      const fresh = items.find(function (it) {
        return it._id === id;
      });
      if (!fresh || !fresh.isAvailable || fresh.stockQty <= 0) {
        state.cart.delete(id);
      } else {
        entry.item = fresh;
        if (entry.qty > fresh.stockQty) {
          entry.qty = fresh.stockQty;
        }
      }
    });

    renderPosMenu();
    renderInventoryTable();
    renderCart();
  } catch (err) {
    if (state.authenticated) {
      showBanner(err.message, "error");
    }
  }
}

async function loadSummary() {
  try {
    state.summary = await api.getTodaySummary();
    renderSummary();
  } catch (err) {
    if (state.authenticated) {
      showBanner(err.message, "error");
    }
  }
}

async function loadOrders() {
  try {
    state.orders = await api.getOrders();
    renderOrdersTable();
  } catch (err) {
    if (state.authenticated) {
      showBanner(err.message, "error");
    }
  }
}

function addToCart(itemId) {
  const item = state.items.find(function (it) {
    return it._id === itemId;
  });
  if (!item || !item.isAvailable || item.stockQty <= 0) return;

  const existing = state.cart.get(itemId);
  const currentQty = existing ? existing.qty : 0;
  if (currentQty + 1 > item.stockQty) {
    showBanner(`Only ${item.stockQty} left for ${item.name}.`, "error");
    return;
  }

  state.cart.set(itemId, { item: item, qty: currentQty + 1 });
  renderCart();
}

function adjustCartQty(itemId, delta) {
  const existing = state.cart.get(itemId);
  if (!existing) return;

  const nextQty = existing.qty + delta;
  if (nextQty <= 0) {
    state.cart.delete(itemId);
  } else if (nextQty > existing.item.stockQty) {
    showBanner(`Max available stock for ${existing.item.name} is ${existing.item.stockQty}.`, "error");
    return;
  } else {
    existing.qty = nextQty;
  }

  renderCart();
}

function bindEvents() {
  document.getElementById("loginForm").addEventListener("submit", async function (event) {
    event.preventDefault();
    const usernameInput = document.getElementById("loginUsernameInput");
    const passwordInput = document.getElementById("loginPasswordInput");
    const submitBtn = document.getElementById("loginSubmitBtn");

    submitBtn.disabled = true;
    try {
      const sessionData = await api.login(usernameInput.value, passwordInput.value);
      state.authenticated = true;
      state.username = sessionData.username;
      passwordInput.value = "";
      renderAuthShell();
      showBanner(`Signed in as ${state.username}.`, "info");
      await loadWorkspaceData();
    } catch (err) {
      showBanner(err.message, "error");
    } finally {
      submitBtn.disabled = false;
    }
  });

  document.getElementById("openAboutBtn").addEventListener("click", function () {
    setPreAuthScreen("about");
  });

  document.getElementById("backToLoginBtn").addEventListener("click", function () {
    setPreAuthScreen("login");
  });

  document.getElementById("logoutBtn").addEventListener("click", async function () {
    try {
      await api.logout();
    } catch (err) {
      // Clear local session state even if network call fails
    }
    handleSessionExpired();
    showBanner("Signed out.", "info");
  });

  document.querySelectorAll(".tab-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      switchView(btn.dataset.view);
    });
  });

  document.getElementById("posSearchInput").addEventListener("input", function () {
    loadItems();
  });

  document.getElementById("posCategorySelect").addEventListener("change", function () {
    loadItems();
  });

  document.getElementById("posMenuGrid").addEventListener("click", function (event) {
    const btn = event.target.closest(".add-to-cart-btn");
    if (btn) {
      addToCart(btn.dataset.id);
    }
  });

  document.getElementById("cartItemsList").addEventListener("click", function (event) {
    const incBtn = event.target.closest(".qty-inc");
    const decBtn = event.target.closest(".qty-dec");
    if (incBtn) adjustCartQty(incBtn.dataset.id, 1);
    if (decBtn) adjustCartQty(decBtn.dataset.id, -1);
  });

  document.getElementById("clearCartBtn").addEventListener("click", function () {
    state.cart.clear();
    document.getElementById("cashTenderedInput").value = "";
    document.getElementById("customerNoteInput").value = "";
    renderCart();
  });

  document.getElementById("cashTenderedInput").addEventListener("input", function () {
    renderCart();
  });

  document.querySelectorAll(".quick-cash").forEach(function (btn) {
    btn.addEventListener("click", function () {
      const addPeso = Number(btn.dataset.add) || 0;
      const currentCentavos = toCentavosFromPesoInput(
        document.getElementById("cashTenderedInput").value
      ) || 0;
      const nextCentavos = currentCentavos + addPeso * 100;
      document.getElementById("cashTenderedInput").value = (nextCentavos / 100).toFixed(2);
      renderCart();
    });
  });

  document.getElementById("exactCashBtn").addEventListener("click", function () {
    const totalCentavos = getCartTotalCentavos();
    document.getElementById("cashTenderedInput").value = (totalCentavos / 100).toFixed(2);
    renderCart();
  });

  document.getElementById("checkoutBtn").addEventListener("click", async function () {
    const entries = Array.from(state.cart.values());
    if (!entries.length) {
      showBanner("Add at least one item before completing an order.", "error");
      return;
    }

    const totalCentavos = getCartTotalCentavos();
    const cashCentavos = toCentavosFromPesoInput(
      document.getElementById("cashTenderedInput").value
    );

    if (cashCentavos === null || cashCentavos < totalCentavos) {
      showBanner("Enter cash tendered equal to or greater than the order total.", "error");
      return;
    }

    const checkoutBtn = document.getElementById("checkoutBtn");
    checkoutBtn.disabled = true;

    try {
      const createdOrder = await api.createOrder({
        customerNote: document.getElementById("customerNoteInput").value,
        cashReceivedCentavos: cashCentavos,
        items: entries.map(function (entry) {
          return {
            itemId: entry.item._id,
            qty: entry.qty
          };
        })
      });

      state.cart.clear();
      document.getElementById("cashTenderedInput").value = "";
      document.getElementById("customerNoteInput").value = "";

      showBanner(
        `Order ${createdOrder.orderNumber} completed! Change: ${formatPesoFromCentavos(createdOrder.changeCentavos)}`,
        "info"
      );

      await Promise.all([loadItems(), loadSummary(), loadOrders()]);
    } catch (err) {
      showBanner(err.message, "error");
    } finally {
      checkoutBtn.disabled = false;
    }
  });

  document.getElementById("addItemForm").addEventListener("submit", async function (event) {
    event.preventDefault();

    const name = document.getElementById("itemNameInput").value;
    const category = document.getElementById("itemCategoryInput").value;
    const priceCentavos = toCentavosFromPesoInput(
      document.getElementById("itemPriceInput").value
    );
    const stockQty = Number(document.getElementById("itemStockInput").value);
    const lowStockThreshold = Number(document.getElementById("itemThresholdInput").value);

    if (priceCentavos === null) {
      showBanner("Enter a valid item price.", "error");
      return;
    }

    try {
      await api.createItem({
        name: name,
        category: category,
        priceCentavos: priceCentavos,
        stockQty: stockQty,
        lowStockThreshold: lowStockThreshold
      });

      event.target.reset();
      document.getElementById("itemStockInput").value = "10";
      document.getElementById("itemThresholdInput").value = "5";
      showBanner("Menu/stock item saved.", "info");
      await loadItems();
    } catch (err) {
      showBanner(err.message, "error");
    }
  });

  document.getElementById("inventoryTableBody").addEventListener("click", async function (event) {
    const btn = event.target.closest(".restock-btn");
    if (!btn) return;
    const delta = Number(btn.dataset.delta);
    try {
      await api.restockItem(btn.dataset.id, delta);
      showBanner(`Stock updated (${delta > 0 ? "+" + delta : delta}).`, "info");
      await loadItems();
    } catch (err) {
      showBanner(err.message, "error");
    }
  });

  document.getElementById("refreshInventoryBtn").addEventListener("click", function () {
    loadItems();
  });

  document.getElementById("refreshOrdersBtn").addEventListener("click", function () {
    loadOrders();
  });
}

async function init() {
  bindEvents();
  try {
    const sessionData = await api.getSession();
    state.authenticated = Boolean(sessionData && sessionData.authenticated);
    state.username = sessionData ? sessionData.username : null;
  } catch (err) {
    state.authenticated = false;
    state.username = null;
  }

  renderAuthShell();
  if (state.authenticated) {
    await loadWorkspaceData();
  }
}

init();