"""Writes background.svg, foreground.svg and mono.svg for the script-L icon."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_l import quads  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
SUN = (752, 318)
PLACE = "translate(512 512) scale(1.0) translate(-560 -500)"

background = """<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <linearGradient id="base" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="#151A4F"/>
      <stop offset="0.55" stop-color="#2A1F66"/>
      <stop offset="1" stop-color="#4A2470"/>
    </linearGradient>
    <radialGradient id="dusk" cx="0.25" cy="1.05" r="0.8">
      <stop offset="0" stop-color="#FF7A7A" stop-opacity="0.75"/>
      <stop offset="0.45" stop-color="#D8508A" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#D8508A" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="peach" cx="0.9" cy="0.95" r="0.55">
      <stop offset="0" stop-color="#FFB37A" stop-opacity="0.45"/>
      <stop offset="1" stop-color="#FFB37A" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="sunhaze" cx="SUNX" cy="SUNY" r="0.5">
      <stop offset="0" stop-color="#FFC56B" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#FFC56B" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="cool" cx="0.05" cy="0.0" r="0.6">
      <stop offset="0" stop-color="#4F6BFF" stop-opacity="0.45"/>
      <stop offset="1" stop-color="#4F6BFF" stop-opacity="0"/>
    </radialGradient>
    <filter id="soft" filterUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><feGaussianBlur stdDeviation="12"/></filter>
  </defs>
  <rect width="1024" height="1024" fill="url(#base)"/>
  <rect width="1024" height="1024" fill="url(#cool)"/>
  <rect width="1024" height="1024" fill="url(#dusk)"/>
  <rect width="1024" height="1024" fill="url(#peach)"/>
  <rect width="1024" height="1024" fill="url(#sunhaze)"/>
  <g fill="none" stroke="#FFE7B8" transform="translate(SX SY)">
    <circle r="150" stroke-opacity="0.16" stroke-width="3"/>
    <circle r="260" stroke-opacity="0.10" stroke-width="3"/>
    <circle r="390" stroke-opacity="0.07" stroke-width="3"/>
    <circle r="540" stroke-opacity="0.05" stroke-width="3"/>
  </g>
  <g filter="url(#soft)" fill="#FFFFFF">
    <circle cx="140" cy="180" r="34" fill-opacity="0.12"/>
    <circle cx="890" cy="860" r="44" fill-opacity="0.10"/>
    <circle cx="160" cy="820" r="26" fill-opacity="0.14"/>
  </g>
</svg>
"""

# The sun is drawn in the foreground's coordinates, so convert its position for the background.
sx, sy = SUN[0] - 560 + 512, SUN[1] - 500 + 512
background = (
    background.replace("SUNX", f"{sx / 1024:.3f}").replace("SUNY", f"{sy / 1024:.3f}")
    .replace("SX", str(sx)).replace("SY", str(sy))
)

shape = quads("#FFFFFF")
shape_black = quads("#000000")

foreground = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <mask id="L" maskUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024">
      <g transform="{PLACE}">{shape}</g>
    </mask>
    <linearGradient id="ink" gradientUnits="userSpaceOnUse" x1="420" y1="220" x2="600" y2="800">
      <stop offset="0" stop-color="#FFFDF6"/>
      <stop offset="0.55" stop-color="#FFE7B0"/>
      <stop offset="1" stop-color="#F6B25E"/>
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
      <stop offset="0" stop-color="#FFF1C4" stop-opacity="0.95"/>
      <stop offset="0.35" stop-color="#FFB547" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#FF8A00" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="core" cx="0.42" cy="0.38" r="0.7">
      <stop offset="0" stop-color="#FFFFFF"/>
      <stop offset="0.5" stop-color="#FFEFB8"/>
      <stop offset="1" stop-color="#FFC24D"/>
    </radialGradient>
    <filter id="b22" filterUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><feGaussianBlur stdDeviation="22"/></filter>
    <filter id="b16" filterUnits="userSpaceOnUse" x="0" y="0" width="1024" height="1024"><feGaussianBlur stdDeviation="16"/></filter>
  </defs>

  <!-- shadow and golden aura behind the letter -->
  <g transform="translate(6 26)" opacity="0.6" filter="url(#b22)">
    <rect width="1024" height="1024" fill="#0A0830" mask="url(#L)"/>
  </g>
  <g opacity="0.55" filter="url(#b16)">
    <rect width="1024" height="1024" fill="#FFC46B" mask="url(#L)"/>
  </g>

  <!-- the letter -->
  <rect width="1024" height="1024" fill="url(#ink)" mask="url(#L)"/>

  <!-- the sun -->
  <g transform="{PLACE}">
    <circle cx="{SUN[0]}" cy="{SUN[1]}" r="210" fill="url(#glow)" style="mix-blend-mode:screen"/>
    <circle cx="{SUN[0]}" cy="{SUN[1]}" r="66" fill="none" stroke="#FFFFFF" stroke-opacity="0.55" stroke-width="3"/>
    <circle cx="{SUN[0]}" cy="{SUN[1]}" r="38" fill="url(#core)"/>
  </g>
</svg>
"""

mono = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <g transform="{PLACE}">
    {shape_black}
    <circle cx="{SUN[0]}" cy="{SUN[1]}" r="40" fill="#000000"/>
    <circle cx="{SUN[0]}" cy="{SUN[1]}" r="66" fill="none" stroke="#000000" stroke-width="8"/>
  </g>
</svg>
"""

for name, text in [("background", background), ("foreground", foreground), ("mono", mono)]:
    with open(os.path.join(HERE, name + ".svg"), "w") as f:
        f.write(text)
print("written")
