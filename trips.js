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

// Comptes qui ouvrent l'appli : celui du ski, puis celui de la famille (même mot de passe que Strasbourg).
export const EMAILS = ["ski@strasbourg-noel.local", "famille@strasbourg-noel.local"];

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
