"""Turns block CAD designs (the Python files of the 2023 archetype kit) into port folders for tools/make.mjs.
python games/2023/tools/from_design.py <kit folder> <out folder> 03 05 ...      or: all
A port folder a<NN> is robot.json (joints, poses, tools, convex blocks for the checks) and mesh.json (the picture). Everything is already in the axes of the sim: x forward, y up, z right, inches and degrees.
What a design can say about itself: bot.sim = dict(kind, line, good, weak, motors={joint: (count, 'X60' or 'X44', ratio, drum radius or None)}, follow={joint: ({master: factor}, plus)}, rules=[...], feed=seconds, turret=joint). All of it is optional."""
import json, math, re, sys, tempfile, traceback
from pathlib import Path
KIT, OUT = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
sys.path[:0] = [str(KIT), str(KIT / "designs")]
import numpy as np
import akit, aemit, acheck, cadquery as cq

PIECES, SIDES = ("Cone", "Cube"), ("Rear", "Left", "Right")
KEYS = {f"{p} {n}": k + p for p in PIECES for n, k in (("Low", "low"), ("Mid", "mid"), ("High", "high"), ("Shelf", "shelf"), ("Chute", "chute"), ("Floor", "floor"))} | {"Cone Tipped": "tipCone", "Cone Shelf Lying": "shelfCone", "Forks": "forks", "Start": "stow"}
SHOTS = {f"Cube Shot {n}": k for n, k in (("Low", "lowCube"), ("Mid", "midCube"), ("High", "highCube"))}
WAY = dict(up=(0, 0, 1), down=(0, 0, -1), front=(0, -1, 0), rear=(0, 1, 0), left=(1, 0, 0), right=(-1, 0, 0))
X60, X44 = (6000, 1.16), (7500, .66)         # free speed in rpm, torque in Nm at 60 A (X44: 40 A), as in the 2019 converter
CAP = dict(slide=(95, 600), turn=(400, 2000))      # nobody lets a real joint go quicker than this: a guess
DRIVE = dict(swerve=dict(type="swerve", motor="Kraken X60", ratio=7.03, wheel=4, amps=80))


def r3(v, n=3): return [round(float(x), n) + 0.0 for x in v]
def point(m, p): return (m @ np.array([*p, 1.0]))[:3]
def plain(name): return " ".join(w for w in name.split() if w not in SIDES)


# ---------- convex blocks for the checks, from the table of the kit
def outline(points):
    """The convex outline of points in a plane."""
    p = sorted(set((round(a, 3), round(b, 3)) for a, b in points))
    def half(q):
        o = []
        for c in q:
            while len(o) > 1 and (o[-1][0] - o[-2][0]) * (c[1] - o[-2][1]) - (o[-1][1] - o[-2][1]) * (c[0] - o[-2][0]) <= 1e-9: o.pop()
            o.append(c)
        return o[:-1]
    return half(p) + half(p[::-1])


def circle(f, u, d):
    n = 8 if d < 1.5 else 12
    return [(f + d / 2 * math.cos(i * math.tau / n), u + d / 2 * math.sin(i * math.tau / n)) for i in range(n)]


def convex(points):
    """A polygon as convex pieces: ears are cut off, and pieces grow together again while they stay convex."""
    p = [tuple(map(float, q)) for q in points]; area = lambda q: sum(a[0] * b[1] - a[1] * b[0] for a, b in zip(q, q[1:] + q[:1])) / 2
    if area(p) < 0: p = p[::-1]
    if abs(area(outline(p)) - area(p)) < .05 * area(p) + .02: return [outline(p)]
    turn = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); rest, tris = list(p), []
    while len(rest) > 3:
        for i in range(len(rest)):
            a, b, c = rest[i - 1], rest[i], rest[(i + 1) % len(rest)]
            if turn(a, b, c) > 1e-9 and not any(q not in (a, b, c) and turn(a, b, q) >= 0 and turn(b, c, q) >= 0 and turn(c, a, q) >= 0 for q in rest): tris.append([a, b, c]); rest.pop(i); break
        else: return [outline(p)]      # crossed lines: the outline has to do
    tris.append(rest); grown = True
    while grown:
        grown = False
        for i in range(len(tris)):
            for k in range(i + 1, len(tris)):
                h = outline(tris[i] + tris[k])
                if len(set(tris[i]) & set(tris[k])) > 1 and abs(area(h) - abs(area(tris[i])) - abs(area(tris[k]))) < 1e-6: tris[i] = h; tris.pop(k); grown = True; break
            if grown: break
    return tris


def blocks(b, body):
    """[(name, points in the world at home)] of one body. Belts, chains, thin shafts and stop pins are left out: they touch other parts on purpose, and the exact check of the kit has seen them."""
    val, (z0) = b.value, b.zero(body); out = []
    def world(f, u, a): return (z0[0] + a, z0[1] + body.sign * f, z0[2] + u) if body.plane == "Right" else (z0[0] + body.sign * f, z0[1] + a, z0[2] + u)
    for q in body.parts:
        kind, name = q["kind"], q["name"]
        if kind in ("belt", "shaft") or name.lower().startswith("stop ") or "stop pin" in name.lower(): continue
        lo, hi = sorted(map(val, q["across"])); sides = [(lo, hi), (-hi, -lo)] if q["both"] else [(lo, hi)]; flats = None
        if kind == "plate": flats = [outline([c for p, d in q["rounds"] for c in circle(*body.at(p), val(d))])]
        elif kind in ("disc", "roller"): flats = [outline(circle(*body.at(q["at"]), val(q["d"])))]
        elif kind == "box": a, c = body.at(q["a"]), body.at(q["b"]); flats = [[(a[0], a[1]), (c[0], a[1]), (c[0], c[1]), (a[0], c[1])]]
        elif kind == "poly": flats = convex([body.at(p) for p in q["points"]])
        elif kind == "tube": (f, u), (x, y) = body.at(q["at"]), map(val, q["size"]); flats = [[(f - x / 2, u - y / 2), (f + x / 2, u - y / 2), (f + x / 2, u + y / 2), (f - x / 2, u + y / 2)]]
        elif kind == "upright": f, y = val(q["f"]), val(q["size"][1]); u0, u1 = map(val, q["u"]); flats = [[(f - y / 2, u0), (f + y / 2, u0), (f + y / 2, u1), (f - y / 2, u1)]]
        elif kind == "rail": u, y = val(q["u"]), val(q["size"][1]); f0, f1 = map(val, q["f"]); flats = [[(f0, u - y / 2), (f1, u - y / 2), (f1, u + y / 2), (f0, u + y / 2)]]
        if flats is not None:
            out += [(name, [world(f, u, a) for a in side for f, u in flat]) for side in sides for flat in flats]; continue
        if kind == "rod":
            f0, f1 = map(val, q["f"]); s, u, d = val(q["side"]), val(q["u"]), val(q["d"])
            out += [(name, [world(f, h, a) for f in (f0, f1) for a, h in circle(k * s, u, d)]) for k in ((1, -1) if q["both"] else (1,))]
        elif kind == "flat": u = list(map(val, q["u"])); flat = outline([c for f, a, d in q["rounds"] for c in circle(val(f), val(a), val(d))]); out.append((name, [world(f, h, a) for h in u for f, a in flat]))
        elif kind == "ring":
            u, (f, a), d = list(map(val, q["u"])), map(val, q["at"]), val(q["d"]); hole = val(q["hole"]) if q["hole"] else 0
            if not hole: out.append((name, [world(x, h, y) for h in u for x, y in circle(f, a, d)])); continue
            for i in range(12):
                w = outline([(r / 2 * math.cos(t), r / 2 * math.sin(t)) for t in (i * math.tau / 12, (i + 1) * math.tau / 12) for r in (d, hole)]); out.append((name, [world(f + x, h, a + y) for h in u for x, y in w]))
    return out


def box8(x0, x1, y0, y1, z0, z1): return [(x, y, z) for z in (z0, z1) for x, y in ((x0, y0), (x1, y0), (x1, y1), (x0, y1))]


SLIDE = (70, 250)      # in/s and in/s2 of a piece that slides in a crate: a guess, a 20 to 40 degree slope of smooth plastic
_state = akit.Bot.state
def state(self, name, hold=None, **joints):      # remembers the hold() that was true for this state
    _state(self, name, hold, **joints); self.states[name]["held"] = dict(self.tools[hold]) if hold else None
akit.Bot.state = state


def sliders(b, look):
    """A piece that lies at other places of the same body in other states, like in a crate: hidden slides carry its tool. Places on one line need one slide, others two. -> {joint: its host}"""
    made = {}
    for piece in list(b.tools):
        q = b.tools[piece]; x = b.bodies[q["body"]]; spots = {}
        for name, st in list(b.states.items()):
            h = st.get("held")
            if st["hold"] != piece: continue
            if h["body"] != q["body"]: look(f"STATE {name} IS LEFT OUT: the {piece} sits on {h['body']}, in the last hold() on {q['body']}. The sim knows one body for each piece"); del b.states[name]; continue
            spots[name] = np.array(x.at(h["axis"]), float)
        if not spots: continue
        rest = np.array(x.at(q["axis"]), float); first = next((k for k in spots if "Travel" in k), None); rest = spots[first] if first else rest      # where it lies while the robot drives
        goal = [k for k in spots if {"Low", "Mid", "High"} & set(k.split())]; like = goal or [k for k in spots if "Cone" in k]; main = b.states[like[0]]["held"] if like else q      # way and up of the tool: what scores first, then what takes a cone
        turned = [k for k in spots if any(math.dist(b.states[k]["held"][d], main[d]) > .05 for d in (("way",) if "Cube" in k else ("way", "up")))]      # a cube has no up
        b.tools[piece] = q = {**q, "way": main["way"], "up": main["up"]}
        for k in turned: look(f"{k}: way or up of its own. The sim uses the one of {like[0] if like else 'the last hold()'}" + (", that does no harm at the chute" if "Chute" in k else ", CHECK THIS POSE"))
        far = {k: p - rest for k, p in spots.items()}; one = max(far.values(), key=lambda d: np.hypot(*d))
        if np.hypot(*one) < .05: b.tools[piece] = {**q, "axis": tuple(rest)}; continue
        cross = lambda a, c: a[0] * c[1] - a[1] * c[0]; ways = [one / np.hypot(*one)]; off = max(far.values(), key=lambda d: abs(cross(ways[0], d)))
        if abs(cross(ways[0], off)) > .3: ways = [np.array((1.0, 0)), np.array((0, 1.0))]      # not on one line: one slide level, one upright. So it can come in over a lip and then drop
        value = {k: np.linalg.lstsq(np.array(ways).T, d, rcond=None)[0] for k, d in far.items()}; z = b.value(x.origin[0]), b.value(x.origin[1]); host = parent = q["body"]; names = []
        for i, w in enumerate(ways):
            joint = f"{piece.title()} Slide" + (f" {i + 1}" if i else ""); vals = [float(v[i]) for v in value.values()] + [0.0]; way = (0, x.sign * w[0], w[1]) if x.plane == "Right" else (x.sign * w[0], 0, w[1]); y = b.body(joint.upper(), akit.CLEAR, parent, origin=(z[0] + rest[0], z[1] + rest[1]), face=x.face, group="Hidden").slide(joint, tuple(map(float, way)), round(min(vals), 3), round(max(vals), 3)); parent = y.name; made[joint] = host; names.append(joint)
            for k, v in value.items():
                if abs(v[i]) > .0005: b.states[k]["joints"][joint] = round(float(v[i]), 3)
        y.axis("piece", 0, 0); b.tools[piece] = {**q, "body": parent, "axis": "piece", "host": host}
        # a new piece comes in level over the lip, then it drops
        sim = b.sim = dict(getattr(b, "sim", None) or {}); rules = list(sim.get("rules") or [])
        for k, v in value.items():
            if len(names) > 1 and k not in goal and v[1] > 1 and abs(v[0]) > 1: rules.append(dict(joint=names[1], between=[.3, round(float(v[1]) + 1, 1)], needs={names[0]: [-99, round(float(v[0]) * .2, 1)] if v[0] > 0 else [round(float(v[0]) * .2, 1), 99]}, states=[first or "Start"]))
        sim["rules"] = rules
        # first the crate tips, then the piece slides
        start = b.states[first or "Start"]["joints"] if first or "Start" in b.states else {}; above = []; c = host
        while c: above += [b.bodies[c].joint["name"]] if b.bodies[c].joint else []; c = b.bodies[c].parent
        for k in goal:
            js = b.states[k]["joints"]; needs = {}
            for j in above:
                a, e, lim = start.get(j, 0), js.get(j, 0), next(g.joint for g in b.bodies.values() if g.joint and g.joint["name"] == j); m = a + .6 * (e - a)
                if abs(e - a) > 10: needs[j] = [round(m, 1), lim["high"] + 1] if e > a else [lim["low"] - 1, round(m, 1)]
            for i, j in enumerate(names):
                v = float(value[k][i])
                if needs and abs(v) > .5: sim["rules"] = [*sim.get("rules", []), dict(joint=j, between=[0, round(v + 1, 1)] if v > 0 else [round(v - 1, 1), 0], needs=needs, states=[k])]
        look(f"{piece}: slides {' and '.join(f'{max(abs(v[i]) for v in value.values()):.1f}' for i in range(len(ways)))} in inside of {host}, worked by {len(ways)} hidden joint{'s' if len(ways) > 1 else ''}")
    return made


def export(n):
    b = acheck.load(n); notes = []; look = lambda t: notes.append(t) if t not in notes else None
    for name in list(b.states):
        try: b.matrices(b.states[name]["joints"])
        except Exception as e: look(f"STATE {name} IS LEFT OUT: {e}"); del b.states[name]
    with tempfile.TemporaryDirectory() as tmp:      # the plans of this run must not land in the folder of the kit
        home_ = akit.HERE; akit.HERE = aemit.HERE = Path(tmp)
        try: s = acheck.Scene(b)
        finally: akit.HERE = aemit.HERE = home_
    if s.faults: look(f"solids: {s.faults[:3]}")
    hidden = sliders(b, look); sim = dict(getattr(b, "sim", None) or {})
    joints = {x.joint["name"]: x.joint for x in b.bodies.values() if x.joint}; lifts = b.facts.get("lifts", {})
    chain = lambda x: [x] + (chain(b.bodies[x].parent) if b.bodies[x].parent else []); below = lambda name: [x for x in b.bodies if name in chain(x)]
    # --- joints that follow others, and values that only the sim has (the sum of a lift, or a master that is not a joint of the kit)
    follow, virtual = {}, {}
    for lift, names in lifts.items():
        low = 0
        for x in names: follow[x] = ({lift: 1}, -low); low += joints[x]["high"]
        virtual[lift] = (0, round(low, 3))
    for k, v in (sim.get("follow") or {}).items():
        if k not in joints: look(f"bot.sim follow: there is no joint {k}"); continue
        f, plus = v if isinstance(v, (tuple, list)) else (v, 0); follow[k] = (dict(f), plus)
    masters = {k: [m for m in f if m not in joints and m not in virtual] for k, (f, _) in follow.items()}
    full = {}
    for name, st in b.states.items():
        j = {**{k: 0 for k in joints if k not in {x for l in lifts.values() for x in l}}, **{k: 0 for k in lifts}, **st["joints"]}
        for k, ms in masters.items():
            if len(ms) > 1: raise ValueError(f"bot.sim follow: {k} has two masters that are no joints: {ms}")
            for m in ms: f, plus = follow[k]; v = (j.get(k, 0) - plus - sum(c * j.get(q, 0) for q, c in f.items() if q != m)) / f[m]; j[m] = v if m not in j or abs(j[m] - v) < .01 else look(f"{name}: {m} is not the same for all that follow it") or j[m]
        for k, (f, plus) in follow.items():      # a follower goes where its masters say
            if k in st["joints"] and not masters.get(k) and k not in {x for l in lifts.values() for x in l}:
                v = sum(c * j.get(q, 0) for q, c in f.items()) + plus
                if abs(v - st["joints"][k]) > .05: look(f"{name}: {k} is {st['joints'][k]} in the design, but it follows to {v:.1f}")
        full[name] = j
    for ms in masters.values():
        for m in ms: v = [j[m] for j in full.values()]; virtual[m] = (round(min(v) - 2, 1), round(max(v) + 2, 1)); kinds = None
    # --- states of the design -> poses of the sim
    if "Start" not in b.states: raise ValueError("the state Start is missing")
    found, used = {}, set()
    def put(key, name, shot=None, tool=None): found.setdefault(key, []).append(dict(state=name, shot=shot, tool=tool)); used.add(name)      # tool: what holds the piece
    for name, st in b.states.items():
        short = plain(name); words = short.split(); pieces = [p for p in PIECES if p in words] or [p for p in PIECES if p.lower() in b.tools]
        if short in KEYS or short in SHOTS:
            key = KEYS.get(short) or SHOTS[short]; piece = key[-4:].lower()
            if key == "stow" or key == "forks" and "Forks" in joints: put(key, name); continue
            tool = st["hold"]
            if not tool: look(f"{name}: no hold, left out"); continue
            take = key[:-4] in ("floor", "tip", "shelf", "chute")
            if tool == "floor" and key[:-4] not in ("floor", "tip") and not (key[:-4] == "low" and piece in b.tools):
                if piece in b.tools: look(f"{name}: the sim can not use the floor tool here, left out"); continue
                b.tools[piece] = dict(b.tools["floor"]); look(f"{name}: no hold for {piece}, the floor tool does it")
            shot = None
            if short in SHOTS:
                shot = (getattr(b, "shoots", None) or {}).get(name) or (getattr(b, "shoots", None) or {}).get(short)
                if not shot: look(f"{name}: bot.shoots has no speed for it")
                shot = (shot or 12) * .3048
            elif (getattr(b, "shoots", None) or {}).get(name): shot = b.shoots[name] * .3048
            put(key, name, shot, tool)
        elif "Travel" in words: [put("carry" + p, name) for p in pieces]
        elif "Handoff" in words: [put("feed" + p, name) for p in pieces]
        else: look(f"state {name} is not used by the sim")
    for l in found.values(): l.sort(key=lambda q: (q["tool"] == "floor", "Lying" in q["state"]))      # the first way is the normal one
    carried = [p for p in PIECES if any(k.endswith(p) and k[:-4] in ("low", "mid", "high") for k in found)]; floor = sorted({k[-4:].lower() for k, l in found.items() if k[:-4] in ("floor", "tip") and any(q["tool"] == "floor" for q in l)}, reverse=True); keeps = []
    for k in [k for k in found if k not in ("stow", "forks") and k[-4:] not in carried]: look(f"{k}: the robot scores no {k[-4:].lower()}s, left out"); del found[k]
    if not carried: raise ValueError("no state scores a piece: Cone or Cube with Low, Mid or High")
    only = None if len(carried) == 2 else carried[0].lower()
    # fingers: joints beyond the tool. In Travel they have to hold the other piece too
    def grip(p):
        body = b.tools[p.lower()].get("host") or b.tools[p.lower()]["body"]; names = {b.bodies[x].joint["name"] for x in below(body) if x != body and b.bodies[x].joint and b.bodies[x].joint["name"] not in hidden}; names |= {m for k in names if k in follow for m in follow[k][0]}; src = next((q["state"] for r in ("high", "mid", "low") for q in found.get(r + p, []) if q["tool"] != "floor"), None)
        return {k: full[src][k] for k in names if src and k in full[src]}
    poses = {}
    for k, l in found.items(): poses[k] = [dict(to=dict(full[q["state"]]), **q) for q in l]
    for p in carried:
        if not any(k + p in poses for k in ("floor", "tip", "shelf", "chute")): look(f"no state takes a {p.lower()} from the field")
        if "carry" + p not in poses: look(f"Travel is missing for the {p.lower()}: Start does it"); poses["carry" + p] = [dict(poses["stow"][0])]
        st = b.states[poses["carry" + p][0]["state"]]
        if st["hold"] != p.lower(): poses["carry" + p][0]["to"] |= grip(p)
        if p.lower() in floor:
            if "feed" + p not in poses: keeps.append(p)
        elif "feed" + p in poses: del poses["feed" + p]
    # --- a turret that turns to the goal by itself: 0 is then the way to the front
    side = b.drive.endswith("x"); F = np.array((1.0, 0, 0) if side else (0, -1.0, 0)); U = np.array((0, 0, 1.0)); S = np.stack([F, U, np.cross(F, U)])      # rows: forward, up, right of the sim
    ahead = next(r + p for r in ("high", "mid", "low") for p in carried if r + p in poses); tbody = b.tools[ahead[-4:].lower()]["body"]; shift = {}
    turret = sim.get("turret") or next((b.bodies[x].joint["name"] for x in chain(tbody) if b.bodies[x].joint and b.bodies[x].joint["kind"] == "yaw" and (b.bodies[x].joint["name"] == "Turret" or b.bodies[x].joint["high"] - b.bodies[x].joint["low"] >= 300)), None)
    def tool_at(piece, j):
        q = b.tools[piece]; x = b.bodies[q["body"]]; m = b.matrices({k: v for k, v in j.items() if k in joints or k in lifts})[q["body"]]; v = lambda d: np.array((0, x.sign * d[0], d[1]) if x.plane == "Right" else (x.sign * d[0], 0, d[1]), float)
        f, u = x.at(q["axis"]); return S @ point(m, np.array(b.zero(x)) + v((f, u))), S @ m[:3, :3] @ v(q["way"]), S @ m[:3, :3] @ v(q["up"])
    for p in keeps[:]:      # no hand over: in Travel both tools are at the same place, or the piece stays in the floor intake
        j = poses["carry" + p][0]["to"]; off = np.linalg.norm(tool_at("floor", j)[0] - tool_at(p.lower(), j)[0])
        if off < 6: look(f"Handoff is missing for the {p.lower()}: Travel does it"); poses["feed" + p] = [dict(poses["carry" + p][0])]; keeps.remove(p)
        else: look(f"no Handoff for the {p.lower()}: it stays in the floor intake ({off:.0f} in from the other tool)")
    if turret:
        j = poses[ahead][0]["to"]; p, w, _ = tool_at(ahead[-4:].lower(), j); z = S @ np.array(b.zero(next(x for x in b.bodies.values() if x.joint and x.joint["name"] == turret))); d = w if poses[ahead][0]["shot"] or np.hypot(*(p - z)[[0, 2]]) < 4 else p - z
        shift[turret] = j[turret] - math.degrees(math.atan2(-d[2], d[0]))
        for k, l in poses.items():
            if k != "stow" and k[:-4] in ("low", "mid", "high", "shelf", "chute"): poses[k] = l[:1]
            for q in poses[k]:
                off = (q["to"][turret] - shift[turret] + 180) % 360 - 180
                if abs(off) > 1 and k[:-4] not in ("low", "mid", "high", "shelf", "chute"): look(f"{q['state']}: the turret is at {off:.0f} degrees from the front. In the sim it looks to the front here")
                q["to"][turret] = shift[turret]
    # --- which joints move in the game, and where the others rest
    start = poses["stow"][0]["to"]; every = [q["to"] for l in poses.values() for q in l]; varied = {k for k in start if any(abs(q.get(k, 0) - start.get(k, 0)) > 1e-6 for q in every)} | ({turret} if turret else set())
    driven = [k for k in [*virtual, *joints] if k in varied and k not in follow]; follow = {k: v for k, v in follow.items() if any(m in driven for m in v[0])}
    moving = set(driven) | set(follow); rest = {k: v for k, v in start.items() if (k in joints or k in lifts) and k not in moving}
    for k, (f, plus) in list(follow.items()):      # a master that rests is a fixed part of the sum
        for m in [m for m in f if m not in driven]: plus += f.pop(m) * start.get(m, 0)
        follow[k] = (f, plus)
    M = b.matrices({**rest, **{k: shift[k] for k in shift}}); root = lambda name: name if name and b.bodies[name].joint and b.bodies[name].joint["name"] in moving else root(b.bodies[name].parent) if name else None
    home = b.matrices({k: v for k, v in start.items() if k in joints or k in lifts})
    # --- weights: speed and acceleration of the joints, and the height of the center of mass
    lbs, _ = s.lbs(); mass = {}
    for part, rows in s.rows.items():
        if part == "BUMPER": continue
        body = s.body_of.get(part, "CHASSIS"); w = acheck.weight(rows) if s.color.get(part) != "#3f3f46" else 0; c = s.whole[part].Center(); mass.setdefault(body, []).append((w, point(home[body], c.toTuple()) if body in home else np.array(c.toTuple())))
    all_ = [q for l in mass.values() for q in l]; known = sum(w for w, _ in all_); other = max(lbs - known, 0); cog = (sum(w * p[2] for w, p in all_) + other * 3.2 + 13 * 3.5 + 15 * 4.75) / (known + other + 28)
    def pace(k):
        """Speed: 80 % of the free speed of the motors. Acceleration: their torque against the weight that they move."""
        if k in hidden: return SLIDE
        own = [x.name for x in b.bodies.values() if x.joint and (x.joint["name"] == k or k in follow.get(x.joint["name"], ({},))[0])]; direct = [x for x in own if b.bodies[x].joint["name"] == k]; first = (direct or own)[0]; kind = b.bodies[first].joint["kind"]
        load = [q for x in below(first) for q in mass.get(x, [])] + [(1, None)]; kg = max(sum(w for w, _ in load), 1) * .4536; told = (sim.get("motors") or {}).get(k) or next((m for q, m in (sim.get("motors") or {}).items() if q == b.bodies[first].joint["name"]), None)
        if told: many, which, ratio, *drum = told; rpm, nm = X44 if "44" in str(which) else X60; drum = drum[0] if drum else None
        elif kind == "slide": many, (rpm, nm), ratio, drum = (2, X60, 5, .752) if k in lifts else (1, X60, 9, .75)
        else: many, (rpm, nm), ratio, drum = (2 if kg > 7 else 1), (X60 if kg > 2 else X44), (40 if kind == 'yaw' else 75 if kg < 7 else 100), None
        if not told: look(f"{k}: no motor in bot.sim, guessed {many} x {'X44' if rpm == 7500 else 'X60'} with {ratio}:1")
        if kind == "slide":
            drum = drum or .75; speed = rpm * .8 / 60 / ratio * math.tau * drum; force = many * nm * ratio * .85 / (drum * .0254); acc = (force - kg * 9.81) / kg / .0254 * .7; cap = CAP["slide"]
        else:
            z = b.zero(b.bodies[first]); yaw = kind == "yaw"; kgm = lever = 0; up = home[b.bodies[first].parent] if b.bodies[first].parent else np.eye(4); axis = up[:3, :3] @ np.array((0, 0, 1) if yaw else (1, 0, 0) if b.bodies[first].plane == "Right" else (0, 1, 0), float)
            for w, p in load:
                if p is None: continue
                d = np.array(p) - point(up, z); d = d - axis * (d @ axis); q = float(np.linalg.norm(d)); kgm += w * .4536 * ((q * .0254) ** 2 + .1 ** 2); lever += w * .4536 * 9.81 * q * .0254
            speed = rpm * .8 * 6 / ratio; acc = math.degrees((many * nm * ratio * .85 - (0 if yaw else lever)) / max(kgm, .05)) * .7; cap = CAP["turn"]
        if acc < 60: look(f"{k}: its motor can hardly lift it")
        return round(min(speed, cap[0])), round(max(min(acc, cap[1]), 60) / 10) * 10
    out = {}
    for k in driven:
        f = next((q for q, v in follow.items() if k in v[0]), None); kind = "slide" if k in lifts else joints[k]["kind"] if k in joints else joints[f]["kind"]; lo, hi = virtual.get(k) or (joints[k]["low"], joints[k]["high"]); v, a = pace(k)
        out[k] = dict(kind="slide" if kind == "slide" else "turn", range=[round(lo - shift.get(k, 0), 2), round(hi - shift.get(k, 0), 2)], speed=v, accel=a)
    for k, (f, plus) in follow.items(): out[k] = dict(kind="slide" if joints[k]["kind"] == "slide" else "turn", range=[joints[k]["low"], joints[k]["high"]], follow=f, plus=round(plus, 3))
    bodies = {}
    for name, x in b.bodies.items():
        if root(name) != name: continue
        up = M[x.parent] if x.parent else np.eye(4); axis = (WAY.get(x.joint["way"]) if isinstance(x.joint["way"], str) else x.joint["way"]) if x.joint["kind"] == "slide" else (0, 0, 1) if x.joint["kind"] == "yaw" else (x.sign, 0, 0) if x.plane == "Right" else (0, -x.sign, 0)
        bodies[name] = dict(on=root(x.parent) or "base", joint=x.joint["name"], at=r3(S @ point(up, b.zero(x))), axis=r3(S @ up[:3, :3] @ np.array(axis, float), 6), **({"hidden": True} if x.joint["name"] in hidden else {}))
    tools = {}
    for piece in [p.lower() for p in carried] + (["floor"] if floor else []):
        q = b.tools[piece]; x = b.bodies[q["body"]]; m = M[q["body"]]; v = lambda d: np.array((0, x.sign * d[0], d[1]) if x.plane == "Right" else (x.sign * d[0], 0, d[1]), float); f, u = x.at(q["axis"])
        tools[piece] = dict(body=root(q["body"]) or "base", at=r3(S @ point(m, np.array(b.zero(x)) + v((f, u)))), way=r3(S @ m[:3, :3] @ v(q["way"]), 5), up=r3(S @ m[:3, :3] @ v(q["up"]), 5))
        if piece == "floor": tools[piece]["pieces"] = floor; tools[piece]["wide"] = q["wide"] or 7.5
        if piece == "floor" and not q["wide"]: look("the floor tool has no wide, 7.5 in to each side taken")
    clean = {k: [dict(to={q: round(float(v) - shift.get(q, 0), 3) + 0.0 for q, v in w["to"].items() if q in driven}, state=w["state"], **({"shot": round(w["shot"], 2)} if w["shot"] else {}), **({"tool": "floor"} if w["tool"] == "floor" and k[:-4] == "low" else {}), **({"lying": True} if "Lying" in w["state"] else {})) for w in l] for k, l in poses.items()}
    for k, l in clean.items(): clean[k] = [w for i, w in enumerate(l) if not any(w["to"] == q["to"] and w.get("tool") == q.get("tool") for q in l[:i])]
    # --- blocks and picture
    parts, lots = [], {}
    def keep(body, name, points, m=None): parts.append(dict(body=(root(body) if body in b.bodies else None) or "base", name=f"{body}: {name}", p=[r3(S @ (np.array(p, float) if m is None else point(m, p))) for p in points]))
    for name, x in b.bodies.items(): [keep(name, t, p, M[name]) for t, p in blocks(b, x)]
    for name, (x1, y1, x2, y2), (z1, z2) in b.electronics: keep("CHASSIS", name, box8(x1, x2, y1, y2, z1, z2))
    def mesh(shape, color, body, m=None):
        v, f = shape.tessellate(.05, .5)
        if not f: return
        v = np.array([p.toTuple() for p in v]); v = (v if m is None else v @ m[:3, :3].T + m[:3, 3]) @ S.T; lot = lots.setdefault((body, color), (dict(), [], [])); ids = []
        for p in np.round(v * 50.8).astype(int).tolist():
            p = tuple(p)
            if p not in lot[0]: lot[0][p] = len(lot[0]); lot[1].extend(p)
            ids.append(lot[0][p])
        for t in f:
            t = [ids[i] for i in t]
            if len(set(t)) == 3: lot[2].extend(t)
    for part, shape in s.whole.items():
        if part != "BUMPER": body = s.body_of.get(part, "CHASSIS"); mesh(shape, s.color.get(part) or "#323232", (root(body) if body in b.bodies else None) or "base", M.get(body))
    if b.drive == "swerve":      # the sim draws the wheels, so only the top of each module
        cut = cq.Solid.makeBox(80, 80, 1.9, cq.Vector(-40, -40, 4.3))
        for i, q in enumerate(s.base):
            g = q.BoundingBox(); mesh(q.intersect(cut) if i < 4 else q, "#3a3d42" if i < 4 else "#b9bec4", "base"); keep("CHASSIS", f"module {i + 1}" if i < 4 else "frame", box8(g.xmin, g.xmax, g.ymin, g.ymax, g.zmin, g.zmax))
    else:
        for x in aemit.tank(b): [keep("CHASSIS", t, p) for t, p in blocks(b, x)]
        for part, rows in s.db_rows.items():
            for title, q in rows:
                if "wheel" not in title.lower(): mesh(q, "#3a3d42" if "motor" in title.lower() else "#b9bec4", "base")
    import base64
    b64 = lambda l, t: base64.b64encode(np.array(l, t).tobytes()).decode()
    if any(len(l[0]) > 65535 for l in lots.values()): raise ValueError("too many points in one color")
    picture = [dict(body=k[0], color=k[1], v=b64(l[1], "<i2"), i=b64(l[2], "<u2")) for k, l in lots.items()]; tris = sum(len(l[2]) // 3 for l in lots.values())
    across, along = (b.L, b.W) if side else (b.W, b.L); names = {"cone": "cones", "cube": "cubes"}
    for k in ("kind", "line", "good", "weak"):
        if not sim.get(k): look(f"bot.sim has no {k}")
    doc = dict(id=f"a{n}", number=n, name=b.name, group="Archetypes", kind=sim.get("kind") or ("Both pieces" if not only else f"Only {names[only]}"), line=sim.get("line") or b.about or b.name, good=sim.get("good", ""), weak=sim.get("weak", ""), frame=dict(l=round(2 * along, 2), w=round(2 * across, 2)), weight=round(lbs), cog=round(cog, 1),
               drive=DRIVE["swerve"] if b.drive == "swerve" else dict(type="tank", motor="Kraken X60", motors=2, high=7, amps=60, wheel=4, space=round(along - 3.25, 2), half=round(across - 1.75, 2), drop=.1),
               joints=out, bodies=bodies, tools=tools, poses=clean, rules=sim.get("rules") or [], turret=turret, front=-90 if side else 0, blocks=parts, notes=notes)
    if "forks" in clean: doc["forks"] = dict(joint="Forks", body=next(x.name for x in b.bodies.values() if x.joint and x.joint["name"] == "Forks"))
    if keeps: doc["keeps"] = [p.lower() for p in keeps]
    if floor and len(keeps) < len(floor): doc["feed"] = sim.get("feed") or .8
    if "feed" in doc and not sim.get("feed"): look("bot.sim has no feed time, 0.8 s taken")
    # proof: the same places as in the design, worked out again from robot.json alone
    worst = 0
    for k, l in clean.items():
        if k in ("stow", "forks") or k[:-4] in ("carry", "feed"): continue
        for w, q in zip(l, poses[k]):
            t = "floor" if q["tool"] == "floor" and "floor" in tools else k[-4:].lower()
            if w["state"] == q["state"]: worst = max(worst, float(np.linalg.norm(place(doc, tools[t], w["to"]) - tool_at(t, q["to"])[0])))
    if worst > .03: look(f"PLACES ARE {worst:.2f} in OFF between design and sim: a joint that follows, or the turret")
    folder = OUT / f"a{n}"; folder.mkdir(parents=True, exist_ok=True); (folder / "robot.json").write_text(json.dumps(doc, indent=1)); (folder / "mesh.json").write_text(json.dumps(picture))
    print(f"{doc['id']} {b.name}: {tris} triangles, {len(parts)} blocks, {len(driven)} joints, {lbs:.0f} lb, cog {cog:.1f} in, places within {worst:.3f} in, poses {' '.join(clean)}", flush=True)
    for t in notes: print("   LOOK", t, flush=True)


def place(doc, tool, j):
    def value(k):
        q = doc["joints"][k]
        if "follow" not in q: return j.get(k, 0)
        return min(max(sum(f * value(m) for m, f in q["follow"].items()) + q["plus"], q["range"][0]), q["range"][1])
    p, name = np.array(tool["at"], float), tool["body"]
    while name != "base":
        x = doc["bodies"][name]; v = value(x["joint"]); a, o = np.array(x["axis"]), np.array(x["at"])
        if doc["joints"][x["joint"]]["kind"] == "slide": p = p + a * v
        else: t = math.radians(v); d = p - o; p = o + d * math.cos(t) + np.cross(a, d) * math.sin(t) + a * (a @ d) * (1 - math.cos(t))
        name = x["on"]
    return p


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True); every = sorted({re.match(r"a(\d\d)_", f.name)[1] for f in (KIT / "designs").glob("a[0-9][0-9]_*.py")}); bad = 0; slot = acheck.turn()      # not more than two heavy checks at the same time
    for n in every if sys.argv[3:] == ["all"] else [a.zfill(2) for a in sys.argv[3:]]:
        try: export(n)
        except Exception as e: bad += 1; print(f"a{n} NOT CONVERTED: {type(e).__name__}: {e}", flush=True); "trace" in sys.argv or traceback.print_exc(limit=-2)
    sys.exit(bool(bad))
