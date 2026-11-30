// Demo theme: a quick "space salvage" reskin that shows each kind of change a theme can make.
// Open the game with index.html?theme=demo to see it. Nothing here changes how the game plays.
window.RIG_THEME = {
  name: 'Space Salvage (demo)',

  // whole words swapped everywhere players read them (case is kept: ORE -> GEMS, Ore -> Gems)
  words: { ore: 'stardust', overdrive: 'hyperdrive', hull: 'shield', scrap: 'credits' },
  // exact lines swapped
  say: { 'BOSS DOWN': 'BOSS BUSTED!', 'PERFECT': 'STELLAR' },

  // fixed page text, by CSS selector
  ui: { 'h1.logo': 'SPACE<br /><span>SALVAGE</span>', '.kicker:has(+ h1.logo)': 'A DEMO THEME', title: 'Space Salvage' },

  // menu colours (CSS variables), the canvas UI palette (colors) and the world palette (world)
  css: { all: { '--accent': '#7CF5C8' } },
  colors: { blueprint: { gold: '#7CF5C8' } },
  world: { blueprint: { ground: '#120F2E', ground2: '#0D0B24', groundL: '#1C1844' } },

  // one entry per thing: name, text, and how it looks
  enemies: {
    scrap_mite: {
      name: 'Void Puff', plural: 'Void Puffs', about: 'A fizzing ball of void. Chews the shield.',
      // drawn by code instead of a picture: centred on 0,0, about `size` wide, already facing the right way
      draw: function (ctx, e, info) {
        var r = info.size * 0.32;
        var wob = Math.sin(info.t * 9 + (e.id || 0)) * 0.08;
        ctx.save();
        ctx.scale(1 + wob, 1 - wob);
        ctx.fillStyle = info.flash ? '#FFFFFF' : '#B46CFF';
        ctx.strokeStyle = '#1B0B33'; ctx.lineWidth = 3;
        ctx.beginPath();
        for (var k = 0; k < 12; k++) { var a = (k / 12) * Math.PI * 2; var rr = r * (k % 2 ? 0.85 : 1.08); ctx[k ? 'lineTo' : 'moveTo'](Math.cos(a) * rr, Math.sin(a) * rr); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath(); ctx.arc(-r * 0.3, -r * 0.1, r * 0.22, 0, 7); ctx.arc(r * 0.3, -r * 0.1, r * 0.22, 0, 7); ctx.fill();
        ctx.fillStyle = '#1B0B33';
        ctx.beginPath(); ctx.arc(-r * 0.26, -r * 0.08, r * 0.1, 0, 7); ctx.arc(r * 0.34, -r * 0.08, r * 0.1, 0, 7); ctx.fill();
        ctx.restore();
      }
    },
    boss_excavator: { name: 'Moon Grinder', tip: 'Grinds the shield. Tap the ship to push it off!' }
  },
  parts: {
    cannon: {
      name: 'Blaster', card: 'Zaps the closest enemy.',
      evo: { name: 'Mega Blaster', card: 'A non-stop stream of zaps.' },
      // parts are drawn pointing along +x from their slot; info.recoil is negative right after a shot
      draw: function (ctx, p, info) {
        ctx.fillStyle = info.lvl >= 3 ? '#7CF5C8' : '#5B6BFF';
        ctx.strokeStyle = '#EAF2FF'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 0, 9, 0, 7); ctx.fill(); ctx.stroke();
        ctx.fillRect(4 + info.recoil, -3, 20, 6); ctx.strokeRect(4 + info.recoil, -3, 20, 6);
        if (info.firing) { ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(27 + info.recoil, 0, 4, 0, 7); ctx.fill(); }
      }
    }
  },
  rigs: { prospector: { name: 'Scout Ship', blurb: 'The all-rounder. Mix lots of different parts.' } },
  sites: { quarry: { name: 'Asteroid Belt', twist: 'The classic run. No surprises.' } }
};
