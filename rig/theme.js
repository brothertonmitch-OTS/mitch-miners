// Salvage Rig theme slot. The game reads window.RIG_THEME before it starts; leave it empty for the normal look.
// To reskin the game, put your changes here, or save them as rig/themes/<name>.js and open the game with
// ?theme=<name> (for example index.html?theme=demo). Everything you can change is explained in THEMING.md,
// and rig/themes/template.js lists every name and line of text the game has right now.
window.RIG_THEME = window.RIG_THEME || {};

(function () {
  var m = /[?&]theme=([a-z0-9-]+)/i.exec(location.search);
  if (m) document.write('<script src="rig/themes/' + m[1] + '.js"><\/script>');
})();
