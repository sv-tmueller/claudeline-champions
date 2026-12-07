import type { Slot } from '@claudeline/sim';

/** One ability as the select shows it: its name and one sentence about what it does. */
export interface AbilityLine {
  name: string;
  text: string;
}

/**
 * The text of one champion: the seven slots, and the description of each of the two EX variants
 * (the slots of the kit's `ex`). An EX variant keeps the name of its base ability, so it has no name
 * of its own here, only what differs.
 */
export interface ChampionAbilityText {
  slots: Readonly<Record<Slot, AbilityLine>>;
  ex: Readonly<Partial<Record<Slot, string>>>;
}

// The names are the ones of docs/design/roster-v1.md, roster-v2.md and roster-v3.md, and the
// sentences are worded from the same documents. No sentence holds a digit: every number a player
// sees (cooldown, damage, range, cost of a status) is read from kit data by the stat rows, so a
// balance change never leaves a description stale. A sentence says what the ability does, in
// words that stay true when a value moves ("a short way", "for longer"). The unit test
// (ability-text.test.ts) fails on a digit and on a name that differs from the documents.
const TEXT: Readonly<Record<string, ChampionAbilityText>> = {
  hargrim: {
    slots: {
      M1: { name: 'Maul Swing', text: 'Swings the maul in a wide arc in front of him.' },
      M2: { name: 'Ground Slam', text: 'Slams the ground ahead of him, hurting and slowing everyone in the circle.' },
      SPACE: { name: 'Rush', text: 'Charges forward a short way and gains a burst of speed.' },
      Q: { name: 'Rally Cry', text: 'Rallies every ally close by, himself included, with a burst of speed.' },
      E: { name: 'Chain Hook', text: 'Throws a hook that hurts the first enemy it hits, drags them toward him and slows them.' },
      R: { name: 'Iron Hide', text: 'Wraps himself in a shield and gains a short burst of speed.' },
      F: {
        name: 'Quarry Break',
        text: 'Charges forward and smashes the ground, stunning every enemy around him and knocking them back.',
      },
    },
    ex: {
      M2: 'A wider slam that hits harder and slows more, for longer.',
      SPACE: 'Charges further, stuns the enemies where it ends and gives more speed.',
    },
  },
  quillon: {
    slots: {
      M1: { name: 'Rod Bolt', text: 'Fires a fast bolt that flies a long way.' },
      M2: { name: 'Bind Shot', text: 'Fires a slower bolt that hurts the enemy it hits and slows them.' },
      SPACE: { name: 'Skip', text: 'Teleports a short, fixed distance toward the aim point.' },
      Q: { name: 'Snare Orb', text: 'Throws a wide orb that roots the first enemy it hits.' },
      E: { name: 'Lance', text: 'After a slow wind-up, fires a heavy bolt that reaches very far.' },
      R: { name: 'Hush Ward', text: 'Raises a shield around herself and gains a burst of speed.' },
      F: { name: 'Sunspear', text: 'Fires a spear that pierces every enemy in its path, hurting and slowing them.' },
    },
    ex: {
      M2: 'A bigger bolt that hits harder and slows more, for longer.',
      E: 'A quicker wind-up, more damage, and the bolt pierces every enemy in its path.',
    },
  },
  lumeth: {
    slots: {
      M1: { name: 'Mend Bolt', text: 'Fires a bolt that heals the ally it hits or hurts the enemy it hits.' },
      M2: {
        name: 'Soothing Surge',
        text: 'Fires a wave that heals every ally it passes through, at once and over time, and ignores enemies.',
      },
      SPACE: { name: 'Glide', text: 'Glides a short way and gains a burst of speed.' },
      Q: { name: 'Binding Sigil', text: 'Marks the ground within reach, hurting and rooting the enemies caught in it.' },
      E: { name: 'Lantern Burst', text: 'Bursts with light around her, hurting nearby enemies and pushing them away.' },
      R: { name: 'Aegis Veil', text: 'Wraps every ally close by, herself included, in a shield.' },
      F: {
        name: 'Dawnbloom',
        text: 'Blooms around her, healing nearby allies at once and over time and slowing nearby enemies.',
      },
    },
    ex: {
      M2: 'Heals more at once and keeps healing for longer.',
      R: 'A stronger shield that lasts longer, and the allies it covers also gain a burst of speed.',
    },
  },
  skerrow: {
    slots: {
      M1: { name: 'Twin Cut', text: 'Cuts in a quick arc in front of her.' },
      M2: { name: 'Throwing Knife', text: 'Throws a fast knife that hurts the enemy it hits and slows them a little.' },
      SPACE: { name: 'Lunge', text: 'Lunges forward a short way and gains a burst of speed.' },
      Q: { name: 'Quiet Dart', text: 'Fires a dart that silences the enemy it hits, so they cannot cast.' },
      E: { name: 'Rend', text: 'Slashes in front of her, hurting the enemy and leaving them bleeding, so they keep taking damage.' },
      R: { name: 'Vanish Step', text: 'Slips toward the aim point and cannot be hurt for a moment.' },
      F: {
        name: "Reaper's Dance",
        text: 'Teleports a long way toward the aim point and spins, hurting, stunning and silencing every enemy around her.',
      },
    },
    ex: {
      SPACE: 'Lunges further and cuts the enemies where it ends, with a longer burst of speed.',
      E: 'Hits much harder, and the bleed deals more damage over the same time.',
    },
  },
  ondrel: {
    slots: {
      M1: { name: 'Clod Toss', text: 'Tosses a clod of mud that hurts the enemy it hits.' },
      M2: {
        name: 'Mire',
        text: 'Turns the ground at the aim point into a mire that hurts and slows the enemies standing in it.',
      },
      SPACE: { name: 'Reed Step', text: 'Dashes a short way and leaves slowing reeds where she started.' },
      Q: { name: 'Reed Fence', text: 'Raises a ring of reeds around her that hurts enemies and keeps pushing them out.' },
      E: { name: 'Undertow', text: 'Throws a current that drags the enemy it hits toward her and slows them.' },
      R: { name: 'Reed Screen', text: 'Shields herself while reeds around her slow every enemy that stays near.' },
      F: {
        name: 'Drowned Ground',
        text: 'Floods a wide patch of ground at the aim point, hurting and slowing the enemies in it for a long time.',
      },
    },
    ex: {
      M2: 'A wider mire that hurts more and slows more, for longer.',
      E: 'The current pierces every enemy in its path and pulls each of them, hitting harder and slowing more.',
    },
  },
  brimwick: {
    slots: {
      M1: { name: 'Spark', text: 'Fires a small spark that hurts the enemy it hits.' },
      M2: { name: 'Firecracker', text: 'Sets off a blast at the aim point that hurts every enemy in it.' },
      SPACE: { name: 'Flare Step', text: 'Teleports toward the aim point, up to a short distance.' },
      Q: { name: 'Flash Powder', text: 'Throws flash powder that hurts and stuns the enemy it hits.' },
      E: { name: 'Starshell', text: 'After a slow wind-up, fires a heavy shell that hits hard and knocks the enemy back.' },
      R: { name: 'Smoke Pot', text: 'Releases smoke around her that slows nearby enemies while she gains a burst of speed.' },
      F: { name: 'Grand Finale', text: 'After a long wind-up, fires a huge burst that hits very hard and stuns the enemy.' },
    },
    ex: {
      M2: 'A wider blast that hits harder and also slows the enemies in it.',
      E: 'A quicker wind-up, more damage, and the enemy is knocked back further.',
    },
  },
  durnhal: {
    slots: {
      M1: { name: 'Warhammer', text: 'Swings the hammer in a wide arc, wounding the enemies it hits so they heal less.' },
      M2: { name: 'Sundering Blow', text: 'Smashes the ground ahead of him, hurting and wounding every enemy in the circle.' },
      SPACE: { name: 'Bulwark Charge', text: 'Charges forward a short way and shoves back the enemies where he stops.' },
      Q: { name: 'Grounding Slam', text: 'Slams the ground around him, hurting and rooting nearby enemies.' },
      E: { name: 'Breaker Throw', text: 'Throws his hammer, which hurts, wounds and slows the first enemy it hits.' },
      R: { name: 'Aegis Line', text: 'Raises a shield over every ally close by, himself included.' },
      F: {
        name: 'Last Bastion',
        text: 'Slams the ground around him, hurting, wounding and slowing nearby enemies while he gains a strong shield.',
      },
    },
    ex: {
      M2: 'Hits harder and leaves more wounds on every enemy it hits.',
      E: 'Hits harder and leaves more wounds on the enemy it hits.',
    },
  },
  wrenna: {
    slots: {
      M1: { name: 'Longbow', text: 'Fires a fast arrow that hurts the enemy it hits and builds her Focus.' },
      M2: { name: 'Barbed Arrow', text: 'Fires an arrow that hurts the enemy it hits and keeps hurting them over time.' },
      SPACE: { name: 'Tumble', text: 'Tumbles a short way and gains a burst of speed.' },
      Q: { name: 'Pinning Shot', text: 'Fires an arrow that hurts the enemy it hits and roots them.' },
      E: {
        name: 'Heartseeker',
        text: 'After a short wind-up, fires an arrow that hits harder for every point of Focus she spends.',
      },
      R: { name: 'Fade Step', text: 'Spends her Focus to bring Tumble back sooner, and shields herself.' },
      F: { name: 'Arrow Storm', text: 'Rains arrows on a wide patch of ground, hurting and slowing the enemies in it.' },
    },
    ex: {
      M2: 'The barbed arrow also slows the enemy it hits.',
      E: 'The arrow pierces every enemy in its path and spends no Focus.',
    },
  },
  ysmeer: {
    slots: {
      M1: { name: 'Starbolt', text: 'Fires a bolt of starlight that hurts the enemy it hits.' },
      M2: { name: 'Falling Star', text: 'Calls a star down on the aim point, hurting every enemy there when it lands.' },
      SPACE: { name: 'Drift', text: 'Drifts a short way and gains a burst of speed.' },
      Q: {
        name: 'Gravity Well',
        text: 'Launches a slow orb that hurts the enemy it hits and, where it ends, leaves a well that hurts and slows.',
      },
      E: { name: 'Comet', text: 'Fires a comet that hurts the enemy it hits and knocks them back.' },
      R: { name: 'Eclipse', text: 'Shields herself and blasts every enemy close by away from her.' },
      F: {
        name: 'Supernova',
        text: 'After a short wind-up, calls down a huge star that hits very hard and stuns every enemy in it when it lands.',
      },
    },
    ex: {
      M2: 'A wider star that also stuns the enemies it hits.',
      E: 'Where the comet ends it bursts, hurting the enemies around it.',
    },
  },
};

/** The ability text of the nine champions, by champion id. */
export const ABILITY_TEXT: Readonly<Record<string, ChampionAbilityText>> = TEXT;

/** The ability text of a champion, or undefined for an id the table does not know. */
export function abilityText(championId: string): ChampionAbilityText | undefined {
  return Object.hasOwn(ABILITY_TEXT, championId) ? ABILITY_TEXT[championId] : undefined;
}

/**
 * The places in `table` where a description holds a digit, as `<champion> <slot>` and
 * `<champion> <slot> EX`: empty while the no-digits rule holds. The unit test calls it on the real
 * table and on a table with a planted digit, so the rule cannot pass by checking nothing.
 */
export function digitsIn(table: Readonly<Record<string, ChampionAbilityText>>): string[] {
  const found: string[] = [];
  for (const [id, entry] of Object.entries(table)) {
    for (const [slot, line] of Object.entries(entry.slots)) if (/\d/.test(line.text)) found.push(`${id} ${slot}`);
    for (const [slot, text] of Object.entries(entry.ex)) if (/\d/.test(text)) found.push(`${id} ${slot} EX`);
  }
  return found;
}
