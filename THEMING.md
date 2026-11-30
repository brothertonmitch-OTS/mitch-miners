# Reskinning Salvage Rig (themes)

A theme changes how the game **looks and reads**: names, descriptions, pictures, animations, colours and sounds. It never changes how the game plays.

All of a theme lives in **one file**. You never edit `rig/rig.js` to reskin.

## Quick start
1. Copy `rig/themes/template.js` to `rig/themes/<name>.js`, for example `rig/themes/space.js`.
   - The template lists every name and line of text the game has today.
2. Change what you want and delete the lines you don't change.
3. Open the game with `index.html?theme=<name>`, for example `index.html?theme=space`.
4. To make it the default for everyone, put the same contents in `rig/theme.js`.

`rig/themes/demo.js` is a small working example (`index.html?theme=demo`). It renames things, swaps words, recolours the world and draws one enemy and one part with code.

## What a theme file looks like
```js
window.RIG_THEME = {
  name: 'Space Salvage',
  words: { ore: 'stardust', hull: 'shield' },
  say: { 'BOSS DOWN': 'BOSS BUSTED!' },
  ui: { 'h1.logo': 'SPACE<br /><span>SALVAGE</span>', title: 'Space Salvage' },
  css: { all: { '--accent': '#7CF5C8' } },
  colors: { blueprint: { gold: '#7CF5C8' } },
  world: { blueprint: { ground: '#120F2E' } },
  enemies: { scrap_mite: { name: 'Void Puff', about: 'Fizzes and chews.', sprite: 'art/puff.png' } },
  parts: { cannon: { name: 'Blaster', card: 'Zaps the closest enemy.', evo: { name: 'Mega Blaster' } } },
  rigs: { prospector: { name: 'Scout Ship' } },
  sites: { quarry: { name: 'Asteroid Belt' } },
  sfx: { explode: 'sounds/boom.mp3' },
  sprites: { 'icon:shield': 'art/shield.png' }
};
```
Every section is optional.

## Names and text
Each thing has one entry, keyed by its id. The ids are listed in `rig/themes/template.js`.

| Section | Fields |
|---|---|
| `enemies` | `name`, `plural`, `hint` (the "(they shoot)" note in NEW banners), `about` (enemy guide line), `tip` (boss intro line) |
| `parts` | `name`, `short` (long description), `card` (one-line card text), `evo: { name, short, card }` (the evolved version) |
| `rigs` | `name`, `blurb`, `how` (unlock text) |
| `sites` | `name`, `twist`, `how`, plus colours (see below) |
| `events`, `drops` | `name`, `ico`, `txt` |
| `mods`, `perks`, `feats` | `name`, `ico`, `desc` |
| `contracts`, `kits`, `paints`, `medals`, `workshop`, `hazards`, `twists` | the same fields as in `rig/rig.js` |

**Word swaps.** `words` swaps whole words everywhere a player reads them: menus, cards, banners and canvas text. Case is kept, so ORE becomes STARDUST and Ore becomes Stardust. List plurals separately, for example `{ ore: 'gem', ores: 'gems' }`.

**Exact lines.** `say` swaps one exact line, for example a banner like `'BOSS DOWN'`.

**Fixed page text.** `ui` takes a CSS selector and the new HTML, for example the logo or the page title (`title`).
- It refuses to overwrite anything that holds game controls, so the menus keep working.

## Pictures
A picture can be a file path, for example `'art/mite.png'`. It can also be an **animated strip**: frames side by side, left to right, written as `{ src: 'art/mite-walk.png', frames: 6, fps: 10 }`.
- **Enemies:** `enemies.<id>.sprite`. Draw them facing **right**; the game mirrors them when they walk the other way.
  - Put the art in the middle of a square, with a little room around it.
- **Parts on the rig:** `parts.<id>.sprite`, plus `parts.<id>.evo.sprite` for the evolved look. Draw them pointing **up**.
- **Any built-in sprite:** `sprites: { '<sprite key>': picture }`. Keys look like `enemy:scrap_mite`, `icon:shield` or `tool:gear_turret`.
- `enemies.<id>.sprite` can also name another built-in sprite, for example `'shellback'`, to borrow its art.

Pictures load from the site folder, so put them in, for example, an `art/` folder next to `index.html`.

## Animations drawn with code
For full control, give a `draw` function instead of a picture. It runs every frame.

```js
enemies: {
  scrap_mite: {
    draw(ctx, e, info) {
      // centred on 0,0, about info.size wide, already facing the right way
      // info.t = time in seconds, info.flash = 1 when just hit, info.colors / info.world = palettes
      // e = the enemy (e.hp, e.maxHp, e.latched, e.elite, e.d.boss ...)
    }
  }
},
parts: {
  cannon: {
    draw(ctx, p, info) {
      // at the slot, pointing along +x. info.lvl = 1-3 (3 = evolved), info.recoil, info.firing, info.t
    }
  }
}
```
These also draw the part's card icon and the enemy's guide portrait.

## Colours
- **`css`:** menu colours, as CSS variables. The main ones are `--bg`, `--panel`, `--line`, `--soft`, `--accent`, `--danger` and `--good`.
- **`colors`:** colours drawn on the game canvas: `gold`, `danger`, `good`, `line`, `hull`, `shot` and the rest.
- **`world`:** the ground, rock and metal palette: `ground`, `ground2`, `groundL`, `rock`, `rockD`, `rockL`, `metal`, `metalL`, `crystal` and the rest.
- **`sites.<id>.blueprint` / `sites.<id>.ink`:** one site's own ground colours (the same keys as `world`).

Each of `css`, `colors` and `world` takes `all`, `blueprint` and/or `ink`. The game has two art styles (Blueprint and Ink & Grit), and a theme can colour them differently.

## Sounds
`sfx: { <sound name>: 'file.mp3' }` replaces a sound effect. It plays at the player's sound-effects volume.

Common names: `explode`, `barrel`, `hit`, `crit`, `click`, `buy`, `levelUp`, `gameOver`, `bossWarn`, `seismic`.

Music is generated in `rig/music.js` and isn't part of themes yet.

## What a theme can't do (yet)
- **New behaviour:** a brand-new enemy, part or mechanic still needs code in `rig/rig.js`. A theme can rename and redraw the existing ones as anything you like.
- **Some built-in visuals are still drawn in code:** the rig's hull, bullets, explosions and terrain details. Their colours follow `world` and `colors`.
- **The installed app** (`manifest.webmanifest`) keeps its own name and icons.

## For developers
- **Code:** the "Theme layer" section of `rig/rig.js` (`applyTheme`).
  - It runs once at start-up, after every content table exists. It merges the theme into those tables (PARTS, EVO, ENEMIES, GUIDE, NICE, RIGS, SITES, MODS, PERKS, …) by id.
- **Hooks:** the drawing code checks `DRAW.enemy[type]`, `DRAW.part[type]` and `THEME_IMG[spriteKey]`.
- **Template:** `RIG.themeTemplate()` in the browser console prints a fresh `template.js`.
