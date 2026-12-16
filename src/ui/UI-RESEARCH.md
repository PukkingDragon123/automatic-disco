# UI research (Polish 3, 2026-12-16)

This is the groundwork for the from-scratch UI. We study the references and never copy them. Reference images stay out of the repo.

## What was studied

**Diegetic and industrial interfaces**

- **Dead Space.**
  - The RIG puts health on Isaac's spine and ammo counts on the weapons themselves. Dino Ignacio's GDC talk covers the iterations behind it.
  - Giant Bomb's analysis adds a warning: diegetic UI loses legibility when the carrier is off screen.
  - Sources:
    - https://gamedeveloper.com/design/video-designing-i-dead-space-i-s-immersive-user-interface
    - https://www.hudsandguis.com/home/2012/08/22/dead-space-2-diegetic-interface-design
    - https://www.killscreen.com/how-dead-space-3-pulled-dieter-rams-and-instagram/
- **Alien: Isolation.**
  - "Lo-fi sci-fi": every device had to be buildable on the 1979 film set.
  - UI elements were recorded to worn VHS, and the team studied Ron Cobb's utilitarian industrial design.
  - The screens use big buttons and duo-tone displays.
  - The motion tracker is a physical object that you raise and read, not an overlay.
  - Sources:
    - https://hudsandguis.com/home/2014/06/04/alien-isolation
    - https://www.engadget.com/2014/10/07/alien-isolation-launch-interview/
    - https://www.gamespot.com/articles/baked-in-the-past-the-lo-fi-sci-fi-of-alien-isolation/1100-6418409/
- **Frostpunk.**
  - The UI repeats the city's radial logic: the generator sits at the centre and the rings grow around it.
  - The command hub is a circle with smaller circles on its rim.
  - The radial menu blurs the HUD to focus attention.
  - Source: https://news.xbox.com/en-us/2019/09/20/frostpunk-console-edition-radial-driven-design-of-gameplay-and-controls/
- **Papers, Please.**
  - The whole screen is a desk split into three zones: booth, desk and queue.
  - Its tools (the stamp bar) slide out mechanically. They replaced drag-and-drop because drag-and-drop felt unresponsive.
  - The "clunkiness" is deliberate and serves the theme, yet the screen stays easy to read.
  - Sources:
    - https://www.gamedeveloper.com/design/designing-the-bleak-genius-of-i-papers-please-i-
    - https://dukope.com/devlogs/papers-please/mobile
- **Factorio GUI update.**
  - Readability is checked against WCAG contrast.
  - Slots were darkened so the icons read better.
  - One tileset is shared by more than 100 windows.
  - Sources:
    - https://factorio.com/blog/post/fff-243
    - https://cf-www.factorio.com/blog/post/fff-289
    - https://cf-www.factorio.com/blog/post/fff-348
- **MechWarrior 5 cockpits.**
  - Players praise canopy glass with scratches and smudges, and damage shown on the glass.
  - They complain about a cluttered centre and an oversized reticle.
  - Sources:
    - https://www.nexusmods.com/mechwarrior5mercenaries/mods/250
    - https://steamcommunity.com/app/2000890/discussions/0/4691153809035300483
- **Iron Harvest.**
  - The developers keep to the genre's standard layout and do not reinvent the controls. The dieselpunk look sits on top of a familiar RTS layout.
  - Source: https://www.pcgamer.com/steampunk-world-war-1-rts-iron-harvest-will-have-over-30-mechs-and-a-powerful-pet-bear

**Pixel-art UI**

- **Kingdom Two Crowns.**
  - Its pixel UI could not be scaled to arbitrary sizes, so the font and UI size had to be chosen together.
  - Money is a pouch in the corner: one physical metaphor in place of a number panel.
  - Source: https://gamedeveloper.com/design/-i-kingdom-two-crowns-i-and-the-practical-intersection-of-pixel-art-and-roguelike-design
- **Blasphemous.**
  - The team kept a "purist" pixel discipline and accepted 25-year-old constraints as its style.
  - Source: https://www.hollywoodreporter.com/heat-vision/blasphemous-designer-purist-approach-games-pixel-art-style-1238370

**Craft**

- **Fagerholt and Lorentzon, *Beyond the HUD* (Chalmers, 2009).**
  - It sorts UI into diegetic, non-diegetic, spatial and meta.
  - Source: https://publications.lib.chalmers.se/records/fulltext/111921.pdf
- **MacKenzie et al., York University (2018).**
  - Feedback matters to learning and satisfaction.
  - A navigation line beat a minimap for following a path, but the minimap stayed competitive.
  - Source: https://www.yorku.ca/mack/ec2018.html
- **HUD design for peripheral vision.** Most HUD information is read out of the corner of the eye.
  - Sources:
    - https://gamedeveloper.com/design/perceiving-without-looking-designing-huds-for-peripheral-vision
    - https://gamedeveloper.com/design/key-user-experience-insights-gained-during-the-creation-of-dreadnought-s-combat-hud
    - https://unity.com/blog/video-game-ui-ux-basics
- **Response time.**
  - Industry guidance puts input-to-visible-response at about one frame and under 100 ms.
  - Transitions should stay under about 200 ms and never block input.
  - Confirm each action on two channels, sight and sound.
  - Source: https://www.strayspark.studio/blog/game-ui-ux-design-principles
- **Pixel fonts.**
  - They stay sharp only at integer scale with nearest filtering. At 1.5x they smear or jag, and at 2x they are perfect.
  - Sources:
    - https://gamedev.net/forums/topic/719580-ui-scaling-problem/5472779/
    - https://hothardware.com/reviews/retro-gaming-enhanced-integer-scaling-in-nvidia-graphics-drivers?page=2
- **Pixel metal.**
  - Shade with hue-shifted ramps rather than value alone.
  - Metal has high contrast and a counter-reflection on its shadow side. Keep reflections low in saturation or the metal stops being believable.
  - Use a selective outline: dark on the shadow side, lighter on the lit side.
  - Avoid pillow shading: light comes from one key direction, never from the centre outward.
  - Sources:
    - https://wiki.wesnoth.org/Portrait_Armor_Tutorial
    - https://medium.com/pixel-grimoire/how-to-start-making-pixel-art-6-a74f562a4056
    - https://caioraphael1.github.io/studies/Art/Pixel%20Art/Pixel%20Art-fundamentals.html
    - https://Orama-Interactive.github.io/Pixelorama-Docs/user_manual/shading

## Ten takeaways (T1 to T10)

1. **T1. Put the data on the object that owns it.**
   - Dead Space puts ammo on the gun. Kingdom shows money as a pouch.
   - For us: tool charge sits on the tool's socket, the clock speed is the throttle's position, and stores are counters on the crate.
2. **T2. Use one physical metaphor per screen, and let it set the layout.**
   - Papers, Please is a desk. Frostpunk is a radial city.
   - Our HUD is one machine, a cockpit lip around the view, not a grid of boxes.
3. **T3. Every device must be buildable, Ron Cobb style.**
   - Each part needs a reason to exist (a shaft, a cable, a mount). If it cannot be explained, it is cut. This matches anti-slop rule R17.
4. **T4. Keep the centre clear and frame the edges.**
   - MechWarrior players hate a cluttered middle, and HUD information is read peripherally.
   - Modules hug the corners and the bottom lip. At least 70 % of the world stays visible.
5. **T5. Use a value hierarchy, and darken the slots.**
   - Factorio darkened its slots and checked WCAG contrast.
   - Sockets are the darkest values. Icons and numbers are the lightest. Plates sit in the mid values.
   - Safety yellow is used only for keys and alarms.
6. **T6. Make big targets near where the cursor already is.**
   - This is Fitts's law, and Alien uses big buttons.
   - Hotbar sockets are 48 px or larger. Levers have full-height grab zones. The wheel opens around the cursor.
7. **T7. Respond within a frame and confirm twice.**
   - The part moves on pointer-down, at less than 16 ms, then a recorded click plays.
   - Motion takes no more than 200 ms and never blocks input.
8. **T8. Motion must be mechanical.**
   - Papers, Please's stamp bar slides out.
   - Our parts move with ease-out and a small overshoot that settles, like a spring detent.
   - Rotations step by detents or teeth. Nothing glides on a smooth tween with no cause.
9. **T9. Pixel art only works at integer scale.**
   - Sprites are rendered at one texel per CSS pixel, with nearest filtering, and the UI zoom snaps to 1x, 2x or 3x.
   - The pixel font uses its native sizes only. The stencil face is used for labels only.
10. **T10. Pixel materials.**
    - Use 4 to 6 tones per ramp, with hue shifted: warm highlights and cool, desaturated shadows on steel.
    - Metal has a hard specular cluster and a counter-reflection.
    - Brass is ochre shifting to olive-brown in the shadow. Rubber is near-black with one grey edge tone. Glass is two tones plus a diagonal glint.
    - The outline is black outside and selective inside.
    - No pillow shading.

## Which reference informs each module

| Module | Informed by | Why |
|---|---|---|
| **Cockpit lip** (bottom, curved, carries everything) | Papers, Please desk (T2), MechWarrior canopy (T4) | One object that frames the view; the world stays open above it |
| **Tool rack** (hotbar, 8 sockets, clamps, charge) | Dead Space ammo on the gun (T1), Factorio dark slots (T5) | Charge shows on the socket; dark wells make the tool icons pop |
| **Revolver wheel** (hold R) | Frostpunk radial (T2, T6) | Radial choice under the cursor: short, equal travel to every slot |
| **Clock throttle** with a gear train | Alien big physical controls (T3, T6, T8) | Speed is a lever position you can read without text; the train shows the clock running |
| **Command porthole** (globe, clock) | Alien duo-tone screens (T3) | A real porthole: glass over a lit world, with the readout on a plate below |
| **Survey scope** (minimap) | Alien motion tracker (T1), York minimap study | A physical scope with N/E/S/W bezel plates; the minimap is kept but kept small |
| **Gauge drum** (vitals) | Dead Space RIG (T1), peripheral vision | Needle angle reads at a glance; red sectors read in the periphery |
| **Order levers** (build, beasts, lab, path, troops) | Papers, Please stamp bar (T7, T8) | A pulled lever opens its bay with a clunk; one action, one motion |
| **Quest card** on a clipboard | Kingdom pouch metaphor (T1) | A pinned card, not a panel of text |
| **Ticker and tags** (toasts, tooltips) | Alien tape and print (T3) | Printed slips feed out of a slot; tooltips hang as stamped tags |
| **Every texture** | Wesnoth metal, Pixel Grimoire, Pixelorama (T10) | Ramps, hue shift, selective outline |
