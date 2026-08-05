from rest_framework import serializers

from products.serializers import StrictFieldsMixin
from .models import DeliveryZone, PaymentMethod, ShopSettings


class DeliveryZoneSerializer(StrictFieldsMixin, serializers.ModelSerializer):
    class Meta:
        model = DeliveryZone
        fields = ["id", "name", "districts", "fee", "time_estimate", "active", "order"]


class PaymentMethodSerializer(StrictFieldsMixin, serializers.ModelSerializer):
    """
    `secret_key` is write_only — it goes in, it never comes back out. The admin
    panel shows `has_secret` instead, so a stored credential is never delivered
    to a browser and never appears in a response body.

    Sending "" leaves the stored key untouched (see update()); to actually clear
    a key, send null.
    """
    secret_key = serializers.CharField(
        write_only=True, required=False, allow_blank=True, allow_null=True
    )
    has_secret = serializers.SerializerMethodField()

    class Meta:
        model = PaymentMethod
        fields = ["id", "name", "emoji", "description", "active", "merchant_id",
                  "service_id", "secret_key", "has_secret", "fee", "test_mode", "order"]

    def get_has_secret(self, obj):
        return bool(obj.secret_key)

    def update(self, instance, validated_data):
        if "secret_key" in validated_data:
            value = validated_data["secret_key"]
            if value is None:
                validated_data["secret_key"] = ""      # explicit clear
            elif value == "":
                validated_data.pop("secret_key")       # blank means "keep current"
        return super().update(instance, validated_data)


class ShopSettingsSerializer(StrictFieldsMixin, serializers.ModelSerializer):
    class Meta:
        model = ShopSettings
        fields = ["name", "tagline", "phone", "whatsapp", "telegram_bot", "telegram_channel",
                  "instagram", "address", "work_hours", "min_order", "free_delivery_from",
                  "default_delivery_fee", "max_orders_per_day", "delivery_note", "updated_at"]
        read_only_fields = ["updated_at"]
