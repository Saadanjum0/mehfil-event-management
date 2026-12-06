"""Fill the database with demo data:  python manage.py seed"""
import random
import uuid
from datetime import timedelta

from django.conf import settings
from django.core.files import File
from django.core.management.base import BaseCommand
from django.utils import timezone

from api.models import Booking, Category, Event, Notification, User

PASSWORD = 'mehfil123'

# background attendees who make up most of the audience in the demo data
CROWD = ['Ali Raza', 'Fatima Noor', 'Usman Tariq', 'Hira Baig', 'Danish Qureshi', 'Ayesha Siddiqui']

CATEGORIES = ['Music', 'Technology', 'Food & Drink', 'Arts & Culture', 'Sports', 'Business', 'Comedy']

# (title, category, venue, city, days from now, hour, price, capacity, organizer index, photo, description)
# photos live in backend/seed_images/ (credits in CREDITS.md there)
EVENTS = [
    ('Sufi Night at the Fort', 'Music', 'Alamgiri Gate Lawn', 'Lahore', 6, 20, 2500, 300, 0, 'sufi',
     'An open-air evening of qawwali and sufi music under the lights of the old fort. Live '
     'ensemble, floor seating with cushions, and chai served through the night.'),
    ('Indie Rooftop Sessions', 'Music', 'The Loft, Gulberg', 'Lahore', 12, 19, 1500, 120, 0, 'indie',
     'Four independent bands play stripped-back acoustic sets on a rooftop. Guitar, vocals and '
     'original songs from the local indie music scene.'),
    ('Lahore Developers Meetup', 'Technology', 'Arfa Software Technology Park', 'Lahore', 4, 18, 0, 150, 1, 'devmeetup',
     'Monthly meetup for software developers. Talks on React, Django and building REST APIs, '
     'followed by networking with engineers from local startups.'),
    ('AI & Machine Learning Summit', 'Technology', 'Expo Centre', 'Lahore', 21, 10, 3500, 400, 1, 'aisummit',
     'A full-day technology conference on artificial intelligence, machine learning and data '
     'science. Keynotes, hands-on coding workshops and a startup demo floor.'),
    ('Street Food Festival', 'Food & Drink', 'Jilani Park', 'Lahore', 9, 16, 500, 800, 0, 'streetfood',
     'Over sixty food stalls serving street food from every province: gol gappay, bun kebab, '
     'chapli kebab, kulfi and fresh sugarcane juice. Live cooking demos all evening.'),
    ('Specialty Coffee Tasting', 'Food & Drink', 'Second Cup Roastery', 'Islamabad', 15, 17, 1800, 30, 0, 'coffee',
     'A guided tasting of single-origin coffee with a champion barista. Learn brewing, cupping '
     'and how roast changes flavour. Small group, tasting flight and dessert included.'),
    ('Miniature Painting Workshop', 'Arts & Culture', 'National College of Arts', 'Lahore', 8, 11, 2000, 25, 1, 'miniature',
     'Learn the traditional art of Mughal miniature painting from a master artist. Brushes, '
     'wasli paper and pigments are provided. Suitable for beginners.'),
    ('Mushaira: An Evening of Urdu Poetry', 'Arts & Culture', 'Alhamra Arts Council', 'Lahore', 18, 19, 800, 250, 1, 'mushaira',
     'Celebrated poets recite ghazal and nazm in a classic mushaira. An evening of Urdu poetry, '
     'literature and culture in the main hall.'),
    ('Five-a-side Futsal Cup', 'Sports', 'Model Town Sports Complex', 'Lahore', 5, 9, 600, 96, 0, 'futsal',
     'Five-a-side football tournament for amateur teams. Group stage in the morning, knockout '
     'matches in the afternoon, trophies and medals for the winners.'),
    ('Margalla Trail Run', 'Sports', 'Trail 5 Car Park', 'Islamabad', 25, 6, 1200, 200, 0, 'trailrun',
     'A 10 km trail running race through the Margalla Hills. Timed race, water stations and a '
     'finisher medal for every runner.'),
    ('Startup Pitch Night', 'Business', 'National Incubation Center', 'Karachi', 11, 18, 1000, 180, 1, 'pitch',
     'Ten early-stage startups pitch to a panel of investors. Learn about fundraising, business '
     'models and growth, then network with founders and venture capital partners.'),
    ('Freelancers Finance Workshop', 'Business', 'Daftarkhwan Downtown', 'Lahore', 14, 15, 0, 60, 1, 'finance',
     'A practical business workshop on invoicing, taxes and pricing for freelancers. Bring your '
     'laptop and leave with a working budget.'),
    ('Stand-up Comedy Night', 'Comedy', 'The Colony', 'Lahore', 7, 21, 1500, 140, 0, 'standup',
     'Six stand-up comedians, one mic. A night of Urdu and English comedy with a headline set '
     'and open-mic spots for brave newcomers.'),
    ('Improv Comedy Jam', 'Comedy', 'T2F', 'Karachi', 20, 20, 900, 80, 0, 'improv',
     'Improvised comedy built entirely from audience suggestions. Fast, silly and different '
     'every time.'),
]


class Command(BaseCommand):
    help = 'Create demo users, events and bookings.'

    def handle(self, *args, **options):
        if Event.objects.exists():
            self.stdout.write('Database already has events - nothing to do.')
            return
        rng = random.Random(342)
        now = timezone.localtime()   # Pakistan time, so "hour" below is the local start hour
        categories = {name: Category.objects.create(name=name) for name in CATEGORIES}

        def user(name, email, role, interests=()):
            account = User.objects.create_user(username=email, email=email, password=PASSWORD,
                                               first_name=name, role=role, email_verified=True)
            account.interests.set([categories[i] for i in interests])
            account.likes = set(interests)
            return account

        organizers = [user('Zara Ahmed', 'organizer@mehfil.test', 'organizer'),
                      user('Bilal Sheikh', 'bilal@mehfil.test', 'organizer')]
        attendees = [user('Hamza Ali', 'attendee@mehfil.test', 'attendee', ['Music', 'Comedy']),
                     user('Sana Malik', 'sana@mehfil.test', 'attendee', ['Technology', 'Business']),
                     user('Omar Farooq', 'omar@mehfil.test', 'attendee', ['Sports', 'Food & Drink']),
                     user('Maryam Iqbal', 'maryam@mehfil.test', 'attendee', ['Arts & Culture'])]
        crowd = [user(name, f'{name.split()[0].lower()}@mehfil.test', 'attendee') for name in CROWD]
        User.objects.create_superuser(username='admin', email='admin@mehfil.test', password=PASSWORD)

        for index, (title, category, venue, city, days, hour, price, capacity, owner, photo,
                    description) in enumerate(EVENTS):
            starts = (now + timedelta(days=days)).replace(hour=hour, minute=0, second=0, microsecond=0)
            event = Event.objects.create(
                organizer=organizers[owner], category=categories[category], title=title,
                description=description, venue=venue, city=city, starts_at=starts,
                price=price, capacity=capacity)
            with open(settings.BASE_DIR / 'seed_images' / f'{photo}.jpg', 'rb') as image:
                event.banner.save(f'{photo}.jpg', File(image))   # copied into media/banners/
            # Each category has two events. A fan of the category has booked the first one;
            # the second is left for the recommender to suggest to them. Everyone else in
            # the audience is one of the background "crowd" accounts.
            fans = [a for a in attendees if category in a.likes]
            # past sales spread over the last two weeks, so the dashboard charts have data
            for n in range(rng.randint(3, 9)):
                buyer = fans[0] if fans and index % 2 == 0 and n == 0 else rng.choice(crowd)
                quantity = rng.randint(1, 4)
                Booking.objects.create(
                    user=buyer, event=event, quantity=quantity, total=price * quantity,
                    code='MH-' + uuid.uuid4().hex[:8].upper(), card_last4='4242' if price else '',
                    created_at=now - timedelta(days=rng.randint(0, 13), hours=rng.randint(0, 23)))

        for organizer in organizers:
            Notification.objects.create(user=organizer, link='/organizer',
                                        message='Your demo events are live. Open the dashboard to see sales.')
        self.stdout.write(self.style.SUCCESS(
            f'Seeded {len(EVENTS)} events. Log in with organizer@mehfil.test or '
            f'attendee@mehfil.test (password: {PASSWORD}).'))
