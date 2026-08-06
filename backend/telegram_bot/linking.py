"""
Привязка заказа к Telegram-аккаунту.

Как это работает
────────────────
На странице «Заявка принята» сайт показывает кнопку со ссылкой вида

    t.me/BlossomTashkentBot?start=BL44023-7890
                                  ↑ номер   ↑ последние 4 цифры телефона

Клиент нажимает — Telegram отправляет боту «/start BL44023-7890», и бот из
этого же обновления узнаёт его user_id. Одно касание — заказ связан.

Зачем нужны 4 цифры телефона
────────────────────────────
Без них достаточно перебрать номера BL10000…BL99999, чтобы присвоить себе
чужой заказ и прочитать имя, телефон и адрес покупателя. Четыре цифры телефона
знает только тот, кто оформлял заказ; вместе со счётчиком неудачных попыток в
TelegramCustomer этого достаточно, чтобы перебор стал бессмысленным.
"""

import logging

from .models import TelegramCustomer, phone_suffix

logger = logging.getLogger(__name__)

# Результаты попытки привязки — их разбирает обработчик команд.
OK = "ok"
NOT_FOUND = "not_found"
BAD_CODE = "bad_code"
BLOCKED = "blocked"
TAKEN = "taken"
ALREADY_MINE = "already_mine"


def get_or_create_customer(tg_user, chat_id) -> TelegramCustomer:
    """
    Находит или заводит клиента по объекту telegram.User.
    Профиль обновляется при каждом сообщении: люди меняют имя и username.
    """
    customer, created = TelegramCustomer.objects.get_or_create(
        telegram_user_id=tg_user.id,
        defaults={
            "chat_id": chat_id,
            "username": tg_user.username or "",
            "first_name": tg_user.first_name or "",
            "last_name": tg_user.last_name or "",
        },
    )
    if not created:
        fields = []
        for attr, value in (
            ("chat_id", chat_id),
            ("username", tg_user.username or ""),
            ("first_name", tg_user.first_name or ""),
            ("last_name", tg_user.last_name or ""),
        ):
            if getattr(customer, attr) != value:
                setattr(customer, attr, value)
                fields.append(attr)
        # last_seen обновляется через auto_now, поэтому save нужен всегда.
        customer.save(update_fields=fields + ["last_seen"] if fields else ["last_seen"])
    return customer


def parse_start_payload(payload: str):
    """
    «BL44023-7890» → («BL44023», «7890»).
    Telegram разрешает в payload только A-Z a-z 0-9 _ и -, поэтому разделитель
    именно дефис. Код может отсутствовать — тогда вернётся пустая строка.
    """
    raw = (payload or "").strip().lstrip("#")
    if not raw:
        return "", ""
    if "-" in raw:
        number, _, code = raw.partition("-")
    elif "_" in raw:
        number, _, code = raw.partition("_")
    else:
        number, code = raw, ""
    return number.upper().strip(), code.strip()


def claim_order(customer: TelegramCustomer, order_number: str, code: str):
    """
    Пытается привязать заказ к клиенту. Возвращает (результат, заказ|None).

    Побочный эффект успеха: все прочие заказы с тем же телефоном, у которых
    ещё нет владельца, тоже переходят к этому клиенту — так история появляется
    сразу целиком, а не по одному заказу.
    """
    from orders.models import Order

    if customer.is_blocked():
        return BLOCKED, None

    order = (
        Order.objects.prefetch_related("items")
        .filter(order_number__iexact=(order_number or "").lstrip("#"))
        .first()
    )
    if not order:
        # Несуществующий номер — тоже попытка перебора, считаем её неудачной.
        customer.register_failure()
        return NOT_FOUND, None

    if order.telegram_customer_id == customer.id:
        customer.register_success()
        return ALREADY_MINE, order

    if order.telegram_customer_id is not None:
        return TAKEN, None

    expected = phone_suffix(order.customer_phone)
    # Пустой expected означает заказ без нормального телефона — привязать
    # такой по коду нельзя, иначе проверка выродится в «код не нужен».
    if not expected or code != expected:
        customer.register_failure()
        return BAD_CODE, None

    customer.register_success()
    _attach(customer, order)
    return OK, order


def _attach(customer: TelegramCustomer, order):
    """Привязывает заказ и подтягивает историю по тому же номеру телефона."""
    from orders.models import Order

    order.telegram_customer = customer
    order.save(update_fields=["telegram_customer", "updated_at"])

    if not customer.phone:
        customer.phone = order.customer_phone
        customer.save(update_fields=["phone", "last_seen"])

    # Сравниваем по нормализованным цифрам, а не по customer_phone: там могут
    # быть пробелы, «+998» и прочее форматирование, из-за которого поиск по
    # подстроке не находит те же самые заказы.
    tail = order.phone_digits or Order.normalise_phone(order.customer_phone)
    if len(tail) >= 9:
        linked = (
            Order.objects.filter(telegram_customer__isnull=True, phone_digits=tail)
            .exclude(pk=order.pk)
            .update(telegram_customer=customer)
        )
        if linked:
            logger.info("telegram link: +%s прошлых заказов для %s", linked, customer)


def my_orders(customer: TelegramCustomer, limit: int = 10):
    return list(customer.orders.prefetch_related("items").order_by("-created_at")[:limit])


def deep_link_payload(order) -> str:
    """Что подставить в t.me/<bot>?start=… — использует и сайт, и админка."""
    return f"{order.order_number}-{phone_suffix(order.customer_phone)}"
