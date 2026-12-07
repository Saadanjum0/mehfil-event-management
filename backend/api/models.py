from django.contrib.auth.models import AbstractUser
from django.core.validators import MinValueValidator
from django.db import models
from django.db.models import Sum
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils import timezone


class Category(models.Model):
    name = models.CharField(max_length=50, unique=True)

    class Meta:
        ordering = ['name']
        verbose_name_plural = 'categories'

    def __str__(self):
        return self.name


class User(AbstractUser):
    """Login is by email; `username` always holds a copy of the email."""
    ROLES = [('attendee', 'Attendee'), ('organizer', 'Organizer')]

    email = models.EmailField(unique=True)
    role = models.CharField(max_length=10, choices=ROLES, default='attendee')
    email_verified = models.BooleanField(default=False)
    interests = models.ManyToManyField(Category, blank=True)


class Event(models.Model):
    organizer = models.ForeignKey(User, on_delete=models.CASCADE, related_name='events')
    category = models.ForeignKey(Category, on_delete=models.PROTECT, related_name='events')
    title = models.CharField(max_length=120)
    description = models.TextField()
    venue = models.CharField(max_length=120)
    city = models.CharField(max_length=60)
    starts_at = models.DateTimeField()
    price = models.DecimalField(max_digits=8, decimal_places=2, default=0,
                                validators=[MinValueValidator(0)])
    capacity = models.PositiveIntegerField(validators=[MinValueValidator(1)])
    banner = models.ImageField(upload_to='banners/', blank=True)
    is_cancelled = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['starts_at']

    def __str__(self):
        return self.title

    @property
    def tickets_sold(self):
        # note: one query per event; annotate the queryset if lists get big
        return self.bookings.filter(status='confirmed').aggregate(n=Sum('quantity'))['n'] or 0

    @property
    def seats_left(self):
        return self.capacity - self.tickets_sold


@receiver(post_delete, sender=Event)
def remove_banner_file(sender, instance, **kwargs):
    """Deleting an event also deletes its uploaded banner from the disk."""
    if instance.banner:
        instance.banner.delete(save=False)


class Booking(models.Model):
    STATUSES = [('confirmed', 'Confirmed'), ('cancelled', 'Cancelled')]

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='bookings')
    event = models.ForeignKey(Event, on_delete=models.PROTECT, related_name='bookings')
    quantity = models.PositiveIntegerField()
    total = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(max_length=10, choices=STATUSES, default='confirmed')
    code = models.CharField(max_length=12, unique=True)          # shown on the ticket
    card_last4 = models.CharField(max_length=4, blank=True)      # empty for free events
    transaction_id = models.CharField(max_length=40, blank=True)
    created_at = models.DateTimeField(default=timezone.now)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f'{self.code} - {self.event}'


class Notification(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    message = models.CharField(max_length=255)
    link = models.CharField(max_length=120, blank=True)   # frontend route to open
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-id']
