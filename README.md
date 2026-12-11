# Bonolo – Online Marketplace

A multi-vendor online store (buyers, sellers and a store manager) built with plain **HTML, CSS and JavaScript**.

- **Website** → hosted free on **GitHub Pages**
- **Database, logins & image storage** → hosted remotely on **Supabase** (free tier, PostgreSQL)

```
Buyer's browser ──► GitHub Pages (your HTML/CSS/JS)
        │
        └────────► Supabase (remote database + login + images)
```

GitHub Pages can only serve static files and can't run a server, so the browser talks straight to Supabase. Supabase's **Row Level Security** rules (in `database/schema.sql`) decide what each user may see or change, so it is safe for the website to connect directly.

---

## What's included

| Page | Who | What it does |
|---|---|---|
| `index.html` | Everyone | Home page, categories, search, sort, deals |
| `product.html` | Everyone | Product details, add to cart, buy now |
| `cart.html` | Everyone (must log in to pay) | Cart, delivery fee, checkout |
| `login.html` | Buyers & sellers | Log in / create account (choose Buyer or Seller) |
| `login.html?mode=manager` | Store manager | Separate manager login |
| `account.html` | Logged-in users | Order history and profile |
| `vendor.html` | Sellers | Add/edit products, upload images, ship orders, store settings |
| `admin.html` | Store manager | Approve sellers, manage users, products, orders, categories |

```
online-store/
├── index.html  product.html  cart.html  login.html
├── account.html  vendor.html  admin.html
├── css/style.css
├── js/
│   ├── config.js      ← YOUR DATABASE CONNECTION GOES HERE
│   ├── common.js      (shared: DB client, header, cart, helpers)
│   ├── home.js  product.js  cart.js  login.js
│   └── account.js  vendor.js  admin.js
└── database/schema.sql  ← run this once in Supabase
```

---

## Step 1 – Create the remote database (Supabase)

1. Go to **https://supabase.com** and sign up (free).
2. Click **New project**.
   - Name: `bonolo-store`
   - Database password: choose a strong one and save it.
   - Region: **South Africa (Cape Town)** if it's offered, otherwise the closest one.
3. Wait about 2 minutes for the project to start.

## Step 2 – Create the tables

1. In your Supabase project, open **SQL Editor** in the left menu, then **New query**.
2. Open `database/schema.sql` from this project, copy **all** of it, and paste it in.
3. Click **Run**. You should see "Success. No rows returned".

This creates:
- tables: `profiles`, `categories`, `products`, `orders`, `order_items`
- the security rules (who can read and write what)
- a `place_order` function that checks prices and stock on the server, so nobody can fake a price
- a `product-images` storage bucket for product photos
- 9 starter categories

## Step 3 – Connect the website to the database

1. In Supabase, go to **Project Settings → API** (in newer dashboards it's **Project Settings → Data API** and **API Keys**).
2. Copy the **Project URL**, for example `https://abcdxyz.supabase.co`.
3. Copy the **anon / public** key (a long string starting with `eyJ...`, or `sb_publishable_...` on new projects).
4. Open `js/config.js` and paste them in:

```js
window.STORE_CONFIG = {
  SUPABASE_URL: "https://abcdxyz.supabase.co",
  SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6...",
  ...
};
```

> ✅ The **anon** key is meant to be public, so it's fine on GitHub.
> ❌ **Never** put the `service_role` / secret key in your code. It bypasses all security.

How the connection works (from `js/common.js`):

```js
const db = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY);

// examples used throughout the site
await db.from("products").select("*").eq("is_active", true);          // read
await db.from("products").insert({ name: "Kettle", price: 299, ... }); // write
await db.auth.signInWithPassword({ email, password });               // login
await db.rpc("place_order", { items, ship_name, ... });              // checkout
```

## Step 4 – Put the site on GitHub Pages or Vercel (automated deployment)

1. Create a new repository on GitHub, for example `bonolo-store`.
2. Push this project to the `main` branch:

   ```bash
   git init
   git add .
   git commit -m "Bonolo store"
   git branch -M main
   git remote add origin https://github.com/YOUR-USERNAME/bonolo-store.git
   git push -u origin main
   ```

### Option A: Automated GitHub Pages (`.github/workflows/deploy.yml`)
1. In your GitHub repo, go to **Settings → Pages**.
2. Under **Build and deployment → Source**, select **GitHub Actions**.
3. Every push to `main` automatically builds and publishes your store to:
   `https://YOUR-USERNAME.github.io/bonolo-store/`

### Option B: Automated Vercel (`vercel.json`)
1. Go to **https://vercel.com/new** and import your `bonolo-store` GitHub repository.
2. Leave the defaults (`vercel.json` is already configured) and click **Deploy**.
3. Every push to `main` automatically deploys your updated store to your `.vercel.app` link.

## Step 5 – Tell Supabase your website address

This is needed so sign-up confirmation and password-reset emails link back to your site.

1. In Supabase, go to **Authentication → URL Configuration**.
2. **Site URL**: `https://YOUR-USERNAME.github.io/bonolo-store/`
3. Under **Redirect URLs**, add: `https://YOUR-USERNAME.github.io/bonolo-store/**`

> While testing, you can turn off email confirmation under **Authentication → Sign In / Providers → Email → "Confirm email"**. Turn it back on before going live.

## Step 6 – Create your Store Manager account

For safety, nobody can sign up as a manager from the website.

1. On your live site, click **Login → Create account** and register normally as a Buyer, using your own email.
2. In Supabase, open the **SQL Editor** and run (use your email):

   ```sql
   update public.profiles
   set role = 'admin', approved = true
   where email = 'you@example.com';
   ```
3. Go to **Store manager** (top-right of the site, or `login.html?mode=manager`) and log in. You'll land on the manager dashboard.

From the dashboard you can promote other users to manager under **Users**.

---

## How the three roles work

**Buyer**
- Signs up → can shop straight away.
- Cart is saved in the browser. Logging in is required at checkout.
- Sees order history and the status of each item in **My account**.

**Seller (vendor)**
- Signs up with "Seller" selected and a store name.
- The account is **pending** until the store manager approves it. Sellers can't list products before approval.
- In **Seller hub**: add or edit products (with photo upload), see orders for their own items only, and update item status (processing → shipped → delivered).

**Store manager (admin)**
- Approves or suspends sellers.
- Changes user roles and removes users.
- Hides, shows or deletes any product.
- Sees all orders and updates order status.
- Adds and removes categories.

## Security, built into the database

- Users can't change their own role or approve themselves (a database trigger blocks it).
- Sellers can only edit their own products and see their own order items.
- Buyers only see their own orders.
- Prices and stock are checked inside `place_order` on the server, so editing the browser cart can't change the price.
- Images are uploaded into a folder named after the user, and only that user can upload there.

## Customising

- **Name, currency, delivery fee**: `js/config.js`. If you change the delivery fee or the free-delivery amount, also change the matching line in `place_order` in `schema.sql` (search for "Delivery") and re-run that function in the SQL Editor.
- **Colours**: the `:root` block at the top of `css/style.css`.
- **Categories**: from the manager dashboard.

## Adding real payments (next step)

Checkout currently creates orders as **pending**, which suits pay on delivery or EFT. When you're ready for card payments, South African options include **PayFast**, **Yoco** and **Paystack**. Card payments need a small server function to confirm each payment securely. Supabase **Edge Functions** can do this, so you still don't need your own server. After a successful payment, set the order's status to `paid`.

## Troubleshooting

| Problem | Fix |
|---|---|
| Yellow "Database not connected" bar | `js/config.js` still has the placeholder values. |
| "Invalid API key" | You copied the wrong key. Use the **anon / public** key. |
| Seller can't add products | The manager must approve them first (**admin → Sellers**). |
| "new row violates row-level security policy" | The user doesn't have permission for that action. This is the security rules working. |
| Confirmation email links to localhost | Set the Site URL (Step 5). |
| Changes don't show on GitHub Pages | Wait 1–2 minutes, then hard-refresh (Ctrl+Shift+R). |
| Testing locally | Open the folder in VS Code and use the **Live Server** extension. Opening the HTML files by double-clicking won't work properly. |
