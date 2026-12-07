"""Fit the universal template (topo.py) onto a species' anatomy (anat.py): every vertex is shot along a ray from the
body's axis (or a limb's bone) to the hide, with ring stations anchored at the species' landmarks so the sockets sit
where its limbs leave the body, the eye openings over its eyes and the lip line along its mouth. Fitted on the +X
side and mirrored, then relaxed along the surface.
"""
from __future__ import annotations

import math

import parts as _PARTS  # noqa: E402
import numpy as np

import topo
from topo import M, L, NL, RINGS, SOCK_K, EYE_K, KL
from sdf import nrm

X = np.array([1.0, 0, 0])


# ------------------------------------------------------------------------------------------------ curves
def catmull(pts, n=400):
    """a dense centripetal Catmull-Rom polyline through pts"""
    P = [np.asarray(p, dtype=np.float64) for p in pts]
    P = [P[0] * 2 - P[1]] + P + [P[-1] * 2 - P[-2]]
    out = []
    seg = len(P) - 3
    per = max(4, n // seg)
    for i in range(seg):
        p0, p1, p2, p3 = P[i], P[i + 1], P[i + 2], P[i + 3]
        t0 = 0.0
        t1 = t0 + max(np.linalg.norm(p1 - p0), 1e-6) ** 0.5
        t2 = t1 + max(np.linalg.norm(p2 - p1), 1e-6) ** 0.5
        t3 = t2 + max(np.linalg.norm(p3 - p2), 1e-6) ** 0.5
        for j in range(per):
            t = t1 + (t2 - t1) * j / per
            a1 = (t1 - t) / (t1 - t0) * p0 + (t - t0) / (t1 - t0) * p1
            a2 = (t2 - t) / (t2 - t1) * p1 + (t - t1) / (t2 - t1) * p2
            a3 = (t3 - t) / (t3 - t2) * p2 + (t - t2) / (t3 - t2) * p3
            b1 = (t2 - t) / (t2 - t0) * a1 + (t - t0) / (t2 - t0) * a2
            b2 = (t3 - t) / (t3 - t1) * a2 + (t - t1) / (t3 - t1) * a3
            out.append((t2 - t) / (t2 - t1) * b1 + (t - t1) / (t2 - t1) * b2)
    out.append(P[-2])
    return np.array(out)


class Curve:
    def __init__(self, pts):
        self.P = catmull(pts)
        d = np.linalg.norm(np.diff(self.P, axis=0), axis=1)
        self.s = np.concatenate([[0], np.cumsum(d)])
        self.len = self.s[-1]

    def at(self, s):
        s = np.clip(s, 0, self.len)
        i = np.clip(np.searchsorted(self.s, s) - 1, 0, len(self.s) - 2)
        f = (s - self.s[i]) / np.maximum(self.s[i + 1] - self.s[i], 1e-9)
        return self.P[i] * (1 - f)[..., None] + self.P[i + 1] * f[..., None] if np.ndim(s) else self.P[i] * (1 - f) + self.P[i + 1] * f

    def tan(self, s, h=None):
        h = h or max(self.len * 0.01, 1e-3)
        return nrm(self.at(min(s + h, self.len)) - self.at(max(s - h, 0)))

    def proj(self, p):
        """arc length of the curve point nearest p"""
        d = np.linalg.norm(self.P - np.asarray(p), axis=1)
        return float(self.s[int(np.argmin(d))])


def interp_k(ctrl, k):
    """piecewise-linear theta(k) through (k, theta) control points"""
    ks, ts = zip(*ctrl)
    return float(np.interp(k, ks, ts))


# ------------------------------------------------------------------------------------------------ fit
class Fit:
    def __init__(self, B, T=None):
        self.B = B
        self.T = T or topo.template()
        self.P = np.zeros((self.T.n, 3))
        self.fixed = np.zeros(self.T.n, dtype=bool)
        self.info = {}

    # ---------------------------------------------------------------- the main tube
    def stations(self):
        B = self.B
        G = Curve(B.axis)
        self.G = G
        mk = B.marks
        sv = {}
        sv['tip'] = G.len * 0.0 + min(G.len * 0.01, 0.02)
        sv['TR'] = G.proj(mk['tailroot'])
        sv['NOSE'] = G.len - mk.get('nose_back', 0.012)
        sv['PO'] = G.proj(mk['head']['poll'])
        sv['NB'] = G.proj(mk['neckbase'])
        # sockets: centred on the projection of each limb's emergence point
        self.emerge = {}
        for key, lb in B.limbs.items():
            E = lb.J[0] * (1 - lb.emerge) + lb.J[1] * lb.emerge
            self.emerge[key] = E
        def sock(key, a, b, fallback):
            if key in self.emerge:
                c = G.proj(self.emerge[key])
                lb = B.limbs[key]
                w = (lb.radii[0] * (1 - lb.emerge) + lb.radii[1] * lb.emerge) * 2.4 * B.params.get('sock_w', 1.0)
            else:
                c = fallback
                w = 0.08 * G.len
            sv[a], sv[b] = c - w / 2, c + w / 2
        sock('h', 'HS0', 'HS1', None)
        sock('f', 'FS0', 'FS1', None)
        if 'm' in self.emerge:
            sock('m', 'MS0', 'MS1', None)
            wa = G.proj(mk['waist']) if 'waist' in mk else (sv['HS1'] + sv['MS0']) / 2
            sv['WA'] = float(np.clip(wa, sv['HS1'] + 0.01, sv['MS0'] - 0.01))
        else:
            # four limbs: the mid socket lies collapsed in the flank between the waist and the fore socket
            span = sv['FS0'] - sv['HS1']
            wa = G.proj(mk['waist']) if 'waist' in mk else sv['HS1'] + span * 0.35
            sv['WA'] = float(np.clip(wa, sv['HS1'] + span * 0.15, sv['HS1'] + span * 0.6))
            gap = sv['FS0'] - sv['WA']
            c, w = sv['WA'] + gap * 0.55, gap * 0.35
            sv['MS0'], sv['MS1'] = c - w / 2, c + w / 2
        e = mk['eye']
        ec = G.proj(e['c'])
        ew = e['r'] * 2.0 * e.get('open', 1.0) * 1.15
        sv['EY0'], sv['EY1'] = ec - ew / 2, ec + ew / 2
        sv['CM'] = G.proj(mk['mouth'])
        anchors = sorted(((RINGS[k], sv[k]) for k in ('tip', 'TR', 'HS0', 'HS1', 'WA', 'MS0', 'MS1', 'FS0', 'FS1', 'NB', 'PO', 'EY0', 'EY1', 'CM', 'NOSE')))
        idx, ss = zip(*anchors)
        # enforce increasing stations
        ss = list(ss)
        for i in range(1, len(ss)):
            ss[i] = max(ss[i], ss[i - 1] + 1e-3)
        S = np.interp(np.arange(topo.R), idx, ss)
        self.S = S
        C = np.array([G.at(s) for s in S])
        Tn = np.array([G.tan(s, h=max(0.02, G.len * 0.02)) for s in S])
        # smooth the ring normals along the tube (bends spread over several rings)
        for _ in range(3):
            Tn[1:-1] = nrm_rows(Tn[:-2] + Tn[1:-1] * 2 + Tn[2:])
        # pivots: rings in a window fan round a lateral line (the throat under the poll), so no two rings cross
        for pv in B.marks.get('pivots', []):
            P0, s0, win = np.asarray(pv['at']), pv['s'] if 's' in pv else G.proj(pv['near']), pv['win']
            for r in range(topo.R):
                w = abs(S[r] - s0)
                if w > win:
                    continue
                n = nrm(np.cross(C[r] - P0, X))
                if n @ Tn[r] < 0:
                    n = -n
                k = 1 - (w / win) ** 2
                Tn[r] = nrm(Tn[r] * (1 - k) + n * k)
        U = nrm_rows(np.cross(Tn, X))
        U[U[:, 1] < -0.2] *= 1  # (dorsal is T x X by construction)
        self.C, self.Tn, self.U = C, Tn, U
        # centre each ring on its cross-section (the trunk alone, no limbs)
        trunk = {'trunk'}
        for _ in range(2):
            for r in range(topo.R):
                ang = np.linspace(0, 2 * np.pi, 16, endpoint=False)
                D = np.cos(ang)[:, None] * U[r] + np.sin(ang)[:, None] * X
                hit = B.S.ray(np.repeat(C[r][None], 16, 0), D, groups=trunk, smax_=np.full(16, G.len * 0.6))
                ok = ~np.isnan(hit)
                if ok.sum() < 8:
                    continue
                pts = C[r] + D[ok] * hit[ok, None]
                cen = pts.mean(axis=0)
                off = (cen - C[r]) @ U[r]
                if r >= RINGS['NOSE'] - 1:
                    off *= 0.3
                C[r] = C[r] + U[r] * off * 0.8
        self.C = C

    def theta(self, r):
        """the angle of each step k round ring r (warped round sockets, eyes and the lip line)"""
        th = np.array([2 * np.pi * k / M for k in range(M)])
        half = []
        base = [(0, 0.0), (M // 2, math.pi)]

        def blend(ctrl, w):
            for k in range(M // 2 + 1):
                th[k] = th[k] * (1 - w) + interp_k(ctrl, k) * w

        B, C, U = self.B, self.C, self.U
        # sockets
        for key, (a, b) in (('h', ('HS0', 'HS1')), ('m', ('MS0', 'MS1')), ('f', ('FS0', 'FS1'))):
            r0, r1 = RINGS[a], RINGS[b]
            d = 0 if r0 <= r <= r1 else min(abs(r - r0), abs(r - r1))
            if d > 2:
                continue
            w = 1.0 - d / 3.0
            ang = self.sock_angle(key, (r0 + r1) / 2)
            ctrl = [(0, 0.0), (SOCK_K[0], ang[0] - ang[1]), (SOCK_K[1], ang[0] + ang[1]), (M // 2, math.pi)]
            blend(ctrl, w)
        # head: eyes and lips
        if r >= RINGS['PO'] - 1:
            e = self.eye_angle()
            lip = self.B.marks.get('lip_theta', math.radians(112))
            r0, r1 = RINGS['EY0'], RINGS['EY1']
            d = 0 if r0 <= r <= r1 else min(abs(r - r0), abs(r - r1))
            we = max(0.0, 1.0 - d / 3.0)
            wl = 1.0 if r >= RINGS['CM'] else max(0.0, 1.0 - (RINGS['CM'] - r) / 4.0)
            ctrl = [(0, 0.0)]
            if we > 0:
                ctrl += [(EYE_K[0], e[0] - e[1] * 1.0), (EYE_K[1], e[0] + e[1] * 1.0)]
            ctrl += [(KL, lip), (M // 2, math.pi)]
            if we > 0 or wl > 0:
                # eye and lip controls blend separately: build the warped curve, then mix by the stronger weight
                full = [interp_k(ctrl, k) for k in range(M // 2 + 1)]
                base_ = [2 * np.pi * k / M for k in range(M // 2 + 1)]
                w = max(we, wl)
                for k in range(M // 2 + 1):
                    # near the eye use the eye weight for the upper steps, near the lips the lip weight below
                    wk = we if k <= EYE_K[1] + 1 else wl if k >= KL - 1 else max(we, wl)
                    th[k] = base_[k] * (1 - wk) + full[k] * wk
        for k in range(M // 2 + 1, M):
            th[k] = 2 * np.pi - th[M - k]
        return th

    def sock_angle(self, key, rc):
        """(centre angle, half span) of a socket seen from its ring's axis"""
        cache = self.info.setdefault('sock', {})
        if key in cache:
            return cache[key]
        r = int(round(rc))
        if key in self.emerge:
            E = self.emerge[key]
            lb = self.B.limbs[key]
            rad = lb.radii[0] * (1 - lb.emerge) + lb.radii[1] * lb.emerge
        else:
            # a collapsed mid socket sits where a mid limb would leave the flank: between the fore and hind ones
            E = None
        c, U = self.C[r], self.U[r]
        if E is not None:
            v = E - c
            ang = math.atan2(v @ X, v @ U)
            span = math.atan2(rad * 1.15 * self.B.params.get('sock_span', 1.0), max(np.linalg.norm(v - (v @ self.Tn[r]) * self.Tn[r]), 1e-3))
        else:
            fa, ha = self.sock_angle('f', (RINGS['FS0'] + RINGS['FS1']) / 2), self.sock_angle('h', (RINGS['HS0'] + RINGS['HS1']) / 2)
            ang, span = (fa[0] + ha[0]) / 2, min(fa[1], ha[1]) * 0.8
        cache[key] = (ang, span)
        return cache[key]

    def eye_angle(self):
        if 'eye' in self.info:
            return self.info['eye']
        e = self.B.marks['eye']
        r = (RINGS['EY0'] + RINGS['EY1']) // 2
        c, U = self.C[r], self.U[r]
        v = e['c'] - c
        ang = math.atan2(v @ X, v @ U)
        span = math.atan2(e['r'] * 0.95 * e.get('openv', 1.0), max(np.linalg.norm(v), 1e-3))
        self.info['eye'] = (ang, span)
        return self.info['eye']

    def fit_tube(self):
        T, B = self.T, self.B
        G = self.G
        O, D, ids, rmax = [], [], [], []
        self.thetas = []
        for r in range(topo.R):
            th = self.theta(r)
            self.thetas.append(th)
            for k in range(M // 2 + 1):
                if ('ring', r, k) not in T.index:
                    continue
                d = np.cos(th[k]) * self.U[r] + np.sin(th[k]) * X
                O.append(self.C[r])
                D.append(d)
                ids.append(T.index[('ring', r, k)])
        O, D = np.array(O), np.array(D)
        hit = B.S.ray(O, D, smax_=np.full(len(O), G.len * 0.5), groups=B.params.get('hide', None))
        # outliers: a ray that runs on inside a neighbouring mass (down a thigh from the tail, down the throat from
        # the jaw) or finds no exit is replaced by its ring neighbours' radius
        rk = [(T.roles[v][1], T.roles[v][2]) for v in ids]
        H = np.full((topo.R, M // 2 + 1), np.nan)
        for (r, k), h in zip(rk, hit):
            H[r, k] = h
        for r in range(topo.R):
            row = H[r]
            med = np.nanmedian(row)
            bad = np.isnan(row) | (row > med * B.params.get('outlier', 2.0))
            # holes have no vertex: keep them NaN but do not count them as bad
            exists = np.array([('ring', r, k) in T.index for k in range(M // 2 + 1)])
            bad &= exists
            if bad.any() and (~bad & exists).sum() >= 3:
                ks = np.arange(M // 2 + 1)
                good = ~bad & exists
                # mirror across both midline ends so interpolation wraps round the dorsal and ventral midlines
                kk = np.concatenate([-ks[good][::-1], ks[good], M - ks[good][::-1]])
                vv = np.concatenate([row[good][::-1], row[good], row[good][::-1]])
                o = np.argsort(kk)
                row[bad] = np.interp(ks[bad], kk[o], vv[o])
            H[r] = row
        hit = np.array([H[r, k] for (r, k) in rk])
        P = O + D * hit[:, None]
        for i, v in enumerate(ids):
            self.P[v] = P[i]

    # ---------------------------------------------------------------- the head's openings
    def fit_mouth(self):
        T, B = self.T, self.B
        CM, NOSE = RINGS['CM'], RINGS['NOSE']
        hd = B.marks['head']
        lipgap = B.params.get('lip_gap', 0.06) * hd['HL'] * 0.1
        for r in range(CM, topo.R):
            vu = T.index[('ring', r, KL)]
            p = self.P[vu].copy()
            if r > CM:
                vl = T.index[('lip', r, KL)]
                self.P[vu] = p + self.U[r] * lipgap - X * lipgap * 0.5
                self.P[vl] = p - self.U[r] * lipgap - X * lipgap * 0.5
                self.fixed[[vu, vl]] = True
            # palate and mouth floor: inside the head, either side of the lip line, on the midline
            q = p.copy()
            q[0] = 0.0
            depth = max(abs(p[0]) * 0.55, hd['HL'] * 0.02)
            vp, vf = T.index[('palate', r)], T.index[('floor', r)]
            self.P[vp] = q + self.U[r] * depth * 0.35 - self.Tn[r] * depth * 0.2
            self.P[vf] = q - self.U[r] * depth * 0.25 - self.Tn[r] * depth * 0.2
            self.fixed[[vp, vf]] = True
        # the nose caps and the front of the lips
        c = self.C[NOSE]
        f = self.Tn[NOSE]
        u = self.U[NOSE]
        lipR = self.P[T.index[('ring', NOSE, KL)]]
        lipL = lipR * np.array([-1, 1, 1])
        lc = (lipR + lipL) / 2
        for side, sign in (('u', 1), ('l', -1)):
            pts = []
            for i in range(3):
                t = (i + 1) / 4
                tgt = lipR * (1 - t) + lipL * t
                d = nrm(tgt - c + f * np.linalg.norm(lipR - lc) * 0.9 * math.sin(t * math.pi))
                h = B.S.ray(c[None], d[None], smax_=np.array([hd['HL']]))[0]
                pt = c + d * (0.0 if np.isnan(h) else h)
                pt = pt + u * sign * lipgap
                pts.append(pt)
            for i in range(3):
                self.P[T.index[('frontlip', side, i)]] = pts[i]
            self.fixed[[T.index[('frontlip', side, i)] for i in range(3)]] = True
        # cap centres: the nose pad above the lip line, the chin below
        for side, sign in (('u', 1), ('l', -1)):
            d = nrm(f * 1.0 + u * sign * 0.55)
            o = c + u * sign * 0.0
            h = B.S.ray(o[None], d[None], smax_=np.array([hd['HL']]))[0]
            self.P[T.index[('nosecap', side)]] = o + d * (0.0 if np.isnan(h) else h * 0.985)
            self.fixed[T.index[('nosecap', side)]] = True

    def fit_eyes(self):
        T, B = self.T, self.B
        e = B.marks['eye']
        E, g, rr = e['c'], e['gaze'], e['r']
        hd = B.marks['head']
        fwd, up = hd['f'], hd['up']
        # the eye's own frame: g out of the head, a along the head (toward the nose), b up
        a = nrm(fwd - g * (fwd @ g))
        b = nrm(np.cross(g, a))
        if b @ up < 0:
            b = -b
        A_ = math.radians(e.get('canthus', 52))
        up_lid = math.radians(e.get('upper', 34)) * e.get('open', 1.0)
        lo_lid = math.radians(e.get('lower', 26)) * e.get('open', 1.0)
        loop = T.loops['eyel']
        r0, r1, k0, k1 = T.holes['eyel']
        R_ = rr * e.get('lid_r', 1.04)
        pts, inner = [], []
        for i, v in enumerate(loop):
            _, r, k = T.roles[v]
            t = (r - r0) / (r1 - r0)               # 0 rear .. 1 front
            al = (-1 + 2 * t) * A_
            if k == k0:
                be = up_lid * max(0.0, 1 - (al / A_) ** 2) ** 0.75
            elif k == k1:
                be = -lo_lid * max(0.0, 1 - (al / A_) ** 2) ** 0.85
            else:
                be = 0.0
            if r in (r0, r1) and k in (k0, k1):
                al *= 0.84
                be *= 0.9 if be != 0 else 1
                if be == 0:
                    be = (up_lid if k == k0 else -lo_lid) * 0.35
            # a point on the eyeball's sphere at (al, be) from the gaze axis
            d = nrm(g * math.cos(al) * math.cos(be) + a * math.sin(al) * math.cos(be) + b * math.sin(be))
            # the lids ride the corneal dome where it reaches under them (parts.eye_radius), not the bare ball
            dome = lambda dd: float(_PARTS.eye_radius(e, math.acos(max(-1.0, min(1.0, float(dd @ g)))))) / rr  # noqa: E731
            pts.append(E + d * R_ * 1.06 * dome(d))
            di = nrm(g * math.cos(al * 0.9) * math.cos(be * 0.88) + a * math.sin(al * 0.9) * math.cos(be * 0.88) + b * math.sin(be * 0.88))
            inner.append(E + di * R_ * 0.99 * dome(di))
        for i, v in enumerate(loop):
            self.P[v] = pts[i]
            self.fixed[v] = True
            w = T.index[('lid', 'l', i)]
            self.P[w] = inner[i]
            self.fixed[w] = True
        self.info['eye_frame'] = (E, g, a, b, R_)

    # ---------------------------------------------------------------- limbs
    def fit_limbs(self):
        T, B = self.T, self.B
        for key in ('f', 'm', 'h'):
            lb_name = key + 'l'
            loop = T.loops[lb_name]
            LP = self.P[loop]
            if key not in B.limbs:
                self.collapse(lb_name, LP)
                continue
            lb = B.limbs[key]
            E = self.emerge[key]
            path = [E] + [j for j in lb.J[1:]]
            if lb.end is not None:
                path[-1] = np.asarray(lb.end, dtype=np.float64)
            seg = np.linalg.norm(np.diff(np.array(path), axis=0), axis=1)
            cum = np.concatenate([[0], np.cumsum(seg)])
            tot = cum[-1]
            fr = lb.__dict__.get('rings')
            # ring stations: the first two close under the socket, the rest by arc length with a ring on each joint
            if fr is None:
                fr = self.limb_fracs(cum / tot)
            group = {'limb:%sl' % key}
            loopc = LP.mean(axis=0)
            prev_dirs = None
            ring_pts = []
            for j in range(1, NL + 1):
                s = fr[j - 1] * tot
                i = int(np.clip(np.searchsorted(cum, s) - 1, 0, len(seg) - 1))
                f = (s - cum[i]) / max(seg[i], 1e-9)
                c = path[i] * (1 - f) + path[i + 1] * f
                # the ring's axis: the segment's direction, bisected near joints
                d0 = nrm(path[i + 1] - path[i])
                if f > 0.8 and i + 1 < len(seg):
                    d1 = nrm(path[i + 2] - path[i + 1])
                    k = (f - 0.8) / 0.2 * 0.5
                    d0 = nrm(d0 * (1 - k) + d1 * k)
                elif f < 0.2 and i > 0:
                    dm = nrm(path[i] - path[i - 1])
                    k = (0.2 - f) / 0.2 * 0.5
                    d0 = nrm(d0 * (1 - k) + dm * k)
                Fw = nrm(np.array([0, 0, 1.0]) - d0 * d0[2])
                Lt = np.cross(d0, Fw)
                # ring 1 aims its rays at the socket loop's vertices (no twist); later rings ease to even spacing
                vecs = LP - c
                vecs -= np.outer(vecs @ d0, d0)
                angs = np.arctan2(vecs @ Lt, vecs @ Fw)
                if j == 1:
                    self.info.setdefault('limb_ang', {})[key] = angs
                base = self.info['limb_ang'][key]
                un = np.unwrap(base)
                sgn = 1 if un[-1] > un[0] else -1
                even = base[0] + sgn * np.arange(L) * 2 * np.pi / L
                wv = min(1.0, (j - 1) / 3.0)
                ang = np.unwrap(base) * (1 - wv) + even * wv
                dirs = np.cos(ang)[:, None] * Fw + np.sin(ang)[:, None] * Lt
                rad = np.interp(s, cum, [lb.radii[0] * (1 - lb.emerge) + lb.radii[1] * lb.emerge] + list(lb.radii[1:len(path)]))
                smax = np.full(L, rad * 2.6 + 0.02)
                if j <= 2:
                    h = B.S.ray(np.repeat(c[None], L, 0), dirs, smax_=smax)
                    h2 = B.S.ray(np.repeat(c[None], L, 0), dirs, groups=group, smax_=smax)
                    h = np.where(np.isnan(h), h2, h)
                else:
                    h = B.S.ray(np.repeat(c[None], L, 0), dirs, groups=group, smax_=smax)
                h = np.where(np.isnan(h), rad, h)
                pts = c + dirs * h[:, None]
                ring_pts.append(pts)
                for i2 in range(L):
                    v = T.index[('limb', lb_name, j, i2)]
                    self.P[v] = pts[i2]
            cap = T.index[('limbcap', lb_name)]
            dl = nrm(path[-1] - path[-2])
            self.P[cap] = path[-1] + dl * lb.radii[-1] * 0.3
            self.info.setdefault('limb_path', {})[key] = (path, cum, fr)

    def limb_fracs(self, jf):
        """ring fractions along a limb path whose joints sit at fractions jf (0 = emergence .. 1 = end)"""
        # rings 1, 2 near the top; then distribute the remaining 9 so each joint gets a ring
        out = [0.03, 0.12]
        joints = list(jf[1:-1])
        rest = NL - 2
        pts = np.linspace(0.12, 1.0, rest + 1)[1:]
        # snap the nearest ring to each joint
        pts = list(pts)
        for jj in joints:
            i = int(np.argmin([abs(p - jj) for p in pts]))
            pts[i] = jj
        pts = sorted(pts)
        out += pts
        return out[:NL]

    def collapse(self, lb_name, LP):
        """a limb that is not there: its rings shrink onto the socket patch, flush with the hide"""
        T, B = self.T, self.B
        c = LP.mean(axis=0)
        for j in range(1, NL + 1):
            t = j / (NL + 1)
            pts = LP * (1 - t) + c * t
            pts = B.S.project(pts, iters=3)
            for i2 in range(L):
                self.P[T.index[('limb', lb_name, j, i2)]] = pts[i2]
        cap = T.index[('limbcap', lb_name)]
        self.P[cap] = B.S.project(c[None], iters=3)[0]

    def fit_tail_tip(self):
        T, B = self.T, self.B
        c0, c1 = self.C[0], self.C[1]
        d = nrm(c0 - c1)
        h = B.S.ray(c0[None], d[None], smax_=np.array([0.3]))[0]
        self.P[T.index[('tailtip',)]] = c0 + d * (0.01 if np.isnan(h) else h)

    # ---------------------------------------------------------------- relax and mirror
    def mirror(self):
        T = self.T
        for v in range(T.n):
            if T.primary[v]:
                w = T.mir[v]
                if w != v:
                    self.P[w] = self.P[v] * np.array([-1, 1, 1])
                else:
                    self.P[v][0] = 0.0
        # midline vertices exactly on x = 0
        for v, role in enumerate(T.roles):
            if role[0] in ('ring', 'lip') and role[2] in (0, M // 2):
                self.P[v][0] = 0.0

    def relax(self, iters=4, lam=0.35):
        T, B = self.T, self.B
        nb = [[] for _ in range(T.n)]
        for f in T.faces:
            n = len(f)
            for i in range(n):
                a, b = f[i], f[(i + 1) % n]
                nb[a].append(b)
                nb[b].append(a)
        nb = [list(set(x)) for x in nb]
        free = np.array([T.primary[v] and not self.fixed[v] and T.roles[v][0] in ('ring',) for v in range(T.n)])
        # only the tube relaxes (limb rings 3+ keep their bone-true sections)
        idx = np.nonzero(free)[0]
        for _ in range(iters):
            avg = np.array([self.P[nb[v]].mean(axis=0) for v in idx])
            p = self.P[idx]
            n = B.S.normal(p)
            dlt = avg - p
            dlt -= n * (dlt * n).sum(1, keepdims=True)
            p = p + dlt * lam
            d = B.S.eval(p)
            p -= n * d[:, None]
            self.P[idx] = p
            self.mirror()

    def run(self):
        self.stations()
        self.fit_tube()
        self.fit_eyes()
        self.fit_mouth()
        self.fit_limbs()
        self.fit_tail_tip()
        self.mirror()
        self.relax()
        self.mirror()
        return self.P


def nrm_rows(a):
    return a / np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9)
