/* ---------- cr: a different reading of the two letters each time ---------- */
const CR_TAGS=['cadru cu răbdare','carriage return — Enter takes the frame','create, repeat','capture & record','clay & rig','cut & replace','camera ready','click & repeat','crafted reality','creativ și răbdător'];
function crTag(){const t=CR_TAGS[Math.floor(Math.random()*CR_TAGS.length)];$$('.crtag').forEach(e=>e.textContent=t)}
crTag();$('#projMenu').addEventListener('click',e=>{if(e.target.closest('[data-pm=about]'))crTag()},true);
