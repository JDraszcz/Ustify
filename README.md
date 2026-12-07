# Music App — Streaming musical style Spotify

Application mobile (React Native / Expo) de streaming musical :

- Interface sombre inspirée de Spotify : onglets **Accueil / Recherche / Bibliothèque**, mini-lecteur, barres de lecture.
- Écran **« En cours de lecture »** : la pochette de l'album occupe tout le fond, avec titre, artiste, barre de progression (position / durée) et contrôles (aléatoire, précédent, lecture/pause, suivant, répétition).
- Si un titre **n'est pas téléchargé**, il est lu **directement dans l'application via YouTube** (lecteur IFrame API intégré en WebView, lecture audio automatique, progression et contrôles synchronisés).
- Si le titre est **téléchargé**, il est lu localement via `expo-av`.

## Déployer immédiatement sur votre téléphone

### Option 1 — Version web (la plus rapide, aucun build)

```bash
npm install
npx expo start --web
```

Ouvrez ensuite `http://localhost:8081` **dans le navigateur de votre téléphone**, connecté au même Wi-Fi que votre ordinateur (ou utilisez l'URL avec l'IP affichée par Expo, ex. `http://192.168.1.x:8081`). La lecture YouTube fonctionne directement dans le navigateur.

Pour héberger la version web publiquement (Netlify, Vercel, GitHub Pages...) :

```bash
npm run export:web   # produit le dossier dist/
```

### Option 2 — APK Android installable (vraie application)

```bash
npm install
npm install -g eas-cli
eas login            # compte Expo (gratuit)
eas build --platform android --profile preview
```

Téléchargez l'APK proposé à la fin du build et installez-le sur votre téléphone Android (autoriser « sources inconnues » si demandé).

## Lancer en développement (Expo Go)

```bash
npm install
npx expo start
```

Puis scanner le QR code avec **Expo Go** (Android) ou ouvrir dans le simulateur iOS.

## Structure

```
App.js                          Navigation + providers
src/context/PlayerContext.js    État du lecteur (local / YouTube, file, shuffle, repeat)
src/components/YouTubePlayer.js Lecteur YouTube caché (WebView + IFrame API)
src/components/MiniPlayer.js    Mini-lecteur au-dessus de la barre d'onglets
src/components/TrackRow.js      Ligne de titre
src/screens/HomeScreen.js       Accueil
src/screens/SearchScreen.js     Recherche
src/screens/LibraryScreen.js    Bibliothèque (téléchargés vs streaming)
src/screens/NowPlayingScreen.js Écran de lecture plein écran (pochette en fond)
src/data/tracks.js              Catalogue de démo (avec IDs YouTube)
```

## Ajouter un titre YouTube

Dans `src/data/tracks.js`, renseigner `downloaded: false` et `youtubeId` (l'ID de la vidéo YouTube, ex. `GxldQ9eX2wo`).
