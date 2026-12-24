# GO Wishstuff — Stock Purchase Management

Aplikasi admin untuk mencatat pembelian stok GO Wishstuff. Database dan autentikasi harus menggunakan project Supabase BARU, terpisah dari Dear Nadiya.

## Fitur yang tersedia
- Login Google OAuth untuk beberapa email admin.
- Pembatasan akses melalui tabel `admins` dan Row Level Security.
- Satu record untuk satu barang; nomor order boleh dipakai berulang.
- Seller/Web, Jasa TF/CO, Nama WH, Nomor Order, Tracking, Box WH, Nama Barang.
- Jumlah Pembelian dan Jumlah Kebutuhan GO.
- Upload beberapa foto Proof CO/Seller per record.
- Delapan status tracking dan pengelompokan collapsible.
- Pencarian order, tracking, nama barang, seller, warehouse, box, dan jasa.
- Filter seller, warehouse, dan status.
- Edit/hapus data serta riwayat perubahan status.

## 1. Buat project Supabase baru
Buat project Supabase khusus GO Wishstuff. Jangan gunakan URL/key project Dear Nadiya.

## 2. Siapkan database
Di Supabase → SQL Editor, jalankan seluruh isi `supabase-schema.sql`.

Tambahkan email admin pertama melalui SQL:
```sql
insert into public.admins (email)
values ('email-admin-anda@gmail.com');
```
Tambahkan akun admin lain dengan cara yang sama. Email harus sama dengan akun Google yang dipakai login.

## 3. Aktifkan Google login
Di Supabase → Authentication → Providers → Google:
- Aktifkan Google provider.
- Masukkan Google OAuth Client ID dan Client Secret dari Google Cloud Console.
- Di Authentication → URL Configuration, masukkan URL lokal `http://localhost:5173` dan URL domain produksi ke Site URL / Redirect URLs sesuai kebutuhan.

## 4. Konfigurasi aplikasi
Salin `.env.example` menjadi `.env`, lalu isi:
```env
VITE_SUPABASE_URL=https://PROJECT-ANDA.supabase.co
VITE_SUPABASE_ANON_KEY=SUPABASE_ANON_KEY_ANDA
```
Gunakan anon/publishable key. Jangan pernah menaruh `service_role` key di frontend.

## 5. Jalankan lokal
```bash
npm install
npm run dev
```
Buka alamat lokal yang ditampilkan Vite, biasanya `http://localhost:5173`.

## 6. Build untuk hosting
```bash
npm run build
```
Folder hasil build adalah `dist`. Deploy ke Vercel atau hosting static lain. Tambahkan dua environment variable Supabase yang sama di pengaturan hosting, lalu tambahkan domain hosting ke Supabase Auth Redirect URLs.

## Catatan
- Foto proof disimpan di private Supabase Storage bucket `wishstuff-proofs`, lalu ditampilkan melalui signed URL.
- Setiap perubahan status dicatat di `tracking_history`.
- Angka dashboard merupakan jumlah record dan penjumlahan kuantitas, bukan data transaksi contoh.
- Admin baru harus dimasukkan ke tabel `admins` oleh pemilik project melalui Supabase SQL Editor.
