"""The dusk theme's drawings: the little wolf by the moon in a dusk sky, and the
savanna around it (grass, a far acacia, fireflies, a dragonfly, birds).

At Dock and toolbar sizes the icon shows just the wolf and the moon.
The smaller details belong to the empty states.

Each drawing has its own prefix for SVG IDs.
"""
from figure import color_figure, mono_figure

# The sky starts at the desktop's Dusk ink and fades to peach.
SKY = ('#3d3768', '#8d80b3', '#e7c3b2')
SKY_DARK = ('#141224', '#1d1933', '#2c2440')
MOON = '#f6f0e2'
INDIGO, PLUM, ROSE, PEACH, LAV, DUSK = '#2c335f', '#4b3a78', '#d07a9c', '#ee9f78', '#9a83d8', '#7a4f86'
TREE = '#3a3a6e'
INK = '#2c2f5e'


BLADES_A = [(0, 150, -46, 13, INDIGO), (16, 200, -10, 14, PLUM), (32, 140, 40, 12, ROSE), (-18, 110, -64, 11, PEACH), (44, 170, 60, 12, LAV), (8, 90, 20, 11, DUSK)]
BLADES_B = [(0, 130, 36, 12, PLUM), (-16, 170, -30, 13, ROSE), (18, 100, 56, 11, INDIGO), (-30, 90, -60, 11, LAV), (28, 150, 14, 12, PEACH)]


def tuft(x, y, s, blades):
    """Grass: tapered blades from one root, leaning out."""
    out = []
    for dx, h, lean, w, col in blades:
        bx = x + dx * s
        tipx, tipy = bx + lean * s, y - h * s
        c1x = bx + lean * .2 * s
        out.append(f'<path d="M{bx - w * s:.1f} {y} C{c1x - w * s * .6:.1f} {y - h * s * .45:.1f} {tipx - lean * s * .15:.1f} {tipy + h * s * .25:.1f} {tipx:.1f} {tipy:.1f} '
                   f'C{tipx - lean * s * .05:.1f} {tipy + h * s * .3:.1f} {c1x + w * s * .6:.1f} {y - h * s * .4:.1f} {bx + w * s:.1f} {y} Z" fill="{col}"/>')
    return ''.join(out)


def acacia(x, y, s, col=TREE):
    """The umbrella thorn: a flat crown on a forked trunk, far away."""
    return (f'<g transform="translate({x} {y}) scale({s})" fill="{col}">'
            '<path d="M-2 0 L-1.5 -34 L-14 -50 L-12 -51 L-0.5 -38 L1 -52 L3 -52 L1.6 -38 L13 -50 L15 -49 L2 -33 L2 0 Z"/>'
            '<path d="M-46 -52 C-40 -60 -20 -66 -2 -64 C14 -70 40 -64 48 -55 C40 -50 22 -51 4 -50 C-16 -49 -36 -47 -46 -52 Z"/></g>')


def firefly(x, y, r=4):
    return (f'<circle cx="{x}" cy="{y}" r="{r * 2}" fill="#ffd27a" opacity=".45"/>'
            f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fffbe8"/>')


def bird(x, y, s):
    return (f'<path transform="translate({x} {y}) scale({s})" d="M-10 0 C-6 -4 -2 -4 0 0 C2 -4 6 -4 10 0 C6 -2 2 -1 0 2 C-2 -1 -6 -2 -10 0 Z" '
            f'fill="{INK}" opacity=".8"/>')


def scene(p, mode='light', small=False):
    """One 100-unit drawing for macOS, iOS and both in-app emblems.
    The moon sits centred at (50, 49) with r=36; the wolf is optically centred
    inside the moon so ears, nose and tail stay balanced on every mask."""
    if mode == 'tinted':
        wolf = mono_figure('#ffffff', '#000000')
        return '', (f'<circle cx="50" cy="49" r="36" fill="#ffffff" fill-opacity=".2"/>'
                    f'<g transform="translate(15.5 16) scale(.69)">{wolf}</g>')
    if mode == 'dark':
        sky = SKY_DARK
        moon_markup = '<circle cx="50" cy="49" r="36" fill="#d6ccf6" fill-opacity=".14"/>'
        coat_stops = ('#dfa974', '#9e6a4f')
        saddle, pale, eye, edge = '#2a223d', '#f0dbb8', '#1b1629', '#1e1a32'
    else:
        sky = SKY
        moon_markup = f'<circle cx="50" cy="49" r="36" fill="{MOON}"/>'
        coat_stops = ('#cb9869', '#8f5d42')
        saddle, pale, eye, edge = '#3b3350', '#ead2ab', '#2b2541', MOON
    defs = (f'<linearGradient id="{p}sky" x2="0" y2="1">'
            f'<stop stop-color="{sky[0]}"/><stop offset=".5" stop-color="{sky[1]}"/>'
            f'<stop offset="1" stop-color="{sky[2]}"/></linearGradient>'
            f'<linearGradient id="{p}coat" gradientUnits="userSpaceOnUse" x1="70" y1="22" x2="30" y2="94">'
            f'<stop stop-color="{coat_stops[0]}"/><stop offset="1" stop-color="{coat_stops[1]}"/></linearGradient>')
    if small:
        wolf = mono_figure('#6a402e', MOON)
        return defs, (f'<circle cx="50" cy="49" r="37" fill="{MOON}"/>'
                      f'<g transform="translate(11 11) scale(.78)">{wolf}</g>')
    wolf = color_figure(edge=edge, coat=f'url(#{p}coat)', clip=f'{p}body', saddle=saddle, pale=pale, eye=eye)
    return defs, (f'{moon_markup}'
                  f'<g transform="translate(15.5 16) scale(.69)">{wolf}</g>')


def app_icon(small=False):
    """The macOS icon grid; small sizes drop the outer shadow and simplify the
    wolf silhouette so 16px and 32px stay crisp."""
    defs, body = scene('oid-' if not small else 'oids-', mode='light', small=small)
    if small:
        return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="1024" height="1024">'
                f'<defs>{defs}</defs>'
                '<rect width="100" height="100" rx="22" fill="url(#oids-sky)"/>'
                f'{body}</svg>\n')
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024"><defs>'
            f'{defs}<filter id="oid-shadow" x="-10%" y="-10%" width="120%" height="125%">'
            '<feDropShadow dx="0" dy="8" stdDeviation="10" flood-color="#000" flood-opacity=".22"/></filter></defs>'
            '<rect x="100" y="100" width="824" height="824" rx="185" fill="url(#oid-sky)" filter="url(#oid-shadow)"/>'
            f'<g transform="translate(100 100) scale(8.24)">{body}</g></svg>\n')


def square_body(mode='light'):
    """Full bleed for platforms that apply their own icon mask."""
    p = f'ois-{mode}-'
    defs, body = scene(p, mode=mode)
    bg = '#000000' if mode == 'tinted' else f'url(#{p}sky)'
    defs_tag = f'<defs>{defs}</defs>' if defs else ''
    return f'{defs_tag}<rect width="100" height="100" fill="{bg}"/>{body}'


def emblem_body():
    defs, body = scene('oed-')
    return f'<defs>{defs}</defs><circle cx="50" cy="50" r="50" fill="url(#oed-sky)"/>{body}'


def horizon(p='ohz-'):
    """A small horizon for an empty page, 420 x 120: a soft ground line, two
    tufts, a far acacia, birds and fireflies."""
    body = (f'<linearGradient id="{p}line" x1="0" x2="1"><stop offset="0" stop-color="#e9b9c8" stop-opacity="0"/><stop offset=".5" stop-color="#e9b9c8" stop-opacity=".55"/>'
            f'<stop offset="1" stop-color="#e9b9c8" stop-opacity="0"/></linearGradient>')
    art = (f'<rect x="40" y="112" width="340" height="3" rx="1.5" fill="url(#{p}line)"/>'
           + acacia(268, 113, .72, '#4b3f7e') + bird(150, 34, 1.1) + bird(170, 42, .75)
           + tuft(110, 116, .36, BLADES_A) + tuft(330, 116, .3, BLADES_B)
           + firefly(205, 62, 2.6) + firefly(360, 50, 2) + firefly(70, 70, 1.8))
    return f'<defs>{body}</defs>{art}'


def dragonfly(p='odf-'):
    """One dragonfly, in a -40 -30 80 70 box."""
    return (f'<defs><linearGradient id="{p}wing"><stop stop-color="#a99af0"/><stop offset="1" stop-color="#f4a6b8"/></linearGradient>'
            f'<linearGradient id="{p}wing2"><stop stop-color="#f6b693"/><stop offset="1" stop-color="#9fb8f0"/></linearGradient></defs>'
            '<g transform="rotate(-18)">'
            f'<ellipse cx="-11" cy="-6" rx="13" ry="4.5" transform="rotate(-18 -11 -6)" fill="url(#{p}wing)"/>'
            f'<ellipse cx="11" cy="-6" rx="13" ry="4.5" transform="rotate(18 11 -6)" fill="url(#{p}wing)"/>'
            f'<ellipse cx="-10" cy="1" rx="11" ry="4" transform="rotate(14 -10 1)" fill="url(#{p}wing2)"/>'
            f'<ellipse cx="10" cy="1" rx="11" ry="4" transform="rotate(-14 10 1)" fill="url(#{p}wing2)"/>'
            f'<path d="M-1.6 -10 L1.6 -10 L1.2 26 L-1.2 26 Z" fill="{INK}"/><circle cx="0" cy="-11" r="2.6" fill="{INK}"/></g>')


def pose_grass():
    """Grass and a firefly at a pose's feet, laid over the pose's 100 box: a
    tuft each side of where the wolf sits."""
    return (tuft(16, 100, .16, BLADES_A) + tuft(88, 100, .12, BLADES_B)
            # Outside the pose's box, so they never land on the wolf whatever its pose.
            + firefly(106, 18, 1.4) + firefly(-6, 36, 1.1))
