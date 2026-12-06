from django.contrib import admin

from .models import Booking, Category, Event, Notification, User

admin.site.register([User, Category, Event, Booking, Notification])
