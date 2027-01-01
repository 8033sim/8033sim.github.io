"""Turns block CAD designs (the Python files of the archetype kit) into port folders for tools/port.mjs.
python tools/from_design.py <kit folder> <out folder> 07 22 ...      or: all
A port folder is robot.json and one STL for each block. PORTING.md explains robot.json. Inches and degrees, in the axes of the CAD: x robot left, y rear, z up, floor at 0."""
import json, math, struct, sys
from pathlib import Path
KIT, OUT = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
sys.path[:0] = [str(KIT), str(KIT / "designs")]
import numpy as np
import acheck, cadquery as cq
sys.path.insert(0, str(Path(__file__).resolve().parent))
import climbs
from robots import T

KEYS = {"Start": "stow", "Cargo Floor": "floor", "Panel Floor": "floor", "Cargo Feed": "feed", "Panel Handoff": "feed", "Cargo Station": "load", "Cargo Ship": "ship", "Cargo Low": "r1", "Cargo Mid": "r2", "Cargo High": "r3",
        "Panel Station": "hload", "Panel Low": "h1", "Panel Mid": "h2", "Panel High": "h3", "Travel": "carry"}
WAY = dict(up=(0, 0, 1), down=(0, 0, -1), front=(0, -1, 0), rear=(0, 1, 0), left=(1, 0, 0), right=(-1, 0, 0))
# joints that follow others: {joint: ({master: factor}, plus)}. A lift with two stages is found by itself
FOLLOW = {"03": {"Level": ({"Arm": -1}, 0)}, "05": {"Elbow": ({"Elbow Drive": 1, "Shoulder": -1}, 0)}, "13": {"Link": ({"Arm": 1}, 0), "Level": ({"Arm": -1}, 0)}, "15": {"Link": ({"Arm": 1}, 0), "Head Level": ({"Arm": -1}, 0)},
          "19": {"Lift Stage 1": ({"Lift": .5}, 0), "Lift Carriage": ({"Lift": .5}, 0)}}
TILT = {"07": -18, "12": 45}                 # the way of the ball against the face of its body, if it is not straight
WIDE = {"12": 13.5, "02": 9.5, "10": 9.5}    # half width of the floor pickup, if it is wider than 8.5
RULES = {"06": [dict(joint="Arm", between=[35, 145], needs={"Lift": [0, 6]})], "08": [dict(joint="Wrist", between=[35, 145], needs={"Lift": [0, 7]})]}      # it may only pass over the top with the lift low
FEED = {"02": .9, "10": 1.0, "11": 1.0}      # seconds from the floor to the scoring tool, a guess
# motors: (how many, which, ratio) for a hinge, (how many, which, ratio, radius of the pulley) for a slide. From the designs; where a design has no number, a planetary of 25 to 1 is assumed
X60, X44 = (6000, 1.16), (7500, .66)         # free speed in rpm, torque in Nm at 60 A (X44: 40 A)
CHAIN3, CHAIN45 = 75, 112.5
MOTORS = {"Lift": (2, X60, 4, .752), "Wrist": (1, X60, CHAIN3), "Panel Slide": (1, X44, 27, .5), "Panel Reach": (1, X44, 27, .5), "Panel Finger": (1, X44, 27), "Intake": (1, X60, 94), "Tilt": (1, X60, CHAIN3), "Arm": (1, X60, CHAIN3),
          "Turret": (1, X60, 75), "Extend": (1, X60, 9, .75), "Shoulder": (2, X60, CHAIN45), "Elbow Drive": (1, X60, CHAIN45), "Tip": (2, X60, CHAIN45), "Swing": (1, X60, 60), "Head Turn": (1, X44, 48), "Claw": (2, X60, CHAIN3), "Floor Arm": (1, X44, CHAIN3), "Reach": (2, X44, 9, .16)}
OWN = {"04": {"Arm": (2, X60, CHAIN45)}, "15": {"Arm": (2, X60, CHAIN45)}, "07": {"Arm": (1, X60, 94)}, "14": {"Arm": (2, X60, 120)}, "20": {"Wrist": (1, X44, CHAIN3)}}
CAP = dict(slide=(95, 600), turn=(400, 2000))      # nobody lets a real joint go quicker than this: a guess


def stl(file, v, f):
    t = v[f].astype("<f4"); n = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9)
    rec = np.zeros(len(t), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]); rec["n"], rec["v"] = n, t
    file.write_bytes(b"\0" * 80 + struct.pack("<I", len(t)) + rec.tobytes())


def point(m, p): return (m @ np.array([*p, 1.0]))[:3]
def r3(v): return [round(float(x), 3) + 0.0 for x in v]


def expand(n, b):
    """{key of the sim: [joints of a pose]}. Words like Rear or Left in the name of a state are other ways to the same goal."""
    out = {}
    for name, st in b.states.items():
        plain = " ".join(w for w in name.split() if w not in ("Rear", "Left", "Right"))
        if plain not in KEYS: continue
        j = dict(st["joints"])
        if n == "19": j["Lift"] = round(j.pop("Lift Stage 1", 0) + j.pop("Lift Carriage", 0), 3)
        if n == "03": j["Turret"] = 0      # the sim turns the turret to the goal
        out.setdefault(KEYS[plain], []).append(j)
    if n == "06":      # the same pose to both sides, with the head all the way out for panels and at the station
        for k, l in out.items():
            if k != "stow": j = l[0]; a = min(j["Arm"], 180 - j["Arm"]); j = dict(j, Reach=6) if k[0] == "h" or k == "load" else j; out[k] = [dict(j, Arm=a), dict(j, Arm=180 - a)]
    if n == "17":
        for k, l in out.items():
            if k != "stow": out[k] = [dict(l[0], **{"Swing": s, "Head Turn": 0}) for s in (0, 90, -90)]
    if n == "09":      # the tray throws to the left and to the right
        out["both"] = True
    seen = {}
    for k, l in list(out.items()):
        if k != "both": seen[k] = [j for i, j in enumerate(l) if j not in l[:i]]
    if n == "09": seen["hcarry"] = [{"Lift": 6}]      # the panel stays over the bumper
    if "h1" in seen: seen.setdefault("hload", seen["h1"]); seen["hship"] = seen["h1"]
    return seen, out.get("both", False)


def export(n):
    s = acheck.Scene(acheck.load(n)); b = s.bot; folder = OUT / f"a{n}"; folder.mkdir(parents=True, exist_ok=True)
    for f in folder.glob("*.stl"): f.unlink()
    poses, both = expand(n, b); lifts = dict(b.facts.get("lifts", {}))
    joints = {x.joint["name"]: x.joint for x in b.bodies.values() if x.joint}
    follow = dict(FOLLOW.get(n, {})); virtual = {}
    if n == "19": lifts = {}; virtual["Lift"] = (0, 63)
    for lift, names in lifts.items():      # the first stage goes first, then the next
        below = 0
        for x in names: follow[x] = ({lift: 1}, -below); below += joints[x]["high"]
        virtual[lift] = (0, round(below, 3))
    # which joints move in the game, and where the others rest
    start = poses["stow"][0]; varied = {k for l in poses.values() for j in l for k in j if any(q.get(k, 0) != j[k] for o in poses.values() for q in o)} | ({"Turret"} & set(joints))
    driven = [k for k in [*virtual, *joints] if k in varied and k not in follow]
    follow = {k: v for k, v in follow.items() if any(m in driven for m in v[0])}
    climb = climbs.climb(n, s, poses); legs = climbs.JOINTS.get(n, [])      # joints that only work in the climb
    moving = set(driven) | set(follow) | set(legs); rest = {k: v for k, v in start.items() if k in joints and k not in moving}
    if n == "19": rest = {k: v for k, v in rest.items() if not k.startswith("Lift")}
    M = b.matrices(rest); home = b.matrices({**rest, **{k: start.get(k, 0) for k in legs}})
    root = lambda name: name if name and b.bodies[name].joint and b.bodies[name].joint["name"] in moving else root(b.bodies[name].parent) if name else None
    # weights: speed and acceleration of the joints, and the height of the center of mass
    lbs, _ = s.lbs(); mass = {}
    for part, rows in s.rows.items():
        if part == "BUMPER": continue
        body = s.body_of.get(part, "CHASSIS"); w = acheck.weight(rows) if s.color.get(part) != "#3f3f46" else 0; c = s.whole[part].Center()
        mass.setdefault(body, []).append((w, point(home[body], c.toTuple()) if body in home else np.array(c.toTuple())))
    below = lambda name: [x for x in b.bodies if name in chain(x)]
    def chain(x): return [x] + (chain(b.bodies[x].parent) if b.bodies[x].parent else [])
    all_ = [q for l in mass.values() for q in l]; known = sum(w for w, _ in all_); other = max(lbs - known, 0)
    cog = (sum(w * p[2] for w, p in all_) + other * 3.2 + 13 * 3.5 + 15 * 4.75) / (known + other + 28)

    def pace(k):
        """Speed: 80 % of the free speed of the motors. Acceleration: their torque against the weight that they move."""
        many, (rpm, nm), ratio, *drum = OWN.get(n, {}).get(k) or MOTORS[k]
        bodies = [x.name for x in b.bodies.values() if x.joint and (x.joint["name"] == k or k in follow.get(x.joint["name"], ({},))[0])][:1]; first = bodies[0]; load = [q for x in below(first) for q in mass.get(x, [])] + [(1, None)]
        kg = sum(w for w, _ in load) * .4536
        if drum:
            speed = rpm * .8 / 60 / ratio * math.tau * drum[0]; force = many * nm * ratio * .85 / (drum[0] * .0254)
            up = k in ("Lift", "Extend"); acc = (force - (kg * 9.81 if up else 0)) / kg / .0254 * .7; cap = CAP["slide"]
        else:
            z = b.zero(b.bodies[first]); yaw = joints[k]["kind"] == "yaw"; kgm = lever = 0
            for w, p in load:
                if p is None: continue
                d = np.array(p) - point(M[b.bodies[first].parent] if b.bodies[first].parent else np.eye(4), z); d[2 if yaw else 0 if b.bodies[first].plane == "Right" else 1] = 0; q = float(np.hypot(*d[np.abs(d) > 0][:2])) if (np.abs(d) > 0).sum() > 1 else float(np.abs(d).max())
                kgm += w * .4536 * ((q * .0254) ** 2 + .1 ** 2); lever += w * .4536 * 9.81 * q * .0254
            speed = rpm * .8 * 6 / ratio; acc = math.degrees((many * nm * ratio * .85 - (0 if yaw else lever)) / kgm) * .7; cap = CAP["turn"]
        return round(min(speed, cap[0])), round(max(min(acc, cap[1]), 60) / 10) * 10

    out = {}
    for k in driven:
        lo, hi = virtual.get(k) or (joints[k]["low"], joints[k]["high"]); v, a = pace(k)
        out[k] = dict(kind="slide" if k in virtual or joints[k]["kind"] == "slide" else "turn", range=[lo, hi], speed=v, accel=a)
    for k in legs: out[k] = dict(kind="slide" if joints[k]["kind"] == "slide" else "turn", range=[joints[k]["low"], joints[k]["high"]], climb=True, rest=round(float(start.get(k, 0)), 3))
    for k, (f, plus) in follow.items(): out[k] = dict(kind="slide" if joints[k]["kind"] == "slide" else "turn", range=[joints[k]["low"], joints[k]["high"]], follow=f, plus=round(plus, 3))
    bodies = {}
    for name in b.bodies:
        x = b.bodies[name]
        if root(name) != name: continue
        up = M[x.parent] if x.parent else np.eye(4); axis = WAY[x.joint["way"]] if x.joint["kind"] == "slide" else (0, 0, 1) if x.joint["kind"] == "yaw" else (x.sign, 0, 0) if x.plane == "Right" else (0, -x.sign, 0)
        bodies[name] = dict(on=root(x.parent) or "base", joint=x.joint["name"], at=r3(point(up, b.zero(x))), axis=r3(up[:3, :3] @ np.array(axis, float)))
    # tools: where the piece sits and which way it goes out
    used = {}
    for name, st in b.states.items():
        plain = " ".join(w for w in name.split() if w not in ("Rear", "Left", "Right"))
        if plain in KEYS and st["tool"] and KEYS[plain] not in ("feed", "carry") and (st["piece"] or plain == "Panel Floor"): used.setdefault("floor" if KEYS[plain] == "floor" else st["piece"], []).append((st["tool"], b.split(st["joints"])))
    tools = {}
    for piece, l in used.items():
        (body, axis), _ = l[0]; x = b.bodies[body]; f, u = x.at(axis); z = b.zero(x); p = (z[0], z[1] + x.sign * f, z[2] + u) if x.plane == "Right" else (z[0] + x.sign * f, z[1], z[2] + u)
        face = np.array(WAY[x.face], float); t = math.radians(TILT.get(n, 0)) if piece != "panel" else 0; picks = [face * math.cos(t) + np.array((0, 0, math.sin(t)))]
        if piece == "panel": picks += [np.array((0, 0, 1.0)), np.array((0, 0, -1.0))]
        def good(d):
            q = 0
            for _, j in l: m = b.matrices(j)[body]; w = m[:3, :3] @ d; o = point(m, p) * (1, 1, 0); q += float(w @ (o / max(np.linalg.norm(o), 1e-6)))
            return q
        d = max(picks, key=good); tools[piece] = dict(body=root(body) or "base", at=r3(point(M[body], p)), way=r3(M[body][:3, :3] @ d))
        if piece == "floor": tools[piece]["piece"] = "panel" if n == "11" else "cargo"
    if "floor" in tools and n in WIDE: tools["floor"]["wide"] = WIDE[n]
    if both: tools["cargo"]["both"] = True
    clean = {k: [{q: round(float(v), 3) + 0.0 for q, v in j.items() if q in driven} for j in l] for k, l in poses.items()}
    # blocks
    parts, tris = [], 0
    def put(name, shape, color, body, m=None):
        nonlocal tris
        v, f = shape.tessellate(.05, .5)
        if not f: return
        v = np.array([p.toTuple() for p in v]); v = v if m is None else v @ m[:3, :3].T + m[:3, 3]; file = name.lower().replace(" ", "-").replace("/", "-") + ".stl"; stl(folder / file, v, np.array(f)); tris += len(f); parts.append(dict(file=file, body=body, color=color))
    for part, shape in s.whole.items():
        if part == "BUMPER": continue
        body = s.body_of.get(part, "CHASSIS"); put(part, shape, s.color.get(part) or "#323232", (root(body) if body in b.bodies else None) or "base", M.get(body))
    if b.drive == "swerve":      # the sim draws the wheels, so only the top of each module
        cut = cq.Solid.makeBox(80, 80, 1.9, cq.Vector(-40, -40, 4.3))
        for i, q in enumerate(s.base): put(f"module {i + 1}" if i < 4 else f"frame {i - 3}", q.intersect(cut) if i < 4 else q, "#3a3d42" if i < 4 else "#b9bec4", "base")
    else:
        for part, rows in s.db_rows.items():
            for i, (title, q) in enumerate(rows):
                if not title.lower().replace("ms", "").strip().startswith("wheel") and "wheel " not in title.lower(): put(f"drive {part} {i}", q, "#3a3d42" if "motor" in title.lower() else "#b9bec4", "base")
    side = b.drive.endswith("x"); across, along = (b.L, b.W) if side else (b.W, b.L)
    group, one, good_, weak, _, lb, _, _, _ = T[n]
    doc = dict(id=f"a{n}", number=n, name=b.name, group="Archetypes", kind=group, line=one, good=good_, weak=weak, frame=dict(l=2 * along, w=2 * across), front=[1, 0, 0] if side else [0, -1, 0], weight=lb, cog=round(cog, 1),
               drive=dict(type="swerve", motor="Kraken X60", ratio=7.03, wheel=4, amps=80) if b.drive == "swerve" else dict(type="tank", motor="Kraken X60", motors=2, high=7, amps=60, wheel=4, space=along - 3.25, half=across - 1.75, drop=.1),
               joints=out, bodies=bodies, tools=tools, poses=clean, rules=RULES.get(n, []), parts=parts)
    if n in FEED: doc["feed"] = FEED[n]
    if climb: doc["climb"] = climb
    if n == "03": doc["turret"] = "Turret"
    # proof: the same places as in the design, worked out again from robot.json alone
    worst = 0
    for name, st in b.states.items():
        plain = " ".join(w for w in name.split() if w not in ("Rear", "Left", "Right")); piece = "floor" if KEYS.get(plain) == "floor" else st["piece"]
        if plain not in KEYS or KEYS[plain] in ("stow", "feed", "carry") or not st["tool"] or piece not in tools: continue
        j = dict(st["joints"])
        if n == "19": j["Lift"] = j["Lift Stage 1"] + j["Lift Carriage"]
        worst = max(worst, float(np.linalg.norm(place(doc, tools[piece], j) - b.place(*st["tool"], b.split(st["joints"])))))
    assert worst < .02, (n, worst)
    (folder / "robot.json").write_text(json.dumps(doc, indent=1))
    print(n, b.name, f"{tris} triangles, {len(parts)} blocks, {len(driven)} joints, cog {cog:.1f} in, places within {worst:.3f} in;", {k: (v["speed"], v["accel"]) for k, v in out.items() if "speed" in v}, {k: len(v) for k, v in clean.items()}, flush=True)


def place(doc, tool, j):
    def value(k):
        q = doc["joints"][k]
        if "follow" not in q: return j.get(k, q.get("rest", 0))
        return min(max(sum(f * value(m) for m, f in q["follow"].items()) + q["plus"], q["range"][0]), q["range"][1])
    p, name = np.array(tool["at"], float), tool["body"]
    while name != "base":
        x = doc["bodies"][name]; v = value(x["joint"]); a, o = np.array(x["axis"]), np.array(x["at"])
        if doc["joints"][x["joint"]]["kind"] == "slide": p = p + a * v
        else: t = math.radians(v); d = p - o; p = o + d * math.cos(t) + np.cross(a, d) * math.sin(t) + a * (a @ d) * (1 - math.cos(t))
        name = x["on"]
    return p


if __name__ == "__main__":
    for n in (sorted(T) if sys.argv[3:] == ["all"] else sys.argv[3:]): export(n)
