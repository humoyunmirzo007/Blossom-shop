/* ════════════════════════════════════════════════════════════
   ЯЗЫКИ — русский и узбекский (латиница)
   ════════════════════════════════════════════════════════════
   Все тексты сайта лежат здесь и только здесь. Ни одной строки
   на русском не должно быть внутри компонентов — иначе второй
   язык расползётся и его станет невозможно поддерживать.

   Как пользоваться в компоненте:
       const t = useT();
       <h1>{t.hero.title}</h1>

   Добавить фразу: допишите её в ОБА объекта, ru и uz.
   ════════════════════════════════════════════════════════════ */

import { createContext, useContext, useEffect, useState } from "react";

export const LANGS = [
  { id: "ru", label: "Рус" },
  { id: "uz", label: "Uzb" },
];

const ru = {
  nav: {
    home: "Главная",
    catalog: "Каталог",
    delivery: "Доставка и оплата",
    about: "О нас",
    contacts: "Контакты",
  },
  hero: {
    badge: "Доставка по Ташкенту за 1–2 часа",
    title: "Цветы, от которых",
    titleAccent: "замирает сердце",
    text: "Свежие букеты от наших флористов. Соберём, сфотографируем и привезём в тот же день.",
    cta: "Смотреть каталог",
    ctaSecondary: "Как мы работаем",
  },
  trust: {
    fresh: "Свежесть 5 дней",
    freshText: "Не простоит — заменим букет",
    photo: "Фото перед доставкой",
    photoText: "Покажем букет до отправки",
    fast: "1–2 часа",
    fastText: "Доставка по всему Ташкенту",
    anon: "Анонимно",
    anonText: "Не скажем, от кого букет",
  },
  catalog: {
    title: "Каталог",
    subtitle: "Свежие букеты с доставкой по Ташкенту",
    all: "Все",
    empty: "В этой категории пока пусто",
    loading: "Загружаем букеты…",
    error: "Не удалось загрузить каталог. Обновите страницу.",
    from: "от",
    sortBy: "Сортировка",
    sortPopular: "Популярные",
    sortCheap: "Сначала дешевле",
    sortExpensive: "Сначала дороже",
    filterPrice: "Цена",
    reset: "Сбросить",
    found: "Найдено",
    goods: "товаров",
  },
  product: {
    bestseller: "Хит продаж",
    inStock: "В наличии",
    lastLeft: "Осталось",
    outOfStock: "Нет в наличии",
    order: "Заказать",
    orderNow: "Оформить заказ",
    composition: "Состав",
    size: "Размер",
    lifespan: "Стойкость",
    back: "Назад в каталог",
    similar: "Похожие букеты",
    noDescription: "Описание скоро появится.",
  },
  order: {
    title: "Оформление заказа",
    subtitle: "Заполните форму — перезвоним в течение 15 минут и подтвердим заказ.",
    yourName: "Ваше имя",
    yourPhone: "Ваш телефон",
    recipientName: "Имя получателя",
    recipientPhone: "Телефон получателя",
    address: "Адрес доставки",
    addressHint: "Район, улица, дом, квартира",
    date: "Когда доставить",
    asap: "Как можно скорее",
    today: "Сегодня",
    tomorrow: "Завтра",
    card: "Текст открытки",
    cardHint: "Напишем от руки и вложим в букет",
    comment: "Комментарий",
    isGift: "Это подарок — доставить другому человеку",
    anonymous: "Не сообщать получателю, от кого букет",
    submit: "Отправить заявку",
    submitting: "Отправляем…",
    total: "Итого",
    delivery: "Доставка",
    deliveryFree: "Бесплатно",
    required: "Заполните имя, телефон и адрес",
    badPhone: "Проверьте номер телефона",
    failed: "Не удалось отправить заявку. Позвоните нам, пожалуйста.",
    successTitle: "Заявка принята!",
    successText: "Мы позвоним вам в течение 15 минут, чтобы подтвердить заказ и способ оплаты.",
    successOrder: "Номер заявки",
    backHome: "Вернуться на главную",
    tgTitle: "Следите за заказом в Telegram",
    tgText: "Нажмите кнопку — бот привяжет заказ к вашему аккаунту и сам напишет, когда флорист соберёт букет и когда курьер выедет.",
    tgButton: "Следить за заказом в Telegram",
    tgHint: "Там же будут все ваши прошлые заказы.",
  },
  delivery: {
    title: "Доставка и оплата",
    zonesTitle: "Зоны доставки",
    payTitle: "Как оплатить",
    cash: "Наличными курьеру",
    cashText: "Оплата при получении букета",
    transfer: "Перевод на карту",
    transferText: "Пришлём номер карты после подтверждения заказа",
  },
  footer: {
    tagline: "Свежие цветы с доставкой по Ташкенту",
    nav: "Разделы",
    contacts: "Контакты",
    hours: "Работаем ежедневно",
    rights: "Все права защищены",
  },
  common: {
    currency: "сум",
    phone: "Телефон",
    menu: "Меню",
    close: "Закрыть",
  },
};

const uz = {
  nav: {
    home: "Bosh sahifa",
    catalog: "Katalog",
    delivery: "Yetkazib berish va to'lov",
    about: "Biz haqimizda",
    contacts: "Kontaktlar",
  },
  hero: {
    badge: "Toshkent bo'ylab 1–2 soatda yetkazib beramiz",
    title: "Yurakni larzaga",
    titleAccent: "soladigan gullar",
    text: "Florislarimizdan yangi guldastalar. Yig'amiz, suratga olamiz va o'sha kuni yetkazib beramiz.",
    cta: "Katalogni ko'rish",
    ctaSecondary: "Qanday ishlaymiz",
  },
  trust: {
    fresh: "5 kun tetiklik",
    freshText: "Turmasa — guldastani almashtiramiz",
    photo: "Yetkazishdan oldin surat",
    photoText: "Jo'natishdan oldin guldastani ko'rsatamiz",
    fast: "1–2 soat",
    fastText: "Butun Toshkent bo'ylab yetkazish",
    anon: "Anonim",
    anonText: "Guldasta kimdanligini aytmaymiz",
  },
  catalog: {
    title: "Katalog",
    subtitle: "Toshkent bo'ylab yetkazib beriladigan yangi guldastalar",
    all: "Hammasi",
    empty: "Bu turkumda hozircha mahsulot yo'q",
    loading: "Guldastalar yuklanmoqda…",
    error: "Katalogni yuklab bo'lmadi. Sahifani yangilang.",
    from: "dan",
    sortBy: "Saralash",
    sortPopular: "Ommabop",
    sortCheap: "Avval arzoni",
    sortExpensive: "Avval qimmati",
    filterPrice: "Narx",
    reset: "Tozalash",
    found: "Topildi",
    goods: "ta mahsulot",
  },
  product: {
    bestseller: "Eng ko'p sotilgan",
    inStock: "Mavjud",
    lastLeft: "Qoldi",
    outOfStock: "Mavjud emas",
    order: "Buyurtma berish",
    orderNow: "Buyurtmani rasmiylashtirish",
    composition: "Tarkibi",
    size: "O'lchami",
    lifespan: "Turish muddati",
    back: "Katalogga qaytish",
    similar: "O'xshash guldastalar",
    noDescription: "Tavsif tez orada qo'shiladi.",
  },
  order: {
    title: "Buyurtmani rasmiylashtirish",
    subtitle: "Shaklni to'ldiring — 15 daqiqa ichida qo'ng'iroq qilib tasdiqlaymiz.",
    yourName: "Ismingiz",
    yourPhone: "Telefoningiz",
    recipientName: "Qabul qiluvchi ismi",
    recipientPhone: "Qabul qiluvchi telefoni",
    address: "Yetkazib berish manzili",
    addressHint: "Tuman, ko'cha, uy, xonadon",
    date: "Qachon yetkazish kerak",
    asap: "Imkon qadar tezroq",
    today: "Bugun",
    tomorrow: "Ertaga",
    card: "Otkritka matni",
    cardHint: "Qo'lda yozib guldastaga qo'shamiz",
    comment: "Izoh",
    isGift: "Bu sovg'a — boshqa odamga yetkazilsin",
    anonymous: "Qabul qiluvchiga kimdanligini aytmang",
    submit: "Buyurtmani yuborish",
    submitting: "Yuborilmoqda…",
    total: "Jami",
    delivery: "Yetkazib berish",
    deliveryFree: "Bepul",
    required: "Ism, telefon va manzilni to'ldiring",
    badPhone: "Telefon raqamini tekshiring",
    failed: "Buyurtmani yuborib bo'lmadi. Iltimos, qo'ng'iroq qiling.",
    successTitle: "Buyurtma qabul qilindi!",
    successText: "Buyurtma va to'lov usulini tasdiqlash uchun 15 daqiqa ichida qo'ng'iroq qilamiz.",
    successOrder: "Buyurtma raqami",
    backHome: "Bosh sahifaga qaytish",
    tgTitle: "Buyurtmani Telegramda kuzating",
    tgText: "Tugmani bosing — bot buyurtmani hisobingizga bog'laydi va gulchi guldastani yig'ganda hamda kuryer yo'lga chiqqanda o'zi xabar beradi.",
    tgButton: "Telegramda kuzatish",
    tgHint: "O'tgan buyurtmalaringiz ham o'sha yerda bo'ladi.",
  },
  delivery: {
    title: "Yetkazib berish va to'lov",
    zonesTitle: "Yetkazib berish hududlari",
    payTitle: "Qanday to'lash mumkin",
    cash: "Kuryerga naqd pul",
    cashText: "Guldastani olganda to'lash",
    transfer: "Kartaga o'tkazma",
    transferText: "Buyurtma tasdiqlangach karta raqamini yuboramiz",
  },
  footer: {
    tagline: "Toshkent bo'ylab yangi gullar yetkazib berish",
    nav: "Bo'limlar",
    contacts: "Kontaktlar",
    hours: "Har kuni ishlaymiz",
    rights: "Barcha huquqlar himoyalangan",
  },
  common: {
    currency: "so'm",
    phone: "Telefon",
    menu: "Menyu",
    close: "Yopish",
  },
};

const DICT = { ru, uz };
const STORAGE_KEY = "blossom_lang";

const LangContext = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLang] = useState(() => {
    const saved = typeof localStorage !== "undefined" && localStorage.getItem(STORAGE_KEY);
    if (saved && DICT[saved]) return saved;
    // Uzbek browsers get Uzbek; everyone else lands on Russian.
    const nav = typeof navigator !== "undefined" ? navigator.language : "";
    return nav.startsWith("uz") ? "uz" : "ru";
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, lang);
    document.documentElement.lang = lang;
  }, [lang]);

  return (
    <LangContext.Provider value={{ lang, setLang, t: DICT[lang] }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  const ctx = useContext(LangContext);
  if (!ctx) throw new Error("useLang must be used inside <LangProvider>");
  return ctx;
}

export function useT() {
  return useLang().t;
}

/** 89000 → "89 000 сум" */
export function useMoney() {
  const { t } = useLang();
  return (n) => `${(+n || 0).toLocaleString("ru-RU").replace(/,/g, " ")} ${t.common.currency}`;
}
