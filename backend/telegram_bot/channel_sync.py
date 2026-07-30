"""
Channel → site product sync
===========================

The owner posts a photo with a caption in the Telegram channel; the product
appears on the storefront. Editing the caption later updates the same product.

CAPTION FORMAT
--------------
First line is the name. An emoji at the start of it becomes the product icon.
Everything after that can be in any order.

    🌹 Crimson Romance
    89000
    #Roses #хит
    24 премиальные красные розы в шёлковой бумаге.

Explicit keys always win over guessing:

    цена: 89000          price: 89000
    себестоимость: 42000  cost: 42000
    остаток: 24           stock: 24

Hashtags:
    #roses #букеты #premium #gifts   → category (Russian and Uzbek aliases work)
    #хит #bestseller                 → mark as bestseller
    #скрыть #hide                    → take off the storefront

NOTES
-----
* Put the caption on the FIRST photo of an album. Extra photos in the same
  album are ignored — one product keeps one photo.
* Telegram sends no event when a channel post is deleted, so deleting a post
  does NOT remove the product. Edit the caption and add #скрыть instead.
* Prices are whole UZS. "89 000", "89.000" and "89,000" all read as 89000.
"""

import io
import logging
import re

from django.conf import settings
from django.core.files.base import ContentFile
from django.db import IntegrityError, transaction

logger = logging.getLogger(__name__)

API = "https://api.telegram.org"

# Numbers below this are treated as prose ("24 роз"), not as a price.
MIN_PRICE = 1000

PRICE_KEYS = ("цена", "price", "narx", "narxi", "стоимость")
COST_KEYS = ("себестоимость", "cost", "закуп", "закупка", "tannarx")
STOCK_KEYS = ("остаток", "stock", "количество", "кол-во", "qty", "soni")

POPULAR_TAGS = {"хит", "хиты", "bestseller", "best", "популярное", "популярно", "top", "топ"}
HIDE_TAGS = {"скрыть", "скрытый", "hide", "hidden", "архив", "черновик", "draft"}

# Maps what the owner is likely to type onto the Category ids that already
# exist in the database (Roses / Bouquets / Premium / Gifts).
CATEGORY_ALIASES = {
    "roses": "Roses", "rose": "Roses", "розы": "Roses", "роза": "Roses",
    "атиргул": "Roses", "atirgul": "Roses",
    "bouquets": "Bouquets", "bouquet": "Bouquets", "букет": "Bouquets",
    "букеты": "Bouquets", "guldasta": "Bouquets", "гулдаста": "Bouquets",
    "premium": "Premium", "премиум": "Premium", "lux": "Premium", "люкс": "Premium",
    "gifts": "Gifts", "gift": "Gifts", "подарок": "Gifts", "подарки": "Gifts",
    "sovga": "Gifts", "совга": "Gifts",
}

_EMOJI_CHARS = (
    "\U0001F300-\U0001FAFF"
    "\U0001F000-\U0001F2FF"
    "☀-➿"
    "⬀-⯿"
    "️"
    "‍"
)
_EMOJI_PREFIX = re.compile(rf"^\s*([{_EMOJI_CHARS}]+)\s*")
_CURRENCY = r"(?:сум|сўм|so['’]?m|uzs|som)?"
_PRICE_ONLY_LINE = re.compile(rf"^\s*\d[\d\s.,]*\s*{_CURRENCY}\s*$", re.I)
_HASHTAG = re.compile(r"#([^\s#]+)")
_ANY_NUMBER = re.compile(r"\d[\d\s.,]*")


# ──────────────────────────────────────────────────────────────────────
# Parsing
# ──────────────────────────────────────────────────────────────────────

def _to_int(raw):
    """'89 000 сум' → 89000. Returns None when there are no digits."""
    digits = re.sub(r"\D", "", raw or "")
    return int(digits) if digits else None


def _find_keyed(text, keys):
    for key in keys:
        m = re.search(rf"^\s*{re.escape(key)}\s*[:=]\s*(.+)$", text, re.I | re.M)
        if m:
            return m.group(1).strip()
    return None


def _strip_keyed_lines(lines):
    """Drop 'цена: 89000' style lines so they don't end up in the description."""
    all_keys = PRICE_KEYS + COST_KEYS + STOCK_KEYS
    pattern = re.compile(rf"^\s*(?:{'|'.join(re.escape(k) for k in all_keys)})\s*[:=]", re.I)
    return [ln for ln in lines if not pattern.match(ln)]


def parse_caption(caption):
    """
    Turn a channel caption into product fields.

    Returns (fields: dict, problems: list[str]). `problems` is empty when the
    caption is usable; otherwise it explains what the owner should fix.
    """
    fields, problems = {}, []
    text = (caption or "").strip()
    if not text:
        return fields, ["подпись пустая"]

    lines = [ln.strip() for ln in text.splitlines() if ln.strip()]

    # ── name + emoji, from the first line ──
    name_line = lines[0]
    m = _EMOJI_PREFIX.match(name_line)
    if m:
        fields["emoji"] = m.group(1)[:10]
        name_line = name_line[m.end():].strip()
    name_line = _HASHTAG.sub("", name_line).strip(" -–—·")
    if name_line:
        fields["name"] = name_line[:200]
    else:
        problems.append("первая строка должна быть названием товара")

    rest = lines[1:]

    # ── tags (searched across the whole caption) ──
    tags = {t.lower().lstrip("#") for t in _HASHTAG.findall(text)}
    # Both flags are always set, never only when the tag is present. Otherwise
    # removing #скрыть from a caption could not bring the product back, and the
    # tag would silently work in one direction only.
    fields["is_popular"] = bool(tags & POPULAR_TAGS)
    fields["is_active"] = not bool(tags & HIDE_TAGS)

    category_tag = None
    for tag in tags - POPULAR_TAGS - HIDE_TAGS:
        if tag in CATEGORY_ALIASES:
            category_tag = CATEGORY_ALIASES[tag]
            break
        category_tag = category_tag or tag
    if category_tag:
        fields["_category_hint"] = category_tag

    # ── price: explicit key, then a number-only line, then any large number ──
    price = _to_int(_find_keyed(text, PRICE_KEYS))
    if price is None:
        for ln in rest:
            if _PRICE_ONLY_LINE.match(ln):
                price = _to_int(ln)
                break
    if price is None:
        for raw in _ANY_NUMBER.findall(text):
            candidate = _to_int(raw)
            if candidate and candidate >= MIN_PRICE:
                price = candidate
                break
    if price and price > 0:
        fields["price"] = price
    else:
        problems.append("не нашёл цену — добавьте строку «цена: 89000»")

    cost = _to_int(_find_keyed(text, COST_KEYS))
    if cost is not None:
        fields["cost"] = cost

    stock = _to_int(_find_keyed(text, STOCK_KEYS))
    fields["stock"] = stock if stock is not None else getattr(settings, "TELEGRAM_DEFAULT_STOCK", 10)

    # ── description: leftover lines, minus the ones already consumed ──
    desc_lines = _strip_keyed_lines(rest)
    desc_lines = [ln for ln in desc_lines if not _PRICE_ONLY_LINE.match(ln)]
    desc_lines = [_HASHTAG.sub("", ln).strip() for ln in desc_lines]
    desc_lines = [ln for ln in desc_lines if ln]
    if desc_lines:
        fields["description"] = "\n".join(desc_lines)

    return fields, problems


# ──────────────────────────────────────────────────────────────────────
# Telegram file download
# ──────────────────────────────────────────────────────────────────────

def _pick_largest_photo(photos):
    return max(photos, key=lambda p: p.get("file_size") or p.get("width") or 0)


def _extract_file_id(post):
    """Returns (file_id, suggested_extension) or (None, None)."""
    if post.get("photo"):
        return _pick_largest_photo(post["photo"])["file_id"], "jpg"
    doc = post.get("document") or {}
    if str(doc.get("mime_type", "")).startswith("image/"):
        ext = doc["mime_type"].split("/")[-1].split("+")[0]
        return doc["file_id"], ext
    return None, None


def download_file(file_id):
    """Fetch a Telegram file. Returns (bytes, file_path) or (None, None)."""
    import requests

    token = settings.TELEGRAM_BOT_TOKEN
    if not token:
        logger.warning("channel_sync: TELEGRAM_BOT_TOKEN is not set")
        return None, None
    try:
        meta = requests.get(f"{API}/bot{token}/getFile",
                            params={"file_id": file_id}, timeout=20)
        meta.raise_for_status()
        path = meta.json()["result"]["file_path"]
        blob = requests.get(f"{API}/file/bot{token}/{path}", timeout=60)
        blob.raise_for_status()
        return blob.content, path
    except Exception as e:
        logger.warning(f"channel_sync: photo download failed: {e}")
        return None, None


def _notify_owner(text):
    """Report the outcome back so the owner knows the post landed."""
    import requests

    token = settings.TELEGRAM_BOT_TOKEN
    chat_id = getattr(settings, "TELEGRAM_ADMIN_CHAT_ID", "")
    if not token or not chat_id:
        return
    try:
        requests.post(f"{API}/bot{token}/sendMessage", timeout=15,
                      json={"chat_id": chat_id, "text": text, "parse_mode": "HTML"})
    except Exception as e:
        logger.warning(f"channel_sync: owner notify failed: {e}")


# ──────────────────────────────────────────────────────────────────────
# Ingestion
# ──────────────────────────────────────────────────────────────────────

def _resolve_category(hint):
    from products.models import Category

    if not hint:
        return None, None
    canonical = CATEGORY_ALIASES.get(hint.lower(), hint)
    cat = (Category.objects.filter(id__iexact=canonical).first()
           or Category.objects.filter(label__iexact=canonical).first())
    if cat:
        return cat, None
    return None, f"категория «{hint}» не найдена — товар попадёт только в «Все»"


def handle_channel_post(update):
    """
    Entry point for a `channel_post` / `edited_channel_post` update.
    Safe to call twice with the same update — it will not duplicate a product.
    Returns a short status string for the log.
    """
    from products.models import Product

    is_edit = "edited_channel_post" in update
    post = update.get("channel_post") or update.get("edited_channel_post") or {}
    chat = post.get("chat") or {}
    chat_id = str(chat.get("id", ""))
    message_id = post.get("message_id")

    if not chat_id or not message_id:
        return "skipped: not a channel post"

    # Only the configured channel may create products. Without this check
    # anyone could add the bot to their own channel and post to your site.
    allowed = str(getattr(settings, "TELEGRAM_CHANNEL_ID", "") or "").strip()
    if allowed:
        username = str(chat.get("username", "") or "")
        if chat_id != allowed and allowed.lstrip("@").lower() != username.lower():
            logger.warning(f"channel_sync: post from unexpected chat {chat_id}, ignored")
            return "skipped: chat not allowed"
    else:
        logger.warning("channel_sync: TELEGRAM_CHANNEL_ID is not set — accepting any channel")

    caption = post.get("caption") or ""
    file_id, ext = _extract_file_id(post)

    # Albums: Telegram sends one update per photo and only one carries the
    # caption. The captionless ones have nothing to describe, so drop them.
    if not caption.strip():
        if post.get("media_group_id"):
            return "skipped: extra photo in album"
        return "skipped: no caption"

    fields, problems = parse_caption(caption)
    if problems:
        _notify_owner(
            "⚠️ <b>Товар не добавлен на сайт</b>\n\n"
            + "\n".join(f"• {p}" for p in problems)
            + "\n\nИсправьте подпись к посту — сайт обновится сам."
        )
        return f"rejected: {'; '.join(problems)}"

    category, cat_warning = _resolve_category(fields.pop("_category_hint", None))

    existing = Product.objects.filter(tg_chat_id=chat_id, tg_message_id=message_id).first()

    # The caption is the source of truth for a channel-managed product: an edit
    # applies every parsed field, including is_active and is_popular. Hiding a
    # product by hand in Django admin will therefore be undone by the next
    # caption edit — hide it with #скрыть in the post instead.
    payload = dict(fields)
    if category is not None:
        payload["category"] = category

    try:
        with transaction.atomic():
            if existing:
                for key, value in payload.items():
                    setattr(existing, key, value)
                existing.save()
                product, created = existing, False
            else:
                product = Product.objects.create(
                    tg_chat_id=chat_id, tg_message_id=message_id, **payload
                )
                created = True
    except IntegrityError:
        # Lost a race with a retried delivery of the same update.
        product = Product.objects.filter(tg_chat_id=chat_id, tg_message_id=message_id).first()
        if not product:
            raise
        created = False

    # Photo last: a failed download should not lose the product itself.
    if file_id and (created or not product.photo):
        content, path = download_file(file_id)
        if content:
            name = f"tg_{chat_id.lstrip('-')}_{message_id}.{(path or '').rsplit('.', 1)[-1] or ext or 'jpg'}"
            product.photo.save(name, ContentFile(content), save=True)
        else:
            _notify_owner(
                f"⚠️ Товар «{product.name}» добавлен, но <b>фото не загрузилось</b>. "
                "Попробуйте отредактировать пост или загрузить фото в админке."
            )

    verb = "обновлён" if (is_edit or not created) else "добавлен на сайт"
    lines = [
        f"✅ <b>{product.name}</b> — {verb}",
        f"💰 {product.price:,} UZS".replace(",", " "),
        f"📦 остаток: {product.stock}",
    ]
    if product.category:
        lines.append(f"🏷 {product.category.label}")
    if product.is_popular:
        lines.append("⭐ отмечен как хит")
    if not product.is_active:
        lines.append("🙈 скрыт со сайта (#скрыть)")
    if cat_warning:
        lines.append(f"⚠️ {cat_warning}")
    _notify_owner("\n".join(lines))

    return f"{'created' if created else 'updated'}: {product.name} (#{product.id})"
