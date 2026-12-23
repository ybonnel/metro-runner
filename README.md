# Dernier Métro

Un jeu de course 3D sans fin, dans l’esprit de Subway Surfers, avec un décor ferroviaire original à la lumière du soir. Changez de voie, évitez les trains et ramassez les pièces. La vitesse augmente au fil de la partie.

Le parcours traverse quatre décors, avec un changement tous les 392 mètres : Triage Est au coucher du soleil, le Tunnel Central, le Viaduc du Fleuve à l’heure bleue et la Gare Nocturne sous la pluie. L’indicateur de ligne affiche votre zone actuelle.

Choisissez **Classique** pour battre votre meilleur score, ou **No Coin** pour tenir le plus longtemps possible sans toucher une pièce. En No Coin, la première pièce met fin à la course, même avec un bouclier. Le chronomètre s’arrête en pause et votre meilleur temps est enregistré séparément.

## Commandes

| Action | Clavier | Écran tactile |
| --- | --- | --- |
| Changer de voie | ← / →, A / D (Q / D sur AZERTY) | Glisser à gauche / droite |
| Sauter | ↑, W (Z sur AZERTY) ou Espace | Glisser vers le haut |
| Glisser ou redescendre plus vite en plein saut | ↓ ou S | Glisser vers le bas |
| Mettre en pause | Échap ou P | Bouton Pause |

Sautez par-dessus les barrières basses, glissez sous les portiques et empruntez les rampes pour courir sur les toits. L’aimant attire les pièces, le bouclier absorbe un choc et les esquives de justesse augmentent le score. Le record est enregistré dans ce navigateur. Utilisez **Éco** si le jeu manque de fluidité sur votre appareil.

## Jouer en local

Prérequis : Node.js 20.19+ ou 22.12+ et un navigateur compatible WebGL 2.

```sh
npm ci
npm run dev
```

`npm test` vérifie les règles de jeu. `npm run build` produit le dossier `dist/` ; `npm run preview` permet de le tester avant publication.

## Publier gratuitement sur GitHub Pages

1. Créez un dépôt public GitHub et poussez les fichiers du projet sur la branche `main`.
2. Dans **Settings → Pages → Build and deployment**, choisissez **GitHub Actions** comme source.
3. Ouvrez l’onglet **Actions**, sélectionnez **Déployer sur GitHub Pages**, puis lancez **Run workflow** si le premier déploiement n’a pas démarré automatiquement. Les prochains envois sur `main` redéploient le jeu.
4. Récupérez l’adresse dans **Settings → Pages** (en général `https://<compte>.github.io/<dépôt>/`).

Le jeu fonctionne sans serveur applicatif ni CDN : Vite regroupe Three.js dans le build et le jeu génère ses textures et ses effets sonores dans le navigateur.
