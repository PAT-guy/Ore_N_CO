/** Signale qu'une version plus récente du jeu est en ligne et propose de recharger. */

const PERIOD_MS = 5 * 60_000;

/** Version annoncée par le service worker publié, ou null si elle est illisible. */
export function publishedVersion(source: string): string | null {
  return source.match(/orenco-v(\d+\.\d+)/)?.[1] ?? null;
}

/** Vrai si `online` est plus récente que `current`. V0.100 vient après V0.99. */
export function isNewer(online: string, current: string): boolean {
  const [a, b] = [online, current].map((v) => v.replace(/^V/i, '').split('.').map(Number));
  return a[0] !== b[0] ? a[0] > b[0] : a[1] > b[1];
}

function showBar(version: string, hint: () => string, reload: () => void) {
  document.getElementById('updateBar')?.remove();
  const bar = document.createElement('div');
  bar.id = 'updateBar';
  bar.setAttribute('role', 'status');
  const text = document.createElement('span');
  const title = document.createElement('b');
  title.textContent = `Nouvelle version V${version} en ligne.`;
  const note = document.createElement('span');
  note.textContent = hint();
  const button = document.createElement('button');
  button.className = 'primary';
  button.textContent = 'Recharger';
  // la partie a pu se terminer depuis l'affichage : on montre d'abord la consigne à jour
  button.onclick = () => {
    if (note.textContent === hint()) reload();
    else note.textContent = hint();
  };
  const close = document.createElement('button');
  close.textContent = 'Plus tard';
  close.onclick = () => bar.remove();
  text.append(title, ' ', note);
  bar.append(text, button, close);
  document.body.append(bar);
}

/** Vérifie au démarrage, toutes les cinq minutes et au retour sur l'onglet. `hint` dit ce que devient la partie. */
export function watchUpdates(current: string, hint: () => string, reload: () => void) {
  let shown = '';
  const check = async () => {
    if (document.hidden) return;
    try {
      const r = await fetch('./sw.js', { cache: 'no-store' });
      const online = r.ok ? publishedVersion(await r.text()) : null;
      if (!online || online === shown || !isNewer(online, current)) return;
      shown = online;
      showBar(online, hint, reload); // « Plus tard » vaut jusqu'à la version suivante
    } catch { /* hors ligne : on réessaiera */ }
  };
  void check();
  window.setInterval(check, PERIOD_MS);
  document.addEventListener('visibilitychange', check);
}
