-- =====================================================================
--  BONOLO STORE – DATABASE SCHEMA (Supabase / PostgreSQL)
--  Paste this whole file into Supabase > SQL Editor > New query > Run
-- =====================================================================

-- ---------- 1. PROFILES (one row per user account) -------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text,
  email       text,
  phone       text,
  role        text not null default 'buyer' check (role in ('buyer','vendor','admin')),
  store_name  text,                       -- vendors only
  approved    boolean not null default false, -- vendors must be approved by the store manager
  created_at  timestamptz not null default now()
);

-- Helper functions (security definer so they can be used inside RLS policies)
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_approved_vendor() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'vendor' and approved);
$$;

-- Create a profile automatically when someone signs up.
-- A user can only choose 'buyer' or 'vendor'. Admins are promoted manually (see README).
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  r text := coalesce(new.raw_user_meta_data->>'role', 'buyer');
begin
  if r not in ('buyer','vendor') then r := 'buyer'; end if;
  insert into profiles (id, full_name, email, role, store_name, approved)
  values (
    new.id,
    new.raw_user_meta_data->>'full_name',
    new.email,
    r,
    case when r = 'vendor' then new.raw_user_meta_data->>'store_name' end,
    r = 'buyer'   -- buyers are approved immediately, vendors wait for the manager
  );
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Stop normal users from changing their own role / approval status
create or replace function public.protect_profile_fields() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- auth.uid() is null when YOU run SQL in the Supabase dashboard, so that is allowed
  if auth.uid() is not null and not is_admin() then
    new.role := old.role;
    new.approved := old.approved;
  end if;
  return new;
end; $$;

drop trigger if exists protect_profile on public.profiles;
create trigger protect_profile before update on public.profiles
  for each row execute function public.protect_profile_fields();

-- ---------- 2. CATEGORIES -------------------------------------------
create table if not exists public.categories (
  id    serial primary key,
  name  text not null unique,
  icon  text default '🛍️'
);

insert into public.categories (name, icon) values
  ('Electronics','💻'), ('Cellphones','📱'), ('Home & Kitchen','🏠'),
  ('Fashion','👕'), ('Beauty','💄'), ('Sport','⚽'),
  ('Toys','🧸'), ('Books','📚'), ('Groceries','🛒')
on conflict (name) do nothing;

-- ---------- 3. PRODUCTS ---------------------------------------------
create table if not exists public.products (
  id           bigint generated always as identity primary key,
  vendor_id    uuid not null references public.profiles(id) on delete cascade,
  category_id  int references public.categories(id) on delete set null,
  name         text not null,
  description  text,
  price        numeric(12,2) not null check (price >= 0),
  old_price    numeric(12,2),             -- optional "was" price, shows a deal badge
  stock        int not null default 0 check (stock >= 0),
  image_url    text,
  is_active    boolean not null default true,  -- manager or vendor can hide a product
  created_at   timestamptz not null default now()
);
create index if not exists products_vendor_idx   on public.products(vendor_id);
create index if not exists products_category_idx on public.products(category_id);

-- ---------- 4. ORDERS -----------------------------------------------
create table if not exists public.orders (
  id               bigint generated always as identity primary key,
  buyer_id         uuid not null references public.profiles(id) on delete cascade,
  total            numeric(12,2) not null,
  status           text not null default 'pending'
                   check (status in ('pending','paid','processing','shipped','delivered','cancelled')),
  shipping_name    text,
  shipping_phone   text,
  shipping_address text,
  created_at       timestamptz not null default now()
);

create table if not exists public.order_items (
  id          bigint generated always as identity primary key,
  order_id    bigint not null references public.orders(id) on delete cascade,
  product_id  bigint references public.products(id) on delete set null,
  vendor_id   uuid not null references public.profiles(id),
  name        text not null,          -- copy of product name at time of purchase
  unit_price  numeric(12,2) not null, -- copy of price at time of purchase
  quantity    int not null check (quantity > 0),
  status      text not null default 'pending'
              check (status in ('pending','processing','shipped','delivered','cancelled'))
);
create index if not exists order_items_vendor_idx on public.order_items(vendor_id);
create index if not exists order_items_order_idx  on public.order_items(order_id);

-- ---------- 5. PLACE ORDER (runs on the server, so prices can't be faked) ---
-- items: [{"product_id": 1, "quantity": 2}, ...]
create or replace function public.place_order(
  items jsonb, ship_name text, ship_phone text, ship_address text
) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  new_order_id bigint;
  it jsonb;
  p products%rowtype;
  qty int;
  order_total numeric(12,2) := 0;
begin
  if auth.uid() is null then raise exception 'You must be logged in'; end if;
  if jsonb_array_length(items) = 0 then raise exception 'Cart is empty'; end if;

  insert into orders (buyer_id, total, shipping_name, shipping_phone, shipping_address)
  values (auth.uid(), 0, ship_name, ship_phone, ship_address)
  returning id into new_order_id;

  for it in select * from jsonb_array_elements(items) loop
    qty := (it->>'quantity')::int;
    if qty is null or qty < 1 then raise exception 'Invalid quantity'; end if;

    select * into p from products where id = (it->>'product_id')::bigint for update;
    if not found or not p.is_active then raise exception 'A product in your cart is no longer available'; end if;
    if p.stock < qty then raise exception 'Not enough stock for "%" (only % left)', p.name, p.stock; end if;

    update products set stock = stock - qty where id = p.id;
    insert into order_items (order_id, product_id, vendor_id, name, unit_price, quantity)
    values (new_order_id, p.id, p.vendor_id, p.name, p.price, qty);
    order_total := order_total + p.price * qty;
  end loop;

  -- Delivery: R60, free from R500 (keep in sync with js/config.js)
  if order_total < 500 then order_total := order_total + 60; end if;

  update orders set total = order_total where id = new_order_id;
  return new_order_id;
end; $$;

grant execute on function public.place_order(jsonb, text, text, text) to authenticated;

-- ---------- 6. ROW LEVEL SECURITY (who can see / change what) -------
alter table public.profiles    enable row level security;
alter table public.categories  enable row level security;
alter table public.products    enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;

-- PROFILES
drop policy if exists "profiles: read own or admin" on public.profiles;
create policy "profiles: read own or admin" on public.profiles
  for select using (id = auth.uid() or is_admin());

drop policy if exists "profiles: update own or admin" on public.profiles;
create policy "profiles: update own or admin" on public.profiles
  for update using (id = auth.uid() or is_admin());

drop policy if exists "profiles: admin delete" on public.profiles;
create policy "profiles: admin delete" on public.profiles
  for delete using (is_admin());

-- Public view so shoppers can see the store name of a vendor (no emails/phones)
create or replace view public.vendor_stores
with (security_invoker = false) as
  select id, store_name from public.profiles where role = 'vendor' and approved;
grant select on public.vendor_stores to anon, authenticated;

-- CATEGORIES
drop policy if exists "categories: anyone read" on public.categories;
create policy "categories: anyone read" on public.categories for select using (true);
drop policy if exists "categories: admin write" on public.categories;
create policy "categories: admin write" on public.categories for all using (is_admin()) with check (is_admin());

-- PRODUCTS
drop policy if exists "products: public read active" on public.products;
create policy "products: public read active" on public.products
  for select using (is_active or vendor_id = auth.uid() or is_admin());

drop policy if exists "products: vendor insert" on public.products;
create policy "products: vendor insert" on public.products
  for insert with check (vendor_id = auth.uid() and is_approved_vendor());

drop policy if exists "products: vendor/admin update" on public.products;
create policy "products: vendor/admin update" on public.products
  for update using (vendor_id = auth.uid() or is_admin())
  with check (vendor_id = auth.uid() or is_admin());

drop policy if exists "products: vendor/admin delete" on public.products;
create policy "products: vendor/admin delete" on public.products
  for delete using (vendor_id = auth.uid() or is_admin());

-- Helpers that look across orders/order_items without triggering RLS recursion
create or replace function public.is_order_buyer(oid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from orders where id = oid and buyer_id = auth.uid());
$$;
create or replace function public.vendor_in_order(oid bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from order_items where order_id = oid and vendor_id = auth.uid());
$$;

-- ORDERS (inserts only happen through place_order)
drop policy if exists "orders: buyer/admin read" on public.orders;
create policy "orders: buyer/admin read" on public.orders
  for select using (buyer_id = auth.uid() or is_admin() or vendor_in_order(id));
drop policy if exists "orders: admin update" on public.orders;
create policy "orders: admin update" on public.orders
  for update using (is_admin());

-- ORDER ITEMS
drop policy if exists "order_items: read" on public.order_items;
create policy "order_items: read" on public.order_items
  for select using (vendor_id = auth.uid() or is_admin() or is_order_buyer(order_id));
drop policy if exists "order_items: vendor/admin update" on public.order_items;
create policy "order_items: vendor/admin update" on public.order_items
  for update using (vendor_id = auth.uid() or is_admin());

-- ---------- 7. IMAGE STORAGE ----------------------------------------
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do nothing;

drop policy if exists "images: public read" on storage.objects;
create policy "images: public read" on storage.objects
  for select using (bucket_id = 'product-images');

-- Each user uploads into a folder named after their user id
drop policy if exists "images: owner upload" on storage.objects;
create policy "images: owner upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "images: owner delete" on storage.objects;
create policy "images: owner delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and (storage.foldername(name))[1] = auth.uid()::text);
