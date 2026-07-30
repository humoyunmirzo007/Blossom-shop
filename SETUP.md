# Blossom — Setup Guide
# ======================

## Files included
- BlossomShop.jsx        ← customer-facing storefront (React component)
- BlossomAdmin.jsx       ← admin dashboard (React component)
- blossom_backend.zip    ← full Django REST API + Telegram bot
- SETUP.md               ← this file


## 1. Frontend (BlossomShop.jsx / BlossomAdmin.jsx)

Both are plain React components (no build config needed if you drop them
into an existing React/Vite/Next project). They use only inline styles
and the browser fetch API — no extra npm packages required.

To run standalone, scaffold a React app and drop the file in:

    npm create vite@latest blossom -- --template react
    cd blossom
    # replace src/App.jsx with BlossomShop.jsx content
    npm install
    npm run dev

BlossomShop.jsx has a toggle at the top:

    const USE_MOCK_API = true;   // ← set to false once your backend is running
    const BASE_URL = "http://localhost:8000/api";

With USE_MOCK_API = true the site works completely standalone with
in-memory mock data — good for UI development without the backend running.
Flip it to false and update BASE_URL once your Django server is live.


## 2. Backend (blossom_backend.zip)

Unzip it, then:

    cd blossom_backend
    python -m venv venv
    source venv/bin/activate        # Windows: venv\Scripts\activate
    pip install -r requirements.txt

    cp .env.example .env
    # edit .env and add your real SECRET_KEY, TELEGRAM_BOT_TOKEN, etc.

    python manage.py makemigrations products orders telegram_bot
    python manage.py migrate
    python manage.py createsuperuser
    python manage.py runserver

Django admin available at: http://localhost:8000/admin/


## 3. Seed initial data (optional)

    python manage.py shell

    >>> from products.models import Category, Product
    >>> Category.objects.create(id='Roses', label='Roses', emoji='🌹', order=1)
    >>> Category.objects.create(id='Bouquets', label='Bouquets', emoji='💐', order=2)
    >>> Category.objects.create(id='Premium', label='Premium', emoji='✨', order=3)
    >>> Category.objects.create(id='Gifts', label='Gifts', emoji='🎁', order=4)
    >>> Product.objects.create(name='Crimson Romance', category_id='Roses',
    ...     price=89000, cost=42000, stock=24, emoji='🌹', is_popular=True,
    ...     description='24 premium red roses wrapped in blush silk paper.')


## 4. Register Telegram webhook (once deployed online)

    curl "https://api.telegram.org/bot<TOKEN>/setWebhook?url=https://yourdomain.com/api/telegram/webhook/"

    # or visit (once your Django server has a public URL):
    https://yourdomain.com/api/telegram/set-webhook/?url=https://yourdomain.com


## API Endpoints
# ===============
GET     /api/products/?active=true              Storefront products
GET     /api/products/?category=Roses            Filter by category
POST    /api/products/                            Create product
PATCH   /api/products/{id}/update_price/          { "price": 95000 }
PATCH   /api/products/{id}/update_stock/          { "stock": 20 }
PATCH   /api/products/{id}/toggle_active/         Flip active flag
PATCH   /api/products/{id}/toggle_popular/        Flip bestseller flag
GET     /api/products/categories/                 List categories

GET     /api/orders/                               List orders
POST    /api/orders/                               Create order
PATCH   /api/orders/{id}/status/                  { "status": "delivering" }
GET     /api/orders/track/{order_number}/          Public order tracking

POST    /api/telegram/webhook/                     Telegram webhook receiver
GET     /api/telegram/set-webhook/?url=...          Register webhook


## Telegram Bot Commands
# =======================
/start                  — Welcome message
/track BL12345          — Customer: track order
/orders                 — Admin: list today's active orders
/stats                  — Admin: revenue stats
/confirm BL12345        — Admin: mark as confirmed
/done BL12345           — Admin: mark as delivered
/cancel BL12345         — Admin: cancel order
