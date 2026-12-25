# The little wolf: one source for every mark and icon. Coordinates are in a
# 100x100 box, the wolf sitting in profile facing right.
BODY = ('M30 95 C18 95 13 83 19 73 C23 65 31 59 39 55 C43 47 45 39 46 31 '
        'L44.5 7 C44.5 4.5 47.5 4 48.5 6.5 L54.5 19.5 L58 5.5 C58.5 3 61.5 3 62 5.5 L63.5 22 '
        'C68 23.5 71.5 26 74 29 L86 34.5 C89 35.8 88.6 40 85.5 40.2 L74 41.5 '
        'C70.5 44 68.5 48 67.5 54 C66.5 62 68 72 69 82 L70 92 C70.2 94 69 95.3 67 95.3 '
        'L63.5 95.3 C61.5 95.3 61 93.8 61 92.5 L60 82 L58.5 92.5 C58.3 94.3 57 95.3 55 95.3 L50 95.3 Z')
# Along the top of the back, nape to tail base: an area clipped to the body,
# so its outer edge is the back's own edge.
SADDLE = ('M8 92 L8 40 L30 40 L46.8 33 C48.4 44 44.5 52.5 37 59.5 '
          'C30 65.5 24.5 72 21.8 82 Z')
# Pale inner ears and a pale throat, as a black-backed jackal has; the throat
# is clipped to the body too.
EARS = 'M47.4 11.5 L51.4 19.8 L48.6 20.4 Z M59.9 10.2 L61 20.4 L58.6 19.4 Z'
THROAT = ('M92 44 L72.5 44.5 C69.2 47.5 66.8 51.5 65.7 56.5 '
          'C64.8 61.5 65.6 68 69.2 76 L92 76 Z')
TAIL = ('M23 79.5 C12.5 83.2 9.5 96.2 23.5 98.2 C34.5 99.8 45.5 98.8 54 96.4 '
        'C56.8 95.6 56.6 92.2 53.8 92.4 C43.5 93.8 33.5 93.5 27 89.6 C24.2 87.9 23.3 84 23 79.5 Z')
TIP = ('M45.2 94.3 C48.8 94.1 51.4 93.5 53.8 92.4 C56.6 92.2 56.8 95.6 54 96.4 '
       'C51.1 97.2 48.2 97.8 45.2 98.1 C43.7 96.8 43.7 95.4 45.2 94.3 Z')
EYE = (70.5, 31, 2.3)

# The ground is oat, lit from above: a light icon that stands out in the Dock
# and belongs with the interface's stone and moss. Moon, coat and the dark of
# saddle and eye sit on it.
GROUND_TOP = '#f4ecda'
GROUND = '#e3d5b6'    # the ground's lower, deeper oat; also what shows between tail and body
MOON = '#fffaf0'      # the moon: paler than the ground
MOON_EDGE = '#e6d8bb' # a hairline round the moon, so it does not melt into the ground
TAN = '#c08a55'       # the coat
DARK = '#2b2541'      # the eye
SADDLE_C = '#3b3350'  # the saddle and tail tip
PALE = '#ead2ab'      # inner ears and throat: the coat, lighter (not the moon, or it reads as a hole)

def color_figure(edge=None, coat=TAN, clip='ollupi-body', saddle=SADDLE_C, pale=PALE, eye=DARK):
    """The wolf in colour; edge is the subtle gap between tail and body."""
    tail_stroke = f' stroke="{edge}" stroke-width="1.2" stroke-linejoin="round" paint-order="stroke"' if edge else ''
    return (f'<clipPath id="{clip}"><path d="{BODY}"/></clipPath>'
            f'<path d="{BODY}" fill="{coat}"/>'
            f'<g clip-path="url(#{clip})"><path d="{THROAT}" fill="{pale}"/>'
            f'<path d="{SADDLE}" fill="{saddle}"/></g>'
            f'<path d="{EARS}" fill="{pale}"/>'
            f'<path d="{TAIL}" fill="{coat}"{tail_stroke}/>'
            f'<path d="{TIP}" fill="{saddle}"/>'
            f'<circle cx="{EYE[0]}" cy="{EYE[1]}" r="{EYE[2]}" fill="{eye}"/>')

def mono_figure(fill, ground):
    """One colour, for small sizes and beside the wordmark."""
    return (f'<path d="{BODY}" fill="{fill}"/>'
            f'<path d="{TAIL}" fill="{fill}" stroke="{ground}" stroke-width="2" paint-order="stroke"/>'
            f'<circle cx="{EYE[0]}" cy="{EYE[1]}" r="{EYE[2]}" fill="{ground}"/>')

def ground(id_):
    """The oat ground's gradient, lit from above."""
    return (f'<linearGradient id="{id_}" x1="0" y1="0" x2="0" y2="1">'
            f'<stop offset="0" stop-color="{GROUND_TOP}"/><stop offset="1" stop-color="{GROUND}"/></linearGradient>')

def moon(r=36):
    return f'<circle cx="50" cy="49" r="{r}" fill="{MOON}" stroke="{MOON_EDGE}" stroke-width="1"/>'

def emblem_body():
    """The oat disc with the moon and the wolf, in a 100 box: avatars, README,
    the about page."""
    return (f'<defs>{ground("ollupi-ground")}</defs><circle cx="50" cy="50" r="50" fill="url(#ollupi-ground)"/>{moon()}'
            f'<g transform="translate(15.5 16) scale(.69)">{color_figure(edge=MOON)}</g>')

def emblem(size=100):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" width="{size}" height="{size}">{emblem_body()}</svg>'
