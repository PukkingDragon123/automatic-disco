"""PIXEL ICONS · hand-drawn HUD sprites for the readouts and keys that had only a studio render (polish 2): the time
selector's pause and speeds, close, the vital tiles' battery, oxygen cylinder, pod and worker, the survey globe. Each
is a physical thing from the colony's kit (a steel bar, a painted cell, a gas bottle with a white shoulder), drawn
stroke by stroke on the 32 x 32 grid and finished by px.finish like every other sprite."""
import px
from gen import G


def _done(g):
    px.shrink_to_fit(g.p)
    return g.p


def pause():
    g = G(41)
    for x0 in (8, 18):
        pid = g.poly([(x0, 6), (x0 + 6, 6), (x0 + 6, 26), (x0, 26)], 'steel', 3.4)
        g.line([(x0, 7), (x0, 25)], 'steel', 5.2, part=pid)
        g.dot(x0 + 3, 8, 'steel', 1.6, part=pid)                      # a fixing hole near the top of each bar
    return _done(g)


def speed(n):
    def f():
        g = G(42 + n)
        w = 14 if n == 1 else 11 if n == 2 else 8
        x0 = 16 - (w * n - (n - 1) * 3) // 2
        for i in range(n):
            x = x0 + i * (w - 3)
            pid = g.poly([(x, 7), (x + w, 16), (x, 25)], 'brass', 3.6 - 0.25 * i)
            g.line([(x, 8), (x, 24)], 'brass', 5.0, part=pid)
        return _done(g)
    return f


def close():
    g = G(46)
    a = g.poly([(6, 9), (9, 6), (26, 23), (23, 26)], 'coral', 3.2)
    g.poly([(23, 6), (26, 9), (9, 26), (6, 23)], 'coral', 3.0)
    g.line([(7, 9), (9, 7)], 'steel', 4.4, part=a)                     # paint chipped off one bar end
    g.ell(16, 16, 2.6, 2.6, 'steel', 4.0)
    g.dot(16, 16, 'steel', 1.4)
    return _done(g)


def battery():
    g = G(47)
    body = g.poly([(9, 9), (23, 9), (23, 28), (9, 28)], 'olive', 3.0)
    g.poly([(8, 7), (24, 7), (24, 10), (8, 10)], 'basalt', 2.2)                        # the moulded lid
    g.poly([(11, 4), (14, 4), (14, 7), (11, 7)], 'brass', 4.2)                         # + terminal
    g.poly([(18, 5), (21, 5), (21, 7), (18, 7)], 'steel', 3.4)                         # - terminal
    g.poly([(10, 14), (22, 14), (22, 21), (10, 21)], 'paper', 4.6, part=body)           # the label
    g.line([(17, 15), (14, 18), (18, 18), (15, 21)], 'signalYellow', 4.0)             # a bolt stencilled on it
    g.line([(9, 27), (13, 27)], 'olive', 1.6, part=body)                              # scuffed foot
    return _done(g)


def oxygen():
    g = G(48)
    body = g.poly([(11, 11), (21, 11), (21, 29), (11, 29)], 'slate', 3.2)
    g.ell(16, 11, 5, 4, 'paper', 4.8)                                                  # the white shoulder (oxygen)
    g.poly([(11, 11), (21, 11), (21, 13), (11, 13)], 'paper', 4.4, part=body)
    g.poly([(14, 4), (18, 4), (18, 8), (14, 8)], 'brass', 4.0)                         # valve
    g.line([(18, 5), (22, 5)], 'brass', 3.4)                                          # the valve's outlet
    g.line([(12, 22), (20, 22)], 'slate', 1.8, part=body)                             # a rub ring from the rack
    return _done(g)


def pod():
    g = G(49)
    for a, b in (((9, 20), (5, 29)), ((23, 20), (27, 29)), ((16, 22), (16, 29))):
        g.line([a, b], 'steel', 2.6, w=2)                                             # the landing legs
    dome = g.ell(16, 14, 10, 10, 'paper', 4.2)
    g.poly([(6, 15), (26, 15), (25, 19), (7, 19)], 'rust', 4.0, part=dome)            # the orange band
    g.poly([(10, 9), (22, 9), (21, 11), (11, 11)], 'basalt', 1.4)                      # the window slot
    g.line([(16, 2), (16, 5)], 'steel', 4.0)                                          # antenna
    return _done(g)


def worker():
    g = G(50)
    head = g.poly([(7, 9), (25, 9), (26, 25), (6, 25)], 'ochre', 3.6)
    g.poly([(8, 13), (24, 13), (24, 18), (8, 18)], 'basalt', 1.6, part=head)          # the visor band
    g.ell(19, 15, 2, 2, 'sky', 3.8)                                                    # one lens, off centre
    g.line([(7, 24), (12, 24)], 'steel', 4.2, part=head)                              # worn-through paint on the chin
    g.line([(11, 9), (11, 4)], 'steel', 3.6)                                          # antenna and its tip
    g.dot(11, 3, 'coral', 4.0)
    g.poly([(12, 25), (20, 25), (19, 29), (13, 29)], 'steel', 2.8)                    # the neck
    return _done(g)


def globe():
    g = G(51)
    sea = g.ell(16, 16, 12, 12, 'water', 2.8)
    g.blob(12, 12, 5, 'moss', 3.2, part=sea)
    g.blob(20, 20, 4, 'olive', 3.4, part=sea)
    g.blob(22, 9, 2.4, 'sand', 3.8, part=sea)
    return _done(g)


HUD = {'hud:pause': pause, 'hud:x1': speed(1), 'hud:x2': speed(2), 'hud:x3': speed(3), 'hud:close': close,
       'hud:battery': battery, 'hud:o2': oxygen, 'hud:pod': pod, 'hud:worker': worker, 'hud:globe': globe}
