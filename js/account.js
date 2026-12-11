// Buyer account: profile + order history
document.addEventListener("DOMContentLoaded", async () => {
  const p = await requireRole(["buyer", "vendor", "admin"]);
  if (!p) return;

  const form = $("#profile-form");
  form.full_name.value = p.full_name || "";
  form.phone.value = p.phone || "";
  form.email.value = p.email || "";
  form.onsubmit = async e => {
    e.preventDefault();
    const { error } = await db.from("profiles").update({ full_name: form.full_name.value, phone: form.phone.value }).eq("id", p.id);
    toast(error ? error.message : "Profile saved", error ? "error" : "ok");
  };

  const { data: orders, error } = await db.from("orders")
    .select("*, order_items(*)").eq("buyer_id", p.id).order("created_at", { ascending: false });
  const box = $("#orders");
  if (error) { box.innerHTML = `<p class="muted">${esc(error.message)}</p>`; return; }
  if (!orders.length) { box.innerHTML = `<div class="empty"><div class="big">🧾</div>No orders yet. <a href="index.html" style="color:var(--brand)">Start shopping</a></div>`; return; }

  box.innerHTML = orders.map(o => `
    <div class="order-card">
      <div class="order-head">
        <div><b>Order #${o.id}</b> <span class="muted">· ${fmtDate(o.created_at)}</span></div>
        <div><span class="pill ${o.status}">${o.status}</span> <b style="margin-left:8px">${money(o.total)}</b></div>
      </div>
      ${o.order_items.map(i => `
        <div class="sum-line" style="font-size:14px">
          <span>${i.quantity} × ${i.product_id ? `<a href="product.html?id=${i.product_id}">${esc(i.name)}</a>` : esc(i.name)}</span>
          <span><span class="pill ${i.status}">${i.status}</span></span>
        </div>`).join("")}
      <div class="muted" style="font-size:13px;margin-top:6px">Deliver to: ${esc(o.shipping_address)}</div>
    </div>`).join("");
});
