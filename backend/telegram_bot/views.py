import json
import hmac
import logging

from django.conf import settings
from django.http import JsonResponse, HttpResponseForbidden
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from .channel_sync import handle_channel_post
from .notifications import handle_update

logger = logging.getLogger(__name__)

CHANNEL_KEYS = ("channel_post", "edited_channel_post")


def _secret_ok(request):
    """
    Telegram echoes the secret from setWebhook in this header. Without the
    check, anyone who learns the URL could post updates — and since a channel
    post now creates a product, that would mean writing to the storefront.
    """
    expected = str(getattr(settings, "TELEGRAM_WEBHOOK_SECRET", "") or "")
    if not expected:
        logger.warning("TELEGRAM_WEBHOOK_SECRET is not set — webhook is unauthenticated")
        return True
    got = request.headers.get("X-Telegram-Bot-Api-Secret-Token", "")
    return hmac.compare_digest(got, expected)


@csrf_exempt
@require_POST
def webhook(request):
    if not _secret_ok(request):
        logger.warning("Telegram webhook: bad secret token, rejected")
        return HttpResponseForbidden("forbidden")

    try:
        data = json.loads(request.body)
    except json.JSONDecodeError:
        return JsonResponse({"ok": True})

    try:
        if any(key in data for key in CHANNEL_KEYS):
            # Sync path: the ORM and file download are both blocking, so this
            # deliberately stays out of the asyncio handler.
            result = handle_channel_post(data)
            logger.info(f"channel_sync: {result}")
        else:
            # Синхронный вызов: обработчик команд читает базу, а Django ORM
            # внутри event loop бросает SynchronousOnlyOperation.
            handle_update(data)
    except Exception as e:
        logger.exception(f"Telegram webhook error: {e}")

    # Always 200: a non-200 makes Telegram redeliver the same update in a loop.
    return JsonResponse({"ok": True})


def set_webhook(request):
    import requests as req

    base_url = request.GET.get("url") or request.build_absolute_uri("/")[:-1]
    webhook_url = f"{base_url}/api/telegram/webhook/"
    token = settings.TELEGRAM_BOT_TOKEN

    if not token:
        return JsonResponse({"error": "TELEGRAM_BOT_TOKEN not set"}, status=400)

    payload = {
        "url": webhook_url,
        # channel_post is not in Telegram's default allowed_updates, so without
        # naming it here the bot never hears about channel posts at all.
        "allowed_updates": [
            "message", "edited_message", "callback_query",
            "channel_post", "edited_channel_post",
        ],
    }
    secret = str(getattr(settings, "TELEGRAM_WEBHOOK_SECRET", "") or "")
    if secret:
        payload["secret_token"] = secret

    resp = req.post(f"https://api.telegram.org/bot{token}/setWebhook", json=payload)

    commands = _set_commands(req, token)
    return JsonResponse({
        "webhook_url": webhook_url,
        "secret_set": bool(secret),
        "commands": commands,
        **resp.json(),
    })


def _set_commands(req, token):
    """
    Список команд в синем меню Telegram. Клиенту показываем только его
    команды; админские приходят отдельной областью видимости, чтобы обычный
    покупатель не видел /stats и /cancel и не пробовал их нажать.
    """
    api = f"https://api.telegram.org/bot{token}/setMyCommands"
    customer = [
        {"command": "myorders", "description": "Мои заказы и статусы"},
        {"command": "track", "description": "Заказ по номеру: /track BL12345 1234"},
        {"command": "help", "description": "Контакты и помощь"},
    ]
    admin = customer + [
        {"command": "orders", "description": "Активные заказы сегодня"},
        {"command": "stats", "description": "Выручка за сегодня"},
        {"command": "confirm", "description": "Подтвердить заказ"},
        {"command": "done", "description": "Отметить доставленным"},
        {"command": "cancel", "description": "Отменить заказ"},
    ]

    results = {}
    try:
        results["customer"] = req.post(
            api, json={"commands": customer, "scope": {"type": "all_private_chats"}}, timeout=15
        ).json().get("ok")

        admin_chat = str(settings.TELEGRAM_ADMIN_CHAT_ID or "")
        if admin_chat:
            results["admin"] = req.post(
                api,
                json={"commands": admin, "scope": {"type": "chat", "chat_id": admin_chat}},
                timeout=15,
            ).json().get("ok")
    except Exception as e:
        logger.warning("setMyCommands failed: %s", e)
        results["error"] = str(e)
    return results
