import numpy as np
from clips import EASES, HEX_SPACING, Keys, Steed, grounded, kept, mount_grounded, sole_lift, support
from kit import HEX_RADIUS, V
from mathutils import Vector


def stride_length(rig):
    scale = 1.0
    if rig.grown:
        radius = max(np.hypot(p[:, 0], p[:, 1]).max() for p in map(rig.points, rig.bones) if len(p))
        scale = max(1.0, min(1.1, HEX_RADIUS / radius))
    return 0.3 * HEX_SPACING / scale


def steps(stride, end, clearance=0.0, push_off=0.013):
    push = stride * EASES['smooth'](1 / 4)
    release = stride * EASES['smooth'](1 / 7)
    back = stride * EASES['smooth'](2 / 7)
    k = Keys()
    still = V(0, 0, 0)
    k.key(-7, hips=still, lead=still, trail=still)
    k.key(-5, hips=V(-0.02, 0.015, -0.035), lead=still)
    k.key(-4, hips=V(-0.025, 0.025, -0.048), trail=still)
    k.key(-3, hips=V(-0.015, 0.015, -0.03), lead=V(0.055, 0.048, -8), trail=V(-push, 0, 0))
    k.key(-2, hips=V(0, 0, -0.005), lead=V(0.1, 0.04, -10), trail=V(-0.09, 0.026, 18))
    k.key(-1, hips=V(0.02, -0.018, -0.04), lead=V(push, clearance, 0), trail=V(-0.06, 0.05, 14))
    k.key(0, hips=V(0.02, -0.015, -0.055), lead=still)
    k.key(1, hips=V(0.022, -0.018, -0.06), trail=still)
    k.key(5, hips=V(0.02, -0.01, -0.04), trail=still)
    k.key(6, hips=V(0.03, -0.015, -0.052), lead=still)
    k.key(7, lead=V(release, 0, 0), trail=V(-0.05, 0.04, -8))
    k.key(8, hips=V(0.025, -0.02, -0.047), lead=V(back, 0, 0))
    k.key(9, hips=V(0, 0, -0.012), lead=V(0.095, push_off, 11), trail=V(-0.095, 0.055, -12))
    k.key(10, hips=V(-0.01, 0.01, -0.015), lead=V(0.065, 0.05, 15), trail=V(-0.12, 0.012, -8))
    k.key(11, hips=V(-0.025, 0.025, -0.053), trail=V(-back, 0, 0))
    k.key(12, hips=V(-0.02, 0.02, -0.055), lead=V(0.015, 0.035, 8), trail=V(-release, 0, 0))
    if end == 13:
        k.key(12, hips=V(-0.01, 0.01, -0.028), lead=V(0.01, 0.015, 4))
    k.key(13, trail=still)
    k.key(min(14, end), lead=still)
    k.key(end, hips=still)

    return k


def on_foot(rig, clip, crouch=False):
    hit = clip.marks['strike']
    front = min(('l', 'r'), key=lambda s: rig.joint(f'ankle_{s}').y)
    leg = min(rig.reach('leg_l'), rig.reach('leg_r'))
    height = 1.0 if crouch else max(1.0, min(1.5, leg / 0.35))
    clearance = max(0, 1.3 - height) * 0.02 / height
    k = steps(stride_length(rig), clip.frames - hit, clearance=0 if crouch else clearance,
              push_off=0.013 if crouch else 0.013 + 0.014 / height)

    if leg < 0.25:
        k.key(10, trail=V(-0.075, 0.025, -5))
        k.key(-3, weight=0)
        k.key(-1, weight=-0.018)
        k.key(0, weight=0)
        k.key(8, weight=0)
        k.key(10, weight=0.024)
        k.key(11, weight=0.027)
        k.key(13, weight=0)

    def step(frame):
        ch = clip.pose(frame)
        motion = k(frame - hit)
        old = Vector(ch['hips_at'])
        hips = old.copy()
        if crouch:
            hips = motion['hips']
        elif 0 < frame < clip.frames:
            hips.z = min(old.z, motion['hips'].z * 0.7)
            hips.y += motion.get('weight', 0)
        ch['hips_at'] = hips
        for s in ('l', 'r'):
            forward, lift, pitch = motion['lead' if s == front else 'trail']
            ch[f'foot_{s}_at'] = rig.joint(f'ankle_{s}') + V(0, -forward, height * lift + sole_lift(rig, s, pitch))
            ch[f'foot_{s}'] = V(pitch, 0, 0)
        if not crouch and 0 < frame < clip.frames:
            support(rig, ch, 'hips', [(f'leg_{s}', ch[f'foot_{s}_at']) for s in ('l', 'r')])
        for s in ('l', 'r'):
            key = f'hand_{s}_at'
            if key in ch:
                ch[key] = Vector(ch[key]) + (hips - old) * ch.get(f'hand_{s}_world', 0)
        return ch

    clip.marks['landing'] = hit + 11
    pose = grounded(rig, step)
    return clip.with_pose(pose if crouch else kept(rig, pose, HEX_RADIUS, ahead=True))


def on_mount(rig, clip):
    m = Steed(rig)
    hit = clip.marks['strike']
    k = steps(stride_length(rig), clip.frames - hit)
    impact = clip.pose(hit)
    if all(impact.get(f'mount_{leg}_at', m.fetlock[leg]).z > m.fetlock[leg].z + 0.05 for leg in m.fore):
        k.key(0, trail=V(0, 0, 0))
    contact = clip.pose(hit + 3)
    rise = min(1.7, m.height / 0.4)

    def step(frame):
        ch = clip.pose(frame)
        t = frame - hit
        if t <= -5 or t >= 13:
            return ch
        motion = k(t)
        body = Vector(ch['mount_body_at'])
        body.z += (motion['hips'].z + 0.03) * rise * 0.65
        ch['mount_body_at'] = body
        for leg, chain in m.legs.items():
            if leg == m.raised:
                continue
            fore = leg in m.fore
            target = f'mount_{leg}_at'
            forward, lift, pitch = motion['lead' if fore else 'trail']
            if fore and target in ch:
                if t <= 2 and (ch[target].z > m.fetlock[leg].z + 0.05 or ch[chain[2]].x > 1):
                    continue
                if 0 <= t <= 6:
                    ch[target] = contact[target]
                    ch[chain[2]] = contact[chain[2]]
                    continue
                if t in (7, 8):
                    lift += 0.04
            lift *= rise * (1 if leg.endswith('_r') else 1.25)
            ch.update(m.foot(leg, V(0, -forward, lift + m.lift(leg, pitch)), pitch))
        support(rig, ch, 'mount_body', [(f'mount_{leg}', ch[f'mount_{leg}_at']) for leg in m.legs
                                        if leg != m.raised and f'mount_{leg}_at' in ch])
        return ch

    return clip.with_pose(mount_grounded(rig, m, step))
