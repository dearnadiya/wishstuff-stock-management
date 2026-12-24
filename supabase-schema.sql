-- GO Wishstuff — Stock Purchase Management
-- Jalankan seluruh SQL ini di Supabase SQL Editor pada project BARU.

create table if not exists public.admins (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.purchase_items (
  id uuid primary key default gen_random_uuid(),
  seller_web text not null,
  tf_co_service text,
  warehouse_name text,
  order_number text,
  tracking_number text,
  warehouse_box text,
  item_name text not null,
  purchase_quantity integer not null default 0 check (purchase_quantity >= 0),
  go_quantity integer not null default 0 check (go_quantity >= 0),
  tracking_status text not null default 'List'
    check (tracking_status in ('List','Ordered','Shipping WH','Arrived WH','Shipping INA','Arrived WH INA','Shipping Admin','Arrived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.purchase_proofs (
  id uuid primary key default gen_random_uuid(),
  purchase_item_id uuid not null references public.purchase_items(id) on delete cascade,
  storage_path text not null,
  file_name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.tracking_history (
  id uuid primary key default gen_random_uuid(),
  purchase_item_id uuid not null references public.purchase_items(id) on delete cascade,
  old_status text,
  new_status text not null,
  changed_by text,
  changed_at timestamptz not null default now()
);

create index if not exists purchase_items_order_idx on public.purchase_items(order_number);
create index if not exists purchase_items_tracking_idx on public.purchase_items(tracking_number);
create index if not exists purchase_items_status_idx on public.purchase_items(tracking_status);
create index if not exists purchase_items_created_idx on public.purchase_items(created_at desc);

alter table public.admins enable row level security;
alter table public.purchase_items enable row level security;
alter table public.purchase_proofs enable row level security;
alter table public.tracking_history enable row level security;

-- Hanya email yang tercatat di admins dapat membaca/menulis data.
create or replace function public.is_wishstuff_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admins
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;

grant execute on function public.is_wishstuff_admin() to authenticated;

create policy "Admins can read admin list"
on public.admins for select to authenticated
using (public.is_wishstuff_admin());

create policy "Admins manage purchase items"
on public.purchase_items for all to authenticated
using (public.is_wishstuff_admin())
with check (public.is_wishstuff_admin());

create policy "Admins manage purchase proofs"
on public.purchase_proofs for all to authenticated
using (public.is_wishstuff_admin())
with check (public.is_wishstuff_admin());

create policy "Admins manage tracking history"
on public.tracking_history for all to authenticated
using (public.is_wishstuff_admin())
with check (public.is_wishstuff_admin());

-- Bucket untuk banyak foto proof per data barang.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('wishstuff-proofs', 'wishstuff-proofs', false, 10485760, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

create policy "Wishstuff admins read proof files"
on storage.objects for select to authenticated
using (bucket_id = 'wishstuff-proofs' and public.is_wishstuff_admin());

create policy "Wishstuff admins upload proof files"
on storage.objects for insert to authenticated
with check (bucket_id = 'wishstuff-proofs' and public.is_wishstuff_admin());

create policy "Wishstuff admins update proof files"
on storage.objects for update to authenticated
using (bucket_id = 'wishstuff-proofs' and public.is_wishstuff_admin())
with check (bucket_id = 'wishstuff-proofs' and public.is_wishstuff_admin());

create policy "Wishstuff admins delete proof files"
on storage.objects for delete to authenticated
using (bucket_id = 'wishstuff-proofs' and public.is_wishstuff_admin());

-- Tambahkan email admin pertama setelah mengganti alamat di bawah.
-- insert into public.admins (email) values ('admin@gmail.com');
