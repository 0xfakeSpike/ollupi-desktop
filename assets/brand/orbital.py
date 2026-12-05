"""Ollupi's wolf framed by a moon and a satellite orbit."""
from figure import mono_figure

SPACE, ICE, PAPER = '#101e2e', '#9be3ed', '#e1effb'


def emblem():
    return (f'<circle cx="50" cy="50" r="49" fill="{SPACE}"/>'
            f'<circle cx="55" cy="42" r="23" fill="none" stroke="{ICE}" stroke-width="1.3"/>'
            f'<g transform="rotate(-24 50 54)" fill="none" stroke="{ICE}">'
            '<ellipse cx="50" cy="54" rx="46" ry="15" stroke-width="1.4"/>'
            '<ellipse cx="50" cy="54" rx="44" ry="19" stroke-dasharray="1 4" opacity=".6"/></g>'
            f'<g transform="translate(19 19) scale(.62)">{mono_figure(PAPER, SPACE)}</g>'
            f'<path d="M21 26h8m-4-4v8" stroke="{ICE}"/>'
            f'<circle cx="83" cy="33" r="2.4" fill="{ICE}"/>')


def app_icon():
    return ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024">'
            f'<rect x="100" y="100" width="824" height="824" rx="185" fill="{SPACE}"/>'
            f'<g transform="translate(100 100) scale(8.24)">{emblem()}</g></svg>\n')
