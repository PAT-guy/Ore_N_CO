/** Niveau de jeu : Découverte (lycée, grand public) ou Étudiant (L2-L3). Choisi sur l'accueil, gardé entre les sessions. */
export type Level = 'decouverte' | 'etudiant' | 'expert';
const KEY = 'orenco-level';

export function getLevel(): Level {
  try { const stored = localStorage.getItem(KEY); return stored === 'decouverte' || stored === 'expert' ? stored : 'etudiant'; } catch { return 'etudiant'; }
}

export function setLevel(l: Level) {
  try { localStorage.setItem(KEY, l); } catch { /* stockage indisponible */ }
  applyLevel();
}

/** Pose la classe CSS qui masque les éléments réservés au niveau Étudiant (.adv). */
export function applyLevel() {
  document.body.classList.toggle('lvl-decouverte', getLevel() === 'decouverte');
}

export const LEVEL_INFO: Record<Level, { name: string; text: string }> = {
  decouverte: { name: 'Découverte', text: 'Lycée et grand public : interface allégée, réglages de mine automatiques, budget confortable.' },
  etudiant: { name: 'Exploitant', text: 'Gestion des réglages, des camions, du marché et de la production.' },
  expert: { name: 'Expert', text: 'Gestion complète et entretien périodique de la flotte en exploitation.' },
};
