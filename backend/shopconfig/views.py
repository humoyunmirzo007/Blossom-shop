from rest_framework import viewsets
from rest_framework.generics import RetrieveUpdateAPIView

from .models import DeliveryZone, PaymentMethod, ShopSettings
from .serializers import (
    DeliveryZoneSerializer, PaymentMethodSerializer, ShopSettingsSerializer,
)


class DeliveryZoneViewSet(viewsets.ModelViewSet):
    queryset = DeliveryZone.objects.all()
    serializer_class = DeliveryZoneSerializer
    pagination_class = None      # a handful of zones; the client expects a plain list

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.query_params.get("active") == "true":
            qs = qs.filter(active=True)
        return qs


class PaymentMethodViewSet(viewsets.ModelViewSet):
    queryset = PaymentMethod.objects.all()
    serializer_class = PaymentMethodSerializer
    pagination_class = None

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.query_params.get("active") == "true":
            qs = qs.filter(active=True)
        return qs


class ShopSettingsView(RetrieveUpdateAPIView):
    """Singleton: GET and PATCH /api/config/settings/ with no id in the URL."""
    serializer_class = ShopSettingsSerializer

    def get_object(self):
        return ShopSettings.load()
