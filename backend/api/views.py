import json
import smtplib
import time
import uuid
from datetime import timedelta

from django.conf import settings
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core import signing
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import F, Max, Q, Sum
from django.db.models.functions import Coalesce, TruncDate
from django.http import JsonResponse, StreamingHttpResponse
from django.utils import timezone
from rest_framework import mixins, viewsets
from rest_framework.authtoken.models import Token
from rest_framework.decorators import action, api_view, permission_classes, throttle_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.filters import OrderingFilter, SearchFilter
from rest_framework.permissions import SAFE_METHODS, AllowAny, BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle, SimpleRateThrottle, UserRateThrottle

from . import assistant
from .models import Booking, Category, Event, Notification, User
from .payments import PaymentError, charge
from .recommender import event_text, rank
from .serializers import (BookingCreateSerializer, BookingSerializer, CategorySerializer,
                          ChatSerializer, EventSerializer, NotificationSerializer,
                          RegisterSerializer, UserSerializer)

VERIFY_SALT = 'verify-email'
VERIFY_MAX_AGE = 60 * 60 * 48   # verification links work for 48 hours


def notify(user, message, link=''):
    Notification.objects.create(user=user, message=message, link=link)


# ---------------------------------------------------------------- auth

# Limits per visitor; the rates are in settings.REST_FRAMEWORK.
class VisitorThrottle(AnonRateThrottle):
    def get_ident(self, request):
        # Behind the hosts' proxies the visitor is the first address in X-Forwarded-For.
        # The rest of that header names the proxies and changes from request to request,
        # so counting on the whole header never reaches the limit.
        forwarded = request.META.get('HTTP_X_FORWARDED_FOR', '')
        return (forwarded.split(',')[0].strip() or request.META.get('HTTP_X_REAL_IP')
                or request.META.get('REMOTE_ADDR', ''))


class LoginThrottle(VisitorThrottle):
    scope = 'login'     # slows down password guessing


class EmailThrottle(VisitorThrottle):
    scope = 'email'     # register and resend each send an email

def send_verification(user):
    """Email a signed link. Returns the response body for the API call."""
    token = signing.dumps(user.pk, salt=VERIFY_SALT)
    url = f'{settings.FRONTEND_URL}/verify-email?token={token}'
    body = {'detail': f'We sent a verification link to {user.email}.'}
    try:
        send_mail(
            'Verify your Mehfil account',
            f'Hi {user.first_name},\n\nWelcome to Mehfil! Confirm your email address by opening '
            f'this link:\n\n{url}\n\nThe link expires in 48 hours.',
            None, [user.email])
    except (smtplib.SMTPException, OSError):
        body['detail'] = 'Your account exists but the email could not be sent. Try "Resend" in a minute.'
    if settings.EMAIL_IS_CONSOLE:
        # Development only: no real mail server, so hand the link to the UI as well.
        body['dev_verify_url'] = url
    return body


def auth_response(user):
    token, _ = Token.objects.get_or_create(user=user)
    return Response({'token': token.key, 'user': UserSerializer(user).data})


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([EmailThrottle])
def register(request):
    serializer = RegisterSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    return Response(send_verification(serializer.save()), status=201)


@api_view(['POST'])
@permission_classes([AllowAny])
def verify_email(request):
    try:
        # str(): a token that is not text (a number, null) is just another bad link, not a crash
        pk = signing.loads(str(request.data.get('token') or ''), salt=VERIFY_SALT, max_age=VERIFY_MAX_AGE)
        user = User.objects.get(pk=pk)
    except (signing.BadSignature, User.DoesNotExist):
        raise ValidationError({'detail': 'This verification link is invalid or has expired.'})
    if not user.email_verified:
        user.email_verified = True
        user.save(update_fields=['email_verified'])
        notify(user, f'Welcome to Mehfil, {user.first_name}! Your email is verified.', '/events')
    return auth_response(user)


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([EmailThrottle])
def resend_verification(request):
    user = User.objects.filter(email__iexact=request.data.get('email', ''), email_verified=False).first()
    if user:
        return Response(send_verification(user))
    return Response({'detail': 'If that account needs verifying, a new link is on its way.'})


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([EmailThrottle])
def forgot_password(request):
    """Email a link for choosing a new password. The answer is the same whether or not an
    account uses the email, so the form cannot be used to find out who has an account."""
    body = {'detail': 'If an account uses that email, a link to reset the password is on its way.'}
    user = User.objects.filter(email__iexact=str(request.data.get('email', ''))).first()
    if user:
        # Django's reset token: it stops working once the password changes (so each link
        # works once) and after PASSWORD_RESET_TIMEOUT (3 days)
        url = (f'{settings.FRONTEND_URL}/reset-password?uid={user.pk}'
               f'&token={default_token_generator.make_token(user)}')
        try:
            send_mail(
                'Reset your Mehfil password',
                f'Hi {user.first_name},\n\nSomeone asked to reset the password of your Mehfil account. '
                f'Choose a new password by opening this link:\n\n{url}\n\nThe link works once and expires '
                f'in 3 days. If you did not ask for it, ignore this email: your password stays the same.',
                None, [user.email])
        except (smtplib.SMTPException, OSError):
            pass    # same answer as for an unknown email; the user can ask again
        if settings.EMAIL_IS_CONSOLE:
            body['dev_reset_url'] = url    # development only, like dev_verify_url
    return Response(body)


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([LoginThrottle])
def reset_password(request):
    uid = str(request.data.get('uid') or '')
    user = User.objects.filter(pk=uid).first() if uid.isdigit() else None
    if not user or not default_token_generator.check_token(user, str(request.data.get('token') or '')):
        raise ValidationError({'detail': 'This reset link is invalid, expired or already used. Ask for a new one.'})
    password = str(request.data.get('password') or '')
    try:
        validate_password(password, user)
    except DjangoValidationError as error:
        raise ValidationError({'password': error.messages})
    user.set_password(password)
    user.email_verified = True    # opening the emailed link proves the address is theirs
    user.save()
    Token.objects.filter(user=user).delete()    # log out every device that used the old password
    return auth_response(user)


@api_view(['POST'])
@permission_classes([AllowAny])
@throttle_classes([LoginThrottle])
def login(request):
    email = str(request.data.get('email', '')).lower()
    user = authenticate(request, username=email, password=request.data.get('password', ''))
    if user is None:
        raise ValidationError({'detail': 'Incorrect email or password.'})
    if not user.email_verified:
        return Response({'detail': 'Please verify your email before logging in.',
                         'code': 'email_not_verified'}, status=403)
    return auth_response(user)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def logout(request):
    request.auth.delete()
    return Response(status=204)


@api_view(['GET', 'PATCH'])
@permission_classes([IsAuthenticated])
def me(request):
    if request.method == 'PATCH':
        serializer = UserSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
    return Response(UserSerializer(request.user).data)


# ---------------------------------------------------------------- events

@api_view(['GET'])
@permission_classes([AllowAny])
def categories(request):
    return Response(CategorySerializer(Category.objects.all(), many=True).data)


class IsOrganizerOwnerOrReadOnly(BasePermission):
    """Anyone can read; only verified organizers create; only the owner edits."""

    def has_permission(self, request, view):
        return request.method in SAFE_METHODS or (
            request.user.is_authenticated and request.user.role == 'organizer')

    def has_object_permission(self, request, view, event):
        return request.method in SAFE_METHODS or event.organizer_id == request.user.id


class EventViewSet(viewsets.ModelViewSet):
    serializer_class = EventSerializer
    permission_classes = [IsOrganizerOwnerOrReadOnly]
    filter_backends = [SearchFilter, OrderingFilter]
    search_fields = ['title', 'description', 'venue', 'city', 'category__name']
    ordering_fields = ['starts_at', 'price']

    def get_queryset(self):
        events = Event.objects.select_related('category', 'organizer')
        if self.action == 'list':   # public listing: upcoming, active events only
            events = events.filter(is_cancelled=False, starts_at__gte=timezone.now())
            category = self.request.query_params.get('category', '')
            if category.isdigit():
                events = events.filter(category_id=category)
        return events

    def perform_create(self, serializer):
        serializer.save(organizer=self.request.user)

    def perform_update(self, serializer):
        old_banner = serializer.instance.banner.name
        event = serializer.save()
        if old_banner and old_banner != event.banner.name:    # replaced: drop the old file
            event.banner.storage.delete(old_banner)
        for user in User.objects.filter(bookings__event=event, bookings__status='confirmed').distinct():
            notify(user, f'"{event.title}" was updated by the organizer. Check the latest details.',
                   f'/events/{event.id}')

    def destroy(self, request, *args, **kwargs):
        event = self.get_object()
        if event.bookings.exists():
            raise ValidationError({'detail': 'This event has bookings, so it cannot be deleted. '
                                             'Cancel it instead - attendees will be notified and refunded.'})
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        event = self.get_object()
        event.is_cancelled = True
        event.save(update_fields=['is_cancelled'])
        for booking in event.bookings.filter(status='confirmed').select_related('user'):
            booking.status = 'cancelled'
            booking.save(update_fields=['status'])
            refund = f' Rs {booking.total:,.0f} has been refunded.' if booking.total else ''
            notify(booking.user, f'"{event.title}" has been cancelled by the organizer.{refund}', '/bookings')
        return Response(self.get_serializer(event).data)

    @action(detail=False, permission_classes=[IsAuthenticated])
    def mine(self, request):
        """Every event of the logged-in organizer, including past and cancelled ones."""
        events = self.get_queryset().filter(organizer=request.user).order_by('-starts_at')
        return Response(self.get_serializer(events, many=True).data)

    @action(detail=True)
    def attendees(self, request, pk=None):
        event = self.get_object()
        if event.organizer_id != request.user.id:
            raise PermissionDenied('Only the organizer can see the attendee list.')
        bookings = event.bookings.select_related('user', 'event__category', 'event__organizer')
        return Response(BookingSerializer(bookings, many=True, context={'request': request}).data)

    @action(detail=False, permission_classes=[IsAuthenticated])
    def recommended(self, request):
        """AI recommendations: rank upcoming events against the user's taste profile."""
        user = request.user
        booked = list(Event.objects.filter(bookings__user=user, bookings__status='confirmed')
                      .select_related('category').distinct())
        candidates = {e.id: e for e in
                      Event.objects.filter(is_cancelled=False, starts_at__gte=timezone.now())
                      .exclude(id__in=[e.id for e in booked]).exclude(organizer=user)
                      .select_related('category', 'organizer')}
        profile = ' '.join([event_text(e) for e in booked] +
                           [f'{c.name} ' * 3 for c in user.interests.all()])
        scores = rank(profile, {i: event_text(e) for i, e in candidates.items()})
        ranked = [(i, score) for i, score in scores if score >= 0.1][:4]   # weak matches are noise
        if ranked:
            events = [candidates[i] for i, _ in ranked]
        else:   # nothing known about the user yet: fall back to the most popular events
            events = sorted(candidates.values(), key=lambda e: -e.tickets_sold)[:4]
        data = self.get_serializer(events, many=True).data
        for item, (_, score) in zip(data, ranked):
            item['match'] = round(score * 100)
        return Response({'personalised': bool(ranked), 'results': data})


# ---------------------------------------------------------------- bookings

class BookingViewSet(mixins.ListModelMixin, mixins.RetrieveModelMixin, viewsets.GenericViewSet):
    serializer_class = BookingSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        return (Booking.objects.filter(user=self.request.user)
                .select_related('user', 'event__category', 'event__organizer'))

    def create(self, request):
        serializer = BookingCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        quantity = data['quantity']

        with transaction.atomic():
            event = Event.objects.select_for_update().get(pk=data['event'].pk)
            if event.is_cancelled or event.starts_at <= timezone.now():
                raise ValidationError({'detail': 'This event is no longer open for booking.'})
            if event.organizer_id == request.user.id:
                raise ValidationError({'detail': 'You cannot book tickets for your own event.'})
            if quantity > event.seats_left:
                raise ValidationError({'quantity': [f'Only {event.seats_left} seats are left.']})

            total = event.price * quantity
            transaction_id = last4 = ''
            if total > 0:
                try:
                    transaction_id, last4 = charge(total, data.get('card_number'),
                                                   data.get('card_expiry'), data.get('card_cvc'))
                except PaymentError as error:
                    return Response({'detail': str(error)}, status=402)

            booking = Booking.objects.create(
                user=request.user, event=event, quantity=quantity, total=total,
                code='MH-' + uuid.uuid4().hex[:8].upper(),
                card_last4=last4, transaction_id=transaction_id)

        tickets = f'{quantity} ticket{"s" if quantity > 1 else ""}'
        notify(request.user, f'Booking confirmed: {tickets} for "{event.title}".', '/bookings')
        notify(event.organizer, f'{request.user.first_name} booked {tickets} for "{event.title}".',
               f'/organizer/events/{event.id}/attendees')
        return Response(self.get_serializer(booking).data, status=201)

    @action(detail=True, methods=['post'])
    def cancel(self, request, pk=None):
        booking = self.get_object()
        if booking.status == 'cancelled':
            raise ValidationError({'detail': 'This booking is already cancelled.'})
        if booking.event.starts_at <= timezone.now():
            raise ValidationError({'detail': 'The event has already started, so it cannot be cancelled.'})
        booking.status = 'cancelled'
        booking.save(update_fields=['status'])
        notify(booking.event.organizer,
               f'{request.user.first_name} cancelled a booking for "{booking.event.title}".',
               f'/organizer/events/{booking.event_id}/attendees')
        return Response(self.get_serializer(booking).data)


# ---------------------------------------------------------------- notifications

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def notifications(request):
    items = request.user.notifications.all()
    return Response({'unread': items.filter(is_read=False).count(),
                     'results': NotificationSerializer(items[:20], many=True).data})


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def read_notifications(request):
    request.user.notifications.filter(is_read=False).update(is_read=True)
    return Response(status=204)


def notification_stream(request):
    """Server-Sent Events: pushes each new notification to the browser as it is created.

    Note: every open tab holds one server thread that checks the database every
    2 seconds. Fine for a class demo; move to Django Channels + Redis for real traffic.
    """
    key = request.headers.get('Authorization', '').removeprefix('Token ')
    token = Token.objects.filter(key=key).first()
    if not token:
        return JsonResponse({'detail': 'Invalid token.'}, status=401)
    mine = Notification.objects.filter(user_id=token.user_id)
    # ?after=<id> is the newest notification the browser already has, so nothing
    # is missed between two connections
    after = request.GET.get('after', '')
    last_id = int(after) if after.isdigit() else mine.aggregate(latest=Max('id'))['latest'] or 0

    def events():
        nonlocal last_id
        rounds = settings.STREAM_ROUNDS    # then the browser reconnects
        for round_number in range(rounds):
            for item in mine.filter(id__gt=last_id).order_by('id'):
                last_id = item.id
                yield f'data: {json.dumps(NotificationSerializer(item).data)}\n\n'
            yield ': keep-alive\n\n'
            if round_number < rounds - 1:
                time.sleep(2)

    response = StreamingHttpResponse(events(), content_type='text/event-stream')
    response['Cache-Control'] = 'no-cache'
    return response


# ---------------------------------------------------------------- organizer dashboard

@api_view(['GET'])
@permission_classes([IsAuthenticated])
def dashboard(request):
    """Numbers behind the organizer's charts."""
    if request.user.role != 'organizer':
        raise PermissionDenied('Only organizers have a dashboard.')
    events = request.user.events.all()
    sales = Booking.objects.filter(event__organizer=request.user, status='confirmed')
    totals = sales.aggregate(tickets=Sum('quantity'), revenue=Sum('total'))

    today = timezone.localdate()
    days = [today - timedelta(days=n) for n in range(13, -1, -1)]
    per_day = {row['day']: row for row in
               sales.filter(created_at__date__gte=days[0]).annotate(day=TruncDate('created_at'))
               .values('day').annotate(revenue=Sum('total'), tickets=Sum('quantity'))}

    confirmed = Q(bookings__status='confirmed')
    return Response({
        'totals': {
            'events': events.count(),
            'upcoming': events.filter(is_cancelled=False, starts_at__gte=timezone.now()).count(),
            'tickets': totals['tickets'] or 0,
            'revenue': float(totals['revenue'] or 0),
        },
        'daily': [{'date': day.isoformat(),
                   'revenue': float(per_day.get(day, {}).get('revenue', 0)),
                   'tickets': per_day.get(day, {}).get('tickets', 0)} for day in days],
        'by_event': list(events.annotate(tickets=Coalesce(Sum('bookings__quantity', filter=confirmed), 0))
                         .order_by('-tickets').values('id', 'title', 'tickets', 'capacity')[:6]),
        'by_category': list(sales.values(name=F('event__category__name'))
                            .annotate(tickets=Sum('quantity')).order_by('-tickets')),
        'recent': BookingSerializer(sales.select_related('user', 'event__category', 'event__organizer')[:5],
                                    many=True, context={'request': request}).data,
    })


# ---------------------------------------------------------------- assistant

class AssistantThrottle(UserRateThrottle):
    scope = 'assistant'          # questions per user


class AssistantDailyCap(SimpleRateThrottle):
    scope = 'assistant_total'    # questions from everybody together: every answer costs money

    def get_cache_key(self, request, view):
        return 'throttle_assistant_total'


@api_view(['POST'])
@permission_classes([IsAuthenticated])
@throttle_classes([AssistantThrottle, AssistantDailyCap])
def ask_assistant(request):
    """Chat with the assistant. The browser keeps the conversation and sends it with each question."""
    serializer = ChatSerializer(data=request.data)
    serializer.is_valid(raise_exception=True)
    try:
        reply, events = assistant.answer(request.user, serializer.validated_data['messages'])
    except assistant.AssistantError as error:
        return Response({'detail': str(error)}, status=503)
    return Response({'reply': reply, 'events': [{'id': e.id, 'title': e.title} for e in events]})
