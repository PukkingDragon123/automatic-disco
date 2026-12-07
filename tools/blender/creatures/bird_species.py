"""The birds of ODDWORLD (fauna): each one's real anatomy in metres (as the real bird it is modelled on, then scaled by
`size` to this world's larger birds), its plumage from the master palette ramps, and its display plumes. bird_make.py
builds them; src/life/avian/species.ts gives them their lives (biomes, flocks, habits, calls, displays, genes).

Plumage keys (each (ramp, tone)): back rump crown nape face throat chin breast belly flank undertail; optional mask cap
collar bib (head and neck patches); wing (coverts) wingbar shoulder; flight flighttip flightband (ramp, tone, from, to)
flightbars (ramp, tone, n) secondary speculum; tail tailtip tailbars tailband; iris eyering bill billtip cere legs claw;
pattern: region -> (streak | spot | bar | scallop | sheen, ramp, tone); edge_k: the feather tips' tone shift.
"""

SPECIES = {
    # --- songbirds -----------------------------------------------------------------------------------------------
    'emberfinch': dict(
        name='Ember Finch', size=1.9,
        body=dict(len=0.075, w=0.02, h=0.018, keel=0.022, pitch=22),
        neck=dict(len=0.012, r=0.0115, angle=62),
        head=dict(len=0.022, r=0.0128, eye=0.0036, eye_up=0.28, pitch=6),
        beak=dict(kind='cone', len=0.011, depth=0.0095, w=0.0078),
        wing=dict(span=0.25, primary=0.052, secondary=0.036, shape='round', n=9, nsec=8),
        tail=dict(kind='notched', len=0.055, n=12, spread=40, width=0.24, lift=0.12),
        legs=dict(stand=0.03, tibia=0.022, tarsus=0.017, toe=0.012, kind='perch'),
        crest=dict(kind='tuft', len=0.016, n=6, ramp=('coral', 4), tip=('rust', 6), at=0.3, w=0.22),
        plumage=dict(
            back=('fur', 3), rump=('rust', 5), crown=('coral', 4), nape=('rust', 3), face=('rust', 4), throat=('coral', 5),
            breast=('rust', 5), belly=('straw', 4), flank=('sand', 3), undertail=('sand', 5),
            wing=('fur', 2), wingbar=('sand', 5), flight=('fur', 1), flighttip=None, tail=('fur', 1),
            iris=('fur', 1), bill=('bone', 3), billtip=('bone', 2), legs=('hide', 3), claw=('basalt', 1),
            pattern=dict(back=('streak', 'fur', 1), flank=('streak', 'fur', 2), belly=('streak', 'fur', 3)), edge_k=-0.5)),
}
