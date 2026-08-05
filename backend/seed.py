"""
Seed script — run with:
  venv/bin/python seed.py
"""
import os
import django

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "blossom.settings")
django.setup()

from products.models import Category, Product

# --- Categories ---
cats = [
    {"id": "Roses",    "label": "Roses",     "emoji": "🌹", "order": 1},
    {"id": "Bouquets", "label": "Bouquets",  "emoji": "💐", "order": 2},
    {"id": "Premium",  "label": "Premium",   "emoji": "✨", "order": 3},
    {"id": "Gifts",    "label": "Gifts",     "emoji": "🎁", "order": 4},
]
for c in cats:
    obj, created = Category.objects.get_or_create(id=c["id"], defaults=c)
    print(f"{'✅ Created' if created else '⏭  Exists '} category: {obj.label}")

# --- Products ---
GRADS = {
    "Roses1":    "linear-gradient(140deg,#FAE0E8,#EFA8BC)",
    "Roses2":    "linear-gradient(140deg,#FCDDE8,#EAA8BC)",
    "Roses3":    "linear-gradient(140deg,#FCDEE8,#F2B0C4)",
    "Roses4":    "linear-gradient(140deg,#FAE8E4,#F2A8A0)",
    "Bouquets1": "linear-gradient(140deg,#F2F0EA,#DDD8D0)",
    "Bouquets2": "linear-gradient(140deg,#FAF4D0,#F0E098)",
    "Bouquets3": "linear-gradient(140deg,#EAE4F8,#C8B8F0)",
    "Premium1":  "linear-gradient(140deg,#F8E0EC,#DCA0B8)",
    "Premium2":  "linear-gradient(140deg,#EAD8F8,#C0A0E8)",
    "Gifts1":    "linear-gradient(140deg,#FAE8D4,#EEB898)",
    "Gifts2":    "linear-gradient(140deg,#FAF0D4,#E8C880)",
    "Gifts3":    "linear-gradient(140deg,#F8EAF8,#E4BAE0)",
}

products = [
    {"name": "Crimson Romance",  "cat": "Roses",    "price": 89000,  "cost": 42000,  "stock": 24, "desc": "24 premium red roses wrapped in blush silk paper.",            "emoji": "🌹", "grad": GRADS["Roses1"],    "pop": True},
    {"name": "Pink Velvet",      "cat": "Roses",    "price": 105000, "cost": 55000,  "stock": 18, "desc": "Mixed pink and coral roses with a luxury satin ribbon bow.",    "emoji": "🌸", "grad": GRADS["Roses2"],    "pop": True},
    {"name": "Peony Cloud",      "cat": "Roses",    "price": 125000, "cost": 72000,  "stock": 8,  "desc": "Lush soft-blush peonies — a bouquet that whispers luxury.",     "emoji": "💐", "grad": GRADS["Roses3"],    "pop": False},
    {"name": "Classic Red",      "cat": "Roses",    "price": 55000,  "cost": 28000,  "stock": 35, "desc": "The timeless gesture — 11 flawless red roses.",                 "emoji": "🌷", "grad": GRADS["Roses4"],    "pop": False},
    {"name": "White Garden",     "cat": "Bouquets", "price": 75000,  "cost": 38000,  "stock": 12, "desc": "White tulips, chamomile and soft eucalyptus.",                  "emoji": "🤍", "grad": GRADS["Bouquets1"], "pop": True},
    {"name": "Sunlit Joy",       "cat": "Bouquets", "price": 82000,  "cost": 45000,  "stock": 20, "desc": "Bold sunflowers with orange ranunculus.",                       "emoji": "🌻", "grad": GRADS["Bouquets2"], "pop": False},
    {"name": "Garden Symphony",  "cat": "Bouquets", "price": 95000,  "cost": 52000,  "stock": 9,  "desc": "Wildflowers in soft lavenders, creams and sage greens.",        "emoji": "💮", "grad": GRADS["Bouquets3"], "pop": False},
    {"name": "Luxury Rose Box",  "cat": "Premium",  "price": 280000, "cost": 140000, "stock": 5,  "desc": "36 Ecuadorian roses in a signature hat box.",                   "emoji": "🎀", "grad": GRADS["Premium1"],  "pop": True},
    {"name": "Orchid Dreams",    "cat": "Premium",  "price": 220000, "cost": 110000, "stock": 7,  "desc": "Rare purple orchids in a handcrafted ceramic vase.",             "emoji": "🌺", "grad": GRADS["Premium2"],  "pop": True},
    {"name": "Teddy & Roses",    "cat": "Gifts",    "price": 145000, "cost": 75000,  "stock": 14, "desc": "Red roses + 40cm plush teddy bear.",                            "emoji": "🧸", "grad": GRADS["Gifts1"],    "pop": True},
    {"name": "Sweet Surprise",   "cat": "Gifts",    "price": 165000, "cost": 88000,  "stock": 10, "desc": "Flowers + Belgian chocolates + personalized card.",             "emoji": "🍫", "grad": GRADS["Gifts2"],    "pop": False},
    {"name": "Birthday Bloom",   "cat": "Gifts",    "price": 135000, "cost": 68000,  "stock": 16, "desc": "Balloon bouquet, fresh flowers and a birthday card.",           "emoji": "🎁", "grad": GRADS["Gifts3"],    "pop": False},
]

for p in products:
    obj, created = Product.objects.get_or_create(
        name=p["name"],
        defaults={
            "category_id": p["cat"],
            "price":       p["price"],
            "cost":        p["cost"],
            "stock":       p["stock"],
            "description": p["desc"],
            "emoji":       p["emoji"],
            "gradient":    p["grad"],
            "is_popular":  p["pop"],
            "is_active":   True,
        }
    )
    print(f"{'✅ Created' if created else '⏭  Exists '} product:  {obj.name}")

# --- Shop configuration ---
from shopconfig.models import DeliveryZone, PaymentMethod, ShopSettings

zones = [
    {"name": "Центр",           "districts": "Юнусабад, Мирзо-Улугбек, Шайхантахур",  "fee": 25000, "time_estimate": "30–60 мин", "order": 1},
    {"name": "Внутренние",      "districts": "Чиланзар, Учтепа, Яккасарай, Яшнобод",  "fee": 35000, "time_estimate": "45–75 мин", "order": 2},
    {"name": "Внешние",         "districts": "Сергели, Бектемир, Кибрай",             "fee": 50000, "time_estimate": "60–90 мин", "order": 3},
]
for z in zones:
    obj, created = DeliveryZone.objects.get_or_create(name=z["name"], defaults=z)
    print(f"{'✅ Created' if created else '⏭  Exists '} zone:     {obj.name}")

# secret_key is deliberately left blank — real gateway keys are entered in the
# admin panel and never checked into the repository.
payments = [
    {"id": "click", "name": "Click",             "emoji": "⚡", "fee": 1.5, "order": 1, "description": "Оплата через приложение Click или картой"},
    {"id": "payme", "name": "Payme",             "emoji": "💳", "fee": 1.2, "order": 2, "description": "Оплата через Payme или картой"},
    {"id": "uzum",  "name": "Uzum Pay",          "emoji": "🛍", "fee": 1.8, "order": 3, "description": "Оплата через Uzum Bank"},
    {"id": "cash",  "name": "Наличными курьеру", "emoji": "💵", "fee": 0,   "order": 4, "description": "Оплата при получении букета", "test_mode": False},
]
for m in payments:
    obj, created = PaymentMethod.objects.get_or_create(id=m["id"], defaults=m)
    print(f"{'✅ Created' if created else '⏭  Exists '} payment:  {obj.name}")

settings_obj = ShopSettings.load()
if not settings_obj.phone:
    settings_obj.phone = "+998 90 123 45 67"
    settings_obj.telegram_bot = "@BlossomTashkentBot"
    settings_obj.address = "Ташкент, Узбекистан"
    settings_obj.delivery_note = "Доставка курьером. Водитель позвонит перед приездом."
    settings_obj.save()
    print("✅ Created settings: shop defaults")
else:
    print("⏭  Exists  settings: shop defaults")

print("\n🌸 Seed complete!")
