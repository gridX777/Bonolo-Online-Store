// Cart + checkout
function renderCart() {
  const items = Cart.get();
  const box = $("#cart");
  if (!items.length) {
    box.innerHTML = `<div class="panel empty"><div class="big">🛒</div><p>Your cart is empty.</p><a href="index.html" class="btn btn-primary">Continue shopping</a></div>`;
    return;
  }
  const sub = Cart.subtotal(), fee = deliveryFee(sub);
  box.innerHTML = `
    <div class="cart-layout">
      <div class="panel">
        ${items.map(i => `
          <div class="cart-item">
            <img src="${esc(i.image_url || PLACEHOLDER_IMG)}" alt="" onerror="this.src='${PLACEHOLDER_IMG}'">
            <div>
              <a href="product.html?id=${i.id}"><b>${esc(i.name)}</b></a>
              <div class="muted">${money(i.price)} each</div>
              <div class="qty">
                <input type="number" min="1" max="${i.stock || 99}" value="${i.qty}" data-qty="${i.id}">
                <button class="btn btn-danger btn-sm" data-remove="${i.id}">Remove</button>
              </div>
            </div>
            <b>${money(i.price * i.qty)}</b>
          </div>`).join("")}
      </div>
      <aside class="panel">
        <h2>Order summary</h2>
        <div class="sum-line"><span>Items (${Cart.count()})</span><span>${money(sub)}</span></div>
        <div class="sum-line"><span>Delivery</span><span>${fee ? money(fee) : "FREE"}</span></div>
        <div class="sum-line total"><span>Total</span><span>${money(sub + fee)}</span></div>
        <form id="checkout" style="margin-top:18px">
          <h3>Delivery details</h3>
          <label>Full name<input name="name" required></label>
          <label>Phone<input name="phone" type="tel" required></label>
          <label>Delivery address<textarea name="address" required placeholder="Street, suburb, city, postal code"></textarea></label>
          <button class="btn btn-primary btn-block" id="pay">Place order</button>
          <p class="muted" style="font-size:12px;margin-top:8px">Payment: pay on delivery / EFT. See README to add PayFast or Yoco.</p>
        </form>
      </aside>
    </div>`;

  $$("[data-qty]").forEach(inp => inp.onchange = () => { Cart.setQty(Number(inp.dataset.qty), parseInt(inp.value) || 1); renderCart(); });
  $$("[data-remove]").forEach(b => b.onclick = () => { Cart.remove(Number(b.dataset.remove)); renderCart(); });

  getProfile().then(p => {
    if (p) {
      $("#checkout [name=name]").value = p.full_name || "";
      $("#checkout [name=phone]").value = p.phone || "";
    }
  });

  $("#checkout").onsubmit = async e => {
    e.preventDefault();
    const profile = await getProfile();
    if (!profile) { toast("Please log in to place your order"); location.href = "login.html?next=cart.html"; return; }
    const f = new FormData(e.target);
    const btn = $("#pay"); btn.disabled = true; btn.textContent = "Placing order…";

    // place_order runs inside the database: it re-checks prices & stock, so nobody can fake a price
    const { data: orderId, error } = await db.rpc("place_order", {
      items: Cart.get().map(i => ({ product_id: i.id, quantity: i.qty })),
      ship_name: f.get("name"), ship_phone: f.get("phone"), ship_address: f.get("address")
    });
    if (error) { toast(error.message, "error"); btn.disabled = false; btn.textContent = "Place order"; return; }

    Cart.clear();
    $("#cart").innerHTML = `<div class="panel empty"><div class="big">🎉</div><h2>Thank you! Order #${orderId} placed.</h2>
      <p>The seller(s) will prepare your items. You can track the status in your account.</p>
      <a href="account.html" class="btn btn-dark">View my orders</a> <a href="index.html" class="btn btn-outline">Keep shopping</a></div>`;
  };
}

document.addEventListener("DOMContentLoaded", renderCart);
