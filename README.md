# The Fish Fight

The game was first called Braxtonist. The project folder, the web address, the Android package id and the save data still use that name, so old links, installed copies and saved progress keep working.

A 6-level, low-poly 3D beat 'em up built from the paper design notes, with 20 heroes, a branching story, coins and a pet shop. Runs in the browser, no build step.
The look is polished PS1-to-PS2: 640x360 with sharp pixels, painted textures, dark outlines, character-shaped shadows, a soft glow on neon and lasers, and blended animation. All six heroes and all five stages (Neon Retro City, The Factory, the Pirate Ship, The Beach and Beachside City, with their enemies and bosses) are finished to the full standard, and so are the Flying Evil Shark Robot and the finale. The HUD, title screen, character select and story cards are done too; a play-through on a phone is the last step.

## Play

Any static file server works (ES modules don't load from `file://`):

```
npm start        # or: python3 -m http.server 8000
```

Then open http://localhost:8000.

| Action  | Keyboard            | Touch |
| ------- | ------------------- | ----- |
| Move    | WASD / arrows       | drag on the left side |
| Attack  | J or Z (tap for a 3-hit combo) | HIT |
| Heavy attack | Hold attack through a hit | Hold HIT |
| Running attack | Attack after running for half a second | Run, then HIT |
| Jump attack | Attack in the air | JUMP, then HIT |
| Jump    | Space or X (flyers: press again / hold to glide) | JUMP |
| Special | K or C (costs power) | SPCL |
| Super   | L or V (needs POWER MAX) | SUPER |
| Pause / mute | P / M          | II |

Testing shortcuts: `?level=3` starts on stage 3, `&char=0..16` picks the fighter, `&arena=5` jumps to the final boss of that stage. `?select` opens character select and `?card=robbery` previews one story card (the names are in the `CARDS` table in `src/main.js`).

## Enemy attacks

Every regular enemy has two extra attacks on top of its basic one (bikers swing a chain and shoulder-tackle, laser bikers fire a three-shot burst and roll away when crowded; robots fire a rocket fist and self-destruct at low health, blaster robots fire a three-way spread and a charged shot; pirates lunge and roll a lit bomb you can bat back, gunners fire a point-blank blunderbuss and lob powder kegs; crabs grab and hold the hero until a button is mashed, and burrow to pop up underneath, bubble crabs float the hero up in a big bubble that can be popped first, and fire a water jet along their lane; croc bots spin a tail sweep and leap to bite, shark bots throw a fin that comes back and drag a laser across the street). The extras are listed per enemy as `extra` in `src/data.js` with the arena where each first appears. At most two regular enemies attack at once (one during a boss fight). `G.forceExtra = 'chain'` in the browser console makes every enemy that has that attack use it, for testing.

## Boss anger

At half health a boss gets angry: the fight freezes for three seconds, the camera pushes in while the boss plays its own moment, the screen flashes, the boss bar turns purple, and the boss comes back faster with one new move. Every boss has one:

| Boss | Anger moment | New move |
| --- | --- | --- |
| Robot Gorilla | beats its chest, eyes red, steam | leap slam with a shockwave each way that has to be jumped |
| Tri Bomb | reloads, fuses catch | a carpet of bombs across the street with gaps |
| Proberman | two more probes rise and circle it | three rings of beams that close in |
| Nick | hits the alarm, loses the helmet, factory goes red | fire dropped in a line along the hero's lane, twice |
| The Noodle | slurps a bowl and swells up | a lasso down the lane that reels the hero in for a hit |
| Gold Devil | whistles for the kraken | two tentacles slam the deck together |
| Deep Sea | lamp turns red, water floods in | a whirlpool that drags the hero in, then blows |
| Evil Shark (beach) | jets flare gold, lifts off | three bombing passes in a row |
| The Croc Bot | cannon overheats, body glows | two full turns with the flamethrower running |
| Evil Shark (finale) | signals the wrecked robot, its eye relights | the wreck fires a few last missiles |
 A boss opts in with an `anger` entry in `src/data.js`; its moment is in `ANGER` in `src/main.js`. `G.test.anger()` in the console drops the current boss to just under half health.

## iPhone and home-screen web app

There is no iPhone app file: iPhones only install apps signed through Apple. Instead the web version installs to a phone's home screen. Put the project at a public web address (for example GitHub Pages serving this folder), open it in Safari, tap Share, then "Add to Home Screen". It gets the Braxtonist icon, opens full screen, and works offline after the first visit.

- `manifest.webmanifest` and the tags at the top of `index.html` give it its name, icon and full-screen mode.
- `sw.js` keeps a copy of every file in the browser. It lists the files by name, so add any new file in `src/` to that list.
- `icons/` holds the home-screen icons; `fonts/` holds the title font so nothing is fetched from elsewhere.

## One file for computers

Opening `index.html` straight from a folder does not work: browsers refuse to load the game's script files from disk. `tools/single-file.sh` packs everything into one `TheFishFight.html` that does open from disk with a double-click, with no web server and no connection. It needs esbuild (`npm install esbuild`). The file is not kept in git.

## Android app

`android/` holds a small wrapper that shows the game full screen in landscape, with every file packed inside so it runs with no connection. Build it with a JDK and the Android SDK (build-tools and a platform):

```
ANDROID_SDK=/path/to/android-sdk android/build.sh
```

That writes `TheFishFight.apk` in the project folder, leaving out the home-screen install tags. The first run creates a signing key at `android/braxtonist.keystore`; neither file is kept in git. An APK signed with a different key will not install over an older copy, so the old one has to be uninstalled first.

## Music, saving and difficulty

- **Sound effects:** `src/sfx.js`. Each enemy weapon has its own sound, metal enemies ring when hit, and each hero has a sound for their special (`sp_` + hero id) and super (`su_` + hero id).
- **Music:** `src/music.js` plays chiptune tracks made live in the browser, with no audio files: one per stage, plus title, cutscene and boss themes, and short jingles for a clear and for game over. Each track is written as data (chords, a bass pattern, drums and one-bar motifs for the tune). The boss theme speeds up when a boss gets angry.
- **Saving:** which stages have been beaten, the best rank on each, the chosen difficulty, the sound setting and which tips have been shown are kept in the browser's local storage under `braxtonist-save-1`. Clearing that key resets everything. `?unlock` in the address opens every stage for one visit.
- **Two players:** on the hero screen press K (or click the button) to switch to 2 players; each then picks a hero. In a fight player 1 uses WASD with F hit, G jump, R special, T super, and player 2 uses the arrows with K hit, L jump, I special, O super. With two controllers each player takes one; with one, it belongs to player 2. The power bar and spare lives are shared. A player with no lives left sits out and returns at half health when the arena is cleared; the game is over when both are down. The camera follows the middle of the pair and neither can leave the screen. Enemy numbers are the same as in a solo game.
- **Versus (three steps in, not finished):** VERSUS on the hero screen (or T) turns it on; both players then pick a hero and fight each other on a rooftop ring at night, with the same keys as a two-player game. Two glass platforms float one jump above the roof: jump up through them from below, hold down and press jump to drop back through, or walk off the edge. Every hero keeps all of their normal moves, there are no pets, and each player has their own power bar. A match is the best of three rounds (`VS_WINS`) of 99 seconds each (`VS_TIME`): a round is won by a knockout, or when time runs out by whoever has more of their health left; a double knockout or equal health means the round is fought again. Nobody can move or be hurt before FIGHT! or after the round is settled, power bars carry over from round to round, and everything left on the roof is cleared between rounds (`vsRound`). The clock and the rounds won sit between the two health bars. The winner's screen offers REMATCH, CHANGE HEROES and QUIT TO TITLE. The fight has its own rules (the `VS` table near the top of `src/main.js`; the story is untouched): hits between heroes do two fifths of their damage; no unbroken string of hits takes more than a third of a health bar, and the hit that reaches that throws the victim clear and nothing lands until they are back up; no hit stuns for longer than 0.4 seconds and nobody is held out of control for more than 1.8; a floored hero is up in 0.4 seconds and cannot be touched for 0.9; the super meter fills at three fifths of its story speed; and half the gap in health and strength between a big hero and a small one is closed. The numbers were set by having two simple bots fight 80 matches across all 20 heroes before and after. There is no computer opponent or online versus yet. How it works (the "versus" section near the top of `src/main.js`): every piece of hero code runs from its owner's point of view. `G.side` says whose code is running, so a fighter's `team` reads as `player` for that side and `enemy` for the other, and `G.lift` is the height of the floor that code stands on, so a fighter's `y` is measured from their own floor; shots, strikes, waves and timed effects remember both (`stamp` and `enter`). That is why no hero move had to be rewritten. The arena is `src/ring.js`. `?versus&char=0&char2=7` starts a fight directly, for testing.
- **Online play (two devices):** PLAY ONLINE on the hero screen. One player taps HOST A GAME and gets a four-letter room code; the friend taps JOIN A GAME on their own device and types it. The friend is player 2 and picks their own hero; the host chooses the pet, stage and difficulty. How it works (`src/net.js`): the host's device runs the whole game, the same as two players on one keyboard, and sends the friend a live picture and sound of it plus every change to what is written on screen; the friend's device shows that and sends back its button presses. So the friend sees the game a moment late, as a video, and any hero, stage or menu added later works online with no extra code. Progress, coins and unlocks are saved on the host's device only. Either player can pause. If the friend drops out, the host's game carries on and the room stays open, so the same code gets them back in, even in the middle of a fight. The devices find each other through the free public PeerJS pairing service (`0.peerjs.com`), and where a direct connection is not possible the picture is passed along by PeerJS's relay; no account is needed, and what that service is sent is the room code and the network details the two devices need to reach each other. It needs an internet connection on both devices and works in the Android app and from a web address, not in the single-file version. `&peer=host:port` in the address uses a PeerJS server of your own instead (the `peer` package from npm), which is how it is tested.
- **Pets:** after picking a hero you pick a pet, a small buddy that follows the hero through the stage. There are ten. Freckles the cat (picture `pets/cat.jpg`, id `cat`) lends a buff you choose: an extra life, speed, damage, toughness, faster power, or slow healing. Every other pet has a move it does whenever the hero uses their super: Chip grows into a giant wolf, Koda and Kaiser bite from a head and at the ankles, Marley swells up to half the stage, Magic, Jim and Neo race across the screen, Koda, Roxy and Jade make sound waves, jade spikes and a rope whirl, Sadie teleports, Valcore turns into a dragon and sends a wave of fire, Ozzie ricochets between enemies, and Milo heals the hero. In co-op the pet is shared and either player's super sets it off. Names and descriptions are in `PETS` in `src/data.js`; the models, the following and the moves are in `src/pets.js` under the same ids (`LOOK` for colours, `TEAM` for who is in each team, `MOVES` for what they do). `G.test.petFire()` sets the move off for testing.
- **Luck and rare events:** every time a stage starts, a luck number from 1 to 100 is rolled and shown at the bottom left. Most numbers do nothing; some make one rare thing happen in that stage: a golden enemy (1-8: tough, worth ten times the points, drops gold and food), big head day (9-14), a lost enemy from another stage (15-24), a huge shadow flying over (25-30, stages 1-4), the rainbow Barbosa fish (31-36: catch it for a full power bar), a napping pet near the start (37-44: wake it for snacks), a feast (45-52: every crate drops food), and lucky sevens (77: double score). Each one is announced the first moment it is seen, remembered in the save data (`rare`), and counted on the stage screen. The table is `RARE` in `src/main.js`, with `rollLuck` and `updateRare` beside it. `&luck=40` in the address forces a number for testing.
- **Unlock code:** the Settings screen has a CODE box at the bottom. Typing `BRAXTON` (capitals do not matter) opens every stage, every hero and every pet, and keeps them open in the save data. The codes are the `CODES` table in `src/main.js`; Reset Progress locks everything again.
- **Branching story and the Rival:** part of the game (adding `?classic` to the address switches the story, stage 6, the extra heroes, coins and the pet shop off, which is only there for testing). Each stage has two outcomes, earned by how it is played: stop Tri Bomb before he reaches his bike or let him ride off; leave Nick alone once he gives up or hit him again; go back for Gold Devil before the ship blows or jump clear; smash all three crystal piles on the beach or leave one; hit Evil Shark beside the storm drain or let him dive. The outcome is named on the stage clear screen, changes a later stage a little (wave sizes, an extra enemy, two pirate helpers, the finale), and is kept in the save data (`route`). After stage 5 the ending is one picture per stage plus a closing card, 32 combinations in all, counted on the stage screen (`ends`). The Rival is one regular enemy at a time who knocked a hero out: it gets a name, runs off, comes back in a later stage tougher, escapes scarred the first time it is beaten, is gone for good the second time, and is promoted if it wins again (`rival` in the save data). The words are `ROUTES`, `ENDINGS` and `RIVALS` in `src/data.js`; the code is the "branching story" section of `src/main.js`. `&route=AB-BA` in the address sets the outcomes so far for testing. Outcomes also decide who turns up in later stages (`ARRIVALS` in `src/data.js`): a boss treated well comes back as a helper with a green ring for a while (`STORY_ALLIES`: Tri Bomb, Nick, Gold Devil, two pirates, three small crabs), a boss treated badly comes back as a worn-out extra enemy, and the bad outcomes add enemies that exist nowhere else (`STORY_FOES`: Alarm Bot, Rogue Robot, Castaway Pirate, Giant Crab, Crystal Croc), each an ordinary enemy with its own colour, numbers and a coloured ring. So that mercy is a real choice, the harder outcome of stages 1 to 4 leaves a trophy (`TROPHIES`) that works in every later stage: Bomb Bag (beaten enemies blow up), Power Core (power bar fills 40% faster), Treasure (an extra life every stage, more food) and Crystal Shard (20% more damage). Held trophies are listed beside the pet on the stage screen. There is also a sixth stage, The Tide Engine (`STAGE6` and `STAGE6_BOSSES` in `src/data.js`, scenery in `src/sewer.js`): sewer tunnels, a pump room with The Engine Guard, a crystal hall, and the engine hall where Evil Shark waits; the stage-5 ending leads into it. Stage 6 is put together from the five outcomes, so there are 32 versions of it (an outcome that was never decided counts as B). Tri Bomb: caught, he helps against The Engine Guard; escaped, he is the mid boss himself, throwing one huge bomb every few seconds (`bigbomb` in `STAGE6_BOSSES`). Nick: spared, he shuts the valves and switches robots off in one fight; otherwise water surges roll down the tunnels all stage (the `surge` hazard) and Rogue Robots join in. Gold Devil: rescued, his pirates and then he himself fight on your side; left behind, Castaway Pirates fill the tunnels and he ambushes you. The crystals: smashed, the engine runs at half strength, small crabs help and the last fight is easier; taken, Crystal Crocs and a Giant Crab guard it and the last fight is harder. Evil Shark: dived, he is the last boss in his final form; caught, there is no boss and the last fight is a race against a countdown to smash the three power crystals in front of the engine's cores (`startRace` in `src/main.js`; each time the clock runs out the hall floods and it starts again, shorter). The opening banners are `STAGE6.changes`, who turns up is the `stage: 5` rows of `ARRIVALS`, and the numbers are `STAGE6.race` and `STAGE6.bossHp`. The stage ends on a picture of the saved city with everyone who was spared standing in it (`tideCards`). A secret path is half-built: on Hard, with only Nick spared (outcomes B A B B) and the last life lost in the stage-5 final fight, four scenes play instead of GAME OVER (the underwater prison, Nick opening the cell, the flooded city, "a whole year"), ending on TO BE CONTINUED; the secret stage itself is not made. `?story&secret` plays those scenes directly.
- **Fourteen more heroes, coins and the pet shop:** there are 20 heroes. The fourteen new ones (`NEW_HEROES` in `src/data.js`) are BTO, Talenti, Obsidheiden, GrowthMite, Flexar, Hotscope, Shaq Light, Trix Perfectionist, Power Punch, Bubble Boy, Unova, Ninja Fast, Mood Man and Morpher, each with their own combo, heavy, dash, air move, special and super, all in `src/heroes.js`. The last three were built from a friend's own figures: Ninja Fast is the fastest hero in the game, Mood Man heals a little when his happy kick or his dance lands, and Morpher turns parts of himself into animals (and, for his super, all of himself into a beast). Shaq Light opens Ninja Fast, Trix Perfectionist opens Mood Man and GrowthMite opens Morpher. They start locked and show as dark shapes on the hero screen. Beating stage 6 with a hero unlocks the hero whose `by` names them: The Fish opens Bubble Boy, Necro opens Unova, T-Train opens BTO, Gundarax opens Hotscope, Motion Man opens Talenti, Yannekinesis opens Shaq Light; then Bubble Boy opens Obsidheiden, Unova opens Trix Perfectionist, BTO opens GrowthMite, Hotscope opens Flexar and Talenti opens Power Punch. In a two-player game both heroes count. Unlocked heroes are `heroes` in the save data. Gold pickups are also coins: each piece is worth 5 (`COIN` in `src/main.js`), enemies sometimes drop one, and clearing a stage adds 5 to 20 by rank. The pet screen becomes the Pet Shop: Freckles is free, the others cost 20 to 80 coins (`PET_PRICES` in `src/data.js`), and a pet that was already picked before the shop existed stays owned (`coins` and `pets` in the save data). `&unlock` in the address opens every stage, hero and pet for that visit, for testing; the `BRAXTON` code in Settings does the same and keeps it.
- **Stage and difficulty:** after picking a hero you choose a stage (beaten stages and the next one are open) and Easy, Normal or Hard. The numbers behind each are in `DIFF` in `src/main.js`.
- **Hard has its own attacks:** Easy and Normal differ only in numbers; Hard plays differently. Enemies use every extra attack from the first fight, and each enemy has one more that Easy and Normal never see: Biker fire bottle, Laser Biker ricochet shot, Robot magnet pull, Blaster Robot mortar, Pirate whirlwind, Pirate Gunner chain shot, Crab shell spin, Bubble Crab bubble wall, Croc Bot death roll, Shark Bot road dive. These are the entries marked `'hard'` in each enemy's `extra` list in `src/data.js`; their tips are `HARD_HINTS` in `src/main.js`.
- **Furious bosses (Hard only):** a boss that is already angry goes furious at a quarter health (`goFurious` in `src/main.js`) and from then on uses a harder form of its anger move, each marked with a `furious` comment in `updateMove`: three leaps in a row, a second row of bombs, a fourth beam and a repeat ring, four lines of fire, a second lasso, four kraken arms, a ring of spouts round the whirlpool, double bomb loads, a flame spin that walks after you, and seven last missiles.
- **How to play:** shown once before the first game, and from the pause menu. It shows touch controls on a phone and keys on a computer.
- **Tips:** the first time each enemy attack is used, a one-line tip appears at the bottom of the screen (`HINTS` in `src/main.js`).
- **Pause menu:** resume, restart stage, how to play, settings, quit to title.
- **Settings:** music and sound-effect volume, screen shake, flashes, graphics (Low skips the glow, the character-shaped shadows and half the particles), touch button size, and touch buttons on the left for left-handed play. Reached from the pause menu and the stage screen. `OPTS` in `src/main.js`.
- **Controller:** X hit, A jump, B special, Y super, Start pause, D-pad or left stick to move; in menus A confirms and B goes back.
- **Game over:** the camera closes in on the fallen hero; the menu offers try again, try again one difficulty lower, or quit to title.
- **Hit counter:** counts hits in a row and shows the best run on the clear screen. The stage screen shows the best score and time for each stage and difficulty, and has a Reset Progress button.

## Screens

- **Title:** the logo over a slow flight down Neon Retro City.
- **Character select:** the six heroes on lit pedestals. The chosen one steps down and runs through their moves; a side panel shows stats and move names.
- **Story cards:** each story beat is a posed scene set in the stage it belongs to, with the words on a strip underneath.
- **Cutscenes:** a story card can instead be a short animated scene with several camera shots (`shots`, `dur` and `act` on its entry in `CARDS`), with captions timed to the action. There are nine: the robbery, the USB and the map, Nick giving up, boarding the ship, the ship exploding (which runs straight into washing up on the beach), Evil Shark flying off to the city, a flashback to the lab accident that made Evil Shark (`origin`), the sewer escape, and the credits. In a card's `cast` list, `'hero'` is the fighter being played and `'fish'` is always The Fish. Any button skips a scene. Three stage intros (the factory, the crabs, the croc bots) are still posed stills.
- **HUD:** metal-framed bars with the hero's portrait, flames on the power bar at POWER MAX, a boss bar with the boss's portrait, a small bar over a regular enemy when it is hit, the stage name sliding in, and a clear screen with score, time, hits taken and a rank.
- **Touch:** round buttons with icons for hit, jump, special and super.

## What's in

- **Hero balance:** the first 17 heroes were tuned against each other so that none is far ahead or behind; the three newest (Ninja Fast, Mood Man, Morpher) were set next to them by comparing a few heroes move by move, not with the full tuning run. Each hero's health, speed, strength and reach are in `src/data.js`; the damage of each attack is in `COMBOS`, `MOVES`, `SPECIAL` and `SUPER` (`src/main.js` for the first six heroes, `src/heroes.js` for the other fourteen). The aim: a hero clears a small crowd in about 8 to 12 seconds and a boss of 340 health in about 22 to 30, and a super does roughly 60 to 200 to a boss and 200 to 450 across a crowd. Some supers hit a boss for less than a regular enemy (Gundarax, Talenti), GrowthMite's Shrink Away only removes an enemy who is at half health or less, The Fish's Tidal Wave rolls out both ways, and Yannekinesis's shield hurts anyone standing next to it. These numbers came from a script playing each hero, not from people playing, so treat them as a starting point.
- **20 fighters:** The Fish, Necro, T-Train, Gundarax, Motion Man and Yannekinesis from the start, and fourteen more to unlock (BTO, Talenti, Obsidheiden, GrowthMite, Flexar, Hotscope, Shaq Light, Trix Perfectionist, Power Punch, Bubble Boy, Unova, Ninja Fast, Mood Man, Morpher), each with a special and a super.
- **6 stages:** Neon Retro City, Factory, Pirate Ship, Beach, Beachside City, The Tide Engine. Each has 4 enemy spawners, a mid boss and a final boss.
- **Breakables and dangers** per stage (falling fire, steam pipes, kraken tentacles, broken rails, tsunami, boat propellers, window lasers).
- **Finale:** the Flying Evil Shark Robot hovers over the plaza and sends down 5 waves of bots (shown as 5 segments on its bar), with a missile barrage after each: aimed shots from its mouth, or a pattern across the plaza from its wing pods. Then it slams down, the cockpit lifts and Evil Shark jumps out to fight. Once beaten, Evil Shark climbs back in and flies off, the robot goes down in the sea, and Evil Shark bails out and escapes down the storm drain.

## Where things live

- `src/data.js` - characters, enemies, bosses, levels and story text. Start here to rename or rebalance.
- `src/heroes.js` - the fourteen unlockable heroes: every move of theirs, and what each one's body does while a move is running.
- `src/models.js` - character models, painted texture atlases, outlines and the blended animation system.
- `src/world.js` - level scenery, spawners and breakables for stages 2 to 4.
- `src/city.js` - Neon Retro City: storefronts, neon, vans, bikes and detailed props.
- `src/factory.js` - The Factory: furnaces, conveyor, welding arms, robot dispensers and Nick's control room.
- `src/ship.js` - Pirate Ship: sunset sea, the kraken in the background, masts, deck hatches and the captain's cabin.
- `src/beach.js` - The Beach: surf and tide, palms, boats, the burning wreck offshore, crab burrows and the rocky point.
- `src/ui.js` - the painted title logo and the portraits rendered from each character's head.
- `src/music.js` - the music: tracks written as data and a small sequencer that plays them.
- `src/pets.js` - the pets: their models, how they follow the hero, and their moves.
- `src/ring.js` - the versus arena: a rooftop ring at night with two floating platforms.
- `src/robot.js` - the Flying Evil Shark Robot: hull, jaw, cockpits, fins, missile pods, searchlight.
- `src/seafront.js` - Beachside City: seafront shops, the afternoon-to-night light change, manholes, window snipers and the plaza.
- `src/sewer.js` - The Tide Engine (stage 6): sewer tunnels, pump room, crystal hall and the engine itself.
- `src/kit.js` - shared stage helpers (textures, ground planes, lights).
- `src/main.js` - game loop, combat, AI, bosses, hazards and HUD.
- `src/net.js` - online play: hosting and joining a room, sending the picture, sound and on-screen text to the friend's device, and receiving their buttons.
- `src/input.js` - keyboard, touch and controller input for one or two players.
- `vendor/` - three.js r170 (MIT) and PeerJS 1.5.5 (MIT), which online play uses to connect two devices.
