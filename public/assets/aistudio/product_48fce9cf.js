// Single product page
document.addEventListener("DOMContentLoaded", async () => {
  const box = $("#product");
  const id = param("id");
  if (!db || !id) { box.innerHTML = `<div class="empty"><div class="big">📦</div>Product not found.</div>`; return; }

  const { data: p } = await db.from("products").select("*, categories(id, name)").eq("id", id).maybeSingle();
  if (!p) { box.innerHTML = `<div class="empty"><div class="big">📦</div>This product is not available.</div>`; return; }

  const { data: store } = await db.from("vendor_stores").select("store_name").eq("id", p.vendor_id).maybeSingle();
  document.title = p.name + " – " + CFG.STORE_NAME;
  const deal = p.old_price && Number(p.old_price) > Number(p.price);

  box.innerHTML = `
    <div class="crumbs"><a href="index.html">Home</a> › ${p.categories ? `<a href="index.html?cat=${p.categories.id}">${esc(p.categories.name)}</a> › ` : ""}${esc(p.name)}</div>
    <div class="product-layout">
      <div class="product-image"><img src="${esc(p.image_url || PLACEHOLDER_IMG)}" alt="${esc(p.name)}" onerror="this.src='${PLACEHOLDER_IMG}'"></div>
      <div class="product-info panel">
        <h1>${esc(p.name)}</h1>
        <p class="muted">Sold by <b>${esc(store?.store_name || "Marketplace seller")}</b></p>
        <h3>Description</h3>
        <p class="description">${esc(p.description || "No description yet.")}</p>
      </div>
      <aside class="buy-box panel">
        <div class="price-row"><span class="price">${money(p.price)}</span>${deal ? `<span class="old-price">${money(p.old_price)}</span>` : ""}</div>
        ${deal ? `<p style="color:var(--deal);font-weight:700;margin:4px 0">You save ${money(p.old_price - p.price)}</p>` : ""}
        <div class="stock ${p.stock > 0 ? "in" : "out"}">${p.stock > 0 ? p.stock + " in stock" : "Out of stock"}</div>
        <div class="qty"><span>Qty</span><input type="number" id="qty" value="1" min="1" max="${p.stock}"></div>
        <button class="btn btn-primary btn-block" id="add" ${p.stock > 0 ? "" : "disabled"}>🛒 Add to cart</button>
        <button class="btn btn-dark btn-block" id="buy" style="margin-top:8px" ${p.stock > 0 ? "" : "disabled"}>Buy now</button>
        <p class="muted" style="font-size:13px;margin-top:14px">🚚 ${Number(p.price) >= CFG.FREE_DELIVERY_FROM ? "Free delivery" : "Free delivery on orders over " + money(CFG.FREE_DELIVERY_FROM)}<br>↩️ 30-day returns</p>
      </aside>
    </div>`;

  const qty = () => Math.max(1, Math.min(parseInt($("#qty").value) || 1, p.stock));
  $("#add").onclick = () => Cart.add(p, qty());
  $("#buy").onclick = () => { Cart.add(p, qty()); location.href = "cart.html"; };

  // related products from same category
  if (p.category_id) {
    const { data: rel } = await db.from("products").select("*").eq("is_active", true)
      .eq("category_id", p.category_id).neq("id", p.id).limit(5);
    $("#related").innerHTML = (rel || []).map(productCard).join("") || `<p class="muted">No related products yet.</p>`;
    wireAddButtons($("#related"), rel || []);
  }
});
