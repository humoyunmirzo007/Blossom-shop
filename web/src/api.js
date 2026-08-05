/* ════════════════════════════════════════════════════════════
   ДАННЫЕ
   ════════════════════════════════════════════════════════════
   USE_MOCK = true  → сайт работает без бэкенда, на встроенных
                      товарах. Нужно, чтобы верстать и смотреть.
   USE_MOCK = false → берёт товары из Django и отправляет заявки
                      в /api/orders/, откуда бот пишет вам в Telegram.

   Заявка использует уже существующий эндпоинт заказов: он считает
   сумму сам по ценам из базы и вызывает notify_new_order. Отдельный
   «эндпоинт заявки» городить не нужно.
   ════════════════════════════════════════════════════════════ */

/* Встроенные товары остаются как запасной вариант для вёрстки без бэкенда —
   поставьте true, если нужно посмотреть сайт с выключенным Django. */
export const USE_MOCK = false;

/* Адрес API берётся из переменной окружения, чтобы при деплое не править код:
   создайте .env с VITE_API_URL=https://api.вашдомен/api */
export const BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:8000/api";

export const SHOP = {
  phone: "+998 90 123 45 67",
  phoneHref: "+998901234567",
  telegram: "BlossomTashkentBot",
  instagram: "blossom.tashkent",
  hours: "09:00 – 21:00",
  city: "Ташкент",
};

export const DELIVERY_FEE = 35000;
export const FREE_DELIVERY_FROM = 500000;

const MOCK = [
  { id:1, name:"Crimson Romance", cat:"Roses", price:89000, stock:24, pop:true, photo:null,
    emoji:"🌹", grad:"linear-gradient(140deg,#FAE0E8,#EFA8BC)",
    desc:"24 премиальные красные розы Freedom в шёлковой бумаге." },
  { id:2, name:"Pink Velvet", cat:"Roses", price:105000, stock:18, pop:true, photo:null,
    emoji:"🌸", grad:"linear-gradient(140deg,#FCDDE8,#EAA8BC)",
    desc:"Розовые и коралловые розы с атласной лентой." },
  { id:3, name:"Peony Cloud", cat:"Roses", price:125000, stock:8, pop:false, photo:null,
    emoji:"💐", grad:"linear-gradient(140deg,#FCDEE8,#F2B0C4)",
    desc:"Пышные пионы нежного оттенка — букет, который шепчет о роскоши." },
  { id:4, name:"Classic Red", cat:"Roses", price:55000, stock:35, pop:false, photo:null,
    emoji:"🌷", grad:"linear-gradient(140deg,#FAE8E4,#F2A8A0)",
    desc:"Вечная классика — 11 безупречных красных роз." },
  { id:5, name:"White Garden", cat:"Bouquets", price:75000, stock:12, pop:true, photo:null,
    emoji:"🤍", grad:"linear-gradient(140deg,#F2F0EA,#DDD8D0)",
    desc:"Белые тюльпаны, ромашка и мягкий эвкалипт." },
  { id:6, name:"Sunlit Joy", cat:"Bouquets", price:82000, stock:20, pop:false, photo:null,
    emoji:"🌻", grad:"linear-gradient(140deg,#FAF4D0,#F0E098)",
    desc:"Яркие подсолнухи с оранжевым ранункулюсом." },
  { id:7, name:"Garden Symphony", cat:"Bouquets", price:95000, stock:9, pop:false, photo:null,
    emoji:"💮", grad:"linear-gradient(140deg,#EAE4F8,#C8B8F0)",
    desc:"Полевые цветы в лавандовых, кремовых и зелёных тонах." },
  { id:8, name:"Luxury Rose Box", cat:"Premium", price:280000, stock:5, pop:true, photo:null,
    emoji:"🎀", grad:"linear-gradient(140deg,#F8E0EC,#DCA0B8)",
    desc:"36 эквадорских роз в фирменной шляпной коробке." },
  { id:9, name:"Orchid Dreams", cat:"Premium", price:220000, stock:7, pop:true, photo:null,
    emoji:"🌺", grad:"linear-gradient(140deg,#EAD8F8,#C0A0E8)",
    desc:"Редкие пурпурные орхидеи в керамической вазе ручной работы." },
  { id:10, name:"Teddy & Roses", cat:"Gifts", price:145000, stock:14, pop:true, photo:null,
    emoji:"🧸", grad:"linear-gradient(140deg,#FAE8D4,#EEB898)",
    desc:"Красные розы и плюшевый медведь 40 см." },
  { id:11, name:"Sweet Surprise", cat:"Gifts", price:165000, stock:10, pop:false, photo:null,
    emoji:"🍫", grad:"linear-gradient(140deg,#FAF0D4,#E8C880)",
    desc:"Цветы, бельгийский шоколад и именная открытка." },
  { id:12, name:"Birthday Bloom", cat:"Gifts", price:135000, stock:16, pop:false, photo:null,
    emoji:"🎁", grad:"linear-gradient(140deg,#F8EAF8,#E4BAE0)",
    desc:"Шары, свежие цветы и открытка ко дню рождения." },
];

export const CATEGORIES = [
  { id:"all",      ru:"Все",       uz:"Hammasi",     emoji:"🌿" },
  { id:"Roses",    ru:"Розы",      uz:"Atirgullar",  emoji:"🌹" },
  { id:"Bouquets", ru:"Букеты",    uz:"Guldastalar", emoji:"💐" },
  { id:"Premium",  ru:"Премиум",   uz:"Premium",     emoji:"✨" },
  { id:"Gifts",    ru:"Подарки",   uz:"Sovg'alar",   emoji:"🎁" },
];

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

export async function getProducts() {
  if (USE_MOCK) {
    await delay(250);
    return MOCK;
  }
  const res = await fetch(`${BASE_URL}/products/?active=true`);
  if (!res.ok) throw new Error(`products: ${res.status}`);
  const data = await res.json();
  const list = data.results || data;
  // An error payload would arrive as an object and break every .filter below.
  if (!Array.isArray(list)) throw new Error("products: unexpected payload");
  return list;
}

/**
 * Отправляет заявку. Сумму считает сервер по ценам из базы —
 * присланному с клиента total верить нельзя.
 */
export async function createOrder(payload) {
  if (USE_MOCK) {
    await delay(700);
    return { order_number: "#BL" + Math.floor(10000 + Math.random() * 89999) };
  }
  const res = await fetch(`${BASE_URL}/orders/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}));
    throw new Error(detail.error || `order: ${res.status}`);
  }
  return res.json();
}

/** Узбекские номера: +998 XX XXX XX XX. Возвращает true, если похоже на настоящий. */
export function isValidPhone(raw) {
  const digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("998")) return digits.length === 12;
  return digits.length === 9;
}

export function deliveryFee(subtotal) {
  return subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
}
