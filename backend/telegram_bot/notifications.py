"""
Telegram-бот Blossom
════════════════════
Два адресата, одна логика.

Клиент:
  /start BL44023-7890 — привязать заказ (ссылка со страницы «Заявка принята»)
  /myorders           — мои заказы и их статусы
  /track BL44023 7890 — заказ по номеру, если ссылка не сработала
  /help               — помощь

Владелец (TELEGRAM_ADMIN_CHAT_ID):
  /orders             — активные заказы за сегодня
  /stats              — выручка за сегодня
  /confirm /done /cancel BL44023 — сменить статус

────────────────────────────────────────────────────────────────────────
Почему здесь `requests`, а не python-telegram-bot
────────────────────────────────────────────────────────────────────────
Обработчик команд читает базу. PTB v20 асинхронный, а Django ORM внутри
работающего event loop бросает SynchronousOnlyOperation — то есть асинхронный
вариант этого файла падал на каждой команде с обращением к базе (webhook
гасит исключения и всё равно отвечает 200, поэтому снаружи это выглядело как
«бот просто не отвечает»).

Bot API — это обычный HTTP. Синхронный код избавляет и от этой ловушки, и от
запуска отдельного event loop на каждое сообщение.
"""

import logging

import requests
from django.conf import settings

from .linking import (
    ALREADY_MINE, BLOCKED, OK, TAKEN,
    claim_order, get_or_create_customer, my_orders, parse_start_payload,
)

logger = logging.getLogger(__name__)

API = "https://api.telegram.org"
TIMEOUT = 15

PAY_EMOJI = {"click": "⚡", "payme": "💳", "uzum": "🛍", "cash": "💵"}
STATUS_EMOJI = {"new": "🆕", "confirmed": "✅", "delivering": "🚕", "delivered": "🎉", "cancelled": "❌"}
DELIVERY_LABEL = {"asap": "1–2 часа", "today": "сегодня, 3–4 часа", "tomorrow": "завтра утром"}

# Короткая подпись статуса — для списков.
STATUS_SHORT = {
    "new": "🆕 Принят",
    "confirmed": "✅ Подтверждён",
    "delivering": "🚕 В пути",
    "delivered": "🎉 Доставлен",
    "cancelled": "❌ Отменён",
}

# Что клиент получает в момент смены статуса. Пишем как человек, а не как
# система: это сообщение приходит в личный чат в момент ожидания букета.
STATUS_PUSH = {
    "new": "🆕 Заказ <b>{num}</b> принят. Мы уже начали им заниматься.",
    "confirmed": "✅ Заказ <b>{num}</b> подтверждён — флорист собирает ваш букет 💐",
    "delivering": "🚕 Курьер выехал с заказом <b>{num}</b>. Он позвонит перед приездом.",
    "delivered": "🎉 Заказ <b>{num}</b> доставлен. Спасибо, что выбрали Blossom 🌸",
    "cancelled": "❌ Заказ <b>{num}</b> отменён. Если это ошибка — напишите нам.",
}

MENU = {
    "keyboard": [["📦 Мои заказы"], ["☎️ Связаться с нами"]],
    "resize_keyboard": True,
}


def _catalog_button():
    url = str(getattr(settings, "SHOP_SITE_URL", "") or "").rstrip("/")
    if not url:
        return None
    return {"inline_keyboard": [[{"text": "🌸 Открыть каталог", "url": url}]]}


# ══════════════════════════════════════════════════════════════════
#  Отправка
# ══════════════════════════════════════════════════════════════════

def _send(chat_id, text: str, reply_markup=None, parse_mode="HTML") -> bool:
    token = settings.TELEGRAM_BOT_TOKEN
    if not token or not chat_id:
        return False
    payload = {
        "chat_id": str(chat_id),
        "text": text,
        "parse_mode": parse_mode,
        "disable_web_page_preview": True,
    }
    if reply_markup:
        payload["reply_markup"] = reply_markup
    try:
        resp = requests.post(f"{API}/bot{token}/sendMessage", json=payload, timeout=TIMEOUT)
        if not resp.ok:
            logger.warning("Telegram sendMessage %s: %s", resp.status_code, resp.text[:300])
            return False
        return True
    except Exception as e:
        logger.warning("Telegram send failed: %s", e)
        return False


def _notify_customer(order, text: str, reply_markup=None) -> bool:
    """
    Пишет клиенту, если он привязал заказ и не отключил уведомления.
    Возвращает False и молчит, если писать некому — это нормальное состояние
    для заказов, оформленных до привязки.
    """
    customer = order.telegram_customer
    if not customer or not customer.notifications_enabled:
        return False
    return _send(customer.chat_id, text, reply_markup)


# ══════════════════════════════════════════════════════════════════
#  Уведомления из бэкенда
# ══════════════════════════════════════════════════════════════════

def notify_new_order(order):
    items_text = "\n".join(
        f"  {i.product_emoji} {i.product_name} ×{i.quantity} — {i.line_total:,} UZS"
        for i in order.items.all()
    )
    gift_section = ""
    if order.is_gift:
        gift_section = (
            f"\n🎁 <b>Подарок для:</b> {order.gift_recipient_name} {order.gift_recipient_phone}"
            f"\n💌 <i>{order.gift_message}</i>"
        )
    msg = (
        f"🌸 <b>НОВЫЙ ЗАКАЗ {order.order_number}</b>\n\n"
        f"👤 {order.customer_name} | {order.customer_phone}\n"
        f"📍 {order.delivery_address}\n"
        f"⏰ {DELIVERY_LABEL.get(order.delivery_time, order.delivery_time)}\n"
        f"{PAY_EMOJI.get(order.payment_method, '💳')} {order.get_payment_method_display()}"
        f"{gift_section}\n\n"
        f"🛒 <b>Состав:</b>\n{items_text}\n\n"
        f"💰 Товары: {order.subtotal:,} UZS\n"
        f"🚕 Доставка: {order.delivery_fee:,} UZS\n"
        f"<b>Итого: {order.total:,} UZS</b>\n\n"
        f"Команды:\n  /confirm {order.order_number}\n  /done {order.order_number}\n  /cancel {order.order_number}"
    )
    _send(settings.TELEGRAM_ADMIN_CHAT_ID, msg)


def notify_status_change(order, old_status: str, new_status: str):
    """Владельцу — сухая строка, клиенту — человеческое сообщение."""
    _send(
        settings.TELEGRAM_ADMIN_CHAT_ID,
        f"{STATUS_EMOJI.get(new_status, '🔄')} <b>{order.order_number}</b>: "
        f"{old_status.upper()} → <b>{new_status.upper()}</b>\n"
        f"👤 {order.customer_name} | {order.customer_phone}",
    )

    template = STATUS_PUSH.get(new_status)
    if template:
        _notify_customer(order, template.format(num=order.order_number))


# ══════════════════════════════════════════════════════════════════
#  Обработка входящих сообщений
# ══════════════════════════════════════════════════════════════════

def _is_admin(chat_id) -> bool:
    admin = str(settings.TELEGRAM_ADMIN_CHAT_ID or "")
    return bool(admin) and str(chat_id) == admin


def _order_card(order) -> str:
    items = ", ".join(f"{i.product_emoji} {i.product_name} ×{i.quantity}" for i in order.items.all())
    return (
        f"📦 <b>{order.order_number}</b> — {STATUS_SHORT.get(order.status, order.status)}\n"
        f"{items}\n"
        f"Итого: {order.total:,} UZS · {order.created_at:%d.%m.%Y %H:%M}"
    )


class _TgUser:
    """Минимальная обёртка над полем `from`, чтобы linking не знал про JSON."""

    def __init__(self, data: dict):
        self.id = data.get("id")
        self.username = data.get("username")
        self.first_name = data.get("first_name")
        self.last_name = data.get("last_name")


def handle_update(update_data: dict):
    """Точка входа из webhook. Синхронная — можно свободно читать базу."""
    msg = update_data.get("message") or update_data.get("edited_message")
    if not msg or not msg.get("text") or not msg.get("from") or not msg.get("chat"):
        return

    chat_id = msg["chat"]["id"]
    text = msg["text"].strip()
    parts = text.split()
    cmd = parts[0].lower().split("@")[0]

    # Кнопки нижнего меню приходят обычным текстом — сводим их к командам.
    if text.startswith("📦"):
        cmd, parts = "/myorders", ["/myorders"]
    elif text.startswith("☎️"):
        cmd, parts = "/help", ["/help"]

    customer = get_or_create_customer(_TgUser(msg["from"]), chat_id)

    def reply(content, markup=MENU):
        _send(chat_id, content, markup)

    if cmd == "/start":
        _cmd_start(customer, chat_id, parts, reply)
    elif cmd in ("/myorders", "/my"):
        _cmd_my_orders(customer, reply)
    elif cmd == "/track":
        _cmd_track(customer, parts, reply)
    elif cmd in ("/help", "/support"):
        _cmd_help(reply)
    elif cmd in ("/orders", "/stats", "/confirm", "/done", "/cancel"):
        if not _is_admin(chat_id):
            reply("⛔ Эта команда доступна только владельцу магазина.")
            return
        _admin_command(cmd, parts, reply)
    else:
        _cmd_help(reply)


# ── Команды клиента ────────────────────────────────────────────────

def _cmd_start(customer, chat_id, parts, reply):
    payload = parts[1] if len(parts) > 1 else ""

    if not payload:
        greeting = customer.first_name or "рады вас видеть"
        catalog = _catalog_button()
        reply(
            f"🌸 <b>Blossom Tashkent</b>\n\n"
            f"Здравствуйте, {greeting}!\n\n"
            f"Здесь вы видите статусы своих заказов и всю историю покупок.\n"
            f"Как только курьер выедет — я напишу сам.\n\n"
            f"📦 «Мои заказы» — ваши заказы\n\n"
            f"<i>Заказ ещё не привязан? Оформите его на сайте и нажмите там "
            f"кнопку «Следить за заказом в Telegram».</i>",
            catalog or MENU,
        )
        if catalog:
            # Inline-кнопку и нижнее меню нельзя отправить одним сообщением.
            _send(chat_id, "Меню всегда внизу 👇", MENU)
        return

    number, code = parse_start_payload(payload)
    result, order = claim_order(customer, number, code)

    if result == OK:
        total = customer.orders.count()
        extra = (
            f"\n\nЯ также нашёл ваши прошлые заказы — всего {total}. "
            f"Они в разделе «📦 Мои заказы»."
            if total > 1 else ""
        )
        reply(
            f"✅ Заказ <b>{order.order_number}</b> привязан к вашему аккаунту.\n\n"
            f"{_order_card(order)}\n\n"
            f"Я буду писать сюда при каждом изменении статуса.{extra}"
        )
    elif result == ALREADY_MINE:
        reply(f"Этот заказ уже привязан 🌸\n\n{_order_card(order)}")
    elif result == TAKEN:
        reply(
            "Этот заказ уже привязан к другому Telegram-аккаунту.\n"
            "Если это ошибка — напишите нам, мы поможем."
        )
    elif result == BLOCKED:
        reply("Слишком много неудачных попыток. Попробуйте через час или напишите нам.")
    else:  # NOT_FOUND, BAD_CODE
        reply(
            "Не получилось открыть заказ по этой ссылке.\n\n"
            "Вернитесь на страницу «Заявка принята» и нажмите кнопку "
            "«Следить за заказом в Telegram» ещё раз — ссылка должна копироваться целиком.\n\n"
            "Либо отправьте: <code>/track BL12345 1234</code>, где 1234 — "
            "последние 4 цифры вашего телефона."
        )


def _cmd_my_orders(customer, reply):
    orders = my_orders(customer)
    if not orders:
        reply(
            "У вас пока нет привязанных заказов.\n\n"
            "После оформления на сайте нажмите «Следить за заказом в Telegram» — "
            "и заказ появится здесь.\n\n"
            "Уже есть номер? Отправьте: <code>/track BL12345 1234</code>\n"
            "(1234 — последние 4 цифры вашего телефона)"
        )
        return

    active = [o for o in orders if o.status in ("new", "confirmed", "delivering")]
    past = [o for o in orders if o.status in ("delivered", "cancelled")]

    blocks = []
    if active:
        blocks.append("<b>Активные</b>\n\n" + "\n\n".join(_order_card(o) for o in active))
    if past:
        blocks.append("<b>История</b>\n\n" + "\n\n".join(_order_card(o) for o in past))

    total_count = customer.orders.count()
    spent = sum(o.total for o in customer.orders.filter(status="delivered"))
    footer = f"\n\n───\nВсего заказов: {total_count}"
    if spent:
        footer += f" · на сумму {spent:,} UZS"

    reply("\n\n".join(blocks) + footer)


def _cmd_track(customer, parts, reply):
    if len(parts) < 2:
        reply(
            "Отправьте номер заказа и последние 4 цифры телефона:\n"
            "<code>/track BL12345 1234</code>"
        )
        return

    number = parts[1].upper().lstrip("#")
    code = parts[2] if len(parts) > 2 else ""
    if not code and ("-" in number or "_" in number):
        number, code = parse_start_payload(number)

    result, order = claim_order(customer, number, code)

    if result in (OK, ALREADY_MINE):
        reply(_order_card(order))
    elif result == TAKEN:
        reply("Этот заказ привязан к другому аккаунту. Напишите нам, если это ошибка.")
    elif result == BLOCKED:
        reply("Слишком много неудачных попыток. Попробуйте через час или напишите нам.")
    else:
        # Один и тот же ответ для «нет такого номера» и «неверный код»: иначе
        # по разнице ответов можно выяснить, какие номера заказов существуют.
        reply(
            "Не удалось открыть заказ. Проверьте номер и последние 4 цифры телефона, "
            "который вы указывали при заказе:\n<code>/track BL12345 1234</code>"
        )


def _cmd_help(reply):
    from shopconfig.models import ShopSettings

    cfg = ShopSettings.load()
    reply(
        f"🌸 <b>Blossom Tashkent</b>\n\n"
        f"📦 «Мои заказы» — статусы и история\n"
        f"<code>/track BL12345 1234</code> — открыть заказ по номеру\n\n"
        f"☎️ {cfg.phone or '+998 90 123 45 67'}\n"
        f"🕘 {cfg.work_hours or '09:00 – 21:00'}",
        _catalog_button() or MENU,
    )


# ── Команды владельца ──────────────────────────────────────────────

def _admin_command(cmd, parts, reply):
    from django.db.models import Sum
    from django.utils import timezone

    from orders.models import Order

    today = timezone.localdate()

    if cmd == "/orders":
        active = list(
            Order.objects.filter(
                status__in=["new", "confirmed", "delivering"], created_at__date=today
            )[:15]
        )
        if not active:
            reply("Активных заказов на сегодня нет 🌸")
            return
        lines = [f"📋 <b>Активные заказы сегодня ({len(active)}):</b>\n"]
        for o in active:
            link = " 🔗" if o.telegram_customer_id else ""
            lines.append(
                f"{STATUS_EMOJI.get(o.status, '•')} <b>{o.order_number}</b> — "
                f"{o.customer_name} — {o.total:,} UZS{link}"
            )
        lines.append("\n🔗 — клиент подключён к боту и получает статусы")
        reply("\n".join(lines))

    elif cmd == "/stats":
        qs = Order.objects.filter(created_at__date=today)
        revenue = qs.exclude(status="cancelled").aggregate(s=Sum("total"))["s"] or 0
        linked = qs.filter(telegram_customer__isnull=False).count()
        reply(
            f"📊 <b>Сегодня</b>\n\n"
            f"Всего заказов: {qs.count()}\n"
            f"Новых: {qs.filter(status='new').count()}\n"
            f"В пути: {qs.filter(status='delivering').count()}\n"
            f"Доставлено: {qs.filter(status='delivered').count()}\n"
            f"Отменено: {qs.filter(status='cancelled').count()}\n"
            f"🔗 Подключены к боту: {linked}\n\n"
            f"💰 Выручка: {revenue:,} UZS"
        )

    else:  # /confirm /done /cancel
        if len(parts) < 2:
            reply(f"Использование: {cmd} BL12345")
            return
        number = parts[1].upper().lstrip("#")
        order = Order.objects.filter(order_number__iexact=number).first()
        if not order:
            reply(f"Заказ {number} не найден.")
            return
        new_status = {"confirm": "confirmed", "done": "delivered", "cancel": "cancelled"}[cmd[1:]]
        old_status = order.status
        order.status = new_status
        order.save(update_fields=["status", "updated_at"])

        # Тот же путь, что и из админки, — иначе смена статуса из бота не
        # доходила бы до клиента.
        notified = False
        try:
            notify_status_change(order, old_status, new_status)
            notified = bool(order.telegram_customer_id)
        except Exception as e:
            logger.warning("notify_status_change failed: %s", e)

        note = "клиент уведомлён ✅" if notified else "клиент не подключён к боту"
        reply(f"<b>{order.order_number}</b> → {STATUS_SHORT.get(new_status, new_status)}\n{note}")
