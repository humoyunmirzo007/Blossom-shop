from django.contrib import admin

from .models import DeliveryZone, PaymentMethod, ShopSettings


@admin.register(DeliveryZone)
class DeliveryZoneAdmin(admin.ModelAdmin):
    list_display = ["name", "fee", "time_estimate", "active", "order"]
    list_editable = ["fee", "active", "order"]


@admin.register(PaymentMethod)
class PaymentMethodAdmin(admin.ModelAdmin):
    list_display = ["name", "id", "active", "test_mode", "fee", "has_secret"]
    list_editable = ["active", "test_mode"]

    @admin.display(description="Secret set", boolean=True)
    def has_secret(self, obj):
        return bool(obj.secret_key)


@admin.register(ShopSettings)
class ShopSettingsAdmin(admin.ModelAdmin):
    def has_add_permission(self, request):
        return not ShopSettings.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False
