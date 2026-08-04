import { useState, useEffect, useRef } from "react";

/* ════════════════════════════════════════════════════════════
   BLOSSOM — Flower Shop Frontend (Tashkent)
   ════════════════════════════════════════════════════════════
   This is a self-contained React component.

   HOW TO USE WITH YOUR OWN DJANGO BACKEND:
   1. Run the backend (see /backend folder + SETUP.md)
   2. Change USE_MOCK_API below to false
   3. Change BASE_URL to your server address

   HOW TO USE WITHOUT A BACKEND (demo / development):
   Leave USE_MOCK_API = true — it uses an in-memory mock API
   that behaves like the real Django API (same shapes, same
   delay), so you can build UI first and wire up the real API later.
   ════════════════════════════════════════════════════════════ */

const USE_MOCK_API = false;                          // ← flip to false when your Django server is running
const BASE_URL = "http://localhost:8000/api";        // ← your Django server address

/* ── STYLES ── */
const STYLES = `
  @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,600&family=DM+Sans:wght@300;400;500;600&display=swap');
  *{margin:0;padding:0;box-sizing:border-box;-webkit-tap-highlight-color:transparent;}
  :root{
    --r:#C4738A;--rd:#8B3F55;--rl:#F0C0CC;--bl:#FDEAF2;
    --cream:#FFF9F6;--iv:#FDF6F1;--blush:#FDE8EF;
    --sage:#7A9E88;--sgl:#D0EAD8;
    --gold:#B07848;--gdl:#FAF0E0;
    --tx:#220E16;--mu:#9A7080;--lt:#C8A8B2;
    --sh:rgba(139,63,85,0.10);
  }
  body{font-family:'DM Sans',system-ui,sans-serif;background:var(--cream);color:var(--tx);}
  ::-webkit-scrollbar{width:0;}
  input,textarea{font-family:'DM Sans',sans-serif;-webkit-appearance:none;}
  button{cursor:pointer;border:none;background:none;font-family:'DM Sans',sans-serif;}
  @keyframes fadeUp{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
  @keyframes fadeIn{from{opacity:0}to{opacity:1}}
  @keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
  @keyframes bounce{0%{transform:scale(.4);opacity:0}60%{transform:scale(1.12)}100%{transform:scale(1);opacity:1}}
  @keyframes marquee{from{transform:translateX(0)}to{transform:translateX(-50%)}}
  @keyframes spin{from{transform:rotate(0)}to{transform:rotate(360deg)}}
  @keyframes shimmer{from{background-position:200% 0}to{background-position:-200% 0}}
  .fu{animation:fadeUp .45s ease both;}
  .fi{animation:fadeIn .3s ease both;}
  .float{animation:float 4s ease-in-out infinite;}
`;

/* ── MOCK DATA (used only when USE_MOCK_API = true) ── */
const MOCK_PRODUCTS = [
  {id:1,name:"Crimson Romance",cat:"Roses",price:89000,desc:"24 premium red roses wrapped in blush silk paper.",emoji:"🌹",grad:"linear-gradient(140deg,#FAE0E8,#EFA8BC)",pop:true,active:true,stock:24},
  {id:2,name:"Pink Velvet",cat:"Roses",price:105000,desc:"Mixed pink and coral roses with a luxury satin ribbon bow.",emoji:"🌸",grad:"linear-gradient(140deg,#FCDDE8,#EAA8BC)",pop:true,active:true,stock:18},
  {id:3,name:"Peony Cloud",cat:"Roses",price:125000,desc:"Lush soft-blush peonies — a bouquet that whispers luxury.",emoji:"💐",grad:"linear-gradient(140deg,#FCDEE8,#F2B0C4)",pop:false,active:true,stock:8},
  {id:4,name:"Classic Red",cat:"Roses",price:55000,desc:"The timeless gesture — 11 flawless red roses.",emoji:"🌷",grad:"linear-gradient(140deg,#FAE8E4,#F2A8A0)",pop:false,active:true,stock:35},
  {id:5,name:"White Garden",cat:"Bouquets",price:75000,desc:"White tulips, chamomile and soft eucalyptus.",emoji:"🤍",grad:"linear-gradient(140deg,#F2F0EA,#DDD8D0)",pop:true,active:true,stock:12},
  {id:6,name:"Sunlit Joy",cat:"Bouquets",price:82000,desc:"Bold sunflowers with orange ranunculus.",emoji:"🌻",grad:"linear-gradient(140deg,#FAF4D0,#F0E098)",pop:false,active:true,stock:20},
  {id:7,name:"Garden Symphony",cat:"Bouquets",price:95000,desc:"Wildflowers in soft lavenders, creams and sage greens.",emoji:"💮",grad:"linear-gradient(140deg,#EAE4F8,#C8B8F0)",pop:false,active:true,stock:9},
  {id:8,name:"Luxury Rose Box",cat:"Premium",price:280000,desc:"36 Ecuadorian roses in a signature hat box.",emoji:"🎀",grad:"linear-gradient(140deg,#F8E0EC,#DCA0B8)",pop:true,active:true,stock:5},
  {id:9,name:"Orchid Dreams",cat:"Premium",price:220000,desc:"Rare purple orchids in a handcrafted ceramic vase.",emoji:"🌺",grad:"linear-gradient(140deg,#EAD8F8,#C0A0E8)",pop:true,active:true,stock:7},
  {id:10,name:"Teddy & Roses",cat:"Gifts",price:145000,desc:"Red roses + 40cm plush teddy bear.",emoji:"🧸",grad:"linear-gradient(140deg,#FAE8D4,#EEB898)",pop:true,active:true,stock:14},
  {id:11,name:"Sweet Surprise",cat:"Gifts",price:165000,desc:"Flowers + Belgian chocolates + personalized card.",emoji:"🍫",grad:"linear-gradient(140deg,#FAF0D4,#E8C880)",pop:false,active:true,stock:10},
  {id:12,name:"Birthday Bloom",cat:"Gifts",price:135000,desc:"Balloon bouquet, fresh flowers and a birthday card.",emoji:"🎁",grad:"linear-gradient(140deg,#F8EAF8,#E4BAE0)",pop:false,active:true,stock:16},
];

let mockOrderCounter = 10422;

/* ── API LAYER ──
   Same function signatures whether mock or real — swap is transparent
   to the rest of the app. */
const api = {
  getProducts: (params = {}) => {
    if (USE_MOCK_API) {
      return new Promise((resolve) =>
        setTimeout(() => {
          let list = MOCK_PRODUCTS.filter((p) => p.active);
          if (params.category && params.category !== "all")
            list = list.filter((p) => p.cat === params.category);
          if (params.popular) list = list.filter((p) => p.pop);
          resolve(list);
        }, 350)
      );
    }
    const qs = new URLSearchParams({ active: "true", ...params }).toString();
    return fetch(`${BASE_URL}/products/?${qs}`)
      .then((r) => r.json())
      .then((d) => d.results || d);
  },

  createOrder: (payload) => {
    if (USE_MOCK_API) {
      return new Promise((resolve) =>
        setTimeout(() => {
          const order_number = "#BL" + mockOrderCounter++;
          resolve({
            order_number,
            ...payload,
            total: payload.subtotal + payload.delivery_fee,
            status: "new",
          });
        }, 700)
      );
    }
    return fetch(`${BASE_URL}/orders/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }).then((r) => {
      if (!r.ok) return r.json().then((e) => Promise.reject(e));
      return r.json();
    });
  },
};

/* ── SHARED CONSTANTS ── */
const fmt = (n) => (+n || 0).toLocaleString("ru-RU") + " UZS";

const PAYMENT_METHODS = [
  { id:"click", name:"Click",  emoji:"⚡", color:"#1155CC", bg:"#EEF3FF", border:"#C5D3FF", desc:"Pay via Click app or card" },
  { id:"payme", name:"Payme",  emoji:"💳", color:"#00AAFF", bg:"#E8F6FF", border:"#B3E0FF", desc:"Pay via Payme app or card" },
  { id:"uzum",  name:"Uzum Pay", emoji:"🛍", color:"#7B2FBE", bg:"#F3EAFF", border:"#D4B0FF", desc:"Pay via Uzum Bank" },
  { id:"cash",  name:"Cash on Delivery", emoji:"💵", color:"#7A9E88", bg:"#EEF7F2", border:"#B8DEC8", desc:"Pay cash to the taxi driver" },
];

const CATS = [
  { id:"all", label:"All", emoji:"🌿" },
  { id:"Roses", label:"Roses", emoji:"🌹" },
  { id:"Bouquets", label:"Bouquets", emoji:"💐" },
  { id:"Premium", label:"Premium", emoji:"✨" },
  { id:"Gifts", label:"Gifts", emoji:"🎁" },
];

const S = {
  shell:{ display:"flex",flexDirection:"column",height:"100vh",maxWidth:430,margin:"0 auto",background:"var(--cream)",position:"relative",overflow:"hidden" },
  topbar:{ flexShrink:0,background:"rgba(255,249,246,0.95)",backdropFilter:"blur(16px)",padding:"10px 16px",display:"flex",alignItems:"center",justifyContent:"space-between",borderBottom:"1px solid rgba(196,115,138,0.12)",zIndex:50 },
  logo:{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.5rem",fontWeight:600,color:"var(--rd)",fontStyle:"italic",cursor:"pointer",lineHeight:1 },
  logoSub:{ fontFamily:"'DM Sans',sans-serif",fontStyle:"normal",fontSize:"0.5rem",letterSpacing:"0.15em",color:"var(--mu)",textTransform:"uppercase",marginTop:2 },
  iconBtn:{ width:36,height:36,borderRadius:"50%",background:"var(--iv)",border:"1px solid rgba(196,115,138,0.15)",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"1rem",position:"relative",cursor:"pointer" },
  badge:{ position:"absolute",top:-3,right:-3,background:"var(--rd)",color:"#fff",fontSize:"0.55rem",fontWeight:700,width:15,height:15,borderRadius:"50%",display:"flex",alignItems:"center",justifyContent:"center",border:"2px solid var(--cream)" },
  scroll:{ flex:1,overflowY:"auto",overflowX:"hidden" },
  bnav:{ flexShrink:0,background:"rgba(255,249,246,0.97)",backdropFilter:"blur(16px)",display:"flex",borderTop:"1px solid rgba(196,115,138,0.1)" },
  bnavTab:{ flex:1,display:"flex",flexDirection:"column",alignItems:"center",gap:2,padding:"8px 0 10px",fontSize:"0.58rem",fontWeight:600,letterSpacing:"0.05em",textTransform:"uppercase",color:"var(--lt)",cursor:"pointer" },
  btnP:{ background:"var(--rd)",color:"#fff",padding:"9px 20px",borderRadius:50,fontSize:"0.8rem",fontWeight:600,boxShadow:"0 4px 14px rgba(139,63,85,.28)",cursor:"pointer",border:"none" },
  btnS:{ background:"rgba(255,255,255,.6)",backdropFilter:"blur(8px)",color:"var(--rd)",padding:"9px 14px",borderRadius:50,fontSize:"0.8rem",fontWeight:500,border:"1px solid rgba(196,115,138,.25)",cursor:"pointer" },
  input:{ width:"100%",padding:"10px 12px",border:"1.5px solid rgba(196,115,138,.18)",borderRadius:10,background:"#fff",fontSize:"0.84rem",color:"var(--tx)",outline:"none" },
  label:{ fontSize:"0.62rem",fontWeight:700,letterSpacing:"0.07em",textTransform:"uppercase",color:"var(--rd)",marginBottom:3,display:"block" },
};

/* ── SKELETON LOADER ── */
function Skeleton({ h = 140, r = 18 }) {
  return <div style={{ height:h, borderRadius:r, background:"linear-gradient(90deg,#f0e8ec 25%,#f8f0f3 50%,#f0e8ec 75%)", backgroundSize:"200% 100%", animation:"shimmer 1.4s infinite linear" }} />;
}

/* ── TOAST ── */
function Toast({ msg, onDone }) {
  useEffect(() => { const t = setTimeout(onDone, 2300); return () => clearTimeout(t); }, []);
  return <div style={{ position:"fixed",top:58,left:"50%",transform:"translateX(-50%)",background:"var(--rd)",color:"#fff",padding:"7px 20px",borderRadius:50,fontSize:"0.78rem",fontWeight:500,boxShadow:"0 4px 20px rgba(0,0,0,.18)",zIndex:999,whiteSpace:"nowrap" }}>{msg}</div>;
}

/* ── PAYMENT MODAL ── */
function PaymentModal({ method, amount, onSuccess, onClose }) {
  const [step, setStep] = useState("confirm");
  const [phone, setPhone] = useState("");
  const isCash = method.id === "cash";

  const handlePay = () => {
    setStep("processing");
    setTimeout(() => setStep("success"), 2200);
    setTimeout(() => onSuccess(), 3300);
  };

  return (
    <div style={{ position:"fixed",inset:0,background:"rgba(34,14,22,0.55)",backdropFilter:"blur(6px)",zIndex:300,display:"flex",alignItems:"flex-end",justifyContent:"center" }}>
      <div style={{ background:"#fff",borderRadius:"24px 24px 0 0",width:"100%",maxWidth:430,padding:"6px 0 32px" }}>
        <div style={{ width:36,height:4,borderRadius:2,background:"rgba(196,115,138,.2)",margin:"12px auto 20px" }} />
        {step === "confirm" && (
          <div style={{ padding:"0 20px" }}>
            <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:20 }}>
              <div style={{ width:52,height:52,borderRadius:14,background:method.bg,border:`1.5px solid ${method.border}`,display:"flex",alignItems:"center",justifyContent:"center",fontSize:"1.5rem" }}>{method.emoji}</div>
              <div>
                <div style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.2rem",fontWeight:600 }}>{method.name}</div>
                <div style={{ fontSize:"0.72rem",color:"var(--mu)" }}>{method.desc}</div>
              </div>
            </div>
            <div style={{ background:"var(--iv)",borderRadius:14,padding:"14px 16px",marginBottom:16,display:"flex",justifyContent:"space-between",alignItems:"center" }}>
              <span style={{ fontSize:"0.78rem",color:"var(--mu)" }}>Amount to pay</span>
              <span style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.3rem",color:"var(--rd)",fontWeight:600 }}>{fmt(amount)}</span>
            </div>
            {!isCash ? (
              <div style={{ marginBottom:16 }}>
                <label style={S.label}>Phone linked to {method.name}</label>
                <input style={S.input} type="tel" placeholder="+998 90 000 00 00" value={phone} onChange={(e) => setPhone(e.target.value)} />
              </div>
            ) : (
              <div style={{ background:"var(--sgl)",borderRadius:12,padding:"12px 14px",marginBottom:16,fontSize:"0.8rem",color:"#2E6050" }}>
                🚕 The driver will collect <strong>{fmt(amount)}</strong> on delivery.
              </div>
            )}
            <button onClick={handlePay} style={{ width:"100%",background:method.color,color:"#fff",padding:14,borderRadius:50,fontSize:"0.9rem",fontWeight:600,cursor:"pointer",marginBottom:10 }}>
              {isCash ? "✅ Confirm Order" : `Pay via ${method.name}`}
            </button>
            <button onClick={onClose} style={{ width:"100%",color:"var(--mu)",fontSize:"0.8rem",padding:8,cursor:"pointer" }}>Cancel</button>
          </div>
        )}
        {step === "processing" && (
          <div style={{ padding:24, textAlign:"center" }}>
            <div style={{ width:60,height:60,borderRadius:"50%",border:`3px solid ${method.color}22`,borderTop:`3px solid ${method.color}`,margin:"0 auto 16px",animation:"spin 1s linear infinite" }} />
            <div style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.3rem",marginBottom:6 }}>Processing…</div>
            <div style={{ fontSize:"0.78rem",color:"var(--mu)" }}>Connecting to {method.name}</div>
          </div>
        )}
        {step === "success" && (
          <div style={{ padding:24, textAlign:"center" }}>
            <div style={{ fontSize:"4rem", marginBottom:12 }}>✅</div>
            <div style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.4rem",color:"#2E6050",marginBottom:6 }}>Payment Confirmed!</div>
            <div style={{ fontSize:"0.8rem",color:"var(--mu)" }}>Track via <strong>@BlossomTashkentBot</strong></div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── PRODUCT MEDIA ──
   Shows the real photo when the product has one — products created from a
   Telegram channel post carry `photo`. Falls back to the emoji on its gradient
   when there is no photo, or when the image fails to load. */
function Media({ p, fontSize, style }) {
  const [failed, setFailed] = useState(false);
  return (
    <div style={{ display:"flex",alignItems:"center",justifyContent:"center",background:p.grad,overflow:"hidden",fontSize,...style }}>
      {p.photo && !failed ? (
        <img src={p.photo} alt={p.name} loading="lazy" onError={() => setFailed(true)}
          style={{ width:"100%",height:"100%",objectFit:"cover",display:"block" }} />
      ) : p.emoji}
    </div>
  );
}

/* ── PRODUCT CARD ── */
function PCard({ p, onView, onAdd, delay = 0 }) {
  const desc = p.desc || "";
  return (
    <div className="fu" style={{ background:"#fff",borderRadius:18,overflow:"hidden",boxShadow:"0 2px 16px var(--sh)",cursor:"pointer",animationDelay:`${delay}s` }} onClick={() => onView(p)}>
      <Media p={p} fontSize="4rem" style={{ height:148 }} />
      <div style={{ padding:"10px 10px 12px" }}>
        <div style={{ fontSize:"0.58rem",fontWeight:700,letterSpacing:"0.1em",textTransform:"uppercase",color:"var(--r)",marginBottom:3 }}>{p.cat}</div>
        <div style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"0.95rem",fontWeight:500,marginBottom:3 }}>{p.name}</div>
        <div style={{ fontSize:"0.68rem",color:"var(--mu)",lineHeight:1.4,marginBottom:8,minHeight:32 }}>{desc.length > 54 ? desc.slice(0,54) + "…" : desc}</div>
        <div style={{ display:"flex",alignItems:"center",justifyContent:"space-between" }}>
          <div style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1rem",fontWeight:600,color:"var(--rd)" }}>{fmt(p.price)}</div>
          <button style={{ width:30,height:30,borderRadius:"50%",background:"var(--rd)",color:"#fff",fontSize:"1.1rem" }} onClick={(e) => { e.stopPropagation(); onAdd(p, 1, false); }}>+</button>
        </div>
      </div>
    </div>
  );
}

/* ── PRODUCT LOADING ──
   Shared by Home and Shop. The `catch` matters: without it a failed request
   never cleared `loading`, so the storefront sat on skeleton placeholders
   forever instead of saying anything. The `alive` flag drops a stale response
   that lands after the shopper already switched category. */
function useProducts(cat) {
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState("");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setErr("");
    api.getProducts({ category: cat })
      .then((data) => {
        if (!alive) return;
        // An error payload would arrive as an object; .filter would then throw.
        setProducts(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch(() => {
        if (!alive) return;
        setErr("Не удалось загрузить товары. Проверьте соединение.");
        setLoading(false);
      });
    return () => { alive = false; };
  }, [cat]);

  return { products, loading, err };
}

function ErrorNote({ children }) {
  return <div style={{ margin:"12px",background:"var(--bl)",borderRadius:12,padding:"12px 14px",fontSize:"0.8rem",color:"var(--rd)" }}>⚠️ {children}</div>;
}

/* ── HOME PAGE ── */
function HomePage({ onNav, onView, onAdd }) {
  const [cat, setCat] = useState("all");
  const { products, loading, err } = useProducts(cat);

  const best = products.filter((p) => p.pop);

  return (
    <div className="fi" style={{ paddingBottom:12 }}>
      <div style={{ margin:12,borderRadius:24,background:"linear-gradient(145deg,#FAE0EA,#F2C0D0 50%,#E8A8BC)",padding:"26px 20px 22px",position:"relative",overflow:"hidden" }}>
        <div className="float" style={{ position:"absolute",top:-10,right:-5,fontSize:"7rem",opacity:0.18 }}>🌸</div>
        <div style={{ display:"inline-flex",alignItems:"center",gap:5,background:"rgba(255,255,255,.65)",padding:"3px 11px",borderRadius:20,fontSize:"0.64rem",fontWeight:600,color:"var(--rd)",marginBottom:10 }}>🚕 Same-day taxi delivery · Tashkent</div>
        <h1 style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"2.1rem",lineHeight:1.08,color:"var(--rd)",fontWeight:500,marginBottom:6 }}>Flowers that<br/>make hearts <em style={{ fontStyle:"italic",color:"var(--r)" }}>bloom</em></h1>
        <p style={{ fontSize:"0.76rem",color:"var(--rd)",opacity:0.72,marginBottom:18 }}>Fresh bouquets delivered anywhere in Tashkent — with love.</p>
        <div style={{ display:"flex",gap:8 }}>
          <button style={S.btnP} onClick={() => onNav("shop")}>Shop Now</button>
          <button style={S.btnS} onClick={() => onNav("shop")}>View All →</button>
        </div>
      </div>

      <div style={{ overflow:"hidden",background:"var(--rd)",padding:"8px 0",marginBottom:4 }}>
        <div style={{ display:"flex",animation:"marquee 18s linear infinite",whiteSpace:"nowrap" }}>
          {["🌹 Roses","💳 Click · Payme · Uzum","💐 Bouquets","🤖 Track via Telegram","✨ Premium","🚕 Same-Day Delivery"].concat(["🌹 Roses","💳 Click · Payme · Uzum","💐 Bouquets","🤖 Track via Telegram","✨ Premium","🚕 Same-Day Delivery"]).map((t, i) => (
            <span key={i} style={{ color:"#fff",fontSize:"0.68rem",fontWeight:600,letterSpacing:"0.08em",textTransform:"uppercase",padding:"0 22px" }}>{t}</span>
          ))}
        </div>
      </div>

      <div style={{ padding:"10px 12px 0", display:"flex", gap:7, overflowX:"auto" }}>
        {CATS.map((c) => (
          <button key={c.id} style={{ flexShrink:0,padding:"6px 13px",borderRadius:50,fontSize:"0.73rem",fontWeight:500,background:cat===c.id?"var(--rd)":"#fff",color:cat===c.id?"#fff":"var(--mu)",border:`1.5px solid ${cat===c.id?"var(--rd)":"rgba(196,115,138,.2)"}` }} onClick={() => setCat(c.id)}>{c.emoji} {c.label}</button>
        ))}
      </div>

      {err && <ErrorNote>{err}</ErrorNote>}

      <div style={{ padding:"14px 12px 6px" }}>
        <div style={{ display:"flex",justifyContent:"space-between",marginBottom:10 }}>
          <div style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.3rem",fontWeight:600 }}>⭐ Bestsellers</div>
          <div style={{ fontSize:"0.72rem",color:"var(--r)",cursor:"pointer" }} onClick={() => onNav("shop")}>See all →</div>
        </div>
        {loading ? (
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>{[1,2,3,4].map((i) => <Skeleton key={i} h={230} />)}</div>
        ) : (
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>{best.slice(0,4).map((p, i) => <PCard key={p.id} p={p} onView={onView} onAdd={onAdd} delay={i*0.06} />)}</div>
        )}
      </div>

      <div style={{ margin:"8px 12px",borderRadius:20,background:"linear-gradient(135deg,#E8F4FF,#D0E8FF)",padding:"16px 18px",display:"flex",alignItems:"center",gap:14,border:"1px solid #B8D8FF" }}>
        <span style={{ fontSize:"2rem" }}>🤖</span>
        <div>
          <div style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1rem",color:"#1A4A8A" }}>Track orders on Telegram</div>
          <div style={{ fontSize:"0.72rem",color:"#3A6A9A" }}>Send <strong>/track BL12345</strong> to <strong>@BlossomTashkentBot</strong></div>
        </div>
      </div>

      {!loading && (
        <div style={{ padding:"8px 12px 6px" }}>
          <div style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.3rem",fontWeight:600,marginBottom:10 }}>🌿 All Flowers</div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>{products.map((p, i) => <PCard key={p.id} p={p} onView={onView} onAdd={onAdd} delay={i*0.04} />)}</div>
        </div>
      )}
    </div>
  );
}

/* ── SHOP PAGE ── */
function ShopPage({ onView, onAdd }) {
  const [cat, setCat] = useState("all");
  const { products, loading, err } = useProducts(cat);

  return (
    <div className="fi" style={{ padding:"14px 12px 12px" }}>
      <h2 style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.8rem",fontWeight:500 }}>Our Flowers</h2>
      <p style={{ fontSize:"0.75rem",color:"var(--mu)",marginBottom:12 }}>Fresh · Same-day delivery · Tashkent</p>
      <div style={{ display:"flex",gap:7,overflowX:"auto",paddingBottom:10 }}>
        {CATS.map((c) => (
          <button key={c.id} style={{ flexShrink:0,padding:"6px 13px",borderRadius:50,fontSize:"0.73rem",fontWeight:500,background:cat===c.id?"var(--rd)":"#fff",color:cat===c.id?"#fff":"var(--mu)",border:`1.5px solid ${cat===c.id?"var(--rd)":"rgba(196,115,138,.2)"}` }} onClick={() => setCat(c.id)}>{c.emoji} {c.label}</button>
        ))}
      </div>
      {err && <ErrorNote>{err}</ErrorNote>}
      {loading ? (
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>{[1,2,3,4,5,6].map((i) => <Skeleton key={i} h={230} />)}</div>
      ) : (
        <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr",gap:10 }}>{products.map((p, i) => <PCard key={p.id} p={p} onView={onView} onAdd={onAdd} delay={i*0.04} />)}</div>
      )}
    </div>
  );
}

/* ── DETAIL PAGE ── */
function DetailPage({ p, onBack, onAddToCart }) {
  const [qty, setQty] = useState(1);
  const [gift, setGift] = useState(false);
  const [fav, setFav] = useState(false);
  const [giftTo, setGiftTo] = useState("");
  const [giftPhone, setGiftPhone] = useState("");
  const [giftMsg, setGiftMsg] = useState("");

  return (
    <div className="fi" style={{ paddingBottom:80 }}>
      <div style={{ height:270,margin:12,borderRadius:24,position:"relative",overflow:"hidden" }}>
        <Media p={p} fontSize="8rem" style={{ position:"absolute",inset:0 }} />
        <button onClick={onBack} style={{ position:"absolute",top:12,left:12,width:38,height:38,borderRadius:"50%",background:"rgba(255,255,255,.82)",fontSize:"0.95rem" }}>←</button>
        {p.pop && <div style={{ position:"absolute",top:12,right:12,background:"rgba(255,255,255,.8)",padding:"3px 10px",borderRadius:20,fontSize:"0.62rem",fontWeight:700,color:"var(--rd)" }}>⭐ Bestseller</div>}
      </div>
      <div style={{ padding:"4px 16px 16px" }}>
        <div style={{ fontSize:"0.62rem",fontWeight:700,letterSpacing:"0.1em",textTransform:"uppercase",color:"var(--r)",marginBottom:4 }}>{p.cat}</div>
        <h2 style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"2rem",fontWeight:500,marginBottom:6 }}>{p.name}</h2>
        <div style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.7rem",fontWeight:600,color:"var(--rd)",marginBottom:10 }}>{fmt(p.price*qty)}</div>
        <p style={{ fontSize:"0.83rem",color:"var(--mu)",lineHeight:1.65,marginBottom:14 }}>{p.desc}</p>

        <div style={{ display:"flex",gap:6,marginBottom:14,flexWrap:"wrap" }}>
          {PAYMENT_METHODS.map((m) => <span key={m.id} style={{ display:"inline-flex",alignItems:"center",gap:4,background:m.bg,border:`1px solid ${m.border}`,borderRadius:50,padding:"3px 9px",fontSize:"0.62rem",fontWeight:600,color:m.color }}>{m.emoji} {m.name}</span>)}
        </div>

        <div style={{ display:"flex",alignItems:"center",gap:12,marginBottom:14 }}>
          <span style={{ fontSize:"0.8rem",color:"var(--mu)" }}>Quantity</span>
          <div style={{ display:"flex",alignItems:"center",background:"var(--iv)",borderRadius:50,padding:5 }}>
            <button onClick={() => setQty((q) => Math.max(1,q-1))} style={{ width:32,height:32,borderRadius:"50%",background:"#fff",color:"var(--rd)" }}>−</button>
            <span style={{ minWidth:28,textAlign:"center",fontWeight:600 }}>{qty}</span>
            <button onClick={() => setQty((q) => q+1)} style={{ width:32,height:32,borderRadius:"50%",background:"#fff",color:"var(--rd)" }}>+</button>
          </div>
        </div>

        <div onClick={() => setGift((g) => !g)} style={{ background:gift?"#FDF0F5":"var(--bl)",borderRadius:12,padding:12,display:"flex",alignItems:"center",gap:10,marginBottom:12,cursor:"pointer",border:`1.5px solid ${gift?"var(--r)":"transparent"}` }}>
          <span style={{ fontSize:"1.3rem" }}>🎁</span>
          <div style={{ flex:1 }}><div style={{ fontWeight:600,fontSize:"0.85rem" }}>Send as a Gift</div><div style={{ fontSize:"0.7rem",color:"var(--mu)" }}>Add recipient info & message</div></div>
          <div style={{ width:22,height:22,borderRadius:5,border:`2px solid ${gift?"var(--rd)":"rgba(196,115,138,.25)"}`,background:gift?"var(--rd)":"transparent",color:"#fff",display:"flex",alignItems:"center",justifyContent:"center",fontSize:"0.8rem" }}>{gift?"✓":""}</div>
        </div>

        {gift && (
          <div className="fi" style={{ background:"var(--iv)",borderRadius:12,padding:12,display:"flex",flexDirection:"column",gap:10,marginBottom:12 }}>
            <div><label style={S.label}>Recipient Name</label><input style={S.input} value={giftTo} onChange={(e) => setGiftTo(e.target.value)} placeholder="e.g. Malika" /></div>
            <div><label style={S.label}>Recipient Phone</label><input style={S.input} value={giftPhone} onChange={(e) => setGiftPhone(e.target.value)} placeholder="+998 90 000 00 00" /></div>
            <div><label style={S.label}>Your Message 💌</label><textarea style={{ ...S.input, minHeight:70 }} value={giftMsg} onChange={(e) => setGiftMsg(e.target.value)} placeholder="Write something from the heart…" /></div>
          </div>
        )}
      </div>
      <div style={{ position:"sticky",bottom:0,background:"rgba(255,249,246,.97)",padding:"10px 14px",display:"flex",gap:9,borderTop:"1px solid rgba(196,115,138,.1)" }}>
        <button onClick={() => setFav((f) => !f)} style={{ width:44,height:44,borderRadius:"50%",background:fav?"var(--bl)":"var(--iv)",fontSize:"1.1rem" }}>{fav?"❤️":"🤍"}</button>
        <button onClick={() => onAddToCart({ ...p, qty, gift, giftTo, giftPhone, giftMsg })} style={{ flex:1,background:"var(--rd)",color:"#fff",padding:12,borderRadius:50,fontWeight:600 }}>🛒 Add to Cart · {fmt(p.price*qty)}</button>
      </div>
    </div>
  );
}

/* ── CART PAGE ── */
function CartPage({ cart, onUpdate, onRemove, onNav }) {
  const sub = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const del = 35000;
  if (!cart.length) return (
    <div className="fi" style={{ display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",minHeight:"65vh",gap:12,padding:"2rem",textAlign:"center" }}>
      <div className="float" style={{ fontSize:"5rem",opacity:0.35 }}>🛒</div>
      <h3 style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.5rem" }}>Your cart is empty</h3>
      <button style={{ ...S.btnP, marginTop:8 }} onClick={() => onNav("shop")}>Browse Flowers</button>
    </div>
  );
  return (
    <div className="fi" style={{ paddingBottom:16 }}>
      <div style={{ padding:"14px 14px 6px" }}><h2 style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.7rem" }}>Your Cart 🌸</h2></div>
      {cart.map((item) => (
        <div key={item.id} className="fu" style={{ background:"#fff",borderRadius:14,padding:10,margin:"0 12px 9px",display:"flex",alignItems:"center",gap:9,boxShadow:"0 2px 12px var(--sh)" }}>
          <Media p={item} fontSize="2.2rem" style={{ width:70,height:70,borderRadius:10,flexShrink:0 }} />
          <div style={{ flex:1 }}>
            <div style={{ fontWeight:500,fontSize:"0.87rem" }}>{item.name}</div>
            {item.gift && <div style={{ fontSize:"0.65rem",color:"var(--r)" }}>🎁 For {item.giftTo||"recipient"}</div>}
            <div style={{ fontFamily:"'Cormorant Garamond',serif",fontWeight:600,color:"var(--rd)" }}>{fmt(item.price*item.qty)}</div>
          </div>
          <div style={{ display:"flex",flexDirection:"column",alignItems:"center",gap:3 }}>
            <button onClick={() => onUpdate(item.id, item.qty+1)} style={{ width:26,height:26,borderRadius:"50%",background:"var(--iv)",color:"var(--rd)",fontWeight:600 }}>+</button>
            <span style={{ fontWeight:600,fontSize:"0.82rem" }}>{item.qty}</span>
            <button onClick={() => item.qty>1?onUpdate(item.id,item.qty-1):onRemove(item.id)} style={{ width:26,height:26,borderRadius:"50%",background:"var(--iv)",color:"var(--rd)",fontWeight:600 }}>−</button>
          </div>
          <button onClick={() => onRemove(item.id)} style={{ color:"var(--lt)" }}>✕</button>
        </div>
      ))}
      <div style={{ background:"#fff",borderRadius:16,padding:14,margin:"0 12px 14px",boxShadow:"0 2px 12px var(--sh)" }}>
        <div style={{ display:"flex",justifyContent:"space-between",fontSize:"0.8rem",color:"var(--mu)",padding:"4px 0" }}><span>Subtotal</span><span>{fmt(sub)}</span></div>
        <div style={{ display:"flex",justifyContent:"space-between",fontSize:"0.8rem",color:"var(--mu)",padding:"4px 0" }}><span>🚕 Taxi Delivery</span><span>{fmt(del)}</span></div>
        <div style={{ display:"flex",justifyContent:"space-between",borderTop:"1px dashed rgba(196,115,138,.2)",marginTop:6,paddingTop:10,fontWeight:600 }}><span>Total</span><span style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.2rem",color:"var(--rd)" }}>{fmt(sub+del)}</span></div>
      </div>
      <div style={{ padding:"0 12px" }}><button style={{ ...S.btnP,width:"100%",padding:13 }} onClick={() => onNav("checkout")}>Proceed to Checkout →</button></div>
    </div>
  );
}

/* ── CHECKOUT PAGE ── */
function CheckoutPage({ cart, onPlace }) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [addr, setAddr] = useState("");
  const [time, setTime] = useState("asap");
  const [selPay, setSelPay] = useState(null);
  const [error, setError] = useState("");
  const sub = cart.reduce((s, i) => s + i.price * i.qty, 0) + 35000;
  const hasGift = cart.some((i) => i.gift);
  const times = [{ id:"asap", e:"⚡", l:"ASAP\n1–2 hrs" }, { id:"today", e:"🕐", l:"Today\n3–4 hrs" }, { id:"tomorrow", e:"🌅", l:"Tomorrow\nMorning" }];

  const handlePayClick = (method) => {
    if (!name.trim() || !phone.trim() || !addr.trim()) { setError("Please fill in your name, phone and address first."); return; }
    setError(""); setSelPay(method);
  };

  const handleSuccess = async () => {
    const payload = {
      customer_name: name, customer_phone: phone, delivery_address: addr,
      delivery_time: time, payment_method: selPay.id, is_gift: hasGift,
      gift_recipient_name: cart.find((i) => i.gift)?.giftTo || "",
      gift_message: cart.find((i) => i.gift)?.giftMsg || "",
      subtotal: cart.reduce((s, i) => s + i.price * i.qty, 0),
      delivery_fee: 35000,
      items: cart.map((i) => ({ product_id: i.id, quantity: i.qty })),
    };
    try {
      const order = await api.createOrder(payload);
      setSelPay(null);
      onPlace(order);
    } catch {
      setError("Order failed — please try again.");
      setSelPay(null);
    }
  };

  return (
    <>
      <div className="fi" style={{ paddingBottom:16 }}>
        <div style={{ padding:"14px 14px 8px" }}><h2 style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"1.7rem" }}>Checkout 📦</h2></div>

        <div style={{ padding:"0 12px",marginBottom:12 }}>
          <div style={{ fontWeight:600,fontSize:"0.92rem",marginBottom:8 }}>👤 Your Details</div>
          <div style={{ background:"#fff",borderRadius:12,padding:12,boxShadow:"0 2px 12px var(--sh)",display:"flex",flexDirection:"column",gap:10 }}>
            <div><label style={S.label}>Full Name</label><input style={S.input} value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" /></div>
            <div><label style={S.label}>Phone Number</label><input style={S.input} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+998 90 000 00 00" /></div>
          </div>
        </div>

        <div style={{ padding:"0 12px",marginBottom:12 }}>
          <div style={{ fontWeight:600,fontSize:"0.92rem",marginBottom:8 }}>🚕 Delivery Address</div>
          <div style={{ background:"#fff",borderRadius:12,padding:12,boxShadow:"0 2px 12px var(--sh)",display:"flex",flexDirection:"column",gap:10 }}>
            <div><label style={S.label}>Street Address, Tashkent</label><input style={S.input} value={addr} onChange={(e) => setAddr(e.target.value)} placeholder="e.g. Chilonzor, 12A" /></div>
            <div style={{ background:"var(--iv)",borderRadius:8,padding:"8px 10px",fontSize:"0.72rem",color:"var(--mu)" }}>🚕 Delivery via taxi. Driver will call before arrival.</div>
          </div>
        </div>

        <div style={{ padding:"0 12px",marginBottom:12 }}>
          <div style={{ fontWeight:600,fontSize:"0.92rem",marginBottom:8 }}>⏰ Delivery Time</div>
          <div style={{ display:"grid",gridTemplateColumns:"1fr 1fr 1fr",gap:7 }}>
            {times.map((t) => (
              <div key={t.id} onClick={() => setTime(t.id)} style={{ padding:"9px 6px",borderRadius:10,border:`1.5px solid ${time===t.id?"var(--rd)":"rgba(196,115,138,.18)"}`,textAlign:"center",cursor:"pointer",background:time===t.id?"var(--bl)":"#fff" }}>
                <div>{t.e}</div><div style={{ fontSize:"0.6rem",whiteSpace:"pre-line",color:time===t.id?"var(--rd)":"var(--mu)" }}>{t.l}</div>
              </div>
            ))}
          </div>
        </div>

        {error && <div style={{ margin:"0 12px 10px",background:"#FDE8EF",borderRadius:10,padding:"10px 14px",fontSize:"0.8rem",color:"var(--rd)" }}>⚠️ {error}</div>}

        <div style={{ padding:"0 12px 20px" }}>
          <div style={{ fontWeight:600,fontSize:"0.92rem",marginBottom:4 }}>💳 Choose Payment</div>
          {PAYMENT_METHODS.map((m) => (
            <button key={m.id} onClick={() => handlePayClick(m)} style={{ width:"100%",display:"flex",alignItems:"center",gap:12,background:"#fff",border:`1.5px solid ${m.border}`,borderRadius:14,padding:"13px 14px",marginBottom:9 }}>
              <div style={{ width:46,height:46,borderRadius:12,background:m.bg,display:"flex",alignItems:"center",justifyContent:"center",fontSize:"1.4rem" }}>{m.emoji}</div>
              <div style={{ flex:1,textAlign:"left" }}><div style={{ fontWeight:600,color:m.color,fontSize:"0.88rem" }}>{m.name}</div><div style={{ fontSize:"0.7rem",color:"var(--mu)" }}>{m.desc}</div></div>
              <div style={{ color:"var(--lt)" }}>→</div>
            </button>
          ))}
        </div>
      </div>
      {selPay && <PaymentModal method={selPay} amount={sub} onClose={() => setSelPay(null)} onSuccess={handleSuccess} />}
    </>
  );
}

/* ── CONFIRM PAGE ── */
function ConfirmPage({ order, onNav }) {
  const dl = { asap:"Within 1–2 hours", today:"Today, 3–4 hours", tomorrow:"Tomorrow morning" };
  const pm = PAYMENT_METHODS.find((m) => m.id === order.payment_method) || PAYMENT_METHODS[3];
  return (
    <div className="fi" style={{ display:"flex",flexDirection:"column",alignItems:"center",padding:"28px 18px",textAlign:"center" }}>
      <span style={{ fontSize:"5.5rem",marginBottom:14 }}>🌸</span>
      <h2 style={{ fontFamily:"'Cormorant Garamond',serif",fontSize:"2rem",marginBottom:8 }}>Order Placed!</h2>
      <p style={{ fontSize:"0.83rem",color:"var(--mu)",marginBottom:20 }}>Our driver will contact you shortly.</p>
      <div style={{ background:"linear-gradient(135deg,#E8F4FF,#D0E8FF)",borderRadius:16,padding:14,width:"100%",marginBottom:14,textAlign:"left" }}>
        <div style={{ fontWeight:600,color:"#1A4A8A",marginBottom:4 }}>🤖 Track on Telegram</div>
        <div style={{ fontSize:"0.78rem",color:"#3A6AAA" }}>Send: <strong>/track {order.order_number}</strong> to <strong>@BlossomTashkentBot</strong></div>
      </div>
      <div style={{ background:"#fff",borderRadius:18,padding:16,width:"100%",boxShadow:"0 4px 24px var(--sh)",marginBottom:14 }}>
        {[["Order #",order.order_number],["Name",order.customer_name],["Phone",order.customer_phone],["Delivery",dl[order.delivery_time]],["Payment",`${pm.emoji} ${pm.name}`],["Total",fmt(order.total)]].map(([k,v]) => (
          <div key={k} style={{ display:"flex",justifyContent:"space-between",fontSize:"0.78rem",padding:"5px 0",borderBottom:"1px dashed rgba(196,115,138,.12)",color:"var(--mu)" }}><span>{k}</span><span style={{ color:"var(--tx)",fontWeight:500 }}>{v}</span></div>
        ))}
      </div>
      <button style={{ ...S.btnP,width:"100%",marginBottom:8,padding:13 }} onClick={() => onNav("home")}>Back to Home 🏠</button>
      <button style={{ ...S.btnS,width:"100%",padding:13 }} onClick={() => onNav("shop")}>Continue Shopping</button>
    </div>
  );
}

/* ── APP ROOT ── */
export default function App() {
  const [view, setView] = useState("home");
  const [prev, setPrev] = useState("home");
  const [cart, setCart] = useState([]);
  const [detail, setDetail] = useState(null);
  const [order, setOrder] = useState(null);
  const [toast, setToast] = useState(null);
  const scrollRef = useRef(null);

  const go = (v) => { setPrev(view); setView(v); setTimeout(() => scrollRef.current?.scrollTo(0,0), 0); };
  const cartCount = cart.reduce((s, i) => s + i.qty, 0);

  const addToCart = (p, qty=1, gift=false, giftTo="", giftPhone="", giftMsg="") => {
    const item = { ...p, qty, gift, giftTo, giftPhone, giftMsg };
    setCart((prev) => { const idx = prev.findIndex((i) => i.id === p.id); if (idx>=0) { const n=[...prev]; n[idx]=item; return n; } return [...prev, item]; });
    setToast(`🌸 ${p.name} added to cart`);
  };

  const hideNav = ["detail", "checkout", "confirm"].includes(view);
  const tabs = [{ id:"home", e:"🏠", l:"Home" }, { id:"shop", e:"🌸", l:"Shop" }, { id:"cart", e:"🛒", l:"Cart" }];

  const renderPage = () => {
    if (view === "home") return <HomePage onNav={go} onView={(p) => { setDetail(p); go("detail"); }} onAdd={addToCart} />;
    if (view === "shop") return <ShopPage onView={(p) => { setDetail(p); go("detail"); }} onAdd={addToCart} />;
    if (view === "detail" && detail) return <DetailPage p={detail} onBack={() => go(prev||"shop")} onAddToCart={(p) => { addToCart(p,p.qty,p.gift,p.giftTo,p.giftPhone,p.giftMsg); go("cart"); }} />;
    if (view === "cart") return <CartPage cart={cart} onUpdate={(id,qty) => setCart((p) => p.map((i) => i.id===id?{...i,qty}:i))} onRemove={(id) => setCart((p) => p.filter((i) => i.id!==id))} onNav={go} />;
    if (view === "checkout") return <CheckoutPage cart={cart} onPlace={(ord) => { setOrder(ord); setCart([]); go("confirm"); }} />;
    if (view === "confirm" && order) return <ConfirmPage order={order} onNav={go} />;
    return <HomePage onNav={go} onView={(p) => { setDetail(p); go("detail"); }} onAdd={addToCart} />;
  };

  return (
    <>
      <style>{STYLES}</style>
      <div style={S.shell}>
        <div style={S.topbar}>
          <div style={S.logo} onClick={() => go("home")}>Blossom<div style={S.logoSub}>Tashkent · Est. 2020</div></div>
          <button style={S.iconBtn} onClick={() => go("cart")}>🛒{cartCount>0 && <div style={S.badge}>{cartCount}</div>}</button>
        </div>
        <div ref={scrollRef} style={S.scroll}>{renderPage()}</div>
        {!hideNav && (
          <div style={S.bnav}>
            {tabs.map((t) => (
              <div key={t.id} style={{ ...S.bnavTab, color: view===t.id?"var(--rd)":"var(--lt)" }} onClick={() => go(t.id)}>
                <span style={{ fontSize:"1.15rem" }}>{t.e}</span>{t.l}
              </div>
            ))}
          </div>
        )}
        {toast && <Toast msg={toast} onDone={() => setToast(null)} />}
      </div>
    </>
  );
}
