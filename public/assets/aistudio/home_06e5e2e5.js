// Home page: categories, search, product listing
const PAGE_SIZE = 24;
let page = 0, shown = [];

async function loadCategories() {
  if (!db) return [];
  const { data } = await db.from("categories").select("*").order("name");
  const active = param("cat");
  $("#cat-tiles").innerHTML = (data || []).map(c =>
    `<a class="cat-tile ${active == c.id ? "active" : ""}" href="index.html?cat=${c.id}#products"><span>${esc(c.icon)}</span>${esc(c.name)}</a>`
  ).join("");
  return data || [];
}

async function loadProducts(reset = true) {
  const grid = $("#grid");
  if (!db) { grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><div class="big">🔌</div>Connect your database to see products.</div>`; return; }
  if (reset) { page = 0; shown = []; grid.innerHTML = `<p class="muted">Loading…</p>`; }

  let q = db.from("products").select("*").eq("is_active", true);
  const search = param("q"), cat = param("cat"), sort = $("#sort").value;
  if (search) q = q.ilike("name", `%${search}%`);
  if (cat) q = q.eq("category_id", cat);
  if (sort === "low") q = q.order("price", { ascending: true });
  else if (sort === "high") q = q.order("price", { ascending: false });
  else if (sort === "deals") q = q.not("old_price", "is", null).order("created_at", { ascending: false });
  else q = q.order("created_at", { ascending: false });

  const { data, error } = await q.range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1);
  if (error) { grid.innerHTML = `<p class="muted">Could not load products: ${esc(error.message)}</p>`; return; }

  shown = shown.concat(data);
  if (!shown.length) {
    grid.innerHTML = `<div class="empty" style="grid-column:1/-1"><div class="big">🔎</div>No products found${search ? ` for “${esc(search)}”` : ""}.</div>`;
  } else {
    grid.innerHTML = shown.map(productCard).join("");
    wireAddButtons(grid, shown);
  }
  $("#more").classList.toggle("hidden", data.length < PAGE_SIZE);
}

document.addEventListener("DOMContentLoaded", async () => {
  const cats = await loadCategories();
  const search = param("q"), cat = param("cat");
  if (search || cat) $("#hero").classList.add("hidden");
  if (search) $("#list-title").textContent = `Results for “${search}”`;
  else if (cat) $("#list-title").textContent = cats.find(c => c.id == cat)?.name || "Products";

  $("#sort").onchange = () => loadProducts(true);
  $("#more").onclick = () => { page++; loadProducts(false); };
  loadProducts(true);
});
