"""A1 practice by exam module: the Goethe-Institut's official online model test (Start Deutsch 1),
and some easier listening from other sites.

Only links are stored, never anyone's texts or audio. The same list for everyone; only the "done"
ticks are the learner's own. An item's id is what a tick is saved under, so it must not change.
"""

from dataclasses import dataclass

SITE = "https://bfu.goethe.de/a1_sd1"
SCHUBERT = "https://www.schubert-verlag.de/aufgaben/uebungen_a1"

EASIER = "Easier practice"


@dataclass(frozen=True)
class Item:
    id: str
    title: str
    detail: str
    url: str
    source: str = "Goethe"
    # The heading the item is listed under.
    group: str = "Goethe model test"
    # False opens the phone's browser: Schubert allows links to its pages, not showing them
    # inside something else.
    in_app: bool = True


def _schubert(id: str, title: str, detail: str, page: str) -> Item:
    return Item(
        id,
        title,
        detail,
        f"{SCHUBERT}/{page}",
        source="Schubert Verlag",
        group=EASIER,
        in_app=False,
    )


@dataclass(frozen=True)
class Module:
    key: str
    title: str
    english: str
    items: tuple[Item, ...]


MODULES = (
    Module(
        "listening",
        "Hören",
        "Listening",
        (
            _schubert(
                "schubert-office",
                "The new office",
                "5 questions · right or wrong only",
                "a1_kap2_hoeren1.htm",
            ),
            _schubert(
                "schubert-shop",
                "What things cost",
                "8 short talks · right or wrong only",
                "a1_kap2_hoeren2.htm",
            ),
            _schubert(
                "schubert-hotel",
                "At the hotel reception",
                "8 questions · right or wrong only",
                "a1_kap3_hoeren1.htm",
            ),
            _schubert(
                "schubert-museum",
                "At the museum ticket desk",
                "Fill in numbers · right or wrong only",
                "a1_kap3_hoeren2.htm",
            ),
            Item(
                "kollego-hoeren",
                "Everyday conversations",
                "6 questions · answers and transcript",
                "https://kollego.app/tools/goethe-a1-practice#ga1p-hoeren",
                source="Kollego",
                group=EASIER,
            ),
            Item(
                "hoeren-1",
                "Teil 1: Short conversations",
                "6 questions · answers shown",
                f"{SITE}/hoeren.php#aufgabe1_intro",
            ),
            Item(
                "hoeren-2",
                "Teil 2: Announcements",
                "4 questions · answers shown",
                f"{SITE}/hoeren.php#aufgabe2_intro",
            ),
            Item(
                "hoeren-3",
                "Teil 3: Messages",
                "5 questions · answers shown",
                f"{SITE}/hoeren.php#aufgabe3_intro",
            ),
        ),
    ),
    Module(
        "reading",
        "Lesen",
        "Reading",
        (
            Item(
                "lesen-1",
                "Teil 1: Short messages",
                "5 questions · answers shown",
                f"{SITE}/lesen.php#aufgabe1",
            ),
            Item(
                "lesen-2",
                "Teil 2: Websites",
                "5 questions · answers shown",
                f"{SITE}/lesen.php#aufgabe2",
            ),
            Item(
                "lesen-3",
                "Teil 3: Signs and notices",
                "5 questions · answers shown",
                f"{SITE}/lesen.php#aufgabe3",
            ),
        ),
    ),
    Module(
        "writing",
        "Schreiben",
        "Writing",
        (
            Item(
                "schreiben-1",
                "Teil 1: Fill in a form",
                "5 fields · answers shown",
                f"{SITE}/schreiben.php#aufgabe1",
            ),
            Item(
                "schreiben-2",
                "Teil 2: Write a message",
                "About 30 words · no answer key",
                f"{SITE}/schreiben.php#aufgabe2",
            ),
        ),
    ),
    Module(
        "speaking",
        "Sprechen",
        "Speaking",
        (
            Item(
                "sprechen",
                "Teil 1 to 3: Exam cards",
                "Practise aloud · no answer key",
                f"{SITE}/sprechen.php",
            ),
        ),
    ),
)

BY_ID = {item.id: item for module in MODULES for item in module.items}
