"""
Telegram Bot — Blossom Tashkent
================================
Admin notifications + customer order tracking via bot.

Bot commands:
  /start              — Welcome message + guide
  /orders             — List today's new orders  (admin only)
  /track <order_num>  — Track any order by number
  /done <order_num>   — Mark order as delivered  (admin only)
  /confirm <order_num>— Mark order as confirmed  (admin only)
  /cancel <order_num> — Cancel an order          (admin only)
  /stats              — Quick revenue stats       (admin only)
"""

import logging
from django.conf import settings

logger = logging.getLogger(__name__)

PAY_EMOJI = {"click": "⚡", "payme": "💳", "uzum": "🛍", "cash": "💵"}
STATUS_EMOJI = {"new": "🆕", "confirmed": "✅", "delivering": "🚕", "delivered": "🎉", "cancelled": "❌"}
DELIVERY_LABEL = {"asap": "ASAP (1–2 hrs)", "today": "Today (3–4 hrs)", "tomorrow": "Tomorrow morning"}


def _get_bot():
    try:
        from telegram import Bot
        return Bot(token=settings.TELEGRAM_BOT_TOKEN)
    except Exception as e:
        logger.warning(f"Telegram bot init failed: {e}")
        return None


def _send(chat_id: str, text: str, parse_mode="HTML"):
    if not settings.TELEGRAM_BOT_TOKEN or not chat_id:
        return
    try:
        import asyncio

        async def _do():
            bot = _get_bot()
            if bot:
                await bot.send_message(chat_id=chat_id, text=text, parse_mode=parse_mode)
        asyncio.run(_do())
    except Exception as e:
        logger.warning(f"Telegram send failed: {e}")


def notify_new_order(order):
    items_text = "\n".join(
        f"  {i.product_emoji} {i.product_name} ×{i.quantity} — {i.line_total:,} UZS"
        for i in order.items.all()
    )
    gift_section = ""
    if order.is_gift:
        gift_section = (
            f"\n🎁 <b>Gift for:</b> {order.gift_recipient_name} {order.gift_recipient_phone}"
            f"\n💌 <i>{order.gift_message}</i>"
        )
    msg = (
        f"🌸 <b>NEW ORDER {order.order_number}</b>\n\n"
        f"👤 {order.customer_name} | {order.customer_phone}\n"
        f"📍 {order.delivery_address}\n"
        f"⏰ {DELIVERY_LABEL.get(order.delivery_time, order.delivery_time)}\n"
        f"{PAY_EMOJI.get(order.payment_method,'💳')} {order.get_payment_method_display()}"
        f"{gift_section}\n\n"
        f"🛒 <b>Items:</b>\n{items_text}\n\n"
        f"💰 Subtotal: {order.subtotal:,} UZS\n"
        f"🚕 Delivery: {order.delivery_fee:,} UZS\n"
        f"<b>Total: {order.total:,} UZS</b>\n\n"
        f"Reply with:\n  /confirm {order.order_number}\n  /done {order.order_number}\n  /cancel {order.order_number}"
    )
    _send(settings.TELEGRAM_ADMIN_CHAT_ID, msg)


def notify_status_change(order, old_status: str, new_status: str):
    msg = (
        f"{STATUS_EMOJI.get(new_status,'🔄')} <b>Order {order.order_number}</b> "
        f"status changed: {old_status.upper()} → <b>{new_status.upper()}</b>\n"
        f"👤 {order.customer_name} | {order.customer_phone}"
    )
    _send(settings.TELEGRAM_ADMIN_CHAT_ID, msg)


def _is_admin(chat_id: str) -> bool:
    return str(chat_id) == str(settings.TELEGRAM_ADMIN_CHAT_ID)


async def handle_update(update_data: dict):
    from telegram import Update, Bot

    bot_token = settings.TELEGRAM_BOT_TOKEN
    if not bot_token:
        return

    bot = Bot(token=bot_token)
    update = Update.de_json(update_data, bot)

    if not update.message or not update.message.text:
        return

    msg = update.message
    chat_id = str(msg.chat_id)
    text = msg.text.strip()
    parts = text.split()
    cmd = parts[0].lower().split("@")[0]

    async def reply(content):
        await bot.send_message(chat_id=chat_id, text=content, parse_mode="HTML")

    if cmd == "/start":
        await reply(
            "🌸 <b>Welcome to Blossom Tashkent!</b>\n\n"
            "Use this bot to track your flower orders.\n\n"
            "📦 <b>Track your order:</b>\n  /track BL12345\n\n"
            "Questions? WhatsApp: +998 90 123 45 67"
        )

    elif cmd == "/track":
        if len(parts) < 2:
            await reply("Please provide your order number.\nExample: /track BL12345")
            return
        order_num = parts[1].upper().lstrip("#")
        order = _get_order(order_num)
        if not order:
            await reply(f"❌ Order <b>{order_num}</b> not found.")
            return
        status_labels = {
            "new": "🆕 Received — being prepared",
            "confirmed": "✅ Confirmed — florist is working on it",
            "delivering": "🚕 On the way to you!",
            "delivered": "🎉 Delivered! Enjoy your flowers 🌸",
            "cancelled": "❌ Cancelled",
        }
        items_text = ", ".join(f"{i['emoji']} {i['name']} ×{i['qty']}" for i in _get_order_items(order))
        await reply(
            f"📦 <b>Order {order.order_number}</b>\n\n"
            f"Status: {status_labels.get(order.status, order.status)}\n"
            f"Items: {items_text}\nTotal: {order.total:,} UZS"
        )

    elif cmd in ("/orders", "/stats", "/confirm", "/done", "/cancel"):
        if not _is_admin(chat_id):
            await reply("⛔ Admin access only.")
            return

        if cmd == "/orders":
            from orders.models import Order
            from django.utils import timezone
            today = timezone.now().date()
            new_orders = Order.objects.filter(status__in=["new", "confirmed"], created_at__date=today)[:10]
            if not new_orders:
                await reply("No active orders today! 🌸")
            else:
                lines = [f"📋 <b>Active orders today ({new_orders.count()}):</b>\n"]
                for o in new_orders:
                    lines.append(f"{STATUS_EMOJI[o.status]} <b>{o.order_number}</b> — {o.customer_name} — {o.total:,} UZS")
                await reply("\n".join(lines))

        elif cmd == "/stats":
            from orders.models import Order
            from django.utils import timezone
            from django.db.models import Sum
            today = timezone.now().date()
            qs = Order.objects.filter(created_at__date=today)
            total_rev = qs.exclude(status="cancelled").aggregate(s=Sum("total"))["s"] or 0
            await reply(
                f"📊 <b>Today's Stats</b>\n\n"
                f"Total orders: {qs.count()}\nNew: {qs.filter(status='new').count()}\n"
                f"Delivering: {qs.filter(status='delivering').count()}\n"
                f"Delivered: {qs.filter(status='delivered').count()}\n"
                f"Cancelled: {qs.filter(status='cancelled').count()}\n💰 Revenue: {total_rev:,} UZS"
            )

        elif cmd in ("/confirm", "/done", "/cancel"):
            if len(parts) < 2:
                await reply(f"Usage: {cmd} BL12345")
                return
            order_num = parts[1].upper().lstrip("#")
            order = _get_order(order_num)
            if not order:
                await reply(f"Order {order_num} not found.")
                return
            new_status = {"confirm": "confirmed", "done": "delivered", "cancel": "cancelled"}[cmd[1:]]
            order.status = new_status
            order.save(update_fields=["status", "updated_at"])
            await reply(f"✅ <b>{order.order_number}</b> marked as <b>{new_status.upper()}</b>")

    else:
        await reply("🌸 <b>Blossom Bot</b>\n\nCommands:\n/track BL12345 — Track your order\n/start — Welcome message")


def _get_order(order_number: str):
    from orders.models import Order
    try:
        return Order.objects.prefetch_related("items").get(order_number__iexact=order_number)
    except Order.DoesNotExist:
        return None


def _get_order_items(order):
    return [{"name": i.product_name, "emoji": i.product_emoji, "qty": i.quantity} for i in order.items.all()]
