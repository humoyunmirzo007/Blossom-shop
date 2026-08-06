from rest_framework import serializers
from .models import Order, OrderItem


class OrderItemSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItem
        fields = ["id", "product", "product_name", "product_emoji", "unit_price", "quantity", "line_total"]
        read_only_fields = ["line_total", "product_name", "product_emoji"]


class OrderItemCreateSerializer(serializers.Serializer):
    product_id = serializers.IntegerField()
    quantity = serializers.IntegerField(min_value=1)


class OrderSerializer(serializers.ModelSerializer):
    items = OrderItemSerializer(many=True, read_only=True)

    # Подключён ли клиент к боту — админка рисует по этому полю значок 🔗
    # и понимает, дойдёт ли до человека уведомление о смене статуса.
    telegram_linked = serializers.SerializerMethodField()
    # Payload для ссылки t.me/<bot>?start=… Формат живёт в одном месте
    # (telegram_bot.linking), сайт его не собирает вручную.
    telegram_start = serializers.SerializerMethodField()

    class Meta:
        model = Order
        fields = ["id", "order_number", "status", "customer_name", "customer_phone",
                  "delivery_address", "delivery_time", "payment_method", "payment_status",
                  "is_gift", "gift_recipient_name", "gift_recipient_phone", "gift_message",
                  "subtotal", "delivery_fee", "total", "items",
                  "telegram_linked", "telegram_start", "created_at", "updated_at"]
        read_only_fields = ["order_number", "subtotal", "total", "created_at", "updated_at"]

    def get_telegram_linked(self, obj) -> bool:
        return obj.telegram_customer_id is not None

    def get_telegram_start(self, obj) -> str:
        from telegram_bot.linking import deep_link_payload
        return deep_link_payload(obj)


class OrderCreateSerializer(serializers.Serializer):
    customer_name = serializers.CharField(max_length=200)
    customer_phone = serializers.CharField(max_length=20)
    delivery_address = serializers.CharField()
    delivery_time = serializers.ChoiceField(choices=["asap", "today", "tomorrow"], default="asap")
    payment_method = serializers.ChoiceField(choices=["click", "payme", "uzum", "cash"], default="cash")
    is_gift = serializers.BooleanField(default=False)
    gift_recipient_name = serializers.CharField(max_length=200, required=False, allow_blank=True)
    gift_recipient_phone = serializers.CharField(max_length=20, required=False, allow_blank=True)
    gift_message = serializers.CharField(required=False, allow_blank=True)
    items = OrderItemCreateSerializer(many=True, min_length=1)
    delivery_fee = serializers.IntegerField(default=35000)


class OrderStatusUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=["new", "confirmed", "delivering", "delivered", "cancelled"])
