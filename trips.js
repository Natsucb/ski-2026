// Tous nos voyages : un seul projet Firebase (« strasbourg-noel ») garde les albums
// de chaque séjour, pour les retrouver tous depuis l'onglet Souvenirs.
// Pour un prochain voyage : ajouter une ligne ici (keyDoc = document config/… qui garde la clé de son album).

export const CONFIG = {
  apiKey: "AIzaSyDiMIH5FAKtwVkaX2zAxH0u2bMWFWiV3-Q",
  authDomain: "strasbourg-noel.firebaseapp.com",
  projectId: "strasbourg-noel",
  storageBucket: "strasbourg-noel.firebasestorage.app",
  messagingSenderId: "681709823564",
  appId: "1:681709823564:web:4956b5dab5fa50029fb6e9",
};

// Compte qui ouvre l'appli du ski. Chaque site ne peut modifier que son propre album ;
// les albums des autres voyages se consultent seulement.
export const EMAILS = ["ski@strasbourg-noel.local"];
export const OWN = "ski"; // le voyage de ce site

export const TRIPS = [
  {
    id: "ski", keyDoc: "album-ski", emoji: "⛷️",
    title: "Ski", sub: "Du 19 au 24 décembre 2026",
    share: "Nos souvenirs du ski", shareText: "L'album photo de notre semaine au ski, en direct :",
    color: "#16406b", line: "#f2762e", font: '"Bricolage Grotesque",system-ui,sans-serif',
    site: "./",
  },
  {
    id: "strasbourg", keyDoc: "album", emoji: "🎄",
    title: "Strasbourg, Noël", sub: "Week-end de décembre 2026",
    share: "Nos souvenirs de Strasbourg", shareText: "L'album photo de notre Noël à Strasbourg, en direct :",
    color: "#a3122f", line: "#eaa938", font: '"Grenze Gotisch",Georgia,serif',
    site: "https://natsucb.github.io/strasbourg-noel-2026/",
  },
];
