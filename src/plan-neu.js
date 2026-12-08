/**
 * Neuer Plan je Projekt, umschaltbar neben dem alten Plan.
 *
 * Quelle ist allein daten/<projekt>-neu.json (z.B. astromaster-neu.json, am Mac
 * von 01_Contentplan/neu/app_export_neu.py geschrieben). Die Datei wird nur
 * angezeigt und nie in den Speicher (store) uebernommen: Kalender, Formate und
 * Reihenfolge des alten Plans bleiben unberuehrt. Hat ein Projekt keine solche
 * Datei, gibt es dort keinen Umschalter.
 */

import * as S from "./store.js";
import { Z, neu } from "./zustand.js";
import { el } from "./ui.js";
import { langesDatum } from "./datum.js";

const plaene = {};        // Projektname klein -> Plan, null = keine Datei, undefined = noch nicht gefragt
let neuFuer = null;       // Projekt-ID, fuer die der neue Plan gezeigt wird. Nicht gemerkt: beim Oeffnen gilt der alte Plan.

function planVon(projektId) {
  const p = projektId && S.projekt(projektId);
  if (!p || !["kalender", "formate"].includes(Z.bereich)) return null;
  const name = p.name.toLowerCase();
  if (plaene[name] === undefined) {
    plaene[name] = null;
    fetch(`daten/${name}-neu.json`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((plan) => { if (plan?.typ === "plan-neu" && Array.isArray(plan.themen)) { plaene[name] = plan; neu(); } })
      .catch(() => { delete plaene[name]; /* offline: beim naechsten Zeichnen noch einmal */ });
  }
  return plaene[name];
}

/** Der neue Plan, wenn er gerade gezeigt werden soll, sonst null (dann gilt alles wie bisher). */
export function planNeu() {
  return neuFuer && neuFuer === Z.projektId ? planVon(Z.projektId) : null;
}

/** Umschalter im Kopf. Nur bei Projekten, fuer die ein neuer Plan bereitliegt. */
export function planUmschalter() {
  if (!planVon(Z.projektId)) return null;
  const an = neuFuer === Z.projektId;
  const knopf = (text, aktiv, ziel) => el("button", { class: aktiv ? "an" : "", text, "aria-pressed": String(aktiv),
    onclick: () => { neuFuer = ziel; neu(); } });
  return el("div", { class: "kal-kopf" },
    el("div", { class: "segment", role: "group", "aria-label": "Plan wählen" },
      knopf("Alter Plan", !an, null), knopf("Neuer Plan", an, Z.projektId)));
}

export function planNeuAnsicht(plan) {
  const offen = (art) => plan.themen.filter((t) => t[art]?.status === "offen").length;
  return el("div", { class: "seite" },
    el("div", { class: "entwurf-vermerk", role: "status" }, el("b", { text: plan.vermerk || "Entwurf" }),
      el("small", { text: "Der alte Plan läuft weiter und bleibt unverändert. " + (plan.start ? `Start: ${plan.start}` : "Noch kein Starttermin.") })),
    el("div", { class: "karte-gross" },
      el("div", { class: "kennzahl-reihe" },
        zahl(plan.themen.length, "Themen"), zahl(plan.reihen.length, "Reihen"),
        zahl(offen("short"), "Shorts offen"), zahl(offen("lang"), "Langvideos offen")),
      el("ul", { class: "stufen" },
        el("li", { text: "Reihen: " + plan.reihen.map((r) => `${r.name} ${r.anzahl}`).join(", ") }),
        el("li", { text: "Je Thema 1 Short und 1 Langvideo, Hinweis-Ziel: " + plan.ziel }))),
    // Wochenreihe (z.B. Analyse der Woche): eigener Block mit festen Tagen, zaehlt nicht zur Tagesfolge
    plan.wochenreihe?.folgen?.length ? el("div", { class: "saeule" },
      el("div", { class: "saeule-kopf" },
        el("span", { class: "saeule-nr", text: "+" }),
        el("div", {}, el("b", { text: plan.wochenreihe.name }),
          el("small", { text: `${plan.wochenreihe.folgen.length} Folgen, zusätzlich zur Tagesfolge, ${plan.wochenreihe.zeit} Uhr` }))),
      plan.wochenreihe.folgen.map((f, i) => el("div", { class: "reihe-zeile" },
        el("span", { class: "nr", text: i + 1 }),
        el("div", {},
          el("b", { text: f.titel }),
          el("small", { text: [`${langesDatum(f.datum)} · ${plan.wochenreihe.zeit}`, f.notiz, f.status].filter(Boolean).join(" · ") }))))) : null,
    el("div", { class: "saeule" },
      el("div", { class: "saeule-kopf" },
        el("span", { class: "saeule-nr", text: "→" }),
        el("div", {}, el("b", { text: "Reihenfolge" }),
          el("small", { text: `Tag 1 bis ${plan.themen.length}, noch ohne Datum` }))),
      plan.themen.map((t) => el("div", { class: "reihe-zeile" },
        el("span", { class: "nr", text: t.tag }),
        el("div", {},
          el("b", { text: t.titel }),
          el("small", { text: `Tag ${t.tag} · ${t.reihe} · Ziel: ${t.ziel}` }),
          el("small", { class: "hook", text: `„${t.hook}“` }),
          el("small", { text: `Short ${t.short.status} · Langvideo ${t.lang.status}` }))))));
}

const zahl = (n, t) => el("div", { class: "kennzahl" }, el("b", { text: n.toLocaleString("de-DE") }), el("small", { text: t }));
