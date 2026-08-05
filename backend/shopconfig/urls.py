from django.urls import path, include
from rest_framework.routers import DefaultRouter

from .views import DeliveryZoneViewSet, PaymentMethodViewSet, ShopSettingsView

router = DefaultRouter()
router.register("zones", DeliveryZoneViewSet, basename="deliveryzone")
router.register("payments", PaymentMethodViewSet, basename="paymentmethod")

urlpatterns = [
    path("settings/", ShopSettingsView.as_view(), name="shop-settings"),
    path("", include(router.urls)),
]
