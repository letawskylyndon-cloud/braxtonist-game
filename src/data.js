// Game data taken from the paper design notes.
// Everything here is a placeholder-friendly table: tweak names, stats and colors freely.

export const CHARACTERS = [
  {
    id: 'fish', name: 'THE FISH', real: 'Brax',
    desc: 'Fast brawler in gold and teal armour. Punches, kicks and throws water.',
    moves: { combo: 'Jab, Cross, Spin Kick', heavy: 'Geyser Uppercut', dash: 'Water Slide', air: 'Splash Dive' },
    special: 'Water Throw', super: 'Tidal Wave',
    hp: 110, speed: 5.4, power: 1.1, reach: 1.3, gain: 1, fly: false,
    look: { kind: 'fish', skin: 0xd9a070, shirt: 0x22242a, pants: 0x1c1d22, shoes: 0x15161a, fore: 0x35d8d0, fistColor: 0x15161a },
  },
  {
    id: 'necro', name: 'NECRO', real: 'Lyndon',
    desc: 'Skull sorcerer with a staff who raises skeletons from the ground to fight.',
    moves: { combo: 'Staff Smash, Sweep, Claw', heavy: 'Bone Spike Spin', dash: 'Ghost Claw Lunge', air: 'Staff Slam' },
    special: 'Raise Skeleton', super: 'Bone Army',
    hp: 105, speed: 4.9, power: 1.05, reach: 1.75, gain: 1, fly: false,
    look: { kind: 'necro', skin: 0xd8d4c4, shirt: 0x9b3fe0, pants: 0x8a34cc, shoes: 0x7a2cb8, fore: 0x9b3fe0, fist: 1.15, fistColor: 0xe0a81c, armLen: 1.1, weapon: true },
  },
  {
    id: 'train', name: 'T-TRAIN', real: 'Trydan',
    desc: 'Heavy hitter with a grenade launcher. Turns into a train.',
    moves: { combo: 'Piston Hooks, Buffer Barge', heavy: 'Ground Pound', dash: 'Shoulder Ram', air: 'Body Slam' },
    special: 'Grenade Launcher', super: 'Full Steam Train',
    hp: 135, speed: 4.2, power: 1.3, reach: 1.3, gain: 1, fly: false,
    look: { kind: 'train', skin: 0xe02a2a, shirt: 0xd9a514, pants: 0xc9960f, shoes: 0xe02a2a, fore: 0xd9a514, fistColor: 0xd9a514, wide: 1.2 },
  },
  {
    id: 'gundarax', name: 'GUNDARAX', real: 'Enzo',
    desc: 'Flying white battle suit with beam swords and exploding lasers.',
    moves: { combo: 'Beam Slashes, Cross Slash', heavy: 'Twin Sword Launch', dash: 'Jet Stab', air: 'Sword Dive' },
    special: 'Exploding Lasers', super: 'Laser Barrage',
    hp: 105, speed: 4.8, power: 1.1, reach: 1.7, gain: 1, fly: true,
    look: { kind: 'gundarax', skin: 0xf2f2f2, shirt: 0xf2f2f2, pants: 0xf2f2f2, shoes: 0xd02a2a, fore: 0xf2f2f2, fistColor: 0x2a4fd8, weapon: true },
  },
  {
    id: 'motion', name: 'MOTION MAN', real: 'Joey',
    desc: 'The more he runs and dances, the more energy he has to shoot lasers.',
    moves: { combo: 'Machete, Rifle Butt, Spin', heavy: 'Rifle Burst', dash: 'Blitz', air: 'Machete Spin' },
    special: 'Motion Laser', super: 'Mega Laser',
    hp: 100, speed: 6.6, power: 0.95, reach: 1.6, gain: 0.5, fly: false,
    look: { kind: 'motion', skin: 0xffffff, shirt: 0x22cc2a, pants: 0x22cc2a, shoes: 0xffffff, fore: 0xffffff, fistColor: 0xffffff, weapon: true },
  },
  {
    id: 'yann', name: 'YANNEKINESIS', real: 'Yann',
    desc: 'Flies, throws gravity balls, and heals inside a giant gravity shield.',
    moves: { combo: 'Push, Backhand, Slam', heavy: 'Gravity Throw', dash: 'Gravity Pull', air: 'Gravity Drop' },
    special: 'Gravity Ball', super: 'Giant Heal Shield',
    hp: 100, speed: 5.0, power: 1.0, reach: 1.3, gain: 1, fly: true,
    look: { kind: 'yann', skin: 0x1c1c20, shirt: 0x1c1c20, pants: 0x1c1c20, shoes: 0xf0b800, fore: 0xf0b800, fistColor: 0x1c1c20 },
  },
];

// Eleven more heroes. Each one is locked until stage 6 is beaten with the hero named in `by`,
// so the six starters open six more, and those open the last five. Their moves are in heroes.js under the same ids.
export const NEW_HEROES = [
  {
    id: 'bto', name: 'BTO', real: 'Elliot', by: 'train', ring: 0x8ad23a,
    desc: 'Green and yellow farm robot with round shields, back rockets and a combine harvester.',
    moves: { combo: 'Shield Punches', heavy: 'Shield Clap', dash: 'Tractor Charge', air: 'Rocket Stomp' },
    special: 'Oil Bottle', super: 'Combine Harvester',
    hp: 130, speed: 4.4, power: 1.2, reach: 1.35, gain: 1, fly: false,
    look: { kind: 'bto', skin: 0x2f8a2a, shirt: 0x2f8a2a, pants: 0x256e22, shoes: 0xf2c81c, fore: 0xf2c81c, fistColor: 0x2a2a2e, wide: 1.15 },
  },
  {
    id: 'talenti', name: 'TALENTI', real: 'Cale', by: 'motion', ring: 0xf6d05a,
    desc: 'Gold and white all-star athlete. Plays every sport at once, and wins.',
    moves: { combo: 'Hockey Stick Swings', heavy: 'Slapshot', dash: 'Slide Tackle', air: 'Slam Dunk' },
    special: 'Home Run', super: 'All-Star Barrage',
    hp: 105, speed: 5.8, power: 1.0, reach: 1.65, gain: 1, fly: false,
    look: { kind: 'talenti', skin: 0xd9a070, shirt: 0xf4f4f6, pants: 0xf4f4f6, shoes: 0xe0a81c, fore: 0xe0a81c, fistColor: 0xf4f4f6, weapon: true },
  },
  {
    id: 'obsid', name: 'OBSIDHEIDEN', real: '', by: 'bubble', ring: 0x3aa0ff,
    desc: 'Hulking monster of black rock with glowing blue cracks. Slow, and very hard to stop.',
    moves: { combo: 'Rock Punches', heavy: 'Suplex', dash: 'Boulder Charge', air: 'Meteor Drop' },
    special: 'Rock Spikes', super: 'Obsidian Boulder',
    hp: 140, speed: 4.1, power: 1.25, reach: 1.4, gain: 1, fly: false,
    look: { kind: 'obsid', skin: 0x17181c, shirt: 0x17181c, pants: 0x121316, shoes: 0x2a8cff, fore: 0x17181c, fistColor: 0x2a8cff, wide: 1.3, fist: 1.5, scale: 1.08 },
  },
  {
    id: 'mite', name: 'GROWTHMITE', real: 'Luca', by: 'bto', ring: 0x5dff3a,
    desc: 'Black and green armour with clawed gauntlets. Changes size, and changes yours.',
    moves: { combo: 'Size Shift Strikes', heavy: 'Shrink Away', dash: 'Mite Dash', air: 'Giant Drop' },
    special: 'Shrink Ray', super: 'Giant Stomps',
    hp: 100, speed: 5.2, power: 1.0, reach: 1.4, gain: 1, fly: false,
    look: { kind: 'mite', skin: 0x16181a, shirt: 0x16181a, pants: 0x16181a, shoes: 0x4fe02a, fore: 0x4fe02a, fistColor: 0x4fe02a, fist: 1.3 },
  },
  {
    id: 'flexar', name: 'FLEXAR', real: 'Temi', by: 'hotscope', ring: 0xe8302a,
    desc: 'Stretches and reshapes. Every punch and kick turns huge on the way in.',
    moves: { combo: 'Giant Limb Strikes', heavy: 'Spring Uppercut', dash: 'Slingshot', air: 'Anvil Drop' },
    special: 'Hammer Clap', super: 'Three-Headed Tank',
    hp: 110, speed: 5.0, power: 1.1, reach: 1.5, gain: 1, fly: false,
    look: { kind: 'flexar', skin: 0x7a4a2e, shirt: 0x1a1a1e, pants: 0x1a1a1e, shoes: 0xd8262a, fore: 0xd8262a, fistColor: 0xd8262a },
  },
  {
    id: 'hotscope', name: 'HOTSCOPE', real: 'Riley', by: 'gundarax', ring: 0xff5a2a,
    desc: 'White, red and black gunner. A burning pistol in each hand and a turret in the bag.',
    moves: { combo: 'Pistol Whip, Twin Blast', heavy: 'Flame Sweep', dash: 'Slide and Shoot', air: 'Bullet Rain' },
    special: 'Scorch Shot', super: 'Fire Turret',
    hp: 100, speed: 5.2, power: 1.0, reach: 1.45, gain: 1, fly: false,
    look: { kind: 'hotscope', skin: 0xd8262a, shirt: 0xf2f2f2, pants: 0x1c1c20, shoes: 0xd8262a, fore: 0xf2f2f2, fistColor: 0x1c1c20 },
  },
  {
    id: 'shaq', name: 'SHAQ LIGHT', real: 'Ishaq', by: 'yann', ring: 0xa050ff,
    desc: 'Flying knight in white and gold with a purple spiked staff. Calls down light.',
    moves: { combo: 'Staff Swings', heavy: 'Light From Above', dash: 'Light Trail', air: 'Belly Flop' },
    special: 'Chain Plasma', super: 'Cross of Light',
    hp: 110, speed: 4.8, power: 1.0, reach: 1.75, gain: 1, fly: true,
    look: { kind: 'shaq', skin: 0xf2f2f2, shirt: 0xf2f2f2, pants: 0xf2f2f2, shoes: 0xe0a81c, fore: 0xf2f2f2, fistColor: 0xe0a81c, weapon: true, armLen: 1.05 },
  },
  {
    id: 'trix', name: 'TRIX PERFECTIONIST', real: 'Vince', by: 'unova', ring: 0x3a6aff,
    desc: 'Flying blue and gold perfectionist. Breaks things so he can build them again, properly.',
    moves: { combo: 'Roundhouse Kicks', heavy: 'Bubble Trap', dash: 'Perfect Line', air: 'Diving Roundhouse' },
    special: 'Pen Throw', super: 'Demolish and Rebuild',
    hp: 105, speed: 5.4, power: 1.0, reach: 1.45, gain: 1, fly: true,
    look: { kind: 'trix', skin: 0x2a4fd8, shirt: 0x2a4fd8, pants: 0xf2f2f2, shoes: 0xe0a81c, fore: 0xe0a81c, fistColor: 0xf2f2f2 },
  },
  {
    id: 'punch', name: 'POWER PUNCH', real: 'Sonny', by: 'talenti', ring: 0x35e0ff,
    desc: 'Masked boxer with huge cyan gloves. Fills the bar, then fills the screen.',
    moves: { combo: 'Jab, Cross, Uppercut', heavy: 'Ear Bite', dash: 'Bob and Weave', air: 'Superman Punch' },
    special: 'Diving Fists', super: 'Heavyweight',
    hp: 115, speed: 5.2, power: 1.15, reach: 1.3, gain: 1, fly: false,
    look: { kind: 'punch', skin: 0xd9a070, shirt: 0x1a1a1e, pants: 0x1a1a1e, shoes: 0x2a6ad8, fore: 0x1a1a1e, fistColor: 0x35e0ff, fist: 1.8 },
  },
  {
    id: 'bubble', name: 'BUBBLE BOY', real: 'Briggs', by: 'fish', ring: 0x4fd8ff,
    desc: 'Cyan and deep blue armour, a horned helmet and a spear. Everything ends in bubbles.',
    moves: { combo: 'Spear Thrusts, Bubble Pop', heavy: 'Bubble Stream', dash: 'Bubble Surf', air: 'Bubble Ride' },
    special: 'Float Bubble', super: 'Bubble Monster',
    hp: 105, speed: 5.0, power: 1.0, reach: 1.8, gain: 1, fly: false,
    look: { kind: 'bubble', skin: 0x1c3aa8, shirt: 0x35c8e8, pants: 0x1c3aa8, shoes: 0x35c8e8, fore: 0x35c8e8, fistColor: 0x1c3aa8, weapon: true },
  },
  {
    id: 'unova', name: 'UNOVA', real: 'Anika', by: 'necro', ring: 0x4aff8a,
    desc: 'Flying sorceress in bright green. Her spells do a bit of everything, all at once.',
    moves: { combo: 'Wand Sparks', heavy: 'Lift and Strike', dash: 'Blink', air: 'Monster Ride' },
    special: 'Green Decoy', super: 'Chaos Magic',
    hp: 100, speed: 5.2, power: 1.0, reach: 1.4, gain: 1, fly: true,
    look: { kind: 'unova', skin: 0xd9a070, shirt: 0x2fd84a, pants: 0x2fd84a, shoes: 0xc4c8d0, fore: 0x2fd84a, fistColor: 0xd9a070, weapon: true },
  },
  {
    id: 'ninja', name: 'NINJA FAST', real: 'Gordy', by: 'shaq', ring: 0xf2c81c,
    desc: 'The fastest hero there is. Gold armour, two swords, and a knife on a chain.',
    moves: { combo: 'Quick Slashes', heavy: 'Chain Knife', dash: 'Zip Through', air: 'Staff Bounce' },
    special: 'Ninja Stars', super: 'Golden Storm',
    hp: 92, speed: 7.2, power: 0.9, reach: 1.6, gain: 1,
    look: { kind: 'ninja', skin: 0x46687a, shirt: 0x3e5a6a, pants: 0x3e5a6a, shoes: 0xe0a81c, fore: 0xe0a81c, fistColor: 0x3e5a6a },
  },
  {
    id: 'mood', name: 'MOOD MAN', real: 'Neyo', by: 'trix', ring: 0xff4a5a,
    desc: 'Every feeling at once: sad tears, angry fists, a happy kick. He heals a little as he fights.',
    moves: { combo: 'Mixed Feelings', heavy: 'Dance It Out', dash: 'Crying Slide', air: 'Fear Drop' },
    special: 'Loud Song', super: 'Angry Yell',
    hp: 105, speed: 5.4, power: 1.0, reach: 1.4, gain: 1,
    look: { kind: 'mood', skin: 0xb9774a, shirt: 0xeef0f2, pants: 0x2a7aa8, shoes: 0x1f5f88, fore: 0x2a7aa8, fistColor: 0x2a7aa8 },
  },
  {
    id: 'morph', name: 'MORPHER', real: '', by: 'mite', ring: 0xff7a1a,
    desc: 'Turns parts of himself into animals: claws, a T. rex bite, a donkey kick. Then the whole beast.',
    moves: { combo: 'Claw, Bite, Kick', heavy: 'Frog Tongue', dash: 'Cheetah Run', air: 'Hawk Dive' },
    special: 'Turtle Shell', super: 'Beast Form',
    hp: 110, speed: 5.5, power: 1.05, reach: 1.45, gain: 1,
    look: { kind: 'morph', skin: 0xc98a5a, shirt: 0xd8281e, pants: 0xd8281e, shoes: 0xd8281e, fore: 0xd8281e, fistColor: 0xd8281e },
  },
];
// what each pet costs in the pet shop. Freckles is free, and so is whichever pet was already picked.
export const PET_PRICES = { cat: 0, milo: 20, ozzie: 30, sadie: 30, chip: 40, cats2: 45, marley: 50, fish3: 55, dogs3: 60, valcore: 80 };

// Pets tag along with the hero. Freckles the cat lends a buff the player picks; every other pet has a `move` that it does whenever the
// hero uses their super attack. The models and the moves themselves are in pets.js, under the same ids.
export const PETS = [
  { id: 'cat', name: 'FRECKLES', kind: 'CAT', img: 'pets/cat.jpg', note: 'A TORTOISESHELL WHO FEARS NOTHING AND NAPS ANYWHERE. PICK HER BUFF:' },
  { id: 'chip', name: 'CHIP', kind: 'DOG', move: 'BEAST MODE', note: 'GROWS INTO A GIANT WOLF BEAST AND HUNTS ENEMIES DOWN.' },
  { id: 'cats2', name: 'KODA AND KAISER', kind: 'TWO CATS', move: 'CAT ATTACK', note: 'KODA PUTS ON HIS CAPE, JUMPS ON AN ENEMY\'S HEAD AND BITES. KAISER TURNS INVISIBLE AND BITES ANKLES.' },
  { id: 'marley', name: 'MARLEY', kind: 'CAT', move: 'BIG MARLEY', note: 'SWELLS UP UNTIL SHE IS AS BIG AS HALF THE STAGE. ANY ENEMY WHO TOUCHES HER IS HIT.' },
  { id: 'fish3', name: 'MAGIC, JIM AND NEO', kind: 'THREE FISH', move: 'FISH DASH', note: 'ALL THREE SWIM ACROSS THE SCREEN VERY FAST AND BACK, HITTING EVERY ENEMY THEY RUN INTO.' },
  { id: 'dogs3', name: 'KODA, ROXY AND JADE', kind: 'THREE DOGS', move: 'PACK ATTACK', note: 'ROXY JUMPS TO MAKE SOUND WAVES, JADE RAISES JADE SPIKES, AND KODA WHIRLS ROUND WITH A TUG ROPE.' },
  { id: 'sadie', name: 'SADIE', kind: 'SMALL DOG', move: 'BLINK', note: 'TELEPORTS AROUND THE STAGE, HITTING ENEMIES NEAR WHEREVER SHE LANDS.' },
  { id: 'valcore', name: 'VALCORE', kind: 'BEARDED DRAGON', move: 'DRAGON FIRE', note: 'TURNS INTO A DRAGON, FLIES UP OUT OF SIGHT AND SENDS A WAVE OF FIRE ACROSS THE SCREEN.' },
  { id: 'ozzie', name: 'OZZIE', kind: 'CAT', move: 'RICOCHET', note: 'GOES SUPER FAST AROUND THE SCREEN, BOUNCING OFF ONE ENEMY AFTER ANOTHER.' },
  { id: 'milo', name: 'MILO', kind: 'CAT', move: 'HEALING HUG', note: 'JUMPS ONTO THE HERO AND HEALS THEM.' },
];
export const BUFFS = [
  { id: 'lives', name: 'NINE LIVES', note: 'ONE EXTRA SPARE LIFE' },
  { id: 'speed', name: 'QUICK PAWS', note: 'MOVE 12% FASTER' },
  { id: 'claws', name: 'SHARP CLAWS', note: 'DEAL 12% MORE DAMAGE' },
  { id: 'fur', name: 'THICK FUR', note: 'TAKE 12% LESS DAMAGE' },
  { id: 'lucky', name: 'LUCKY CAT', note: 'POWER BAR FILLS 25% FASTER' },
  { id: 'nap', name: 'CAT NAP', note: 'SLOWLY HEAL OVER TIME' },
];

export const ENEMIES = {
  // extra: more attacks, each with the arena (counting from 0) where it first appears. Ones marked 'hard' are only used on Hard.
  biker:     { name: 'Biker', variants: 3, hp: 30, speed: 2.7, dmg: 7, range: 1.2, cd: 1.5, score: 100, extra: [['chain', 1], ['charge', 3], ['bottle', 0, 'hard']],
               look: { kind: 'biker', fore: 0x1c1c22, skin: 0xd9a066, shirt: 0x1c1c22, pants: 0x2c3e66, shoes: 0x111111 } },
  bikerGun:  { name: 'Laser Biker', variants: 3, hp: 24, speed: 2.4, dmg: 6, range: 1.2, cd: 2.4, score: 150, ranged: 'laser', keep: 5.5, extra: [['burst', 1], ['rollback', 3], ['ricochet', 0, 'hard']],
               look: { kind: 'biker', fore: 0x3a1c4a, gun: 0xff3df2, skin: 0xc68642, shirt: 0x3a1c4a, pants: 0x1f1f2a, shoes: 0x111111 } },
  robot:     { name: 'Robot', variants: 3, looks: [{}, { skin: 0x8a6a4a, shirt: 0x8a6a4a, fore: 0x8a6a4a, pants: 0x63492f, sleeve: 0x63492f }, { skin: 0x5a7a8a, shirt: 0x5a7a8a, fore: 0x5a7a8a, pants: 0x3f5866, sleeve: 0x3f5866 }], hp: 36, speed: 2.4, dmg: 8, range: 1.2, cd: 1.5, score: 120, extra: [['fist', 1], ['boom', 3], ['magnet', 0, 'hard']],
               look: { kind: 'robot', skin: 0x6f7f78, shirt: 0x6f7f78, pants: 0x4f5c57, shoes: 0x1c1e20, fore: 0x6f7f78, fistColor: 0x1c1e20, sleeve: 0x4f5c57 } },
  robotGun:  { name: 'Blaster Robot', variants: 3, looks: [{}, { skin: 0x8a6a4a, shirt: 0x8a6a4a, fore: 0x8a6a4a, pants: 0x63492f, sleeve: 0x63492f }, { skin: 0x5a7a8a, shirt: 0x5a7a8a, fore: 0x5a7a8a, pants: 0x3f5866, sleeve: 0x3f5866 }], hp: 28, speed: 2.2, dmg: 7, range: 1.2, cd: 2.3, score: 160, ranged: 'bolt', keep: 5.5, extra: [['spread', 1], ['charged', 3], ['mortar', 0, 'hard']],
               look: { kind: 'robot', gun: 0xffaa00, skin: 0x6f7f78, shirt: 0x6f7f78, pants: 0x4f5c57, shoes: 0x1c1e20, fore: 0x6f7f78, fistColor: 0x1c1e20, sleeve: 0x4f5c57 } },
  pirate:    { name: 'Pirate', variants: 3, hp: 38, speed: 2.9, dmg: 9, range: 1.5, cd: 1.4, score: 140, extra: [['lunge', 1], ['rollbomb', 3], ['whirl', 0, 'hard']],
               look: { kind: 'pirate', skin: 0xd9a066, shirt: 0xece6d6, pants: 0xc9a45c, shoes: 0x3a2414, fore: 0xd9a066, sleeve: 0xece6d6, weapon: true } },
  pirateGun: { name: 'Pirate Gunner', variants: 3, hp: 30, speed: 2.4, dmg: 8, range: 1.2, cd: 2.4, score: 180, ranged: 'bullet', keep: 5.5, extra: [['blunder', 1], ['keg', 3], ['chainshot', 0, 'hard']],
               look: { kind: 'pirate', gun: 0x555555, skin: 0xd9a066, shirt: 0x22304f, pants: 0x2a2a33, shoes: 0x15131a, fore: 0x22304f } },
  crab:      { name: 'Crab', variants: 3, hp: 44, speed: 3.0, dmg: 10, range: 1.4, cd: 1.3, score: 160, extra: [['grab', 1], ['burrow', 3], ['shellspin', 0, 'hard']],
               looks: [{ skin: 0xe2552d, pants: 0xe2552d, sleeve: 0xe2552d, shoes: 0xa8341a }, { skin: 0xf08a1c, pants: 0xf08a1c, sleeve: 0xf08a1c, shoes: 0xb85c0c }, { skin: 0xb8283a, pants: 0xb8283a, sleeve: 0xb8283a, shoes: 0x7a1422 }],
               look: { kind: 'crab', skin: 0xe2552d, pants: 0xe2552d, sleeve: 0xe2552d, shirt: 0xf6e2c4, shoes: 0xa8341a, wide: 1.5, fist: 0.9, legLen: 0.75 } },
  crabSpit:  { name: 'Bubble Crab', variants: 3, hp: 34, speed: 2.5, dmg: 8, range: 1.25, cd: 2.2, score: 200, ranged: 'bubble', keep: 5, extra: [['bigbubble', 1], ['jet', 3], ['bubblewall', 0, 'hard']],
               looks: [{ skin: 0x3d8fd1, pants: 0x3d8fd1, sleeve: 0x3d8fd1, shoes: 0x235d8f }, { skin: 0x2aa8a0, pants: 0x2aa8a0, sleeve: 0x2aa8a0, shoes: 0x167068 }, { skin: 0x7a5ad0, pants: 0x7a5ad0, sleeve: 0x7a5ad0, shoes: 0x4a348a }],
               look: { kind: 'crab', gun: 0x9fe0ff, skin: 0x3d8fd1, pants: 0x3d8fd1, sleeve: 0x3d8fd1, shirt: 0xdcecf4, shoes: 0x235d8f, wide: 1.5, fist: 0.9, legLen: 0.75 } },
  crocbot:   { name: 'Croc Bot', variants: 3, hp: 50, speed: 3.0, dmg: 11, range: 1.35, cd: 1.3, score: 200, extra: [['tailsweep', 1], ['leap', 3], ['deathroll', 0, 'hard']],
               looks: [{ skin: 0x4c9a3a, fistColor: 0x4c9a3a }, { skin: 0x3a8a5a, fistColor: 0x3a8a5a }, { skin: 0x7a9a2a, fistColor: 0x7a9a2a }],
               look: { kind: 'croc', skin: 0x4c9a3a, shirt: 0x6a7076, pants: 0x6a7076, shoes: 0x4a5056, fore: 0x6a7076, sleeve: 0x6a7076, fistColor: 0x4c9a3a, wide: 1.1 } },
  sharkbot:  { name: 'Shark Bot', variants: 3, hp: 40, speed: 2.6, dmg: 9, range: 1.2, cd: 2.2, score: 240, ranged: 'laser', keep: 5.5, extra: [['finrang', 1], ['lasersweep', 3], ['roaddive', 0, 'hard']],
               looks: [{ shoes: 0xe0a81c }, { shoes: 0xd8b040 }, { shoes: 0xe89a1c }],
               look: { kind: 'shark', gun: 0xff3355, skin: 0xf2f2f2, shirt: 0xf2f2f2, pants: 0x6a6470, shoes: 0xe0a81c, fore: 0xf2f2f2, fistColor: 0x6a6470 } },
  skeleton:  { name: 'Skeleton', hp: 40, speed: 3.8, dmg: 9, range: 1.25, cd: 0.9, score: 0,
               look: { kind: 'skeleton', skin: 0xe8e4d0, shirt: 0xd8d4c0, pants: 0xc8c4b0, shoes: 0xb0ac98, wide: 0.85 } },
};

// moves: swing, whip, charge, shoot, slam, bombs, summon
// anger: at half health the boss gets angry (see ANGER in main.js for each one's moment) and unlocks `move`
export const BOSSES = {
  gorilla:   { name: 'ROBOT GORILLA', taunt: true, hp: 260, speed: 2.4, dmg: 12, range: 1.7, cd: 1.5, score: 2000, moves: ['swing', 'slam', 'charge', 'shoot'], shot: 'shell', shots: 1, anger: { fx: 'gorilla', move: 'leapslam' },
               look: { kind: 'gorilla', scale: 1.55, skin: 0x3a3438, shirt: 0x26221f, pants: 0x26221f, shoes: 0x1c1a1c, fore: 0x26221f, fistColor: 0x3a3438, wide: 1.5, armLen: 1.3, fist: 1.45, legLen: 0.8 } },
  tribomb:   { name: 'TRI BOMB', dropIn: true, taunt: true, hp: 360, speed: 2.6, dmg: 13, range: 1.5, cd: 1.4, score: 4000, moves: ['bombs', 'bombs', 'shoot', 'swing', 'flyby'], shot: 'pellet', shots: 5, volleys: 2, anger: { fx: 'tribomb', move: 'carpet' },
               look: { kind: 'tribomb', scale: 1.45, skin: 0x363640, shirt: 0x363640, pants: 0x363640, shoes: 0x1e1e26, fore: 0x363640, fistColor: 0x1e1e26, wide: 1.15 } },
  prober:    { name: 'PROBERMAN', anger: { fx: 'prober', move: 'probering' }, taunt: true, hp: 300, speed: 2.9, dmg: 13, range: 1.6, cd: 1.4, score: 2500, moves: ['shoot', 'probes', 'teleport', 'swing'], shot: 'orb', shots: 3,
               look: { kind: 'prober', scale: 1.5, skin: 0x1c1c20, shirt: 0xdc3a32, pants: 0xdc3a32, shoes: 0xa82420, fore: 0xdc3a32, fistColor: 0x1c1c20, wide: 1.1 } },
  nick:      { name: 'NICK', anger: { fx: 'nick', move: 'furnace' }, taunt: true, helmet: true, hp: 420, speed: 2.8, dmg: 14, range: 1.5, cd: 1.5, score: 5000, moves: ['swing', 'shoot', 'barrage', 'summon', 'charge'], shot: 'bolt', shots: 4,
               look: { kind: 'nick', scale: 1.4, skin: 0xd9a878, shirt: 0x6f7f78, pants: 0x6f7f78, shoes: 0x23292a, fore: 0x6f7f78, fistColor: 0x4a5856, wide: 1.3, fist: 1.25 } },
  noodle:    { name: 'THE NOODLE', anger: { fx: 'noodle', move: 'lasso' }, taunt: true, hp: 340, speed: 3.1, dmg: 14, range: 3.2, cd: 1.4, score: 3000, moves: ['whip', 'whip', 'spin', 'shoot', 'charge'], shot: 'bowl', shots: 3,
               look: { kind: 'noodle', scale: 1.5, skin: 0xe8b820, shirt: 0xf06a10, pants: 0xf0a010, shoes: 0xc04a08, fore: 0xf06a10, fistColor: 0xf2d21c, wide: 0.95, armLen: 1.45, fist: 1.2 } },
  golddevil: { name: 'GOLD DEVIL', anger: { fx: 'golddevil', move: 'krakenstrike' }, taunt: true, hp: 470, speed: 3.0, dmg: 15, range: 1.9, cd: 1.3, score: 6000, moves: ['swing', 'slam', 'shoot', 'charge', 'probes', 'bombs'], shot: 'coin', shots: 5, probeColor: 0xff2a2a, volleys: 2, broadside: true,
               look: { kind: 'golddevil', scale: 1.55, skin: 0xe8c020, shirt: 0x2a3028, pants: 0xc9a45c, shoes: 0xd01c1c, fore: 0x2a3028, fistColor: 0xb08a6a, wide: 1.15, weapon: true } },
  diver:     { name: 'DEEP SEA', anger: { fx: 'diver', move: 'whirlpool' }, taunt: true, enter: 'wade', hp: 380, speed: 2.4, dmg: 15, range: 2.1, cd: 1.5, score: 3500, moves: ['shoot', 'swing', 'geysers', 'spray', 'charge'], shot: 'harpoon', shots: 1, shot2: 'bubble', shots2: 6,
               look: { kind: 'diver', scale: 1.5, skin: 0xc8ccd2, shirt: 0x2a3fd8, pants: 0x2a3fd8, shoes: 0xe0a81c, fore: 0x2a3fd8, fistColor: 0xe0a81c, wide: 1.2, weapon: true } },
  evilshark: { name: 'EVIL SHARK', anger: { fx: 'evilshark', move: 'tripledive', pose: 'air' }, taunt: true, enter: 'jet', hp: 520, speed: 3.3, dmg: 16, range: 2.3, cd: 1.2, score: 8000, moves: ['swing', 'charge', 'slam', 'shoot', 'spin', 'flyby'], shot: 'crescent', shots: 3, flyoff: true, flyDrop: 'missile', spinColor: 0xffd23f,
               look: { kind: 'evilshark', scale: 1.55, skin: 0xf2f2f2, shirt: 0xf2f2f2, pants: 0x5a4a52, shoes: 0x6a6470, fore: 0xf2f2f2, fistColor: 0x6a6470, wide: 1.3, armLen: 1.1, weapon: true } },
  crocboss:  { name: 'THE CROC BOT', anger: { fx: 'crocboss', move: 'flamespin' }, taunt: true, enter: 'burst', fireRoar: true, hp: 450, speed: 2.9, dmg: 16, range: 1.8, cd: 1.3, score: 4000, moves: ['swing', 'flame', 'charge', 'slam', 'shoot'], shot: 'fire', shots: 3,
               look: { kind: 'crocboss', scale: 1.7, skin: 0x5a8a3a, shirt: 0x6a7076, pants: 0x6a7076, shoes: 0x4a5056, fore: 0x6a7076, sleeve: 0x6a7076, fistColor: 0x5a8a3a, wide: 1.3 } },
  // The pilot who climbs out of the Flying Evil Shark Robot (small health bar, per the notes).
  sharkpilot:{ name: 'EVIL SHARK', anger: { fx: 'sharkpilot', move: 'lastmissiles' }, hp: 260, speed: 3.6, dmg: 17, range: 2.3, cd: 1.0, score: 20000, moves: ['swing', 'charge', 'slam', 'shoot', 'spin'], shot: 'crescent', shots: 3, reboard: true, spinColor: 0xffd23f,
               look: { kind: 'evilshark', worn: true, scale: 1.55, skin: 0xf2f2f2, shirt: 0xf2f2f2, pants: 0x5a4a52, shoes: 0x6a6470, fore: 0xf2f2f2, fistColor: 0x6a6470, wide: 1.3, armLen: 1.1, weapon: true } },
};

export const LEVELS = [
  {
    name: 'NEON RETRO CITY', theme: 'city', night: true,
    mooks: ['biker', 'bikerGun'], mid: 'gorilla', boss: 'tribomb', usb: true,
    breakables: ['car', 'hydrant', 'tree', 'trashcan'],
    hazards: [],
    intro: [{ card: 'robbery', lines: ['Bikers are robbing the Electro Mart with laser weapons!', 'They are taking its crystal chips. Who armed them? Find out.'] }],
    outro: [{ card: 'usb', lines: ['Tri Bomb dropped a USB stick: secret delivery records.', 'The lasers came from, and the chips went to, THE FACTORY.'] }],
  },
  {
    name: 'THE FACTORY', theme: 'factory',
    mooks: ['robot', 'robotGun'], mid: 'prober', boss: 'nick',
    breakables: ['crate', 'pipes'],
    hazards: ['fire', 'steam'],
    intro: [{ card: 'factory', lines: ['The factory is running flat out on one last, secret order.', 'Watch out for falling fire and steam pipes blowing out the sides.'] }],
    outro: [{ card: 'nick', lines: ['Nick talks: someone bought his debts, and the factory with them.', 'Everything came and went by sea... with PIRATES.'] }],
  },
  {
    name: 'PIRATE SHIP', theme: 'ship',
    mooks: ['pirate', 'pirateGun'], mid: 'noodle', boss: 'golddevil',
    breakables: ['cannon', 'barrel', 'weaponrack', 'treasure'],
    hazards: ['tentacle'],
    intro: [{ card: 'boarding', lines: ['Board the pirate ship! It carries glowing TIDE CRYSTALS.', 'The rail is broken in places, and a kraken wants its crystals back.'] }],
    outro: [{ card: 'explode', lines: ['The cargo was delivered, so the ship was rigged to blow!'] }, { card: 'washup', lines: ['Betrayed along with the pirates, the friends wash up on a beach...'] }],
  },
  {
    name: 'THE BEACH', theme: 'beach',
    mooks: ['crab', 'crabSpit'], mid: 'diver', boss: 'evilshark',
    breakables: ['sandcastle', 'umbrella'],
    hazards: ['tsunami'],
    intro: [{ card: 'crabs', lines: ['Human-size crabs?! The tide crystals piled up here made them grow.', 'Jump the tsunami waves and stay away from the boat propellers.'] }],
    outro: [{ card: 'flyoff', lines: ['EVIL SHARK was behind all of it! His plan: THE BIG TIDE.', 'He flies off to drown the beachside city.'] },
            { card: 'origin', lines: ['Years ago, The Fish was a scientist at O.R.C.A.', 'His bomb blew up a rainbow Barbosa fish...', '...whose magic made a shark into EVIL SHARK.'] }],
  },
  {
    name: 'BEACHSIDE CITY', theme: 'seafront', finale: true,
    mooks: ['crocbot', 'sharkbot'], mid: 'crocboss', boss: 'sharkpilot',
    breakables: ['bike', 'car', 'phonebooth', 'busstop', 'hydrant', 'trashcan'],
    hazards: ['laser'],
    intro: [{ card: 'crocs', lines: ['Croc Bots dug up out of the sewers and took the city in one night.', 'Sharks are shooting lasers out of the windows. End this!'] }],
    outro: [{ card: 'sewer', lines: ['The robot was only a decoy. Evil Shark dived into the drain on purpose...', '...down to his TIDE ENGINE, under the city. The water is rising.'] }, { card: 'end', big: true, lines: ['TO BE CONTINUED'] }],
  },
];

// ---- stage 6 (main.js adds it to LEVELS; with ?classic in the address it is left out)
// This is the plain stage. What the five outcomes change in it comes later (see the stage 6 plan).
export const STAGE6 = {
  name: 'THE TIDE ENGINE', theme: 'sewer', track: 'factory',
  mooks: ['crocbot', 'sharkbot'], mid: 'engineguard', boss: 'tideshark',
  breakables: ['crate', 'pipes', 'barrel'],
  hazards: [],
  intro: [{ card: 'tideIntro', lines: ['Under the city the TIDE ENGINE has started. The water is rising.', 'Follow the tunnels to the engine hall and shut it down.'] }],
  outro: [{ card: 'tideEnd', lines: ['The Tide Engine stops. The water goes down.'] }, { card: 'tideEnd', big: true, lines: ['THE END'] }],
  // What each of the five outcomes changes here, said as a banner when the stage starts (one line per earlier stage).
  changes: [
    { A: ['TRI BOMB IS ON YOUR SIDE', 'he will help with the engine guard'], B: ['TRI BOMB IS WAITING', 'with a much bigger bomb'] },
    { A: ['NICK SHUT THE VALVES', 'no water surges in the tunnels'], B: ['THE VALVES ARE WIDE OPEN', 'jump the water surges'] },
    { A: ["GOLD DEVIL'S CREW IS WITH YOU", 'pirates fight on your side'], B: ['CASTAWAYS ARE IN THE TUNNELS', 'and Gold Devil is hunting you'] },
    { A: ['THE ENGINE IS SHORT OF CRYSTALS', 'the last fight is easier'], B: ['THE ENGINE IS FULLY CHARGED', 'giant crabs and crystal crocs guard it'] },
    { A: ['THE ENGINE STARTS BY ITSELF', 'smash its three power crystals in time'], B: ['EVIL SHARK IS PLUGGED INTO THE ENGINE', 'his final form is waiting'] },
  ],
  // The last fight. race: the countdown when Evil Shark was caught (seconds: [short of crystals, fully charged]), and what
  // happens each time it runs out. boss: how much tougher or weaker his final form is, by the crystals outcome.
  race: { time: { A: 80, B: 60 }, again: 25, hp: 8, cap: { A: 3, B: 4 }, surge: 26 },
  bossHp: { A: 0.8, B: 1.15 },
  // The words under the last pictures. end: by the Evil Shark outcome. epilogue: by how many A outcomes the run had.
  end: { A: 'The last crystal breaks. The Tide Engine stops, and the water goes down.', B: 'Evil Shark is beaten for good. The Tide Engine stops, and the water goes down.' },
  epilogue: [[1, 'The city is saved, but nobody is left to thank you.'], [4, 'The city is saved, and some old enemies help rebuild it.'], [5, 'The city is saved, and everyone you spared is there.']],
};
// its two bosses are bosses the game already has, renamed and recoloured (tint, lift as for STORY_FOES)
export const STAGE6_BOSSES = {
  engineguard: { base: 'diver', name: 'THE ENGINE GUARD', enter: null, hp: 480, score: 5000, tint: 0xffb060, lift: 0x2a1404 },
  tideshark:   { base: 'evilshark', name: 'EVIL SHARK', enter: null, dropIn: true, flyoff: false, hp: 720, dmg: 18, score: 30000, tint: 0x70d0ff, lift: 0x083048 },
  // the mid boss when Tri Bomb got away in stage 1. bigBomb: every few seconds one huge bomb comes down on each hero ([seconds apart, radius, damage])
  bigbomb:     { base: 'tribomb', name: 'TRI BOMB', hp: 520, dmg: 15, score: 6000, scale: 1.6, bigBomb: [7, 2.5, 22], tint: 0xffc0a0, lift: 0x2a0c04 },
};

// ---- the branching story (see STORY in main.js)
// Every stage has two outcomes, earned by how it is played. A is the harder or kinder one, B is what happens otherwise.
//   clue: shown once in the stage, so outcome A can be found without being told
//   name, sub: the banner when the outcome is decided      outro: the caption of each closing picture of that stage
//   next: the banner at the start of the stage it changes  end: the picture and caption it adds to the ending
export const ROUTES = [
  { clue: 'TRI BOMB KEEPS LOOKING AT HIS BIKE...',
    A: { name: 'TRI BOMB IS CAUGHT', sub: 'he will talk',
         outro: [['Caught, Tri Bomb hands over a USB stick: secret delivery records.', 'The lasers came from, and the chips went to, THE FACTORY.']],
         next: ['TRI BOMB TALKED', 'the factory is not ready for you'], end: ['endTriA', 'Tri Bomb, caught, tells the heroes everything he knows.'] },
    B: { name: 'TRI BOMB ESCAPED', sub: 'he will warn the factory',
         outro: [['Tri Bomb got away, but he dropped a USB stick: secret delivery records.', 'The lasers came from, and the chips went to, THE FACTORY.']],
         next: ['THE FACTORY WAS WARNED', 'alarm bots are waiting'], end: ['endTriB', 'Tri Bomb is still out there, building a bigger bomb.'] } },
  { clue: 'NICK NEVER WANTED ANY OF THIS...',
    A: { name: 'NICK IS SPARED', sub: 'he will not forget it',
         outro: [['Nick talks: someone bought his debts, and the factory with them.', 'Everything came and went by sea... with PIRATES.']],
         next: ['NICK SWITCHED SOME OFF', 'fewer bots in every wave'], end: ['endNickA', 'Nick turns the factory to building boats, not bombs.'] },
    B: { name: 'NICK IS KNOCKED OUT', sub: 'the factory runs on without him',
         outro: [['Nick is out cold. His order book shows who bought the factory...', '...and that everything came and went by sea, with PIRATES.']],
         next: ['THE FACTORY NEVER STOPPED', 'more bots in every wave'], end: ['endNickB', 'The factory runs itself now. Nobody is left to switch it off.'] } },
  { clue: 'THE SHIP WILL NOT LAST. NEITHER WILL ITS CAPTAIN...',
    A: { name: 'GOLD DEVIL IS RESCUED', sub: 'a pirate pays his debts',
         outro: [['The cargo was delivered, so the ship was rigged to blow!'], ['Betrayed together, pirates and heroes wash up on the same beach...']],
         next: ["GOLD DEVIL'S CREW JOINS IN", 'two pirates fight on your side'], end: ['endGoldA', 'Gold Devil and his crew are building a new ship.'] },
    B: { name: 'GOLD DEVIL IS LEFT BEHIND', sub: 'he will not forget it',
         outro: [['The cargo was delivered, so the ship blew, captain and all!'], ['Betrayed along with the pirates, the friends wash up on a beach...']],
         next: ['GOLD DEVIL WASHED UP TOO', 'and he blames you'], end: ['endGoldB', 'Gold Devil sits alone on the sand, and he blames you.'] } },
  { clue: 'THREE CRYSTAL PILES GLOW ON THE BEACH. SMASH THEM ALL!',
    A: { name: 'THE CRYSTALS ARE SMASHED', sub: 'nothing left for Evil Shark',
         outro: [['EVIL SHARK was behind all of it! His plan: THE BIG TIDE.', 'His crystals are smashed, but he flies off to try anyway.']],
         next: ['THE ROBOT IS SHORT OF CRYSTALS', 'one wave fewer'], end: ['endCrabA', 'With the crystals gone, the crabs shrink back to size.'] },
    B: { name: 'EVIL SHARK TAKES THE CRYSTALS', sub: 'a pile was left standing',
         outro: [['EVIL SHARK was behind all of it! His plan: THE BIG TIDE.', 'Loaded with crystals, he flies off to drown the beachside city.']],
         next: ['EVIL SHARK IS FULL OF CRYSTALS', 'he will be tougher'], end: ['endCrabB', 'The last crystals glow under the water. The crabs keep growing.'] } },
  { clue: 'THE STORM DRAIN IS HIS WAY OUT. BE THERE FIRST!',
    A: { name: 'EVIL SHARK IS CAUGHT', sub: 'the tide stops here', end: ['endSharkA', 'Evil Shark is caught. The Tide Engine never starts.'] },
    B: { name: 'EVIL SHARK DIVED', sub: 'into the sewers', end: ['sewer', 'Evil Shark dived into the drain, down to his TIDE ENGINE. The water is rising.'] } },
];
// Enemies that only exist on some paths. Each is an ordinary enemy (base) with its own name, colour and numbers:
// hp, dmg, speed multiply the base's; all: knows its extra attacks from the first fight; glow: the ring under its feet;
// tint: the colour its body is washed with; lift: a glow added on top of that.
export const STORY_FOES = {
  alarmbot:   { base: 'robot', name: 'Alarm Bot', hp: 1.3, dmg: 1.1, speed: 1.1, all: true, glow: 0xff3a2a, tint: 0xff6a5a, lift: 0x400808 },
  rogue:      { base: 'robotGun', name: 'Rogue Robot', hp: 1.2, dmg: 1.15, speed: 1.3, all: true, glow: 0xb060ff, tint: 0xb080ff, lift: 0x180830 },
  castaway:   { base: 'pirate', name: 'Castaway Pirate', hp: 1.35, dmg: 1.15, all: true, glow: 0x3fd8a0, tint: 0x7fe0b0, lift: 0x04201a },
  giantcrab:  { base: 'crab', name: 'Giant Crab', hp: 2.4, dmg: 1.35, speed: 0.85, scale: 1.5, glow: 0x5ad8ff, tint: 0x7088ff, lift: 0x104868 },
  crystalbot: { base: 'crocbot', name: 'Crystal Croc', hp: 1.5, dmg: 1.2, all: true, glow: 0x5ad8ff, tint: 0x70d0ff, lift: 0x083048 },
};
// Helpers who fight on the heroes' side for a while. base is a boss or an enemy; assist is the special thing they do
// every few seconds (bombs: blows up the nearest enemy; switch: powers a robot down, or fires bolts; slam: a ground slam, or coins).
export const STORY_ALLIES = {
  tribomb:   { base: 'tribomb', hp: 240, dmg: 10, life: 40, assist: 'bombs' },
  nick:      { base: 'nick', hp: 260, dmg: 11, life: 40, assist: 'switch' },
  golddevil: { base: 'golddevil', hp: 280, dmg: 12, life: 60, assist: 'slam' },
  pirate:    { base: 'pirate', hp: 110, dmg: 9, life: 45 },
  tinycrab:  { base: 'crab', hp: 70, dmg: 7, life: 45, scale: 0.6 },
};
// Who an outcome sends into a later stage. if: [stage, outcome] that causes it. stage: where it happens (0 = stage 1).
// fights: which fights (0-5; 2 is the mid boss, 5 the last); pick: only one of them, chosen afresh each time.
// ally / foe / guest (a beaten boss back as a worn-out enemy), n: how many, say: the banner when they turn up,
// note: the banner at the start of that stage.
export const ARRIVALS = [
  { if: [0, 'A'], stage: 1, fights: [1, 3, 4], pick: true, ally: 'tribomb', say: ['TRI BOMB SHOWS UP TO HELP', 'working off his sentence'] },
  { if: [0, 'B'], stage: 1, fights: [0, 1, 3, 4], foe: 'alarmbot', n: 2 },
  { if: [0, 'B'], stage: 1, fights: [3, 4], pick: true, guest: 'tribomb', say: ['TRI BOMB IS BACK', 'with a bigger bomb'] },
  { if: [1, 'A'], stage: 2, fights: [1, 3, 4], pick: true, ally: 'nick', say: ['NICK SHOWS UP TO HELP', 'he owes you one'] },
  { if: [1, 'A'], stage: 4, fights: [2], ally: 'nick', say: ['NICK SHOWS UP TO HELP', 'he knows how these bots work'] },
  { if: [1, 'B'], stage: 2, fights: [1, 3, 4], foe: 'rogue', n: 1, note: ['THE FACTORY NEVER STOPPED', 'rogue robots are loose'] },
  { if: [1, 'B'], stage: 3, fights: [0, 3, 4], foe: 'rogue', n: 1, note: ['THE FACTORY NEVER STOPPED', 'rogue robots are loose'] },
  { if: [1, 'B'], stage: 4, fights: [0, 3], foe: 'rogue', n: 1 },
  { if: [2, 'A'], stage: 3, fights: [5], ally: 'golddevil', say: ['GOLD DEVIL JOINS THE FIGHT', 'Evil Shark betrayed him too'] },
  { if: [2, 'A'], stage: 4, fights: [1, 3], pick: true, ally: 'pirate', n: 2, say: ["GOLD DEVIL'S CREW JOINS IN", 'two pirates fight on your side'] },
  { if: [2, 'B'], stage: 3, fights: [1], guest: 'golddevil', say: ['GOLD DEVIL IS BACK', 'and he blames you'] },
  { if: [2, 'B'], stage: 3, fights: [3, 4], foe: 'castaway', n: 2 },
  { if: [2, 'B'], stage: 4, fights: [1, 4], foe: 'castaway', n: 2, note: ["GOLD DEVIL'S CREW WANTS REVENGE", 'castaway pirates are in the city'] },
  { if: [3, 'A'], stage: 4, fights: [3, 4], pick: true, ally: 'tinycrab', n: 3, say: ['THE CRABS REMEMBER', 'small again, and on your side'] },
  { if: [3, 'B'], stage: 3, fights: [5], foe: 'giantcrab', n: 2, say: ['THE CRYSTALS MAKE THEM HUGE', 'giant crabs!'] },
  { if: [3, 'B'], stage: 4, fights: [0, 1, 3, 4], foe: 'crystalbot', n: 1 },
  // stage 6, the Tide Engine: every outcome sends someone. (Its opening banners are STAGE6.changes.)
  { if: [0, 'A'], stage: 5, fights: [2], ally: 'tribomb', say: ['TRI BOMB SHOWS UP TO HELP', 'he brought his bombs'] },
  { if: [1, 'A'], stage: 5, fights: [3], ally: 'nick', say: ['NICK SHOWS UP TO HELP', 'he switches the robots off'] },
  { if: [1, 'B'], stage: 5, fights: [0, 3], foe: 'rogue', n: 1 },
  { if: [2, 'A'], stage: 5, fights: [0, 1], ally: 'pirate', n: 2, say: ["GOLD DEVIL'S CREW JOINS IN", 'two pirates fight on your side'] },
  { if: [2, 'A'], stage: 5, fights: [5], ally: 'golddevil', say: ['GOLD DEVIL JOINS THE FIGHT', 'he has a score to settle'] },
  { if: [2, 'B'], stage: 5, fights: [0, 1], foe: 'castaway', n: 2 },
  { if: [2, 'B'], stage: 5, fights: [1, 3], pick: true, guest: 'golddevil', say: ['GOLD DEVIL AMBUSHES YOU', 'he never forgave you'] },
  { if: [3, 'A'], stage: 5, fights: [4, 5], ally: 'tinycrab', n: 3, say: ['THE CRABS REMEMBER', 'small again, and on your side'] },
  { if: [3, 'B'], stage: 5, fights: [3, 4], foe: 'crystalbot', n: 1 },
  { if: [3, 'B'], stage: 5, fights: [4], foe: 'giantcrab', n: 1, say: ['THE ENGINE HAS GUARDS', 'a giant crab!'] },
];

// What the harder outcome (B) of each stage leaves in the heroes' hands, so that mercy is a real choice. One per stage;
// it works in every stage after the one it was won in. how: the banner when it is won; note: what it does;
// the effect itself is looked up by id in main.js (prize()).
export const TROPHIES = [
  { id: 'bombs', name: 'BOMB BAG', how: 'HE DROPPED HIS BOMB BAG', note: 'beaten enemies blow up' },
  { id: 'core', name: 'POWER CORE', how: "YOU TAKE NICK'S POWER CORE", note: 'the power bar fills 40% faster' },
  { id: 'gold', name: 'TREASURE', how: "YOU KEEP GOLD DEVIL'S TREASURE", note: 'an extra life every stage, and more food' },
  { id: 'shard', name: 'CRYSTAL SHARD', how: 'YOU POCKET A CRYSTAL SHARD', note: 'every hit lands 20% harder' },
  null,
];

// the closing card, by how many A outcomes were earned
export const ENDINGS = [[1, 'THE TIDE WINS'], [4, 'A CLOSE CALL'], [5, 'THE BEST ENDING']];

// The Rival: a regular enemy who knocks a hero out gets a name, remembers it and comes back.
export const RIVALS = {
  names: { biker: ['SKID', 'RUSTY', 'DIESEL', 'CHOPPER'], robot: ['BOLT', 'SPROCKET', 'CLANK', 'UNIT 7'], pirate: ['PEGLEG PAM', 'SALTY', 'ONE-EYE', 'BARNACLE'],
           crab: ['PINCHY', 'SNAPPER', 'SHELLY', 'CLAWDIA'], croc: ['CHOMP', 'GNASHER', 'SWAMPY'], shark: ['FINN', 'CHUM', 'GILL'] },
  titles: ['THE LUCKY', 'THE BOLD', 'THE LOUD', 'THE SNEAKY'],
  hero: { fish: 'FISH FRYER', necro: 'BONE BREAKER', train: 'TRAIN WRECKER', gundarax: 'DRAGON TAMER', motion: 'MOTION STOPPER', yann: 'MIND BENDER' },
};
