/**
 * Aufnahme: je Video ein Blatt zum Reinsprechen.
 * Hook = fester Wortlaut (wird gelesen), Hauptteil = nur Stichpunkte (frei sprechen),
 * Abschluss = fertiger Clip (nicht sprechen). Quelle: daten/aufnahme.json, Schluessel = Projektname klein.
 * "Schritt" zeigt immer einen Teil gross (Pfeiltasten, Leertaste), "Alles" zeigt das ganze Blatt.
 */

import * as S from "./store.js";
import { Z, neu } from "./zustand.js";
import { el } from "./ui.js";

let daten;                    // undefined = noch nicht gefragt, null = keine Datei
let offen = null;             // { projekt, i }
let zurueckZu = null;         // Bereich, aus dem man kam (z.B. "kalender"), dorthin fuehrt "Zurück"
let skriptAn = false;         // Blatt als ganzes Skript statt Stichpunkte
let schritt = 0;              // -1 = Alles
let tasten = null;

function laden() {
  if (daten !== undefined) return daten;
  daten = null;
  fetch("daten/aufnahme.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null))
    .then((d) => { daten = d; neu(); })
    .catch(() => { daten = undefined; });
  return daten;
}

const punkt = (t) => {
  const m = t.match(/^(.*?)\s*\[(prüfen[^\]]*)\]$/);
  return el("li", {}, m ? m[1] : t, m && el("em", { class: "au-pruefen", text: m[2] }));
};

/** Alle Abschnitte eines Videos in Reihenfolge: { art, name, text|punkte } */
function abschnitte(v, p) {
  return [
    { art: "fest", name: "Hook (genau so lesen)", text: v.hook },
    ...(skriptAn && v.skript ? v.skript.map((t) => ({ art: "fest", name: t.name, text: t.text }))
      : v.teile.map((t) => ({ art: "frei", name: t.name, punkte: t.punkte }))),
    ...(v.vorAbschluss ? [{ art: "fest", name: "Satz vor dem Abschluss (lesen)", text: v.vorAbschluss }] : []),
    { art: "clip", name: "Abschluss", text: p.abschluss },
  ];
}

function abschnitt(a, gross) {
  return el("section", { class: `au-teil ${a.art}${gross ? " gross" : ""}` },
    el("h3", { text: a.name }),
    a.text ? el("p", {}, ...a.text.split(/(\[prüfen[^\]]*\])/).map((t) => (t.startsWith("[") ? el("em", { class: "au-pruefen", text: t.slice(1, -1) }) : t)))
      : el("ul", {}, a.punkte.map(punkt)));
}

/** Zurueck dorthin, woher man kam (Kalender), sonst nur neu zeichnen (dann steht die Liste da). */
function heimgehen() {
  const ziel = zurueckZu; zurueckZu = null;
  neu(ziel ? { bereich: ziel } : {});
}

function blatt(p, v) {
  const alle = abschnitte(v, p);
  schritt = Math.min(schritt, alle.length - 1);
  const gehe = (n) => { schritt = Math.max(-1, Math.min(alle.length - 1, n)); neu(); };
  document.removeEventListener("keydown", tasten);
  tasten = (e) => {
    if (e.key === "ArrowRight" || e.key === " ") { e.preventDefault(); gehe(schritt + 1); }
    if (e.key === "ArrowLeft") gehe(schritt - 1);
  };
  document.addEventListener("keydown", tasten);
  const zu = () => { document.removeEventListener("keydown", tasten); offen = null; heimgehen(); };
  return el("div", { class: "seite au-blatt" },
    el("div", { class: "au-kopf" },
      el("button", { class: "au-knopf", text: zurueckZu ? "‹ Kalender" : "‹ Liste", onclick: zu }),
      el("b", { text: v.titel }),
      el("div", { class: "segment" },
        el("button", { class: schritt >= 0 ? "an" : "", text: "Schritt", onclick: () => gehe(0) }),
        el("button", { class: schritt < 0 ? "an" : "", text: "Alles", onclick: () => gehe(-1) }))),
    v.skript && el("div", { class: "au-kopf" }, el("div", { class: "segment" },
      el("button", { class: skriptAn ? "" : "an", text: "Stichpunkte", onclick: () => { skriptAn = false; neu(); } }),
      el("button", { class: skriptAn ? "an" : "", text: "Ganzes Skript", onclick: () => { skriptAn = true; neu(); } }))),
    schritt < 0 ? alle.map((a) => abschnitt(a)) : [
      abschnitt(alle[schritt], true),
      el("div", { class: "au-nav" },
        el("button", { class: "au-knopf", text: "‹ Zurück", disabled: schritt === 0 ? "" : null, onclick: () => gehe(schritt - 1) }),
        el("small", { text: `${schritt + 1} von ${alle.length}` }),
        el("button", { class: "au-knopf haupt", text: "Weiter ›", disabled: schritt === alle.length - 1 ? "" : null, onclick: () => gehe(schritt + 1) }))]);
}

export function aufnahmeBereich() {
  const d = laden();
  const projekte = (Z.projektId ? [S.projekt(Z.projektId)] : S.projekte()).filter(Boolean)
    .map((p) => ({ p, d: d?.[p.name.toLowerCase()] })).filter((x) => x.d);
  if (offen) {
    const x = projekte.find((y) => y.p.id === offen.projekt);
    if (x?.d.videos[offen.i]) return blatt(x.d, x.d.videos[offen.i]);
    offen = null;
  }
  if (!projekte.length) return el("div", { class: "seite" }, zurueckZu && el("button", { class: "au-knopf", text: "‹ Kalender", onclick: heimgehen }), el("div", { class: "hinweis", text: d ? "Für dieses Projekt gibt es noch keine Aufnahmeblätter." : "Aufnahmeblätter werden geladen." }));
  return el("div", { class: "seite" },
    zurueckZu && el("button", { class: "au-knopf", text: "‹ Kalender", onclick: heimgehen }),
    el("div", { class: "au-kopf" }, el("div", { class: "segment" },
      el("button", { class: skriptAn ? "" : "an", text: "Frei sprechen (Stichpunkte)", onclick: () => { skriptAn = false; neu(); } }),
      el("button", { class: skriptAn ? "an" : "", text: "Ganzes Skript", onclick: () => { skriptAn = true; neu(); } }))),
    el("div", { class: "hinweis", text: "Karte antippen, dann siehst du das Blatt in der gewählten Fassung. Hook und Abschluss stehen immer fest." }),
    projekte.map(({ p, d: pd }) => el("div", { class: "saeule" },
      el("div", { class: "saeule-kopf" }, el("div", {}, el("b", { text: p.name }), el("small", { text: `${pd.videos.length} Blätter` }))),
      pd.videos.map((v, i) => el("button", { class: "reihe-zeile au-zeile", onclick: () => { offen = { projekt: p.id, i }; schritt = -1; neu(); } },
        el("span", { class: "nr", text: i + 1 }),
        el("div", {}, el("b", { text: v.titel }), el("small", { class: "hook", text: `„${v.hook}“` })),
        el("span", { class: "nr", text: "›" }))))));
}

/** Aus dem Kalender: Blatt zum Thema oeffnen, falls es eins gibt, sonst Liste. */
export function aufnahmeOeffnen(e) {
  const p = S.projekt(e.projektId);
  const i = daten?.[p?.name.toLowerCase()]?.videos.findIndex((v) => v.thema && v.thema === e.thema);
  offen = i >= 0 ? { projekt: p.id, i } : null; schritt = -1;
  zurueckZu = Z.bereich;
  neu({ bereich: "aufnahme" });
}
