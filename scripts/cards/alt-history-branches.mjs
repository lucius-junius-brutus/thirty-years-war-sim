// USAGE: node scripts/cards/alt-history-branches.mjs
//
// Idempotent. Adds the alternate-history branches — whole arcs that open when the
// player breaks from the record at a hinge, so a different choice leads to a
// different war rather than the same events with different numbers:
//
//   Frederick V
//     A. "The Elector's Road"   — decline the Bohemian crown (1619 → 1632).
//     B. "The Kingdom That Held" — win or survive White Mountain (contested), 1620 → 1625.
//   Ferdinand II
//     C. "The War That Never Was" — make the 1618 mediation hold (contested), 1619 → 1637.
//     D. "The Swede Turned Back"  — Breitenfeld as a contested battle (1631), 1632 → 1633.
//
// Contested courses (battles, sieges, votes) are settled by what the player did
// before — allies won, money raised, enemies made — and show those factors.
//
// Branch cards are counterfactual extrapolations, NOT Wilson-reviewed content:
// every one is review_status "needs_review" with counterfactual_source_status
// "game_inference", so the G4 gate lists them until a review pass signs them off.
//
// Re-running replaces this script's own records (by id) and re-applies patches.

import { readFileSync, writeFileSync } from "node:fs";

const read = (p) => JSON.parse(readFileSync(new URL(`../../data/${p}`, import.meta.url), "utf8"));
const write = (p, v) =>
  writeFileSync(new URL(`../../data/${p}`, import.meta.url), JSON.stringify(v, null, 2) + "\n");

const SRC = ["src_wilson_europes_tragedy"];
const FRED = "role_frederick_v";
const FERD = "role_ferdinand_ii";

const cards = read("cards/cards.json");
const claims = read("causal_claims/causal_claims.json");
const dossiers = read("dossiers/dossiers.json");
const roles = read("playable_roles/playable_roles.json");

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const byId = (list, id) => list.find((item) => item.id === id);
const mustCard = (id) => {
  const card = byId(cards, id);
  if (!card) throw new Error(`missing card ${id}`);
  return card;
};
const addUnique = (list = [], ...items) => [...new Set([...list, ...items])];

function upsert(list, record) {
  const index = list.findIndex((item) => item.id === record.id);
  if (index >= 0) list[index] = record;
  else list.push(record);
}

function claim(id, fact, causal) {
  upsert(claims, {
    id,
    historical_fact: fact,
    source_backed_interpretation: `Counterfactual extrapolation for an alternate-history branch, built outward from Wilson's account of the historical turn. ${causal}`,
    causal_claim: causal,
    game_abstraction: "An alternate-history branch: what plausibly follows if the player breaks from the record at this hinge.",
    player_facing_text: causal,
    mechanical_effect: "Opens a branch of the deck in place of the historical sequence; trades the usual pressures against one another.",
    confidence: "low",
    review_status: "needs_review",
    source_refs: SRC,
  });
}

function dossier(id, title, dossier_type, summary, why) {
  upsert(dossiers, {
    id,
    title,
    dossier_type,
    summary,
    why_it_matters: why,
    source_refs: SRC,
    review_status: "needs_review",
  });
}

// An option. Branch options are all counterfactual (game_inference).
function o(cardId, id, label, consequence, effects, memory_tags, extra = {}) {
  return {
    id,
    label,
    consequence,
    effects,
    causal_claim_ids: [extra.claim],
    ...(memory_tags?.length ? { memory_tags } : {}),
    counterfactual_source_status: "game_inference",
    research_tags: ["alt_history_branch", "needs_cross_source_check", `card:${cardId}`, `option:${id}`],
    ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== "claim")),
  };
}

const placed = new Set();
// Insert (or replace) a branch card directly after `after` in deck order.
function branchCard(after, card) {
  const existing = cards.findIndex((item) => item.id === card.id);
  if (existing >= 0) cards.splice(existing, 1);
  const anchor = cards.findIndex((item) => item.id === after);
  if (anchor < 0) throw new Error(`missing anchor ${after} for ${card.id}`);
  cards.splice(anchor + 1, 0, {
    historian_note:
      "Alternate history. This card exists only off the historical line; it extrapolates from Wilson's account of the real turn and awaits a sourcing review.",
    source_refs: SRC,
    review_status: "needs_review",
    ...card,
  });
  placed.add(card.id);
}

function excludeCards(ids, ...tags) {
  ids.forEach((id) => {
    const card = mustCard(id);
    card.excludes_memory_tags = addUnique(card.excludes_memory_tags, ...tags);
  });
}

// ---------------------------------------------------------------------------
// Dossiers and causal claims shared by the branches
// ---------------------------------------------------------------------------

dossier(
  "dossier_treaty_of_ulm",
  "Treaty of Ulm (1620)",
  "treaty",
  "In July 1620 the Protestant Union and the Catholic League agreed, under French mediation, not to attack one another's lands in the Empire. The Union kept its army on the Rhine; the League's army was freed to march on Bohemia.",
  "It isolated Bohemia. The Union's neutrality, not any single battle, made White Mountain possible — and its leader was the man Bohemia had crowned.",
);
dossier(
  "dossier_twelve_years_truce",
  "The Twelve Years' Truce",
  "treaty",
  "The 1609 truce between Spain and the Dutch Republic, due to expire in April 1621. Madrid's army of Flanders needed the land corridor up the Rhine — through the Palatinate — to resume the war.",
  "It explains why Spain cared so much about the Rhineland: the Palatinate sat across the Spanish Road whatever Frederick did in Bohemia.",
);
dossier(
  "dossier_onate_treaty",
  "The Oñate Treaty (1617)",
  "treaty",
  "A secret Habsburg family compact: Philip III renounced his claims to the Austrian succession in Ferdinand's favour, and Ferdinand promised Spain the imperial fiefs in Alsace and northern Italy that guarded the Spanish Road.",
  "Spanish support for Ferdinand was bought, not given. A Ferdinand who avoided war in Bohemia would still owe Madrid its price.",
);
dossier(
  "dossier_mantuan_succession",
  "The Mantuan Succession",
  "concept",
  "When the last Gonzaga duke of Mantua died in 1627, France backed the Duke of Nevers and Spain contested it. Mantua and Montferrat were imperial fiefs, so the emperor was judge — and in 1629–30 he sent an army over the Alps.",
  "It drew imperial troops away from Germany at the worst moment and handed Richelieu his reason to fund Sweden.",
);
dossier(
  "dossier_breitenfeld",
  "Battle of Breitenfeld (1631)",
  "concept",
  "On 17 September 1631, north of Leipzig, Gustavus Adolphus and the Saxon army destroyed Tilly's veteran Catholic army. The Saxons broke; the Swedes did not.",
  "The first great Protestant field victory of the war. It undid a decade of Catholic gains in a single afternoon and opened southern Germany to Sweden.",
);

claim(
  "claim_alt_fred_declined",
  "Frederick accepted the Bohemian crown in 1619; John George of Saxony and the Duke of Savoy were among the other candidates the estates considered.",
  "Had Frederick declined, the Bohemian estates would have sought another king, the Protestant Union would have stayed a Rhineland defensive league, and the Palatinate would have faced the Spanish Road question without the stain of rebellion.",
);
claim(
  "claim_alt_fred_victory",
  "At White Mountain (8 November 1620) the Bohemian army, unpaid and without Union or Saxon support, broke in about an hour.",
  "A Bohemian army with the Union's regiments, Bethlen's horse, paid troops, and a neutral Saxony could plausibly have held the hill or the city through the winter, forcing the Habsburgs to bargain.",
);
claim(
  "claim_alt_ferd_compromise",
  "In 1618–19 Klesl and the moderates kept channels to the Bohemian directors open until Ferdinand had Klesl arrested and the talks collapsed.",
  "A settlement that confirmed the Letter of Majesty, disarmed the directors, and was guaranteed by the moderates of both sides could have contained the Bohemian rising as a constitutional dispute rather than a war.",
);
claim(
  "claim_alt_ferd_breitenfeld",
  "Tilly's veteran army was destroyed at Breitenfeld in September 1631 by Gustavus Adolphus and the Saxons; Wallenstein's army had been dismissed in 1630.",
  "With Saxony neutral and a larger imperial army still in being, Breitenfeld could have gone the other way, throwing Sweden back on the Baltic and changing every bargain that followed.",
);

// ---------------------------------------------------------------------------
// A. Frederick declines the crown — "The Elector's Road"
// ---------------------------------------------------------------------------

const C_DECL = "claim_alt_fred_declined";
const fredBase = cards.filter((c) => c.role_id === FRED && !c.id.startsWith("card_fred_alt_"));
excludeCards(
  fredBase.filter((c) => c.id !== "card_fred_crown_offer").map((c) => c.id),
  "crown_declined",
);

const declinedArc = [
  {
    id: "card_fred_alt_crown_begging",
    phase_id: "phase_bohemian_revolt",
    date_label: "September 1619",
    title: "A Crown Without a King",
    woodcut: "woodcuts/card_fred_crown_offer.svg",
    briefing:
      "Your refusal reaches Prague like a closed door. The estates turn to John George of Saxony, who will not have it, then to Bethlen Gábor and the Duke of Savoy, who want it too much. A kingdom in revolt now has a council, an army, and no king — and every Protestant court is watching to see whether the head of the Union will leave it to die.",
    situation:
      "You kept your inheritance. What you do for Bohemia now will decide whether you kept your honour with it.",
    requires_memory_tags: ["crown_declined"],
    context_links: [
      { term: "John George of Saxony", dossier_id: "dossier_john_george_saxony" },
      { term: "Bethlen Gábor", dossier_id: "dossier_bethlen_gabor" },
      { term: "Union", dossier_id: "dossier_protestant_union" },
    ],
    options: [
      ["opt_fred_alt_covert_aid", "Keep the Bohemians alive from the shadows — Union money, volunteers, no banner.",
        "Silver and captains slip east from Heidelberg. The rebellion gains a winter; you gain a secret the Habsburgs will one day try to prove.",
        { confessional_legitimacy: 8, fiscal_capacity: -8, imperial_authority: -6, foreign_intervention_risk: 4 }, ["covert_bohemian_aid"]],
      ["opt_fred_alt_mediate", "Stand on the law: press the estates to submit and the emperor to clemency.",
        "You become the elector who speaks for the constitution. Vienna is grateful in the way of the powerful; Prague calls you a Judas.",
        { imperial_authority: 8, dynastic_security: 4, estate_trust: -4, confessional_legitimacy: -8 }, ["palatine_mediation"]],
      ["opt_fred_alt_neutral", "Keep a strict neutrality and look to your own lands.",
        "The Palatinate stays quiet and solvent. The Calvinist pulpits do not.",
        { dynastic_security: 6, fiscal_capacity: 4, confessional_legitimacy: -10, estate_trust: -4 }, ["strict_neutrality"]],
    ],
  },
  {
    id: "card_fred_alt_ulm",
    phase_id: "phase_bohemian_revolt",
    date_label: "July 1620",
    title: "The Treaty of Ulm",
    woodcut: "woodcuts/card_fred_union.svg",
    briefing:
      "French envoys bring the Union and the Catholic League to the same table at Ulm. The offer is simple: neither league will attack the other's lands. It would keep the war off the Rhine — and free Maximilian's army to march on Bohemia with nothing at its back.",
    situation:
      "As head of the Union, yours is the signature that matters. Sign, refuse, or sign at a price.",
    requires_memory_tags: ["crown_declined"],
    context_links: [
      { term: "Ulm", dossier_id: "dossier_treaty_of_ulm" },
      { term: "Catholic League", dossier_id: "dossier_catholic_league" },
      { term: "Maximilian", dossier_id: "dossier_maximilian_bavaria" },
    ],
    options: [
      ["opt_fred_alt_sign_ulm", "Sign. The Rhine stays at peace.",
        "The League marches east with its flank secured by your word. Your lands are safe this year; Bohemia is not.",
        { dynastic_security: 6, imperial_authority: 4, devastation: -2, confessional_legitimacy: -10 }, ["ulm_signed"]],
      ["opt_fred_alt_mobilize_union", "Refuse, and put the Union's army on the march.",
        "The Union's regiments muster along the Neckar. Maximilian must now look over his shoulder — and so must every Catholic bishop between you and Bavaria.",
        { confessional_legitimacy: 8, military_dependence: 8, fiscal_capacity: -8, imperial_authority: -6 }, ["union_mobilized"]],
      ["opt_fred_alt_ulm_guarantees", "Sign — but only with written guarantees for the Bohemians' charter.",
        "The French like a clever formula. Whether the League will honour it in Prague is another matter.",
        { estate_trust: 6, imperial_authority: 2, foreign_intervention_risk: 2, confessional_legitimacy: -4 }, ["ulm_guarantees"]],
    ],
  },
  {
    id: "card_fred_alt_bohemia_falls",
    phase_id: "phase_bohemian_revolt",
    date_label: "November 1620",
    title: "Bohemia Without You",
    woodcut: "woodcuts/card_fred_white_mountain_eve.svg",
    briefing:
      "The League's army stands before Prague. The Bohemians have found no king worth the name and their army has not been paid since spring. Riders come to Heidelberg nightly: one more push, they say, one more regiment, and the hill outside the city can be held.",
    situation:
      "Whatever happens on the White Mountain will happen without your name on it. Unless you choose otherwise now.",
    requires_memory_tags: ["crown_declined"],
    context_links: [{ term: "White Mountain", dossier_id: "dossier_white_mountain" }],
    options: [
      ["opt_fred_alt_relieve_prague", "Send the Union's army to Prague's relief.",
        "The Union's columns march east through Franconia under your colours after all.",
        { confessional_legitimacy: 6, military_dependence: 6, imperial_authority: -8, devastation: 4 }, ["prague_relief_sent"],
        {
          contest: {
            title: "The relief of Prague",
            base_score: -3,
            factors: [
              { label: "The Union's army already mustered", weight: 2, when: { all_of_tags: ["union_mobilized"] } },
              { label: "Your silver kept the Bohemian army alive", weight: 2, when: { all_of_tags: ["covert_bohemian_aid"] } },
              { label: "Your signature at Ulm freed the League's army", weight: -2, when: { all_of_tags: ["ulm_signed"] } },
              { label: "Bohemia's charter guaranteed on paper", weight: 1, when: { all_of_tags: ["ulm_guarantees"] } },
              { label: "A treasury that can pay the march", weight: 1, when: { pressures: [{ pressure: "fiscal_capacity", min: 40 }] } },
            ],
            outcomes: [
              { id: "relief_succeeds", label: "The Revolt Survives the Winter", prospect: "The odds favour the relief",
                min_score: 1,
                consequence: "Your regiments reach Prague days before the battle. Tilly will not attack the doubled line on the hill; the League goes into winter quarters with Bohemia unbeaten — and with your name now written across its cause.",
                effects: { confessional_legitimacy: 8, estate_trust: 6, imperial_authority: -6, foreign_intervention_risk: 6 },
                memory_tags: ["bohemia_survives_1620"] },
              { id: "relief_too_late", label: "Too Late to Save Prague", prospect: "The odds run against the relief",
                consequence: "Your columns are still in Franconia when the news comes: the Bohemian army broke on the White Mountain in an hour. You have exposed yourself for nothing — and the emperor knows whose army was on the road.",
                effects: { dynastic_security: -12, imperial_authority: -6 },
                memory_tags: ["relief_too_late"] },
            ],
          },
        }],
      ["opt_fred_alt_let_fall", "Let Bohemia fall and secure the Rhine.",
        "The rebellion dies without you. Prague's executions are watched from Heidelberg in silence.",
        { dynastic_security: 6, imperial_authority: 4, confessional_legitimacy: -10, estate_trust: -6 }, ["bohemia_abandoned"]],
      ["opt_fred_alt_asylum", "Prepare asylum for the exiles who will follow the defeat.",
        "Heidelberg fills with Bohemian refugees, preachers and noblemen. A charity, and a provocation.",
        { confessional_legitimacy: 6, estate_trust: 4, fiscal_capacity: -6, imperial_authority: -4 }, ["protestant_asylum"]],
    ],
  },
  {
    id: "card_fred_alt_spinola",
    phase_id: "phase_palatinate_consolidation",
    date_label: "Spring 1621",
    title: "Spinola Asks for the Road",
    woodcut: "woodcuts/card_fred_two_fronts.svg",
    briefing:
      "The truce between Spain and the Dutch expires in April. Spinola's army of Flanders needs its corridor up the Rhine, and the corridor runs through your lands. Madrid's envoy is courteous: passage, provisions, and Spain's friendship in return. Behind him the tercios wait in Luxembourg.",
    situation:
      "No rebellion stains you, so Spain must ask. Grant the road, bar it, or appeal to the law of the Empire.",
    requires_memory_tags: ["crown_declined"],
    context_links: [
      { term: "truce", dossier_id: "dossier_twelve_years_truce" },
      { term: "corridor", dossier_id: "dossier_spanish_road" },
    ],
    options: [
      ["opt_fred_alt_grant_passage", "Grant the passage and take Spain's friendship.",
        "Spanish columns cross your bridges in good order and pay for their bread. The Dutch, your co-religionists and creditors, will not forget it.",
        { dynastic_security: 8, imperial_authority: 4, foreign_intervention_risk: 6, confessional_legitimacy: -12 }, ["spanish_passage_granted"]],
      ["opt_fred_alt_bar_road", "Bar the road and take Dutch subsidies to hold it.",
        "You close the bridges and the Dutch open their purse.",
        { confessional_legitimacy: 8, fiscal_capacity: 4, foreign_intervention_risk: 10, dynastic_security: -4 }, ["dutch_alliance"],
        {
          contest: {
            title: "Holding the Rhine against Spinola",
            base_score: -2,
            factors: [
              { label: "The Union's army mustered", weight: 2, when: { any_of_tags: ["union_mobilized", "prague_relief_sent"] } },
              { label: "No rebellion for Spain to punish", weight: 1, when: { none_of_tags: ["prague_relief_sent", "covert_bohemian_aid"] } },
              { label: "Your hand in Bohemia is known in Brussels", weight: -1, when: { any_of_tags: ["covert_bohemian_aid", "relief_too_late"] } },
              { label: "A full treasury", weight: 1, when: { pressures: [{ pressure: "fiscal_capacity", min: 45 }] } },
              { label: "The Bohemian war still ties down the emperor", weight: 1, when: { all_of_tags: ["bohemia_survives_1620"] } },
            ],
            outcomes: [
              { id: "rhine_held", label: "The Rhine Held", prospect: "The odds favour you", min_score: 1,
                consequence: "Spinola probes the river crossings, finds them manned, and turns his army back toward the Netherlands. The Palatinate is the first German land to tell Spain no and keep its harvest.",
                effects: { dynastic_security: 10, confessional_legitimacy: 4 },
                memory_tags: ["rhine_held"] },
              { id: "palatinate_occupied", label: "Spinola Crosses Anyway", prospect: "The odds run against you",
                consequence: "Spinola does not ask twice. The tercios take Oppenheim and Kreuznach; the Lower Palatinate west of the Rhine passes under Spanish garrisons whether you sign anything or not.",
                effects: { dynastic_security: -16, devastation: 14, fiscal_capacity: -6 },
                memory_tags: ["palatinate_occupied_spain"] },
            ],
          },
        }],
      ["opt_fred_alt_appeal_law", "Refuse politely and lay the matter before the electors.",
        "You make Spain's road an imperial question. The electors dislike precedents; Spain dislikes delay.",
        { imperial_authority: 6, estate_trust: 4, dynastic_security: -2, confessional_legitimacy: -2 }, ["electoral_appeal"]],
    ],
  },
  {
    id: "card_fred_alt_union_lapses",
    phase_id: "phase_palatinate_consolidation",
    date_label: "May 1621",
    title: "The Union Expires",
    woodcut: "woodcuts/card_fred_union.svg",
    briefing:
      "The Protestant Union's charter runs out this spring. Its members are tired of paying for an army that never fights, frightened of one that might, and divided between Calvinists like you and Lutherans who trust Dresden more than Heidelberg.",
    situation:
      "Renew it under your leadership, let it lapse, or try for something wider — a defensive front with Saxony and Brandenburg.",
    requires_memory_tags: ["crown_declined"],
    context_links: [
      { term: "Protestant Union", dossier_id: "dossier_protestant_union" },
      { term: "Saxony", dossier_id: "dossier_john_george_saxony" },
    ],
    options: [
      ["opt_fred_alt_renew_union", "Renew the Union and its army, with you at its head.",
        "The Union survives as your instrument — smaller, more Calvinist, and more obviously aimed at someone.",
        { confessional_legitimacy: 8, military_dependence: 6, fiscal_capacity: -6, imperial_authority: -4 }, ["union_renewed"]],
      ["opt_fred_alt_dissolve_union", "Let it lapse; you will not pay for other men's fears.",
        "The Union dissolves at Heilbronn without a shot. You are freer and lonelier.",
        { imperial_authority: 4, fiscal_capacity: 4, confessional_legitimacy: -8, estate_trust: -6 }, ["union_dissolved"]],
      ["opt_fred_alt_evangelical_front", "Bury the Calvinist quarrel and build a defensive front with Saxony and Brandenburg.",
        "Lutheran electors who despised the Union listen to an elector who refused a stolen crown. It is slow, cautious, and far larger than anything Heidelberg led before.",
        { estate_trust: 10, imperial_authority: 2, foreign_intervention_risk: -2, confessional_legitimacy: -6 }, ["evangelical_front"],
        { requires_pressures: [{ pressure: "estate_trust", min: 40 }],
          unavailable_text: "The Lutheran princes do not trust you enough to stand with Heidelberg." }],
    ],
  },
  {
    id: "card_fred_alt_regensburg",
    phase_id: "phase_palatinate_consolidation",
    date_label: "1623",
    title: "The Electors at Regensburg",
    woodcut: "woodcuts/card_fred_transfer.svg",
    briefing:
      "Ferdinand promised Maximilian of Bavaria an electoral hat for his army. In history the hat was yours, stripped from a rebel. You are no rebel — so the emperor's lawyers are combing the record for a pretext, and the Bavarian is not a patient man.",
    situation:
      "Go to Regensburg and defend your dignity in person, or buy Maximilian off with land before the lawyers find what they are looking for.",
    requires_memory_tags: ["crown_declined"],
    context_links: [
      { term: "Maximilian of Bavaria", dossier_id: "dossier_maximilian_bavaria" },
      { term: "electoral", dossier_id: "dossier_imperial_electors" },
    ],
    options: [
      ["opt_fred_alt_defend_dignity", "Attend the Diet and defend your electoral dignity.",
        "You ride to Regensburg to stand among the electors as one of them.",
        { imperial_authority: 4, confessional_legitimacy: 2, fiscal_capacity: -4, foreign_intervention_risk: 2 }, ["attended_regensburg"],
        {
          contest: {
            title: "The vote on the Palatine dignity",
            base_score: 0,
            factors: [
              { label: "Your counsel of clemency in 1619", weight: 2, when: { all_of_tags: ["palatine_mediation"] } },
              { label: "You laid Spain's road before the electors", weight: 1, when: { all_of_tags: ["electoral_appeal"] } },
              { label: "A Lutheran front stands behind you", weight: 2, when: { all_of_tags: ["evangelical_front"] } },
              { label: "Proof of your silver in Prague", weight: -2, when: { all_of_tags: ["covert_bohemian_aid"] } },
              { label: "Your army marched for the rebels", weight: -2, when: { all_of_tags: ["prague_relief_sent"] } },
              { label: "A Calvinist army still at your call", weight: -1, when: { all_of_tags: ["union_renewed"] } },
              { label: "Standing in the Empire's law", weight: 1, when: { pressures: [{ pressure: "imperial_authority", min: 60 }] } },
            ],
            outcomes: [
              { id: "electorate_kept", label: "Your Vote Stands", prospect: "The electors lean your way", min_score: 1,
                consequence: "Mainz and Saxony will not set the precedent. Maximilian receives lands and money instead of your hat, and you leave Regensburg still an elector of the Holy Roman Empire.",
                effects: { dynastic_security: 10, imperial_authority: 6 },
                memory_tags: ["electorate_kept"] },
              { id: "electorate_stripped", label: "Stripped on a Pretext", prospect: "The electors lean against you",
                consequence: "The lawyers find their pretext and the electors their excuse. The dignity passes to Bavaria without a battle fought — the very fate you refused a crown to avoid.",
                effects: { dynastic_security: -16, imperial_authority: -10 },
                memory_tags: ["electorate_stripped"] },
            ],
          },
        }],
      ["opt_fred_alt_cede_upper_palatinate", "Buy Maximilian off with the Upper Palatinate.",
        "Amberg and its iron mines go to Munich. The electoral hat stays in Heidelberg, somewhat lighter.",
        { imperial_authority: 8, fiscal_capacity: 4, dynastic_security: -8, confessional_legitimacy: -4 }, ["upper_palatinate_ceded", "electorate_kept"]],
    ],
  },
  {
    id: "card_fred_alt_edict",
    phase_id: "phase_restitution_overreach",
    date_label: "March 1629",
    title: "The Edict Reaches the Rhine",
    woodcut: "woodcuts/card_fred_restitution.svg",
    briefing:
      "The emperor's Edict of Restitution orders every church land secularized since 1552 returned to Catholic hands. In the Palatinate that means monasteries your grandfathers took, schools your Calvinist clergy run, and revenues your treasury cannot spare. Commissioners are already at work in Württemberg.",
    situation:
      "Lead the Protestant resistance, bargain for exemptions as a loyal elector, or comply.",
    requires_memory_tags: ["crown_declined"],
    context_links: [{ term: "Edict of Restitution", dossier_id: "dossier_edict_of_restitution" }],
    options: [
      ["opt_fred_alt_lead_opposition", "Lead the Protestant opposition to the Edict.",
        "Heidelberg becomes the voice of every threatened abbey-turned-school. The emperor marks you again.",
        { confessional_legitimacy: 10, estate_trust: 4, imperial_authority: -8, foreign_intervention_risk: 6 }, ["led_protestant_opposition"]],
      ["opt_fred_alt_edict_exemption", "Bargain quietly for exemptions as a loyal elector.",
        "The Palatine cases are 'deferred for review'. Your neighbours notice who was spared.",
        { imperial_authority: 6, dynastic_security: 4, confessional_legitimacy: -10, estate_trust: -2 }, ["edict_exemption"],
        { requires_memory_tags: ["electorate_kept"], hidden_when_unavailable: true }],
      ["opt_fred_alt_comply_edict", "Comply, and let the commissioners in.",
        "The monasteries return to the monks. The pulpits of the Palatinate preach against their own prince.",
        { imperial_authority: 8, dynastic_security: 6, confessional_legitimacy: -16, estate_trust: -8 }, ["edict_complied"]],
    ],
  },
  {
    id: "card_fred_alt_lion",
    phase_id: "phase_swedish_wallenstein_crisis",
    date_label: "1631",
    title: "The Lion of the North",
    woodcut: "woodcuts/card_fred_swedish.svg",
    briefing:
      "Gustavus Adolphus has landed in Pomerania and destroyed Tilly at Breitenfeld. In history you followed him as a crownless exile begging for your lands. Here you meet him as a sitting elector with an army, a treasury, and a vote.",
    situation:
      "Join the Swede as an equal, stand with Saxony in armed neutrality, or stand by the emperor.",
    requires_memory_tags: ["crown_declined"],
    context_links: [
      { term: "Gustavus Adolphus", dossier_id: "dossier_gustavus_adolphus" },
      { term: "Breitenfeld", dossier_id: "dossier_breitenfeld" },
    ],
    options: [
      ["opt_fred_alt_join_sweden", "Join Gustavus as an ally, not a client.",
        "The Swedish king embraces a prince who brings soldiers instead of debts. The Rhine becomes a Swedish front.",
        { confessional_legitimacy: 10, military_dependence: 6, foreign_intervention_risk: 12, devastation: 6, dynastic_security: -4 }, ["joined_sweden_as_elector"]],
      ["opt_fred_alt_leipzig_neutrality", "Stand with Saxony in armed neutrality.",
        "A third party of Protestant electors, armed and unbought. Neither the emperor nor the Swede can take you for granted.",
        { estate_trust: 8, imperial_authority: 2, foreign_intervention_risk: -4, confessional_legitimacy: -4 }, ["leipzig_neutrality"]],
      ["opt_fred_alt_loyal_emperor", "Stand by the emperor against the foreign king.",
        "You keep your oath to the Empire. Your preachers call it apostasy.",
        { imperial_authority: 10, dynastic_security: 6, confessional_legitimacy: -16, estate_trust: -8 }, ["loyal_to_emperor"]],
    ],
  },
  {
    id: "card_fred_alt_reckoning",
    phase_id: "phase_swedish_wallenstein_crisis",
    date_label: "November 1632",
    title: "The Elector's Reckoning",
    woodcut: "woodcuts/card_fred_death.svg",
    briefing:
      "In history you died at Mainz this month, a broken exile of thirty-six. Here the fever passes you by. Gustavus is dead at Lützen, the war is changing hands, and your son Charles Louis is fifteen. Whatever you have kept, he will inherit.",
    situation: "Settle what you leave him.",
    requires_memory_tags: ["crown_declined"],
    context_links: [{ term: "Lützen", dossier_id: "dossier_lutzen" }],
    options: [
      ["opt_fred_alt_secure_heir", "Secure the succession by an imperial confirmation.",
        "Vienna confirms Charles Louis's rights in return for your house's quiet. The line is safe; the cause is not its business.",
        { dynastic_security: 8, imperial_authority: 4, confessional_legitimacy: -6 }, ["heir_confirmed_by_emperor"]],
      ["opt_fred_alt_protestant_marriage", "Bind your heir to the Protestant cause by marriage and alliance.",
        "A Swedish or Brandenburg bride, a seat at the Protestant councils. Your son inherits a cause as well as a country.",
        { confessional_legitimacy: 8, foreign_intervention_risk: 4, imperial_authority: -4 }, ["heir_bound_to_cause"]],
    ],
  },
];

// ---------------------------------------------------------------------------
// B. Frederick wins or survives at White Mountain — "The Kingdom That Held"
// ---------------------------------------------------------------------------

const C_VIC = "claim_alt_fred_victory";
const WM_SURVIVED = ["white_mountain_won", "white_mountain_stalemate", "prague_held"];

// The contested battle and siege on the historical card.
{
  const eve = mustCard("card_fred_white_mountain_eve");
  const battle = eve.options.find((x) => x.id === "opt_fred_give_battle");
  const prepFactors = [
    { label: "The Union's regiments in the line", weight: 2, when: { all_of_tags: ["union_committed"] } },
    { label: "Bethlen's Transylvanian horse", weight: 2, when: { all_of_tags: ["bethlen_alliance"] } },
    { label: "Saxony kept out of the war", weight: 1, when: { all_of_tags: ["saxony_courted"] } },
    { label: "Saxony invading Lusatia", weight: -1, when: { all_of_tags: ["saxony_lost"] } },
    { label: "English and Dutch money", weight: 1, when: { all_of_tags: ["leaned_on_foreign_courts"] } },
    { label: "Estates fighting for their own charter", weight: 1, when: { all_of_tags: ["estates_confederation"] } },
    { label: "A king for all his subjects", weight: 1, when: { all_of_tags: ["coronation_conciliatory"] } },
    { label: "Lutherans and Catholics alienated by iconoclasm", weight: -1, when: { all_of_tags: ["calvinist_iconoclasm"] } },
    { label: "Mansfeld sitting out the battle at Pilsen", weight: -1, when: { all_of_tags: ["mansfeld_dependence"] } },
    { label: "The whole army concentrated in Bohemia", weight: 1, when: { all_of_tags: ["palatinate_left_exposed"] } },
    { label: "Regiments unpaid for months", weight: -2, when: { pressures: [{ pressure: "fiscal_capacity", max: 30 }] } },
    { label: "Mercenaries who answer only to themselves", weight: -1, when: { pressures: [{ pressure: "military_dependence", min: 72 }] } },
  ];
  battle.consequence = "You give battle on the White Mountain, on the high ground west of Prague.";
  battle.contest = {
    title: "The field at White Mountain",
    base_score: -5,
    factors: prepFactors,
    outcomes: [
      { id: "wm_won", label: "The Imperial Army Broken", prospect: "The odds favour you", min_score: 2,
        consequence: "Bethlen's horse turns Bucquoy's flank and the Union's foot holds the crest. By dusk the Catholic army is falling back on Rakovník with Tilly wounded. For the first time since the windows of 1618, the Habsburgs are the ones counting their dead.",
        effects: { dynastic_security: 18, imperial_authority: 6, estate_trust: 8, confessional_legitimacy: 6, devastation: -2 },
        memory_tags: ["white_mountain_won"] },
      { id: "wm_stalemate", label: "A Bloody Stalemate", prospect: "An even fight", min_score: -1,
        consequence: "The line bends and does not break. Both armies leave the hill at nightfall, bled white; the Catholic commanders will not try again before spring.",
        effects: { dynastic_security: 10, estate_trust: 4, devastation: 4 },
        memory_tags: ["white_mountain_stalemate"] },
      { id: "wm_lost", label: "Rout on the White Mountain", prospect: "The odds run against you",
        consequence: "In the event the army was broken in a single hour. Everything staked on one throw was lost on it.",
        memory_tags: ["white_mountain_lost"] },
    ],
  };
  const withdraw = eve.options.find((x) => x.id === "opt_fred_withdraw_prague");
  withdraw.consequence = "You pull the army back behind Prague's walls and dare them to begin a winter siege.";
  withdraw.contest = {
    title: "The winter siege of Prague",
    base_score: -3,
    factors: [
      { label: "Bethlen's relief army in Moravia", weight: 2, when: { all_of_tags: ["bethlen_alliance"] } },
      { label: "Saxony kept out of the war", weight: 1, when: { all_of_tags: ["saxony_courted"] } },
      { label: "Estates fighting for their own charter", weight: 1, when: { all_of_tags: ["estates_confederation"] } },
      { label: "A city that trusts its king", weight: 1, when: { all_of_tags: ["coronation_conciliatory"] } },
      { label: "Granaries bought and paid for", weight: 1, when: { pressures: [{ pressure: "fiscal_capacity", min: 40 }] } },
      { label: "A countryside already stripped bare", weight: -1, when: { pressures: [{ pressure: "devastation", min: 50 }] } },
    ],
    outcomes: [
      { id: "prague_held", label: "Prague Holds Through the Winter", prospect: "The city can hold", min_score: 1,
        consequence: "Tilly's army freezes in its lines while Bethlen's riders harry its supply. In February the besiegers draw off. The crown of a single winter has lasted two.",
        effects: { dynastic_security: 10, estate_trust: 4, devastation: 4 },
        memory_tags: ["prague_held"] },
      { id: "prague_falls", label: "The City Opens Its Gates", prospect: "The city cannot hold",
        consequence: "Ceding the field preserves a force for a week, not a war. With the country lost behind it, the city's council opens the gates and the army melts away.",
        effects: { dynastic_security: -6 },
        memory_tags: ["white_mountain_lost"] },
    ],
  };
}

excludeCards(
  [
    "card_fred_white_mountain_after", "card_fred_peripheries", "card_fred_ban", "card_fred_defend_rhine",
    "card_fred_heidelberg", "card_fred_spanish_offer", "card_fred_transfer", "card_fred_exile_court",
    "card_fred_danish", "card_fred_restitution", "card_fred_swedish", "card_fred_gustavus_terms", "card_fred_death",
  ],
  ...WM_SURVIVED,
);

const victoryArc = [
  {
    id: "card_fred_alt_field_is_yours",
    phase_id: "phase_bohemian_revolt",
    date_label: "November 1620",
    title: "The Field Is Yours",
    woodcut: "woodcuts/card_fred_white_mountain_after.svg",
    briefing:
      "The Catholic army has fallen back from Prague. Bethlen's envoys urge you on to Vienna while the Habsburgs are reeling; Anhalt urges you to dig in for the counterstroke that must come; your English father-in-law urges you to talk.",
    situation: "A victory is a beginning, not a settlement. What do you make of it?",
    requires_any_memory_tags: WM_SURVIVED,
    memory_variants: [
      { required_memory_tags: ["prague_held"], title: "The Siege Is Lifted",
        briefing: "The besiegers have drawn off from Prague in the thaw, leaving their dead in the frozen lines. Bethlen's envoys urge you on to Vienna while the Habsburgs are reeling; Anhalt urges you to dig in for the counterstroke that must come; your English father-in-law urges you to talk." },
      { required_memory_tags: ["white_mountain_stalemate"], title: "Neither Side Broken",
        briefing: "Both armies left the White Mountain bled white, and the Catholic commanders have gone into winter quarters. Bethlen's envoys urge a winter march on Vienna; Anhalt urges you to dig in for the spring; your English father-in-law urges you to talk." },
    ],
    context_links: [
      { term: "Bethlen", dossier_id: "dossier_bethlen_gabor" },
      { term: "Habsburgs", dossier_id: "dossier_ferdinand_ii" },
    ],
    options: [
      ["opt_fred_alt_march_vienna", "March on Vienna with Bethlen while the Habsburgs reel.",
        "Bohemian and Transylvanian columns cross into Austria for the second time in two years.",
        { confessional_legitimacy: 8, military_dependence: 8, devastation: 8, imperial_authority: -10 }, ["march_on_vienna"],
        {
          contest: {
            title: "Before the gates of Vienna",
            base_score: -3,
            factors: [
              { label: "Bethlen's army joins the march", weight: 2, when: { all_of_tags: ["bethlen_alliance"] } },
              { label: "A field victory, not a draw", weight: 2, when: { all_of_tags: ["white_mountain_won"] } },
              { label: "The Union's regiments", weight: 1, when: { all_of_tags: ["union_committed"] } },
              { label: "Pay for a winter campaign", weight: 1, when: { pressures: [{ pressure: "fiscal_capacity", min: 40 }] } },
              { label: "Saxony on your northern flank", weight: -1, when: { all_of_tags: ["saxony_lost"] } },
            ],
            outcomes: [
              { id: "vienna_terms", label: "Ferdinand Sues for Terms", prospect: "Vienna may break", min_score: 1,
                consequence: "With Bethlen's horse in the Marchfeld and your guns before the walls, the emperor's council chooses terms over a siege. Bohemia's crown is recognised as yours — on paper, at a price, but in Ferdinand's own hand.",
                effects: { dynastic_security: 10, imperial_authority: 6, estate_trust: 6 },
                memory_tags: ["vienna_terms"] },
              { id: "vienna_repulsed", label: "Repulsed Before Vienna", prospect: "Vienna will hold",
                consequence: "The walls hold, the Danube floods, and the army that won on the White Mountain loses a third of its strength to cold and desertion on the road home.",
                effects: { dynastic_security: -8, devastation: 6, military_dependence: 6 },
                memory_tags: ["vienna_repulsed"] },
            ],
          },
        }],
      ["opt_fred_alt_peace_strength", "Offer the emperor peace from strength.",
        "Your envoys carry generous words and hard terms: the Letter of Majesty upheld, Bohemia's election respected, the Palatinate untouched.",
        { imperial_authority: 8, dynastic_security: 6, confessional_legitimacy: -6, estate_trust: -4 }, ["peace_from_strength"]],
      ["opt_fred_alt_consolidate", "Consolidate Bohemia and fortify the passes.",
        "You spend the winter building the kingdom you were elected to rule: magazines, militia, and the Moravian and Silesian estates bound in.",
        { estate_trust: 8, dynastic_security: 4, military_dependence: 2, fiscal_capacity: -8 }, ["consolidate_bohemia"]],
    ],
  },
  {
    id: "card_fred_alt_madrid",
    phase_id: "phase_palatinate_consolidation",
    date_label: "1621",
    title: "Madrid Doubles the Stake",
    woodcut: "woodcuts/card_fred_two_fronts.svg",
    briefing:
      "The truce between Spain and the Dutch expires this spring, and Madrid has decided that the Habsburg cause in Germany cannot be allowed to lose. Spinola's tercios already hold the west bank of your Rhine homeland. The Dutch, about to fight Spain themselves, offer you an alliance; Spain offers recognition at a price.",
    situation: "Make your war part of the Dutch war, pay Spain's price, or trust England to mediate.",
    requires_any_memory_tags: WM_SURVIVED,
    context_links: [
      { term: "truce", dossier_id: "dossier_twelve_years_truce" },
      { term: "Spinola", dossier_id: "dossier_spanish_road" },
    ],
    options: [
      ["opt_fred_alt_dutch_alliance", "Ally openly with the Dutch Republic.",
        "The Hague sends money and engineers; Spain now has two Protestant enemies who share a river.",
        { foreign_intervention_risk: 10, fiscal_capacity: 6, confessional_legitimacy: 6, military_dependence: 4 }, ["dutch_alliance_king"]],
      ["opt_fred_alt_cede_crossings", "Cede the Rhine crossings to Spain in return for recognition in Bohemia.",
        "Spain's road through your homeland becomes Spain's by treaty. Madrid stops arming your enemies in Prague.",
        { imperial_authority: 8, foreign_intervention_risk: -4, dynastic_security: -6, confessional_legitimacy: -10 }, ["rhine_crossings_ceded"]],
      ["opt_fred_alt_english_mediation", "Put your trust in King James's mediation.",
        "English ambassadors shuttle between Madrid, Vienna and Prague, promising much.",
        { imperial_authority: 4, foreign_intervention_risk: 6, estate_trust: -2, confessional_legitimacy: -2 }, ["english_mediation"]],
    ],
  },
  {
    id: "card_fred_alt_wenceslas",
    phase_id: "phase_palatinate_consolidation",
    date_label: "1621",
    title: "The Crown of St. Wenceslas",
    woodcut: "woodcuts/card_fred_coronation.svg",
    briefing:
      "A kingdom that has beaten the Habsburgs must now be governed. Bohemia is Utraquist, Lutheran, Brethren, Catholic and — at court — Calvinist. The estates want their confederation's charter honoured; your court preacher Scultetus wants a Reformed kingdom; the surviving Catholic lords want to know whether they still have a country.",
    situation: "Choose the religious settlement of the kingdom.",
    requires_any_memory_tags: WM_SURVIVED,
    context_links: [
      { term: "confederation", dossier_id: "dossier_bohemian_estates" },
      { term: "Letter of Majesty", dossier_id: "dossier_letter_of_majesty" },
    ],
    options: [
      ["opt_fred_alt_toleration", "A confederation of toleration — Catholics included.",
        "Prague becomes the most tolerant capital in Christendom, and the most argued-over.",
        { estate_trust: 10, imperial_authority: 6, confessional_legitimacy: -8 }, ["bohemian_toleration"]],
      ["opt_fred_alt_reformed_kingdom", "A Reformed kingdom on the Heidelberg model.",
        "The images come down in every royal church. The Calvinist world rejoices; the Lutheran world does not.",
        { confessional_legitimacy: 10, estate_trust: -12, devastation: 4 }, ["bohemian_calvinist_reform"]],
      ["opt_fred_alt_majesty_kept", "Rule by the Letter of Majesty, word for word.",
        "You become the guarantor of the very charter the revolt was fought for. It satisfies everyone a little.",
        { estate_trust: 6, imperial_authority: 2, confessional_legitimacy: 2, fiscal_capacity: -4 }, ["letter_of_majesty_kept"]],
    ],
  },
  {
    id: "card_fred_alt_recognition",
    phase_id: "phase_palatinate_consolidation",
    date_label: "1622",
    title: "Recognition",
    woodcut: "woodcuts/card_fred_saxony.svg",
    briefing:
      "A crown held is not yet a crown acknowledged. The electors of Saxony and Brandenburg must decide whether the King of Bohemia sits among them — for the Bohemian crown carries an electoral vote — or remains a usurper in imperial law.",
    situation: "Seek the electors' recognition, or rule Bohemia outside the Empire altogether.",
    requires_any_memory_tags: WM_SURVIVED,
    context_links: [
      { term: "electors", dossier_id: "dossier_imperial_electors" },
      { term: "Saxony", dossier_id: "dossier_john_george_saxony" },
    ],
    options: [
      ["opt_fred_alt_seek_recognition", "Seek recognition as King and Elector of Bohemia.",
        "Your envoys go to Dresden and Berlin with the case for a lawful, elected king.",
        { imperial_authority: 2, estate_trust: 2, fiscal_capacity: -4, confessional_legitimacy: -2 }, ["sought_recognition"],
        {
          contest: {
            title: "The electors' verdict",
            base_score: -2,
            factors: [
              { label: "Saxony courted before the war", weight: 2, when: { all_of_tags: ["saxony_courted"] } },
              { label: "Ferdinand's own hand on the terms", weight: 2, when: { all_of_tags: ["vienna_terms"] } },
              { label: "A tolerant settlement in Prague", weight: 1, when: { any_of_tags: ["bohemian_toleration", "letter_of_majesty_kept"] } },
              { label: "You offered peace from strength", weight: 1, when: { all_of_tags: ["peace_from_strength"] } },
              { label: "Calvinist zeal that frightens Lutherans", weight: -1, when: { any_of_tags: ["calvinist_iconoclasm", "bohemian_calvinist_reform"] } },
              { label: "Standing in imperial law", weight: 1, when: { pressures: [{ pressure: "imperial_authority", min: 50 }] } },
            ],
            outcomes: [
              { id: "recognized", label: "King and Elector", prospect: "The electors lean your way", min_score: 1,
                consequence: "Dresden and Berlin acknowledge the elected King of Bohemia. The emperor is outvoted in his own college — and you hold two electoral votes, the Palatine and the Bohemian.",
                effects: { imperial_authority: 12, dynastic_security: 8 },
                memory_tags: ["kingship_recognized"] },
              { id: "refused", label: "A Usurper in Law", prospect: "The electors lean against you",
                consequence: "The Lutheran electors will not legitimise a Calvinist who took a Habsburg crown. You remain a king in Prague and a rebel in Regensburg.",
                effects: { imperial_authority: -6, foreign_intervention_risk: 4 },
                memory_tags: ["recognition_refused"] },
            ],
          },
        }],
      ["opt_fred_alt_outside_reich", "Rule Bohemia as a kingdom outside the Empire.",
        "Bohemia withdraws its vote and its loyalty from the Reich. Bold, clean, and an open invitation to every Catholic army in Germany.",
        { confessional_legitimacy: 4, estate_trust: 4, imperial_authority: -10, foreign_intervention_risk: 8 }, ["bohemia_outside_reich"]],
    ],
  },
  {
    id: "card_fred_alt_counterstroke",
    phase_id: "phase_palatinate_consolidation",
    date_label: "1623",
    title: "The Habsburg Counterstroke",
    woodcut: "woodcuts/card_fred_white_mountain_eve.svg",
    briefing:
      "Spain and Bavaria have spent two years and two treasuries rebuilding. Now Tilly comes again from the west and the Spanish from the Rhine, while Ferdinand raises a new army in Austria. This is the war history fought in 1620, three years late and on your ground.",
    situation: "Meet them in the field, or negotiate a partition before they strike.",
    requires_any_memory_tags: WM_SURVIVED,
    excludes_memory_tags: ["vienna_terms"],
    context_links: [
      { term: "Tilly", dossier_id: "dossier_tilly" },
      { term: "Bavaria", dossier_id: "dossier_maximilian_bavaria" },
    ],
    options: [
      ["opt_fred_alt_meet_counterstroke", "Meet them in the field.",
        "The kingdom's army marches out to fight for the kingdom.",
        { estate_trust: 2, confessional_legitimacy: 4, devastation: 8, fiscal_capacity: -6 }, ["met_counterstroke"],
        {
          contest: {
            title: "The war for Bohemia, 1623",
            base_score: -3,
            factors: [
              { label: "Recognised king and elector", weight: 2, when: { all_of_tags: ["kingship_recognized"] } },
              { label: "The Dutch at Spain's back", weight: 2, when: { all_of_tags: ["dutch_alliance_king"] } },
              { label: "Spain bought off at the Rhine", weight: 1, when: { all_of_tags: ["rhine_crossings_ceded"] } },
              { label: "Bethlen's horse", weight: 1, when: { all_of_tags: ["bethlen_alliance"] } },
              { label: "Passes fortified, estates bound in", weight: 1, when: { all_of_tags: ["consolidate_bohemia"] } },
              { label: "Subjects with a stake in the kingdom", weight: 1, when: { any_of_tags: ["bohemian_toleration", "letter_of_majesty_kept"] } },
              { label: "A kingdom outside the Empire's law", weight: -1, when: { all_of_tags: ["bohemia_outside_reich"] } },
              { label: "An army bled at Vienna", weight: -1, when: { all_of_tags: ["vienna_repulsed"] } },
              { label: "A country already ravaged", weight: -1, when: { pressures: [{ pressure: "devastation", min: 60 }] } },
              { label: "An empty war chest", weight: -2, when: { pressures: [{ pressure: "fiscal_capacity", max: 30 }] } },
              { label: "A full war chest", weight: 1, when: { pressures: [{ pressure: "fiscal_capacity", min: 45 }] } },
            ],
            outcomes: [
              { id: "counterstroke_beaten", label: "The Habsburgs Turned Back", prospect: "The odds favour you", min_score: 2,
                consequence: "Tilly is held on the Eger and the Spanish never cross the Main. By autumn Madrid is counting what Germany has cost it, and Vienna begins to speak of a peace among equals.",
                effects: { dynastic_security: 12, imperial_authority: 6, devastation: -2 },
                memory_tags: ["counterstroke_beaten"] },
              { id: "partition_war", label: "A Peace of Exhaustion", prospect: "An even fight", min_score: 0,
                consequence: "Neither side can finish the other. The armies stop where their money runs out: Bohemia proper is yours, Moravia and Silesia go back to the Habsburgs.",
                effects: { dynastic_security: 4, devastation: 6 },
                memory_tags: ["partition_peace"] },
              { id: "kingdom_overrun", label: "Bohemia Overrun at Last", prospect: "The odds run against you",
                consequence: "The kingdom history took in an hour takes three years to fall, but it falls. You leave Prague the way the Winter King did — only later, and with more graves behind you.",
                effects: { dynastic_security: -18, devastation: 10, imperial_authority: -6 },
                memory_tags: ["kingdom_overrun"] },
            ],
          },
        }],
      ["opt_fred_alt_negotiate_partition", "Negotiate a partition before they strike.",
        "You give up Moravia and Silesia to keep Bohemia and the Palatinate. The estates of the lost lands call it betrayal.",
        { dynastic_security: 6, imperial_authority: 6, confessional_legitimacy: -8, estate_trust: -6 }, ["negotiated_partition", "partition_peace"]],
    ],
  },
  {
    id: "card_fred_alt_kingdom_settlement",
    phase_id: "phase_danish_wallenstein",
    date_label: "1625",
    title: "The Bohemian Settlement",
    woodcut: "woodcuts/card_fred_estates.svg",
    briefing:
      "For the first time in seven years no army is marching on Prague. The estates meet to settle what kind of kingdom has survived: an elective crown bound by the confederation's charter, as they intended — or a hereditary monarchy for the house of Wittelsbach, as kings always intend.",
    situation: "Settle the constitution you leave behind.",
    requires_any_memory_tags: WM_SURVIVED,
    excludes_memory_tags: ["kingdom_overrun"],
    context_links: [{ term: "estates", dossier_id: "dossier_bohemian_estates" }],
    options: [
      ["opt_fred_alt_elective_charter", "Swear again to the elective charter.",
        "Your son will have to be elected like you. The estates trust you completely, and your heirs not at all.",
        { estate_trust: 10, dynastic_security: -6, imperial_authority: 2 }, ["elective_charter_sworn"]],
      ["opt_fred_alt_hereditary", "Make the crown hereditary in your house.",
        "The estates vote it with long faces. Charles Louis will be king by right, not by consent.",
        { dynastic_security: 10, estate_trust: -10, confessional_legitimacy: 2 }, ["hereditary_crown"]],
    ],
  },
];

// ---------------------------------------------------------------------------
// C. Ferdinand makes the 1618 mediation hold — "The War That Never Was"
// ---------------------------------------------------------------------------

const C_COMP = "claim_alt_ferd_compromise";
{
  const channel = mustCard("card_1618_mediation_channel");
  const accept = channel.options.find((x) => x.id === "opt_accept_narrow_mediation");
  accept.consequence =
    "You put your name to a narrow settlement: the directors to disarm, the royal authority to stand, the disputed churches to go before mixed commissioners.";
  accept.contest = {
    title: "Whether the settlement holds",
    base_score: -4,
    factors: [
      { label: "You upheld the Letter of Majesty in 1609", weight: 1, when: { all_of_tags: ["letter_majesty_broad"] } },
      { label: "The disputed closures suspended in 1617", weight: 2, when: { all_of_tags: ["bohemian_controlled_clarification"] } },
      { label: "Klesl's moderates trusted since 1617", weight: 1, when: { all_of_tags: ["klesl_moderation_open"] } },
      { label: "Augsburg treated as a living compact", weight: 1, when: { all_of_tags: ["augsburg_consultation"] } },
      { label: "A compact sought with your own estates", weight: 1, when: { all_of_tags: ["styrian_estate_compact"] } },
      { label: "The rising treated as a matter for law", weight: 1, when: { all_of_tags: ["bohemian_frame_legal"] } },
      { label: "Talks offered on the Letter's articles", weight: 1, when: { all_of_tags: ["mediation_open"] } },
      { label: "The strict line of 1617 remembered", weight: -2, when: { all_of_tags: ["bohemian_strict_enforcement"] } },
      { label: "The defenestrators branded traitors", weight: -1, when: { all_of_tags: ["bohemian_frame_rebellion"] } },
      { label: "Estates who still trust your word", weight: 1, when: { pressures: [{ pressure: "estate_trust", min: 45 }] } },
      { label: "Zealots at court who will sabotage it", weight: -1, when: { pressures: [{ pressure: "confessional_legitimacy", min: 80 }] } },
      { label: "The Catholic party in open revolt against the deal", weight: -3, when: { pressures: [{ pressure: "confessional_legitimacy", max: 40 }] } },
      { label: "A crown too weak to guarantee its word", weight: -2, when: { pressures: [{ pressure: "imperial_authority", max: 45 }] } },
    ],
    outcomes: [
      { id: "compromise_holds", label: "The Prague Compromise", prospect: "The settlement can hold", min_score: 1,
        consequence: "It holds. Thurn's regiments are paid off and sent home, the defenestrators go into a comfortable exile, and the Letter of Majesty is read aloud in the Prague Castle with your seal beneath it. There will be no Bohemian crown to offer anyone.",
        effects: { estate_trust: 8, foreign_intervention_risk: -6, devastation: -4, confessional_legitimacy: -4 },
        memory_tags: ["bohemian_compromise"] },
      { id: "compromise_fails", label: "The Talks Collapse", prospect: "The settlement will not hold",
        consequence: "The moderates gain words to carry home — but neither the directors nor the Catholic party get the victory each promised its friends, and both begin to look past the table.",
        memory_tags: ["mediation_collapsed"] },
    ],
  };
}

const ferdWarCards = [
  "card_1619_imperial_election", "card_1619_frankfurt_coronation", "card_1620_bavarian_army",
  "card_1620_saxon_question", "card_1620_march_on_prague", "card_1620_white_mountain_aftermath",
  "card_1621_blood_court", "card_1621_confiscations", "card_1621_spanish_rhine", "card_1622_league_finance",
  "card_1621_ban_of_frederick", "card_1622_palatine_settlement", "card_1623_electoral_transfer",
  "card_1623_peace_feelers", "card_1625_lower_saxon_neutrality", "card_1625_wallenstein_army",
  "card_1627_palatine_peace_opening", "card_1627_restoration_mandates", "card_1629_lubeck_peace",
  "card_1629_restitution_edict", "card_1630_regensburg_wallenstein", "card_1631_intervention_crisis",
  "card_1631_saxon_break", "card_1632_recall_wallenstein", "card_1635_prague_peace",
  "card_1637_ferdinand_iii_election", "card_1637_ferdinand_death",
];
excludeCards(ferdWarCards, "bohemian_compromise");

const compromiseArc = [
  {
    id: "card_alt_1619_quiet_election",
    phase_id: "phase_bohemian_revolt",
    date_label: "August 1619",
    title: "An Uncontested Crown",
    woodcut: "woodcuts/card_1619_imperial_election.svg",
    briefing:
      "Matthias is dead, and the electors gather at Frankfurt with no rebel king in Prague to complicate the count. Your election is all but certain. What remains is the price: the capitulation every emperor swears, and what you choose to write into it.",
    situation: "The electors want to know what kind of emperor they are getting.",
    requires_memory_tags: ["bohemian_compromise"],
    context_links: [{ term: "electors", dossier_id: "dossier_imperial_electors" }],
    options: [
      ["opt_alt_parity_capitulation", "Swear a capitulation promising confessional parity in the courts.",
        "The Protestant electors vote for you with something like warmth. Rome writes to ask what you meant by it.",
        { estate_trust: 8, imperial_authority: 4, confessional_legitimacy: -8 }, ["parity_capitulation"]],
      ["opt_alt_quiet_program", "Swear the usual terms and pursue the Catholic program quietly.",
        "The election is smooth. The bishops know what you intend; the Lutherans suspect it.",
        { confessional_legitimacy: 6, imperial_authority: 4, estate_trust: -4, foreign_intervention_risk: 2 }, ["quiet_catholic_program"]],
      ["opt_alt_aulic_council", "Use the crown to strengthen the Aulic Council's jurisdiction.",
        "Imperial justice will run from Vienna now, not Speyer. Efficient, Catholic in its staffing, and resented.",
        { imperial_authority: 8, estate_trust: -6, fiscal_capacity: -4 }, ["aulic_council_strengthened"]],
    ],
  },
  {
    id: "card_alt_1621_madrid_debt",
    phase_id: "phase_palatinate_consolidation",
    date_label: "1621",
    title: "Madrid Calls the Debt",
    woodcut: "woodcuts/card_1621_spanish_rhine.svg",
    briefing:
      "The Dutch truce has expired, and Madrid remembers the Oñate compact: Spain stood aside for your succession in return for the Habsburg fiefs in Alsace and a free road to Flanders. You no longer need Spanish tercios in Bohemia. Spain still needs its road.",
    situation: "Pay the family debt, refuse it, or pay it in part.",
    requires_memory_tags: ["bohemian_compromise"],
    context_links: [
      { term: "Oñate compact", dossier_id: "dossier_onate_treaty" },
      { term: "Dutch truce", dossier_id: "dossier_twelve_years_truce" },
    ],
    options: [
      ["opt_alt_onate_honored", "Honour Oñate: Alsace to Spain and the road open.",
        "The Spanish Habsburgs are bound to you again. So, in the eyes of every Protestant prince on the Rhine, is their war.",
        { dynastic_security: 8, confessional_legitimacy: 4, foreign_intervention_risk: 10, estate_trust: -6 }, ["onate_honored"]],
      ["opt_alt_onate_refused", "Refuse: the Empire is not Spain's corridor.",
        "Madrid is furious and the Rhineland grateful. You have chosen the Empire over the family.",
        { imperial_authority: 4, estate_trust: 4, foreign_intervention_risk: -6, dynastic_security: -8 }, ["onate_refused"]],
      ["opt_alt_passage_only", "Let Spanish troops pass, but keep Alsace.",
        "A half-payment Madrid accepts with bad grace and the Palatinate watches with worse.",
        { foreign_intervention_risk: 6, dynastic_security: 2, confessional_legitimacy: 2, estate_trust: -2 }, ["spanish_passage_only"]],
    ],
  },
  {
    id: "card_alt_1622_palatine_restless",
    phase_id: "phase_palatinate_consolidation",
    date_label: "1622",
    title: "The Palatine Restless",
    woodcut: "woodcuts/card_1622_palatine_settlement.svg",
    briefing:
      "Frederick V never got his crown, and he has not forgiven anyone for it. From Heidelberg he courts the Dutch, the Danes and every disappointed Calvinist in the Empire. Maximilian of Bavaria watches him with an appetite, and offers to keep him honest — at the usual price.",
    situation: "Win the Palatine over, check him with Bavaria, or bury him in lawsuits.",
    requires_memory_tags: ["bohemian_compromise"],
    context_links: [
      { term: "Frederick V", dossier_id: "dossier_frederick_v" },
      { term: "Maximilian of Bavaria", dossier_id: "dossier_maximilian_bavaria" },
    ],
    options: [
      ["opt_alt_palatine_reconciled", "Win him over: honours, a marriage, a voice at court.",
        "The Winter King who never was becomes an awkward ally. It costs money and some Catholic patience.",
        { estate_trust: 6, foreign_intervention_risk: -4, confessional_legitimacy: -4, fiscal_capacity: -4 }, ["palatine_reconciled"]],
      ["opt_alt_bavarian_alignment", "Let Maximilian build a Catholic counterweight on the Rhine.",
        "League regiments settle into quarters near the Palatine border. Frederick protests; Munich smiles.",
        { confessional_legitimacy: 6, military_dependence: 6, estate_trust: -6 }, ["bavarian_alignment"]],
      ["opt_alt_palatine_lawfare", "Pursue him through the courts instead of the field.",
        "A dozen suits against the Palatine before the Aulic Council. Slow, legal, and infuriating.",
        { imperial_authority: 4, foreign_intervention_risk: 2, estate_trust: -4 }, ["palatine_lawfare"]],
    ],
  },
  {
    id: "card_alt_1625_hereditary_lands",
    phase_id: "phase_danish_wallenstein",
    date_label: "1624–1627",
    title: "The Counter-Reformation at Home",
    woodcut: "woodcuts/card_1627_restoration_mandates.svg",
    briefing:
      "Without a war to win, the restoration of the faith in your own Austrian and Bohemian lands must proceed by law, patience and pressure. The Jesuits want the Styrian method everywhere; your treasurers want quiet nobles who pay their taxes; the Letter of Majesty still stands in Bohemia, because you signed it again.",
    situation: "Set the pace of re-Catholicisation in the hereditary lands.",
    requires_memory_tags: ["bohemian_compromise"],
    context_links: [
      { term: "Styrian method", dossier_id: "dossier_inner_austria" },
      { term: "Letter of Majesty", dossier_id: "dossier_letter_of_majesty" },
    ],
    options: [
      ["opt_alt_hereditary_hard", "The Styrian method in Upper and Lower Austria.",
        "Reform commissions ride with soldiers behind them. In Upper Austria the peasants begin to talk of muskets.",
        { confessional_legitimacy: 10, imperial_authority: 4, estate_trust: -10, devastation: 6 }, ["hereditary_recatholicization"]],
      ["opt_alt_hereditary_gradual", "Gradually, by appointment and patronage.",
        "A Catholic court, a Catholic bureaucracy, and Lutheran nobles left alone for a generation.",
        { confessional_legitimacy: 4, estate_trust: -2, fiscal_capacity: -2 }, ["gradual_recatholicization"]],
      ["opt_alt_noble_toleration", "Leave the Protestant nobility its faith in return for its taxes.",
        "The estates vote supply without a quarrel for the first time in a decade. Your confessor does not speak to you for a week.",
        { estate_trust: 8, fiscal_capacity: 4, confessional_legitimacy: -10 }, ["noble_toleration"]],
    ],
  },
  {
    id: "card_alt_1628_mantua",
    phase_id: "phase_restitution_overreach",
    date_label: "1628",
    title: "The Mantuan Succession",
    woodcut: "woodcuts/card_1629_lubeck_peace.svg",
    briefing:
      "The last Gonzaga duke is dead. France backs the Duke of Nevers; Spain wants Mantua and Montferrat in friendlier hands. Both are imperial fiefs, so the judgement is yours — and so, if you want it, is the army to enforce it.",
    situation: "Judge, intervene, or sequester.",
    requires_memory_tags: ["bohemian_compromise"],
    context_links: [
      { term: "Mantua", dossier_id: "dossier_mantuan_succession" },
      { term: "France", dossier_id: "dossier_french_crown" },
    ],
    options: [
      ["opt_alt_mantua_army", "Send an imperial army over the Alps.",
        "Imperial troops in Lombardy for the first time in a century. Richelieu takes note, and begins writing to Stockholm.",
        { imperial_authority: 6, confessional_legitimacy: 2, fiscal_capacity: -10, foreign_intervention_risk: 12 }, ["mantua_army"]],
      ["opt_alt_mantua_nevers", "Invest Nevers, and keep France quiet.",
        "A just ruling and a French grandee in Mantua. Madrid calls it treason within the family.",
        { foreign_intervention_risk: -8, imperial_authority: 4, dynastic_security: -4 }, ["mantua_nevers"]],
      ["opt_alt_mantua_sequestered", "Sequester the duchies pending judgement.",
        "Commissioners hold Mantua for the Empire while lawyers argue. Nobody is happy; nobody marches.",
        { imperial_authority: 2, estate_trust: 2, foreign_intervention_risk: 4, fiscal_capacity: -2 }, ["mantua_sequestered"]],
    ],
  },
  {
    id: "card_alt_1630_swede_looks_south",
    phase_id: "phase_swedish_wallenstein_crisis",
    date_label: "1630",
    title: "The Swede Looks South",
    woodcut: "woodcuts/card_1631_intervention_crisis.svg",
    briefing:
      "Gustavus Adolphus has made his truce with Poland and has an army with nothing to do. In history the Catholic armies on the Baltic, the Edict and the cries of the German Protestants gave him his cause. Here there is no imperial army on the Baltic and no Edict. Whether he comes depends on what Germany looks like from Stockholm.",
    situation: "Keep the Baltic quiet, or prepare for him to come anyway.",
    requires_memory_tags: ["bohemian_compromise"],
    context_links: [
      { term: "Gustavus Adolphus", dossier_id: "dossier_gustavus_adolphus" },
      { term: "Stockholm", dossier_id: "dossier_swedish_crown" },
    ],
    options: [
      ["opt_alt_keep_baltic_quiet", "Give him no cause: reassure the Protestant north.",
        "Envoys to Dresden, Berlin and Stockholm with guarantees for the Lutheran estates.",
        { estate_trust: 4, foreign_intervention_risk: -4, confessional_legitimacy: -4 }, ["baltic_reassured"],
        {
          contest: {
            title: "Whether Sweden comes",
            base_score: -2,
            factors: [
              { label: "Parity sworn in your capitulation", weight: 2, when: { all_of_tags: ["parity_capitulation"] } },
              { label: "The Palatine reconciled", weight: 2, when: { all_of_tags: ["palatine_reconciled"] } },
              { label: "Protestant nobles left their faith", weight: 1, when: { all_of_tags: ["noble_toleration"] } },
              { label: "Re-Catholicisation by force at home", weight: -2, when: { all_of_tags: ["hereditary_recatholicization"] } },
              { label: "Spain's army on the Rhine", weight: -1, when: { all_of_tags: ["onate_honored"] } },
              { label: "French money for Sweden after Mantua", weight: -2, when: { all_of_tags: ["mantua_army"] } },
              { label: "Foreign courts already alarmed", weight: -2, when: { pressures: [{ pressure: "foreign_intervention_risk", min: 60 }] } },
              { label: "Estates who trust the emperor", weight: 1, when: { pressures: [{ pressure: "estate_trust", min: 55 }] } },
            ],
            outcomes: [
              { id: "swede_home", label: "Sweden Turns East Again", prospect: "He has no cause to come", min_score: 1,
                consequence: "Gustavus weighs a German war with no German allies to call him in, and turns his army back toward Riga. The Lion of the North will make his name against the Poles and the Russians instead.",
                effects: { foreign_intervention_risk: -8, dynastic_security: 4 },
                memory_tags: ["swede_stays_home"] },
              { id: "swede_lands", label: "Gustavus Lands Anyway", prospect: "He will come regardless",
                consequence: "In July 1630 Swedish ships put an army ashore at Peenemünde. A war you avoided in 1618 has found you anyway, twelve years later and from the north.",
                effects: { foreign_intervention_risk: 8, devastation: 4 },
                memory_tags: ["swedish_landing_alt"] },
            ],
          },
        }],
      ["opt_alt_garrison_pomerania", "Pre-empt him: garrison Pomerania with an imperial army.",
        "Imperial regiments march north to hold the Baltic ports — exactly the provocation history says brought him.",
        { imperial_authority: 4, military_dependence: 10, foreign_intervention_risk: 8, fiscal_capacity: -6 }, ["pomerania_garrisoned", "swedish_landing_alt"]],
    ],
  },
  {
    id: "card_alt_1631_war_arrives",
    phase_id: "phase_swedish_wallenstein_crisis",
    date_label: "1631",
    title: "A Postponed War Arrives",
    woodcut: "woodcuts/card_1625_wallenstein_army.svg",
    briefing:
      "The Swedes are in Pomerania and the Protestant north is deciding whether to welcome them. You have no veteran army: there was no war to build one. Wallenstein, a rich Bohemian contractor with no battles to his name in this history, offers to raise one at his own cost — on his own terms.",
    situation: "Raise an army, lean on the League, or negotiate.",
    requires_memory_tags: ["swedish_landing_alt"],
    context_links: [
      { term: "Wallenstein", dossier_id: "dossier_wallenstein" },
      { term: "League", dossier_id: "dossier_catholic_league" },
    ],
    options: [
      ["opt_alt_hire_wallenstein", "Hire Wallenstein's contribution army.",
        "Twenty thousand men by spring, paid by the lands they stand in. The war you avoided now has its instrument.",
        { military_dependence: 14, imperial_authority: 4, fiscal_capacity: 4, estate_trust: -6, devastation: 6 }, ["alt_wallenstein_hired"]],
      ["opt_alt_league_army", "Let Tilly and the League carry the war.",
        "Maximilian's army marches north. Bavaria's price will be named later.",
        { military_dependence: 6, confessional_legitimacy: 4, estate_trust: -4, devastation: 4 }, ["alt_league_army"]],
      ["opt_alt_swedish_terms", "Negotiate with Gustavus through Saxony.",
        "A foreign king treats with the emperor on German soil. Humiliating, and perhaps cheap.",
        { foreign_intervention_risk: -6, estate_trust: 6, imperial_authority: -6, confessional_legitimacy: -6 }, ["alt_swedish_terms"]],
    ],
  },
  {
    id: "card_alt_1636_peaceful_succession",
    phase_id: "phase_prague_succession",
    date_label: "1636",
    title: "A Crown for the Son",
    woodcut: "woodcuts/card_1637_ferdinand_iii_election.svg",
    briefing:
      "Your health is failing and the electors gather at Regensburg to choose your son King of the Romans. There was no Bohemian war, no Wallenstein, no Edict; the college meets in a mood of tired goodwill. Even so, every election has its price.",
    situation: "Secure the succession, buy unanimity, or wait.",
    requires_memory_tags: ["bohemian_compromise"],
    context_links: [{ term: "electors", dossier_id: "dossier_imperial_electors" }],
    options: [
      ["opt_alt_secure_son", "Secure Ferdinand III's election now.",
        "Your son is King of the Romans before the year is out.",
        { dynastic_security: 14, imperial_authority: 2, fiscal_capacity: -4, estate_trust: -2 }, ["ferdinand_iii_elected"]],
      ["opt_alt_buy_unanimity", "Buy a unanimous vote with wider guarantees.",
        "Every elector signs. Every elector has written something into the bargain.",
        { dynastic_security: 10, estate_trust: 8, imperial_authority: -6 }, ["succession_broad_capitulation"]],
      ["opt_alt_delay_son", "Delay; the dynasty can afford to wait.",
        "Perhaps. Every fever in the emperor's chamber now carries a constitutional meaning.",
        { imperial_authority: 2, fiscal_capacity: 3, dynastic_security: -12 }, ["succession_delayed"]],
    ],
  },
  {
    id: "card_alt_1637_death_in_peace",
    phase_id: "phase_prague_succession",
    date_label: "February 1637",
    title: "The Emperor Dies",
    woodcut: "woodcuts/card_1637_ferdinand_death.svg",
    briefing:
      "On the fifteenth of February 1637, in his bed in Vienna, the old emperor's reign comes to its end. He averted the war that history named for thirty years — or met a smaller one late. Bohemia kept its Letter; the Palatine kept his hat; the bishoprics of the north stayed in Lutheran hands. Whether that was wisdom or weakness, the chroniclers will argue.",
    situation: "The memorial of the reign must now be closed.",
    requires_memory_tags: ["bohemian_compromise"],
    context_links: [{ term: "Letter", dossier_id: "dossier_letter_of_majesty" }],
    options: [
      ["opt_alt_final_memorial", "Receive the final memorial of the reign.",
        "The record is sealed for the next emperor: an Empire strained, unbroken, and unburned.",
        { confessional_legitimacy: 2, estate_trust: -1 }, ["ferdinand_ii_reign_complete"]],
      ["opt_alt_final_summary", "Order a final account of the settlement for your son.",
        "The clerks gather the unsettled questions: a Catholic court over a half-Protestant Empire, and a peace that will need defending.",
        { imperial_authority: 1, fiscal_capacity: -1 }, ["final_settlement_summary"]],
    ],
  },
];

// ---------------------------------------------------------------------------
// D. Breitenfeld as a contested battle — "The Swede Turned Back"
// ---------------------------------------------------------------------------

const C_BRT = "claim_alt_ferd_breitenfeld";
{
  const saxon = mustCard("card_1631_saxon_break");
  const war = saxon.options.find((x) => x.id === "opt_accept_saxon_break_as_war");
  war.consequence =
    "In the event, Saxony joined Sweden in September 1631, and the combined army marched south to find Tilly before Leipzig. The court kept the language of command — but an elector's obedience would now have to be won back by the sword.";
}

const breitenfeld = {
  id: "card_1631_breitenfeld",
  role_id: FERD,
  phase_id: "phase_swedish_wallenstein_crisis",
  date_label: "September 1631",
  title: "Tilly Meets the Swede",
  woodcut: "woodcuts/card_1631_intervention_crisis.svg",
  briefing:
    "Gustavus Adolphus has been in Pomerania for a year. Tilly's veterans have sacked Magdeburg and now stand near Leipzig, and the Swedish army is coming south to meet them. Tilly is seventy-two, undefeated, and wants to fight before the Saxons can stiffen the Swedish line.",
  situation: "Let Tilly seek battle, hold him on the defensive, or try to talk.",
  historian_note:
    "Breitenfeld (17 September 1631) is historical; the contest that can reverse it is an alternate-history mechanic. Its factors reflect what Wilson identifies as decisive: Saxony's alignment, the dismissal of Wallenstein's army, and the Edict's alienation of the Lutheran electors.",
  requires_pressures: [{ pressure: "foreign_intervention_risk", min: 55 }],
  context_links: [
    { term: "Tilly", dossier_id: "dossier_tilly" },
    { term: "Gustavus Adolphus", dossier_id: "dossier_gustavus_adolphus" },
    { term: "Saxons", dossier_id: "dossier_john_george_saxony" },
  ],
  options: [
    {
      ...o("card_1631_breitenfeld", "opt_breitenfeld_give_battle", "Let Tilly seek battle at Breitenfeld.",
        "Tilly draws up his tercios on the plain north of Leipzig.",
        { imperial_authority: -2, confessional_legitimacy: 2, devastation: 2, military_dependence: -4 }, ["breitenfeld_fought"],
        {
          claim: C_BRT,
          contest: {
            title: "The field at Breitenfeld",
            base_score: 0,
            factors: [
              { label: "Saxony fighting beside the Swede", weight: -2, when: { all_of_tags: ["saxony_alarm_confirmed"] } },
              { label: "Saxony kept neutral by the Leipzig compromise", weight: 2, when: { all_of_tags: ["leipzig_compromise"] } },
              { label: "Saxony wavering after private terms", weight: 1, when: { any_of_tags: ["leipzig_private_terms", "saxon_terms_reopened"] } },
              { label: "Wallenstein's veterans still in being", weight: 2, when: { any_of_tags: ["wallenstein_retained_1630", "regensburg_succession_bargain"] } },
              { label: "Wallenstein's army disbanded at Regensburg", weight: -1, when: { all_of_tags: ["wallenstein_dismissed"] } },
              { label: "The Edict drove the Lutherans to Sweden", weight: -1, when: { all_of_tags: ["restitution_edict_issued"] } },
              { label: "Pay for the regiments", weight: 1, when: { pressures: [{ pressure: "fiscal_capacity", min: 45 }] } },
              { label: "French subsidies behind the Swede", weight: -1, when: { pressures: [{ pressure: "foreign_intervention_risk", min: 85 }] } },
            ],
            outcomes: [
              { id: "breitenfeld_won", label: "The Swede Thrown Back", prospect: "The odds favour Tilly", min_score: 2,
                consequence: "The Swedish brigades come on as they did against the Poles, and this time the tercios hold. By evening Gustavus is retreating on the Elbe with his guns abandoned. The Protestant north is suddenly very quiet.",
                effects: { imperial_authority: 10, foreign_intervention_risk: -12, dynastic_security: 6, military_dependence: -2 },
                memory_tags: ["breitenfeld_won"] },
              { id: "breitenfeld_lost", label: "Rout at Breitenfeld", prospect: "The odds favour the Swede",
                consequence: "In the event, the Saxons broke but the Swedes did not. Mobile Swedish brigades and fast field guns shattered Tilly's tercios in an afternoon; a decade of Catholic victories unravelled with them. The League's army, and Bavaria's hold over Vienna, died on the same field.",
                memory_tags: ["breitenfeld_lost"] },
            ],
          },
        }),
      historical_option: true,
      counterfactual_source_status: undefined,
      research_tags: undefined,
    },
    o("card_1631_breitenfeld", "opt_breitenfeld_defensive", "Hold Tilly on the defensive and wait for reinforcements from Italy.",
      "Tilly entrenches and waits. The Swedes do not; they march around him into the rich bishoprics of Franconia.",
      { imperial_authority: -2, devastation: 6, military_dependence: -2, foreign_intervention_risk: 4 }, ["tilly_defensive"], { claim: C_BRT }),
    o("card_1631_breitenfeld", "opt_breitenfeld_talks", "Open talks with Gustavus through Denmark.",
      "A Danish envoy carries soundings to the Swedish camp. The Catholic electors call it a betrayal before a shot is fired.",
      { foreign_intervention_risk: -6, estate_trust: 4, confessional_legitimacy: -8, imperial_authority: -4 }, ["swedish_talks_1631"], { claim: C_BRT }),
  ].map((option) => JSON.parse(JSON.stringify(option))),
  causal_claim_ids: [C_BRT],
  source_refs: SRC,
  review_status: "needs_review",
};
// The historical option carries no counterfactual tracking.
breitenfeld.options[0] = Object.fromEntries(
  Object.entries(breitenfeld.options[0]).filter(([, v]) => v !== undefined),
);
excludeCards(["card_1632_recall_wallenstein"], "breitenfeld_won");

// Later historical cards read differently once Breitenfeld went the other way.
function branchVariant(cardId, variant) {
  const card = mustCard(cardId);
  const key = variant.required_memory_tags.join("+");
  card.memory_variants = [
    variant,
    ...(card.memory_variants ?? []).filter((v) => v.required_memory_tags.join("+") !== key),
  ];
}
branchVariant("card_1635_prague_peace", {
  required_memory_tags: ["breitenfeld_won"],
  briefing:
    "Four years after Breitenfeld, the Swedes hold only their Baltic foothold and Saxony has spent the interval begging to be forgiven. Ferdinand can negotiate from a strength history never gave him: suspend the hated Edict, draw the Lutherans back to obedience, and unite every German army under imperial command before France comes in its own name.",
  situation:
    "The danger lies in the fine print. A broad amnesty would heal the Empire but disappoint the men who fought for a reckoning; a narrow one would reward loyalists but leave the excluded with nothing to lose — and France glad to employ them.",
});
branchVariant("card_1637_ferdinand_death", {
  required_memory_tags: ["breitenfeld_won"],
  briefing:
    "On the fifteenth of February 1637, in his bed in Vienna, the old emperor's reign comes to its end. Tilly held at Breitenfeld; the Swede went home; Wallenstein never returned to command. By the measure of his own beginnings — and by more than history allowed him — he has won.",
});

const breitenfeldArc = [
  {
    id: "card_alt_1632_swede_at_bay",
    phase_id: "phase_swedish_wallenstein_crisis",
    date_label: "1632",
    title: "The Swede at Bay",
    woodcut: "woodcuts/card_1632_recall_wallenstein.svg",
    briefing:
      "Breitenfeld has reversed the war. Gustavus has fallen back on his Baltic bridgeheads, Saxony is begging to be forgiven, and Tilly — alive, and in this history the victor of a dozen fields — asks for orders. No one in Vienna is talking about recalling Wallenstein.",
    situation: "Drive the Swede into the sea, offer him a way home, or punish the Saxon who let him in.",
    requires_memory_tags: ["breitenfeld_won"],
    context_links: [
      { term: "Breitenfeld", dossier_id: "dossier_breitenfeld" },
      { term: "Saxony", dossier_id: "dossier_john_george_saxony" },
      { term: "Tilly", dossier_id: "dossier_tilly" },
    ],
    options: [
      ["opt_alt_pursue_baltic", "Pursue him to the Baltic and finish it.",
        "Tilly marches on Stettin. The Dutch and the French watch an imperial army approach the sea for the second time in five years.",
        { imperial_authority: 6, foreign_intervention_risk: 6, devastation: 6, fiscal_capacity: -6 }, ["pursue_to_baltic"]],
      ["opt_alt_swedish_peace", "Offer Gustavus a face-saving peace: Stralsund and a Pomeranian port.",
        "The Swede keeps a foothold and his pride. The Catholic party thinks you have thrown away a victory.",
        { foreign_intervention_risk: -8, estate_trust: 6, imperial_authority: -4, confessional_legitimacy: -4 }, ["swedish_peace_pomerania"]],
      ["opt_alt_punish_saxony", "Turn on Saxony for its treason.",
        "League regiments quarter in Saxony for the winter. John George learns what imperial obedience costs.",
        { confessional_legitimacy: 6, imperial_authority: 6, estate_trust: -12, devastation: 6 }, ["punish_saxony"]],
    ],
  },
  {
    id: "card_alt_1633_richelieu",
    phase_id: "phase_swedish_wallenstein_crisis",
    date_label: "1633",
    title: "Richelieu Changes the Game",
    woodcut: "woodcuts/card_threshold_foreign_courts.svg",
    briefing:
      "With Sweden checked, France can no longer fight the Habsburgs by proxy. Richelieu's armies are in Lorraine, his agents in every Protestant court, and his message to Vienna is plain: the Empire will not be allowed to become Spain's arsenal.",
    situation: "Accept the French challenge, seek a general peace at a congress, or buy France off on the Rhine.",
    requires_memory_tags: ["breitenfeld_won"],
    context_links: [{ term: "Richelieu", dossier_id: "dossier_french_crown" }],
    options: [
      ["opt_alt_spanish_axis", "Accept the challenge, arm in arm with Spain.",
        "The Habsburg family war becomes the Empire's war. Spain is delighted; the electors are not.",
        { dynastic_security: 6, military_dependence: 6, foreign_intervention_risk: 10, estate_trust: -6 }, ["spanish_axis_1633"]],
      ["opt_alt_general_congress", "Call a general peace congress while you hold the advantage.",
        "Envoys from Paris, Stockholm and Madrid are invited to Cologne. A Peace of Westphalia, fifteen years early and on your terms — perhaps.",
        { estate_trust: 8, foreign_intervention_risk: -6, confessional_legitimacy: -6, imperial_authority: 2 }, ["general_congress_1633"]],
      ["opt_alt_alsace_concession", "Buy France off with rights in Alsace and Lorraine.",
        "Richelieu takes his price and turns south toward Spain. The Rhine frontier has moved, and will keep moving.",
        { foreign_intervention_risk: -10, dynastic_security: -8, imperial_authority: -2 }, ["alsace_concession"]],
    ],
  },
];

// ---------------------------------------------------------------------------
// Assemble cards
// ---------------------------------------------------------------------------

function build(spec, roleId, claimId) {
  return {
    id: spec.id,
    role_id: roleId,
    phase_id: spec.phase_id,
    woodcut: spec.woodcut,
    date_label: spec.date_label,
    title: spec.title,
    briefing: spec.briefing,
    situation: spec.situation,
    causal_claim_ids: [claimId],
    ...(spec.requires_memory_tags ? { requires_memory_tags: spec.requires_memory_tags } : {}),
    ...(spec.requires_any_memory_tags ? { requires_any_memory_tags: spec.requires_any_memory_tags } : {}),
    ...(spec.excludes_memory_tags ? { excludes_memory_tags: spec.excludes_memory_tags } : {}),
    ...(spec.memory_variants ? { memory_variants: spec.memory_variants } : {}),
    context_links: spec.context_links,
    options: spec.options.map(([id, label, consequence, effects, tags, extra = {}]) =>
      o(spec.id, id, label, consequence, effects, tags, { claim: claimId, ...extra }),
    ),
  };
}

let anchor = "card_fred_crown_offer";
declinedArc.forEach((spec) => {
  branchCard(anchor, build(spec, FRED, C_DECL));
  anchor = spec.id;
});
anchor = "card_fred_white_mountain_eve";
victoryArc.forEach((spec) => {
  branchCard(anchor, build(spec, FRED, C_VIC));
  anchor = spec.id;
});
// The branch's own succession and deathbed cards sit beside the historical ones,
// so the reward/crisis interrupts that live between them keep their place.
const compromiseAnchors = {
  card_alt_1636_peaceful_succession: "card_1637_ferdinand_iii_election",
  card_alt_1637_death_in_peace: "card_1637_ferdinand_death",
};
anchor = "card_1618_mediation_channel";
compromiseArc.forEach((spec) => {
  const fixed = compromiseAnchors[spec.id];
  branchCard(fixed ?? anchor, build(spec, FERD, C_COMP));
  if (!fixed) anchor = spec.id;
});
branchCard("card_1631_saxon_break", breitenfeld);
anchor = "card_1631_breitenfeld";
breitenfeldArc.forEach((spec) => {
  branchCard(anchor, build(spec, FERD, C_BRT));
  anchor = spec.id;
});

// ---------------------------------------------------------------------------
// Endings for the branches (inserted ahead of the role's existing rules)
// ---------------------------------------------------------------------------

const BRANCH_ENDING_PREFIX = "[branch] ";
function setBranchEndings(roleId, endings, pathSignals, cleanVictories = []) {
  const role = roles.find((r) => r.id === roleId);
  const branchTitles = new Set(endings.map((e) => e.title));
  role.outcome_endings = [
    ...endings,
    ...role.outcome_endings.filter((e) => !branchTitles.has(e.title)),
  ];
  const signals = new Set(pathSignals.map((s) => s.signal));
  role.outcome_path_signals = [
    ...role.outcome_path_signals.filter((s) => !signals.has(s.signal)),
    ...pathSignals,
  ];
  if (cleanVictories.length) {
    role.clean_victory_titles = addUnique(role.clean_victory_titles, ...cleanVictories);
  }
  void BRANCH_ENDING_PREFIX;
}

setBranchEndings(
  FRED,
  [
    {
      title: "A Protestant Kingdom of Bohemia",
      legacy: "The Habsburgs came twice and were turned back twice. An elected Calvinist king rules a Bohemia that kept its charter, and the Catholic reconquest of central Europe stops at the Bohemian forest.",
      inheritance: "His heirs inherit a kingdom, an electoral vote — perhaps two — and a Europe in which the Reformation's frontier runs a hundred miles further east than history drew it.",
      comparison: "History gave Frederick one winter. Here the preparations he neglected — the Union's regiments, Bethlen's horse, a neutral Saxony, paid soldiers — carried the day on the White Mountain and after.",
      path_signals: ["The Habsburg counterstroke turned back"],
      match: [{ all_of_tags: ["counterstroke_beaten"] }, { all_of_tags: ["vienna_terms", "kingship_recognized"] }],
    },
    {
      title: "Two Crowns, One Peace",
      legacy: "Bohemia is his, but not all of it, and not for nothing. A peace of exhaustion leaves an elected king in Prague and the Habsburgs in Brno and Breslau, glaring at one another across a new frontier.",
      inheritance: "His heirs inherit a smaller kingdom that survived — and a border that will need defending for a generation.",
      comparison: "History's Frederick lost everything in an hour. This one traded the edges of the kingdom to keep its heart.",
      path_signals: ["Bohemia partitioned by a peace of exhaustion"],
      match: [{ any_of_tags: [["partition_peace", "vienna_terms"]], none_of_tags: ["kingdom_overrun"] }],
    },
    {
      title: "The Winter King Who Saw Spring",
      defeat: true,
      legacy: "He did what history says he could not: won on the White Mountain. Then he lost the kingdom anyway, three years later and more slowly, to the armies Spain and Bavaria rebuilt while he governed.",
      inheritance: "His heirs inherit an exile's claim — but also the memory that the Habsburgs could be beaten.",
      comparison: "A victory is a beginning, not a settlement. History's defeat came quickly; this one came late, and cost more lives.",
      path_signals: ["Bohemia overrun after a victory"],
      match: [{ all_of_tags: ["kingdom_overrun"] }],
    },
    {
      title: "The Conscience of the Empire",
      legacy: "The elector who would not take a stolen crown kept his lands, his hat and his word — and became the man both camps sent for when they needed a Protestant who could be trusted. Bohemia fell without him; the Palatinate never did.",
      inheritance: "Charles Louis inherits an undiminished electorate and a father's name that means restraint rather than ruin.",
      comparison: "History's Frederick gambled everything on Bohemia and lost it. This one refused the stake, and the Rhine was spared a war that history fought across it for thirty years.",
      path_signals: ["The electoral dignity kept without a war"],
      match: [{ all_of_tags: ["crown_declined", "electorate_kept"], none_of_tags: ["palatinate_occupied_spain", "joined_sweden_as_elector"], pressures: [{ pressure: "confessional_legitimacy", min: 30 }] }],
    },
    {
      title: "Stripped Without a War",
      defeat: true,
      legacy: "He declined a crown to keep his electoral hat, and lost the hat anyway — to lawyers rather than armies, on a pretext his own caution had not quite removed.",
      inheritance: "His heirs inherit the Palatinate without its dignity: the very loss history inflicted, arrived at by a gentler road.",
      comparison: "History stripped Frederick after a rebellion. Here the Bavarian wanted the hat regardless; prudence delayed his appetite but did not starve it.",
      path_signals: ["The electoral dignity lost to Bavaria"],
      match: [{ all_of_tags: ["crown_declined", "electorate_stripped"] }],
    },
    {
      title: "The Rhine Burns Anyway",
      defeat: true,
      legacy: "He refused the Bohemian crown and Spain took his homeland regardless. The Spanish Road ran where it always ran, and the Palatinate stood across it.",
      inheritance: "His heirs inherit a title and a ruined country under Spanish garrisons.",
      comparison: "History's lesson, reached from the other side: the Palatinate's danger was never only Frederick's ambition, but its place on the map.",
      path_signals: ["The Lower Palatinate under Spanish garrisons"],
      match: [{ all_of_tags: ["crown_declined", "palatinate_occupied_spain"] }],
    },
    {
      title: "Elector Under the Swedish Star",
      legacy: "He refused one foreign adventure and joined another — but as an elector with an army, not an exile with a claim. The Rhine became a Swedish front, and the Palatinate paid in fire for its prince's alliance.",
      inheritance: "His heirs inherit their lands and a seat at Sweden's table, and the bill for both.",
      comparison: "History's Frederick followed Gustavus as a supplicant and died at Mainz. This one rode beside him.",
      path_signals: ["Allied with Sweden as a sitting elector"],
      match: [{ all_of_tags: ["crown_declined", "joined_sweden_as_elector"] }],
    },
  ],
  [
    { any_of_tags: ["white_mountain_won"], signal: "Victory on the White Mountain" },
    { any_of_tags: ["prague_held"], signal: "Prague held through the winter siege" },
    { any_of_tags: ["kingship_recognized"], signal: "Recognised King and Elector of Bohemia" },
    { any_of_tags: ["rhine_held"], signal: "Spinola turned back from the Rhine" },
    { any_of_tags: ["bohemia_survives_1620"], signal: "The Bohemian revolt saved by Palatine arms" },
  ],
  ["A Protestant Kingdom of Bohemia", "The Conscience of the Empire"],
);

// "The Crown Held" was written for the Bohemian line; keep it off the declined branch.
{
  const fred = roles.find((r) => r.id === FRED);
  const held = fred.outcome_endings.find((e) => e.title === "The Crown Held");
  held.match = held.match.map((m) => ({ ...m, none_of_tags: ["crown_declined"] }));
}

setBranchEndings(
  FERD,
  [
    {
      title: "The War That Never Was",
      legacy: "He died emperor of a strained, quarrelsome, unburned Empire. Bohemia kept its Letter of Majesty, the Palatine kept his hat, and the phrase 'the Thirty Years' War' was never coined, because there was no war to name.",
      inheritance: "Ferdinand III inherits a Catholic dynasty over a half-Protestant Empire, a Counter-Reformation unfinished, and some eight million Germans who in history died and here did not.",
      comparison: "History's Ferdinand chose the scaffold over the table in 1618 and won a war that outlived him by eleven years. This one paid for peace in the coin he valued most — the faith's advance — and kept the Empire whole.",
      path_signals: ["The Bohemian rising settled at the table", "Sweden never came"],
      match: [{ all_of_tags: ["bohemian_compromise", "swede_stays_home"] }],
    },
    {
      title: "A Peace Postponed",
      legacy: "He averted the war of 1618 only to meet a different one in 1630, from the north, with no veteran army and no Bohemian victory behind him. The Empire was spared a decade of war — not the war itself.",
      inheritance: "Ferdinand III inherits a younger, smaller war than history's, and an Empire less ravaged and less obedient than the one history gave him.",
      comparison: "History's war began in Prague. This one began at Peenemünde, twelve years later — and every year of that delay was a harvest that was gathered.",
      path_signals: ["The Bohemian rising settled at the table", "Sweden landed in 1630"],
      match: [{ all_of_tags: ["bohemian_compromise", "swedish_landing_alt"] }],
    },
    {
      title: "The Compromise Emperor",
      legacy: "He made the bargain of 1618 hold and governed by the Letter of Majesty he had once meant to unpick. Catholics called him timid; Protestants never quite trusted him; the Empire endured him.",
      inheritance: "Ferdinand III inherits an Empire at peace and a Counter-Reformation postponed.",
      comparison: "History's Ferdinand would not concede what this one did. The price of his victories was thirty years of war; the price of this restraint was the faith's slower advance.",
      path_signals: ["The Bohemian rising settled at the table"],
      match: [{ all_of_tags: ["bohemian_compromise"] }],
    },
    {
      title: "The Swede Turned Back",
      legacy: "At Breitenfeld the tercios held, and the Lion of the North went home with his guns lost. No Lützen, no Gollersdorf, no murder at Eger: the Empire's war became a war with France, fought from strength.",
      inheritance: "Ferdinand III inherits a victorious Habsburg Empire facing a France that has learned it must fight in its own name.",
      comparison: "History's Ferdinand had to recall Wallenstein and then have him killed. This one kept an army in being and Saxony out of the Swede's camp — and Breitenfeld went the other way.",
      path_signals: ["Victory at Breitenfeld"],
      match: [{ all_of_tags: ["breitenfeld_won"], any_of_tags: [["general_congress_1633", "swedish_peace_pomerania"]] }],
    },
    {
      title: "Master of the Empire",
      legacy: "Breitenfeld won, the Swede broken, Saxony humbled: for a few years no prince in Germany could say no to Vienna. Then France came in its own name, and the bill for mastery arrived.",
      inheritance: "Ferdinand III inherits more power than any emperor since Charles V, and the coalition such power always summons.",
      comparison: "History denied Ferdinand this moment by an afternoon's fighting near Leipzig. Granted it, he found that victory widened the war rather than ending it.",
      path_signals: ["Victory at Breitenfeld"],
      match: [{ all_of_tags: ["breitenfeld_won"] }],
    },
  ],
  [
    { any_of_tags: ["onate_honored"], signal: "Alsace ceded to Spain under the Oñate compact" },
    { any_of_tags: ["mantua_army"], signal: "An imperial army sent to Mantua" },
    { any_of_tags: ["palatine_reconciled"], signal: "The Elector Palatine reconciled" },
    { any_of_tags: ["punish_saxony"], signal: "Saxony punished for its Swedish alliance" },
  ],
);

write("cards/cards.json", cards);
write("causal_claims/causal_claims.json", claims);
write("dossiers/dossiers.json", dossiers);
write("playable_roles/playable_roles.json", roles);
console.log(`placed ${placed.size} branch cards; deck now ${cards.length} cards`);
