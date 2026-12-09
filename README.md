# Mehfil — Event Management System

Course project for **CSCS342 Web Application Development** (Forman Christian College).

Mehfil is a full-stack web application where **organizers** publish events and follow their ticket sales,
and **attendees** discover events, pay for tickets and get live updates.

**Group members:**

| Roll number | Name |
|---|---|
| 271059546 | Muhammad Saad Anjum |
| 271048221 | Ammar Anjum |

**Live site:** https://mehfil-events-nine.vercel.app (demo accounts and test cards are listed below)

**Project report:** [`Mehfil-Project-Report.pdf`](Mehfil-Project-Report.pdf) shows every mandatory and optional
feature with screenshots taken on the live site.

![Home page](screenshots/01-home.jpg)

## Technology

| Layer | Technology |
|---|---|
| Frontend | React JS (Vite), CSS3, Fetch API, React Router |
| Backend | Django, Django REST Framework |
| Database | SQLite |
| Version control | Git and GitHub |

No UI kit, chart library or state library is used: the styling is one hand-written CSS file, the charts are
drawn with SVG, and shared state uses React Context.

## Features

### Mandatory

| Requirement | How it is implemented | Where |
|---|---|---|
| User authentication (login / register) | Token authentication with DRF. Two roles: attendee and organizer. | `backend/api/views.py`, `frontend/src/AuthContext.jsx`, `pages/Login.jsx`, `pages/Register.jsx` |
| Responsive design | CSS Grid and Flexbox with media queries; mobile menu below 760px. | `frontend/src/index.css` |
| CRUD operations | Organizers create, read, update, cancel and delete events. Attendees create and cancel bookings. | `EventViewSet`, `BookingViewSet`, `pages/EventForm.jsx`, `pages/Dashboard.jsx` |
| API integration | The React app talks to the REST API only through one Fetch wrapper. | `frontend/src/api.js` |
| Database connectivity | Django ORM models stored in SQLite. | `backend/api/models.py` |
| Form validation | Every form is validated in the browser and again on the server; server errors are shown next to the field. | `components/Field.jsx`, `backend/api/serializers.py` |
| Navigation routing | React Router with public, logged-in-only and organizer-only routes, plus a 404 page. | `frontend/src/App.jsx` |
| Error handling | One error format for all API failures, loading / empty / error states with a retry button, an error boundary, toasts. Login is limited to 10 attempts a minute and sign-up emails to 10 an hour per visitor. | `api.js`, `components/Status.jsx`, `App.jsx` |

### Optional (all six)

| Feature | How it is implemented | Where |
|---|---|---|
| Email verification | Registration emails a signed link that expires after 48 hours. Login is refused until the address is verified. | `send_verification`, `verify_email` in `views.py`, `pages/VerifyEmail.jsx` |
| Forgot password | "Forgot your password?" on the login page emails a reset link (Django's password-reset token: it works once and expires after 3 days). The user picks a new password, is logged in, and every other device is logged out. | `forgot_password`, `reset_password` in `views.py`, `pages/ResetPassword.jsx` |
| Payment integration | Card checkout against a built-in sandbox gateway: Luhn check, expiry and CVC validation, approved and declined test cards, transaction id and last four digits saved with the booking. | `backend/api/payments.py`, `pages/EventDetail.jsx` |
| Charts and graphs | Organizer dashboard: revenue-per-day line chart with a hover readout, tickets by event and by category bar charts. | `components/Charts.jsx`, `dashboard` view |
| Real-time notifications | Server-Sent Events. The server pushes each new notification over one open connection; the bell, the toast and the dashboard numbers update without a refresh. | `notification_stream` in `views.py`, `AuthContext.jsx` |
| File uploading | Organizers upload a banner image for an event (type and 2 MB size checks on both sides), with a live preview. | `Event.banner`, `pages/EventForm.jsx` |
| AI / ML features | Content-based recommender: TF-IDF vectors and cosine similarity between the user's taste profile (interests + booked events) and every upcoming event. | `backend/api/recommender.py`, `pages/Home.jsx` |
| Chat assistant (extra) | A chat box for logged-in users: "which event suits me?". Each question is sent to a language-model API together with the upcoming events and the user's interests and bookings, so the answer is about this site and this person. Limited to 30 questions an hour per user. | `backend/api/assistant.py`, `components/Assistant.jsx` |

## Running the project

You need Python 3.12 or newer and Node.js 20 or newer.

### 1. Backend (terminal 1)

```bash
cd backend
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
python manage.py seed             # demo users, 14 events with photos, past bookings
python manage.py runserver
```

The API is now at http://127.0.0.1:8000/api/ and the Django admin at http://127.0.0.1:8000/admin/.

### 2. Frontend (terminal 2)

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**.

If port 8000 is busy, start Django on another port and tell Vite about it:

```bash
python manage.py runserver 8001
BACKEND_URL=http://127.0.0.1:8001 npm run dev
```

### Demo accounts

All passwords are `mehfil123`.

| Role | Email |
|---|---|
| Organizer | `organizer@mehfil.test` |
| Attendee (likes Music and Comedy) | `attendee@mehfil.test` |
| Attendee (likes Technology and Business) | `sana@mehfil.test` |
| Django admin (username `admin`; on a local copy only, the live admin has its own password) | `admin@mehfil.test` |

### Test cards

| Card number | Result |
|---|---|
| `4242 4242 4242 4242` | Payment approved |
| `4000 0000 0000 0002` | Payment declined |

Use any future expiry date (for example `12/30`) and any 3-digit CVC. No real money is involved.

### Email

By default no mail server is needed: the verification email is printed in the Django terminal, and the
"check your inbox" page also shows the link so the flow can be demonstrated.

To send real emails through Gmail, copy `backend/.env.example` to `backend/.env`, fill in a Gmail address
and a Google **app password**, and restart Django.

### Chat assistant

The assistant needs an API key: add `ANTHROPIC_API_KEY=...` to `backend/.env` and restart Django. Without a
key everything else works and the chat box answers "not set up yet".

### Tests

```bash
cd backend
python manage.py test
```

Thirteen tests cover the payment gateway, the recommender, register → verify → login, forgot → reset password, the booking rules
(declined card, capacity, cancellation), event cancellation, the notification stream, owner-only editing,
the banner upload rules (type, and no files left behind), the limit on login attempts and the chat
assistant (with the model's answer replaced by a stand-in).

## How to try each feature

1. **Register and verify** — sign up, open the verification link, and you are logged in. Try logging in before
   verifying to see the block.
2. **Recommendations** — log in as `attendee@mehfil.test`; the home page shows "Recommended for you" with a
   match percentage. Change the interests in the profile and the picks change.
3. **Booking and payment** — open a paid event, pay with the declined card, then with the approved one.
4. **Real-time notifications** — keep the organizer logged in in a second browser (or a private window) on the
   dashboard, then book a ticket as the attendee. The organizer gets a toast within two seconds and the
   dashboard numbers update on their own.
5. **CRUD and file upload** — as the organizer, create an event with a banner image, edit it, then delete it.
   An event that already has bookings cannot be deleted; cancel it instead and the attendees are notified.
6. **Charts** — the organizer dashboard. Move the pointer over the line chart, or focus it and use the arrow keys.
7. **Responsive design** — narrow the window below 760px, or open the site on a phone.

## Project structure

```
backend/
  config/                 Django project (settings, URLs)
  api/
    models.py             User, Category, Event, Booking, Notification
    serializers.py        validation and JSON shapes
    views.py              all API endpoints
    payments.py           sandbox payment gateway
    recommender.py        TF-IDF recommender
    assistant.py          chat assistant (builds the prompt, calls the model API)
    tests.py              automated tests
    management/commands/seed.py   demo data
  seed_images/            photos for the demo events (see CREDITS.md)
frontend/
  src/
    main.jsx, App.jsx     entry point and routes
    api.js                Fetch wrapper and data-loading hook
    AuthContext.jsx       login state, notifications, toasts
    utils.js              formatting and validation helpers
    index.css             all styles
    components/           Navbar, Footer, EventCard, Field, Charts, Status, Assistant
    pages/                one file per page
screenshots/              screenshots of the running application
report/                   source page of the project report (PDF in the root folder)
```

## API overview

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/register/` | Create an account and send the verification email |
| POST | `/api/auth/verify-email/` | Confirm the emailed token and log in |
| POST | `/api/auth/resend-verification/` | Send the link again |
| POST | `/api/auth/forgot-password/` | Email a password-reset link |
| POST | `/api/auth/reset-password/` | Set a new password from the emailed link and log in |
| POST | `/api/auth/login/`, `/api/auth/logout/` | Log in and out |
| GET, PATCH | `/api/auth/me/` | Read and update the profile |
| GET | `/api/categories/` | Event categories |
| GET, POST | `/api/events/` | List (search, filter, sort, paginate) and create events |
| GET, PATCH, DELETE | `/api/events/{id}/` | Read, update, delete one event |
| POST | `/api/events/{id}/cancel/` | Cancel an event and refund its bookings |
| GET | `/api/events/mine/`, `/api/events/{id}/attendees/` | Organizer views |
| GET | `/api/events/recommended/` | AI recommendations for the logged-in user |
| GET, POST | `/api/bookings/` | List my bookings, book and pay |
| POST | `/api/bookings/{id}/cancel/` | Cancel a booking |
| GET | `/api/notifications/`, `/api/notifications/stream/` | Saved notifications and the live stream |
| POST | `/api/notifications/read/` | Mark notifications as read |
| GET | `/api/dashboard/` | Numbers behind the organizer charts |
| POST | `/api/assistant/` | Ask the chat assistant (sends the conversation, returns the reply) |

## Screenshots

| | |
|---|---|
| ![Events](screenshots/02-events-search-filter.jpg) Search, filter, pagination | ![Validation](screenshots/03-form-validation.jpg) Form validation |
| ![Verification](screenshots/04-email-verification.jpg) Email verification | ![Declined](screenshots/05-payment-declined.jpg) Declined payment |
| ![Checkout](screenshots/06-event-detail-booking-payment.jpg) Event page and checkout | ![Bookings](screenshots/07-my-bookings.jpg) My bookings |
| ![Dashboard](screenshots/08-organizer-dashboard-charts.jpg) Dashboard charts | ![Notifications](screenshots/09-realtime-notifications.jpg) Real-time notifications |
| ![Upload](screenshots/10-create-event-file-upload.jpg) Event form with file upload | ![Recommendations](screenshots/11-ai-recommendations.jpg) AI recommendations |
| ![Mobile](screenshots/12-mobile-home-menu.jpg) Mobile layout | ![Errors](screenshots/13-mobile-error-handling.jpg) Error handling |

## Deployment

| Part | Host | Notes |
|---|---|---|
| Frontend | Vercel | Built from `frontend/`. `frontend/vercel.json` forwards `/api` and `/media` to the backend, so the React code is the same as in development. |
| Backend | PythonAnywhere | Django with the same SQLite database and uploaded files on its disk. Verification emails are sent through Gmail. |

The hosted backend reads its settings from `backend/.env` (see `backend/.env.example`): `DEBUG=0`, its own
`SECRET_KEY`, `ALLOWED_HOSTS`, `FRONTEND_URL` and the Gmail login. That file is never committed.

The free PythonAnywhere plan runs one worker, so the hosted copy sets `STREAM_ROUNDS=1`: the notification
stream answers once and the browser asks again every 3 seconds, instead of holding one connection open as it
does in development.

### Walkthrough on the live site

[`screenshots/live/`](screenshots/live/) holds a full walkthrough recorded on the deployed site with two new
accounts: an attendee signs up, verifies by email, gets recommendations, pays (declined, then approved) and
manages bookings, while an organizer signs up, publishes an event with a banner, edits, cancels and deletes
events and follows the dashboard. It also covers the 404 page, the mobile layout and the offline error screen.
`realtime-notification.mp4` in the same folder is a screen recording of two browsers side by side: the attendee
pays on the right and the organizer's dashboard on the left gets the notification and new totals without a refresh.

The report is built from [`report/report.html`](report/report.html); printing that page to PDF from Chrome
(A4, no headers and footers) recreates `Mehfil-Project-Report.pdf`.

## Known limits

- The payment gateway is a simulation made for this project, so no card is ever charged. A real gateway
  (for example Stripe) would replace `charge()` in `backend/api/payments.py`.
- The notification stream holds one server thread per open browser tab, which is fine for a demo but not for
  heavy traffic; Django Channels with Redis is the production route.
- Out of the box `DEBUG` is on and the secret key is a development key; the hosted copy overrides both
  through `backend/.env`.

## Credits

The demo photographs come from Wikimedia Commons under free licences. Authors and licences are listed in
[`backend/seed_images/CREDITS.md`](backend/seed_images/CREDITS.md). The typeface is Figtree (Google Fonts).
