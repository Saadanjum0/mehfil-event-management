from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views

router = DefaultRouter()
router.register('events', views.EventViewSet, basename='event')
router.register('bookings', views.BookingViewSet, basename='booking')

urlpatterns = [
    path('auth/register/', views.register),
    path('auth/login/', views.login),
    path('auth/logout/', views.logout),
    path('auth/verify-email/', views.verify_email),
    path('auth/resend-verification/', views.resend_verification),
    path('auth/forgot-password/', views.forgot_password),
    path('auth/reset-password/', views.reset_password),
    path('auth/me/', views.me),
    path('categories/', views.categories),
    path('notifications/', views.notifications),
    path('notifications/read/', views.read_notifications),
    path('notifications/stream/', views.notification_stream),
    path('dashboard/', views.dashboard),
    path('assistant/', views.ask_assistant),
    path('', include(router.urls)),
]
