"""Speaking cards: questions and answers on a topic, each with the sound of the German.

A topic is a list of pairs. A pair is a question card and an answer card; each card has the English,
the German and, where we found one, a recording of someone saying that exact sentence.

Where the sounds come from: Tatoeba (tatoeba.org), whose volunteers record sentences, each speaker
under a licence of their choice. Because the app is free, non-profit and has no ads, we may copy the
recordings whose speaker chose CC BY or CC BY-NC (with credit). A speaker who chose no licence
gives us no right to copy: those cards show a link to the recording on Tatoeba and the phone's
German voice plays instead. The same goes for a card with no recording at all.

A recording is stored unaltered under audio/<Tatoeba sentence id>.mp3 and is credited on its card.
Tatoeba does not say whether a speaker is a native German speaker.
"""

from dataclasses import dataclass
from pathlib import Path

AUDIO_DIR = Path(__file__).parent / "audio"
TATOEBA_SENTENCE = "https://tatoeba.org/en/sentences/show/{id}"

# The licences we may copy and play in the app, with the speaker's name on the card.
CC_BY = "CC BY 4.0"
CC_BY_NC = "CC BY-NC 4.0"
EMBEDDABLE = frozenset({CC_BY, CC_BY_NC})


@dataclass(frozen=True)
class Recording:
    """One speaker's recording of a sentence on Tatoeba. `licence` is None when the speaker set
    none: then it is only linked, never copied."""

    sentence_id: int
    speaker: str
    licence: str | None

    @property
    def embedded(self) -> bool:
        return self.licence in EMBEDDABLE

    @property
    def file(self) -> Path:
        return AUDIO_DIR / f"{self.sentence_id}.mp3"

    @property
    def page(self) -> str:
        return TATOEBA_SENTENCE.format(id=self.sentence_id)


@dataclass(frozen=True)
class Elsewhere:
    """Somewhere else the sentence can be heard, for a card we have no recording of."""

    url: str
    label: str


@dataclass(frozen=True)
class Card:
    english: str
    german: str
    recording: Recording | None = None
    elsewhere: Elsewhere | None = None


@dataclass(frozen=True)
class Pair:
    id: str
    question: Card
    answer: Card


@dataclass(frozen=True)
class Topic:
    id: str
    title: str
    subtitle: str
    pairs: tuple[Pair, ...]


# Speakers on Tatoeba, with the licence each chose for their recordings.
def _gretelen(sentence_id: int) -> Recording:
    return Recording(sentence_id, "gretelen", CC_BY_NC)


def _driini(sentence_id: int) -> Recording:
    return Recording(sentence_id, "driini", CC_BY_NC)


def _peschiber(sentence_id: int) -> Recording:
    return Recording(sentence_id, "peschiber", CC_BY_NC)


def _moskytoo(sentence_id: int) -> Recording:
    return Recording(sentence_id, "moskytoo", CC_BY_NC)


def _yeti(sentence_id: int) -> Recording:
    return Recording(sentence_id, "Yeti", CC_BY)


def _trouser(sentence_id: int) -> Recording:
    return Recording(sentence_id, "MisterTrouser", CC_BY)


def _oblomov(sentence_id: int) -> Recording:
    """Oblomov set no licence on any recording, so these are only linked."""
    return Recording(sentence_id, "Oblomov", None)


# Deutsch im Blick (University of Texas, CC BY-NC-ND 3.0) reads whole word lists, not single
# sentences, so it is only linked from the cards whose sentence is in one of its lists.
_ORIGIN_LIST = Elsewhere(
    "https://coerll.utexas.edu/dib/voc.php?k=1&s=4", "Deutsch im Blick, Herkunft (Origin)"
)

_MY_NAME = Card("My name is Tom.", "Ich heiße Tom.", _yeti(1935119))
_FROM_JAPAN = Card("I'm from Japan.", "Ich komme aus Japan.", _oblomov(344961))
_FINE = "I'm fine."
_BYE = Card("Bye!", "Tschüs!", _driini(3366975))

TOPICS: tuple[Topic, ...] = (
    Topic(
        "introductions",
        "Introducing yourself",
        "Your name, where you live, where you are from and your job",
        (
            Pair(
                "intro-name-du",
                Card("What's your name? (du)", "Wie heißt du?", _oblomov(451378)),
                _MY_NAME,
            ),
            Pair(
                "intro-name-sie",
                Card("What's your name? (Sie)", "Wie heißen Sie?", _oblomov(439763)),
                _MY_NAME,
            ),
            Pair(
                "intro-live-du",
                Card("Do you live here? (du)", "Wohnst du hier?", _gretelen(454775)),
                Card("I live here.", "Ich wohne hier.", _yeti(444985)),
            ),
            Pair(
                "intro-from-du",
                Card("Where are you from? (du)", "Woher kommst du?", elsewhere=_ORIGIN_LIST),
                _FROM_JAPAN,
            ),
            Pair(
                "intro-from-sie",
                Card("Where are you from? (Sie)", "Woher kommen Sie?", elsewhere=_ORIGIN_LIST),
                _FROM_JAPAN,
            ),
            Pair(
                "intro-job-du",
                Card("What do you do for a living? (du)", "Was bist du von Beruf?"),
                Card("I'm a student.", "Ich bin Student.", _gretelen(360801)),
            ),
            Pair(
                "intro-job-sie",
                Card("What do you do for a living? (Sie)", "Was sind Sie von Beruf?"),
                Card("I'm a teacher.", "Ich bin Lehrerin.", _gretelen(2461964)),
            ),
        ),
    ),
    Topic(
        "personal-information",
        "Exchanging information",
        "Age, family status, work, a phone number and asking someone to repeat",
        (
            Pair(
                "info-age-du",
                Card("How old are you? (du)", "Wie alt bist du?", _gretelen(480)),
                Card("I'm thirty years old.", "Ich bin dreißig Jahre alt.", _trouser(3386124)),
            ),
            Pair(
                "info-married-du",
                Card("Are you married? (du)", "Bist du verheiratet?", _gretelen(501314)),
                Card("I'm single.", "Ich bin ledig.", _trouser(1551774)),
            ),
            Pair(
                "info-married-sie",
                Card("Are you married? (Sie)", "Sind Sie verheiratet?", _gretelen(424707)),
                Card("I'm married now.", "Ich bin jetzt verheiratet.", _trouser(6784279)),
            ),
            Pair(
                "info-work-sie",
                Card("Do you work? (Sie)", "Arbeiten Sie?", _gretelen(2758445)),
                Card("I work here.", "Ich arbeite hier.", _yeti(825547)),
            ),
            Pair(
                "info-phone-sie",
                Card("Do you have a mobile phone? (Sie)", "Haben Sie ein Handy?", _driini(535431)),
                Card("Here is my number.", "Hier ist meine Nummer.", _gretelen(2810116)),
            ),
            Pair(
                "info-repeat-du",
                Card("I don't understand you. (du)", "Ich verstehe dich nicht.", _driini(975625)),
                Card("Say it again.", "Sage es noch einmal.", _moskytoo(6643135)),
            ),
        ),
    ),
    Topic(
        "greetings",
        "Greetings and goodbyes",
        "Saying hello, asking how someone is, thanking and saying goodbye",
        (
            Pair(
                "greet-hello",
                Card("Hello! (good day)", "Guten Tag!", _gretelen(676082)),
                Card("Hello!", "Hallo!", _oblomov(380701)),
            ),
            Pair(
                "greet-how-du",
                Card("How are you? (du)", "Wie geht es dir?", _oblomov(358124)),
                Card(_FINE, "Es geht mir gut.", _yeti(2705321)),
            ),
            Pair(
                "greet-how-sie",
                Card("How are you? (Sie)", "Wie geht es Ihnen?", _oblomov(373322)),
                Card(_FINE, "Mir geht's gut.", _peschiber(341452)),
            ),
            Pair(
                "greet-thanks",
                Card("Thank you!", "Danke!", _peschiber(397489)),
                Card("You're welcome.", "Bitte.", _gretelen(397483)),
            ),
            Pair(
                "greet-goodbye",
                Card("Goodbye!", "Auf Wiedersehen!", _peschiber(409153)),
                _BYE,
            ),
            Pair(
                "greet-later",
                Card("See you later!", "Bis später!", _driini(367027)),
                _BYE,
            ),
        ),
    ),
)

BY_ID = {topic.id: topic for topic in TOPICS}
EMBEDDED_FILES = {
    card.recording.sentence_id: card.recording.file
    for topic in TOPICS
    for pair in topic.pairs
    for card in (pair.question, pair.answer)
    if card.recording is not None and card.recording.embedded
}
