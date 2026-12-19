# PIEGES — Cohérence

## À retenir
(10 lignes max, les plus importantes en haut)
- [2026-12-19] Appli web à la RACINE du dépôt (GitHub Pages) ; l'APK l'embarque via `npm run www` (copie dans www/, non versionné) — Faire plutôt : toute nouvelle ressource web doit être ajoutée à tools/www.sh et à ASSETS de sw.js.
- [2026-12-19] Chaque version : incrémenter ensemble `window.APP_VERSION` (index.html), version.json, package.json et CACHE (sw.js) — sinon le bouton « Rechercher une mise à jour » ne voit rien.
- [2026-12-19] Mises à jour sans réinstaller : modif web = paquet `web-v<version>` (web.yml) appliqué par LiveUpdate ; ne relever « natif » dans version.json que si la partie Android change.
- [2026-12-19] Clé de signature partagée avec Trombi/Comptes (alias « chrisapps », SHA-256 CB:81:…), fournie par les secrets GitHub — Faire plutôt : ne jamais la changer (paquet déclaré à Google avec cette empreinte).
- [2026-12-19] Plugins natifs : KeepAwake (écran allumé, repli wakeLock), App, Share (sauvegarde, repli texte à copier), LiveUpdate — accès par Capacitor.registerPlugin.

## Pièges rencontrés
