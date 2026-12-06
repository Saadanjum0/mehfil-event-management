"""Sandbox card gateway used for ticket payments.

Note: simulated gateway (no real money moves). To go live, replace the body
of charge() with a Stripe PaymentIntent call; nothing else needs to change.

Test cards:  4242 4242 4242 4242 -> approved
             4000 0000 0000 0002 -> declined
"""
import re
import uuid
from datetime import date


class PaymentError(Exception):
    pass


def luhn_ok(number):
    """Checksum every real card number satisfies."""
    digits = [int(d) for d in number][::-1]
    total = sum(digits[0::2]) + sum(sum(divmod(d * 2, 10)) for d in digits[1::2])
    return total % 10 == 0


def charge(amount, number, expiry, cvc, today=None):
    """Charge `amount` to the card. Returns (transaction_id, last4) or raises PaymentError."""
    number = re.sub(r'[\s-]', '', number or '')
    if not re.fullmatch(r'\d{13,19}', number) or not luhn_ok(number):
        raise PaymentError('Card number is not valid.')

    match = re.fullmatch(r'(0[1-9]|1[0-2])\s*/\s*(\d{2})', (expiry or '').strip())
    if not match:
        raise PaymentError('Expiry must look like MM/YY.')
    month, year = int(match[1]), 2000 + int(match[2])
    today = today or date.today()
    if (year, month) < (today.year, today.month):
        raise PaymentError('This card has expired.')

    if not re.fullmatch(r'\d{3,4}', cvc or ''):
        raise PaymentError('CVC must be 3 or 4 digits.')
    if number == '4000000000000002':
        raise PaymentError('Your card was declined by the bank.')

    return f'txn_{uuid.uuid4().hex[:20]}', number[-4:]
