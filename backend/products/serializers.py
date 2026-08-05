from rest_framework import serializers
from .models import Category, Product

MAX_PHOTO_MB = 5
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}


class StrictFieldsMixin:
    """
    Reject request keys the serializer does not know.

    DRF's default is to silently drop unknown keys and still answer 201/200.
    That already cost us real data: the admin form posted cat/desc/grad/pop,
    the server accepted it, and the product was created with no category and
    no description — with no error anywhere. Unknown keys are now a 400.

    Known-but-read-only keys (photo_url, category_id, margin_pct, created_at…)
    are tolerated so a GET → edit → PUT round-trip does not fail.
    """

    def to_internal_value(self, data):
        try:
            keys = set(data.keys())
        except AttributeError:
            return super().to_internal_value(data)
        unknown = keys - set(self.fields)
        if unknown:
            raise serializers.ValidationError(
                {k: ["Unknown field."] for k in sorted(unknown)}
            )
        return super().to_internal_value(data)


class PhotoValidationMixin:
    def validate_photo(self, value):
        if not value:
            return value
        if value.size > MAX_PHOTO_MB * 1024 * 1024:
            raise serializers.ValidationError(
                f"Файл больше {MAX_PHOTO_MB} МБ — сожмите изображение."
            )
        content_type = getattr(value, "content_type", None)
        if content_type and content_type not in ALLOWED_IMAGE_TYPES:
            raise serializers.ValidationError("Допустимы только JPEG, PNG или WebP.")
        return value


class CategorySerializer(StrictFieldsMixin, serializers.ModelSerializer):
    product_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ["id", "label", "emoji", "order", "active", "product_count"]

    def get_product_count(self, obj):
        return obj.products.filter(is_active=True).count()


class ProductSerializer(StrictFieldsMixin, PhotoValidationMixin, serializers.ModelSerializer):
    # category is nullable, so these go through methods rather than a dotted
    # source — a dotted source raises once category is None.
    category_id = serializers.SerializerMethodField()
    category_label = serializers.SerializerMethodField()
    margin_pct = serializers.IntegerField(read_only=True)

    class Meta:
        model = Product
        # `photo` is the model's ImageField, left writable on purpose: it is the
        # only way to attach a picture from the admin panel. On read DRF returns
        # an absolute URL because the viewset puts `request` in the context.
        fields = ["id", "name", "category", "category_id", "category_label", "price", "cost",
                  "stock", "description", "photo", "emoji", "gradient", "is_popular", "is_active",
                  "margin_pct", "tg_message_id", "created_at", "updated_at"]
        extra_kwargs = {
            "category": {"write_only": True, "required": False, "allow_null": True},
            "photo": {"required": False, "allow_null": True},
        }
        read_only_fields = ["tg_message_id"]

    def get_category_id(self, obj):
        return obj.category_id or ""

    def get_category_label(self, obj):
        return obj.category.label if obj.category else ""


class ProductListSerializer(serializers.ModelSerializer):
    """
    Field names here mirror what the storefront reads (`cat`, `desc`, `grad`,
    `pop`) rather than the model's own names. BlossomShop.jsx uses p.desc and
    p.grad directly, so renaming these on the client instead would break the
    mock-API shape it was built against.

    `cost` must stay in this list: the admin panel loads its table from here,
    and without it every product arrives as cost=0 — which the edit form would
    then write back over the real cost price.
    """
    cat = serializers.SerializerMethodField()
    desc = serializers.CharField(source="description", read_only=True)
    grad = serializers.CharField(source="gradient", read_only=True)
    pop = serializers.BooleanField(source="is_popular", read_only=True)
    active = serializers.BooleanField(source="is_active", read_only=True)

    class Meta:
        model = Product
        fields = ["id", "name", "cat", "price", "cost", "stock", "desc", "photo",
                  "emoji", "grad", "pop", "active"]

    def get_cat(self, obj):
        return obj.category_id or ""
