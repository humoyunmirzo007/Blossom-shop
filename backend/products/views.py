from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from django_filters.rest_framework import DjangoFilterBackend
from rest_framework.filters import SearchFilter, OrderingFilter

from .models import Category, Product
from .serializers import CategorySerializer, ProductSerializer, ProductListSerializer


class CategoryViewSet(viewsets.ModelViewSet):
    queryset = Category.objects.all()
    serializer_class = CategorySerializer

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.query_params.get("active"):
            qs = qs.filter(active=True)
        return qs


class ProductViewSet(viewsets.ModelViewSet):
    queryset = Product.objects.select_related("category").all()
    filter_backends = [DjangoFilterBackend, SearchFilter, OrderingFilter]
    filterset_fields = ["category", "is_popular", "is_active"]
    search_fields = ["name", "description"]
    ordering_fields = ["price", "name", "stock", "created_at"]
    ordering = ["-is_popular", "name"]

    def get_serializer_class(self):
        if self.action == "list":
            return ProductListSerializer
        return ProductSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        if self.request.query_params.get("active") == "true":
            qs = qs.filter(is_active=True)
        if self.request.query_params.get("popular") == "true":
            qs = qs.filter(is_popular=True)
        return qs

    @action(detail=True, methods=["patch"], url_path="toggle_active")
    def toggle_active(self, request, pk=None):
        product = self.get_object()
        product.is_active = not product.is_active
        product.save(update_fields=["is_active"])
        return Response({"id": product.id, "is_active": product.is_active})

    @action(detail=True, methods=["patch"], url_path="toggle_popular")
    def toggle_popular(self, request, pk=None):
        product = self.get_object()
        product.is_popular = not product.is_popular
        product.save(update_fields=["is_popular"])
        return Response({"id": product.id, "is_popular": product.is_popular})

    @action(detail=True, methods=["patch"], url_path="update_stock")
    def update_stock(self, request, pk=None):
        product = self.get_object()
        # int() used to sit inside the guard, so a non-numeric value raised
        # ValueError and surfaced as a 500 instead of this 400.
        try:
            stock = int(request.data.get("stock"))
        except (TypeError, ValueError):
            return Response({"error": "Provide a valid stock value >= 0"}, status=status.HTTP_400_BAD_REQUEST)
        if stock < 0:
            return Response({"error": "Provide a valid stock value >= 0"}, status=status.HTTP_400_BAD_REQUEST)
        product.stock = stock
        product.save(update_fields=["stock"])
        return Response({"id": product.id, "stock": product.stock})

    @action(detail=True, methods=["patch"], url_path="update_price")
    def update_price(self, request, pk=None):
        product = self.get_object()
        try:
            price = int(request.data.get("price"))
        except (TypeError, ValueError):
            return Response({"error": "Provide a valid price > 0"}, status=status.HTTP_400_BAD_REQUEST)
        if price <= 0:
            return Response({"error": "Provide a valid price > 0"}, status=status.HTTP_400_BAD_REQUEST)
        product.price = price
        product.save(update_fields=["price"])
        return Response({"id": product.id, "price": product.price})
