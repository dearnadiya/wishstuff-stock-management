import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const SUPABASE_URL = window.WISHSTUFF_CONFIG?.SUPABASE_URL || '';
const SUPABASE_ANON_KEY = window.WISHSTUFF_CONFIG?.SUPABASE_ANON_KEY || '';
const STATUSES = ['List','Ordered','Shipping WH','Arrived WH','Shipping INA','Arrived WH INA','Shipping Admin','Arrived'];
const STATUS_ICONS = {'List':'📦','Ordered':'🛒','Shipping WH':'📦','Arrived WH':'🏠','Shipping INA':'🚢','Arrived WH INA':'🏡','Shipping Admin':'🚚','Arrived':'✅'};
const $ = (s) => document.querySelector(s);
let supabase, currentUser, items = [], proofMap = new Map(), openGroups = new Set(STATUSES);
let editingId = null;

const esc = (v='') => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const notify = (msg, bad=false) => { const n=$('#toast'); n.textContent=msg; n.className=`toast show ${bad?'bad':''}`; setTimeout(()=>n.className='toast',3000); };
const ready = () => SUPABASE_URL && SUPABASE_ANON_KEY && !SUPABASE_URL.includes('YOUR_PROJECT') && !SUPABASE_ANON_KEY.includes('YOUR_');

$('#app').innerHTML = `
  <main class="shell">
    <header class="topbar"><div class="brand"><span class="brand-mark">📦</span><div><small>GO WISHSTUFF ADMIN</small><h1>Pembelian Stok</h1></div></div><div class="top-actions"><span id="user-email" class="user-email"></span><button id="refresh" class="btn ghost hidden">↻ Refresh</button><button id="logout" class="btn ghost hidden">Keluar</button></div></header>
    <section id="setup" class="panel setup hidden"><h2>Hubungkan Supabase Wishstuff</h2><p>Isi konfigurasi project Supabase baru melalui file <code>.env</code>. Panduan lengkap ada di README.</p></section>
    <section id="login" class="login panel hidden"><div class="login-icon">📦</div><h2>Wishstuff Stock Purchase</h2><p>Masuk menggunakan akun Google yang sudah didaftarkan sebagai admin.</p><button id="google-login" class="btn primary wide">Masuk dengan Google</button><small>Akses hanya untuk email admin yang terdaftar.</small></section>
    <section id="denied" class="login panel hidden"><div class="login-icon">🔒</div><h2>Akses Ditolak</h2><p>Email ini belum terdaftar sebagai admin GO Wishstuff.</p><button id="logout-denied" class="btn ghost">Keluar</button></section>
    <section id="dashboard" class="hidden">
      <div class="intro-row"><div><h2>📦 Pembelian Stok</h2><p>Catat pembelian barang dari seller dan pantau status tracking.</p></div><div class="actions"><button id="new-item" class="btn primary">＋ Tambah Pembelian</button></div></div>
      <div class="stats">
        <div class="stat"><span>Total Barang</span><strong id="stat-total">0</strong></div>
        <div class="stat"><span>Total Jumlah Pembelian</span><strong id="stat-purchase">0</strong></div>
        <div class="stat"><span>Total Kebutuhan GO</span><strong id="stat-go">0</strong></div>
        <div class="stat"><span>Dalam Proses</span><strong id="stat-process">0</strong></div>
      </div>
      <div class="searchbar"><span>⌕</span><input id="search" placeholder="Cari nomor order / tracking / nama barang / seller / WH / box..." /><button id="clear-search" class="clear">×</button></div>
      <div class="filters"><label>Seller/Web <select id="seller-filter"><option value="">Semua seller</option></select></label><label>Warehouse <select id="wh-filter"><option value="">Semua WH</option></select></label><label>Status <select id="status-filter"><option value="">Semua status</option>${STATUSES.map(s=>`<option>${s}</option>`).join('')}</select></label><button id="reset-filters" class="btn ghost small">Reset Filter</button></div>
      <section class="list-panel"><div class="list-heading"><strong>Daftar Pembelian</strong><span id="result-count">0 barang</span></div><div id="groups"></div></section>
    </section>
  </main>
  <div id="modal" class="modal hidden"><div class="modal-card"><div class="modal-head"><div><small>DATA PEMBELIAN</small><h2 id="modal-title">Tambah Pembelian</h2></div><button id="close-modal" class="x">×</button></div>
    <form id="purchase-form">
      <div class="form-grid">
        <label>Nama Seller/Web *<input name="seller_web" required placeholder="Nama seller atau website"></label>
        <label>Jasa TF/CO<input name="tf_co_service" placeholder="Nama jasa TF/CO"></label>
        <label>Nama WH<input name="warehouse_name" placeholder="Nama warehouse"></label>
        <label>Nomor Order<input name="order_number" placeholder="Nomor order"></label>
        <label>Tracking<input name="tracking_number" placeholder="Nomor tracking"></label>
        <label>Box WH<input name="warehouse_box" placeholder="Kode/nama box"></label>
        <label class="full">Nama Barang *<input name="item_name" required placeholder="Nama barang"></label>
        <label>Jumlah Pembelian *<input name="purchase_quantity" type="number" min="0" step="1" required value="1"></label>
        <label>Jumlah Kebutuhan GO *<input name="go_quantity" type="number" min="0" step="1" required value="0"></label>
        <label class="full">Status Tracking<select name="tracking_status">${STATUSES.map(s=>`<option value="${s}">${s}</option>`).join('')}</select></label>
        <label class="full">Proof CO/Seller — bisa pilih beberapa foto<input id="proof-files" type="file" accept="image/jpeg,image/png,image/webp" multiple><small class="hint">Maksimal 10 MB per foto. Format JPG, PNG, WebP.</small><div id="existing-proofs" class="proofs"></div></label>
      </div>
      <div class="form-foot"><button type="button" id="cancel-form" class="btn ghost">Batal</button><button class="btn primary" type="submit">Simpan Pembelian</button></div>
    </form>
  </div></div>
  <div id="toast" class="toast"></div>`;

function show(id){ ['setup','login','denied','dashboard'].forEach(x=>$('#'+x).classList.toggle('hidden',x!==id)); }
function openModal(item=null){
  editingId=item?.id||null; $('#modal-title').textContent=item?'Edit Pembelian':'Tambah Pembelian';
  const f=$('#purchase-form'); f.reset(); $('#existing-proofs').innerHTML='';
  if(item){ for(const [k,v] of Object.entries(item)) if(f.elements[k]) f.elements[k].value=v??''; renderProofs(item.id); }
  $('#modal').classList.remove('hidden');
}
function closeModal(){ $('#modal').classList.add('hidden'); editingId=null; $('#purchase-form').reset(); $('#existing-proofs').innerHTML=''; }
async function checkAdmin(user){
  const {data,error}=await supabase.from('admins').select('email').ilike('email',user.email).maybeSingle();
  if(error) throw error;
  return !!data;
}
async function boot(){
  if(!ready()){ show('setup'); return; }
  supabase=createClient(SUPABASE_URL,SUPABASE_ANON_KEY);
  $('#google-login').onclick=async()=>{ const {error}=await supabase.auth.signInWithOAuth({provider:'google',options:{redirectTo:window.location.origin + window.location.pathname}}); if(error) notify(error.message,true); };
  $('#logout').onclick=logout; $('#logout-denied').onclick=logout;
  $('#refresh').onclick=loadItems; $('#new-item').onclick=()=>openModal();
  $('#close-modal').onclick=closeModal; $('#cancel-form').onclick=closeModal;
  $('#purchase-form').onsubmit=saveItem;
  $('#search').oninput=renderGroups; $('#clear-search').onclick=()=>{$('#search').value='';renderGroups();};
  ['seller-filter','wh-filter','status-filter'].forEach(id=>$('#'+id).onchange=renderGroups);
  $('#reset-filters').onclick=()=>{ $('#search').value=''; $('#seller-filter').value=''; $('#wh-filter').value=''; $('#status-filter').value=''; renderGroups(); };
  const {data:{session}}=await supabase.auth.getSession();
  if(session) await handleSession(session);
  supabase.auth.onAuthStateChange((_event,session)=>{ if(session) setTimeout(()=>handleSession(session),0); else {currentUser=null;show('login');} });
}
async function handleSession(session){
  currentUser=session.user; $('#user-email').textContent=currentUser.email||'';
  try{ const allowed=await checkAdmin(currentUser); if(!allowed){show('denied');return;} show('dashboard'); $('#refresh').classList.remove('hidden'); $('#logout').classList.remove('hidden'); await loadItems(); }
  catch(e){notify('Gagal memeriksa akses admin: '+e.message,true);show('denied');}
}
async function logout(){ if(supabase) await supabase.auth.signOut(); show('login'); $('#logout').classList.add('hidden'); $('#refresh').classList.add('hidden'); }
async function loadItems(){
  const {data,error}=await supabase.from('purchase_items').select('*').order('created_at',{ascending:false});
  if(error){notify('Gagal memuat data: '+error.message,true);return;}
  items=data||[]; updateStats(); updateFilters(); renderGroups();
}
function updateStats(){
  $('#stat-total').textContent=items.length;
  $('#stat-purchase').textContent=items.reduce((a,x)=>a+Number(x.purchase_quantity||0),0);
  $('#stat-go').textContent=items.reduce((a,x)=>a+Number(x.go_quantity||0),0);
  $('#stat-process').textContent=items.filter(x=>x.tracking_status!=='Arrived').length;
}
function updateFilters(){
  const fill=(id,key,label)=>{const el=$(id),old=el.value,vals=[...new Set(items.map(x=>x[key]).filter(Boolean))].sort();el.innerHTML=`<option value="">${label}</option>`+vals.map(v=>`<option value="${esc(v)}">${esc(v)}</option>`).join('');el.value=vals.includes(old)?old:'';};
  fill('#seller-filter','seller_web','Semua seller');fill('#wh-filter','warehouse_name','Semua WH');
}
function filtered(){
  const q=$('#search').value.trim().toLowerCase(),seller=$('#seller-filter').value,wh=$('#wh-filter').value,status=$('#status-filter').value;
  return items.filter(x=>{
    const hay=[x.order_number,x.tracking_number,x.item_name,x.seller_web,x.warehouse_name,x.warehouse_box,x.tf_co_service].join(' ').toLowerCase();
    return (!q||hay.includes(q))&&(!seller||x.seller_web===seller)&&(!wh||x.warehouse_name===wh)&&(!status||x.tracking_status===status);
  });
}
function renderGroups(){
  const list=filtered(); $('#result-count').textContent=`${list.length} barang`;
  const groups=STATUSES.map(s=>[s,list.filter(x=>x.tracking_status===s)]).filter(([s,a])=>a.length);
  $('#groups').innerHTML=groups.length?groups.map(([status,arr])=>`
    <section class="group"><button class="group-toggle" data-status="${status}"><span>${STATUS_ICONS[status]} &nbsp;${status} <small>(${arr.length} barang)</small></span><span>${openGroups.has(status)?'▾':'▸'}</span></button>
    ${openGroups.has(status)?`<div class="group-content">${arr.map(item=>`
      <article class="item-row"><div class="item-main"><div class="item-title">${esc(item.item_name)}</div><div class="item-meta"><span>Order: ${esc(item.order_number||'—')}</span><span>Seller: ${esc(item.seller_web)}</span><span>Tracking: ${esc(item.tracking_number||'—')}</span><span>WH: ${esc(item.warehouse_name||'—')}</span><span>Box: ${esc(item.warehouse_box||'—')}</span></div><div class="qty-line">Pembelian: <b>${item.purchase_quantity}</b> · Kebutuhan GO: <b>${item.go_quantity}</b> · Sisa: <b>${Number(item.purchase_quantity)-Number(item.go_quantity)}</b></div></div><div class="item-actions"><select class="quick-status" data-id="${item.id}" aria-label="Ubah status">${STATUSES.map(s=>`<option ${s===item.tracking_status?'selected':''}>${s}</option>`).join('')}</select><button class="btn ghost small edit" data-id="${item.id}">Edit</button><button class="btn danger small delete" data-id="${item.id}">Hapus</button></div><div class="proof-link" data-proof="${item.id}">Lihat proof CO/Seller</div></article>`).join('')}</div>`:''}</section>`).join(''):'<div class="empty">Tidak ada data pembelian yang cocok.</div>';
  document.querySelectorAll('.group-toggle').forEach(b=>b.onclick=()=>{const s=b.dataset.status;openGroups.has(s)?openGroups.delete(s):openGroups.add(s);renderGroups();});
  document.querySelectorAll('.quick-status').forEach(el=>el.onchange=()=>changeStatus(el.dataset.id,el.value));
  document.querySelectorAll('.edit').forEach(b=>b.onclick=()=>openModal(items.find(x=>x.id===b.dataset.id)));
  document.querySelectorAll('.delete').forEach(b=>b.onclick=()=>deleteItem(b.dataset.id));
  document.querySelectorAll('.proof-link').forEach(b=>b.onclick=()=>renderProofs(b.dataset.proof,true));
}
async function saveItem(e){
  e.preventDefault(); const f=e.currentTarget,fd=new FormData(f),payload={};
  ['seller_web','tf_co_service','warehouse_name','order_number','tracking_number','warehouse_box','item_name'].forEach(k=>payload[k]=String(fd.get(k)||'').trim()||null);
  payload.purchase_quantity=Number(fd.get('purchase_quantity'));payload.go_quantity=Number(fd.get('go_quantity'));payload.tracking_status=fd.get('tracking_status');
  if(payload.go_quantity>payload.purchase_quantity && !confirm('Jumlah Kebutuhan GO lebih besar dari Jumlah Pembelian. Tetap simpan?')) return;
  let result;
  if(editingId){const old=items.find(x=>x.id===editingId);result=await supabase.from('purchase_items').update(payload).eq('id',editingId).select().single();if(!result.error&&old.tracking_status!==payload.tracking_status)await addHistory(editingId,old.tracking_status,payload.tracking_status);}
  else {result=await supabase.from('purchase_items').insert(payload).select().single();if(!result.error)await addHistory(result.data.id,null,payload.tracking_status);}
  if(result.error){notify('Gagal menyimpan: '+result.error.message,true);return;}
  const id=editingId||result.data.id;
  const files=$('#proof-files').files;
  for(const file of files){if(file.size>10*1024*1024){notify(`${file.name} lebih dari 10 MB`,true);continue;}const path=`${id}/${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,'_')}`;const up=await supabase.storage.from('wishstuff-proofs').upload(path,file);if(up.error){notify('Upload proof gagal: '+up.error.message,true);continue;}await supabase.from('purchase_proofs').insert({purchase_item_id:id,storage_path:path,file_name:file.name});}
  closeModal();notify('Pembelian berhasil disimpan.');await loadItems();
}
async function addHistory(id,oldStatus,newStatus){await supabase.from('tracking_history').insert({purchase_item_id:id,old_status:oldStatus,new_status:newStatus,changed_by:currentUser?.email||''});}
async function changeStatus(id,status){const old=items.find(x=>x.id===id);const {error}=await supabase.from('purchase_items').update({tracking_status:status}).eq('id',id);if(error){notify(error.message,true);return;}await addHistory(id,old?.tracking_status,status);notify('Status tracking diperbarui.');await loadItems();}
async function deleteItem(id){if(!confirm('Hapus data barang ini beserta proof-nya?'))return;const {data:proofs}=await supabase.from('purchase_proofs').select('*').eq('purchase_item_id',id);if(proofs?.length){await supabase.storage.from('wishstuff-proofs').remove(proofs.map(p=>p.storage_path));}const {error}=await supabase.from('purchase_items').delete().eq('id',id);if(error){notify(error.message,true);return;}notify('Data pembelian dihapus.');await loadItems();}
async function renderProofs(id,asPopup=false){
  const {data,error}=await supabase.from('purchase_proofs').select('*').eq('purchase_item_id',id).order('created_at');
  if(error){notify(error.message,true);return;}
  const urls=[];for(const p of (data||[])){const {data:u}=await supabase.storage.from('wishstuff-proofs').createSignedUrl(p.storage_path,3600);if(u?.signedUrl)urls.push({name:p.file_name,url:u.signedUrl});}
  const html=urls.length?urls.map(p=>`<a href="${esc(p.url)}" target="_blank" rel="noreferrer">${esc(p.name)}</a>`).join(' · '):'<span class="hint">Belum ada proof tersimpan.</span>';
  if(asPopup){const w=window.open('','_blank','width=600,height=500');if(w){w.document.write(`<title>Proof CO/Seller</title><h3>Proof CO/Seller</h3><p>${html}</p>`);w.document.close();}}
  else $('#existing-proofs').innerHTML=html;
}
boot();
