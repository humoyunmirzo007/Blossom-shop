from django.db import models
from products.models import Product


class Order(models.Model):
    STATUS_CHOICES = [
        ("new", "New"), ("confirmed", "Confirmed"), ("delivering", "Delivering"),
        ("delivered", "Delivered"), ("cancelled", "Cancelled"),
    ]
    PAYMENT_CHOICES = [
        ("click", "Click"), ("payme", "Payme"), ("uzum", "Uzum Pay"), ("cash", "Cash on Delivery"),
    ]
    DELIVERY_TIME_CHOICES = [
        ("asap", "ASAP (1–2 hrs)"), ("today", "Today (3–4 hrs)"), ("tomorrow", "Tomorrow Morning"),
    ]

    order_number = models.CharField(max_length=20, unique=True)
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default="new")

    customer_name = models.CharField(max_length=200)
    customer_phone = models.CharField(max_length=20)

    delivery_address = models.TextField()
    delivery_time = models.CharField(max_length=20, choices=DELIVERY_TIME_CHOICES, default="asap")

    payment_method = models.CharField(max_length=20, choices=PAYMENT_CHOICES, default="cash")
    payment_status = models.CharField(
        max_length=20,
        choices=[("pending", "Pending"), ("paid", "Paid"), ("failed", "Failed")],
        default="pending",
    )

    is_gift = models.BooleanField(default=False)
    gift_recipient_name = models.CharField(max_length=200, blank=True)
    gift_recipient_phone = models.CharField(max_length=20, blank=True)
    gift_message = models.TextField(blank=True)

    subtotal = models.PositiveIntegerField(default=0)
    delivery_fee = models.PositiveIntegerField(default=35000)
    total = models.PositiveIntegerField(default=0)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.order_number} — {self.customer_name} ({self.status})"

    def save(self, *args, **kwargs):
        if not self.order_number:
            import random
            self.order_number = f"BL{random.randint(10000, 99999)}"
        if not self.total:
            self.total = self.subtotal + self.delivery_fee
        super().save(*args, **kwargs)


class OrderItem(models.Model):
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name="items")
    product = models.ForeignKey(Product, on_delete=models.SET_NULL, null=True)
    product_name = models.CharField(max_length=200)
    product_emoji = models.CharField(max_length=10, default="🌸")
    unit_price = models.PositiveIntegerField()
    quantity = models.PositiveIntegerField(default=1)
    line_total = models.PositiveIntegerField()

    def save(self, *args, **kwargs):
        self.line_total = self.unit_price * self.quantity
        if self.product and not self.product_name:
            self.product_name = self.product.name
            self.product_emoji = self.product.emoji
        super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.product_name} ×{self.quantity}"
