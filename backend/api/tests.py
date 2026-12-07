"""Run with:  python manage.py test"""
import io
import tempfile
from datetime import date, timedelta
from types import SimpleNamespace
from unittest import mock

from django.core import mail
from django.core.cache import cache
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from django.utils import timezone
from PIL import Image
from rest_framework.authtoken.models import Token
from rest_framework.test import APIClient

from .models import Booking, Category, Event, Notification, User
from .payments import PaymentError, charge
from .recommender import rank

GOOD_CARD = {'card_number': '4242 4242 4242 4242', 'card_expiry': '12/99', 'card_cvc': '123'}


def picture(kind):
    """A tiny image file of the given kind ('PNG', 'GIF', ...) for upload tests."""
    data = io.BytesIO()
    Image.new('RGB', (4, 4)).save(data, kind)
    return SimpleUploadedFile(f'banner.{kind.lower()}', data.getvalue())


class PaymentTests(TestCase):
    def test_valid_card_is_charged(self):
        transaction_id, last4 = charge(100, '4242 4242 4242 4242', '12/30', '123', today=date(2026, 1, 1))
        self.assertTrue(transaction_id.startswith('txn_'))
        self.assertEqual(last4, '4242')

    def test_bad_cards_are_rejected(self):
        for number, expiry, cvc in [('4242 4242 4242 4241', '12/30', '123'),    # fails Luhn
                                    ('4242 4242 4242 4242', '01/20', '123'),    # expired
                                    ('4242 4242 4242 4242', '12/30', '12'),     # short CVC
                                    ('4000 0000 0000 0002', '12/30', '123')]:   # test decline card
            with self.assertRaises(PaymentError):
                charge(100, number, expiry, cvc, today=date(2026, 1, 1))


class RecommenderTests(TestCase):
    def test_similar_events_rank_first(self):
        docs = {1: 'qawwali sufi music concert', 2: 'django react developers meetup', 3: 'football cup'}
        ranked = rank('live music concert band', docs)
        self.assertEqual(ranked[0][0], 1)
        self.assertNotIn(3, [key for key, _ in ranked])


class ApiTests(TestCase):
    def setUp(self):
        cache.clear()    # the login and email limits count requests in the cache
        self.client = APIClient()
        category = Category.objects.create(name='Music')
        organizer = User.objects.create_user('o@x.com', 'o@x.com', 'pass12345', role='organizer',
                                             email_verified=True)
        self.event = Event.objects.create(
            organizer=organizer, category=category, title='Gig', description='Live music',
            venue='Hall', city='Lahore', starts_at=timezone.now() + timedelta(days=3),
            price=500, capacity=3)

    def test_register_verify_login(self):
        details = {'name': 'Ali', 'email': 'Ali@x.com', 'password': 'strong-pass-77', 'role': 'attendee'}
        response = self.client.post('/api/auth/register/', details)
        self.assertEqual(response.status_code, 201)
        self.assertEqual(len(mail.outbox), 1)

        login = {'email': 'ali@x.com', 'password': 'strong-pass-77'}
        self.assertEqual(self.client.post('/api/auth/login/', login).status_code, 403)   # not verified yet

        token = mail.outbox[0].body.split('token=')[1].split()[0]
        self.assertEqual(self.client.post('/api/auth/verify-email/', {'token': token}).status_code, 200)
        self.assertEqual(self.client.post('/api/auth/verify-email/', {'token': 'forged'}).status_code, 400)
        for broken in (123, None):    # not even text: still a clean "invalid link" answer
            response = self.client.post('/api/auth/verify-email/', {'token': broken}, format='json')
            self.assertEqual(response.status_code, 400)
        self.assertIn('token', self.client.post('/api/auth/login/', login).data)

    def test_forgot_and_reset_password(self):
        old_token = Token.objects.create(user=User.objects.get(email='o@x.com'))
        unknown = self.client.post('/api/auth/forgot-password/', {'email': 'nobody@x.com'})
        known = self.client.post('/api/auth/forgot-password/', {'email': 'O@x.com'})
        self.assertEqual(unknown.data['detail'], known.data['detail'])   # no hint who has an account
        self.assertEqual(len(mail.outbox), 1)                             # only the real account got mail

        link = mail.outbox[0].body.split('uid=')[1].split()[0]           # "<uid>&token=<token>"
        uid, token = link.split('&token=')
        reset = lambda password, t=token: self.client.post(
            '/api/auth/reset-password/', {'uid': uid, 'token': t, 'password': password})
        self.assertEqual(reset('new-pass-99', 'forged').status_code, 400)
        self.assertIn('password', reset('123').data)                     # weak password refused
        self.assertIn('token', reset('new-pass-99').data)                # reset logs the user in
        self.assertEqual(reset('other-pass-55').status_code, 400)        # the link works only once
        self.assertFalse(Token.objects.filter(key=old_token.key).exists())   # old sessions logged out
        login = {'email': 'o@x.com', 'password': 'new-pass-99'}
        self.assertIn('token', self.client.post('/api/auth/login/', login).data)

    def test_booking_rules(self):
        attendee = User.objects.create_user('a@x.com', 'a@x.com', 'pass12345', email_verified=True)
        self.client.force_authenticate(attendee)
        book = lambda **extra: self.client.post(
            '/api/bookings/', {'event': self.event.id, 'quantity': 2, **GOOD_CARD, **extra})

        self.assertEqual(book(card_number='4000 0000 0000 0002').status_code, 402)   # declined card
        self.assertEqual(Booking.objects.count(), 0)

        response = book()
        self.assertEqual(response.status_code, 201)
        self.assertEqual(float(response.data['total']), 1000)
        self.assertEqual(self.event.seats_left, 1)
        self.assertEqual(book().status_code, 400)            # only 1 seat left, asked for 2

        self.assertEqual(self.client.post(f'/api/bookings/{response.data["id"]}/cancel/').status_code, 200)
        self.assertEqual(self.event.seats_left, 3)           # seats return to the pool

    def test_cancelling_event_cancels_bookings_and_notifies(self):
        attendee = User.objects.create_user('a@x.com', 'a@x.com', 'pass12345', email_verified=True)
        booking = Booking.objects.create(user=attendee, event=self.event, quantity=1, total=500, code='MH-TEST')
        self.client.force_authenticate(self.event.organizer)
        self.assertEqual(self.client.delete(f'/api/events/{self.event.id}/').status_code, 400)   # has bookings
        self.assertEqual(self.client.post(f'/api/events/{self.event.id}/cancel/').status_code, 200)
        booking.refresh_from_db()
        self.assertEqual(booking.status, 'cancelled')
        self.assertIn('refunded', attendee.notifications.first().message)

    @override_settings(STREAM_ROUNDS=1)
    def test_notification_stream_sends_only_newer_items(self):
        user = self.event.organizer
        old = Notification.objects.create(user=user, message='old')
        Notification.objects.create(user=user, message='new')
        token = Token.objects.create(user=user)
        stream = lambda query: b''.join(APIClient().get(
            f'/api/notifications/stream/{query}', HTTP_AUTHORIZATION=f'Token {token.key}').streaming_content)
        body = stream(f'?after={old.id}')
        self.assertIn(b'"new"', body)
        self.assertNotIn(b'"old"', body)
        self.assertNotIn(b'data:', stream(''))    # no ?after: only what arrives from now on
        self.assertEqual(APIClient().get('/api/notifications/stream/').status_code, 401)

    def test_only_owner_organizer_can_edit(self):
        outsider = User.objects.create_user('b@x.com', 'b@x.com', 'pass12345', role='organizer',
                                            email_verified=True)
        self.client.force_authenticate(outsider)
        response = self.client.patch(f'/api/events/{self.event.id}/', {'title': 'Hijacked'})
        self.assertEqual(response.status_code, 403)

    @override_settings(MEDIA_ROOT=tempfile.mkdtemp())
    def test_banner_must_be_jpg_png_or_webp(self):
        self.client.force_authenticate(self.event.organizer)
        upload = lambda kind: self.client.patch(
            f'/api/events/{self.event.id}/', {'banner': picture(kind)}, format='multipart')
        self.assertIn('banner', upload('GIF').data)      # a real image, but not an allowed type
        self.assertEqual(upload('GIF').status_code, 400)
        self.assertEqual(upload('PNG').status_code, 200)

    @override_settings(MEDIA_ROOT=tempfile.mkdtemp())
    def test_banner_files_do_not_pile_up(self):
        self.client.force_authenticate(self.event.organizer)
        upload = lambda: self.client.patch(
            f'/api/events/{self.event.id}/', {'banner': picture('PNG')}, format='multipart')
        upload()
        first = Event.objects.get(pk=self.event.pk).banner
        upload()                                        # replacing the banner removes the old file
        self.assertFalse(first.storage.exists(first.name))
        second = Event.objects.get(pk=self.event.pk).banner
        self.assertEqual(self.client.delete(f'/api/events/{self.event.id}/').status_code, 204)
        self.assertFalse(second.storage.exists(second.name))   # and deleting the event removes its file

    def test_login_attempts_are_limited(self):
        # the same visitor arriving through a different proxy each time, as on the hosted site
        guess = lambda n: self.client.post('/api/auth/login/', {'email': 'o@x.com', 'password': 'wrong'},
                                           HTTP_X_FORWARDED_FOR=f'203.0.113.7, 10.0.0.{n}')
        self.assertEqual([guess(n).status_code for n in range(10)], [400] * 10)
        self.assertEqual(guess(10).status_code, 429)   # the 11th guess within a minute is refused

    def test_assistant_answers_from_site_data(self):
        ask = lambda *messages: self.client.post('/api/assistant/', {'messages': [
            {'role': role, 'content': content} for role, content in messages]}, format='json')
        self.assertEqual(ask(('user', 'What is on?')).status_code, 401)             # members only
        attendee = User.objects.create_user('a@x.com', 'a@x.com', 'pass12345', first_name='Ali')
        attendee.interests.add(self.event.category)
        self.client.force_authenticate(attendee)
        with mock.patch.dict('os.environ', {'ANTHROPIC_API_KEY': ''}):
            self.assertEqual(ask(('user', 'What is on?')).status_code, 503)         # no key: a clear answer

        answer = SimpleNamespace(stop_reason='end_turn',
                                 content=[SimpleNamespace(type='text', text='Go to Gig, it is live music.')])
        with mock.patch.dict('os.environ', {'ANTHROPIC_API_KEY': 'test'}), \
                mock.patch('api.assistant.anthropic.Anthropic') as client:
            create = client.return_value.beta.messages.create
            create.return_value = answer
            self.assertEqual(ask(('assistant', 'Hello'), ('user', 'Hi')).status_code, 400)   # must start with the user
            self.assertEqual(ask(('user', 'x' * 501)).status_code, 400)                      # question too long
            create.assert_not_called()
            response = ask(('user', 'What suits me?'))
        self.assertEqual(response.data, {'reply': 'Go to Gig, it is live music.',
                                         'events': [{'id': self.event.id, 'title': 'Gig'}]})
        sent = create.call_args.kwargs
        site, person = (block['text'] for block in sent['system'])
        self.assertIn('"Gig" | Music |', site)                  # the model sees the events ...
        self.assertIn('Rs 500 | 3 seats left', site)
        self.assertIn('Ali', person)                            # ... and who is asking
        self.assertIn('Interests: Music.', person)
        self.assertEqual(sent['messages'][-1]['content'], 'What suits me?')
