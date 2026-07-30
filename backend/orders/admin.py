from django.contrib import admin
from .models import Order, OrderItem


class OrderItemInline(admin.TabularInline):
    model = OrderItem
    extra = 0
    readonly_fields = ["line_total"]


@admin.register(Order)
class OrderAdmin(admin.ModelAdmin):
    list_display = ["order_number", "customer_name", "customer_phone", "status", "payment_method", "total", "created_at"]
    list_filter = ["status", "payment_method", "is_gift", "delivery_time"]
    search_fields = ["order_number", "customer_name", "customer_phone"]
    list_editable = ["status"]
    readonly_fields = ["order_number", "subtotal", "total", "created_at", "updated_at"]
    inlines = [OrderItemInline]
    ordering = ["-created_at"]
