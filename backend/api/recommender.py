"""Content-based event recommender (the AI/ML feature).

Every event becomes a TF-IDF vector built from its title, description, category
and city. The user's "taste profile" is the same kind of vector, built from the
events they booked plus the categories they picked as interests. Events are then
ranked by cosine similarity to that profile.

Note: pure-Python TF-IDF, fine for a few thousand events; switch to
scikit-learn's TfidfVectorizer if the catalogue grows past that.
"""
import math
import re
from collections import Counter

STOP_WORDS = set('a an and are as at be by for from in into is it of on or the this to with you your '
                 'we our will all get that'.split())


def tokens(text):
    return [w for w in re.findall(r'[a-z]+', text.lower()) if w not in STOP_WORDS and len(w) > 2]


def rank(profile_text, docs):
    """docs: {id: text}. Returns [(id, score 0..1)] sorted best first, zero scores dropped."""
    doc_tokens = {key: Counter(tokens(text)) for key, text in docs.items()}
    n = len(docs)
    df = Counter(word for counts in doc_tokens.values() for word in counts)
    idf = {word: math.log((1 + n) / (1 + count)) + 1 for word, count in df.items()}

    def vector(counts):
        return {word: tf * idf[word] for word, tf in counts.items() if word in idf}

    def cosine(a, b):
        dot = sum(weight * b.get(word, 0) for word, weight in a.items())
        norm = math.sqrt(sum(v * v for v in a.values())) * math.sqrt(sum(v * v for v in b.values()))
        return dot / norm if norm else 0

    profile = vector(Counter(tokens(profile_text)))
    scores = [(key, cosine(profile, vector(counts))) for key, counts in doc_tokens.items()]
    return sorted([s for s in scores if s[1] > 0], key=lambda s: -s[1])


def event_text(event):
    # the category is repeated so it weighs more than a single word in the description
    return f'{event.title} {event.description} {event.city} ' + f'{event.category.name} ' * 3
