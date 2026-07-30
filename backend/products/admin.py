from django.contrib import admin
from django.utils.html import format_html
from .models import Category, Product


@admin.register(Category)
class CategoryAdmin(admin.ModelAdmin):
    list_display = ["id", "label", "emoji", "order", "active"]
    list_editable = ["order", "active"]


@admin.register(Product)
class ProductAdmin(admin.ModelAdmin):
    list_display = ["thumb", "name", "category", "price", "cost", "stock",
                    "is_popular", "is_active", "from_channel"]
    list_editable = ["price", "stock", "is_popular", "is_active"]
    list_filter = ["category", "is_popular", "is_active"]
    search_fields = ["name", "description"]
    readonly_fields = ["tg_chat_id", "tg_message_id", "preview", "created_at", "updated_at"]
    fieldsets = [
        (None, {"fields": ["name", "category", "description"]}),
        ("Photo", {"fields": ["photo", "preview", "emoji", "gradient"]}),
        ("Pricing", {"fields": ["price", "cost", "stock"]}),
        ("Storefront", {"fields": ["is_popular", "is_active"]}),
        ("Telegram channel", {
            "fields": ["tg_chat_id", "tg_message_id", "created_at", "updated_at"],
            "description": "Set automatically when the product comes from a channel post. "
                           "Editing that post updates this product.",
        }),
    ]

    @admin.display(description="")
    def thumb(self, obj):
        if not obj.photo:
            return format_html('<span style="font-size:20px">{}</span>', obj.emoji)
        return format_html(
            '<img src="{}" style="height:38px;width:38px;object-fit:cover;border-radius:6px">',
            obj.photo.url,
        )

    @admin.display(description="Preview")
    def preview(self, obj):
        if not obj.photo:
            return "— no photo —"
        return format_html(
            '<img src="{}" style="max-height:260px;border-radius:10px">', obj.photo.url
        )

    @admin.display(description="Source", boolean=True)
    def from_channel(self, obj):
        return obj.tg_message_id is not None
