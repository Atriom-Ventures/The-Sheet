# Contrast of every text/background pair the app uses, in light and dark themes (WCAG 1.4.3 / 1.4.11).
# Reads the color tokens from app.css. Add a pair to PAIRS whenever a new color combination is used.
# Usage: python3 contrast.py [-v]   (-v lists every pair, not just failures)
import re, sys, os
css = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'app.css')).read()
def tokens(block):
    return dict(re.findall(r'--([\w-]+):\s*(#[0-9A-Fa-f]{6}|#[0-9A-Fa-f]{3}|rgba?\([^)]*\))', block))
light = tokens(css[css.index(':root{'):css.index('}', css.index(':root{'))])
dark_start = css.index(':root[data-theme="dark"]{')
dark = dict(light); dark.update(tokens(css[dark_start:css.index('}', dark_start)]))
def rgb(h):
    h = h.lstrip('#')
    if len(h) == 3: h = ''.join(c*2 for c in h)
    return tuple(int(h[i:i+2], 16)/255 for i in (0, 2, 4))
def lum(c):
    f = lambda v: v/12.92 if v <= 0.03928 else ((v+0.055)/1.055)**2.4
    r, g, b = map(f, c); return 0.2126*r + 0.7152*g + 0.0722*b
def ratio(a, b):
    la, lb = lum(rgb(a)), lum(rgb(b)); hi, lo = max(la, lb), min(la, lb); return (hi+0.05)/(lo+0.05)
# (foreground, background, minimum, where it's used)
PAIRS = [
 ('muted','bg',4.5,'Now: the block’s times and count, an earlier block’s name, a floor pack’s job counts'), ('muted','surface',4.5,'Now: where Note and Order stand'), ('lamp','sunk',3,'Now: Note’s and Order’s icons while pressed'), ('muted','surface',4.5,'floor pack: the “made on” lines and the hints in the pack panels'), ('ink','surface',4.5,'floor pack: what’s in it, the list in More'),
 ('muted','go-soft',4.5,'Crew: on break since, and the dashes under a scheduled break on that line'), ('stop','go-soft',4.5,'Crew: a scheduled break that isn’t a time, on that line'), ('stop','stop-soft',4.5,'Crew: the same on an overdue line'),
 ('ink','bg',4.5,'body text'), ('ink','surface',4.5,'panels'), ('ink','sunk',4.5,'inputs'),
 ('muted','bg',4.5,'hints on page'), ('muted','surface',4.5,'hints in panels'), ('muted','sunk',4.5,'placeholders/sunk'),
 ('lamp','surface',4.5,'lamp text / links?'), ('lamp','lamp-soft',4.5,'Low pill, notes'), ('on-lamp','lamp',4.5,'buttons on lamp'),
 ('go','go-soft',4.5,'OK pill / placed tag'), ('go','surface',4.5,'go text'), ('surface','go',4.5,'pill.ok'),
 ('stop','stop-soft',4.5,'Out pill'), ('ink','stop-soft',4.5,'an out-of-date copy’s name (Follow-ups, More)'), ('muted','stop-soft',4.5,'an out-of-date copy’s dates and place'), ('stop','surface',4.5,'warn-t text'), ('stop','bg',4.5,'warn-t on page'), ('surface','stop',4.5,'pill.late'),
 ('plenty','plenty-soft',4.5,'Plenty pill'), ('none','none-soft',4.5,'tags'), ('band-ink','band',4.5,'blue bands'), ('band-ink','band-2',4.5,'grey bands'),
 ('marker','marker-soft',4.5,'clash panel'), ('ink','marker-soft',4.5,'clash text'), ('muted','marker-soft',4.5,'clash hint'), ('muted','lamp-soft',4.5,'hint in note'),
 ('ink','lamp-soft',4.5,'note text'), ('stop','lamp-soft',4.5,'warning in a note: access lost, order list changed since copied'), ('ink','go-soft',4.5,'text on go-soft'),
 ('hero-ink','hero-bg',4.5,'hero text'), ('hero-dim','hero-bg',4.5,'hero secondary'), ('hero-lamp','hero-bg',4.5,'hero lamp text'),
 ('focus','bg',3,'focus ring vs page'), ('focus','surface',3,'focus ring vs panel'),
 ('field-line','surface',3,'input borders'), ('field-line','sunk',3,'input borders on sunk'), ('field-line','bg',3,'field borders on page'), ('lamp','bg',3,'active tab bar'),
 ('band-text','surface',4.5,'.mini b, add-line'), ('band-text','bg',4.5,'band text on page'), ('band-text','sunk',4.5,'band text on sunk'), ('marker','surface',4.5,'star, order qty'), ('marker','bg',4.5,'marker on page'),
 ('bg','marker',4.5,'To order count'), ('bg','stop',4.5,'armed button'), ('#1C1205','hero-lamp',4.5,'Now button'),
 ('lamp','bg',4.5,'lamp labels on page'), ('go','bg',4.5,'go text on page'), ('ink','none-soft',4.5,'count chips'), ('bg','ink',4.5,'primary buttons'),
 ('muted','none-soft',4.5,'muted on tags'), ('plenty','surface',4.5,'plenty text'),
 ('ink','plenty-soft',4.5,'table numbers on maps'), ('band-text','surface',3,'table outlines on maps'), ('band-text','plenty-soft',3,'table outlines against their fill'), ('none','surface',3,'counter outlines on maps'),
 ('focus','plenty-soft',3,'selected table on maps'), ('ink','sunk',3,'walls against the map edge'), ('stop','surface',3,'closed-for-work hatching'),
 ('bg','ink',4.5,'allergen tag, in it'), ('ink','surface',4.5,'allergen tag, ask or optional'), ('ink','surface',3,'allergen tag outline'), ('lamp','surface',3,'card state bar: draft'), ('go','surface',3,'card state bar: checked'), ('stop','bg',3,'page that won’t fit: outline'),
 ('#FFFFFF','#15202A',4.5,'printed card: solid chip'), ('#15202A','#FFFFFF',4.5,'printed card: text, dashed chip'), ('#15202A','#E1E7E4',4.5,'printed card: equipment chip, grey box'), ('#3D4852','#FFFFFF',4.5,'printed card: soft text'), ('#55626D','#FFFFFF',4.5,'printed card: grey text'),
 ('#15202A','#E3E7E5',4.5,'printed card: equipment chip, grey box (redesign)'), ('#3D4852','#F1F4F2',4.5,'printed card: soft text on the diet panel'), ('#15202A','#F1F4F2',4.5,'printed card: text on the diet panel'), ('#3D4852','#E3E7E5',4.5,'printed card: soft text in the grey box'),
 ('#1B6238','#FFFFFF',4.5,'printed card: vegetarian words, outlined and dashed boxes'), ('#B85C00','#FFFFFF',4.5,'printed card: gluten-free words, outlined and dashed boxes'), ('#1D4F9C','#FFFFFF',4.5,'printed card: dairy-free words, outlined and dashed boxes'),
 ('#FFFFFF','#1B6238',4.5,'printed card: vegetarian Yes box, column head'), ('#FFFFFF','#B85C00',4.5,'printed card: gluten-free Yes box, column head'), ('#FFFFFF','#1D4F9C',4.5,'printed card: dairy-free Yes box, column head'),
 ('#1B6238','#F1F4F2',3,'printed card: vegetarian box outline on its panel'), ('#B85C00','#F1F4F2',3,'printed card: gluten-free box outline on its panel'), ('#1D4F9C','#F1F4F2',3,'printed card: dairy-free box outline on its panel'),
 ('ink','sunk',4.5,'allergen row: diet box editor text'), ('stop','sunk',4.5,'allergen row: a Fix in the diet box editor'), ('lamp','sunk',3,'allergen row: a check’s bar'), ('stop','sunk',3,'allergen row: a fix’s bar'), ('muted','surface',4.5,'allergen row list: its boxes in words'),
 ('bg','marker',4.5,'Count: Order button, on'), ('marker','marker-soft',3,'Count: Order button against its row'), ('ink','marker-soft',4.5,'Count: To order label'), ('muted','marker-soft',4.5,'Count: order unit'), ('field-line','marker-soft',3,'Count: order stepper border on its row'), ('marker','surface',4.5,'Count: order amount'),
 ('field-line','surface',3,'Items: Order tick box, size border'), ('bg','marker',4.5,'Items: tick mark'), ('marker','marker-soft',3,'Items: ticked box on its row'), ('muted','marker-soft',4.5,'Items: line under a ticked name'), ('bg','ink',4.5,'Items: how often, set'), ('ink','marker-soft',3,'Items: how often pill on a ticked row'), ('field-line','marker-soft',3,'Items: dashed how-often on a ticked row'), ('band-text','surface',4.5,'Items: Add a line, More'),
 ('on-plum','plum',4.5,'sidework: Always tag'), ('ink','surface',3,'sidework: Should tag outline'), ('muted','surface',3,'sidework: If time tag outline'), ('bg','ink',4.5,'sidework: Must tag, undo bar'), ('band-text','surface',4.5,'sidework: for another position'), ('lamp','surface',4.5,'sidework: late'), ('stop','surface',4.5,'sidework: needs someone'), ('go','surface',3,'sidework: summary bar, all covered'), ('stop','surface',3,'sidework: summary bar, a gap; a field to fix'), ('ink','sunk',4.5,'sidework: day and priority choices'), ('field-line','sunk',3,'sidework: day and priority choice borders'), ('#FFFFFF','#7A2463',4.5,'printed sidework card: Always tag'), ('#FFFFFF','#15202A',4.5,'printed sidework card: Must tag'),
 ('#1F5FCC','#FFFFFF',4.5,'printed packet: a blue card’s headings and numbers'), ('#FFFFFF','#1F5FCC',4.5,'printed packet: numbers in a blue disc, solid blue chips'), ('#FFFFFF','#9E5200',4.5,'printed packet: numbers in an amber disc'), ('#7A2463','#FFFFFF',4.5,'printed packet: the Always tag, outlined'), ('#3D4852','#FFFFFF',4.5,'printed packet: because, captions, small labels'), ('#3D4852','#F4F6F5',4.5,'printed packet: grey text in a light box'), ('#15202A','#F4F6F5',4.5,'printed packet: text in a light box'), ('#B3261E','#FFFFFF',4.5,'printed packet: the Draft tag'), ('#55626D','#FFFFFF',4.5,'printed packet: the stamp'),
 ('ink','lamp-soft',4.5,'notes: not sent yet'), ('ink','go-soft',4.5,'notes: report sent'), ('lamp','surface',4.5,'notes card: not sent'), ('go','surface',4.5,'notes card: sent'), ('band-ink','band',3,'section rename and delete icons'), ('muted','surface',3,'unit chevron'),
 ('lamp','bg',4.5,'Now: the Now marker on a group'), ('muted','bg',4.5,'Now: a group’s times and count, the notes line'), ('muted','surface',4.5,'Now: who, on a row'), ('muted','bg',3,'Now: a group’s fold chevron'),
 ('ink','lamp-soft',4.5,'setup mode bar: its words'), ('bg','ink',4.5,'setup mode bar: Done'), ('ink','lamp-soft',3,'setup mode bar: Done against the bar'), ('lamp','bg',3,'setup mode bar: its outline on the page'),
]
fails = 0
for name, T in (('light', light), ('dark', dark)):
    print(f'== {name}')
    for fg, bg, need, where in PAIRS:
        F = fg if fg.startswith('#') else T.get(fg, ''); G = bg if bg.startswith('#') else T.get(bg, '')
        if not F.startswith('#') or not G.startswith('#'): print(f'  ?   {fg} on {bg}'); continue
        r = ratio(F, G)
        mark = 'ok  ' if r >= need else 'FAIL'; fails += r < need
        if r < need or '-v' in sys.argv: print(f'  {mark} {r:5.2f} (need {need}) {fg} {F} on {bg} {G}  [{where}]')
print('contrast failures:', fails)
sys.exit(1 if fails else 0)
