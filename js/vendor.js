// Seller hub: products, orders, store settings
let me, cats = [], myProducts = [], myItems = [];
const ITEM_STATUSES = ["pending", "processing", "shipped", "delivered", "cancelled"];

async function loadData() {
  const [c, p, i] = await Promise.all([
    db.from("categories").select("*").order("name"),
    db.from("products").select("*").eq("vendor_id", me.id).order("created_at", { ascending: false }),
    db.from("order_items").select("*, orders(id, created_at, shipping_name, shipping_phone, shipping_address)")
      .eq("vendor_id", me.id).order("id", { ascending: false })
  ]);
  cats = c.data || []; myProducts = p.data || []; myItems = i.data || [];
}

const tabs = {
  overview() {
    const revenue = myItems.filter(i => i.status !== "cancelled").reduce((s, i) => s + i.unit_price * i.quantity, 0);
    const open = myItems.filter(i => ["pending", "processing"].includes(i.status)).length;
    const low = myProducts.filter(p => p.stock < 5);
    return `
      <div class="stats">
        <div class="stat"><div class="label">Sales</div><div class="value">${money(revenue)}</div></div>
        <div class="stat"><div class="label">Items to ship</div><div class="value">${open}</div></div>
        <div class="stat"><div class="label">Products</div><div class="value">${myProducts.length}</div></div>
        <div class="stat"><div class="label">Low stock</div><div class="value">${low.length}</div></div>
      </div>
      <div class="panel"><h2>Low stock</h2>
        ${low.length ? `<table><tr><th>Product</th><th>Stock</th></tr>${low.map(p => `<tr><td>${esc(p.name)}</td><td><b>${p.stock}</b></td></tr>`).join("")}</table>` : `<p class="muted">All products are well stocked.</p>`}
      </div>`;
  },

  products() {
    if (!myProducts.length) return `<div class="panel empty"><div class="big">📦</div><p>You have no products yet.</p></div>`;
    return `<div class="panel table-wrap"><table>
      <tr><th></th><th>Name</th><th>Price</th><th>Stock</th><th>Status</th><th></th></tr>
      ${myProducts.map(p => `<tr>
        <td><img class="thumb" src="${esc(p.image_url || PLACEHOLDER_IMG)}" alt=""></td>
        <td><a href="product.html?id=${p.id}">${esc(p.name)}</a></td>
        <td>${money(p.price)}</td><td>${p.stock}</td>
        <td><span class="pill ${p.is_active ? "active" : "hidden-p"}">${p.is_active ? "Live" : "Hidden"}</span></td>
        <td class="actions"><button class="btn btn-outline btn-sm" data-edit="${p.id}">Edit</button>
          <button class="btn btn-danger btn-sm" data-del="${p.id}">Delete</button></td>
      </tr>`).join("")}
    </table></div>`;
  },

  orders() {
    if (!myItems.length) return `<div class="panel empty"><div class="big">🧾</div><p>No orders yet.</p></div>`;
    return `<div class="panel table-wrap"><table>
      <tr><th>Order</th><th>Item</th><th>Qty</th><th>Amount</th><th>Deliver to</th><th>Status</th></tr>
      ${myItems.map(i => `<tr>
        <td>#${i.order_id}<br><span class="muted">${i.orders ? fmtDate(i.orders.created_at) : ""}</span></td>
        <td>${esc(i.name)}</td><td>${i.quantity}</td><td>${money(i.unit_price * i.quantity)}</td>
        <td style="font-size:13px">${esc(i.orders?.shipping_name)}<br>${esc(i.orders?.shipping_phone)}<br><span class="muted">${esc(i.orders?.shipping_address)}</span></td>
        <td><select data-status="${i.id}">${ITEM_STATUSES.map(s => `<option ${s === i.status ? "selected" : ""}>${s}</option>`).join("")}</select></td>
      </tr>`).join("")}
    </table></div>`;
  },

  store() {
    return `<div class="panel" style="max-width:520px"><h2>Store settings</h2>
      <form id="store-form">
        <label>Store name<input name="store_name" value="${esc(me.store_name || "")}" required></label>
        <label>Your name<input name="full_name" value="${esc(me.full_name || "")}"></label>
        <label>Phone<input name="phone" value="${esc(me.phone || "")}"></label>
        <button class="btn btn-dark">Save</button>
      </form></div>`;
  }
};

function showTab(name) {
  $$(".side-nav button").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  $("#tab").innerHTML = tabs[name]();

  $$("[data-edit]").forEach(b => b.onclick = () => productForm(myProducts.find(p => p.id == b.dataset.edit)));
  $$("[data-del]").forEach(b => b.onclick = async () => {
    if (!confirm("Delete this product?")) return;
    const { error } = await db.from("products").delete().eq("id", b.dataset.del);
    if (error) return toast(error.message, "error");
    toast("Product deleted"); await loadData(); showTab("products");
  });
  $$("[data-status]").forEach(s => s.onchange = async () => {
    const { error } = await db.from("order_items").update({ status: s.value }).eq("id", s.dataset.status);
    toast(error ? error.message : "Status updated", error ? "error" : "ok");
    if (!error) await loadData();
  });
  const sf = $("#store-form");
  if (sf) sf.onsubmit = async e => {
    e.preventDefault();
    const upd = { store_name: sf.store_name.value, full_name: sf.full_name.value, phone: sf.phone.value };
    const { error } = await db.from("profiles").update(upd).eq("id", me.id);
    if (error) return toast(error.message, "error");
    Object.assign(me, upd); $("#store-name").textContent = "· " + me.store_name; toast("Store saved");
  };
}

function productForm(p = null) {
  if (!me.approved) return toast("Your seller account is waiting for approval", "error");
  const m = document.createElement("div");
  m.className = "modal";
  m.innerHTML = `<div class="modal-box">
    <h2>${p ? "Edit product" : "Add product"}</h2>
    <form id="pform">
      <label>Product name<input name="name" required value="${esc(p?.name || "")}"></label>
      <label>Category<select name="category_id">${cats.map(c => `<option value="${c.id}" ${p?.category_id == c.id ? "selected" : ""}>${esc(c.name)}</option>`).join("")}</select></label>
      <div class="row">
        <label>Price (${CFG.CURRENCY})<input name="price" type="number" step="0.01" min="0" required value="${p?.price ?? ""}"></label>
        <label>Was price (optional)<input name="old_price" type="number" step="0.01" min="0" value="${p?.old_price ?? ""}"></label>
      </div>
      <div class="row">
        <label>Stock<input name="stock" type="number" min="0" required value="${p?.stock ?? 1}"></label>
        <label>Visible in shop<select name="is_active"><option value="true">Yes</option><option value="false" ${p && !p.is_active ? "selected" : ""}>No (hidden)</option></select></label>
      </div>
      <label>Description<textarea name="description">${esc(p?.description || "")}</textarea></label>
      <label>Image (upload)<input name="image" type="file" accept="image/*"></label>
      <label>…or image URL<input name="image_url" type="url" value="${esc(p?.image_url || "")}"></label>
      <div class="actions"><button class="btn btn-primary" id="psave">Save product</button><button type="button" class="btn btn-outline" id="pcancel">Cancel</button></div>
    </form></div>`;
  document.body.appendChild(m);
  $("#pcancel").onclick = () => m.remove();
  m.onclick = e => { if (e.target === m) m.remove(); };

  $("#pform").onsubmit = async e => {
    e.preventDefault();
    const f = e.target, btn = $("#psave");
    btn.disabled = true; btn.textContent = "Saving…";
    try {
      let image_url = f.image_url.value.trim() || null;
      if (f.image.files[0]) image_url = await uploadImage(f.image.files[0], me.id);
      const row = {
        name: f.elements["name"].value.trim(),
        category_id: Number(f.category_id.value) || null,
        price: Number(f.price.value),
        old_price: f.old_price.value ? Number(f.old_price.value) : null,
        stock: parseInt(f.stock.value),
        is_active: f.is_active.value === "true",
        description: f.description.value,
        image_url
      };
      const { error } = p
        ? await db.from("products").update(row).eq("id", p.id)
        : await db.from("products").insert({ ...row, vendor_id: me.id });
      if (error) throw error;
      m.remove(); toast(p ? "Product updated" : "Product added");
      await loadData(); showTab("products");
    } catch (err) {
      toast(err.message, "error"); btn.disabled = false; btn.textContent = "Save product";
    }
  };
}

document.addEventListener("DOMContentLoaded", async () => {
  me = await requireRole(["vendor"]);
  if (!me) return;
  $("#store-name").textContent = me.store_name ? "· " + me.store_name : "";
  if (me.role === "vendor" && !me.approved) {
    $("#approval").innerHTML = `<div class="notice">⏳ <b>Your seller account is waiting for approval.</b> The store manager will review it soon. You can set up your store details in the meantime.</div>`;
    $("#new-product").disabled = true;
  }
  await loadData();
  $$(".side-nav button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
  $("#new-product").onclick = () => productForm();
  showTab("overview");
});
