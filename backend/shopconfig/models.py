from django.db import models


class DeliveryZone(models.Model):
    name = models.CharField(max_length=120)
    districts = models.TextField(blank=True, help_text="Comma separated district names")
    fee = models.PositiveIntegerField(default=35000, help_text="Delivery fee in UZS")
    time_estimate = models.CharField(max_length=60, blank=True, default="30–60 min")
    active = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "fee"]

    def __str__(self):
        return f"{self.name} — {self.fee} UZS"


class PaymentMethod(models.Model):
    """
    Gateway configuration.

    `secret_key` is stored here but is never serialised back out — see
    PaymentMethodSerializer. The API has no authentication yet, so returning it
    would hand every Click/Payme credential to anyone who can reach the host.
    """
    id = models.CharField(max_length=30, primary_key=True)
    name = models.CharField(max_length=60)
    emoji = models.CharField(max_length=10, default="💳")
    description = models.CharField(max_length=200, blank=True)
    active = models.BooleanField(default=True)

    merchant_id = models.CharField(max_length=120, blank=True)
    service_id = models.CharField(max_length=120, blank=True)
    secret_key = models.CharField(max_length=255, blank=True)

    fee = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    test_mode = models.BooleanField(default=True)
    order = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["order", "name"]

    def __str__(self):
        return self.name


class ShopSettings(models.Model):
    """Single row of shop-wide settings. Always read through `load()`."""

    SINGLETON_ID = 1

    id = models.PositiveSmallIntegerField(primary_key=True, default=SINGLETON_ID, editable=False)

    name = models.CharField(max_length=120, default="Blossom")
    tagline = models.CharField(max_length=200, blank=True, default="Flowers in Tashkent")
    phone = models.CharField(max_length=40, blank=True)
    whatsapp = models.CharField(max_length=40, blank=True)
    telegram_bot = models.CharField(max_length=80, blank=True, help_text="@BlossomTashkentBot")
    telegram_channel = models.CharField(max_length=80, blank=True, help_text="@blossom_tashkent")
    instagram = models.CharField(max_length=80, blank=True)
    address = models.CharField(max_length=200, blank=True)
    work_hours = models.CharField(max_length=60, blank=True, default="09:00 – 21:00")

    min_order = models.PositiveIntegerField(default=50000)
    free_delivery_from = models.PositiveIntegerField(default=500000)
    default_delivery_fee = models.PositiveIntegerField(default=35000)
    max_orders_per_day = models.PositiveIntegerField(default=30)
    delivery_note = models.TextField(blank=True)

    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Shop settings"
        verbose_name_plural = "Shop settings"

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        # Force the singleton id so a second row cannot be created.
        self.id = self.SINGLETON_ID
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise RuntimeError("ShopSettings is a singleton and cannot be deleted.")

    @classmethod
    def load(cls):
        obj, _ = cls.objects.get_or_create(pk=cls.SINGLETON_ID)
        return obj
