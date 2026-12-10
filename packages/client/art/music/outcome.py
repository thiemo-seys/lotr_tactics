"""What the Victory and Defeat music share: the orchestra and the call to arms' climb (victory.py, defeat.py)."""

PARTS = {
    'horn': (0, 60, 50, 70),
    'trumpet': (1, 56, 80, 62),
    'brass': (2, 57, 70, 55),  # trombones
    'strings': (3, 44, 40, 60),  # tremolo strings
    'bass': (4, 43, 64, 40),  # contrabass
    'glock': (5, 9, 90, 70),
    'bell': (6, 14, 64, 80),  # tubular bells
    'taiko': (7, 116, 64, 45),
    'timpani': (8, 47, 64, 50),
    'drums': (9, 48, 64, 45),
    'pad': (10, 48, 64, 70),  # string ensemble
    'choir': (11, 52, 64, 80),
}

# The call to arms' dotted climb (fight_start.py), as (step, length) for each note.
CALL = [(0, 3), (3, 1), (4, 3), (7, 1), (8, 8)]


def call(notes):
    return [(n, s, ln) for n, (s, ln) in zip(notes, CALL)]


def tremolo(score, keys, start, length, velocity, rise=0):
    """The strings bowing each note in quick sixteenths, getting louder by `rise` over the run."""
    for i in range(length):
        for key in keys:
            score.note('strings', key, start + i, 1, max(1, velocity + rise * i // max(1, length - 1)), gate=0.95)


def held(score, part, keys, start, length, velocity):
    """A chord held for `length` sixteenths."""
    for key in keys:
        score.note(part, key, start, length, velocity, gate=0.98)
