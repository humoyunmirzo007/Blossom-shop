import { useState, useEffect, useRef, useCallback } from "react";

/* ── API CONFIG ── */
const BASE_URL = "http://localhost:8000/api";

const api = {
  // Products
  getProducts: () =>
    fetch(`${BASE_URL}/products/`).then(r => r.json()).then(d => d.results || d),
  createProduct: (data) =>
    fetch(`${BASE_URL}/products/`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) }).then(r => r.json()),
  updatePrice: (id, price) =>
    fetch(`${BASE_URL}/products/${id}/update_price/`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ price }) }).then(r => r.json()),
  updateStock: (id, stock) =>
    fetch(`${BASE_URL}/products/${id}/update_stock/`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ stock }) }).then(r => r.json()),
  toggleActive: (id) =>
    fetch(`${BASE_URL}/products/${id}/toggle_active/`, { method: "PATCH" }).then(r => r.json()),
  togglePopular: (id) =>
    fetch(`${BASE_URL}/products/${id}/toggle_popular/`, { method: "PATCH" }).then(r => r.json()),
  // Orders
  getOrders: () =>
    fetch(`${BASE_URL}/orders/`).then(r => r.json()).then(d => d.results || d),
  updateOrderStatus: (id, status) =>
    fetch(`${BASE_URL}/orders/${id}/status/`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }).then(r => r.json()),
  // Categories
  getCategories: () =>
    fetch(`${BASE_URL}/products/categories/`).then(r => r.json()).then(d => d.results || d),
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
  .fade { animation: fadeIn .3s ease both; }
  .mono { font-family: 'DM Mono', monospace; }
`;

/* ── INITIAL DATA ── */
const initProducts = [
  {id:1,name:"Crimson Romance",cat:"Roses",price:89000,cost:42000,stock:24,desc:"24 premium red roses wrapped in blush silk paper.",emoji:"🌹",grad:"linear-gradient(140deg,#FAE0E8,#EFA8BC)",pop:true,active:true},
  {id:2,name:"Pink Velvet",cat:"Roses",price:105000,cost:55000,stock:18,desc:"Mixed pink and coral roses with luxury satin ribbon bow.",emoji:"🌸",grad:"linear-gradient(140deg,#FCDDE8,#EAA8BC)",pop:true,active:true},
  {id:3,name:"Peony Cloud",cat:"Roses",price:125000,cost:72000,stock:8,desc:"Lush soft-blush peonies — a bouquet that whispers luxury.",emoji:"💐",grad:"linear-gradient(140deg,#FCDEE8,#F2B0C4)",pop:false,active:true},
  {id:4,name:"Classic Red",cat:"Roses",price:55000,cost:28000,stock:35,desc:"The timeless gesture — 11 flawless red roses.",emoji:"🌷",grad:"linear-gradient(140deg,#FAE8E4,#F2A8A0)",pop:false,active:true},
  {id:5,name:"White Garden",cat:"Bouquets",price:75000,cost:38000,stock:12,desc:"White tulips, chamomile and soft eucalyptus.",emoji:"🤍",grad:"linear-gradient(140deg,#F2F0EA,#DDD8D0)",pop:true,active:true},
  {id:6,name:"Sunlit Joy",cat:"Bouquets",price:82000,cost:45000,stock:20,desc:"Bold sunflowers with orange ranunculus.",emoji:"🌻",grad:"linear-gradient(140deg,#FAF4D0,#F0E098)",pop:false,active:true},
  {id:7,name:"Garden Symphony",cat:"Bouquets",price:95000,cost:52000,stock:9,desc:"Wildflowers in soft lavenders, creams and sage greens.",emoji:"💮",grad:"linear-gradient(140deg,#EAE4F8,#C8B8F0)",pop:false,active:true},
  {id:8,name:"Luxury Rose Box",cat:"Premium",price:280000,cost:140000,stock:5,desc:"36 Ecuadorian roses in a signature hat box.",emoji:"🎀",grad:"linear-gradient(140deg,#F8E0EC,#DCA0B8)",pop:true,active:true},
  {id:9,name:"Orchid Dreams",cat:"Premium",price:220000,cost:110000,stock:7,desc:"Rare purple orchids in a handcrafted ceramic vase.",emoji:"🌺",grad:"linear-gradient(140deg,#EAD8F8,#C0A0E8)",pop:true,active:true},
  {id:10,name:"Teddy & Roses",cat:"Gifts",price:145000,cost:75000,stock:14,desc:"Red roses + 40cm plush teddy bear.",emoji:"🧸",grad:"linear-gradient(140deg,#FAE8D4,#EEB898)",pop:true,active:true},
  {id:11,name:"Sweet Surprise",cat:"Gifts",price:165000,cost:88000,stock:10,desc:"Flowers + Belgian chocolates + personalized card.",emoji:"🍫",grad:"linear-gradient(140deg,#FAF0D4,#E8C880)",pop:false,active:true},
  {id:12,name:"Birthday Bloom",cat:"Gifts",price:135000,cost:68000,stock:16,desc:"Balloon bouquet, fresh flowers and birthday card.",emoji:"🎁",grad:"linear-gradient(140deg,#F8EAF8,#E4BAE0)",pop:false,active:false},
];

const initOrders = [
  {id:"#BL10424",customer:"Kamola Rashidova",phone:"+998901234567",addr:"Yunusabad, 12A",items:"Luxury Rose Box × 1",amt:315000,status:"new",pay:"click",time:"5 min ago",gift:true,note:"Happy birthday dear!"},
  {id:"#BL10423",customer:"Aziz Karimov",phone:"+998907654321",addr:"Chilonzor, 3B",items:"Crimson Romance × 2",amt:178000,status:"confirmed",pay:"payme",time:"18 min ago",gift:false,note:""},
  {id:"#BL10422",customer:"Dilnoza Yusupova",phone:"+998991234567",addr:"Mirzo-Ulugbek, 7",items:"Teddy & Roses × 1",amt:180000,status:"delivering",pay:"uzum",time:"40 min ago",gift:true,note:"From your secret admirer"},
  {id:"#BL10421",customer:"Sherzod Mirzayev",phone:"+998951234567",addr:"Sergeli, 22",items:"White Garden × 2",amt:145000,status:"delivered",pay:"cash",time:"1 hr ago",gift:false,note:""},
  {id:"#BL10420",customer:"Nilufar Toshmatova",phone:"+998905678901",addr:"Bektemir, 5",items:"Pink Velvet × 1",amt:140000,status:"delivered",pay:"click",time:"2 hrs ago",gift:false,note:""},
  {id:"#BL10419",customer:"Bobur Rahimov",phone:"+998901357924",addr:"Uchtepa, 8",items:"Orchid Dreams × 1",amt:255000,status:"cancelled",pay:"payme",time:"3 hrs ago",gift:true,note:""},
];

const initPayments = [
  {id:"click",name:"Click",emoji:"⚡",color:"var(--click)",active:true,merchant_id:"12345",service_id:"67890",secret_key:"click_secret_key_here",fee:1.5,testMode:false,desc:"Uzbekistan's most popular payment gateway"},
  {id:"payme",name:"Payme",emoji:"💳",color:"var(--payme)",active:true,merchant_id:"payme_merchant_id",secret_key:"payme_secret_key",fee:1.2,testMode:true,desc:"Secure card & wallet payments"},
  {id:"uzum",name:"Uzum Pay",emoji:"🛍",color:"var(--uzum)",active:true,merchant_id:"uzum_mid",secret_key:"uzum_secret",fee:1.8,testMode:false,desc:"Uzum Bank integrated payments"},
  {id:"cash",name:"Cash on Delivery",emoji:"💵",color:"var(--sage)",active:true,merchant_id:"",secret_key:"",fee:0,testMode:false,desc:"Driver collects payment at door"},
];

const initCategories = [
  {id:"Roses",label:"Roses",emoji:"🌹",active:true,order:1},
  {id:"Bouquets",label:"Bouquets",emoji:"💐",active:true,order:2},
  {id:"Premium",label:"Premium",emoji:"✨",active:true,order:3},
  {id:"Gifts",label:"Gifts",emoji:"🎁",active:true,order:4},
];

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

function Toggle({ on, onChange }) {
  return (
    <div onClick={onChange} style={{ width:40, height:22, borderRadius:11, background: on ? "var(--sage)" : "var(--surface3)", cursor:"pointer", position:"relative", transition:"background .2s", flexShrink:0 }}>
      <div style={{ position:"absolute", top:3, left: on ? 21 : 3, width:16, height:16, borderRadius:"50%", background:"#fff", transition:"left .2s", boxShadow:"0 1px 4px rgba(0,0,0,.3)" }}/>
    </div>
  );
}

function Input({ label, value, onChange, placeholder="", type="text", prefix, suffix, style={} }) {
  const [focus, setFocus] = useState(false);
  return (
    <div style={{ display:"flex", flexDirection:"column", gap:5 }}>
      {label && <label style={{ fontSize:"0.65rem", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", color:"var(--tx-2)" }}>{label}</label>}
      <div style={{ display:"flex", alignItems:"center", background:"var(--surface3)", border:`1.5px solid ${focus ? "var(--rose)" : "var(--border)"}`, borderRadius:"var(--r-sm)", overflow:"hidden", transition:"border-color .2s" }}>
        {prefix && <span style={{ padding:"0 10px", color:"var(--tx-2)", fontSize:"0.82rem", flexShrink:0 }}>{prefix}</span>}
        <input type={type} value={value} onChange={onChange} placeholder={placeholder}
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

function Btn({ children, variant="primary", onClick, style={}, small=false }) {
  const variants = {
    primary: { background:"var(--rose)", color:"#fff" },
    ghost: { background:"transparent", color:"var(--tx-2)", border:"1px solid var(--border2)" },
    danger: { background:"rgba(224,80,96,0.15)", color:"var(--danger)", border:"1px solid rgba(224,80,96,0.2)" },
    success: { background:"rgba(74,200,138,0.15)", color:"var(--success)", border:"1px solid rgba(74,200,138,0.2)" },
    surface: { background:"var(--surface3)", color:"var(--tx)" },
  };
  return (
    <button onClick={onClick} style={{ display:"inline-flex", alignItems:"center", justifyContent:"center", gap:6, padding: small ? "5px 12px" : "9px 18px", borderRadius:"var(--r-sm)", fontSize: small ? "0.72rem" : "0.82rem", fontWeight:600, transition:"all .15s", ...variants[variant], ...style }}>
      {children}
    </button>
  );
}

function Modal({ title, onClose, children, wide=false }) {
  return (
    <div style={{ position:"fixed", inset:0, background:"rgba(0,0,0,0.7)", backdropFilter:"blur(8px)", zIndex:500, display:"flex", alignItems:"center", justifyContent:"center", padding:16, animation:"fadeIn .2s ease" }}>
      <div style={{ background:"var(--surface)", border:"1px solid var(--border2)", borderRadius:16, width:"100%", maxWidth: wide ? 640 : 480, maxHeight:"90vh", overflow:"hidden", display:"flex", flexDirection:"column", animation:"fadeIn .25s ease" }}>
        <div style={{ padding:"16px 20px", borderBottom:"1px solid var(--border)", display:"flex", alignItems:"center", justifyContent:"space-between", flexShrink:0 }}>
          <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, fontSize:"1rem" }}>{title}</div>
          <button onClick={onClose} style={{ width:30, height:30, borderRadius:8, background:"var(--surface3)", color:"var(--tx-2)", display:"flex", alignItems:"center", justifyContent:"center", fontSize:"0.9rem", cursor:"pointer" }}>✕</button>
        </div>
        <div style={{ overflowY:"auto", flex:1 }}>{children}</div>
      </div>
    </div>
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
            const sc = {new:{c:"var(--warn)",l:"New"},confirmed:{c:"var(--blue)",l:"Confirmed"},delivering:{c:"var(--violet)",l:"On Way"},delivered:{c:"var(--success)",l:"Done"},cancelled:{c:"var(--danger)",l:"Cancelled"}};
            return (
              <div key={o.id} style={{ padding:"10px 16px", borderBottom:"1px solid var(--border)", display:"flex", alignItems:"center", gap:10 }}>
                <div style={{ flex:1 }}>
                  <div style={{ fontSize:"0.8rem", fontWeight:500, marginBottom:1 }}>{o.customer}</div>
                  <div style={{ fontSize:"0.68rem", color:"var(--tx-3)" }}>{o.id} · {o.time}</div>
                </div>
                <div style={{ fontSize:"0.78rem", fontFamily:"'DM Mono',monospace", color:"var(--rose)" }}>{fmtShort(o.amt)}</div>
                <Badge color={sc[o.status].c}>{sc[o.status].l}</Badge>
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
function Products({ products, setProducts, categories }) {
  const [search, setSearch] = useState("");
  const [catFilter, setCatFilter] = useState("all");
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const [confirm, setConfirm] = useState(null);

  const blank = { name:"", cat: categories[0]?.id||"Roses", price:"", cost:"", stock:"", desc:"", emoji:"🌸", grad:GRADIENTS[0], pop:false, active:true };
  const [form, setForm] = useState(blank);

  const filtered = products.filter(p => {
    const matchCat = catFilter==="all" || p.cat===catFilter;
    const matchSearch = p.name.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  const openEdit = p => { setForm({...p, price:p.price, cost:p.cost, stock:p.stock}); setEditing(p.id); };
  const openAdd = () => { setForm(blank); setAdding(true); };
  const closeModal = () => { setEditing(null); setAdding(false); };

  const saveProduct = () => {
    const updated = { ...form, price: +form.price, cost: +form.cost, stock: +form.stock };
    if (adding) {
      setProducts(prev => [...prev, { ...updated, id: Date.now() }]);
    } else {
      setProducts(prev => prev.map(p => p.id===editing ? updated : p));
    }
    closeModal();
  };

  const deleteProduct = id => {
    setProducts(prev => prev.filter(p => p.id!==id));
    setConfirm(null);
  };

  const toggleActive = id => setProducts(prev => prev.map(p => p.id===id ? {...p, active:!p.active} : p));
  const togglePop = id => setProducts(prev => prev.map(p => p.id===id ? {...p, pop:!p.pop} : p));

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
              <div style={{ width:40, height:40, borderRadius:10, background:p.grad, display:"flex", alignItems:"center", justifyContent:"center", fontSize:"1.3rem", flexShrink:0 }}>{p.emoji}</div>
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
            <Toggle on={p.active} onChange={()=>toggleActive(p.id)} />
            <div style={{ display:"flex", gap:5, justifyContent:"flex-end" }}>
              <Btn variant="ghost" small onClick={()=>togglePop(p.id)} style={{ padding:"5px 8px" }}>{p.pop?"★":"☆"}</Btn>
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
            <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:12 }}>
              <Input label="Product Name" value={form.name} onChange={e=>setForm(f=>({...f,name:e.target.value}))} placeholder="e.g. Crimson Romance"/>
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
            {/* Preview */}
            <div style={{ background:"var(--surface2)", borderRadius:12, padding:14, display:"flex", alignItems:"center", gap:12 }}>
              <div style={{ width:56, height:56, borderRadius:12, background:form.grad, display:"flex", alignItems:"center", justifyContent:"center", fontSize:"1.8rem" }}>{form.emoji||"🌸"}</div>
              <div>
                <div style={{ fontSize:"0.9rem", fontWeight:600, marginBottom:2 }}>{form.name||"Product Name"}</div>
                <div style={{ fontSize:"0.72rem", color:"var(--tx-2)", marginBottom:4 }}>{form.desc?.slice(0,60)||"Description…"}</div>
                <div style={{ display:"flex", gap:6 }}>
                  <span className="mono" style={{ fontSize:"0.75rem", color:"var(--rose)" }}>{form.price ? (+form.price).toLocaleString("ru-RU")+" UZS" : "Price"}</span>
                  {form.cost && form.price && <Badge color="var(--success)">{Math.round((+form.price-+form.cost)/+form.price*100)}% margin</Badge>}
                </div>
              </div>
            </div>
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end", paddingTop:4 }}>
              <Btn variant="ghost" onClick={closeModal}>Cancel</Btn>
              <Btn onClick={saveProduct}>{adding ? "Add Product" : "Save Changes"}</Btn>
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
              <Btn variant="danger" onClick={()=>deleteProduct(confirm)}>Delete</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ── ORDERS ── */
function Orders({ orders, setOrders }) {
  const [filter, setFilter] = useState("all");
  const [selected, setSelected] = useState(null);
  const [notif, setNotif] = useState({});

  const statuses = ["all","new","confirmed","delivering","delivered","cancelled"];
  const sc = {new:{c:"var(--warn)",l:"New",next:"confirmed"},confirmed:{c:"var(--blue)",l:"Confirmed",next:"delivering"},delivering:{c:"var(--violet)",l:"On Way",next:"delivered"},delivered:{c:"var(--success)",l:"Done",next:null},cancelled:{c:"var(--danger)",l:"Cancelled",next:null}};
  const payIcons = {click:"⚡",payme:"💳",uzum:"🛍",cash:"💵"};
  const payColors = {click:"var(--click)",payme:"var(--payme)",uzum:"var(--uzum)",cash:"var(--sage)"};

  const filtered = filter==="all" ? orders : orders.filter(o=>o.status===filter);
  const advance = id => setOrders(prev=>prev.map(o=>{if(o.id!==id)return o;const nxt=sc[o.status].next;return nxt?{...o,status:nxt}:o;}));
  const cancel = id => setOrders(prev=>prev.map(o=>o.id===id?{...o,status:"cancelled"}:o));

  const sendNotif = id => {
    setNotif(prev=>({...prev,[id]:true}));
    setTimeout(()=>setNotif(prev=>({...prev,[id]:false})),2200);
  };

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
            <button key={s} onClick={()=>setFilter(s)} style={{ padding:"6px 13px", borderRadius:"var(--r-sm)", fontSize:"0.75rem", fontWeight:500, background: filter===s ? (s==="all" ? "var(--rose)" : sc[s]?.c||"var(--rose)") : "var(--surface)", color: filter===s ? "#fff" : "var(--tx-2)", border:`1px solid ${filter===s ? "transparent" : "var(--border)"}`, cursor:"pointer", transition:"all .15s", textTransform:"capitalize" }}>
              {s==="all"?"All":sc[s]?.l} {count > 0 && <span style={{ opacity:0.7 }}>({count})</span>}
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
                </div>
              </div>
              <div style={{ fontSize:"0.72rem", color:"var(--tx-2)" }}>{o.items}</div>
              <div className="mono" style={{ fontSize:"0.78rem", color:"var(--rose)" }}>{o.amt.toLocaleString("ru-RU")}</div>
              <div style={{ fontSize:"0.7rem" }}><Badge color={payColors[o.pay]}>{payIcons[o.pay]} {o.pay}</Badge></div>
              <div style={{ fontSize:"0.65rem", color:"var(--tx-3)" }}>{o.time}</div>
              <Badge color={sc[o.status].c}>{sc[o.status].l}</Badge>
              <div style={{ display:"flex", gap:5, justifyContent:"flex-end" }}>
                <Btn variant="ghost" small onClick={()=>setSelected(selected===o.id?null:o.id)}>Details</Btn>
                <Btn variant="surface" small onClick={()=>sendNotif(o.id)} style={{ fontSize:"0.65rem", color: notif[o.id] ? "var(--success)" : "var(--blue)" }}>
                  {notif[o.id] ? "✓ Sent" : "🤖 Notify"}
                </Btn>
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
                <div style={{ display:"flex", gap:6 }}>
                  {sc[o.status].next && (
                    <Btn variant="success" small onClick={()=>advance(o.id)}>
                      → Mark as {sc[sc[o.status].next]?.l}
                    </Btn>
                  )}
                  {o.status!=="cancelled" && o.status!=="delivered" && (
                    <Btn variant="danger" small onClick={()=>cancel(o.id)}>Cancel Order</Btn>
                  )}
                  <Btn variant="ghost" small onClick={()=>sendNotif(o.id)}>🤖 Send Telegram Update</Btn>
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
function CategoriesPage({ categories, setCategories, products }) {
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const blank = { id:"", label:"", emoji:"🌿", active:true, order: categories.length+1 };
  const [form, setForm] = useState(blank);

  const openEdit = c => { setForm({...c}); setEditing(c.id); };
  const openAdd = () => { setForm(blank); setAdding(true); };
  const close = () => { setEditing(null); setAdding(false); };
  const save = () => {
    if (adding) setCategories(prev=>[...prev,{...form,id:form.id||form.label.toLowerCase()}]);
    else setCategories(prev=>prev.map(c=>c.id===editing?form:c));
    close();
  };
  const remove = id => setCategories(prev=>prev.filter(c=>c.id!==id));
  const toggle = id => setCategories(prev=>prev.map(c=>c.id===id?{...c,active:!c.active}:c));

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
              <Toggle on={c.active} onChange={()=>toggle(c.id)}/>
              <Btn variant="ghost" small onClick={()=>openEdit(c)}>Edit</Btn>
              <Btn variant="danger" small onClick={()=>remove(c.id)}>Del</Btn>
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
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={close}>Cancel</Btn>
              <Btn onClick={save}>{adding?"Add":"Save"}</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ── PAYMENTS ── */
function Payments({ payments, setPayments }) {
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);
  const [showKey, setShowKey] = useState({});

  const toggle = id => setPayments(prev=>prev.map(p=>p.id===id?{...p,active:!p.active}:p));
  const openEdit = p => { setForm({...p}); setEditing(p.id); };
  const save = () => { setPayments(prev=>prev.map(p=>p.id===editing?form:p)); setEditing(null); };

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
                  {p.testMode && <Badge color="var(--warn)">TEST MODE</Badge>}
                  {p.active ? <Badge color="var(--success)">Active</Badge> : <Badge>Disabled</Badge>}
                </div>
                <div style={{ fontSize:"0.72rem", color:"var(--tx-2)" }}>{p.desc}</div>
                {p.fee > 0 && <div style={{ fontSize:"0.65rem", color:"var(--tx-3)", marginTop:2 }}>{p.fee}% transaction fee</div>}
              </div>
              <div style={{ display:"flex", gap:8, alignItems:"center" }}>
                <Toggle on={p.active} onChange={()=>toggle(p.id)}/>
                <Btn variant="ghost" small onClick={()=>openEdit(p)}>Configure</Btn>
              </div>
            </div>

            {p.merchant_id && p.active && (
              <div style={{ padding:"10px 20px 14px", borderTop:"1px solid var(--border)", display:"grid", gridTemplateColumns:"1fr 1fr", gap:10 }}>
                <div>
                  <div style={{ fontSize:"0.6rem", color:"var(--tx-3)", marginBottom:3, textTransform:"uppercase", letterSpacing:"0.06em" }}>Merchant ID</div>
                  <div className="mono" style={{ fontSize:"0.75rem", color:"var(--tx-2)", background:"var(--surface2)", padding:"5px 8px", borderRadius:6 }}>{p.merchant_id}</div>
                </div>
                <div>
                  <div style={{ fontSize:"0.6rem", color:"var(--tx-3)", marginBottom:3, textTransform:"uppercase", letterSpacing:"0.06em" }}>Secret Key</div>
                  <div style={{ display:"flex", gap:4 }}>
                    <div className="mono" style={{ flex:1, fontSize:"0.75rem", color:"var(--tx-2)", background:"var(--surface2)", padding:"5px 8px", borderRadius:6, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
                      {showKey[p.id] ? p.secret_key : "•".repeat(Math.min(p.secret_key.length,20))}
                    </div>
                    <button onClick={()=>setShowKey(k=>({...k,[p.id]:!k[p.id]}))} style={{ padding:"0 7px", background:"var(--surface3)", borderRadius:6, fontSize:"0.75rem", cursor:"pointer", color:"var(--tx-2)" }}>{showKey[p.id]?"🙈":"👁"}</button>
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
              <Input label="Merchant ID" value={form.merchant_id} onChange={e=>setForm(f=>({...f,merchant_id:e.target.value}))} placeholder="Your merchant ID"/>
              {form.id!=="uzum" && <Input label="Service ID" value={form.service_id||""} onChange={e=>setForm(f=>({...f,service_id:e.target.value}))} placeholder="Service ID (Click only)"/>}
              <Input label="Secret Key" value={form.secret_key} onChange={e=>setForm(f=>({...f,secret_key:e.target.value}))} placeholder="Secret key" type="password"/>
              <Input label="Transaction Fee (%)" type="number" value={form.fee} onChange={e=>setForm(f=>({...f,fee:+e.target.value}))} placeholder="1.5"/>
              <label style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer", fontSize:"0.82rem" }}>
                <Toggle on={form.testMode} onChange={()=>setForm(f=>({...f,testMode:!f.testMode}))}/> Test Mode (no real charges)
              </label>
            </>}
            <Textarea label="Description shown to customers" value={form.desc} onChange={e=>setForm(f=>({...f,desc:e.target.value}))} rows={2}/>
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={()=>setEditing(null)}>Cancel</Btn>
              <Btn onClick={save}>Save Configuration</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ── DELIVERY ── */
function DeliveryPage() {
  const [zones, setZones] = useState([
    {id:1,name:"Central Tashkent",districts:"Yunusabad, Mirzo-Ulugbek, Shaykhantahur",fee:25000,time:"30–60 min",active:true},
    {id:2,name:"Inner Districts",districts:"Chilonzor, Uchtepa, Yakkasaray, Yashnobod",fee:35000,time:"45–75 min",active:true},
    {id:3,name:"Outer Districts",districts:"Sergeli, Bektemir, Kibray",fee:50000,time:"60–90 min",active:true},
  ]);
  const [settings, setSettings] = useState({ freeAbove:500000, taxiNote:"Delivery via licensed taxi service. Driver will call before arrival.", minOrder:50000, maxPerDay:30 });
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(null);

  const toggleZone = id => setZones(prev=>prev.map(z=>z.id===id?{...z,active:!z.active}:z));
  const openEdit = z => { setForm({...z}); setEditing(z.id); };
  const save = () => { setZones(prev=>prev.map(z=>z.id===editing?form:z)); setEditing(null); };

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
                    <Toggle on={z.active} onChange={()=>toggleZone(z.id)}/>
                    <Btn variant="ghost" small onClick={()=>openEdit(z)}>Edit</Btn>
                  </div>
                </div>
                <div style={{ fontSize:"0.72rem", color:"var(--tx-2)", marginBottom:5 }}>{z.districts}</div>
                <div style={{ display:"flex", gap:8 }}>
                  <Badge color="var(--rose)">{z.fee.toLocaleString("ru-RU")} UZS</Badge>
                  <Badge color="var(--tx-2)">⏱ {z.time}</Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div>
          <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700, marginBottom:12, fontSize:"0.9rem" }}>⚙️ General Settings</div>
          <div style={{ background:"var(--surface)", border:"1px solid var(--border)", borderRadius:12, padding:16, display:"flex", flexDirection:"column", gap:12 }}>
            <Input label="Free Delivery Above (UZS)" type="number" value={settings.freeAbove} onChange={e=>setSettings(s=>({...s,freeAbove:+e.target.value}))} placeholder="500000"/>
            <Input label="Minimum Order (UZS)" type="number" value={settings.minOrder} onChange={e=>setSettings(s=>({...s,minOrder:+e.target.value}))} placeholder="50000"/>
            <Input label="Max Orders Per Day" type="number" value={settings.maxPerDay} onChange={e=>setSettings(s=>({...s,maxPerDay:+e.target.value}))} placeholder="30"/>
            <Textarea label="Delivery Note (shown to customers)" value={settings.taxiNote} onChange={e=>setSettings(s=>({...s,taxiNote:e.target.value}))} rows={3}/>
            <Btn onClick={()=>{}}>Save Settings</Btn>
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
            <Input label="Delivery Fee (UZS)" type="number" value={form.fee} onChange={e=>setForm(f=>({...f,fee:+e.target.value}))}/>
            <Input label="Estimated Time" value={form.time} onChange={e=>setForm(f=>({...f,time:e.target.value}))} placeholder="30–60 min"/>
            <div style={{ display:"flex", gap:8, justifyContent:"flex-end" }}>
              <Btn variant="ghost" onClick={()=>setEditing(null)}>Cancel</Btn>
              <Btn onClick={save}>Save Zone</Btn>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ── SETTINGS ── */
function SettingsPage() {
  const [shop, setShop] = useState({ name:"Blossom", tagline:"Flowers in Tashkent", phone:"+998 90 123 45 67", whatsapp:"+998901234567", telegram:"@BlossomTashkentBot", adminTg:"@blossom_admin", address:"Tashkent, Uzbekistan", workHours:"09:00 – 21:00", lang:"ru" });
  const [tg, setTg] = useState({ botToken:"7123456789:AAF-example-bot-token", adminChatId:"-1001234567890", notifyNew:true, notifyDelivered:true, customerTracking:true, adminUpdates:true });
  const [saved, setSaved] = useState(false);
  const [showToken, setShowToken] = useState(false);
  const save = () => { setSaved(true); setTimeout(()=>setSaved(false), 2000); };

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
          <Input label="Shop Name" value={shop.name} onChange={e=>setShop(s=>({...s,name:e.target.value}))}/>
          <Input label="Tagline" value={shop.tagline} onChange={e=>setShop(s=>({...s,tagline:e.target.value}))}/>
          <Input label="Phone" value={shop.phone} onChange={e=>setShop(s=>({...s,phone:e.target.value}))}/>
          <Input label="WhatsApp Number" value={shop.whatsapp} onChange={e=>setShop(s=>({...s,whatsapp:e.target.value}))} prefix="+"/>
          <Input label="Address" value={shop.address} onChange={e=>setShop(s=>({...s,address:e.target.value}))}/>
          <Input label="Working Hours" value={shop.workHours} onChange={e=>setShop(s=>({...s,workHours:e.target.value}))}/>
        </div>

        {/* Telegram bot */}
        <div style={{ background:"var(--surface)", border:"1px solid rgba(42,171,238,0.25)", borderRadius:14, padding:18, display:"flex", flexDirection:"column", gap:12 }}>
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:4 }}>
            <span style={{ fontSize:"1.2rem" }}>🤖</span>
            <div style={{ fontFamily:"'Syne',sans-serif", fontWeight:700 }}>Telegram Bot</div>
            <div style={{ width:8, height:8, borderRadius:"50%", background:"var(--success)", boxShadow:"0 0 0 2px rgba(74,200,138,.2)", animation:"pulse 1.5s infinite" }}/>
          </div>
          <div>
            <label style={{ fontSize:"0.65rem", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", color:"var(--tx-2)", marginBottom:5, display:"block" }}>Bot Token</label>
            <div style={{ display:"flex", gap:6 }}>
              <div style={{ flex:1, background:"var(--surface3)", border:"1px solid var(--border)", borderRadius:"var(--r-sm)", padding:"9px 12px" }}>
                <span className="mono" style={{ fontSize:"0.75rem", color:"var(--tx-2)" }}>{showToken ? tg.botToken : "•".repeat(20) + tg.botToken.slice(-8)}</span>
              </div>
              <button onClick={()=>setShowToken(s=>!s)} style={{ padding:"0 10px", background:"var(--surface3)", border:"1px solid var(--border)", borderRadius:"var(--r-sm)", cursor:"pointer", color:"var(--tx-2)", fontSize:"0.8rem" }}>{showToken?"🙈":"👁"}</button>
            </div>
          </div>
          <Input label="Admin Chat ID" value={tg.adminChatId} onChange={e=>setTg(t=>({...t,adminChatId:e.target.value}))} placeholder="-1001234567890"/>
          <Input label="Customer Bot Username" value={shop.telegram} onChange={e=>setShop(s=>({...s,telegram:e.target.value}))}/>
          <div style={{ display:"flex", flexDirection:"column", gap:8 }}>
            <div style={{ fontSize:"0.65rem", fontWeight:700, letterSpacing:"0.08em", textTransform:"uppercase", color:"var(--tx-2)", marginBottom:2 }}>Bot Features</div>
            {[
              {key:"notifyNew",label:"🔔 Notify admin on new orders"},
              {key:"notifyDelivered",label:"✅ Notify admin on delivery"},
              {key:"customerTracking",label:"📍 Customer order tracking"},
              {key:"adminUpdates",label:"⚡ Admin can update status via bot"},
            ].map(f => (
              <label key={f.key} style={{ display:"flex", alignItems:"center", gap:8, cursor:"pointer", fontSize:"0.8rem", color:"var(--tx)" }}>
                <Toggle on={tg[f.key]} onChange={()=>setTg(t=>({...t,[f.key]:!t[f.key]}))}/> {f.label}
              </label>
            ))}
          </div>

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
        {saved && <div style={{ display:"flex", alignItems:"center", gap:6, fontSize:"0.8rem", color:"var(--success)", animation:"fadeIn .2s" }}>✓ Changes saved!</div>}
        <Btn onClick={save}>{saved ? "✓ Saved!" : "Save All Settings"}</Btn>
      </div>
    </div>
  );
}

/* ── APP ── */
export default function App() {
  const [page, setPage] = useState("dashboard");
  const [products, setProducts] = useState(initProducts);
  const [orders, setOrders] = useState(initOrders);
  const [categories, setCategories] = useState(initCategories);
  const [payments, setPayments] = useState(initPayments);
  const [loading, setLoading] = useState(true);
  const [apiErr, setApiErr] = useState("");
  const newOrderCount = orders.filter(o=>o.status==="new").length;

  // Load real data from backend on mount
  const loadData = useCallback(async () => {
    try {
      const [prods, ords, cats] = await Promise.all([
        api.getProducts(),
        api.getOrders(),
        api.getCategories(),
      ]);
      setProducts((Array.isArray(prods) ? prods : []).map(normaliseProduct));
      setOrders((Array.isArray(ords) ? ords : []).map(normaliseOrder));
      setCategories(Array.isArray(cats) ? cats : initCategories);
      setApiErr("");
    } catch (e) {
      setApiErr("⚠️ Cannot reach backend at localhost:8000 — showing cached data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // Auto-refresh orders every 30 s
  useEffect(() => {
    const t = setInterval(() => {
      api.getOrders().then(ords => {
        if (Array.isArray(ords)) setOrders(ords.map(normaliseOrder));
      }).catch(() => {});
    }, 30000);
    return () => clearInterval(t);
  }, []);

  const pages = {
    dashboard: <Dashboard products={products} orders={orders}/>,
    products: <Products products={products} setProducts={setProducts} categories={categories}/>,
    orders: <Orders orders={orders} setOrders={setOrders}/>,
    categories: <CategoriesPage categories={categories} setCategories={setCategories} products={products}/>,
    payments: <Payments payments={payments} setPayments={setPayments}/>,
    delivery: <DeliveryPage/>,
    settings: <SettingsPage/>,
  };

  return (
    <>
      <style>{STYLES}</style>
      {apiErr && (
        <div style={{ position:"fixed", top:0, left:0, right:0, background:"rgba(240,168,64,0.9)", color:"#1a1200", padding:"8px 20px", fontSize:"0.8rem", fontWeight:600, zIndex:1000, textAlign:"center" }}>
          {apiErr}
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
