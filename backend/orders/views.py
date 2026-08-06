from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import OrderingFilter

from .models import Order, OrderItem
from .serializers import OrderSerializer, OrderCreateSerializer, OrderStatusUpdateSerializer
from products.models import Product
from telegram_bot.notifications import notify_new_order, notify_status_change


class OrderViewSet(viewsets.ModelViewSet):
    queryset = Order.objects.prefetch_related("items").all()
    serializer_class = OrderSerializer
    filter_backends = [DjangoFilterBackend, OrderingFilter]
    filterset_fields = ["status", "payment_method", "payment_status", "is_gift"]
    ordering = ["-created_at"]
    http_method_names = ["get", "post", "patch", "head", "options"]

    def create(self, request, *args, **kwargs):
        serializer = OrderCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        subtotal = 0
        resolved_items = []
        for item_data in data["items"]:
            try:
                product = Product.objects.get(id=item_data["product_id"], is_active=True)
            except Product.DoesNotExist:
                return Response({"error": f"Product {item_data['product_id']} not found or inactive"},
                                 status=status.HTTP_400_BAD_REQUEST)
            qty = item_data["quantity"]
            line = product.price * qty
            subtotal += line
            resolved_items.append({
                "product": product, "product_name": product.name, "product_emoji": product.emoji,
                "unit_price": product.price, "quantity": qty, "line_total": line,
            })

        delivery_fee = data.get("delivery_fee", 35000)
        total = subtotal + delivery_fee

        order = Order.objects.create(
            customer_name=data["customer_name"], customer_phone=data["customer_phone"],
            delivery_address=data["delivery_address"], delivery_time=data["delivery_time"],
            payment_method=data["payment_method"], is_gift=data["is_gift"],
            gift_recipient_name=data.get("gift_recipient_name", ""),
            gift_recipient_phone=data.get("gift_recipient_phone", ""),
            gift_message=data.get("gift_message", ""),
            subtotal=subtotal, delivery_fee=delivery_fee, total=total,
        )
        for item in resolved_items:
            OrderItem.objects.create(order=order, **item)

        try:
            notify_new_order(order)
        except Exception:
            pass

        return Response(OrderSerializer(order).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=["patch"], url_path="status")
    def update_status(self, request, pk=None):
        order = self.get_object()
        serializer = OrderStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        old_status = order.status
        new_status = serializer.validated_data["status"]
        order.status = new_status
        order.save(update_fields=["status", "updated_at"])
        try:
            notify_status_change(order, old_status, new_status)
        except Exception:
            pass
        return Response(OrderSerializer(order).data)

    @action(detail=False, methods=["get"], url_path="track/(?P<order_number>[^/.]+)")
    def track(self, request, order_number=None):
        """
        Публичный трекинг заказа: /api/orders/track/BL12345/?phone=7890

        Номера заказов — это BL + пять цифр, то есть их можно перебрать
        скриптом. Без второго фактора эндпоинт отдавал бы имя и время доставки
        любого клиента по перебору, поэтому нужны последние 4 цифры телефона,
        указанного при заказе.
        """
        from telegram_bot.models import phone_suffix

        try:
            order = Order.objects.prefetch_related("items").get(order_number=order_number)
        except Order.DoesNotExist:
            return Response({"error": "Order not found"}, status=status.HTTP_404_NOT_FOUND)

        expected = phone_suffix(order.customer_phone)
        provided = "".join(ch for ch in request.query_params.get("phone", "") if ch.isdigit())[-4:]
        if not expected or provided != expected:
            # Тот же ответ, что и на несуществующий номер: разница в ответах
            # сама по себе подсказала бы, какие номера заказов существуют.
            return Response({"error": "Order not found"}, status=status.HTTP_404_NOT_FOUND)

        delivery_labels = {"asap": "Within 1–2 hours", "today": "Today, 3–4 hours", "tomorrow": "Tomorrow morning"}
        status_labels = {"new": "Received", "confirmed": "Confirmed", "delivering": "On the Way 🚕",
                          "delivered": "Delivered ✅", "cancelled": "Cancelled"}

        return Response({
            "order_number": order.order_number, "status": order.status,
            "status_label": status_labels.get(order.status, order.status),
            "customer_name": order.customer_name,
            "delivery_time": delivery_labels.get(order.delivery_time, order.delivery_time),
            "total": order.total, "payment_method": order.payment_method, "created_at": order.created_at,
            "items": [{"name": i.product_name, "emoji": i.product_emoji, "qty": i.quantity} for i in order.items.all()],
        })
