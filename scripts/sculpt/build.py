"""Builds the sculpted creature atlases end to end.

Usage: python3 scripts/sculpt/build.py <moth|hound|vesper1|vesper2|tamsin|tamsin_field|tamsin_faces|townsfolk|props> [--preview out.png]
Poses are keyframes on named channels; frames between keys are eased. --preview renders a fast half-size contact
sheet and leaves public/ alone.
"""
import json, math, subprocess, sys, tempfile
from pathlib import Path

HERE = Path(__file__).parent
OUT = HERE.parent.parent / "public/assets/sprites"
TAU = math.tau


def key(base, n, *keys):
    """keys: (frame, {channel: value}); channels hold until changed, eased between keys."""
    frames = []
    full, cur = [], dict(base)
    for f, ch in keys:
        cur = {**cur, **ch}
        full.append((f, cur))
    for i in range(n):
        a = max((k for k in full if k[0] <= i), key=lambda k: k[0])
        b = min((k for k in full if k[0] >= i), key=lambda k: k[0], default=a)
        t = 0 if a[0] == b[0] else (i - a[0]) / (b[0] - a[0])
        t = t * t * (3 - 2 * t)
        frames.append({c: a[1][c] + (b[1][c] - a[1][c]) * t for c in a[1]})
    return frames


def loop(n, fn):
    return [fn(i / n) for i in range(n)]


def moth():
    C = "flap bob pitch curl glow sway crumple".split()
    B = dict(flap=.5, bob=0, pitch=0, curl=.15, glow=.6, sway=0, crumple=0)
    return dict(creature="gloom_moth", out="gloom_moth/battle", id="gloom_moth_battle", channels=C, cell=304, unit=256,
        anchor=[152, 260], view=[.02, 1.44, 1.97125, -.62], pitch=.16, anims=dict(
        idle=(10, True, loop(8, lambda t: {**B, "flap": .48 + .34 * math.cos(TAU * t), "bob": .05 * math.sin(TAU * t),
            "glow": .6 + .3 * math.sin(TAU * t), "curl": .15 + .1 * math.sin(TAU * t + .8)})),
        attack=(12, False, key(B, 8, (0, {}), (2, dict(flap=.7, pitch=.22, sway=.16, bob=.02, glow=1)),
            (3, dict(flap=.72, pitch=.26, sway=.18, curl=-.3)), (5, dict(flap=.1, pitch=-.42, sway=-.26, bob=-.24, curl=.9)),
            (7, dict(flap=.6, pitch=0, sway=0, bob=0, curl=.15, glow=.6)))),
        hurt=(10, False, key(B, 4, (0, dict(flap=.1, pitch=.4, sway=.22, crumple=.5, glow=.1)), (1, dict(flap=.2, pitch=.3)),
            (3, dict(flap=.5, pitch=.05, sway=.04, crumple=0, glow=.5)))),
        defeat=(9, False, key(B, 7, (0, dict(pitch=.35, sway=.18, glow=1, crumple=.3)), (2, dict(flap=.6, bob=-.2, pitch=.6, crumple=.6)),
            (4, dict(flap=.3, bob=-.95, pitch=.9, glow=.2, crumple=.9)), (5, dict(flap=-.1, bob=-1.2, pitch=1.15)),
            (6, dict(flap=-.25, bob=-1.25, pitch=1.2, glow=0, crumple=1))))))


def hound():
    C = "nf ff nb fb bob pitch head jaw tail crouch collapse breath thrust".split()
    B = dict(nf=0, ff=.1, nb=0, fb=.1, bob=0, pitch=0, head=0, jaw=0, tail=0, crouch=.08, collapse=0, breath=0, thrust=0)
    return dict(creature="silenced_hound", out="silenced_hound/battle", id="silenced_hound_battle", channels=C, cell=256,
        anchor=[128, 236], view=[.01, 1.15, 1.35, -.45], pitch=.12, anims=dict(
        idle=(8, True, loop(6, lambda t: {**B, "breath": math.sin(TAU * t), "crouch": .1 + .05 * math.sin(TAU * t),
            "head": .06 * math.sin(TAU * t + 1), "tail": .5 * math.sin(TAU * t), "jaw": .12 + .1 * math.sin(TAU * t)})),
        attack=(12, False, key(B, 8, (0, {}), (2, dict(crouch=.75, pitch=.1, thrust=-.4, head=.15, tail=-.6, nb=-.2, fb=-.2)),
            (3, dict(crouch=.2, bob=.22, pitch=-.2, thrust=.5, jaw=.7, nf=.9, ff=.7, nb=-.9, fb=-.7)),
            (4, dict(crouch=0, bob=.3, pitch=-.02, thrust=1, jaw=1.2, head=-.1)),
            (5, dict(crouch=.4, bob=0, pitch=.14, thrust=.8, jaw=0, nf=.5, ff=.3, nb=-.3, fb=-.1, head=.1)),
            (7, dict(crouch=.1, pitch=0, thrust=0, jaw=.1, head=0, nf=0, ff=.1, nb=0, fb=.1, tail=0)))),
        hurt=(10, False, key(B, 4, (0, dict(crouch=.3, pitch=-.14, head=-.5, thrust=-.7, jaw=.8, nf=.5, ff=.3, tail=-.8)),
            (1, dict(crouch=.4)), (3, dict(crouch=.12, pitch=0, head=0, thrust=0, jaw=.1, nf=0, ff=.1, tail=0)))),
        defeat=(8, False, key(B, 7, (0, dict(crouch=.2, pitch=-.16, head=-.6, jaw=1, nf=.5)), (2, dict(crouch=.6, pitch=.16, head=.2, jaw=.3, nf=.2, collapse=.25)),
            (4, dict(crouch=.3, collapse=.8, pitch=.05, head=.3, tail=-.8)), (6, dict(collapse=1, crouch=.1, pitch=.02, head=.42, jaw=.2, tail=-1))))))


VC = "phase sway breath na nr fa fr head glow lean sink shards cloth halo".split()


def vesper1():
    B = dict(phase=0, sway=0, breath=0, na=.25, nr=.2, fa=.45, fr=.1, head=0, glow=.6, lean=0, sink=0, shards=0, cloth=0, halo=0)
    wind = lambda fr: [{**f, "cloth": i / 8, "halo": .065 * i} for i, f in enumerate(fr)]
    return dict(creature="vesper", out="vesper/phase1", id="vesper_phase1", channels=VC, cell=512,
        anchor=[256, 476], view=[-.05, 1.9, 2.14, -.75], pitch=.1, anims=dict(
        idle=(8, True, loop(8, lambda t: {**B, "sway": math.sin(TAU * t), "breath": math.sin(TAU * t + .6), "cloth": t, "halo": t * TAU / 12,
            "na": .25 + .04 * math.sin(TAU * t), "fa": .45 + .04 * math.sin(TAU * t + 1), "head": .04 * math.sin(TAU * t + .5), "glow": .6 + .3 * math.sin(TAU * t)})),
        attack=(12, False, wind(key(B, 8, (0, {}), (3, dict(fa=1.1, fr=-.2, na=.1, nr=-.3, lean=-.07, head=-.12, glow=1)),
            (5, dict(fa=.1, fr=1, na=.35, nr=.8, lean=.12, head=.12)), (7, dict(fa=.45, fr=.1, na=.25, nr=.2, lean=0, head=0, glow=.6))))),
        charge=(8, True, loop(6, lambda t: {**B, "na": .98 + .03 * math.sin(TAU * t), "nr": -.1, "fa": .98 + .03 * math.sin(TAU * t + 1), "fr": -.1, "head": -.16,
            "lean": -.03, "cloth": t, "halo": t * TAU / 12, "glow": .9 + .2 * math.sin(TAU * t)})),
        hurt=(10, False, wind(key(B, 4, (0, dict(lean=-.11, head=-.3, na=.6, fa=.65, nr=-.3, glow=0, sway=1)), (1, {}), (3, dict(lean=0, head=0, na=.25, fa=.45, nr=.2, glow=.6, sway=0))))),
        defeat=(8, False, wind(key(B, 5, (0, dict(lean=-.08, head=-.25, na=.6, fa=.7)), (2, dict(lean=.12, head=.3, na=.15, nr=.4, fa=.2, fr=.4, glow=.2)),
            (4, dict(lean=.17, head=.4, na=.02, nr=.5, fa=.05, fr=.5, glow=0, sink=.06))))) ))


def vesper2():
    B = dict(phase=1, sway=0, breath=0, na=.6, nr=.35, fa=.78, fr=.15, head=.05, glow=.7, lean=.03, sink=0, shards=.7, cloth=0, halo=0)
    wind = lambda fr: [{**f, "cloth": i / 6, "halo": .12 * math.sin(i)} for i, f in enumerate(fr)]
    Q = {**B, "phase": 0, "na": .25, "nr": .2, "fa": .45, "fr": .1, "head": 0, "shards": 0, "lean": 0}
    return dict(creature="vesper", out="vesper/phase2", id="vesper_phase2", channels=VC, cell=512,
        anchor=[256, 476], view=[-.05, 1.9, 2.14, -.75], pitch=.1, anims=dict(
        idle=(9, True, loop(8, lambda t: {**B, "sway": math.sin(TAU * t), "breath": math.sin(TAU * t + .6), "cloth": t, "halo": .16 * math.sin(TAU * t),
            "na": .6 + .06 * math.sin(TAU * t), "fa": .78 + .06 * math.sin(TAU * t + 1), "head": .05 + .06 * math.sin(TAU * t + .5), "glow": .6 + .4 * math.sin(TAU * t)})),
        transform=(9, False, wind(key(Q, 9, (0, dict(head=.35, lean=.1, na=.05, fa=.1)), (2, dict(phase=.12, lean=.13, head=.4, na=.02, fa=.05, glow=1)),
            (4, dict(phase=.6, lean=-.1, head=-.35, na=1.05, fa=1.05, nr=-.2, fr=-.2, shards=.45)), (6, dict(phase=1, shards=1.15, lean=-.08, head=-.3)),
            (8, dict(na=.6, nr=.35, fa=.78, fr=.15, head=.05, lean=.03, shards=.7, glow=.7))))),
        attack=(13, False, wind(key(B, 8, (0, {}), (3, dict(na=1.15, nr=-.3, fa=1.1, fr=-.2, lean=-.09, head=-.2, glow=1, shards=1.1)),
            (5, dict(na=.3, nr=1, fa=.35, fr=1, lean=.15, head=.16, shards=.4)), (7, dict(na=.6, nr=.35, fa=.78, fr=.15, head=.05, lean=.03, shards=.7, glow=.7))))),
        charge=(9, True, loop(6, lambda t: {**B, "na": 1.02 + .04 * math.sin(TAU * t), "nr": -.1, "fa": 1.02 + .04 * math.sin(TAU * t + 1), "fr": -.1, "head": -.22,
            "lean": -.05, "cloth": t, "halo": .2 * math.sin(TAU * t), "glow": 1 + .3 * math.sin(TAU * t), "shards": 1 + .12 * math.sin(TAU * t)})),
        hurt=(10, False, wind(key(B, 4, (0, dict(lean=-.12, head=-.35, na=.85, fa=.95, nr=-.2, glow=0, shards=1.2)), (1, {}),
            (3, dict(lean=.03, head=.05, na=.6, fa=.78, nr=.35, glow=.7, shards=.7))))),
        defeat=(8, False, wind(key(B, 9, (0, dict(lean=-.1, head=-.4, na=1, fa=1.05, shards=1.2, glow=1)), (3, dict(lean=.1, head=.3, na=.4, fa=.4, shards=1.4, glow=.5, sink=.25)),
            (6, dict(lean=.2, head=.55, na=.05, fa=.1, nr=.5, fr=.5, shards=1.8, glow=0, sink=.75)), (8, dict(lean=.26, head=.7, sink=1.15, shards=2.1))))) ))


# --- people -------------------------------------------------------------------------------------------------------
HUMAN = dict(py=0, px=1, lean=2, twist=3, hyaw=4, hpitch=5, htilt=6, rh=7, lh=10, rf=13, lf=16, rfp=19, lfp=20, la=21, lz=22,
    lance=23, grip=24, wind=25, ct=26, lag=27, eye=28, brow=29, mouth=30, smile=31, roll=32, glow=33, gaze=34, browh=35, fit=36,
    hair=37, lift=38, beard=39, hat=40, wide=41, len=42, flare=43, blush=44, shift=45)
STAND = {**{k: 0 for k in HUMAN}, "rh": (.0, .1, .36), "lh": (.1, .0, -.27), "rf": (-.13, 0, .11), "lf": (.13, 0, -.11), "py": -.02,
         "lance": 1, "la": 1.7, "lz": .1, "grip": .14, "wind": .22, "lag": .25, "hyaw": -.1}


def mix(a, b, t):
    return tuple(mix(x, y, t) for x, y in zip(a, b)) if isinstance(a, tuple) else a + (b - a) * t


def act(n, *keys, base=STAND, flow=.13):
    full, cur, out = [], dict(base), []
    for f, ch in keys:
        cur = {**cur, **ch}
        full.append((f, cur))
    for i in range(n):
        a = max((k for k in full if k[0] <= i), key=lambda k: k[0])
        b = min((k for k in full if k[0] >= i), key=lambda k: k[0], default=a)
        t = 0 if a[0] == b[0] else (i - a[0]) / (b[0] - a[0])
        t = t * t * (3 - 2 * t)
        out.append({**{c: mix(a[1][c], b[1][c], t) for c in a[1]}, "ct": i * flow})
    return out


def flat(p):
    v = [0.] * 48
    for k, x in p.items():
        for i, y in enumerate(x if isinstance(x, tuple) else (x,)):
            v[HUMAN[k] + i] = round(float(y), 4)
    return v


def breathe(base, n, amp=1., **wave):
    """Seamless loop: the chest rises, hands follow a beat later, cloth and hair a beat after that."""
    out = []
    for i in range(n):
        s, s2, s3 = (math.sin(TAU * (i / n - d)) for d in (0, .12, .25))
        p = {**base, "py": base["py"] + .008 * amp * s, "lean": base["lean"] + .012 * amp * s, "wind": base["wind"] + .07 * s3, "lag": base["lag"] + .2 * s3, "ct": i / n}
        for h in ("rh", "lh"):
            p[h] = (base[h][0], base[h][1] + .012 * amp * s2, base[h][2])
        for k, a in wave.items():
            p[k] = base[k] + a * s2
        out.append(p)
    return out


READY = {**STAND, "rh": (.14, .2, .24), "lh": (.36, .27, -.02), "la": .12, "lz": -.1, "grip": .12, "lean": .16, "py": -.13, "rf": (-.33, 0, .13), "lf": (.27, 0, -.11),
         "wind": .4, "brow": .5, "hpitch": -.05}


def tamsin():
    R = READY
    back = dict(rh=(-.2, .22, .3), lh=(.16, .3, .0), la=.06, lean=-.04, py=-.19, twist=-.35, rf=(-.36, 0, .13), lf=(.2, 0, -.11), wind=.1, lag=-.3)
    thrust = dict(rh=(.4, .33, .14), grip=.36, lh=(.12, .05, -.3), la=-.04, lean=.38, py=-.24, px=.1, twist=.4, rf=(-.46, 0, .12), lf=(.45, 0, -.1), rfp=-.5, wind=1.1, lag=1.3, mouth=.5, hpitch=-.25)
    hurt = dict(lean=-.24, hpitch=-.3, eye=1, mouth=.6, rh=(.1, .0, .38), lh=(.33, .3, -.25), la=1.25, py=-.08, rf=(-.24, 0, .11), lf=(.2, .02, -.11), wind=.7, lag=1.1, brow=-.7)
    tired = {**STAND, "py": -.17, "lean": .34, "hpitch": .22, "rh": (.42, .24, .12), "lh": (.28, .0, -.1), "la": 1.6, "lz": .0, "grip": .2, "rf": (-.26, 0, .12), "lf": (.25, 0, -.11), "eye": .35, "brow": -.7, "mouth": .25, "wind": .05}
    down = dict(roll=1.47, shift=.82, lift=.13, py=-.02, lean=.0, hpitch=.1, rh=(.1, .05, .36), lh=(.13, .08, -.34), la=1.5, lz=.0, grip=.1, rf=(.02, 0, .12), lf=(.17, .12, -.12), eye=1, mouth=.1, wind=0, lag=0, brow=-.4)
    win = {**STAND, "rh": (.14, .3, .36), "la": 1.57, "lz": .05, "grip": .28, "lh": (.06, -.06, -.24), "smile": 1, "brow": 0, "rf": (-.1, 0, .12), "lf": (.1, 0, -.12), "hyaw": -.35, "wind": .35}
    cast = {**STAND, "rh": (.44, .16, .1), "la": 1.57, "lz": .0, "grip": .34, "lh": (.2, .66, -.34), "glow": .1, "lean": -.03, "rf": (-.2, 0, .12), "lf": (.18, 0, -.11), "brow": .3}
    guard = {**STAND, "rh": (.25, .12, .22), "lh": (.33, .44, -.1), "la": 1.02, "lz": -.25, "grip": -.02, "lean": .08, "py": -.17, "rf": (-.3, 0, .13), "lf": (.24, 0, -.12), "brow": .7, "hpitch": .08}
    return dict(creature="human", out="tamsin/battle", id="tamsin_battle", cell=304, unit=256, anchor=[152, 260], view=[.06, .98, 1.3775, .72], pitch=.1, flat=flat, anims=dict(
        idle=(7, True, breathe(STAND, 6)),
        ready=(8, True, breathe(READY, 6, 1.2)),
        attack_chain=(13, False, act(10, (0, {}), (1, back), (2, {**back, "rh": (-.24, .22, .3)}), (3, thrust), (4, {**thrust, "px": .12}),
            (5, dict(grip=.55, rh=(.2, .55, .3), lh=(.28, .5, -.05), la=1.5, lean=-.02, py=-.1, px=.04, twist=-.2, lf=(.22, 0, -.1), rf=(-.2, 0, .12), rfp=0, wind=.2, hpitch=-.1)),
            (6, dict(rh=(.05, .86, .18), lh=(.2, .8, -.06), la=2.1, lean=-.16, py=-.02, lag=-.4)),
            (7, dict(grip=.2, rh=(.38, .2, .16), lh=(.34, .22, -.06), la=-.5, lean=.42, py=-.22, px=.1, twist=.15, lf=(.42, 0, -.1), rf=(-.34, 0, .12), rfp=-.4, wind=1, lag=1.2)),
            (8, {}), (9, {**R, "px": 0}), base=R)),
        cast=(8, False, act(6, (0, dict(glow=0, lh=(.15, .1, -.26))), (1, dict(lh=(.2, .66, -.34), glow=.05)), (3, dict(glow=.9, eye=1, wind=.8, lag=.9, hpitch=-.12)), (5, dict(glow=.5, eye=0, wind=.5)), base=cast)),
        guard=(7, True, breathe(guard, 4, .7)),
        hurt=(9, False, act(4, (0, hurt), (1, {**hurt, "lean": -.28}), (3, {k: STAND[k] for k in hurt}))),
        low_health=(5, True, breathe(tired, 6, 2.)),
        knocked_out=(9, False, act(5, (0, {**hurt, "lean": -.3}), (1, dict(shift=.15)), (2, {**down, "roll": .75, "shift": .5, "lift": .1, "lag": 1.2, "lf": (.3, .2, -.12)}), (4, down))),
        victory=(8, False, act(8, (0, dict(rh=(.2, .2, .36), la=.9)), (2, dict(rh=(.14, .72, .3), la=1.57, grip=.62, lean=-.06, hpitch=-.2, wind=.7, lag=.8)), (4, {**win, "eye": 1}), (7, {**win, "eye": 0, "blush": 1}), base=win)),
        special=(12, False, act(12, (0, dict(py=-.3, lean=.3, rf=(-.25, 0, .13), lf=(.25, 0, -.11), glow=.1, la=.3)), (1, dict(glow=.4, grip=.3)), (2, dict(glow=0)),
            (3, dict(lift=.1, py=-.04, lean=-.2, rf=(-.34, .2, .12), lf=(.1, .34, -.1), rfp=-.8, lfp=-.5, rh=(-.02, .78, .22), lh=(.22, .84, -.04), la=2.4, grip=.5, glow=0, wind=.1, lag=-.8, mouth=.7)),
            (4, dict(lift=.13, la=2.3)), (6, dict(lift=.06, rh=(.4, .36, .15), grip=.2, lh=(.36, .44, -.04), la=-.62, lean=.34, lf=(.34, .16, -.1), rf=(-.4, .16, .12), wind=1.3, lag=1.5, glow=.8)),
            (7, dict(lift=0, py=-.34, lean=.5, la=-.5, rh=(.36, .16, .16), lh=(.34, .22, -.05), rf=(-.48, 0, .12), lf=(.4, 0, -.1), lfp=0, rfp=-.5, glow=1.4)),
            (9, dict(glow=2., wind=.6, lag=.5)), (11, {**R, "glow": 0}), base=R))))


def tamsin_field():
    C = {**STAND, "la": 1.57, "lz": .0, "grip": .15, "rh": (.27, .1, .22), "lh": (.07, .0, -.27), "rf": (.0, 0, .1), "lf": (.02, 0, -.1), "hyaw": 0}

    def gait(n, A, lift, lean, drop, wind):
        out = []
        for i in range(n):
            t = TAU * i / n
            foot = lambda a, z: (A * math.cos(a) - .02, max(0., -math.sin(a)) * lift, z)
            pitch = lambda a: (-.55 * max(0., -math.sin(a + .5)) + .3 * max(0., math.cos(a)) ** 3) * (A / .3)
            out.append({**C, "rf": foot(t, .08), "lf": foot(t + math.pi, -.08), "rfp": pitch(t), "lfp": pitch(t + math.pi), "py": drop + .028 * -math.cos(2 * t),
                        "lean": lean, "twist": .16 * math.cos(t), "lh": (.06 + .24 * math.cos(t) * A / .3, .03 + .1 * abs(math.cos(t)) * A / .3, -.26),
                        "rh": (.27 - .03 * math.cos(t), .12 + .02 * math.cos(2 * t), .22), "la": 1.57 - lean * .5, "wind": wind + .1 * math.sin(2 * t), "lag": wind * 1.3 + .25 * math.sin(2 * t + 1), "ct": i / n})
        return out
    idle, walk, run = breathe(C, 4, 1.3), gait(6, .27, .11, .05, -.07, .5), gait(6, .42, .24, .26, -.1, 1.25)
    touch = act(5, (0, {}), (2, dict(lh=(.42, .42, -.14), lean=.16, hpitch=.1)), (3, {}), (4, dict(lh=C["lh"], lean=0, hpitch=0)), base=C)
    dirs = dict(down=1.5708, right=0.12, left=3.02, up=-1.5708)
    anims = {}
    for n, (f, l, fr) in dict(idle=(4, True, idle), walk=(9, True, walk), run=(12, True, run), interact=(7, False, touch)).items():
        for d, yaw in dirs.items():
            anims[f"{n}_{d}"] = (f, l, fr, yaw)
    return dict(creature="human", out="tamsin/field", id="tamsin_field", cell=128, crop=128, anchor=[64, 120], view=[0, .985, 1.16, 0], pitch=.12, flat=flat, anims=anims)


FACES = dict(
    neutral=dict(brow=.15), happy=dict(smile=1, mouth=.42, browh=.7, brow=-.15, blush=1, eye=.3, htilt=.06),
    determined=dict(brow=1.25, browh=-.9, smile=-.25, hpitch=.05, eye=.12), worried=dict(brow=-1.1, browh=.6, smile=-.55, gaze=-.5, htilt=-.05, mouth=.1, eye=.05),
    hurt=dict(eye=1, brow=1., browh=-.7, mouth=.62, smile=-.5, hpitch=.14, htilt=.12), surprised=dict(browh=1.5, mouth=.72, eye=-.18, hpitch=-.05, lag=.9))


def tamsin_faces():
    base = {**STAND, "lance": 0, "rh": (.0, -.02, .3), "hyaw": -.12, "wind": .1}
    return dict(creature="human", out="tamsin/portraits", id="faces", cell=256, anchor=[128, 255], view=[.0, 1.625, .375, 1.0], pitch=.02, flat=flat, split=True,
                anims={n: (1, False, [{**base, **f}]) for n, f in FACES.items()})


def shades(hexv, n=6):
    """A six-step ramp around one cloth colour: cool shadows, warm lights."""
    c = [int(hexv[i:i + 2], 16) for i in (1, 3, 5)]
    dark, light = (18, 20, 34), (255, 238, 205)
    steps = [(dark, .78), (dark, .5), (dark, .2), (light, .06), (light, .25), (light, .5)]
    return " ".join("".join(f"{round(a + (b - a) * k):02x}" for a, b in zip(c, t)) for t, k in steps)


T = {**STAND, "lance": 0, "rh": (.09, -.02, .29), "lh": (.09, -.02, -.29), "rf": (.0, 0, .1), "lf": (.03, 0, -.1), "hyaw": 0, "wind": 0, "hair": 1, "len": .42, "flare": .14}
FOLD = dict(rh=(.2, .12, .02), lh=(.2, .1, -.04))
FOLK = dict(
    maren=(dict(fit=1, hair=2, len=.62, flare=.2, rh=(.22, .1, .1)), "#364d59", "#b39356", "#5c4b42"),
    tobias=(dict(fit=3, hair=4, beard=1, wide=.03, len=.78, flare=.1, lean=.1, **FOLD), "#4c3e52", "#d9c7ad", "#8d8b8e"),
    brenna=(dict(fit=2, hair=2, len=.84, flare=.26, **FOLD), "#2f4f42", "#c98847", "#733b2d"),
    nora=(dict(fit=2, hair=3, len=.62, flare=.3, rh=(.2, .3, .12), smile=1), "#693c47", "#e8d6a8", "#4a3327"),
    gideon=(dict(fit=3, hair=4, beard=1, len=.86, flare=.12, hat=3, **FOLD), "#2f313e", "#b39356", "#b8b5ad"),
    sela=(dict(fit=1, hair=3, len=.5, flare=.14, hat=1, lh=(.02, .1, -.3)), "#3b4a5e", "#a67b5b", "#2c2526"),
    edric=(dict(fit=1, hair=1, len=.46, flare=.13, wide=.012), "#334154", "#c94d3b", "#3d332e"),
    osric=(dict(fit=1, hair=1, beard=1, hat=3, wide=.035, len=.6, flare=.14, rh=(.2, .3, .25)), "#4b3f35", "#f4c86a", "#69625d"),
    harrow=(dict(fit=2, hair=4, beard=1, wide=.045, len=.6, flare=.1, **FOLD), "#5c3c28", "#e0c27d", "#c2bdb5"),
    pip=(dict(fit=2, hair=1, wide=.02, len=.66, flare=.12, rh=(.24, .16, .16), smile=.8), "#3f4f4c", "#d9c7ad", "#5c4134"))


def townsfolk():
    return [dict(creature="human", out=f"folk/{n}", id=f"folk_{n}", cell=128, crop=96, anchor=[48, 120], view=[0, .985, 1.16, 1.32], pitch=.12, flat=flat,
                 ramps={16: shades(c), 21: shades(a), 15: shades(h)},
                 anims=dict(idle=(4, True, breathe({**T, **o}, 4, 1.4)), talk=(6, True, breathe({**T, **o}, 4, 1.8, mouth=.3, htilt=.07)))) for n, (o, c, a, h) in FOLK.items()]


PINE = "0c1518 14272b 1d3c37 2c5548 46755c 79a07a"
WOOD = "15121a 261e22 3b2c28 57402f 7c5c40 a98458"
STONE = "1a1b28 2c2f3f 434858 62687a 8a90a0 bcc0c8"
MOSS = "1a2428 2a3a3c 41544f 5f7468 8b9a82 bdc4a4"


def props():
    def one(name, kind, cell, view, yaw=.3, n=1, ramps=None, fps=6, v=0., pitch=.1):
        ay = round(cell / 2 + view[1] / view[2] * cell / 2)
        return dict(creature="props", out=f"props/{name}", id=f"prop_{name}", cell=cell, anchor=[cell // 2, ay], view=[*view, yaw], pitch=pitch, ramps=ramps or {},
                    flat=lambda p: p + [0.] * 45, anims=dict(idle=(fps, True, [[kind, i / n, v] for i in range(n)])))
    return [
        one("pine_a", 0, 256, (0, 2.03, 2.1), .3, 1, {16: PINE, 19: WOOD}), one("pine_b", 0, 256, (0, 2.03, 2.1), 1.4, 1, {16: PINE, 19: WOOD}, v=1.7),
        one("oldtree", 1, 256, (.05, 1.5, 1.6), .2, 1, {16: MOSS, 19: WOOD}), one("fern_a", 2, 128, (0, .5, .7), 0, 1, {16: PINE, 21: "3a1a1e 6e2c3a 9e3e4b c25a5c e08a7c f5d0c0"}, pitch=.3),
        one("fern_b", 2, 128, (0, .5, .7), .9, 1, {16: "0f1c22 183036 22494a 34695f 569079 93bd94"}, v=1.3, pitch=.3),
        one("hearth", 3, 256, (0, 1.4, 1.5), .0, 6, {21: STONE, 19: WOOD}, 9, pitch=.12), one("cat", 4, 128, (.06, .42, .5), -.55, 8, {16: "14131c 221f2c 35303f 4f475a 74697e a79bb0"}, 5),
        one("stone", 5, 256, (0, .86, .95), .15, 1, {21: STONE, 16: MOSS}), one("barrel", 6, 128, (.34, .52, .8), .2, 1, {19: WOOD, 21: MOSS})]


def build(d, preview=None, workers=2):
    tmp = Path(tempfile.mkdtemp(prefix="sculpt_"))
    cell = d["cell"] // (2 if preview and d["cell"] > 200 else 1)
    vec = d.get("flat") or (lambda p: [round(float(p[c]), 4) for c in d["channels"]])
    anims = {n: dict(fps=a[0], loop=a[1], frames=[vec(p) for p in a[2]], **({"yaw": a[3]} if len(a) > 3 else {})) for n, a in d["anims"].items()}
    spec = dict(cell=cell, anchor=d["anchor"], view=d["view"], pitch=d["pitch"], animations=anims, ramps=d.get("ramps", {}))
    for k in ("crop", "unit"):
        if k in d:
            spec[k] = d[k]
    (tmp / "all.json").write_text(json.dumps(spec))
    # render.mjs takes a whole poses file, so each worker gets its share of the animations
    names, jobs = list(anims), []
    for w in range(workers):
        mine = {n: anims[n] for n in names[w::workers]}
        (tmp / f"{w}.json").write_text(json.dumps({**spec, "animations": mine}))
        jobs.append(subprocess.Popen(["node", str(HERE / "render.mjs"), d["creature"], str(tmp / f"{w}.json"), str(tmp / "raw"), str(cell), "1" if preview else "3"]))
    if any([j.wait() for j in jobs]):
        sys.exit(1)
    out = Path(preview) if preview else OUT / (d["out"] + ".png")
    subprocess.check_call([sys.executable, str(HERE / "pack.py"), str(tmp / "all.json"), str(tmp / "raw"), str(out), d["id"]])
    if d.get("split") and not preview:      # portraits ship as one file per expression
        from PIL import Image
        sheet = Image.open(out)
        for i, n in enumerate(names):
            (OUT / d["out"]).mkdir(exist_ok=True)
            face = sheet.crop((0, i * cell, cell, (i + 1) * cell))
            face.paste(face.crop((0, cell - 3, cell, cell - 2)).resize((cell, 2)), (0, cell - 2))  # bust runs off the frame, no ink line
            face.save(OUT / d["out"] / f"{n}.png", optimize=True)
        out.unlink(); out.with_suffix(".json").unlink()


def main():
    d = globals()[sys.argv[1]]()
    preview = sys.argv[3] if "--preview" in sys.argv else None
    for i, x in enumerate(d if isinstance(d, list) else [d]):
        build(x, preview.replace(".png", f"_{i}.png") if preview and isinstance(d, list) else preview)


if __name__ == "__main__":
    main()
