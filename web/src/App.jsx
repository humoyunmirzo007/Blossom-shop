import { useState, useEffect, useMemo } from "react";
import { useLang, useT, useMoney, LANGS } from "./i18n.jsx";
import { C, GLOBAL_CSS, useIsMobile } from "./theme.js";
import {
  getProducts, createOrder, CATEGORIES, SHOP,
  deliveryFee, isValidPhone, FREE_DELIVERY_FROM,
} from "./api.js";

/* ── Маленький роутер на History API ──
   Настоящие адреса, а не состояние в памяти: /catalog, /product/8.
   Это нужно для SEO и чтобы ссылку на букет можно было отправить
   в переписке. vercel.json заворачивает все пути на index.html. */
function usePath() {
  const [path, setPath] = useState(() => window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const go = (to) => {
    if (to === window.location.pathname) return;
    window.history.pushState({}, "", to);
    setPath(to);
    window.scrollTo({ top: 0, behavior: "instant" });
  };
  return [path, go];
}

/* ── Фото товара с откатом на эмодзи ── */
function Media({ p, className = "", big = false }) {
  const [failed, setFailed] = useState(false);
  const showPhoto = p.photo && !failed;
  return (
    <div className={`card-media ${className}`} style={{ background: p.grad || C.blush }}>
      {showPhoto ? (
        <img className="card-img" src={p.photo} alt={p.name} loading="lazy"
          onError={() => setFailed(true)} />
      ) : (
        <div style={{
          position:"absolute", inset:0, display:"flex",
          alignItems:"center", justifyContent:"center",
          fontSize: big ? "clamp(5rem,14vw,9rem)" : "clamp(2.5rem,7vw,4rem)",
        }}>{p.emoji || "🌸"}</div>
      )}
    </div>
  );
}

/* ── Карточка товара ── */
function Card({ p, onOpen }) {
  const t = useT();
  const money = useMoney();
  const low = p.stock > 0 && p.stock <= 3;
  return (
    <article className="card fade-up">
      {/* position:relative — иначе значок «хит» позиционируется не от карточки,
          а от ближайшего позиционированного предка выше по дереву. */}
      <a href={`/product/${p.id}`} onClick={(e) => { e.preventDefault(); onOpen(p); }}
        style={{ display:"block", position:"relative" }} aria-label={p.name}>
        <Media p={p} />
        {p.pop && (
          <span style={{
            position:"absolute", top:12, left:12, zIndex:2,
            background:"rgba(255,255,255,.92)", color:C.roseDark,
            padding:"4px 11px", borderRadius:100, fontSize:"0.68rem", fontWeight:700,
          }}>⭐ {t.product.bestseller}</span>
        )}
      </a>
      <div style={{ padding:"14px 14px 16px", display:"flex", flexDirection:"column", gap:6, flex:1 }}>
        <h3 style={{ fontSize:"1.1rem" }}>{p.name}</h3>
        <p style={{ fontSize:"0.82rem", color:C.muted, lineHeight:1.45, flex:1 }}>
          {(p.desc || "").slice(0, 62)}{(p.desc || "").length > 62 ? "…" : ""}
        </p>
        {low && (
          <span style={{ fontSize:"0.75rem", color:C.gold, fontWeight:600 }}>
            {t.product.lastLeft}: {p.stock}
          </span>
        )}
        <div className="between" style={{ marginTop:4 }}>
          <span style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:"1.4rem",
            fontWeight:600, color:C.roseDark }}>{money(p.price)}</span>
          <button className="btn btn-primary" style={{ padding:"9px 16px", fontSize:"0.82rem" }}
            onClick={() => onOpen(p)}>{t.product.order}</button>
        </div>
      </div>
    </article>
  );
}

function CardSkeleton() {
  return (
    <div className="card">
      <div className="card-media skeleton" />
      <div style={{ padding:16, display:"flex", flexDirection:"column", gap:10 }}>
        <div className="skeleton" style={{ height:18, borderRadius:5, width:"70%" }} />
        <div className="skeleton" style={{ height:13, borderRadius:5 }} />
        <div className="skeleton" style={{ height:26, borderRadius:6, width:"45%" }} />
      </div>
    </div>
  );
}

/* ── Шапка ── */
function Header({ go, path }) {
  const t = useT();
  const { lang, setLang } = useLang();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [path]);

  const links = [
    { to:"/",         label:t.nav.home },
    { to:"/catalog",  label:t.nav.catalog },
    { to:"/delivery", label:t.nav.delivery },
  ];

  const nav = (
    <>
      {links.map((l) => (
        <a key={l.to} href={l.to}
          onClick={(e) => { e.preventDefault(); go(l.to); }}
          style={{
            fontSize:"0.92rem", fontWeight: path === l.to ? 600 : 400,
            color: path === l.to ? C.roseDark : C.text,
            padding: isMobile ? "12px 0" : 0,
            borderBottom: isMobile ? `1px solid ${C.line}` : "none",
          }}>{l.label}</a>
      ))}
    </>
  );

  return (
    <header style={{
      position:"sticky", top:0, zIndex:100,
      background:"rgba(255,249,246,.92)", backdropFilter:"blur(14px)",
      borderBottom:`1px solid ${C.line}`,
    }}>
      <div className="wrap between" style={{ height:68 }}>
        <a href="/" onClick={(e) => { e.preventDefault(); go("/"); }}>
          <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:"1.7rem",
            fontStyle:"italic", fontWeight:600, color:C.roseDark, lineHeight:1 }}>
            Blossom
          </div>
          <div style={{ fontSize:"0.55rem", letterSpacing:"0.18em", textTransform:"uppercase",
            color:C.muted, marginTop:2 }}>{SHOP.city}</div>
        </a>

        {!isMobile && (
          <nav style={{ display:"flex", gap:28, alignItems:"center" }}>{nav}</nav>
        )}

        <div className="row" style={{ gap:10 }}>
          <div style={{ display:"flex", background:C.ivory, borderRadius:100, padding:3 }}>
            {LANGS.map((l) => (
              <button key={l.id} onClick={() => setLang(l.id)}
                aria-pressed={lang === l.id}
                style={{
                  padding:"5px 11px", borderRadius:100, fontSize:"0.75rem", fontWeight:600,
                  background: lang === l.id ? C.roseDark : "transparent",
                  color: lang === l.id ? "#fff" : C.muted,
                }}>{l.label}</button>
            ))}
          </div>

          {!isMobile && (
            <a className="btn btn-ghost" href={`tel:${SHOP.phoneHref}`}
              style={{ padding:"9px 16px", fontSize:"0.82rem" }}>
              {SHOP.phone}
            </a>
          )}

          {isMobile && (
            <button onClick={() => setOpen((v) => !v)}
              aria-label={t.common.menu} aria-expanded={open}
              style={{ fontSize:"1.4rem", width:40, height:40 }}>
              {open ? "✕" : "☰"}
            </button>
          )}
        </div>
      </div>

      {open && isMobile && (
        <div className="wrap fade-in" style={{ paddingBottom:18, display:"flex", flexDirection:"column" }}>
          {nav}
          <a className="btn btn-primary" href={`tel:${SHOP.phoneHref}`} style={{ marginTop:14 }}>
            {SHOP.phone}
          </a>
        </div>
      )}
    </header>
  );
}

/* ── Первый экран ── */
function Hero({ go }) {
  const t = useT();
  return (
    <section style={{ background:`linear-gradient(160deg,${C.blush},${C.cream} 65%)` }}>
      <div className="wrap" style={{
        display:"grid", gap:36, alignItems:"center",
        gridTemplateColumns:"1fr", padding:"clamp(40px,7vw,88px) 20px",
      }}>
        <div className="fade-up" style={{ maxWidth:620 }}>
          <span className="eyebrow">🚕 {t.hero.badge}</span>
          <h1 className="h1" style={{ margin:"14px 0 18px", color:C.roseDark }}>
            {t.hero.title}<br />
            <em style={{ color:C.rose, fontStyle:"italic" }}>{t.hero.titleAccent}</em>
          </h1>
          <p className="lead" style={{ marginBottom:28, maxWidth:480 }}>{t.hero.text}</p>
          <div className="row" style={{ flexWrap:"wrap" }}>
            <button className="btn btn-primary" onClick={() => go("/catalog")}>
              {t.hero.cta}
            </button>
            <button className="btn btn-ghost" onClick={() => go("/delivery")}>
              {t.hero.ctaSecondary}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ── Блок доверия ── */
function Trust() {
  const t = useT();
  const items = [
    { icon:"🌿", title:t.trust.fresh, text:t.trust.freshText },
    { icon:"📸", title:t.trust.photo, text:t.trust.photoText },
    { icon:"🚕", title:t.trust.fast,  text:t.trust.fastText },
    { icon:"🤫", title:t.trust.anon,  text:t.trust.anonText },
  ];
  return (
    <section className="wrap" style={{ padding:"clamp(32px,5vw,56px) 20px" }}>
      <div className="grid" style={{ gridTemplateColumns:"repeat(auto-fit,minmax(210px,1fr))" }}>
        {items.map((i) => (
          <div key={i.title} style={{
            background:"#fff", borderRadius:14, padding:"20px 18px",
            border:`1px solid ${C.line}`,
          }}>
            <div style={{ fontSize:"1.7rem", marginBottom:8 }}>{i.icon}</div>
            <div style={{ fontWeight:600, marginBottom:4 }}>{i.title}</div>
            <div style={{ fontSize:"0.83rem", color:C.muted, lineHeight:1.5 }}>{i.text}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── Каталог ── */
function Catalog({ products, loading, err, onOpen, compact = false }) {
  const t = useT();
  const { lang } = useLang();
  const [cat, setCat] = useState("all");
  const [sort, setSort] = useState("pop");

  const shown = useMemo(() => {
    let list = cat === "all" ? products : products.filter((p) => p.cat === cat);
    if (compact) list = list.filter((p) => p.pop);
    const by = {
      pop:  (a, b) => (b.pop === true) - (a.pop === true) || a.price - b.price,
      cheap:(a, b) => a.price - b.price,
      exp:  (a, b) => b.price - a.price,
    }[sort];
    return [...list].sort(by).slice(0, compact ? 8 : undefined);
  }, [products, cat, sort, compact]);

  return (
    <section className="wrap" style={{ padding:"clamp(28px,4vw,52px) 20px" }}>
      <div className="between" style={{ flexWrap:"wrap", marginBottom:22 }}>
        <div>
          <h2 className="h2">{compact ? t.catalog.sortPopular : t.catalog.title}</h2>
          {!compact && <p className="lead">{t.catalog.subtitle}</p>}
        </div>
        {!compact && !loading && (
          <span style={{ fontSize:"0.85rem", color:C.muted }}>
            {t.catalog.found}: {shown.length} {t.catalog.goods}
          </span>
        )}
      </div>

      {!compact && (
        <div className="between" style={{ flexWrap:"wrap", gap:14, marginBottom:24 }}>
          <div className="row" style={{ flexWrap:"wrap", gap:8 }}>
            {CATEGORIES.map((c) => (
              <button key={c.id} onClick={() => setCat(c.id)}
                style={{
                  padding:"8px 15px", borderRadius:100, fontSize:"0.85rem", fontWeight:500,
                  background: cat === c.id ? C.roseDark : "#fff",
                  color: cat === c.id ? "#fff" : C.muted,
                  border:`1.5px solid ${cat === c.id ? C.roseDark : C.line}`,
                }}>{c.emoji} {c[lang]}</button>
            ))}
          </div>
          <select className="input" value={sort} onChange={(e) => setSort(e.target.value)}
            aria-label={t.catalog.sortBy} style={{ width:"auto", minWidth:170, padding:"9px 12px" }}>
            <option value="pop">{t.catalog.sortPopular}</option>
            <option value="cheap">{t.catalog.sortCheap}</option>
            <option value="exp">{t.catalog.sortExpensive}</option>
          </select>
        </div>
      )}

      {err ? (
        <p style={{ color:C.roseDark, background:C.blush, padding:"16px 18px", borderRadius:12 }}>
          ⚠️ {t.catalog.error}
        </p>
      ) : loading ? (
        <div className="grid cards">
          {Array.from({ length: 8 }, (_, i) => <CardSkeleton key={i} />)}
        </div>
      ) : shown.length === 0 ? (
        <p style={{ color:C.muted, padding:"32px 0" }}>{t.catalog.empty}</p>
      ) : (
        <div className="grid cards">
          {shown.map((p) => <Card key={p.id} p={p} onOpen={onOpen} />)}
        </div>
      )}
    </section>
  );
}

/* ── Страница товара ── */
function ProductPage({ p, go, onOrder }) {
  const t = useT();
  const money = useMoney();
  if (!p) return null;
  return (
    <section className="wrap" style={{ padding:"28px 20px clamp(40px,6vw,72px)" }}>
      <button onClick={() => go("/catalog")}
        style={{ color:C.muted, fontSize:"0.88rem", marginBottom:20 }}>
        ← {t.product.back}
      </button>

      <div className="grid" style={{ gridTemplateColumns:"1fr", gap:32 }}>
        <div style={{ borderRadius:20, overflow:"hidden", position:"relative", maxWidth:560 }}>
          <Media p={p} big />
        </div>

        <div style={{ maxWidth:560 }}>
          {p.pop && <span className="eyebrow">⭐ {t.product.bestseller}</span>}
          <h1 className="h2" style={{ margin:"8px 0 12px" }}>{p.name}</h1>
          <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:"2.2rem",
            fontWeight:600, color:C.roseDark, marginBottom:16 }}>{money(p.price)}</div>

          <p style={{ color:C.muted, marginBottom:20, lineHeight:1.7 }}>
            {p.desc || t.product.noDescription}
          </p>

          <div style={{ marginBottom:24, fontSize:"0.88rem" }}>
            {p.stock > 0 ? (
              <span style={{ color:C.sage, fontWeight:600 }}>
                ✓ {t.product.inStock}{p.stock <= 3 ? ` — ${t.product.lastLeft} ${p.stock}` : ""}
              </span>
            ) : (
              <span style={{ color:C.light }}>{t.product.outOfStock}</span>
            )}
          </div>

          <button className="btn btn-primary btn-block" disabled={p.stock <= 0}
            onClick={() => onOrder(p)}>
            {t.product.orderNow}
          </button>
        </div>
      </div>
    </section>
  );
}

/* ── Форма заявки ── */
function OrderPage({ p, go, onDone }) {
  const t = useT();
  const money = useMoney();
  const [f, setF] = useState({
    name:"", phone:"", address:"", when:"asap",
    isGift:false, recipientName:"", recipientPhone:"", card:"", comment:"",
  });
  const [err, setErr] = useState("");
  const [sending, setSending] = useState(false);

  if (!p) return null;
  const fee = deliveryFee(p.price);
  const set = (k) => (e) =>
    setF((s) => ({ ...s, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const submit = async (e) => {
    e.preventDefault();
    if (!f.name.trim() || !f.phone.trim() || !f.address.trim()) return setErr(t.order.required);
    if (!isValidPhone(f.phone)) return setErr(t.order.badPhone);
    setErr(""); setSending(true);
    try {
      const order = await createOrder({
        customer_name: f.name,
        customer_phone: f.phone,
        delivery_address: f.address,
        delivery_time: f.when,
        payment_method: "cash",
        is_gift: f.isGift,
        gift_recipient_name: f.recipientName,
        gift_recipient_phone: f.recipientPhone,
        gift_message: [f.card, f.comment].filter(Boolean).join("\n"),
        items: [{ product_id: p.id, quantity: 1 }],
      });
      onDone(order);
    } catch {
      setErr(t.order.failed);
      setSending(false);
    }
  };

  return (
    <section className="wrap" style={{ padding:"28px 20px clamp(40px,6vw,72px)", maxWidth:900 }}>
      <h1 className="h2" style={{ marginBottom:6 }}>{t.order.title}</h1>
      <p className="lead" style={{ marginBottom:26 }}>{t.order.subtitle}</p>

      <div className="grid" style={{ gridTemplateColumns:"1fr", gap:26 }}>
        {/* Что заказывают */}
        <div style={{ background:"#fff", border:`1px solid ${C.line}`, borderRadius:14,
          padding:16, display:"flex", gap:14, alignItems:"center" }}>
          <div style={{ width:78, flexShrink:0, borderRadius:10, overflow:"hidden" }}>
            <Media p={p} />
          </div>
          <div style={{ flex:1 }}>
            <div style={{ fontWeight:600, marginBottom:6 }}>{p.name}</div>
            <div style={{ fontSize:"0.85rem", color:C.muted }}>
              {t.order.delivery}: {fee === 0
                ? <strong style={{ color:C.sage }}>{t.order.deliveryFree}</strong>
                : money(fee)}
            </div>
            <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:"1.5rem",
              fontWeight:600, color:C.roseDark, marginTop:4 }}>
              {t.order.total}: {money(p.price + fee)}
            </div>
          </div>
        </div>

        <form onSubmit={submit} style={{ display:"flex", flexDirection:"column", gap:16 }}>
          <div className="grid" style={{ gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))" }}>
            <label className="field">
              <span className="label">{t.order.yourName} *</span>
              <input className="input" value={f.name} onChange={set("name")} required />
            </label>
            <label className="field">
              <span className="label">{t.order.yourPhone} *</span>
              <input className="input" type="tel" inputMode="tel" placeholder="+998 90 000 00 00"
                value={f.phone} onChange={set("phone")} required />
            </label>
          </div>

          <label className="field">
            <span className="label">{t.order.address} *</span>
            <input className="input" placeholder={t.order.addressHint}
              value={f.address} onChange={set("address")} required />
          </label>

          <div className="field">
            <span className="label">{t.order.date}</span>
            <div className="row" style={{ flexWrap:"wrap", gap:8 }}>
              {[["asap", t.order.asap], ["today", t.order.today], ["tomorrow", t.order.tomorrow]].map(
                ([id, label]) => (
                  <button type="button" key={id} onClick={() => setF((s) => ({ ...s, when:id }))}
                    style={{
                      padding:"9px 16px", borderRadius:100, fontSize:"0.85rem",
                      background: f.when === id ? C.blush : "#fff",
                      color: f.when === id ? C.roseDark : C.muted,
                      border:`1.5px solid ${f.when === id ? C.rose : C.line}`,
                      fontWeight: f.when === id ? 600 : 400,
                    }}>{label}</button>
                )
              )}
            </div>
          </div>

          <label className="row" style={{ cursor:"pointer", gap:10 }}>
            <input type="checkbox" checked={f.isGift} onChange={set("isGift")}
              style={{ width:18, height:18, accentColor:C.roseDark }} />
            <span style={{ fontSize:"0.92rem" }}>🎁 {t.order.isGift}</span>
          </label>

          {f.isGift && (
            <div className="grid fade-in"
              style={{ gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",
                background:C.ivory, padding:16, borderRadius:12 }}>
              <label className="field">
                <span className="label">{t.order.recipientName}</span>
                <input className="input" value={f.recipientName} onChange={set("recipientName")} />
              </label>
              <label className="field">
                <span className="label">{t.order.recipientPhone}</span>
                <input className="input" type="tel" placeholder="+998 90 000 00 00"
                  value={f.recipientPhone} onChange={set("recipientPhone")} />
              </label>
            </div>
          )}

          <label className="field">
            <span className="label">{t.order.card}</span>
            <textarea className="input" placeholder={t.order.cardHint}
              value={f.card} onChange={set("card")} />
          </label>

          {err && (
            <div style={{ background:C.blush, color:C.roseDark, padding:"12px 16px",
              borderRadius:10, fontSize:"0.88rem" }}>⚠️ {err}</div>
          )}

          <button className="btn btn-primary btn-block" type="submit" disabled={sending}>
            {sending ? t.order.submitting : t.order.submit}
          </button>
        </form>
      </div>
    </section>
  );
}

/* ── Заявка принята ── */
function SuccessPage({ order, go }) {
  const t = useT();
  return (
    <section className="wrap fade-up" style={{
      padding:"clamp(48px,9vw,110px) 20px", textAlign:"center", maxWidth:620,
    }}>
      <div style={{ fontSize:"4.5rem", marginBottom:16 }}>🌸</div>
      <h1 className="h2" style={{ marginBottom:12 }}>{t.order.successTitle}</h1>
      <p className="lead" style={{ marginBottom:24 }}>{t.order.successText}</p>
      {order?.order_number && (
        <div style={{ display:"inline-block", background:"#fff", border:`1px solid ${C.line}`,
          borderRadius:12, padding:"14px 26px", marginBottom:28 }}>
          <div style={{ fontSize:"0.72rem", color:C.muted, textTransform:"uppercase",
            letterSpacing:"0.1em", marginBottom:4 }}>{t.order.successOrder}</div>
          <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:"1.7rem",
            fontWeight:600, color:C.roseDark }}>{order.order_number}</div>
        </div>
      )}

      {/* Привязка заказа к Telegram. Payload формирует бэкенд (telegram_start):
          номер заказа + последние 4 цифры телефона — без них номер BL#####
          можно было бы просто перебрать и присвоить чужой заказ. */}
      {order?.telegram_start && (
        <div style={{
          background:"#fff", border:`1px solid ${C.line}`, borderRadius:16,
          padding:"22px 20px", marginBottom:28, textAlign:"left",
        }}>
          <div className="between" style={{ gap:12, marginBottom:8, alignItems:"flex-start" }}>
            <div style={{ fontSize:"1.6rem", lineHeight:1 }}>✈️</div>
            <div style={{ flex:1 }}>
              <div style={{ fontWeight:600, marginBottom:4 }}>{t.order.tgTitle}</div>
              <p style={{ fontSize:"0.9rem", color:C.muted, lineHeight:1.55 }}>{t.order.tgText}</p>
            </div>
          </div>
          <a
            className="btn btn-primary btn-block"
            href={`https://t.me/${SHOP.telegram}?start=${encodeURIComponent(order.telegram_start)}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ marginTop:14, textDecoration:"none" }}
          >
            {t.order.tgButton}
          </a>
          <div style={{ fontSize:"0.8rem", color:C.muted, textAlign:"center", marginTop:10 }}>
            {t.order.tgHint}
          </div>
        </div>
      )}

      <div>
        <button className="btn btn-primary" onClick={() => go("/")}>{t.order.backHome}</button>
      </div>
    </section>
  );
}

/* ── Доставка и оплата ── */
function DeliveryPage() {
  const t = useT();
  const money = useMoney();
  const zones = [
    { name:"Юнусабад, Мирзо-Улугбек, Шайхантахур", fee:25000, time:"30–60 мин" },
    { name:"Чиланзар, Учтепа, Яккасарай, Яшнобод", fee:35000, time:"45–75 мин" },
    { name:"Сергели, Бектемир, Кибрай",            fee:50000, time:"60–90 мин" },
  ];
  return (
    <section className="wrap" style={{ padding:"36px 20px clamp(40px,6vw,72px)", maxWidth:900 }}>
      <h1 className="h2" style={{ marginBottom:28 }}>{t.delivery.title}</h1>

      <h2 className="h3" style={{ marginBottom:14 }}>{t.delivery.zonesTitle}</h2>
      <div style={{ display:"flex", flexDirection:"column", gap:10, marginBottom:36 }}>
        {zones.map((z) => (
          <div key={z.name} className="between" style={{
            background:"#fff", border:`1px solid ${C.line}`, borderRadius:12,
            padding:"14px 16px", flexWrap:"wrap",
          }}>
            <span style={{ fontSize:"0.92rem" }}>{z.name}</span>
            <span className="row" style={{ gap:14 }}>
              <span style={{ fontSize:"0.82rem", color:C.muted }}>⏱ {z.time}</span>
              <strong style={{ color:C.roseDark }}>{money(z.fee)}</strong>
            </span>
          </div>
        ))}
      </div>
      <p style={{ color:C.muted, fontSize:"0.9rem", marginBottom:36 }}>
        🎁 {t.order.deliveryFree.toLowerCase()} — {money(FREE_DELIVERY_FROM)}+
      </p>

      <h2 className="h3" style={{ marginBottom:14 }}>{t.delivery.payTitle}</h2>
      <div className="grid" style={{ gridTemplateColumns:"repeat(auto-fit,minmax(240px,1fr))" }}>
        {[
          { icon:"💵", title:t.delivery.cash,     text:t.delivery.cashText },
          { icon:"💳", title:t.delivery.transfer, text:t.delivery.transferText },
        ].map((m) => (
          <div key={m.title} style={{ background:"#fff", border:`1px solid ${C.line}`,
            borderRadius:12, padding:18 }}>
            <div style={{ fontSize:"1.6rem", marginBottom:8 }}>{m.icon}</div>
            <div style={{ fontWeight:600, marginBottom:4 }}>{m.title}</div>
            <div style={{ fontSize:"0.85rem", color:C.muted }}>{m.text}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

/* ── Подвал ── */
function Footer({ go }) {
  const t = useT();
  return (
    <footer style={{ background:C.roseDark, color:"rgba(255,255,255,.85)", marginTop:"auto" }}>
      <div className="wrap grid" style={{
        gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",
        padding:"44px 20px 26px", gap:28,
      }}>
        <div>
          <div style={{ fontFamily:"'Cormorant Garamond',serif", fontSize:"1.7rem",
            fontStyle:"italic", color:"#fff", marginBottom:8 }}>Blossom</div>
          <p style={{ fontSize:"0.86rem", lineHeight:1.6 }}>{t.footer.tagline}</p>
        </div>

        <div>
          <div style={{ fontWeight:600, color:"#fff", marginBottom:10 }}>{t.footer.nav}</div>
          <div style={{ display:"flex", flexDirection:"column", gap:7, fontSize:"0.88rem" }}>
            {[["/", t.nav.home], ["/catalog", t.nav.catalog], ["/delivery", t.nav.delivery]].map(
              ([to, label]) => (
                <a key={to} href={to} onClick={(e) => { e.preventDefault(); go(to); }}>{label}</a>
              )
            )}
          </div>
        </div>

        <div>
          <div style={{ fontWeight:600, color:"#fff", marginBottom:10 }}>{t.footer.contacts}</div>
          <div style={{ display:"flex", flexDirection:"column", gap:7, fontSize:"0.88rem" }}>
            <a href={`tel:${SHOP.phoneHref}`}>{SHOP.phone}</a>
            <a href={`https://t.me/${SHOP.telegram}`} target="_blank" rel="noreferrer">Telegram</a>
            <a href={`https://instagram.com/${SHOP.instagram}`} target="_blank" rel="noreferrer">Instagram</a>
            <span>{t.footer.hours}: {SHOP.hours}</span>
          </div>
        </div>
      </div>
      <div className="wrap" style={{
        borderTop:"1px solid rgba(255,255,255,.14)", padding:"16px 20px",
        fontSize:"0.78rem", opacity:.7,
      }}>
        © {new Date().getFullYear()} Blossom · {t.footer.rights}
      </div>
    </footer>
  );
}

/* ── Корень ── */
export default function App() {
  const [path, go] = usePath();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(false);
  const [order, setOrder] = useState(null);

  useEffect(() => {
    let alive = true;
    getProducts()
      .then((list) => { if (alive) { setProducts(list); setLoading(false); } })
      .catch(() => { if (alive) { setErr(true); setLoading(false); } });
    return () => { alive = false; };
  }, []);

  const idFrom = (prefix) =>
    path.startsWith(prefix) ? Number(path.slice(prefix.length)) : null;
  const current =
    products.find((p) => p.id === idFrom("/product/")) ||
    products.find((p) => p.id === idFrom("/order/")) ||
    null;

  const openProduct = (p) => go(`/product/${p.id}`);

  const page = () => {
    if (path.startsWith("/product/")) return <ProductPage p={current} go={go} onOrder={(p) => go(`/order/${p.id}`)} />;
    if (path.startsWith("/order/"))   return <OrderPage p={current} go={go} onDone={(o) => { setOrder(o); go("/success"); }} />;
    if (path === "/success")          return <SuccessPage order={order} go={go} />;
    if (path === "/delivery")         return <DeliveryPage />;
    if (path === "/catalog")
      return <Catalog products={products} loading={loading} err={err} onOpen={openProduct} />;
    return (
      <>
        <Hero go={go} />
        <Trust />
        <Catalog products={products} loading={loading} err={err} onOpen={openProduct} compact />
      </>
    );
  };

  return (
    <>
      <style>{GLOBAL_CSS}</style>
      <div style={{ minHeight:"100dvh", display:"flex", flexDirection:"column" }}>
        <Header go={go} path={path} />
        <main style={{ flex:1 }}>{page()}</main>
        <Footer go={go} />
      </div>
    </>
  );
}
