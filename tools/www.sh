#!/bin/sh
# Copie l'appli web (racine du dépôt, publiée par GitHub Pages) dans www/ pour l'APK et le paquet de mise à jour
set -e
rm -rf www && mkdir www
cp index.html maj.js capacitor.js version.json manifest.webmanifest sw.js icon-192.png icon-512.png icon-512-maskable.png www/
