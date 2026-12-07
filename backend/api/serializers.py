from django.contrib.auth.password_validation import validate_password
from django.utils import timezone
from rest_framework import serializers

from .models import Booking, Category, Event, Notification, User


class CategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ['id', 'name']


class RegisterSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source='first_name', max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, validators=[validate_password])

    class Meta:
        model = User
        fields = ['name', 'email', 'password', 'role', 'interests']

    def validate_email(self, value):
        value = value.lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError('An account with this email already exists.')
        return value

    def create(self, data):
        interests = data.pop('interests', [])
        user = User.objects.create_user(username=data['email'], **data)
        user.interests.set(interests)
        return user


class UserSerializer(serializers.ModelSerializer):
    name = serializers.CharField(source='first_name', max_length=150)

    class Meta:
        model = User
        fields = ['id', 'name', 'email', 'role', 'email_verified', 'interests']
        read_only_fields = ['email', 'role', 'email_verified']


class EventSerializer(serializers.ModelSerializer):
    organizer_name = serializers.CharField(source='organizer.first_name', read_only=True)
    category_name = serializers.CharField(source='category.name', read_only=True)
    tickets_sold = serializers.IntegerField(read_only=True)
    seats_left = serializers.IntegerField(read_only=True)

    class Meta:
        model = Event
        fields = ['id', 'title', 'description', 'category', 'category_name', 'venue', 'city',
                  'starts_at', 'price', 'capacity', 'banner', 'is_cancelled', 'organizer',
                  'organizer_name', 'tickets_sold', 'seats_left']
        read_only_fields = ['organizer', 'is_cancelled']

    def validate_starts_at(self, value):
        if value <= timezone.now():
            raise serializers.ValidationError('The event must start in the future.')
        return value

    def validate_capacity(self, value):
        if self.instance and value < self.instance.tickets_sold:
            raise serializers.ValidationError(
                f'{self.instance.tickets_sold} tickets are already sold; capacity cannot go below that.')
        return value

    def validate_banner(self, value):
        if value and value.size > 2 * 1024 * 1024:
            raise serializers.ValidationError('Banner image must be smaller than 2 MB.')
        # the form promises these three types; Pillow alone would also let GIF, BMP, TIFF... through
        if value and value.image.format not in ('JPEG', 'PNG', 'WEBP'):
            raise serializers.ValidationError('Banner must be a JPG, PNG or WebP image.')
        return value


class BookingSerializer(serializers.ModelSerializer):
    event = EventSerializer(read_only=True)
    attendee_name = serializers.CharField(source='user.first_name', read_only=True)
    attendee_email = serializers.CharField(source='user.email', read_only=True)

    class Meta:
        model = Booking
        fields = ['id', 'event', 'quantity', 'total', 'status', 'code', 'card_last4',
                  'created_at', 'attendee_name', 'attendee_email']


class BookingCreateSerializer(serializers.Serializer):
    event = serializers.PrimaryKeyRelatedField(queryset=Event.objects.all())
    quantity = serializers.IntegerField(min_value=1, max_value=10)
    card_number = serializers.CharField(required=False, allow_blank=True)
    card_expiry = serializers.CharField(required=False, allow_blank=True)
    card_cvc = serializers.CharField(required=False, allow_blank=True)


class NotificationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Notification
        fields = ['id', 'message', 'link', 'is_read', 'created_at']


class ChatMessageSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=['user', 'assistant'])
    content = serializers.CharField(max_length=4000)


class ChatSerializer(serializers.Serializer):
    messages = ChatMessageSerializer(many=True, allow_empty=False, max_length=12)

    def validate_messages(self, messages):
        question = messages[-1]
        if messages[0]['role'] != 'user' or question['role'] != 'user':
            raise serializers.ValidationError('The conversation must start and end with your message.')
        if len(question['content']) > 500:
            raise serializers.ValidationError('Please keep your question under 500 characters.')
        return messages
