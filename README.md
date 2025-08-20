# Sagec Plan Élec — V3 UX+ (Fix)

## Correctifs inclus
- **Robustesse PDF** : si PDF.js n’est pas présent dans `/libs/pdfjs/`, l’app n’explose pas et te prévient proprement.
- **Guidage** : carte “Bienvenue” par‑dessus la zone de travail pour expliquer les outils.
- **Fluidité** : rendu via `requestAnimationFrame`, throttling du resize.
- **UI** : barre d’outils verticale + palette; nouveaux éléments avec icône + nom (prise étanche, robinet, SL, SS, micro‑ondes, four, frigo).

## Pour activer le PDF sur Vercel
Ajoute les 2 fichiers officiels de PDF.js dans `/libs/pdfjs/` :
- `libs/pdfjs/pdf.min.js`
- `libs/pdfjs/pdf.worker.min.js`

Sans eux, l’import PDF est désactivé, mais l’app reste fonctionnelle pour PNG/JPG.
