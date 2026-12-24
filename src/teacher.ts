import type { Scenario } from './scenarios';

/** Séance type : le corrigé n'y figure pas, car les étudiants peuvent ouvrir cette page. */
export const SESSION: { id: string; min: number; aim: string; prior: string }[] = [
  { id: 'm1', min: 20, aim: 'Prédire la roche en profondeur à partir des affleurements et des pendages.', prior: 'Lire une carte géologique.' },
  { id: 'a2', min: 20, aim: 'Croiser des indices géophysiques et géochimiques avant de forer.', prior: 'Notions de magnétisme et de sulfures.' },
  { id: 'a3', min: 20, aim: 'Juger où une estimation est fiable, et où elle ne l’est pas.', prior: 'Aucun : le krigeage est expliqué dans le jeu.' },
  { id: 'a4', min: 30, aim: 'Choisir un plan sous incertitude et chiffrer la valeur d’une information.', prior: 'Aucun : la VAN est définie dans le glossaire.' },
];

export function teacherHtml(all: Scenario[], base = `${location.origin}${location.pathname}`): string {
  const rows = SESSION.map((s) => {
    const sc = all.find((x) => x.id === s.id)!;
    const url = `${base}?mission=${s.id}`;
    return `<tr><td>${s.min} min</td><td><b>${sc.title}</b><br><a href="${url}">${url}</a></td><td>${s.aim}</td><td>${s.prior}</td></tr>`;
  }).join('');
  return `<h2 class="title big">Préparer une séance</h2>
    <p class="hint">Jeu gratuit, dans le navigateur, sans compte ni installation. Rien n’est envoyé : la progression reste sur le poste de l’étudiant.</p>
    <div class="hpanel"><h3>Une séance de deux heures, du terrain à la mine</h3>
      <p>Compte 10 minutes d’accueil, les quatre activités, puis 20 minutes de mise en commun. Ces durées sont des estimations.</p>
      <div class="compare-scroll"><table class="plan-compare session"><thead><tr><th scope="col">Durée</th><th scope="col">Activité et lien</th><th scope="col">Objectif</th><th scope="col">Prérequis</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="hint">Version courte d’une heure : garde la première et la dernière activité. Étudiants en avance : atelier « Trier une latérite ». Échauffement de cinq minutes : <a href="${base}?carotte">Carotte flash</a>, dix roches à reconnaître.</p></div>
    <div class="hpanel"><h3>Récupérer le travail</h3>
      <p>En fin d’activité, le bouton « Mon bilan » produit un texte à copier dans un courriel : prédictions, décision, justification écrite avant le résultat et causes de l’écart.</p></div>
    <div class="hpanel"><h3>Mise en commun</h3>
      <p>Tous les étudiants jouent le même monde : à décisions identiques, résultats identiques. Fais comparer les plans et les justifications avant les gains. Une décision risquée peut bien finir, et une décision prudente rapporter moins.</p></div>
    <div class="hpanel"><h3>Limites à annoncer</h3>
      <p>Les coûts sont simplifiés, et ceux des usines de nickel sont très inférieurs aux investissements réels. Les levés sont plus nets que sur le terrain. La note compare chaque plan à une connaissance parfaite du gisement : elle paraît sévère, compare plutôt les VAN.</p></div>`;
}
