import { useState, useEffect, useRef, useCallback } from "react";
import { createPortal } from "react-dom";

/* ════════════════════════════════════════════════════════════
   ТРАНСПОРТ
   ════════════════════════════════════════════════════════════ */
const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

class ApiError extends Error {
  constructor(message, status, fields) {
    super(message);
    this.name = "ApiError";
    this.status = status;          // 0 — сеть/CORS, сервер недоступен
    this.fields = fields || null;  // пофайловые ошибки DRF
  }
}

/* DRF отвечает тремя разными формами: {"поле":["текст"]}, {"error":"…"}, {"detail":"…"} */
function describeError(body, status) {
  if (!body || typeof body !== "object") return `Ошибка запроса (${status})`;
  if (typeof body.error === "string") return body.error;
  if (typeof body.detail === "string") return body.detail;
  const parts = Object.entries(body).map(([k, v]) => {
    const msg = Array.isArray(v) ? v.join(" ") : String(v);
    return k === "non_field_errors" ? msg : `${k}: ${msg}`;
  });
  return parts.length ? parts.join(" · ") : `Ошибка запроса (${status})`;
}

async function request(path, { method = "GET", body } = {}) {
  const url = path.startsWith("http") ? path : `${BASE_URL}${path}`;
  // Без завершающего слэша DefaultRouter отвечает 301 и теряет тело запроса.
  if (!path.startsWith("http") && !url.split("?")[0].endsWith("/"))
    throw new ApiError(`Путь API должен заканчиваться слэшем: ${path}`, 0);

  const isForm = typeof FormData !== "undefined" && body instanceof FormData;
  let res;
  try {
    res = await fetch(url, {
      method,
      // Для FormData заголовок не ставим — браузер сам добавит boundary.
      headers: body === undefined || isForm ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : (isForm ? body : JSON.stringify(body)),
      // credentials НЕ передаём: это включило бы SessionAuthentication, и все
      // записи начали бы падать с 403 CSRF при открытой сессии /admin/.
    });
  } catch {
    throw new ApiError("Сервер недоступен — запущен ли Django на :8000?", 0);
  }

  if (res.status === 204) return null;               // DELETE
  const text = await res.text();                     // при DEBUG=True 500 приходит как HTML
  let data = null;
  if (text) { try { data = JSON.parse(text); } catch { /* оставляем null */ } }

  if (!res.ok) {
    throw new ApiError(describeError(data, res.status), res.status,
                       data && !Array.isArray(data) ? data : null);
  }
  return data;
}

/* Идёт по next, пока страницы не кончатся: PAGE_SIZE=50, параметра page_size нет,
   поэтому без этого админка молча показывала бы только первые 50 записей. */
async function getAll(path) {
  const out = [];
  let next = path;
  for (let page = 0; next && page < 100; page++) {
    const d = await request(next);
    if (Array.isArray(d)) return out.concat(d);      // на случай неразбитого ответа
    out.push(...(d?.results || []));
    next = d?.next || null;                          // абсолютный URL, request его понимает
  }
  return out;
}

/* updatePrice/updateStock намеренно отсутствуют: модалка PATCH-ит цену и остаток
   вместе со всей записью, а второй путь записи к тем же колонкам даёт расхождения. */
const api = {
  getProducts:   ()             => getAll("/products/"),
  createProduct: (payload)      => request("/products/", { method: "POST", body: payload }),
  updateProduct: (id, payload)  => request(`/products/${id}/`, { method: "PATCH", body: payload }),
  deleteProduct: (id)           => request(`/products/${id}/`, { method: "DELETE" }),
  toggleActive:  (id)           => request(`/products/${id}/toggle_active/`,  { method: "PATCH" }),
  togglePopular: (id)           => request(`/products/${id}/toggle_popular/`, { method: "PATCH" }),

  getOrders:         ()           => getAll("/orders/"),
  updateOrderStatus: (id, status) => request(`/orders/${id}/status/`, { method: "PATCH", body: { status } }),

  getCategories:  ()            => getAll("/products/categories/"),
  createCategory: (payload)     => request("/products/categories/", { method: "POST", body: payload }),
  updateCategory: (id, payload) => request(`/products/categories/${id}/`, { method: "PATCH", body: payload }),
  deleteCategory: (id)          => request(`/products/categories/${id}/`, { method: "DELETE" }),

  getZones:   ()            => request("/config/zones/"),
  createZone: (payload)     => request("/config/zones/", { method: "POST", body: payload }),
  updateZone: (id, payload) => request(`/config/zones/${id}/`, { method: "PATCH", body: payload }),
  deleteZone: (id)          => request(`/config/zones/${id}/`, { method: "DELETE" }),

  getPayments:   ()            => request("/config/payments/"),
  updatePayment: (id, payload) => request(`/config/payments/${id}/`, { method: "PATCH", body: payload }),

  getSettings:    ()        => request("/config/settings/"),
  updateSettings: (payload) => request("/config/settings/", { method: "PATCH", body: payload }),
};

/* Normalise a product from the full ProductSerializer shape to what the UI expects */
function normaliseProduct(p) {
  return {
    id: p.id, name: p.name,
    cat: p.category_id || p.cat || "",
    price: p.price, cost: p.cost || 0, stock: p.stock,
    desc: p.description || p.desc || "",
    emoji: p.emoji || "🌸",
    grad: p.gradient || p.grad || "linear-gradient(140deg,#FAE0E8,#EFA8BC)",
    pop: p.is_popular ?? p.pop ?? false,
    active: p.is_active ?? p.active ?? true,
    photo: p.photo || null,
  };
}

const toInt = (v, fallback = 0) => {
  const n = typeof v === "number" ? v : parseInt(String(v ?? "").trim(), 10);
  return Number.isFinite(n) ? n : fallback;
};

/* Форма админки → ровно те поля, которые принимает ProductSerializer.
   Без этого форма слала cat/desc/grad/pop/active, сервер молча их выбрасывал
   и создавал товар без категории и без описания, отвечая 201 OK.
   photo здесь не участвует — оно уходит отдельно, через FormData. */
function denormaliseProduct(form) {
  return {
    name:        (form.name || "").trim(),
    category:    form.cat || null,        // строковый pk, например "Roses"; null очищает связь
    price:       toInt(form.price),
    cost:        toInt(form.cost),
    stock:       toInt(form.stock),
    description: form.desc || "",
    emoji:       form.emoji || "🌸",
    gradient:    form.grad,
    is_popular:  !!form.pop,
    is_active:   !!form.active,
  };
}

/* Проверка до отправки — экономит лишний запрос и повторяет ограничения модели. */
function validateProduct(form) {
  if (!form.name?.trim())     return "Укажите название товара.";
  if (toInt(form.price) <= 0) return "Цена должна быть числом больше нуля.";
  if (toInt(form.cost) < 0)   return "Себестоимость не может быть отрицательной.";
  if (toInt(form.stock) < 0)  return "Остаток не может быть отрицательным.";
  return null;
}

/* Статусы и способы оплаты — с запасным значением.
   Раньше sc[o.status] читался напрямую в четырёх местах, и любой статус вне
   списка ронял всю страницу в белый экран. */
const STATUS_META = {
  new:        { c:"var(--warn)",    l:"New",       next:"confirmed"  },
  confirmed:  { c:"var(--blue)",    l:"Confirmed", next:"delivering" },
  delivering: { c:"var(--violet)",  l:"On Way",    next:"delivered"  },
  delivered:  { c:"var(--success)", l:"Done",      next:null },
  cancelled:  { c:"var(--danger)",  l:"Cancelled", next:null },
};
const statusMeta = s => STATUS_META[s] || { c:"var(--tx-3)", l: s || "Unknown", next:null };

const PAY_META = {
  click: { i:"⚡", c:"var(--click)", l:"Click" },
  payme: { i:"💳", c:"var(--payme)", l:"Payme" },
  uzum:  { i:"🛍", c:"var(--uzum)",  l:"Uzum"  },
  cash:  { i:"💵", c:"var(--sage)",  l:"Cash"  },
};
const payMeta = p => PAY_META[p] || { i:"❓", c:"var(--tx-3)", l: p || "—" };

/* Normalise an order from backend shape to UI shape */
function normaliseOrder(o) {
  const itemStr = (o.items || []).map(i => `${i.product_name || i.name} × ${i.quantity || i.qty}`).join(", ");
  const ago = o.created_at ? new Date(o.created_at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }) : "";
  return {
    id: o.order_number || o.id,
    _id: o.id, // numeric DB id for API calls
    customer: o.customer_name, phone: o.customer_phone,
    addr: o.delivery_address, items: itemStr,
    amt: o.total, status: o.status, pay: o.payment_method,
    time: ago, gift: o.is_gift, note: o.gift_message || "",
    // Клиент подключил заказ к боту — значит смена статуса дойдёт до него сама.
    tg: !!o.telegram_linked,
  };
}

const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@400;500&family=Syne:wght@400;500;600;700;800&family=DM+Sans:wght@300;400;500;600&display=swap');
  *, *::before, *::after { margin:0; padding:0; box-sizing:border-box; }
  :root {
    --bg: #0F0D12; --surface: #1A1720; --surface2: #211E28; --surface3: #2A2733;
    --border: rgba(255,255,255,0.07); --border2: rgba(255,255,255,0.12);
    --rose: #E8829A; --rose-d: #C45A72; --rose-glow: rgba(232,130,154,0.15);
    --gold: #F0C060; --gold-d: #D09840;
    --sage: #72B48A; --sage-d: #4A8A62;
    --blue: #6A9FE0; --violet: #A07AE0;
    --click: #4A7AFF; --payme: #00AAFF; --uzum: #9B4AE0;
    --tx: #F0EAF2; --tx-2: #9A8AAA; --tx-3: #5A4A6A;
    --success: #4AC88A; --warn: #F0A840; --danger: #E05060;
    --r: 12px; --r-sm: 8px;
  }
  html, body { height: 100%; background: var(--bg); color: var(--tx); font-family: 'DM Sans', system-ui, sans-serif; }
  ::-webkit-scrollbar { width: 4px; }
  ::-webkit-scrollbar-track { background: transparent; }
  ::-webkit-scrollbar-thumb { background: var(--surface3); border-radius: 4px; }
  button { cursor: pointer; border: none; background: none; font-family: 'DM Sans', sans-serif; }
  input, textarea, select { font-family: 'DM Sans', sans-serif; -webkit-appearance: none; appearance: none; }
  @keyframes fadeIn { from{opacity:0;transform:translateY(8px)} to{opacity:1;transform:translateY(0)} }
  @keyframes slideIn { from{opacity:0;transform:translateX(-12px)} to{opacity:1;transform:translateX(0)} }
  @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:.4} }
  @keyframes spin { from{transform:rotate(0)} to{transform:rotate(360deg)} }
  @keyframes shimmer { 0%{background-position:-200% 0} 100%{background-position:200% 0} }
  @keyframes backdropIn { from{opacity:0} to{opacity:1} }
  @keyframes modalIn {
    from { opacity:0; transform: translateY(14px) scale(.96); }
    to   { opacity:1; transform: translateY(0)    scale(1);   }
  }
  .fade { animation: fadeIn .3s ease both; }
  .mono { font-family: 'DM Mono', monospace; }

  /* Уважаем системную настройку «уменьшить движение» */
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after { animation-duration:.01ms !important; transition-duration:.01ms !important; }
  }
`;

/* Демо-массивов initProducts/initOrders/initCategories/initPayments здесь
   больше нет: при недоступном сервере они делали админку похожей на рабочую,
   а клик по фейковому заказу отправлял PATCH /orders/undefined/status/.
   Все данные приходят с бэкенда. */

const GRADIENTS = [
  "linear-gradient(140deg,#FAE0E8,#EFA8BC)",
  "linear-gradient(140deg,#FCDDE8,#EAA8BC)",
  "linear-gradient(140deg,#FAF4D0,#F0E098)",
  "linear-gradient(140deg,#F2F0EA,#DDD8D0)",
  "linear-gradient(140deg,#EAE4F8,#C8B8F0)",
  "linear-gradient(140deg,#EAD8F8,#C0A0E8)",
  "linear-gradient(140deg,#FAE8D4,#EEB898)",
  "linear-gradient(140deg,#D0EAD8,#A8D0B8)",
  "linear-gradient(140deg,#F8E0EC,#DCA0B8)",
  "linear-gradient(140deg,#F8EAF8,#E4BAE0)",
];

const fmt = n => n.toLocaleString("ru-RU") + " UZS";
const fmtShort = n => n >= 1000000 ? (n/1000000).toFixed(1)+"M" : n >= 1000 ? (n/1000).toFixed(0)+"K" : n;
const genId = () => "#BL" + Math.floor(10000 + Math.random() * 90000);

/* ── SHARED COMPONENTS ── */
function Badge({ color, bg, children, style={} }) {
  return <span style={{ display:"inline-flex", alignItems:"center", gap:4, fontSize:"0.65rem", fontWeight:700, letterSpacing:"0.06em", textTransform:"uppercase", padding:"3px 9px", borderRadius:50, background: bg || "rgba(255,255,255,0.08)", color: color || "var(--tx-2)", ...style }}>{children}</span>;
}

function Toggle({ on, onChange, disabled = false }) {
  return (
    <div onClick={disabled ? undefined : onChange} style={{ width:40, height:22, borderRadius:11, background: on ? "var(--sage)" : "var(--surface3)", cursor: disabled ? "not-allowed" : "pointer", opacity: disabled ? 0.5 : 1, position:"relative", transition:"background .2s", flexShrink:0 }}>
      <div style={{ position:"absolute", top:3, left: on ? 21 : 3, width:16, height:16, borderRadius:"50%", background:"#fff", transition:"left .2s", boxShadow:"0 1px 4px rgba(0,0,0,.3)" }}/>
    </div>
  );
}

function Input({ label, value, onChange, placeholder="", type="text", prefix, suffix, style={}, inputRef }) {
  const [focus, setFocus] = useState(false);
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
      {label && <label style={{ fontSize:"0.65rem", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", color:"var(--tx-2)" }}>{label}</label>}
      <div style={{ display:"flex", alignItems:"center", background:"var(--surface3)", border:`1.5px solid ${focus ? "var(--rose)" : "var(--border)"}`, borderRadius:"var(--r-sm)", overflow:"hidden", transition:"border-color .2s" }}>
        {prefix && <span style={{ padding:"0 10px", color:"var(--tx-2)", fontSize:"0.82rem", flexShrink:0 }}>{prefix}</span>}
        <input ref={inputRef} type={type} value={value} onChange={onChange} placeholder={placeholder}
          onFocus={()=>setFocus(true)} onBlur={()=>setFocus(false)}
          style={{ flex:1, padding:"9px 12px", background:"transparent", border:"none", color:"var(--tx)", fontSize:"0.84rem", outline:"none", ...style }}
        />
        {suffix && <span style={{ padding:"0 10px", color:"var(--tx-2)", fontSize:"0.82rem", flexShrink:0 }}>{suffix}</span>}
      </div>
    </div>
  );
}

function Textarea({ label, value, onChange, placeholder="", rows=3 }) {
  const [focus, setFocus] = useState(false);
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
      {label && <label style={{ fontSize:"0.65rem", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", color:"var(--tx-2)" }}>{label}</label>}
      <textarea value={value} onChange={onChange} placeholder={placeholder} rows={rows}
        onFocus={()=>setFocus(true)} onBlur={()=>setFocus(false)}
        style={{ padding:"9px 12px", background:"var(--surface3)", border:`1.5px solid ${focus?"var(--rose)":"var(--border)"}`, borderRadius:"var(--r-sm)", color:"var(--tx)", fontSize:"0.84rem", outline:"none", resize:"vertical", lineHeight:1.5, transition:"border-color .2s", minHeight: rows*36 }}
      />
    </div>
  );
}

function Select({ label, value, onChange, options }) {
  const [focus, setFocus] = useState(false);
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
      {label && <label style={{ fontSize:"0.65rem", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", color:"var(--tx-2)" }}>{label}</label>}
      <select value={value} onChange={onChange} onFocus={()=>setFocus(true)} onBlur={()=>setFocus(false)}
        style={{ padding:"9px 12px", background:"var(--surface3)", border:`1.5px solid ${focus?"var(--rose)":"var(--border)"}`, borderRadius:"var(--r-sm)", color:"var(--tx)", fontSize:"0.84rem", outline:"none", transition:"border-color .2s" }}>
        {options.map(o => <option key={o.value||o} value={o.value||o} style={{background:"var(--surface2)"}}>{o.label||o}</option>)}
      </select>
    </div>
  );
}

function Btn({ children, variant="primary", onClick, style={}, small=false, disabled=false }) {
  const variants = {
    primary: { background:"var(--rose)", color:"#fff" },
    ghost: { background:"transparent", color:"var(--tx-2)", border:"1px solid var(--border2)" },
    danger: { background:"rgba(224,80,96,0.15)", color:"var(--danger)", border:"1px solid rgba(224,80,96,0.2)" },
    success: { background:"rgba(74,200,138,0.15)", color:"var(--success)", border:"1px solid rgba(74,200,138,0.2)" },
    surface: { background:"var(--surface3)", color:"var(--tx)" },
  };
  return (
    <button onClick={onClick} disabled={disabled} style={{ display:"inline-flex", alignItems:"center", justifyContent:"center", gap:6, padding: small ? "5px 12px" : "9px 18px", borderRadius:"var(--r-sm)", fontSize: small ? "0.72rem" : "0.82rem", fontWeight:600, transition:"all .15s", ...variants[variant], ...(disabled ? { opacity:0.5, cursor:"not-allowed" } : null), ...style }}>
      {children}
    </button>
  );
}

function Modal({ title, onClose, children, wide=false }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";      // фон не прокручивается под модалкой
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  /* Портал в document.body — обязателен, а не украшение.
     Родительский блок страницы имеет класс .fade, а тот из-за
     animation-fill-mode:both навсегда сохраняет transform:translateY(0).
     Элемент с любым transform становится точкой отсчёта для position:fixed,
     поэтому внутри него модалка считала inset:0 от блока контента, а не от
     экрана — и выезжала вверх с обрезанным заголовком. */
  return createPortal(
    <div
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{
        position:"fixed", inset:0, zIndex:500,
        background:"rgba(8,6,10,0.72)", backdropFilter:"blur(10px)",
        display:"flex", alignItems:"center", justifyContent:"center",
        padding:"24px 16px", animation:"backdropIn .18s ease both",
      }}>
      <div
        role="dialog" aria-modal="true" aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          background:"var(--surface)", border:"1px solid var(--border2)",
          borderRadius:18, width:"100%", maxWidth: wide ? 660 : 480,
          maxHeight:"calc(100dvh - 48px)",     // dvh: на мобильных 100vh уезжает под панель браузера
          overflow:"hidden", display:"flex", flexDirection:"column",
          boxShadow:"0 24px 70px rgba(0,0,0,.55), 0 0 0 1px rgba(255,255,255,.04)",
          animation:"modalIn .26s cubic-bezier(.22,.68,.36,1.05) both",
        }}>
        <div style={{ padding:"15px 20px", borderBottom:"1px solid var(--border)", display:"flex", alignItems:"center", justifyContent:"space-between", flexShrink:0, background:"var(--surface)" }}>
          <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:"1rem" }}>{title}</div>
          <button onClick={onClose} aria-label="Закрыть"
            style={{ width:30, height:30, borderRadius:8, background:"var(--surface3)", color:"var(--tx-2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"0.9rem", cursor:"pointer", transition:"background .15s, color .15s" }}
            onMouseEnter={e=>{ e.currentTarget.style.background="var(--danger)"; e.currentTarget.style.color="#fff"; }}
            onMouseLeave={e=>{ e.currentTarget.style.background="var(--surface3)"; e.currentTarget.style.color="var(--tx-2)"; }}>
            ✕
          </button>
        </div>
        <div style={{ overflowY:"auto", flex:1, overscrollBehavior:"contain" }}>{children}</div>
      </div>
    </div>,
    document.body
  );
}

/* ── SIDEBAR ── */
const NAV = [
  {id:"dashboard",icon:"◈",label:"Dashboard"},
  {id:"products",icon:"🌸",label:"Products"},
  {id:"orders",icon:"📦",label:"Orders"},
  {id:"categories",icon:"🏷",label:"Categories"},
  {id:"payments",icon:"💳",label:"Payments"},
  {id:"delivery",icon:"🚕",label:"Delivery"},
  {id:"settings",icon:"⚙",label:"Settings"},
];

function Sidebar({ active, onNav, orderCount }) {
  return (
    <div style={{ width:220, flexShrink:0, background:"var(--surface)", borderRight:"1px solid var(--border)", display:"flex", flexDirection:"column", height:"100vh" }}>
      {/* Logo */}
      <div style={{ padding:"22px 20px 18px", borderBottom:"1px solid var(--border)" }}>
        <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:800, fontSize:"1.3rem", color:"var(--rose)", letterSpacing:"-0.02em" }}>Blossom</div>
        <div style={{ fontSize:"0.62rem", color:"var(--tx-3)", letterSpacing:"0.12em", textTransform:"uppercase", marginTop:2 }}>Admin Panel · v2.0</div>
      </div>
      {/* Nav */}
      <nav style={{ flex:1, padding:"12px 10px", display:"flex", flexDirection:"column", gap:2 }}>
        {NAV.map(n => (
          <button key={n.id} onClick={() => onNav(n.id)} style={{ display:"flex", alignItems:"center", gap:10, padding:"9px 12px", borderRadius:10, background: active===n.id ? "var(--rose-glow)" : "transparent", color: active===n.id ? "var(--rose)" : "var(--tx-2)", fontSize:"0.82rem", fontWeight: active===n.id ? 600 : 400, textAlign:"left", transition:"all .15s", cursor:"pointer", border: active===n.id ? "1px solid rgba(232,130,154,0.2)" : "1px solid transparent", position:"relative" }}>
            <span style={{ fontSize:"1rem", width:18, textAlign:"center" }}>{n.icon}</span>
            {n.label}
            {n.id==="orders" && orderCount > 0 && (
              <span style={{ marginLeft:"auto", background:"var(--rose)", color:"#fff", fontSize:"0.58rem", fontWeight:700, width:17, height:17, borderRadius:"50%", display:"flex", alignItems:"center", justifyContent:"center" }}>{orderCount}</span>
            )}
          </button>
        ))}
      </nav>
      {/* Bottom */}
      <div style={{ padding:"12px 14px", borderTop:"1px solid var(--border)" }}>
        <div style={{ display:"flex", alignItems:"center", gap:8, padding:"8px 10px", borderRadius:10, background:"var(--surface2)" }}>
          <div style={{ width:32, height:32, borderRadius:8, background:"var(--rose-glow)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"0.9rem", border:"1px solid rgba(232,130,154,0.3)" }}>👤</div>
          <div>
            <div style={{ fontSize:"0.78rem", fontWeight:600, color:"var(--tx)" }}>Admin</div>
            <div style={{ fontSize:"0.62rem", color:"var(--tx-3)" }}>blossom.uz</div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── DASHBOARD ── */
function Dashboard({ products, orders }) {
  const revenue = orders.filter(o=>o.status!=="cancelled").reduce((s,o)=>s+o.amt,0);
  const todayOrders = orders.filter(o=>!o.time.includes("hr"));
  const delivered = orders.filter(o=>o.status==="delivered").length;
  const newOrders = orders.filter(o=>o.status==="new").length;
  const lowStock = products.filter(p=>p.stock<=8);

  const statCards = [
    {label:"Total Revenue",value:fmt(revenue),sub:`${orders.length} orders total`,color:"var(--rose)",icon:"💰"},
    {label:"Today's Orders",value:todayOrders.length,sub:`${newOrders} new awaiting`,color:"var(--gold)",icon:"📦"},
    {label:"Delivered",value:delivered,sub:`${orders.length - delivered} in progress`,color:"var(--sage)",icon:"✅"},
    {label:"Active Products",value:products.filter(p=>p.active).length,sub:`${lowStock.length} low stock`,color:"var(--blue)",icon:"🌸"},
  ];

  const payBreakdown = ["click","payme","uzum","cash"].map(id => {
    const total = orders.filter(o=>o.pay===id&&o.status!=="cancelled").reduce((s,o)=>s+o.amt,0);
    const icons = {click:"⚡",payme:"💳",uzum:"🛍",cash:"💵"};
    const labels = {click:"Click",payme:"Payme",uzum:"Uzum",cash:"Cash"};
    const colors = {click:"var(--click)",payme:"var(--payme)",uzum:"var(--uzum)",cash:"var(--sage)"};
    return { id, label:labels[id], icon:icons[id], total, color:colors[id], pct: revenue ? Math.round(total/revenue*100) : 0 };
  });

  return (
    <div className="fade">
      <div style={{ marginBottom:24 }}>
        <h1 style={{ fontFamily:"'Syne',sans-serif", fontSize:"1.6rem", fontWeight:800, marginBottom:4 }}>Dashboard</h1>
        <p style={{ fontSize:"0.8rem", color:"var(--tx-2)" }}>Welcome back — here's what's happening at Blossom today.</p>
      </div>

      {/* Stat cards */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(4,1fr)", gap:14, marginBottom:20 }}>
        {statCards.map(s => (
          <div key={s.label} style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:var_r(14), padding:"16px 18px" }}>
            <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:10 }}>
              <div style={{ fontSize:"0.65rem", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", color:"var(--tx-2)" }}>{s.label}</div>
              <span style={{ fontSize:"1.1rem" }}>{s.icon}</span>
            </div>
            <div style={{ fontFamily:"'Syne',sans-serif", fontSize:"1.7rem", fontWeight:800, color:s.color, marginBottom:4 }}>{s.value}</div>
            <div style={{ fontSize:"0.7rem", color:"var(--tx-3)" }}>{s.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14, marginBottom:20 }}>
        {/* Recent orders */}
        <div style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:14, overflow:"hidden" }}>
          <div style={{ padding:"14px 16px", borderBottom:"1px solid var(--border)", display:"flex", alignItems:"center", justifyContent:"space-between" }}>
            <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:"0.9rem" }}>Recent Orders</div>
            <Badge color="var(--rose)">{newOrders} new</Badge>
          </div>
          {orders.slice(0,5).map(o => {
            const st = statusMeta(o.status);
            return (
              <div key={o.id} style={{ padding:"10px 16px", borderBottom:"1px solid var(--border)", display:"flex", alignItems:"center", gap:10 }}>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:"0.8rem", fontWeight:500, marginBottom:1 }}>{o.customer}</div>
                  <div style={{ fontSize:"0.68rem", color:"var(--tx-3)" }}>{o.id} · {o.time}</div>
                </div>
                <div style={{ fontSize:"0.78rem", fontFamily:"'DM Mono',monospace", color:"var(--rose)" }}>{fmtShort(o.amt)}</div>
                <Badge color={st.c}>{st.l}</Badge>
              </div>
            );
          })}
        </div>

        {/* Payment breakdown */}
        <div style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:14, overflow:"hidden" }}>
          <div style={{ padding:"14px 16px", borderBottom:"1px solid var(--border)" }}>
            <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:"0.9rem" }}>Payment Breakdown</div>
          </div>
          <div style={{ padding:"12px 16px", display:"flex", flexDirection:"column", gap:10 }}>
            {payBreakdown.map(p => (
              <div key={p.id}>
                <div style={{ display:"flex", justifyContent:"space-between", fontSize:"0.78rem", marginBottom:5 }}>
                  <span style={{ display:"flex", alignItems:"center", gap:5, color:"var(--tx)" }}><span>{p.icon}</span>{p.label}</span>
                  <span className="mono" style={{ color:"var(--tx-2)", fontSize:"0.72rem" }}>{fmt(p.total)} · {p.pct}%</span>
                </div>
                <div style={{ height:5, background:"var(--surface3)", borderRadius:3, overflow:"hidden" }}>
                  <div style={{ height:"100%", width:`${p.pct}%`, background:p.color, borderRadius:3, transition:"width .6s ease" }}/>
                </div>
              </div>
            ))}
          </div>

          {/* Low stock */}
          {lowStock.length > 0 && (
            <div style={{ padding:"10px 16px", borderTop:"1px solid var(--border)" }}>
              <div style={{ fontSize:"0.65rem", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", color:"var(--warn)", marginBottom:8 }}>⚠ Low Stock Alert</div>
              {lowStock.map(p => (
                <div key={p.id} style={{ display:"flex", alignItems:"center", gap:8, fontSize:"0.75rem", marginBottom:5 }}>
                  <span>{p.emoji}</span>
                  <span style={{ flex:1, color:"var(--tx)" }}>{p.name}</span>
                  <span className="mono" style={{ color: p.stock<=3 ? "var(--danger)" : "var(--warn)" }}>{p.stock} left</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Top products */}
      <div style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:14, overflow:"hidden" }}>
        <div style={{ padding:"14px 16px", borderBottom:"1px solid var(--border)" }}>
          <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:"0.9rem" }}>Top Products by Revenue</div>
        </div>
        <div style={{ display:"grid", gridTemplateColumns:"repeat(6,1fr)", gap:0 }}>
          {products.filter(p=>p.pop).slice(0,6).map((p,i) => (
            <div key={p.id} style={{ padding:"14px 12px", borderRight:"1px solid var(--border)", textAlign:"center" }}>
              <div style={{ fontSize:"2rem", marginBottom:6 }}>{p.emoji}</div>
              <div style={{ fontSize:"0.72rem", fontWeight:600, marginBottom:3, lineHeight:1.3 }}>{p.name}</div>
              <div className="mono" style={{ fontSize:"0.65rem", color:"var(--rose)" }}>{fmtShort(p.price)}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const var_r = (n=14) => n+"px";

/* ── PRODUCTS ── */
function Products({ products, setProducts, categories, notify, track }) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const blank = { name:"", cat: categories[0]?.id||"Roses", price:"", cost:"", stock:"", desc:"", emoji:"🌸", grad:GRADIENTS[0], pop:false, active:true };
  const [form, setForm] = useState(blank);
  const [photoFile, setPhotoFile] = useState(null);
  const [photoPreview, setPhotoPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [busyId, setBusyId] = useState(null);
  const nameRef = useRef(null);

  const filtered = products.filter(p => {
    const matchCat = catFilter==="all" || p.cat===catFilter;
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const resetPhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(null); setPhotoPreview(null);
  };
  const pickPhoto = (file) => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setPhotoFile(file || null);
    setPhotoPreview(file ? URL.createObjectURL(file) : null);
  };

  const openEdit = p => { setForm({...p}); setEditing(p.id); setFormErr(""); resetPhoto(); };
  const openAdd = () => { setForm(blank); setAdding(true); setFormErr(""); resetPhoto(); };
  const closeModal = () => { setEditing(null); setAdding(false); setFormErr(""); resetPhoto(); };

  /* С ожиданием ответа: состояние обновляется из ответа сервера, поэтому id
     всегда настоящий. При ошибке модалка остаётся открытой с введёнными данными. */
  const saveProduct = async () => {
    const invalid = validateProduct(form);
    if (invalid) {
      setFormErr(invalid);
      // Форма выше экрана: без этого сообщение об ошибке видно, а поле,
      // которое надо исправить, остаётся за пределами прокрутки.
      nameRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      nameRef.current?.focus();
      return;
    }
    setFormErr(""); setSaving(true);
    try {
      const fields = denormaliseProduct(form);
      let payload = fields;
      if (photoFile) {
        // Фото уходит только через multipart — JSON-телом файл не передать.
        payload = new FormData();
        Object.entries(fields).forEach(([k, v]) => payload.append(k, v === null ? "" : v));
        payload.append("photo", photoFile);
      }
      const saved = await track(() =>
        adding ? api.createProduct(payload) : api.updateProduct(editing, payload));
      const row = normaliseProduct(saved);
      setProducts(prev => adding ? [...prev, row] : prev.map(p => p.id===editing ? row : p));
      closeModal();
      notify(adding ? "Товар создан" : "Изменения сохранены", "ok");
    } catch (e) {
      setFormErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const deleteProduct = async (id) => {
    setBusyId(id);
    try {
      await track(() => api.deleteProduct(id));
      setProducts(prev => prev.filter(p => p.id!==id));
      setConfirm(null);
      notify("Товар удалён", "ok");
    } catch (e) {
      notify(e.message);
    } finally {
      setBusyId(null);
    }
  };

  /* Тумблеры — оптимистично с откатом: одно поле, частые клики, а сервер
     инвертирует собственное значение, поэтому два администратора не затрут
     друг друга устаревшим состоянием. */
  const flip = async (id, field, call, resKey) => {
    if (busyId === id) return;
    const before = products.find(p => p.id===id)?.[field];
    setBusyId(id);
    setProducts(prev => prev.map(p => p.id===id ? {...p, [field]: !p[field]} : p));
    try {
      const res = await track(() => call(id));
      setProducts(prev => prev.map(p => p.id===id ? {...p, [field]: res[resKey]} : p));
    } catch (e) {
      setProducts(prev => prev.map(p => p.id===id ? {...p, [field]: before} : p));
      notify(e.message);
    } finally {
      setBusyId(null);
    }
  };
  const toggleActive = id => flip(id, "active", api.toggleActive,  "is_active");
  const togglePop    = id => flip(id, "pop",    api.togglePopular, "is_popular");

  const margin = p => p.cost > 0 ? Math.round((p.price-p.cost)/p.price*100) : 0;

  return (
    <div className="fade">
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
        <div>
          <h1 style={{ fontFamily:"'Syne',sans-serif", fontSize:"1.6rem", fontWeight:800, marginBottom:4 }}>Products</h1>
          <p style={{ fontSize:"0.8rem", color:"var(--tx-2)" }}>{products.length} total · {products.filter(p=>p.active).length} active</p>
        </div>
        <Btn onClick={openAdd}>+ Add Product</Btn>
      </div>

      {/* Filters */}
      <div style={{ display:"flex", gap:10, marginBottom:16, alignItems:"center" }}>
        <div style={{ flex:1, display:"flex", alignItems:"center", gap:8, background:"var(--surface)", border:"1px solid var(--border)", borderRadius:"var(--r-sm)", padding:"0 12px" }}>
          <span style={{ color:"var(--tx-3)" }}>🔍</span>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search products…" style={{ flex:1, background:"transparent", border:"none", color:"var(--tx)", fontSize:"0.84rem", outline:"none", padding:"9px 0" }}/>
        </div>
        <div style={{ display:"flex", gap:6 }}>
          {["all", ...categories.map(c=>c.id)].map(c => (
            <button key={c} onClick={()=>setCatFilter(c)} style={{ padding:"7px 13px", borderRadius:"var(--r-sm)", fontSize:"0.75rem", fontWeight:500, background: catFilter===c ? "var(--rose)" : "var(--surface)", color: catFilter===c ? "#fff" : "var(--tx-2)", border:`1px solid ${catFilter===c ? "var(--rose)" : "var(--border)"}`, cursor:"pointer", transition:"all .15s", textTransform:"capitalize" }}>
              {c==="all" ? "All" : c}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:14, overflow:"hidden" }}>
        <div style={{ display:"grid", gridTemplateColumns:"2.5fr 1fr 1fr 1fr 0.8fr 0.8fr 120px", padding:"10px 16px", borderBottom:"1px solid var(--border)", fontSize:"0.62rem", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", color:"var(--tx-3)" }}>
          <span>Product</span><span>Price</span><span>Cost</span><span>Margin</span><span>Stock</span><span>Status</span><span style={{textAlign:"right"}}>Actions</span>
        </div>
        {filtered.map((p,i) => (
          <div key={p.id} style={{ display:"grid", gridTemplateColumns:"2.5fr 1fr 1fr 1fr 0.8fr 0.8fr 120px", padding:"12px 16px", borderBottom: i<filtered.length-1 ? "1px solid var(--border)" : "none", alignItems:"center", opacity: p.active ? 1 : 0.5, transition:"opacity .2s" }}>
            <div style={{ display:"flex", alignItems:"center", gap:10 }}>
              <div style={{ width:40, height:40, borderRadius:10, background:p.grad, overflow:"hidden", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"1.3rem", flexShrink:0 }}>
                {p.photo
                  ? <img src={p.photo} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/>
                  : p.emoji}
              </div>
              <div>
                <div style={{ fontSize:"0.84rem", fontWeight:500, marginBottom:2 }}>{p.name}</div>
                <div style={{ display:"flex", gap:4 }}>
                  <Badge>{p.cat}</Badge>
                  {p.pop && <Badge color="var(--gold)">⭐ Pop</Badge>}
                </div>
              </div>
            </div>
            <div className="mono" style={{ fontSize:"0.78rem", color:"var(--rose)" }}>{p.price.toLocaleString("ru-RU")}</div>
            <div className="mono" style={{ fontSize:"0.78rem", color:"var(--tx-2)" }}>{p.cost.toLocaleString("ru-RU")}</div>
            <div style={{ fontSize:"0.78rem", color: margin(p) >= 40 ? "var(--success)" : margin(p) >= 25 ? "var(--warn)" : "var(--danger)" }} className="mono">{margin(p)}%</div>
            <div className="mono" style={{ fontSize:"0.78rem", color: p.stock<=5 ? "var(--danger)" : p.stock<=10 ? "var(--warn)" : "var(--tx-2)" }}>{p.stock}</div>
            <Toggle on={p.active} disabled={busyId===p.id} onChange={()=>toggleActive(p.id)} />
            <div style={{ display:"flex", gap:5, justifyContent:"flex-end" }}>
              <Btn variant="ghost" small disabled={busyId===p.id} onClick={()=>togglePop(p.id)} style={{ padding:"5px 8px" }}>{p.pop?"★":"☆"}</Btn>
              <Btn variant="ghost" small onClick={()=>openEdit(p)}>Edit</Btn>
              <Btn variant="danger" small onClick={()=>setConfirm(p.id)}>Del</Btn>
            </div>
          </div>
        ))}
      </div>

      {/* Product Form Modal */}
      {(editing || adding) && (
        <Modal title={adding ? "Add New Product" : "Edit Product"} onClose={closeModal} wide>
          <div style={{ padding:20, display:"flex", flexDirection:"column", gap:14 }}>
            {formErr && (
              <div style={{ background:"rgba(224,80,96,0.12)", border:"1px solid rgba(224,80,96,0.35)",
                color:"var(--danger)", borderRadius:10, padding:"11px 14px", fontSize:"0.82rem" }}>
                ⚠️ {formErr}
              </div>
            )}
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
              <Input label="Product Name *" inputRef={nameRef} value={form.name}
                onChange={e=>{ setForm(f=>({...f,name:e.target.value})); if (formErr) setFormErr(""); }}
                placeholder="Например: Красные розы 25 шт"/>
              <Select label="Category" value={form.cat} onChange={e=>setForm(f=>({...f,cat:e.target.value}))} options={categories.map(c=>({value:c.id,label:`${c.emoji} ${c.label}`}))}/>
            </div>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:12 }}>
              <Input label="Selling Price (UZS)" type="number" value={form.price} onChange={e=>setForm(f=>({...f,price:e.target.value}))} placeholder="89000"/>
              <Input label="Cost Price (UZS)" type="number" value={form.cost} onChange={e=>setForm(f=>({...f,cost:e.target.value}))} placeholder="42000"/>
              <Input label="Stock Qty" type="number" value={form.stock} onChange={e=>setForm(f=>({...f,stock:e.target.value}))} placeholder="24"/>
            </div>
            <Textarea label="Description" value={form.desc} onChange={e=>setForm(f=>({...f,desc:e.target.value}))} placeholder="Describe this product…" rows={3}/>
            <div style={{ display:"grid", gridTemplateColumns:"1fr 2fr", gap:12 }}>
              <Input label="Emoji Icon" value={form.emoji} onChange={e=>setForm(f=>({...f,emoji:e.target.value}))} placeholder="🌹"/>
              <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
                <label style={{ fontSize:"0.65rem", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", color:"var(--tx-2)" }}>Card Gradient</label>
                <div style={{ display:"flex", gap:6, flexWrap:"wrap" }}>
                  {GRADIENTS.map((g,i) => (
                    <div key={i} onClick={()=>setForm(f=>({...f,grad:g}))} style={{ width:28, height:28, borderRadius:7, background:g, cursor:"pointer", border: form.grad===g ? "2.5px solid var(--rose)" : "2px solid transparent", transition:"border .15s", flexShrink:0 }}/>
                  ))}
                </div>
              </div>
            </div>
            <div style={{ display:"flex", gap:16 }}>
              {[{key:"pop",label:"⭐ Mark as Bestseller"},{key:"active",label:"✅ Product Active"}].map(t => (
                <label key={t.key} style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer", fontSize:"0.82rem", color:"var(--tx)" }}>
                  <Toggle on={form[t.key]} onChange={()=>setForm(f=>({...f,[t.key]:!f[t.key]}))}/>
                  {t.label}
                </label>
              ))}
            </div>
            {/* Фото + предпросмотр карточки в одном блоке: раньше их было два,
                и форма не помещалась на невысоком экране. */}
            <div style={{ background:"var(--surface2)", borderRadius:12, padding:14, display:"flex", alignItems:"center", gap:12 }}>
              <div style={{ width:62, height:62, borderRadius:12, background:form.grad, overflow:"hidden", flexShrink:0,
                display:"flex", alignItems:"center", justifyContent:"center", fontSize:"1.8rem" }}>
                {photoPreview || form.photo
                  ? <img src={photoPreview || form.photo} alt="" style={{ width:"100%", height:"100%", objectFit:"cover" }}/>
                  : (form.emoji || "🌸")}
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontSize:"0.9rem", fontWeight:600, marginBottom:2 }}>{form.name||"Product Name"}</div>
                <div style={{ display:"flex", gap:6, alignItems:"center", marginBottom:7 }}>
                  <span className="mono" style={{ fontSize:"0.75rem", color:"var(--rose)" }}>{form.price ? (+form.price).toLocaleString("ru-RU")+" UZS" : "Price"}</span>
                  {form.cost && form.price && <Badge color="var(--success)">{Math.round((+form.price-+form.cost)/+form.price*100)}% margin</Badge>}
                </div>
                <div style={{ display:"flex", gap:8, alignItems:"center", flexWrap:"wrap" }}>
                  <input type="file" accept="image/jpeg,image/png,image/webp"
                    onChange={e => pickPhoto(e.target.files?.[0])}
                    style={{ fontSize:"0.72rem", color:"var(--tx-2)", maxWidth:230 }}/>
                  {photoFile && (
                    <button type="button" onClick={resetPhoto} style={{ fontSize:"0.7rem", color:"var(--danger)" }}>
                      убрать
                    </button>
                  )}
                </div>
                <div style={{ fontSize:"0.66rem", color:"var(--tx-3)", marginTop:4 }}>
                  JPEG, PNG или WebP, до 5 МБ. Без фото на сайте покажется эмодзи.
                </div>
              </div>
            </div>

            <div style={{ display:"flex", gap:8, justifyContent:"flex-end", paddingTop:4 }}>
              <Btn variant="ghost" onClick={closeModal} disabled={saving}>Cancel</Btn>
              <Btn onClick={saveProduct} disabled={saving}>
                {saving ? "Сохраняем…" : adding ? "Add Product" : "Save Changes"}
              </Btn>
            </div>
          </div>
        </Modal>
      )}

      {confirm && (
        <Modal title="Delete Product" onClose={()=>setConfirm(null)}>
          <div style={{ padding:20 }}>
            <p style={{ fontSize:"0.84rem", color:"var(--tx-2)", marginBottom:16, lineHeight:1.6 }}>Are you sure you want to delete <strong style={{color:"var(--tx)"}}>{products.find(p=>p.id===confirm)?.name}</strong>? This cannot be undone.</p>
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={()=>setConfirm(null)}>Cancel</Btn>
              <Btn variant="danger" disabled={busyId===confirm} onClick={()=>deleteProduct(confirm)}>
                {busyId===confirm ? "Удаляем…" : "Delete"}
              </Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ── ORDERS ── */
function Orders({ orders, setOrders, notify, track }) {
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [busy, setBusy] = useState({});

  const statuses = ["all","new","confirmed","delivering","delivered","cancelled"];
  const filtered = filter==="all" ? orders : orders.filter(o=>o.status===filter);

  /* Только с ожиданием ответа, без оптимистичности: /status/ возвращает заказ
     целиком, и записанное состояние совпадёт с тем, что придёт следующим
     опросом — иначе строка «сама откатывалась» бы через 30 секунд. */
  const setStatus = async (o, next) => {
    if (!next || busy[o.id]) return;
    if (o._id == null) { notify("У этой строки нет серверного id — обновите страницу."); return; }
    setBusy(b => ({ ...b, [o.id]: true }));
    try {
      // Мутации идут по числовому _id: o.id — это order_number вида #BL10424,
      // по нему роутер вернёт 404.
      const updated = await track(() => api.updateOrderStatus(o._id, next));
      setOrders(prev => prev.map(x => x._id === updated.id ? normaliseOrder(updated) : x));
      notify(`${o.id} → ${statusMeta(next).l}`, "ok");
    } catch (e) {
      notify(e.message);
    } finally {
      setBusy(b => ({ ...b, [o.id]: false }));
    }
  };

  const advance = o => setStatus(o, statusMeta(o.status).next);
  const cancel  = o => setStatus(o, "cancelled");

  return (
    <div className="fade">
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
        <div>
          <h1 style={{ fontFamily:"'Syne',sans-serif", fontSize:"1.6rem", fontWeight:800, marginBottom:4 }}>Orders</h1>
          <p style={{ fontSize:"0.8rem", color:"var(--tx-2)" }}>{orders.filter(o=>o.status==="new").length} new · {orders.length} total</p>
        </div>
      </div>

      {/* Filter tabs */}
      <div style={{ display:"flex", gap:6, marginBottom:16, flexWrap:"wrap" }}>
        {statuses.map(s => {
          const count = s==="all" ? orders.length : orders.filter(o=>o.status===s).length;
          return (
            <button key={s} onClick={()=>setFilter(s)} style={{ padding:"6px 13px", borderRadius:"var(--r-sm)", fontSize:"0.75rem", fontWeight:500, background: filter===s ? (s==="all" ? "var(--rose)" : statusMeta(s).c) : "var(--surface)", color: filter===s ? "#fff" : "var(--tx-2)", border:`1px solid ${filter===s ? "transparent" : "var(--border)"}`, cursor:"pointer", transition:"all .15s", textTransform:"capitalize" }}>
              {s==="all"?"All":statusMeta(s).l} {count > 0 && <span style={{ opacity:0.7 }}>({count})</span>}
            </button>
          );
        })}
      </div>

      <div style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:14, overflow:"hidden" }}>
        {filtered.map((o,i) => (
          <div key={o.id} style={{ borderBottom: i<filtered.length-1 ? "1px solid var(--border)" : "none" }}>
            <div style={{ padding:"12px 16px", display:"grid", gridTemplateColumns:"1.8fr 1.2fr 1fr 0.8fr 0.8fr 1fr 160px", alignItems:"center", gap:8 }}>
              <div>
                <div style={{ fontSize:"0.83rem", fontWeight:600, marginBottom:2 }}>{o.customer}</div>
                <div style={{ display:"flex", gap:4, flexWrap:"wrap" }}>
                  <span className="mono" style={{ fontSize:"0.65rem", color:"var(--tx-3)" }}>{o.id}</span>
                  {o.gift && <Badge color="var(--rose)">🎁 Gift</Badge>}
                  {o.tg && <Badge color="var(--blue)">🔗 Telegram</Badge>}
                </div>
              </div>
              <div style={{ fontSize:"0.72rem", color:"var(--tx-2)" }}>{o.items}</div>
              <div className="mono" style={{ fontSize:"0.78rem", color:"var(--rose)" }}>{o.amt.toLocaleString("ru-RU")}</div>
              <div style={{ fontSize:"0.7rem" }}><Badge color={payMeta(o.pay).c}>{payMeta(o.pay).i} {payMeta(o.pay).l}</Badge></div>
              <div style={{ fontSize:"0.65rem", color:"var(--tx-3)" }}>{o.time}</div>
              <Badge color={statusMeta(o.status).c}>{statusMeta(o.status).l}</Badge>
              <div style={{ display:"flex", gap:5, justifyContent:"flex-end" }}>
                <Btn variant="ghost" small onClick={()=>setSelected(selected===o.id?null:o.id)}>Details</Btn>
              </div>
            </div>
            {/* Expanded detail */}
            {selected===o.id && (
              <div style={{ padding:"0 16px 14px", background:"var(--surface2)", borderTop:"1px solid var(--border)" }}>
                <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr 1fr", gap:12, padding:"12px 0" }}>
                  <div><div style={{ fontSize:"0.62rem", color:"var(--tx-3)", marginBottom:3, textTransform:"uppercase", letterSpacing:"0.06em" }}>Phone</div><div className="mono" style={{ fontSize:"0.8rem" }}>{o.phone}</div></div>
                  <div><div style={{ fontSize:"0.62rem", color:"var(--tx-3)", marginBottom:3, textTransform:"uppercase", letterSpacing:"0.06em" }}>Address</div><div style={{ fontSize:"0.8rem" }}>{o.addr}</div></div>
                  {o.note && <div><div style={{ fontSize:"0.62rem", color:"var(--tx-3)", marginBottom:3, textTransform:"uppercase", letterSpacing:"0.06em" }}>Gift Message</div><div style={{ fontSize:"0.8rem", fontStyle:"italic", color:"var(--rose)" }}>"{o.note}"</div></div>}
                </div>
                <div style={{ display:"flex", gap:6, alignItems:"center" }}>
                  {statusMeta(o.status).next && (
                    <Btn variant="success" small disabled={busy[o.id]} onClick={()=>advance(o)}>
                      → Mark as {statusMeta(statusMeta(o.status).next).l}
                    </Btn>
                  )}
                  {o.status!=="cancelled" && o.status!=="delivered" && (
                    <Btn variant="danger" small disabled={busy[o.id]} onClick={()=>cancel(o)}>Cancel Order</Btn>
                  )}
                  {/* Кнопки «🤖 Notify» больше нет: за ней не стояло эндпоинта, это был
                      таймер на 2.2 секунды, рисовавший «✓ Sent». Уведомление в Telegram
                      и так уходит на сервере внутри update_status. */}
                  <span style={{ fontSize:"0.68rem", color:"var(--tx-3)" }}>
                    {busy[o.id] ? "Сохраняем…" : "Смена статуса уведомит клиента в Telegram"}
                  </span>
                </div>
              </div>
            )}
          </div>
        ))}
        {filtered.length===0 && <div style={{ padding:32, textAlign:"center", color:"var(--tx-3)", fontSize:"0.84rem" }}>No orders in this category</div>}
      </div>
    </div>
  );
}

/* ── CATEGORIES ── */
function CategoriesPage({ categories, setCategories, products, notify, track, reload }) {
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState("");
  const nextOrder = categories.reduce((m, c) => Math.max(m, c.order || 0), 0) + 1;
  const blank = { id:"", label:"", emoji:"🌿", active:true, order: nextOrder };
  const [form, setForm] = useState(blank);

  const openEdit = c => { setForm({...c}); setEditing(c.id); setFormErr(""); };
  const openAdd = () => { setForm({ ...blank, order: nextOrder }); setAdding(true); setFormErr(""); };
  const close = () => { setEditing(null); setAdding(false); setFormErr(""); };

  const save = async () => {
    const id = (form.id || form.label).trim().toLowerCase();
    if (!form.label.trim() || !id) { setFormErr("Заполните название и идентификатор."); return; }
    setFormErr(""); setSaving(true);
    const body = { label: form.label.trim(), emoji: form.emoji, order: toInt(form.order), active: !!form.active };
    try {
      // При правке id не отправляем: он записываемый pk, и его изменение
      // заставило бы Django создать вторую строку вместо переименования.
      const saved = adding
        ? await track(() => api.createCategory({ id, ...body }))
        : await track(() => api.updateCategory(editing, body));
      setCategories(prev => adding ? [...prev, saved] : prev.map(c => c.id===editing ? saved : c));
      close();
      notify(adding ? "Категория создана" : "Категория обновлена", "ok");
    } catch (e) {
      setFormErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id) => {
    setSaving(true);
    try {
      await track(() => api.deleteCategory(id));
      setCategories(prev => prev.filter(c => c.id!==id));
      setConfirm(null);
      // Товары этой категории получили category=NULL (on_delete=SET_NULL),
      // поэтому перечитываем всё, иначе таблица товаров покажет старую категорию.
      await reload();
      notify("Категория удалена", "ok");
    } catch (e) {
      notify(e.message);
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (c) => {
    const before = c.active;
    setCategories(prev => prev.map(x => x.id===c.id ? {...x, active:!x.active} : x));
    try {
      await track(() => api.updateCategory(c.id, { active: !before }));
    } catch (e) {
      setCategories(prev => prev.map(x => x.id===c.id ? {...x, active:before} : x));
      notify(e.message);
    }
  };

  return (
    <div className="fade">
      <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:20 }}>
        <div>
          <h1 style={{ fontFamily:"'Syne',sans-serif", fontSize:"1.6rem", fontWeight:800, marginBottom:4 }}>Categories</h1>
          <p style={{ fontSize:"0.8rem", color:"var(--tx-2)" }}>Manage product categories shown on the storefront</p>
        </div>
        <Btn onClick={openAdd}>+ Add Category</Btn>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"repeat(2,1fr)", gap:12 }}>
        {categories.map(c => {
          const count = products.filter(p=>p.cat===c.id).length;
          return (
            <div key={c.id} style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:14, padding:16, display:"flex", alignItems:"center", gap:12, opacity: c.active?1:0.5 }}>
              <div style={{ width:48, height:48, borderRadius:12, background:"var(--rose-glow)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"1.5rem", border:"1px solid rgba(232,130,154,0.2)", flexShrink:0 }}>{c.emoji}</div>
              <div style={{ flex:1 }}>
                <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, marginBottom:2 }}>{c.label}</div>
                <div style={{ fontSize:"0.72rem", color:"var(--tx-3)" }}>{count} products · Order #{c.order}</div>
              </div>
              <Toggle on={c.active} onChange={()=>toggle(c)}/>
              <Btn variant="ghost" small onClick={()=>openEdit(c)}>Edit</Btn>
              <Btn variant="danger" small onClick={()=>setConfirm(c)}>Del</Btn>
            </div>
          );
        })}
      </div>
      {(editing||adding) && (
        <Modal title={adding?"Add Category":"Edit Category"} onClose={close}>
          <div style={{ padding:20, display:"flex", flexDirection:"column", gap:12 }}>
            <Input label="Category Name" value={form.label} onChange={e=>setForm(f=>({...f,label:e.target.value}))} placeholder="e.g. Orchids"/>
            {adding && <Input label="ID (slug)" value={form.id} onChange={e=>setForm(f=>({...f,id:e.target.value}))} placeholder="e.g. orchids"/>}
            <Input label="Emoji Icon" value={form.emoji} onChange={e=>setForm(f=>({...f,emoji:e.target.value}))} placeholder="🌸"/>
            <Input label="Display Order" type="number" value={form.order} onChange={e=>setForm(f=>({...f,order:+e.target.value}))} placeholder="1"/>
            <label style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer", fontSize:"0.82rem" }}>
              <Toggle on={form.active} onChange={()=>setForm(f=>({...f,active:!f.active}))}/> Active on storefront
            </label>
            {formErr && (
              <div style={{ background:"rgba(224,80,96,0.12)", border:"1px solid rgba(224,80,96,0.3)",
                color:"var(--danger)", borderRadius:10, padding:"10px 14px", fontSize:"0.8rem" }}>
                ⚠️ {formErr}
              </div>
            )}
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={close} disabled={saving}>Cancel</Btn>
              <Btn onClick={save} disabled={saving}>{saving ? "Сохраняем…" : adding?"Add":"Save"}</Btn>
            </div>
          </div>
        </Modal>
      )}

      {confirm && (
        <Modal title="Удалить категорию" onClose={()=>setConfirm(null)}>
          <div style={{ padding:20 }}>
            <p style={{ fontSize:"0.84rem", color:"var(--tx-2)", marginBottom:16, lineHeight:1.6 }}>
              Удалить <strong style={{color:"var(--tx)"}}>{confirm.label}</strong>?
              {products.filter(p=>p.cat===confirm.id).length > 0 && (
                <> <br/><br/>
                <strong style={{color:"var(--warn)"}}>
                  {products.filter(p=>p.cat===confirm.id).length} товаров потеряют категорию
                </strong> — сами товары останутся, но попадут только в раздел «Все».</>
              )}
            </p>
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={()=>setConfirm(null)} disabled={saving}>Cancel</Btn>
              <Btn variant="danger" onClick={()=>remove(confirm.id)} disabled={saving}>
                {saving ? "Удаляем…" : "Delete"}
              </Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ── PAYMENTS ── */
function Payments({ payments, setPayments, notify, track }) {
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState("");

  const toggle = async (p) => {
    const before = p.active;
    setPayments(prev => prev.map(x => x.id===p.id ? {...x, active:!x.active} : x));
    try {
      await track(() => api.updatePayment(p.id, { active: !before }));
    } catch (e) {
      setPayments(prev => prev.map(x => x.id===p.id ? {...x, active:before} : x));
      notify(e.message);
    }
  };

  // secret_key приходить с сервера не может — в поле всегда пусто, и пустое
  // значение при сохранении означает «оставить текущий ключ как есть».
  const openEdit = p => { setForm({ ...p, secret_key: "" }); setEditing(p.id); setFormErr(""); };

  const save = async () => {
    setFormErr(""); setSaving(true);
    try {
      const saved = await track(() => api.updatePayment(editing, {
        name: form.name,
        emoji: form.emoji,
        description: form.description || "",
        merchant_id: form.merchant_id || "",
        service_id: form.service_id || "",
        secret_key: form.secret_key || "",
        fee: form.fee,
        test_mode: !!form.test_mode,
      }));
      setPayments(prev => prev.map(p => p.id===editing ? saved : p));
      setEditing(null);
      notify("Настройки платёжной системы сохранены", "ok");
    } catch (e) {
      setFormErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const colors = {click:"var(--click)",payme:"var(--payme)",uzum:"var(--uzum)",cash:"var(--sage)"};
  const bgs = {click:"rgba(74,122,255,0.1)",payme:"rgba(0,170,255,0.1)",uzum:"rgba(155,74,224,0.1)",cash:"rgba(114,180,138,0.1)"};

  return (
    <div className="fade">
      <div style={{ marginBottom:20 }}>
        <h1 style={{ fontFamily:"'Syne',sans-serif", fontSize:"1.6rem", fontWeight:800, marginBottom:4 }}>Payment Methods</h1>
        <p style={{ fontSize:"0.8rem", color:"var(--tx-2)" }}>Configure payment gateways shown to customers</p>
      </div>

      <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
        {payments.map(p => (
          <div key={p.id} style={{ background:"var(--surface)", border:`1px solid ${p.active ? colors[p.id]+"44" : "var(--border)"}`, borderRadius:14, overflow:"hidden", transition:"border-color .2s" }}>
            <div style={{ padding:"16px 20px", display:"flex", alignItems:"center", gap:14 }}>
              <div style={{ width:52, height:52, borderRadius:12, background: bgs[p.id], display:"flex", alignItems:"center", justifyContent:"center", fontSize:"1.6rem", border:`1px solid ${colors[p.id]}33`, flexShrink:0 }}>{p.emoji}</div>
              <div style={{ flex:1 }}>
                <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:3 }}>
                  <span style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:"1rem", color:colors[p.id] }}>{p.name}</span>
                  {p.test_mode && <Badge color="var(--warn)">TEST MODE</Badge>}
                  {p.active ? <Badge color="var(--success)">Active</Badge> : <Badge>Disabled</Badge>}
                </div>
                <div style={{ fontSize:"0.72rem", color:"var(--tx-2)" }}>{p.description}</div>
                {+p.fee > 0 && <div style={{ fontSize:"0.65rem", color:"var(--tx-3)", marginTop:2 }}>{p.fee}% transaction fee</div>}
              </div>
              <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                <Toggle on={p.active} onChange={()=>toggle(p)}/>
                <Btn variant="ghost" small onClick={()=>openEdit(p)}>Configure</Btn>
              </div>
            </div>

            {p.id !== "cash" && (
              <div style={{ padding:"10px 20px 14px", borderTop:"1px solid var(--border)", display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                <div>
                  <div style={{ fontSize:"0.6rem", color:"var(--tx-3)", marginBottom:3, textTransform:"uppercase", letterSpacing:"0.06em" }}>Merchant ID</div>
                  <div className="mono" style={{ fontSize:"0.75rem", color:"var(--tx-2)", background:"var(--surface2)", padding:"5px 8px", borderRadius:6 }}>
                    {p.merchant_id || "— не задан —"}
                  </div>
                </div>
                <div>
                  {/* Ключ здесь не показывается и показан быть не может: API его
                      не отдаёт, приходит только признак has_secret. Так ключи
                      Click и Payme не попадают в браузер вообще. */}
                  <div style={{ fontSize:"0.6rem", color:"var(--tx-3)", marginBottom:3, textTransform:"uppercase", letterSpacing:"0.06em" }}>Secret Key</div>
                  <div className="mono" style={{ fontSize:"0.75rem", background:"var(--surface2)", padding:"5px 8px", borderRadius:6,
                    color: p.has_secret ? "var(--success)" : "var(--tx-3)" }}>
                    {p.has_secret ? "🔒 ключ задан (не отображается)" : "— не задан —"}
                  </div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Info card */}
      <div style={{ marginTop:14, background:"var(--surface2)", border:"1px solid var(--border)", borderRadius:12, padding:"14px 16px" }}>
        <div style={{ fontSize:"0.75rem", color:"var(--tx-2)", lineHeight:1.6 }}>
          <strong style={{ color:"var(--tx)" }}>💡 Integration notes:</strong><br/>
          • Click & Payme webhooks should point to <span className="mono" style={{ color:"var(--rose)", fontSize:"0.72rem" }}>https://api.blossom.uz/webhooks/[provider]</span><br/>
          • Test mode sends no real charges — disable before going live<br/>
          • Cash on Delivery requires no API keys
        </div>
      </div>

      {editing && form && (
        <Modal title={`Configure ${form.name}`} onClose={()=>setEditing(null)}>
          <div style={{ padding:20, display:"flex", flexDirection:"column", gap:12 }}>
            {form.id!=="cash" && <>
              <Input label="Merchant ID" value={form.merchant_id||""} onChange={e=>setForm(f=>({...f,merchant_id:e.target.value}))} placeholder="Your merchant ID"/>
              {form.id!=="uzum" && <Input label="Service ID" value={form.service_id||""} onChange={e=>setForm(f=>({...f,service_id:e.target.value}))} placeholder="Service ID (Click only)"/>}
              <div>
                <Input label="Secret Key" value={form.secret_key} onChange={e=>setForm(f=>({...f,secret_key:e.target.value}))} type="password"
                  placeholder={form.has_secret ? "Ключ задан — введите новый, чтобы заменить" : "Секретный ключ"}/>
                <div style={{ fontSize:"0.66rem", color:"var(--tx-3)", marginTop:5, lineHeight:1.5 }}>
                  Сервер не отдаёт сохранённый ключ обратно — поле всегда пустое.
                  Оставьте пустым, чтобы не менять текущий.
                </div>
              </div>
              <Input label="Transaction Fee (%)" type="number" value={form.fee} onChange={e=>setForm(f=>({...f,fee:e.target.value}))} placeholder="1.5"/>
              <label style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer", fontSize:"0.82rem" }}>
                <Toggle on={form.test_mode} onChange={()=>setForm(f=>({...f,test_mode:!f.test_mode}))}/> Test Mode (no real charges)
              </label>
            </>}
            <Textarea label="Description shown to customers" value={form.description||""} onChange={e=>setForm(f=>({...f,description:e.target.value}))} rows={2}/>
            {formErr && (
              <div style={{ background:"rgba(224,80,96,0.12)", border:"1px solid rgba(224,80,96,0.3)",
                color:"var(--danger)", borderRadius:10, padding:"10px 14px", fontSize:"0.8rem" }}>⚠️ {formErr}</div>
            )}
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={()=>setEditing(null)} disabled={saving}>Cancel</Btn>
              <Btn onClick={save} disabled={saving}>{saving ? "Сохраняем…" : "Save Configuration"}</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ── DELIVERY ── */
function DeliveryPage({ zones, setZones, settings, setSettings, notify, track }) {
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formErr, setFormErr] = useState("");
  const [draft, setDraft] = useState(settings || {});
  useEffect(() => { setDraft(settings || {}); }, [settings]);

  const toggleZone = async (z) => {
    const before = z.active;
    setZones(prev => prev.map(x => x.id===z.id ? {...x, active:!x.active} : x));
    try {
      await track(() => api.updateZone(z.id, { active: !before }));
    } catch (e) {
      setZones(prev => prev.map(x => x.id===z.id ? {...x, active:before} : x));
      notify(e.message);
    }
  };

  const openEdit = z => { setForm({...z}); setEditing(z.id); setFormErr(""); };

  const save = async () => {
    setFormErr(""); setSaving(true);
    try {
      const saved = await track(() => api.updateZone(editing, {
        name: form.name,
        districts: form.districts || "",
        fee: toInt(form.fee),
        time_estimate: form.time_estimate || "",
      }));
      setZones(prev => prev.map(z => z.id===editing ? saved : z));
      setEditing(null);
      notify("Зона доставки сохранена", "ok");
    } catch (e) {
      setFormErr(e.message);
    } finally {
      setSaving(false);
    }
  };

  const saveSettings = async () => {
    setSaving(true);
    try {
      const saved = await track(() => api.updateSettings({
        min_order: toInt(draft.min_order),
        free_delivery_from: toInt(draft.free_delivery_from),
        default_delivery_fee: toInt(draft.default_delivery_fee),
        max_orders_per_day: toInt(draft.max_orders_per_day),
        delivery_note: draft.delivery_note || "",
      }));
      setSettings(saved);
      notify("Настройки доставки сохранены", "ok");
    } catch (e) {
      notify(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fade">
      <div style={{ marginBottom:20 }}>
        <h1 style={{ fontFamily:"'Syne',sans-serif", fontSize:"1.6rem", fontWeight:800, marginBottom:4 }}>Delivery Settings</h1>
        <p style={{ fontSize:"0.8rem", color:"var(--tx-2)" }}>Configure taxi delivery zones and fees</p>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
        <div>
          <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, marginBottom:12, fontSize:"0.9rem" }}>🚕 Delivery Zones</div>
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            {zones.map(z => (
              <div key={z.id} style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:12, padding:14, opacity: z.active ? 1 : 0.5 }}>
                <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:6 }}>
                  <div style={{ fontWeight:600, fontSize:"0.85rem" }}>{z.name}</div>
                  <div style={{ display:"flex", gap:6 }}>
                    <Toggle on={z.active} onChange={()=>toggleZone(z)}/>
                    <Btn variant="ghost" small onClick={()=>openEdit(z)}>Edit</Btn>
                  </div>
                </div>
                <div style={{ fontSize:"0.72rem", color:"var(--tx-2)", marginBottom:5 }}>{z.districts}</div>
                <div style={{ display:"flex", gap:8 }}>
                  <Badge color="var(--rose)">{(+z.fee || 0).toLocaleString("ru-RU")} UZS</Badge>
                  <Badge color="var(--tx-2)">⏱ {z.time_estimate}</Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, marginBottom:12, fontSize:"0.9rem" }}>⚙️ General Settings</div>
          <div style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:12, padding:16, display:"flex", flexDirection:"column", gap:12 }}>
            <Input label="Default Delivery Fee (UZS)" type="number" value={draft.default_delivery_fee ?? ""} onChange={e=>setDraft(s=>({...s,default_delivery_fee:e.target.value}))} placeholder="35000"/>
            <Input label="Free Delivery Above (UZS)" type="number" value={draft.free_delivery_from ?? ""} onChange={e=>setDraft(s=>({...s,free_delivery_from:e.target.value}))} placeholder="500000"/>
            <Input label="Minimum Order (UZS)" type="number" value={draft.min_order ?? ""} onChange={e=>setDraft(s=>({...s,min_order:e.target.value}))} placeholder="50000"/>
            <Input label="Max Orders Per Day" type="number" value={draft.max_orders_per_day ?? ""} onChange={e=>setDraft(s=>({...s,max_orders_per_day:e.target.value}))} placeholder="30"/>
            <Textarea label="Delivery Note (shown to customers)" value={draft.delivery_note ?? ""} onChange={e=>setDraft(s=>({...s,delivery_note:e.target.value}))} rows={3}/>
            <Btn onClick={saveSettings} disabled={saving}>{saving ? "Сохраняем…" : "Save Settings"}</Btn>
          </div>

          <div style={{ marginTop:12, background:"var(--surface2)", borderRadius:12, padding:14, border:"1px solid var(--border)" }}>
            <div style={{ fontSize:"0.75rem", color:"var(--tx-2)", lineHeight:1.7 }}>
              <strong style={{ color:"var(--tx)" }}>🤖 Telegram Bot Integration</strong><br/>
              Orders trigger automatic Telegram notifications to drivers and customers. Status updates sync in real-time via <span className="mono" style={{ color:"var(--rose)", fontSize:"0.7rem" }}>@BlossomTashkentBot</span>
            </div>
          </div>
        </div>
      </div>
      {editing && form && (
        <Modal title="Edit Delivery Zone" onClose={()=>setEditing(null)}>
          <div style={{ padding:20, display:"flex", flexDirection:"column", gap:12 }}>
            <Input label="Zone Name" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))}/>
            <Textarea label="Districts (comma separated)" value={form.districts} onChange={e=>setForm(f=>({...f,districts:e.target.value}))} rows={2}/>
            <Input label="Delivery Fee (UZS)" type="number" value={form.fee} onChange={e=>setForm(f=>({...f,fee:e.target.value}))}/>
            <Input label="Estimated Time" value={form.time_estimate||""} onChange={e=>setForm(f=>({...f,time_estimate:e.target.value}))} placeholder="30–60 мин"/>
            {formErr && (
              <div style={{ background:"rgba(224,80,96,0.12)", border:"1px solid rgba(224,80,96,0.3)",
                color:"var(--danger)", borderRadius:10, padding:"10px 14px", fontSize:"0.8rem" }}>⚠️ {formErr}</div>
            )}
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={()=>setEditing(null)} disabled={saving}>Cancel</Btn>
              <Btn onClick={save} disabled={saving}>{saving ? "Сохраняем…" : "Save Zone"}</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ── SETTINGS ── */
function SettingsPage({ settings, setSettings, notify, track }) {
  const [shop, setShop] = useState(settings || {});
  const [saving, setSaving] = useState(false);
  useEffect(() => { setShop(settings || {}); }, [settings]);

  /* Раньше эта функция только зажигала «✓ Changes saved!» на две секунды и
     ничего не сохраняла. Теперь она действительно пишет на сервер. */
  const save = async () => {
    setSaving(true);
    try {
      const saved = await track(() => api.updateSettings({
        name: shop.name || "",
        tagline: shop.tagline || "",
        phone: shop.phone || "",
        whatsapp: shop.whatsapp || "",
        telegram_bot: shop.telegram_bot || "",
        telegram_channel: shop.telegram_channel || "",
        instagram: shop.instagram || "",
        address: shop.address || "",
        work_hours: shop.work_hours || "",
      }));
      setSettings(saved);
      notify("Настройки магазина сохранены", "ok");
    } catch (e) {
      notify(e.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fade">
      <div style={{ marginBottom:20 }}>
        <h1 style={{ fontFamily:"'Syne',sans-serif", fontSize:"1.6rem", fontWeight:800, marginBottom:4 }}>Settings</h1>
        <p style={{ fontSize:"0.8rem", color:"var(--tx-2)" }}>Shop configuration and integrations</p>
      </div>
      <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:14 }}>
        {/* Shop info */}
        <div style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:14, padding:18, display:"flex", flexDirection:"column", gap:12 }}>
          <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, marginBottom:4 }}>🌸 Shop Info</div>
          <Input label="Shop Name" value={shop.name ?? ""} onChange={e=>setShop(s=>({...s,name:e.target.value}))}/>
          <Input label="Tagline" value={shop.tagline ?? ""} onChange={e=>setShop(s=>({...s,tagline:e.target.value}))}/>
          <Input label="Phone" value={shop.phone ?? ""} onChange={e=>setShop(s=>({...s,phone:e.target.value}))}/>
          <Input label="WhatsApp Number" value={shop.whatsapp ?? ""} onChange={e=>setShop(s=>({...s,whatsapp:e.target.value}))}/>
          <Input label="Instagram" value={shop.instagram ?? ""} onChange={e=>setShop(s=>({...s,instagram:e.target.value}))}/>
          <Input label="Address" value={shop.address ?? ""} onChange={e=>setShop(s=>({...s,address:e.target.value}))}/>
          <Input label="Working Hours" value={shop.work_hours ?? ""} onChange={e=>setShop(s=>({...s,work_hours:e.target.value}))}/>
        </div>

        {/* Telegram bot */}
        <div style={{ background:"var(--surface)", border:"1px solid rgba(42,171,238,0.25)", borderRadius:14, padding:18, display:"flex", flexDirection:"column", gap:12 }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
            <span style={{ fontSize:"1.2rem" }}>🤖</span>
            <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700 }}>Telegram Bot</div>
            <div style={{ width:8, height:8, borderRadius:"50%", background:"var(--success)", boxShadow:"0 0 0 2px rgba(74,200,138,.2)", animation:"pulse 1.5s infinite" }}/>
          </div>
          {/* Токен бота здесь не показывается и не редактируется: он живёт в
              backend/.env и в браузер попадать не должен. Раньше на этом месте
              был захардкоженный фальшивый токен с кнопкой «показать». */}
          <div style={{ background:"var(--surface2)", borderRadius:10, padding:"11px 13px", fontSize:"0.73rem", color:"var(--tx-2)", lineHeight:1.6 }}>
            🔒 <strong style={{ color:"var(--tx)" }}>Токен бота и Admin Chat ID</strong> задаются в файле
            <span className="mono" style={{ color:"var(--rose)" }}> backend/.env</span> —
            <span className="mono" style={{ fontSize:"0.7rem" }}> TELEGRAM_BOT_TOKEN</span>,
            <span className="mono" style={{ fontSize:"0.7rem" }}> TELEGRAM_ADMIN_CHAT_ID</span>.
            Секреты не редактируются через браузер.
          </div>
          <Input label="Customer Bot Username" value={shop.telegram_bot ?? ""} onChange={e=>setShop(s=>({...s,telegram_bot:e.target.value}))} placeholder="@BlossomTashkentBot"/>
          <Input label="Channel" value={shop.telegram_channel ?? ""} onChange={e=>setShop(s=>({...s,telegram_channel:e.target.value}))} placeholder="@blossom_tashkent"/>

          <div style={{ background:"var(--surface2)", borderRadius:10, padding:"10px 12px", fontSize:"0.72rem", color:"var(--tx-2)", lineHeight:1.6 }}>
            <strong style={{ color:"#2AABEE" }}>Bot commands:</strong><br/>
            <span className="mono" style={{ fontSize:"0.68rem" }}>/start</span> — Welcome & guide<br/>
            <span className="mono" style={{ fontSize:"0.68rem" }}>/track [order_id]</span> — Track delivery<br/>
            <span className="mono" style={{ fontSize:"0.68rem" }}>/orders</span> — Admin: list new orders<br/>
            <span className="mono" style={{ fontSize:"0.68rem" }}>/done [order_id]</span> — Admin: mark delivered
          </div>
        </div>
      </div>
      <div style={{ marginTop:14, display:"flex", gap:8, justifyContent:"flex-end" }}>
        <Btn onClick={save} disabled={saving}>{saving ? "Сохраняем…" : "Save All Settings"}</Btn>
      </div>
    </div>
  );
}

/* ── APP ── */
export default function App() {
  const [page, setPage] = useState("dashboard");
  // Пустые массивы, а не демо-данные: иначе при недоступном сервере админка
  // выглядит рабочей, а клик по фейковому заказу шлёт PATCH /orders/undefined/.
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [categories, setCategories] = useState([]);
  const [payments, setPayments] = useState([]);
  const [zones, setZones] = useState([]);
  const [settings, setSettings] = useState(null);
  const [loading, setLoading] = useState(true);
  const [apiErr, setApiErr] = useState("");
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const newOrderCount = orders.filter(o=>o.status==="new").length;

  const notify = useCallback((msg, kind = "error") => {
    clearTimeout(toastTimer.current);
    setToast({ msg, kind });
    toastTimer.current = setTimeout(() => setToast(null), 4000);
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  /* Счётчик активных записей. Опрос заказов раз в 30 секунд перезаписывал
     состояние целиком, из-за чего только что сохранённое изменение
     «само откатывалось». Пока идёт запись — тик пропускается. */
  const inFlight = useRef(0);
  const track = useCallback(async (fn) => {
    inFlight.current++;
    try { return await fn(); } finally { inFlight.current--; }
  }, []);

  const loadData = useCallback(async () => {
    try {
      const [prods, ords, cats, pays, zns, setts] = await Promise.all([
        api.getProducts(), api.getOrders(), api.getCategories(),
        api.getPayments(), api.getZones(), api.getSettings(),
      ]);
      setProducts((Array.isArray(prods) ? prods : []).map(normaliseProduct));
      setOrders((Array.isArray(ords) ? ords : []).map(normaliseOrder));
      setCategories(Array.isArray(cats) ? cats : []);
      setPayments(Array.isArray(pays) ? pays : []);
      setZones(Array.isArray(zns) ? zns : []);
      setSettings(setts || null);
      setApiErr("");
    } catch (e) {
      // status 0 — сервера нет вообще; всё остальное показываем всплывающим
      // сообщением, чтобы постоянный баннер означал ровно одно.
      if (e.status === 0) setApiErr(e.message);
      else notify(e.message);
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => { loadData(); }, [loadData]);

  useEffect(() => {
    const t = setInterval(() => {
      if (inFlight.current > 0) return;      // идёт запись — не затираем её
      api.getOrders()
        .then(ords => { if (Array.isArray(ords)) setOrders(ords.map(normaliseOrder)); })
        .catch(() => {});                    // баннером заведует loadData
    }, 30000);
    return () => clearInterval(t);
  }, []);

  const shared = { notify, track };
  const pages = {
    dashboard: <Dashboard products={products} orders={orders}/>,
    products: <Products products={products} setProducts={setProducts} categories={categories} {...shared}/>,
    orders: <Orders orders={orders} setOrders={setOrders} {...shared}/>,
    categories: <CategoriesPage categories={categories} setCategories={setCategories} products={products} reload={loadData} {...shared}/>,
    payments: <Payments payments={payments} setPayments={setPayments} {...shared}/>,
    delivery: <DeliveryPage zones={zones} setZones={setZones} settings={settings} setSettings={setSettings} {...shared}/>,
    settings: <SettingsPage settings={settings} setSettings={setSettings} {...shared}/>,
  };

  return (
    <>
      <style>{STYLES}</style>
      {apiErr && (
        <div style={{ position:"fixed", top:0, left:0, right:0, background:"rgba(240,168,64,0.95)", color:"#1a1200", padding:"8px 20px", fontSize:"0.8rem", fontWeight:600, zIndex:1000, textAlign:"center" }}>
          ⚠️ {apiErr}
        </div>
      )}
      {toast && (
        <div style={{ position:"fixed", bottom:24, left:"50%", transform:"translateX(-50%)", zIndex:1100,
          background: toast.kind === "ok" ? "rgba(74,200,138,0.95)" : "rgba(224,80,96,0.95)",
          color:"#fff", padding:"11px 22px", borderRadius:10, fontSize:"0.83rem", fontWeight:600,
          boxShadow:"0 8px 28px rgba(0,0,0,.4)", maxWidth:"90vw", animation:"fadeIn .2s ease" }}>
          {toast.kind === "ok" ? "✓ " : "⚠️ "}{toast.msg}
        </div>
      )}
      <div style={{ display:"flex", height:"100vh", background:"var(--bg)", overflow:"hidden", marginTop: apiErr ? 36 : 0 }}>
        <Sidebar active={page} onNav={setPage} orderCount={newOrderCount}/>
        <div style={{ flex:1, overflow:"auto", padding:28 }}>
          {loading ? (
            <div style={{ display:"flex", alignItems:"center", justifyContent:"center", height:"60vh", flexDirection:"column", gap:14, color:"var(--tx-2)" }}>
              <div style={{ width:36, height:36, borderRadius:"50%", border:"3px solid var(--rose)", borderTop:"3px solid transparent", animation:"spin 1s linear infinite" }}/>
              <div>Loading from backend…</div>
            </div>
          ) : pages[page]}
        </div>
      </div>
    </>
  );
}
