from django.contrib import admin

from .models import TelegramCustomer


@admin.register(TelegramCustomer)
class TelegramCustomerAdmin(admin.ModelAdmin):
    list_display = ("display_name", "telegram_user_id", "phone", "order_count", "last_seen")
    search_fields = ("username", "first_name", "last_name", "phone", "telegram_user_id")
    list_filter = ("notifications_enabled", "language")
    readonly_fields = ("telegram_user_id", "chat_id", "created_at", "last_seen")

    @admin.display(description="Заказов")
    def order_count(self, obj):
        return obj.orders.count()
