// Login / Register for buyers & sellers, plus a separate Store Manager login
const mode = param("mode") || "login";       // login | register | manager
const next = param("next");

function render(tab) {
  const box = $("#auth");

  if (mode === "manager") {
    box.innerHTML = `
      <span class="manager-badge">Store manager</span>
      <h1>Manager login</h1>
      <p class="muted">For store administrators only.</p>
      <form id="login-form">
        <label>Email<input name="email" type="email" required autocomplete="username"></label>
        <label>Password<input name="password" type="password" required autocomplete="current-password"></label>
        <button class="btn btn-dark btn-block">Log in to dashboard</button>
      </form>
      <p class="muted" style="margin-top:16px;font-size:14px"><a href="login.html">← Customer & seller login</a></p>`;
    $("#login-form").onsubmit = e => doLogin(e, true);
    return;
  }

  const preRole = param("role") === "vendor" ? "vendor" : "buyer";
  box.innerHTML = `
    <div class="tabs">
      <button type="button" data-t="login" class="${tab === "login" ? "active" : ""}">Log in</button>
      <button type="button" data-t="register" class="${tab === "register" ? "active" : ""}">Create account</button>
    </div>
    ${tab === "login" ? `
      <form id="login-form">
        <label>Email<input name="email" type="email" required autocomplete="username"></label>
        <label>Password<input name="password" type="password" required autocomplete="current-password"></label>
        <button class="btn btn-primary btn-block">Log in</button>
        <p style="margin-top:12px;font-size:14px"><a href="#" id="forgot" style="color:var(--brand)">Forgot password?</a></p>
      </form>` : `
      <form id="register-form">
        <div class="role-pick">
          <label><input type="radio" name="role" value="buyer" ${preRole === "buyer" ? "checked" : ""}>🛍️ Buyer<small>I want to shop</small></label>
          <label><input type="radio" name="role" value="vendor" ${preRole === "vendor" ? "checked" : ""}>🏪 Seller<small>I want to sell</small></label>
        </div>
        <label>Full name<input name="full_name" required></label>
        <label id="store-field" class="${preRole === "vendor" ? "" : "hidden"}">Store name<input name="store_name"></label>
        <label>Email<input name="email" type="email" required autocomplete="username"></label>
        <label>Password<input name="password" type="password" required minlength="6" autocomplete="new-password"></label>
        <button class="btn btn-primary btn-block">Create account</button>
      </form>`}
    <p class="muted" style="margin-top:16px;font-size:13px;text-align:center"><a href="login.html?mode=manager">Store manager login →</a></p>`;

  $$(".tabs button").forEach(b => b.onclick = () => render(b.dataset.t));
  if (tab === "login") {
    $("#login-form").onsubmit = e => doLogin(e, false);
    $("#forgot").onclick = async e => {
      e.preventDefault();
      const email = $("#login-form [name=email]").value;
      if (!email) return toast("Type your email first", "error");
      const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("?")[0] });
      toast(error ? error.message : "Password reset email sent", error ? "error" : "ok");
    };
  } else {
    $$("[name=role]").forEach(r => r.onchange = () => {
      const isV = $("[name=role]:checked").value === "vendor";
      $("#store-field").classList.toggle("hidden", !isV);
      $("[name=store_name]").required = isV;
    });
    $("[name=store_name]").required = preRole === "vendor";
    $("#register-form").onsubmit = doRegister;
  }
}

async function doLogin(e, managerOnly) {
  e.preventDefault();
  if (!db) return toast("Database not connected – edit js/config.js", "error");
  const f = new FormData(e.target);
  const btn = e.target.querySelector("button"); btn.disabled = true;
  const { error } = await db.auth.signInWithPassword({ email: f.get("email"), password: f.get("password") });
  btn.disabled = false;
  if (error) return toast(error.message, "error");

  _profile = undefined;
  const p = await getProfile();
  if (managerOnly && p?.role !== "admin") {
    await db.auth.signOut();
    return toast("This account is not a store manager", "error");
  }
  // buyers go back to shopping, sellers/managers to their dashboards
  location.href = next || (!p || p.role === "buyer" ? "index.html" : dashboardFor(p.role));
}

async function doRegister(e) {
  e.preventDefault();
  if (!db) return toast("Database not connected – edit js/config.js", "error");
  const f = new FormData(e.target);
  const role = f.get("role");
  const btn = e.target.querySelector("button"); btn.disabled = true;
  const { data, error } = await db.auth.signUp({
    email: f.get("email"),
    password: f.get("password"),
    options: { data: { full_name: f.get("full_name"), role, store_name: f.get("store_name") || null } }
  });
  btn.disabled = false;
  if (error) return toast(error.message, "error");

  if (!data.session) {
    $("#auth").innerHTML = `<div class="empty"><div class="big">📧</div><h2>Check your email</h2>
      <p>We sent a confirmation link to <b>${esc(f.get("email"))}</b>. Click it, then log in.</p>
      <a href="login.html" class="btn btn-primary">Back to login</a></div>`;
    return;
  }
  location.href = role === "vendor" ? "vendor.html" : (next || "index.html");
}

document.addEventListener("DOMContentLoaded", async () => {
  const p = await getProfile();
  if (p && mode !== "manager") { location.href = next || dashboardFor(p.role); return; }
  render(mode === "register" ? "register" : "login");
});
