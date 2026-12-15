// =====================================================================
//  SHARED CODE – loaded on every page (after config.js and supabase-js)
// =====================================================================
const CFG = window.STORE_CONFIG;
const CONFIGURED = !CFG.SUPABASE_URL.includes("YOUR-PROJECT-ID") && !CFG.SUPABASE_ANON_KEY.includes("YOUR-ANON");

// The single connection to the remote database
const db = CONFIGURED ? supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY) : null;

// ---------- small helpers --------------------------------------------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

function esc(str) {
  return String(str ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
function money(n) {
  return CFG.CURRENCY + " " + Number(n || 0).toLocaleString("en-ZA", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}
function fmtDate(d) {
  return new Date(d).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" });
}
function param(name) { return new URLSearchParams(location.search).get(name); }
const PLACEHOLDER_IMG = "data:image/svg+xml;utf8," + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200"><rect width="200" height="200" fill="#eef1f5"/><path d="M60 135l30-38 22 26 16-18 22 30z" fill="#c5ccd6"/><circle cx="130" cy="75" r="12" fill="#c5ccd6"/></svg>'
);

function toast(msg, type = "ok") {
  let box = $("#toast-box");
  if (!box) { box = document.createElement("div"); box.id = "toast-box"; document.body.appendChild(box); }
  const t = document.createElement("div");
  t.className = "toast " + type;
  t.textContent = msg;
  box.appendChild(t);
  setTimeout(() => t.classList.add("hide"), 3200);
  setTimeout(() => t.remove(), 3700);
}

// ---------- auth ------------------------------------------------------
let _profile = undefined;
async function getProfile() {
  if (_profile !== undefined) return _profile;
  if (!db) return (_profile = null);
  const { data: { session } } = await db.auth.getSession();
  if (!session) return (_profile = null);
  const { data } = await db.from("profiles").select("*").eq("id", session.user.id).single();
  return (_profile = data || null);
}

// Redirect away if the user is not allowed on this page
async function requireRole(roles, loginMode = "") {
  const p = await getProfile();
  if (!p) {
    const q = new URLSearchParams();
    if (loginMode) q.set("mode", loginMode);
    q.set("next", (location.pathname.split("/").pop() || "index.html") + location.search);
    location.href = "login.html?" + q.toString();
    return null;
  }
  if (!roles.includes(p.role)) { location.href = "index.html"; return null; }
  return p;
}

async function logout() {
  if (db) await db.auth.signOut();
  location.href = "index.html";
}

function dashboardFor(role) {
  return role === "admin" ? "admin.html" : role === "vendor" ? "vendor.html" : "account.html";
}

// ---------- cart (stored in the browser) -----------------------------
const Cart = {
  key: "bonolo_cart",
  get() { try { return JSON.parse(localStorage.getItem(this.key)) || []; } catch { return []; } },
  save(items) { try { localStorage.setItem(this.key, JSON.stringify(items)); } catch {} updateCartBadge(); },
  add(product, qty = 1) {
    const items = this.get();
    const found = items.find(i => i.id === product.id);
    if (found) found.qty = Math.min(found.qty + qty, product.stock || 99);
    else items.push({ id: product.id, name: product.name, price: Number(product.price), image_url: product.image_url, stock: product.stock, qty });
    this.save(items);
    toast("Added to cart: " + product.name);
  },
  setQty(id, qty) {
    const items = this.get().map(i => i.id === id ? { ...i, qty: Math.max(1, Math.min(qty, i.stock || 99)) } : i);
    this.save(items);
  },
  remove(id) { this.save(this.get().filter(i => i.id !== id)); },
  clear() { this.save([]); },
  count() { return this.get().reduce((s, i) => s + i.qty, 0); },
  subtotal() { return this.get().reduce((s, i) => s + i.qty * i.price, 0); }
};
function deliveryFee(subtotal) { return subtotal === 0 || subtotal >= CFG.FREE_DELIVERY_FROM ? 0 : CFG.DELIVERY_FEE; }
function updateCartBadge() { const b = $("#cart-count"); if (b) b.textContent = Cart.count(); }

// ---------- header & footer ------------------------------------------
async function renderChrome() {
  const header = $("#site-header");
  if (header) {
    header.innerHTML = `
      <div class="topbar">
        <div class="wrap topbar-inner">
          <span>🚚 Free delivery on orders over ${money(CFG.FREE_DELIVERY_FROM)}</span>
          <span class="topbar-links">
            <a href="login.html?mode=register&role=vendor">Sell on ${esc(CFG.STORE_NAME)}</a>
            <a href="login.html?mode=manager">Store manager</a>
          </span>
        </div>
      </div>
      <div class="header-main">
        <div class="wrap header-inner">
          <a href="index.html" class="logo">${esc(CFG.STORE_NAME)}<span>.</span></a>
          <form class="search" action="index.html">
            <input name="q" type="search" placeholder="Search for products, brands…" value="${esc(param("q") || "")}">
            <button type="submit" aria-label="Search">🔍</button>
          </form>
          <nav class="header-actions">
            <span id="account-slot"><a href="login.html" class="hbtn">👤 <span class="hide-sm">Login</span></a></span>
            <a href="cart.html" class="hbtn cart-btn">🛒 <span class="hide-sm">Cart</span> <b id="cart-count">0</b></a>
          </nav>
        </div>
      </div>
      <div class="catbar"><div class="wrap catbar-inner" id="catbar"></div></div>`;
    updateCartBadge();

    const p = await getProfile();
    if (p) {
      const label = p.role === "admin" ? "Manager" : p.role === "vendor" ? "Seller hub" : "My account";
      $("#account-slot").innerHTML = `
        <div class="dropdown">
          <button class="hbtn" type="button">👤 <span class="hide-sm">${esc(p.full_name?.split(" ")[0] || label)}</span> ▾</button>
          <div class="dropdown-menu">
            <a href="${dashboardFor(p.role)}">${label}</a>
            ${p.role !== "buyer" ? `<a href="account.html">My orders</a>` : ""}
            <button type="button" id="logout-btn">Log out</button>
          </div>
        </div>`;
      $("#logout-btn").onclick = logout;
      $(".dropdown > button").onclick = e => { e.stopPropagation(); $(".dropdown").classList.toggle("open"); };
      document.addEventListener("click", () => $(".dropdown")?.classList.remove("open"));
    }

    if (db) {
      const { data: cats } = await db.from("categories").select("*").order("name");
      $("#catbar").innerHTML = `<a href="index.html">All</a>` +
        (cats || []).map(c => `<a href="index.html?cat=${c.id}">${esc(c.name)}</a>`).join("");
    }
  }

  const footer = $("#site-footer");
  if (footer) {
    footer.innerHTML = `
      <div class="wrap footer-grid">
        <div><div class="logo light">${esc(CFG.STORE_NAME)}<span>.</span></div><p>Shop thousands of products from local sellers, delivered to your door.</p></div>
        <div><h4>Shop</h4><a href="index.html">All products</a><a href="cart.html">Cart</a><a href="account.html">My orders</a></div>
        <div><h4>Sell</h4><a href="login.html?mode=register&role=vendor">Become a seller</a><a href="vendor.html">Seller hub</a></div>
        <div><h4>Manage</h4><a href="login.html?mode=manager">Store manager login</a></div>
      </div>
      <div class="wrap footer-bottom">© ${new Date().getFullYear()} ${esc(CFG.STORE_NAME)}. All rights reserved.</div>`;
  }

  if (!CONFIGURED) {
    const n = document.createElement("div");
    n.className = "config-warning";
    n.innerHTML = "⚠️ Database not connected yet. Open <b>js/config.js</b> and add your Supabase URL and anon key (see README.md).";
    document.body.prepend(n);
  }
}

// Product card used on several pages
function productCard(p) {
  const deal = p.old_price && Number(p.old_price) > Number(p.price);
  const pct = deal ? Math.round((1 - p.price / p.old_price) * 100) : 0;
  return `
    <article class="card">
      <a href="product.html?id=${p.id}" class="card-img">
        ${deal ? `<span class="badge">-${pct}%</span>` : ""}
        <img src="${esc(p.image_url || PLACEHOLDER_IMG)}" alt="${esc(p.name)}" loading="lazy" onerror="this.src='${PLACEHOLDER_IMG}'">
      </a>
      <div class="card-body">
        <a href="product.html?id=${p.id}" class="card-title">${esc(p.name)}</a>
        <div class="price-row">
          <span class="price">${money(p.price)}</span>
          ${deal ? `<span class="old-price">${money(p.old_price)}</span>` : ""}
        </div>
        <div class="stock ${p.stock > 0 ? "in" : "out"}">${p.stock > 0 ? (p.stock < 5 ? "Only " + p.stock + " left" : "In stock") : "Out of stock"}</div>
        <button class="btn btn-primary btn-block add-btn" data-id="${p.id}" ${p.stock > 0 ? "" : "disabled"}>Add to cart</button>
      </div>
    </article>`;
}
function wireAddButtons(root, products) {
  $$(".add-btn", root).forEach(b => b.onclick = () => {
    const p = products.find(x => x.id == b.dataset.id);
    if (p) Cart.add(p);
  });
}

// Upload an image to Supabase Storage, returns its public URL
async function uploadImage(file, userId) {
  const ext = file.name.split(".").pop().toLowerCase();
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const { error } = await db.storage.from("product-images").upload(path, file, { upsert: false });
  if (error) throw error;
  return db.storage.from("product-images").getPublicUrl(path).data.publicUrl;
}

document.addEventListener("DOMContentLoaded", renderChrome);
