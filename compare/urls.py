from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import (
    SpeciesTraitViewSet, SpeciesComparisonViewSet,
    ComparisonRequestView, CommunityComparisonSubmitView
)

router = DefaultRouter()
router.register(r'traits', SpeciesTraitViewSet, basename='trait')
router.register(r'comparisons', SpeciesComparisonViewSet, basename='comparison')

urlpatterns = [
    path('', include(router.urls)),
    path('request/', ComparisonRequestView.as_view(), name='comparison-request'),
    path('community/', CommunityComparisonSubmitView.as_view(), name='comparison-community'),
]

