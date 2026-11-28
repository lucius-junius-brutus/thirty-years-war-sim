// USAGE: node scripts/cards/turning-points-and-promises.mjs
// Adds standing council policies, promises, and turning-point marks.
// Idempotent: re-running overwrites the same fields.
import fs from "node:fs";

const CARDS = "data/cards/cards.json";
const ROLES = "data/playable_roles/playable_roles.json";
const cards = JSON.parse(fs.readFileSync(CARDS, "utf8"));
const rolesFile = JSON.parse(fs.readFileSync(ROLES, "utf8"));
const roles = Array.isArray(rolesFile) ? rolesFile : rolesFile.roles;

const money = {
  id: "money",
  name: "The treasury",
  default: "contributions",
  stances: [
    { id: "contributions", label: "Let the war feed the war", summary: "Levy on the lands the armies stand in, and spare the treasury.", weights: { fiscal_capacity: 1, devastation: -0.2 } },
    { id: "spare", label: "Spare the country", summary: "Keep the soldiers off the peasants though it cost the treasury dear.", weights: { devastation: -1, estate_trust: 0.3 } },
    { id: "sound", label: "Keep the treasury sound", summary: "Pay as you go, and raise no army that cannot be paid.", weights: { fiscal_capacity: 0.6, military_dependence: -0.4, devastation: -0.3 } },
  ],
};

const policies = {
  role_ferdinand_ii: {
    cost: { estate_trust: -3, imperial_authority: -2 },
    list: [
      {
        id: "religion",
        name: "The Church",
        default: "restore",
        stances: [
          { id: "restore", label: "Restore the old faith", summary: "Where a question touches religion, favour the Catholic side.", weights: { confessional_legitimacy: 1, imperial_authority: 0.3 } },
          { id: "peace", label: "Keep the religious peace", summary: "Give the Protestant estates no fresh cause for fear.", weights: { estate_trust: 1, foreign_intervention_risk: -0.4 } },
          { id: "law", label: "Hold to the law", summary: "Do what the constitutions of the Empire allow, and no more.", weights: { imperial_authority: 0.6, estate_trust: 0.4, confessional_legitimacy: 0.2 } },
        ],
      },
      money,
      {
        id: "allies",
        name: "Allies",
        default: "every_ally",
        stances: [
          { id: "every_ally", label: "Use every ally", summary: "Take help from Spain, Bavaria and the League wherever it is offered.", weights: { imperial_authority: 0.6, dynastic_security: 0.5, military_dependence: 0.2 } },
          { id: "own_command", label: "Keep command in your own hands", summary: "Prefer a smaller army that answers to you alone.", weights: { military_dependence: -1, foreign_intervention_risk: -0.3 } },
          { id: "no_foreigners", label: "Keep foreigners out", summary: "Settle German quarrels without Spanish or other foreign arms.", weights: { foreign_intervention_risk: -1, dynastic_security: 0.2 } },
        ],
      },
    ],
  },
  role_frederick_v: {
    cost: { estate_trust: -3, confessional_legitimacy: -2 },
    list: [
      {
        id: "religion",
        name: "The Church",
        default: "reformed",
        stances: [
          { id: "reformed", label: "Stand for the Reformed cause", summary: "Where a question touches religion, take the Calvinist side.", weights: { confessional_legitimacy: 1, estate_trust: -0.2 } },
          { id: "all_subjects", label: "Rule for all your subjects", summary: "Give Lutheran and Catholic subjects no cause to fear you.", weights: { estate_trust: 1, confessional_legitimacy: -0.2 } },
          { id: "law", label: "Hold to the law of the Empire", summary: "Keep within what an elector may lawfully do.", weights: { imperial_authority: 0.8, foreign_intervention_risk: -0.3 } },
        ],
      },
      money,
      {
        id: "allies",
        name: "Allies",
        default: "friends_abroad",
        stances: [
          { id: "friends_abroad", label: "Lean on friends abroad", summary: "Look to England, the Dutch and the Protestant princes for help.", weights: { dynastic_security: 0.6, foreign_intervention_risk: 0.3, military_dependence: 0.2 } },
          { id: "own_feet", label: "Stand on your own feet", summary: "Take no help that puts you in another man's debt.", weights: { military_dependence: -1, imperial_authority: 0.2 } },
          { id: "inheritance", label: "Guard the inheritance", summary: "Before all else keep the Palatinate safe for your heirs.", weights: { dynastic_security: 1, devastation: -0.3 } },
        ],
      },
    ],
  },
};

const promises = {
  role_ferdinand_ii: [
    { id: "pr_letter_of_majesty", party: "the Bohemian estates", text: "You have let the Letter of Majesty stand in its full breadth: the Bohemian Protestants hold your word for their churches.", made: ["opt_majesty_broad_charter"], broken_by_tags: ["bohemian_strict_enforcement", "bohemian_punishment_hardline", "hereditary_recatholicization"], broken_text: "The Letter of Majesty is broken. The Bohemian estates say openly that the Habsburg word is worth nothing.", penalty: { estate_trust: -5 }, penalty_tags: ["word_broken_bohemia"] },
    { id: "pr_bavarian_electorate", party: "Maximilian of Bavaria", text: "In return for his army you have promised Maximilian the Palatine electoral dignity.", made: ["opt_bavarian_military_assistance"], kept_by_tags: ["electoral_transfer_transferred"], kept_text: "Maximilian has his electoral hat, as he was promised. Bavaria will stand by you.", broken_by_tags: ["electoral_transfer_compromised", "palatine_conditional_settlement"], broken_text: "Maximilian has been cheated of the electorate he was promised. Munich remembers it.", penalty: { dynastic_security: -8, military_dependence: 6, imperial_authority: -4 }, reward: { dynastic_security: 3 } },
    { id: "pr_saxon_assurance", party: "John George of Saxony", text: "You have assured the Elector of Saxony that the Lutheran church lands are safe.", made: ["opt_reassure_saxony"], broken_by_tags: ["restitution_edict_issued", "restoration_pushed"], broken_text: "The assurance given to Saxony is broken. John George counts the church lands he was told were safe, and draws his own conclusions.", penalty: { estate_trust: -5, dynastic_security: -3 }, penalty_tags: ["saxon_assurance_broken"] },
    { id: "pr_wallenstein_reward", party: "Wallenstein", text: "Wallenstein raises your army on his own credit, and expects a prince's reward.", made: ["opt_contract_wallenstein_army"], kept_by_tags: ["mecklenburg_to_wallenstein"], kept_text: "Wallenstein is made Duke of Mecklenburg. The general is paid, and the princes are uneasy.", broken_by_tags: ["wallenstein_no_princely_reward"], broken_text: "Wallenstein was promised a prince's reward and has been given money instead. He does not forget it.", penalty: { military_dependence: 6, fiscal_capacity: -4 } },
    { id: "pr_palatine_pardon", party: "Frederick of the Palatinate", text: "You have offered Frederick his pardon if he will submit.", made: ["opt_conditional_pardon"], kept_by_tags: ["palatine_conditional_settlement"], kept_text: "Frederick has his pardon on the terms you offered. The Protestant princes take note that the emperor keeps faith.", broken_by_tags: ["palatine_hardline_continues", "electoral_transfer_transferred"], broken_text: "The pardon offered to Frederick has been withdrawn. The Protestant courts say there is no trusting the emperor's terms.", penalty: { estate_trust: -5, foreign_intervention_risk: 5 }, reward: { estate_trust: 3 } },
    { id: "pr_parity", party: "the Protestant electors", text: "To win the election you have sworn to keep parity between the confessions in the Empire.", made: ["opt_alt_parity_capitulation"], broken_by_tags: ["hereditary_recatholicization", "restitution_edict_issued", "restoration_pushed"], broken_text: "The election oath on parity is broken. The Protestant electors say the emperor has perjured himself.", penalty: { estate_trust: -8, imperial_authority: -4, foreign_intervention_risk: 4 } },
    { id: "pr_lower_saxon_neutrality", party: "the Lower Saxon Circle", text: "You have recognized the neutrality of the Lower Saxon Circle for the time being.", made: ["opt_recognize_temporary_neutrality"], broken_by_tags: ["restoration_pushed", "mecklenburg_to_wallenstein"], broken_text: "The neutrality of Lower Saxony has not been respected. The northern princes look to Denmark and Sweden.", penalty: { foreign_intervention_risk: 6, estate_trust: -4 } },
  ],
  role_frederick_v: [
    { id: "pr_bohemian_crown", party: "the Bohemian estates", text: "You have taken the crown of Bohemia: the estates hold you to defend their kingdom.", made: ["opt_fred_accept_crown"], broken_by_options: ["opt_fred_defend_palatinate", "opt_fred_seek_terms_eve", "opt_fred_submit_mercy", "opt_fred_alt_negotiate_partition"], broken_text: "You have left the Bohemian estates to their fate. In Prague they call you the Winter King.", penalty: { estate_trust: -8, confessional_legitimacy: -6 } },
    { id: "pr_union", party: "the Protestant Union", text: "You have bound yourself to the Union: its princes expect you to keep the Palatinate covered.", made: ["opt_fred_bind_union"], broken_by_tags: ["palatinate_left_exposed"], broken_text: "You have stripped the Rhine to fight in Bohemia. The Union princes say you have broken faith with them.", penalty: { military_dependence: 5, dynastic_security: -5 }, penalty_tags: ["union_stood_aside"] },
    { id: "pr_saxon_restraint", party: "John George of Saxony", text: "You have promised the Elector of Saxony to rule Bohemia with a light hand in religion.", made: ["opt_fred_court_saxony"], broken_by_tags: ["calvinist_iconoclasm", "bohemian_calvinist_reform"], broken_text: "The images are down in St Vitus and Saxony was promised restraint. John George turns toward Vienna.", penalty: { estate_trust: -6, imperial_authority: -4 }, penalty_tags: ["saxony_lost"] },
    { id: "pr_bethlen", party: "Bethlen Gábor", text: "You have sworn alliance with the Prince of Transylvania, and promised to make no separate peace.", made: ["opt_fred_ally_bethlen"], broken_by_tags: ["sought_terms_early", "submitted_after_white_mountain", "negotiated_partition"], broken_text: "You have treated with the emperor behind Bethlen's back. The Transylvanian makes his own peace, and owes you nothing.", penalty: { military_dependence: 5, foreign_intervention_risk: 4 } },
    { id: "pr_emperor_loyalty", party: "the Emperor", text: "You have offered yourself to the emperor as mediator, and given your word to keep the peace of the Empire.", made: ["opt_fred_alt_mediate"], broken_by_tags: ["joined_sweden_as_elector", "bohemian_crown_accepted"], broken_text: "You offered yourself as the emperor's honest broker and then took arms against him. Vienna will not trust you again.", penalty: { imperial_authority: -8, dynastic_security: -4 } },
    { id: "pr_gustavus", party: "Gustavus Adolphus", text: "You have joined the King of Sweden. He expects you to follow where he leads.", made: ["opt_fred_join_gustavus"], kept_by_tags: ["gustavus_client"], kept_text: "You accept the King of Sweden's terms. He will restore you, as his man.", broken_by_options: ["opt_fred_hold_independence"], broken_text: "You have refused the King of Sweden's terms after joining his camp. He goes on without you.", penalty: { dynastic_security: -5, foreign_intervention_risk: 3 }, reward: { dynastic_security: 2 } },
  ],
};

const turningPoints = {
  role_ferdinand_ii: ["card_1555_augsburg_settlement", "card_1618_prague_defenestration", "card_1618_mediation_channel", "card_1620_bavarian_army", "card_1620_white_mountain_aftermath", "card_1623_electoral_transfer", "card_1625_wallenstein_army", "card_1629_restitution_edict", "card_1630_regensburg_wallenstein", "card_1631_breitenfeld", "card_1634_remove_wallenstein", "card_1635_prague_peace", "card_1637_ferdinand_death", "card_alt_1619_quiet_election", "card_alt_1621_madrid_debt", "card_alt_1630_swede_looks_south", "card_alt_1633_richelieu", "card_alt_1637_death_in_peace"],
  role_frederick_v: ["card_fred_crown_offer", "card_fred_union", "card_fred_bethlen", "card_fred_white_mountain_eve", "card_fred_white_mountain_after", "card_fred_ban", "card_fred_spanish_offer", "card_fred_swedish", "card_fred_gustavus_terms", "card_fred_death", "card_fred_alt_crown_begging", "card_fred_alt_bohemia_falls", "card_fred_alt_spinola", "card_fred_alt_regensburg", "card_fred_alt_lion", "card_fred_alt_field_is_yours", "card_fred_alt_recognition", "card_fred_alt_counterstroke", "card_fred_alt_kingdom_settlement"],
};

const cardById = new Map(cards.map((c) => [c.id, c]));
const optionById = new Map(cards.flatMap((c) => c.options.map((o) => [o.id, o])));
for (const c of cards) {
  delete c.turning_point;
  for (const o of c.options) delete o.makes_promises;
}
for (const [roleId, ids] of Object.entries(turningPoints)) {
  for (const id of ids) {
    const card = cardById.get(id);
    if (!card) throw new Error(`no card ${id}`);
    if (card.role_id !== roleId) throw new Error(`${id} is not ${roleId}`);
    card.turning_point = true;
  }
}
for (const role of roles) {
  const p = policies[role.id];
  if (!p) continue;
  role.policies = p.list;
  role.policy_change_cost = p.cost;
  role.promises = promises[role.id].map(({ made, ...rest }) => {
    for (const optionId of made) {
      const option = optionById.get(optionId);
      if (!option) throw new Error(`no option ${optionId}`);
      option.makes_promises = [...(option.makes_promises ?? []), rest.id];
    }
    for (const optionId of rest.broken_by_options ?? []) {
      if (!optionById.has(optionId)) throw new Error(`no option ${optionId}`);
    }
    return rest;
  });
}
fs.writeFileSync(CARDS, JSON.stringify(cards, null, 2) + "\n");
fs.writeFileSync(ROLES, JSON.stringify(rolesFile, null, 2) + "\n");
console.log("turning points and promises applied");
