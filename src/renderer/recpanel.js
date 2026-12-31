// Panel opsi rekam tab: sakelar langsung tersimpan, Enter mulai merekam, Esc menutup.
const $ = (id) => document.getElementById(id);
const api = window.recPanel;
const KEYS = ['recordTabSound', 'recordMic'];

api.onState((s) => {
  for (const k of KEYS) $(k).setAttribute('aria-checked', String(s[k]));
  api.send('rp:size', $('panel').offsetHeight);
  if (document.activeElement === document.body) $('start').focus({ focusVisible: false }); // Enter langsung mulai
});
for (const k of KEYS) $(k).onclick = () => api.send('rp:set', k, $(k).getAttribute('aria-checked') !== 'true');
$('start').onclick = () => api.send('rp:start');
addEventListener('keydown', (e) => { if (e.key === 'Escape') api.send('rp:close'); });
