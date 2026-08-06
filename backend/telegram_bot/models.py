"""
Личный кабинет клиента в Telegram.

Одна модель — TelegramCustomer. Она и есть «аккаунт»: бот знает человека по
его telegram_user_id, а заказы ссылаются на него внешним ключом. Всё остальное
(статусы, история, повторный заказ) выводится из этой связи.
"""

from django.db import models
from django.utils import timezone


def phone_suffix(phone: str) -> str:
    """Последние 4 цифры номера — короткий секрет для привязки заказа."""
    digits = "".join(ch for ch in (phone or "") if ch.isdigit())
    return digits[-4:] if len(digits) >= 4 else ""


class TelegramCustomer(models.Model):
    """
    Клиент, который написал боту. Создаётся при первом /start.

    telegram_user_id — это id пользователя, а не чата. В личной переписке они
    совпадают, но полагаться на это нельзя: chat_id хранится отдельно, потому
    что писать уведомления нужно именно в чат.
    """

    telegram_user_id = models.BigIntegerField(unique=True, db_index=True)
    chat_id = models.BigIntegerField()

    username = models.CharField(max_length=64, blank=True)
    first_name = models.CharField(max_length=200, blank=True)
    last_name = models.CharField(max_length=200, blank=True)

    # Заполняется из заказа при первой привязке — по нему подтягиваются
    # остальные заказы того же человека.
    phone = models.CharField(max_length=20, blank=True)

    language = models.CharField(
        max_length=2, choices=[("ru", "Русский"), ("uz", "O'zbekcha")], default="ru"
    )
    notifications_enabled = models.BooleanField(default=True)

    # Защита от перебора номеров заказов: 4 цифры телефона — это всего 10 000
    # вариантов, без счётчика их можно перебрать скриптом за считаные минуты.
    failed_attempts = models.PositiveIntegerField(default=0)
    blocked_until = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    last_seen = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Telegram-клиент"
        verbose_name_plural = "Telegram-клиенты"
        ordering = ["-last_seen"]

    def __str__(self):
        name = (f"{self.first_name} {self.last_name}").strip() or self.username or "—"
        return f"{name} ({self.telegram_user_id})"

    @property
    def display_name(self) -> str:
        return (f"{self.first_name} {self.last_name}").strip() or self.username or "клиент"

    def is_blocked(self) -> bool:
        return bool(self.blocked_until and self.blocked_until > timezone.now())

    def register_failure(self, limit: int = 8, cooldown_minutes: int = 60):
        """Неверный код привязки. После limit попыток — пауза."""
        self.failed_attempts += 1
        if self.failed_attempts >= limit:
            self.blocked_until = timezone.now() + timezone.timedelta(minutes=cooldown_minutes)
            self.failed_attempts = 0
        self.save(update_fields=["failed_attempts", "blocked_until", "last_seen"])

    def register_success(self):
        if self.failed_attempts or self.blocked_until:
            self.failed_attempts = 0
            self.blocked_until = None
            self.save(update_fields=["failed_attempts", "blocked_until", "last_seen"])
