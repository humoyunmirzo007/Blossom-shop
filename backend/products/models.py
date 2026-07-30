from django.db import models


class Category(models.Model):
    id = models.CharField(max_length=50, primary_key=True)
    label = models.CharField(max_length=100)
    emoji = models.CharField(max_length=10, default="🌸")
    order = models.PositiveIntegerField(default=0)
    active = models.BooleanField(default=True)

    class Meta:
        ordering = ["order"]
        verbose_name_plural = "Categories"

    def __str__(self):
        return f"{self.emoji} {self.label}"


class Product(models.Model):
    name = models.CharField(max_length=200)
    category = models.ForeignKey(Category, on_delete=models.SET_NULL, null=True, related_name="products")
    price = models.PositiveIntegerField(help_text="Price in UZS")
    cost = models.PositiveIntegerField(default=0, help_text="Cost price in UZS")
    stock = models.PositiveIntegerField(default=0)
    description = models.TextField(blank=True)
    photo = models.ImageField(upload_to="products/%Y/%m/", blank=True, null=True)
    emoji = models.CharField(max_length=10, default="🌸")
    gradient = models.CharField(max_length=200, default="linear-gradient(140deg,#FAE0E8,#EFA8BC)")
    is_popular = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    # Link back to the channel post this product came from. Lets an edited
    # caption update the same product instead of creating a second one.
    tg_chat_id = models.CharField(max_length=64, blank=True, db_index=True)
    tg_message_id = models.BigIntegerField(null=True, blank=True, db_index=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-is_popular", "name"]
        constraints = [
            # Telegram retries a webhook until it gets 200, so the same post can
            # arrive twice. This makes a duplicate insert impossible.
            models.UniqueConstraint(
                fields=["tg_chat_id", "tg_message_id"],
                condition=models.Q(tg_message_id__isnull=False),
                name="uniq_product_per_channel_post",
            ),
        ]

    def __str__(self):
        return self.name

    @property
    def margin_pct(self):
        if self.cost and self.price:
            return round((self.price - self.cost) / self.price * 100)
        return 0
