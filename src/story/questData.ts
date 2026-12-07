// TEO'S LESSONS (V9 1 and 2.2): the first thirty minutes as one quest chain. Two givers only: Teo Barrera ('guide',
// the stranded survey lead, until the storm) and UNIT 07 ('unit07', the fixed pod's own AI: you; its lines are log
// text). Each lesson teaches one system and points at the PATH row it opens; NO lesson pays anything: no items, no
// knowledge, no closeness (V9 1, Rewards). The PATH itself (src/research/path.ts) opens the nodes when the colony
// reaches a step; a lesson only shows the way there.
//   step kinds (counted by src/story/quests.ts):
//     talk:guide  gift:guide       a word / a gift for Teo
//     path:<step>                  a PATH lesson step's count (plates, shed, machine_plate, capture, hauls, ...)
//     salvage  mine                a plate pulled off the wreck / a load hand-mined by an arm or drone
//     hand:<item>                  a hand recipe finished in the pod fabricator ('hand:neural_tab')
//     build:<kind>                 a building of that kind (or its PATH feature) put up
//     room  room:<type>            a room enclosed / a room of that type standing
//     implant                      a beast wearing an implant      job:<id>  a beast holding that job
//     feed                         the herd's food back above half (the hunger crisis)
//     open:<screen>                a dock screen opened ('screen-open': beasts, lab, troops = the beast squads)
//     order                        a squad order given ('squad-order', once the squads take orders)
//     enter:pod  event:<story event>
//   after: { node } the PATH node is open; { quest } done; { event } a story beat happened ('teo-dead')

export interface Step { k: string; n?: number; icon: string; text: string }
/** V9: lessons pay nothing. `opens` only names the PATH nodes the lesson's row opens (the tracker shows them) */
export interface Reward { opens?: string[] }
export interface QuestDef {
  id: string; title: string; giver: 'guide' | 'unit07'; icon: string;
  steps: Step[];
  reward: Reward;
  /** what the giver says when it starts / ends (one or two short lines each) */
  start: string[]; done: string[];
  /** quests that start when this one is done */
  next?: string[];
  /** only offered once this PATH node is open / this quest done / this story beat happened */
  after?: { node?: string; quest?: string; event?: string };
}
const Q = (q: QuestDef) => q;

export const QUESTS: QuestDef[] = [
  // ---------------------------------------------------------------- 0:00 the landing lesson
  Q({ id: 'q_wake', title: 'STILL ALIVE', giver: 'guide', icon: 'talk',
    steps: [{ k: 'talk:guide', icon: 'talk', text: 'Teo' }],
    reward: { opens: ['verbs', 'salvage', 'campfire_forge'] },
    start: ['Easy. Easy now. You came down hard, little machine.', 'Over here. By the fire.'],
    done: ['Teo Barrera. UNAA Pathfinder, survey lead. Six years down here.', 'They sent a pod with no crew. Then I am your crew.'],
    next: ['q_hands'] }),
  Q({ id: 'q_hands', title: 'CLAW AND CARRY', giver: 'guide', icon: 'pick',
    steps: [{ k: 'salvage', n: 2, icon: 'wrench', text: 'Salvage' }, { k: 'mine', n: 3, icon: 'pick', text: 'Mine' }],
    reward: {},
    start: ['That wreck is your first mine. Strip it plate by plate.', 'Then claw ore off the seam. Bring it home to the hold.'],
    done: ['Good arms. Now we make something of it.'],
    next: ['q_plates'] }),
  Q({ id: 'q_plates', title: 'TEN PLATES', giver: 'guide', icon: 'hammer',
    steps: [{ k: 'path:plates', n: 10, icon: 'hammer', text: 'Iron plate' }],
    reward: { opens: ['room_tool', 'door', 'field_bench'] },
    start: ['Ore in the forge, ingots on the anvil, plates by hand.', 'Ten plates. Then we talk about a roof.'],
    done: ['Ten. Your hands learn faster than mine did.'],
    next: ['q_home'] }),
  // ---------------------------------------------------------------- 0:04 a roof
  Q({ id: 'q_home', title: 'A ROOF', giver: 'guide', icon: 'bunk',
    steps: [{ k: 'room', icon: 'bunk', text: 'Shed' }],
    reward: { opens: ['burner_drill', 'smelter', 'belt'] },
    start: ['Rain comes every evening here. Drag out four walls.', 'Planks, a door. No door, no room.'],
    done: ['A shed. Now we are a camp, not a crash site.'],
    next: ['q_machine'] }),
  // ---------------------------------------------------------------- 0:08 machines
  Q({ id: 'q_machine', title: 'FIRST MACHINE', giver: 'unit07', icon: 'drill',
    steps: [{ k: 'build:burner_drill', icon: 'drill', text: 'Burner drill' }, { k: 'path:machine_plate', icon: 'gear', text: 'Machine plate' }],
    reward: { opens: ['cage_trap', 'pen'] },
    start: ['LOG: BURNER ENGINE RECOVERED FROM THE WRECK.', 'LOG: A DRILL CAN RUN ON IT. A SMELTER CAN MAKE PLATE.'],
    done: ['LOG: FIRST PLATE PRESSED BY MACHINE. HANDS FREE.'],
    next: ['q_cosy', 'q_trap'] }),
  // ---------------------------------------------------------------- 0:12 the first beast
  Q({ id: 'q_trap', title: 'BAIT', giver: 'guide', icon: 'paw',
    steps: [{ k: 'build:cage_trap', icon: 'socket', text: 'Cage trap' }, { k: 'path:capture', icon: 'paw', text: 'Capture' }],
    reward: { opens: ['neural_tab', 'implant_table'] },
    start: ['See the stiltwool on the flats? Bait a cage with fodder.', 'Wait. Do not chase them.'],
    done: ['Ha! There. Look at it sulk. It will come round.'],
    next: ['q_tab'] }),
  // the pen comes with the trap: the drone leads the catch into it
  Q({ id: 'q_cosy', title: 'A WARM PEN', giver: 'guide', icon: 'sapling',
    steps: [{ k: 'room:pen', icon: 'sapling', text: 'Pen' }],
    reward: {},
    start: ['A trough and straw inside four walls. A beast that eats will stay.', 'Your drone can lead the catch in. Have the pen ready.'],
    done: ['Warm and fed. That is half of everything.'] }),
  Q({ id: 'q_tab', title: 'NEURAL TAB', giver: 'guide', icon: 'socket',
    steps: [{ k: 'hand:neural_tab', icon: 'socket', text: 'Neural tab' }],
    reward: {},
    start: ['Wire and plate on the brain stem. One job, no more.', 'Make one at the bench. I will show you where it goes.'],
    done: ['Steady hands. Bring it to the table.'],
    next: ['q_install'] }),
  // ---------------------------------------------------------------- 0:16 .. 0:20 the install and the first haul
  Q({ id: 'q_install', title: 'THE INSTALL', giver: 'guide', icon: 'cross',
    steps: [{ k: 'implant', icon: 'cross', text: 'Install the tab' }, { k: 'path:hauls', icon: 'crate', text: 'It hauls' }],
    reward: {},
    start: ['Strap it down gently. It wakes up a worker.', 'Then give it a job. Hauling. Something simple.'],
    done: ['Look at that. It works for you now. Keep it fed.'] }),
  // ---------------------------------------------------------------- 0:24 after the storm
  Q({ id: 'q_feed', title: 'HUNGER', giver: 'unit07', icon: 'sapling',
    steps: [{ k: 'feed', icon: 'sapling', text: 'Feed the herd' }],
    reward: {},
    start: ['LOG: THE STORM SPOILED THE FODDER. HERD FOOD CRITICAL.', 'LOG: HUNGRY BEASTS TURN. WATCH THE ROGUE METER.'],
    done: ['LOG: HERD FED. ROGUE METER FALLING.'],
    after: { event: 'teo-dead' }, next: ['q_mourn', 'q_life'] }),
  Q({ id: 'q_mourn', title: 'REMEMBER', giver: 'unit07', icon: 'photo',
    steps: [{ k: 'room:memorial', icon: 'photo', text: 'Memorial' }],
    reward: {},
    start: ['LOG: TEO BARRERA. GRAVE BY THE PENS.', 'LOG: HE ASKED FOR A PLACE WHERE HE COULD SEE THEM.'],
    done: ['LOG: MEMORIAL STANDING. THE COLONY REMEMBERS.'] }),
  // ---------------------------------------------------------------- 0:28 life signs: gates the LAB
  Q({ id: 'q_life', title: 'LIFE SIGNS', giver: 'unit07', icon: 'dna',
    steps: [{ k: 'path:second_species', icon: 'paw', text: '2nd species' }],
    reward: { opens: ['sampler_sequencer', 'splice_rig', 'breeding_pen'] },
    start: ['LOG: TEO\'S NOTES: THE LAB NEEDS TWO KINDS OF BEAST.', 'LOG: TWO GENOMES, SIDE BY SIDE. THEN HIS SAMPLER CAN READ THEM.'],
    done: ['LOG: TWO GENOMES ON FILE. THE GENE LAB IS OPEN.'] }),
  // ---------------------------------------------------------------- 1:05 .. 1:50 orders: gates the beast squads
  // (the Cortex Chip gives a beast fighting; the first Fourhand opens the Guard job and the squads slot)
  Q({ id: 'q_orders', title: 'ORDERS', giver: 'unit07', icon: 'arms',
    steps: [{ k: 'path:fourhand', icon: 'paw', text: 'First Fourhand' }, { k: 'job:guard', icon: 'arms', text: 'Post a guard' }, { k: 'open:troops', icon: 'boot', text: 'Beast squads' }],
    reward: { opens: ['guard_job', 'armour_plating'] },
    start: ['LOG: TRACKS ON THE RIDGE. SOMETHING HUNTS THERE AT NIGHT.', 'LOG: TEO\'S NOTES: SPLICE A FOURHAND. FOUR HANDS CAN BOLT ON ARMOUR.'],
    done: ['LOG: GUARDS POSTED. THE HERD HOLDS THE LINE.'],
    after: { node: 'cortex_chip' } }),
];
export const QUEST: Record<string, QuestDef> = Object.fromEntries(QUESTS.map((q) => [q.id, q]));
