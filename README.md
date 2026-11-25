# Braxtonist

A 5-level, low-poly 3D beat 'em up built from the paper design notes. Runs in the browser, no build step.
All characters are **placeholder low-poly models** for now. The look is PS1-era: faceted jointed fighters, 480x270 rendering, vertex wobble, 15-bit dithering and baked-style coloured light pools.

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
| Jump    | Space or X (flyers: press again / hold to glide) | JUMP |
| Special | K or C (costs power) | SPCL |
| Super   | L or V (needs POWER MAX) | SUPER |
| Pause / mute | P / M          | II |

Testing shortcuts: `?level=3` starts on stage 3, `&char=0..5` picks the fighter, `&arena=5` jumps to the final boss of that stage.

## What's in

- **6 fighters:** The Fish, Necro, T-Train, Gundarax, Motion Man, Yarnekinesis, each with a special and a super.
- **5 stages:** Neon Retro City, Factory, Pirate Ship, Beach, Beachside City. Each has 4 enemy spawners, a mid boss and a final boss.
- **Breakables and dangers** per stage (falling fire, steam pipes, kraken tentacles, broken rails, tsunami, boat propellers, window lasers).
- **Finale:** the Flying Evil Shark Robot fires missiles after each of 5 waves, slams down, and Evil Shark climbs out to fight.

## Where things live

- `src/data.js` - characters, enemies, bosses, levels and story text. Start here to rename or rebalance.
- `src/models.js` - the placeholder box rig and animations. Swap `makeRig()` for real models later.
- `src/world.js` - level scenery, spawners and breakables.
- `src/main.js` - game loop, combat, AI, bosses, hazards and HUD.
- `vendor/` - three.js r170 (MIT).
