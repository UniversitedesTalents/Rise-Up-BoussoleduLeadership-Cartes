export const awards = [
  {fr:'Leader Stratège', en:'Strategic Leader', first:0, count:5},
  {fr:'Leader Authentique', en:'Authentic Leader', first:5, count:5},
  {fr:'Leader d’Influence', en:'Influential Leader', first:10, count:4},
  {fr:'Leader Coach', en:'Coaching Leader', first:14, count:3},
  {fr:'Boussole du Leadership', en:'Leadership Compass', first:0, count:17}
];

export function earned(cards, index) {
  const award = awards[index];
  return Boolean(award) && Array.from({length:award.count}, (_, i) => award.first + i)
    .every(card => cards.includes(card));
}

export function certificateCopy(index, lang) {
  const award = awards[index][lang];
  const final = index === 4;
  if (lang === 'en') return {
    heading: final ? 'Rise Up — Leadership Compass' : award,
    label: final ? 'FINAL CERTIFICATE' : 'CERTIFICATE OF ACHIEVEMENT',
    intro:'Dear',
    body:final
      ? 'You have successfully completed all four leadership blocks and unlocked all 17 mission cards. Congratulations on completing the Rise Up journey. Take what you’ve learned back to your team and put it into practice.'
      : 'You unlocked every card in the ' + award + ' block and earned this certificate. Congratulations! Take a moment to recognise your progress and put it into practice with your team.'
  };
  return {
    heading:final ? 'Rise Up — Boussole du Leadership' : award,
    label:final ? 'CERTIFICAT FINAL' : 'CERTIFICAT DE RÉUSSITE',
    intro:'Cher·ère',
    body:final
      ? 'Tu as terminé avec succès les quatre blocs de leadership et débloqué les 17 cartes. Félicitations pour ce parcours Rise Up ! Tu peux être fier·ère du chemin parcouru et de ce que tu vas transmettre à ton équipe.'
      : 'Tu as débloqué toutes les cartes du bloc ' + award + ' et tu as obtenu ce certificat. Félicitations ! Prends un moment pour mesurer tes progrès, puis mets tes acquis en pratique avec ton équipe.'
  };
}
