"""The climbs of the block CAD archetypes, for from_design.py: how the robot gets up, as a list of moments.
Inches, degrees and seconds. The robot starts on level 1, its bumper in front of the platform. on: how far its middle has gone towards the wall, up: how high it is over level 1,
tilt: nose up. The path follows from the contact points: feet stay on level 1, arms stay on the platform. The joints and the order come from the designs; the times are estimates from their motors."""
import math
import numpy as np
RISE = 19.0                      # from level 1 to level 3; level 2 is 6
LEGS = {"01": {"Wrist": 75}, "04": {"Arm": 35, "Wrist": 128}, "11": {"Floor Arm": 112}, "22": {}, "09": {}}
JOINTS = {"07": ["Rear Legs"], "12": ["Rear Legs"], "13": ["Gate", "Forks", "Front Leg Left", "Front Leg Right"], "14": ["Stinger"], "19": ["Arm Left", "Arm Right"], "20": ["Suction Arm", "Level Link", "Pad Level"], "21": ["Legs"],
          "09": ["Left Leg Front", "Left Leg Rear", "Right Leg Front", "Right Leg Rear"]}
for _n in ("01", "04", "11", "22"): JOINTS[_n] = ["Front Leg Left", "Front Leg Right", "Rear Leg Left", "Rear Leg Right"]


class Shape:
    """Points of the blocks, to measure where a robot touches."""
    def __init__(self, scene):
        self.b, self.side, self.pts = scene.bot, scene.bot.drive.endswith("x"), {}
        for part, s in scene.whole.items():
            body = scene.body_of.get(part)
            if body in self.b.bodies: self.pts.setdefault(body, []).append(np.array([p.toTuple() for p in s.tessellate(.1, .5)[0]]))
    def at(self, body, joints):
        """Points of a body in a pose: (to the front, up)."""
        m = self.b.matrices(joints)[body]; p = np.vstack(self.pts[body]) @ m[:3, :3].T + m[:3, 3]; return p
    def low(self, body, joints, over=None, axis=1, sign=-1):
        """The lowest point, or only of the part that is further out than over."""
        p = self.at(body, joints); return float((p if over is None else p[sign * p[:, axis] > over])[:, 2].min())
    def front(self, body, joints, axis=1, sign=-1): return float((sign * self.at(body, joints)[:, axis]).max())


def climb(n, scene, poses):
    """The climb of design n, or None."""
    if n not in JOINTS: return None
    b, sh, start = scene.bot, Shape(scene), dict(poses["stow"][0]); half = b.W if n == "09" else b.L; gap = 1.5 if n == "21" else .5; E = half + 3.25 + gap; end = E + half + 4.25      # the edge of the platform from the middle of the robot
    steps = []; face = {"09": 90, "20": 180}.get(n, 0)
    def go(time, on=None, up=None, tilt=None, **to):
        last = steps[-1] if steps else dict(on=0, up=0, tilt=0); steps.append(dict(time=time, on=last["on"] if on is None else on, up=last["up"] if up is None else up, tilt=last["tilt"] if tilt is None else tilt, to={k.replace("_", " "): round(float(v), 2) for k, v in to.items()}))
    out = dict(level=3, face=face, edge=round(E, 2))
    if n in LEGS:      # four legs: up, roll on, front legs up, roll on, rear legs up, drive on
        names = JOINTS[n]; fore, aft = (names[:2], names[2:]); ax, sg = (0, 1) if n == "09" else (1, -1)
        bodies = {x.joint["name"]: x.name for x in b.bodies.values() if x.joint}; c = min(sh.low(bodies[k], start) for k in names); f1 = max(sh.front(bodies[k], start, ax, sg) for k in fore); f2 = max(sh.front(bodies[k], start, ax, sg) for k in aft)
        legs = lambda v, l=names: {k: v for k in l}
        go(0, **LEGS[n], **legs(0)); go(.15, **legs(c)); go(2.1, up=RISE + .9, **legs(RISE + .9 + c)); go(.8, on=E - f1 - .5); go(.15, up=RISE + .1, **legs(RISE + .1 + c)); go(1.6, **legs(0, fore)); go(.7, on=E - f2 - .5); go(1.6, **legs(0, aft)); go(.9, on=end)
    if n in ("07", "12", "14", "19"):      # something in front presses on the platform, legs push the rear up
        arm, a0, a1, leg, body, lift, more = {"07": ("ARM", dict(Arm=26), dict(Arm=-22.3), "Rear Legs", "REAR LEGS", 2.4, {}), "12": ("CLAW", dict(Lift=17.26, Claw=-80), dict(Lift=0, Claw=-90), "Rear Legs", "REAR LEGS", 2.6, {}),
            "14": ("ARM", dict(Arm=9.8), dict(Arm=-49.1), "Stinger", "STINGER", 1.9, {}), "19": ("CLIMB ARM LEFT", {"Arm Left": 35.1, "Arm Right": 35.1}, {"Arm Left": -23.73, "Arm Right": -23.73}, "stage", "ELEVATOR STAGE 1", 3.0, {"Wrist": 0})}[n]
        c = sh.low(body, start); foot = sh.front(body, start); leg_to = lambda v: {"Lift Stage 1": -v, "Lift Carriage": v} if leg == "stage" else {leg: v}
        kin = lambda q: b.split(q) if hasattr(b, "split") else q
        go(0, **{k: v for k, v in start.items() if k in a0 and n == "19"}, **more, **leg_to(0))
        if n == "19": go(.5, **a0)
        else: steps[0]["to"].update(a0)
        go(.15, **leg_to(c)); N = 8
        for i in range(1, N + 1):
            q = {k: a0[k] + (a1[k] - a0[k]) * i / N for k in a0}; z = sh.low(arm, kin({**start, **more, **q}), over=E); go(lift / N, up=min(max(RISE - z, 0), RISE + .1), **q, **leg_to(min(max(RISE - z, 0), RISE + .1) + c))
        go(1.2 if n != "14" else .8, up=RISE + .1, on=E - foot - .5, **leg_to(RISE + .1 + c)); back = {k: start.get(k, 0) for k in a0}; go(1.7 if n != "14" else 1.1, **leg_to(0), **({} if n == "19" else back)); go(.9 if n != "14" else .6, on=end, **(back if n == "19" else {}))
    if n == "13":      # the gate falls to the rear, forks and front legs lift, and then it can lift a partner
        legs = lambda v: {"Front Leg Left": v, "Front Leg Right": v}; up, lean = 19.55, 3.5
        go(0, Arm=-78, Gate=90, Forks=0, **legs(0)); go(1.2, Gate=0); go(.1, Forks=.7, **legs(.15)); go(2.6, up=up, tilt=lean, Forks=20.5, **legs(up + .15 + 5 * math.sin(math.radians(lean)))); go(1.0, on=E - 6.5, tilt=.6)
        go(1.6, up=RISE + .1, tilt=0, Forks=RISE + .8, **legs(0)); go(1.8, on=E + 24.2, up=RISE); go(.6, Arm=-31.4, Forks=19.7); go(4.0, Forks=0, Arm=0)
        out.update(hang=True, hold=7, deck=dict(joint="Forks", x=[-49, -24.4], half=12.4, y=1.7))      # hold: waits there for the partner. deck: the forks, they carry it. 4 in longer than in the CAD, so that a partner does not have to touch the platform
    if n == "20":      # three vacuum pads on top of the platform, a parallel arm turns down. It hangs beside the platform
        th, r = 40.93, 14.5; sa = lambda v: {"Suction Arm": v, "Level Link": v, "Pad Level": -v}
        go(0, Lift=0, Wrist=90, **sa(105)); go(.9, **sa(th)); go(.5); N = 8
        for i in range(1, N + 1): v = th - 2 * th * i / N; go(2.5 / N, on=r * (math.cos(math.radians(th)) - math.cos(math.radians(v))), up=r * (math.sin(math.radians(th)) - math.sin(math.radians(v))), **sa(v))
        out["hang"] = True
    if n == "21":      # level 2: two legs turn under the robot, first the front goes up, then the rear
        R, z0, rear = 14.3, 7.0, 12.75; foot = lambda a: (R * math.cos(math.radians(a)), z0 - R * math.sin(math.radians(a))); x0 = foot(29.3)[0]; out["level"] = 2
        go(0, Arm=-32, Legs=0); go(.3, Legs=-29.3)
        for a in (45, 60): x, z = foot(a); t = math.atan2(-z, x + rear); go(.25, on=x0 - x, up=rear * math.sin(t), tilt=math.degrees(t), Legs=-a)
        go(.25, on=8, up=5.4, tilt=14, Legs=-72); go(.3, on=x0, up=7.35, tilt=0, Legs=-90); go(.35, on=x0 - foot(112)[0], up=6.3, Legs=-112); go(.4, on=E + .75, up=6.1); go(.6, Legs=-180); go(.5, Legs=0); go(1.0, on=end)
    for s in steps: s.update(time=round(s["time"], 3), on=round(s["on"], 2), up=round(s["up"], 2), tilt=round(s["tilt"], 2))
    out["steps"] = steps; return out
