from rest_framework import serializers
from .models import Category, Product


class CategorySerializer(serializers.ModelSerializer):
    product_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ["id", "label", "emoji", "order", "active", "product_count"]

    def get_product_count(self, obj):
        return obj.products.filter(is_active=True).count()


class PhotoUrlMixin:
    def get_photo(self, obj):
        if not obj.photo:
            return None
        request = self.context.get("request")
        url = obj.photo.url
        return request.build_absolute_uri(url) if request else url


class ProductSerializer(PhotoUrlMixin, serializers.ModelSerializer):
    # category is nullable, so these go through methods rather than a dotted
    # source — a dotted source raises once category is None.
    category_id = serializers.SerializerMethodField()
    category_label = serializers.SerializerMethodField()
    margin_pct = serializers.IntegerField(read_only=True)
    photo = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ["id", "name", "category", "category_id", "category_label", "price", "cost",
                  "stock", "description", "photo", "emoji", "gradient", "is_popular", "is_active",
                  "margin_pct", "tg_message_id", "created_at", "updated_at"]
        extra_kwargs = {"category": {"write_only": True, "required": False}}
        read_only_fields = ["tg_message_id"]

    def get_category_id(self, obj):
        return obj.category_id or ""

    def get_category_label(self, obj):
        return obj.category.label if obj.category else ""


class ProductListSerializer(PhotoUrlMixin, serializers.ModelSerializer):
    """
    Field names here mirror what the storefront reads (`cat`, `desc`, `grad`,
    `pop`) rather than the model's own names. BlossomShop.jsx uses p.desc and
    p.grad directly, so renaming these on the client instead would break the
    mock-API shape it was built against.
    """
    cat = serializers.SerializerMethodField()
    desc = serializers.CharField(source="description", read_only=True)
    grad = serializers.CharField(source="gradient", read_only=True)
    pop = serializers.BooleanField(source="is_popular", read_only=True)
    active = serializers.BooleanField(source="is_active", read_only=True)
    photo = serializers.SerializerMethodField()

    class Meta:
        model = Product
        fields = ["id", "name", "cat", "price", "stock", "desc", "photo",
                  "emoji", "grad", "pop", "active"]

    def get_cat(self, obj):
        return obj.category_id or ""
