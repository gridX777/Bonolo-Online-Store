// Store manager dashboard: sellers, users, products, orders, categories
let users = [], products = [], orders = [], cats = [];
const ORDER_STATUSES = ["pending", "paid", "processing", "shipped", "delivered", "cancelled"];

async function loadData() {
  const [u, p, o, c] = await Promise.all([
    db.from("profiles").select("*").order("created_at", { ascending: false }),
    db.from("products").select("*").order("created_at", { ascending: false }),
    db.from("orders").select("*, order_items(*)").order("created_at", { ascending: false }),
    db.from("categories").select("*").order("name")
  ]);
  users = u.data || []; products = p.data || []; orders = o.data || []; cats = c.data || [];
}
const userName = id => { const u = users.find(x => x.id === id); return u ? (u.store_name || u.full_name || u.email) : "—"; };

const tabs = {
  overview() {
    const revenue = orders.filter(o => o.status !== "cancelled").reduce((s, o) => s + Number(o.total), 0);
    const pendingVendors = users.filter(u => u.role === "vendor" && !u.approved);
    return `
      <div class="stats">
        <div class="stat"><div class="label">Total sales</div><div class="value">${money(revenue)}</div></div>
        <div class="stat"><div class="label">Orders</div><div class="value">${orders.length}</div></div>
        <div class="stat"><div class="label">Buyers</div><div class="value">${users.filter(u => u.role === "buyer").length}</div></div>
        <div class="stat"><div class="label">Sellers</div><div class="value">${users.filter(u => u.role === "vendor").length}</div></div>
        <div class="stat"><div class="label">Products</div><div class="value">${products.length}</div></div>
      </div>
      ${pendingVendors.length ? `<div class="notice">🏪 <b>${pendingVendors.length} seller(s)</b> waiting for approval. <a href="#" data-goto="vendors" style="text-decoration:underline">Review now</a></div>` : ""}
      <div class="panel"><h2>Latest orders</h2>${orderTable(orders.slice(0, 8))}</div>`;
  },

  vendors() {
    const v = users.filter(u => u.role === "vendor");
    if (!v.length) return `<div class="panel empty"><div class="big">🏪</div>No sellers yet.</div>`;
    return `<div class="panel table-wrap"><table>
      <tr><th>Store</th><th>Owner</th><th>Email</th><th>Products</th><th>Status</th><th></th></tr>
      ${v.map(u => `<tr>
        <td><b>${esc(u.store_name || "—")}</b></td><td>${esc(u.full_name)}</td><td>${esc(u.email)}</td>
        <td>${products.filter(p => p.vendor_id === u.id).length}</td>
        <td><span class="pill ${u.approved ? "approved" : "pending"}">${u.approved ? "approved" : "pending"}</span></td>
        <td>${u.approved
          ? `<button class="btn btn-danger btn-sm" data-approve="${u.id}" data-val="false">Suspend</button>`
          : `<button class="btn btn-primary btn-sm" data-approve="${u.id}" data-val="true">Approve</button>`}</td>
      </tr>`).join("")}
    </table></div>`;
  },

  users() {
    return `<div class="panel table-wrap"><table>
      <tr><th>Name</th><th>Email</th><th>Joined</th><th>Role</th><th></th></tr>
      ${users.map(u => `<tr>
        <td>${esc(u.full_name || "—")}</td><td>${esc(u.email)}</td><td>${fmtDate(u.created_at)}</td>
        <td><select data-role="${u.id}">${["buyer", "vendor", "admin"].map(r => `<option ${r === u.role ? "selected" : ""}>${r}</option>`).join("")}</select></td>
        <td><button class="btn btn-danger btn-sm" data-deluser="${u.id}">Remove</button></td>
      </tr>`).join("")}
    </table></div>`;
  },

  products() {
    if (!products.length) return `<div class="panel empty"><div class="big">📦</div>No products yet.</div>`;
    return `<div class="panel table-wrap"><table>
      <tr><th></th><th>Product</th><th>Seller</th><th>Price</th><th>Stock</th><th>Status</th><th></th></tr>
      ${products.map(p => `<tr>
        <td><img class="thumb" src="${esc(p.image_url || PLACEHOLDER_IMG)}" alt=""></td>
        <td><a href="product.html?id=${p.id}">${esc(p.name)}</a></td><td>${esc(userName(p.vendor_id))}</td>
        <td>${money(p.price)}</td><td>${p.stock}</td>
        <td><span class="pill ${p.is_active ? "active" : "hidden-p"}">${p.is_active ? "Live" : "Hidden"}</span></td>
        <td class="actions">
          <button class="btn btn-outline btn-sm" data-toggle="${p.id}" data-val="${!p.is_active}">${p.is_active ? "Hide" : "Show"}</button>
          <button class="btn btn-danger btn-sm" data-delprod="${p.id}">Delete</button></td>
      </tr>`).join("")}
    </table></div>`;
  },

  orders() {
    return `<div class="panel">${orderTable(orders)}</div>`;
  },

  categories() {
    return `<div class="panel" style="max-width:600px">
      <form id="cat-form" class="row" style="grid-template-columns:80px 1fr auto;align-items:end">
        <label>Icon<input name="icon" value="🛍️" maxlength="4"></label>
        <label>New category<input name="name" required></label>
        <label><button class="btn btn-primary">Add</button></label>
      </form>
      <table>${cats.map(c => `<tr><td style="font-size:22px;width:50px">${esc(c.icon)}</td><td>${esc(c.name)}</td>
        <td style="text-align:right"><button class="btn btn-danger btn-sm" data-delcat="${c.id}">Delete</button></td></tr>`).join("")}</table>
    </div>`;
  }
};

function orderTable(list) {
  if (!list.length) return `<p class="muted">No orders yet.</p>`;
  return `<div class="table-wrap"><table>
    <tr><th>Order</th><th>Buyer</th><th>Items</th><th>Total</th><th>Status</th></tr>
    ${list.map(o => `<tr>
      <td><b>#${o.id}</b><br><span class="muted">${fmtDate(o.created_at)}</span></td>
      <td>${esc(o.shipping_name)}<br><span class="muted" style="font-size:12px">${esc(o.shipping_address)}</span></td>
      <td style="font-size:13px">${o.order_items.map(i => `${i.quantity} × ${esc(i.name)} <span class="muted">(${esc(userName(i.vendor_id))})</span>`).join("<br>")}</td>
      <td>${money(o.total)}</td>
      <td><select data-ostatus="${o.id}">${ORDER_STATUSES.map(s => `<option ${s === o.status ? "selected" : ""}>${s}</option>`).join("")}</select></td>
    </tr>`).join("")}
  </table></div>`;
}

async function act(promise, msg, tab) {
  const { error } = await promise;
  if (error) return toast(error.message, "error");
  toast(msg); await loadData(); showTab(tab);
}

function showTab(name) {
  $$(".side-nav button").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
  $("#tab").innerHTML = tabs[name]();

  $$("[data-goto]").forEach(a => a.onclick = e => { e.preventDefault(); showTab(a.dataset.goto); });
  $$("[data-approve]").forEach(b => b.onclick = () =>
    act(db.from("profiles").update({ approved: b.dataset.val === "true" }).eq("id", b.dataset.approve),
      b.dataset.val === "true" ? "Seller approved" : "Seller suspended", "vendors"));
  $$("[data-role]").forEach(s => s.onchange = () => {
    if (!confirm(`Change this user's role to "${s.value}"?`)) return showTab("users");
    act(db.from("profiles").update({ role: s.value, approved: s.value !== "vendor" }).eq("id", s.dataset.role), "Role updated", "users");
  });
  $$("[data-deluser]").forEach(b => b.onclick = () => {
    if (confirm("Remove this user's profile? (To fully delete the login, also delete them in Supabase > Authentication.)"))
      act(db.from("profiles").delete().eq("id", b.dataset.deluser), "User removed", "users");
  });
  $$("[data-toggle]").forEach(b => b.onclick = () =>
    act(db.from("products").update({ is_active: b.dataset.val === "true" }).eq("id", b.dataset.toggle), "Product updated", "products"));
  $$("[data-delprod]").forEach(b => b.onclick = () => {
    if (confirm("Delete this product?")) act(db.from("products").delete().eq("id", b.dataset.delprod), "Product deleted", "products");
  });
  $$("[data-ostatus]").forEach(s => s.onchange = () =>
    act(db.from("orders").update({ status: s.value }).eq("id", s.dataset.ostatus), "Order updated", name));
  $$("[data-delcat]").forEach(b => b.onclick = () => {
    if (confirm("Delete this category? Products in it will become uncategorised.")) act(db.from("categories").delete().eq("id", b.dataset.delcat), "Category deleted", "categories");
  });
  const cf = $("#cat-form");
  if (cf) cf.onsubmit = e => { e.preventDefault(); act(db.from("categories").insert({ name: cf.elements["name"].value.trim(), icon: cf.icon.value }), "Category added", "categories"); };
}

document.addEventListener("DOMContentLoaded", async () => {
  const me = await requireRole(["admin"], "manager");
  if (!me) return;
  await loadData();
  $$(".side-nav button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
  showTab("overview");
});
