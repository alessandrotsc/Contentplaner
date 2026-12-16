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
import { Z, neu, aktiveProjekte } from "./zustand.js";
import * as D from "./datum.js";
import { el } from "./ui.js";
import { langesDatum } from "./datum.js";

const plaene = {};        // Projektname klein -> Plan, null = keine Datei, undefined = noch nicht gefragt
let neuAn = false;        // Nicht gemerkt: beim Oeffnen gilt der alte Plan. Gilt fuer alle Projekte zugleich.

function planVon(projekt) {
  const name = projekt.name.toLowerCase();
  if (plaene[name] === undefined) {
    plaene[name] = null;
    fetch(`daten/${name}-neu.json`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((plan) => { if (plan?.typ === "plan-neu" && Array.isArray(plan.themen)) { plaene[name] = plan; neu(); } })
      .catch(() => { delete plaene[name]; /* offline: beim naechsten Zeichnen noch einmal */ });
  }
  return plaene[name];
}

/** Projekte, die der Filter zeigt und fuer die ein neuer Plan bereitliegt. */
const mitPlan = () => aktiveProjekte().map((p) => ({ p, plan: planVon(p) })).filter((x) => x.plan);

/** Neuer Plan gewaehlt und fuer mindestens ein gezeigtes Projekt vorhanden? */
export const planAn = () => neuAn && ["kalender", "formate"].includes(Z.bereich) && mitPlan().length > 0;

/** Formate-Bereich: die neuen Plaene der gezeigten Projekte, sonst null (dann gilt alles wie bisher). */
export function planNeu() {
  return planAn() && Z.bereich === "formate" ? mitPlan().map((x) => x.plan) : null;
}

/** Umschalter im Kopf. Nur wenn fuer ein gezeigtes Projekt ein neuer Plan bereitliegt. */
export function planUmschalter() {
  if (!["kalender", "formate"].includes(Z.bereich) || !mitPlan().length) return null;
  const knopf = (text, aktiv, ziel) => el("button", { class: aktiv ? "an" : "", text, "aria-pressed": String(aktiv),
    onclick: () => { neuAn = ziel; neu(); } });
  return el("div", { class: "kal-kopf" },
    el("div", { class: "segment", role: "group", "aria-label": "Plan wählen" },
      knopf("Alter Plan", !neuAn, false), knopf("Neuer Plan", neuAn, true)));
}

/**
 * Eintraege des neuen Plans fuer einen Tag. Rhythmus: plan.rhythmus.tage (Mo=0), ab plan.start;
 * Thema n = n-ter Plantag, nach dem letzten Thema wieder von vorn. Sonntag: Wochenreihe, ebenfalls im Kreis.
 * Projekte ohne neuen Plan zeigen ihre normalen Eintraege (aktuelle Kalenderansicht).
 */
export function planEintraege(tag) {
  const aus = [];
  for (const { p, plan } of mitPlan()) {
    if (!plan.start || tag < plan.start) continue;
    const wd = D.wochentag(tag);
    const basis = { projektId: p.id, datum: tag, status: "idee", plattformIds: [], virtuell: true };
    if (plan.rhythmus?.tage.includes(wd)) {
      const L = plan.rhythmus.tage.length;
      const vorher = (w) => plan.rhythmus.tage.filter((t) => t < w).length;
      const wochen = Math.floor(D.tageZwischen(D.montagDerWoche(plan.start), D.montagDerWoche(tag)) / 7);
      const n = wochen * L + vorher(wd) - vorher(D.wochentag(plan.start));
      const t = plan.themen[((n % plan.themen.length) + plan.themen.length) % plan.themen.length];
      aus.push({ ...basis, id: `neu|${p.id}|${tag}`, zeit: plan.rhythmus.zeit, titel: `${t.titel} (${t.reihe})`, thema: t.titel,
        notiz: `Plantag ${t.tag} von ${plan.themen.length}, Runde ${Math.floor(n / plan.themen.length) + 1}. Short und Langvideo.` });
    } else if (wd === 6 && plan.wochenreihe?.folgen?.length) {
      const f = plan.wochenreihe.folgen, w = Math.floor(D.tageZwischen(f[0].datum, tag) / 7);
      if (w >= 0) aus.push({ ...basis, id: `neu|${p.id}|${tag}`, zeit: plan.wochenreihe.zeit,
        titel: `${plan.wochenreihe.name}: ${f[w % f.length].titel}`, notiz: f[w % f.length].notiz || "" });
    }
  }
  const ohne = new Set(mitPlan().map((x) => x.p.id));
  return { aus, ohne };
}

export function planNeuAnsicht(plan) {
  const offen = (art) => plan.themen.filter((t) => t[art]?.status === "offen").length;
  return el("div", { class: "seite" },
    el("div", { class: "entwurf-vermerk", role: "status" }, el("b", { text: plan.vermerk || "Entwurf" }),
      el("small", { text: "Der alte Plan läuft weiter und bleibt unverändert. " + (plan.start ? `Start: ${langesDatum(plan.start)}, ${plan.rhythmus ? "Di bis Fr " + plan.rhythmus.zeit + " Uhr, Sonntag Wochenreihe" : ""}` : "Noch kein Starttermin.") })),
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
          el("small", { text: `Tag 1 bis ${plan.themen.length}, danach wieder von vorn` }))),
      plan.themen.map((t) => el("div", { class: "reihe-zeile" },
        el("span", { class: "nr", text: t.tag }),
        el("div", {},
          el("b", { text: t.titel }),
          el("small", { text: `Tag ${t.tag} · ${t.reihe} · Ziel: ${t.ziel}` }),
          el("small", { class: "hook", text: `„${t.hook}“` }),
          el("small", { text: `Short ${t.short.status} · Langvideo ${t.lang.status}` }))))));
}

const zahl = (n, t) => el("div", { class: "kennzahl" }, el("b", { text: n.toLocaleString("de-DE") }), el("small", { text: t }));
