import { z } from "zod";
import type {
  GameDatabase,
  ScholarlyReadingQueueItem,
  SourceRecord,
} from "./types";

const reviewStatusSchema = z.enum([
  "draft",
  "needs_review",
  "reviewed",
  "inferred",
]);
const confidenceSchema = z.enum(["low", "medium", "high"]);
const evidenceLayerSchema = z.enum(["primary", "scholarly", "reference"]);
const counterfactualSourceStatusSchema = z.enum([
  "wilson_direct",
  "wilson_inference",
  "game_inference",
]);
const accessStatusSchema = z.enum([
  "downloaded",
  "reference_only",
  "official_ebook_or_library_access",
  "local_copy_needed",
  "user_provided_file_needed",
  "pending_download",
  "sample_only",
]);
const readingStatusSchema = z.enum([
  "not_started",
  "needs_direct_reading",
  "in_progress",
  "notes_recorded",
  "extraction_ready",
]);
const pressureKeySchema = z.enum([
  "imperial_authority",
  "confessional_legitimacy",
  "estate_trust",
  "fiscal_capacity",
  "military_dependence",
  "foreign_intervention_risk",
  "dynastic_security",
  "devastation",
]);

const sourceRefsSchema = z.array(z.string().min(1)).min(1);

const sourceRecordSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  author: z.string().min(1),
  year: z.number().int(),
  source_type: z.string().min(1),
  evidence_layer: evidenceLayerSchema,
  access_status: accessStatusSchema,
  reading_status: readingStatusSchema,
  copyright_status: z.string().min(1),
  use_policy: z.string().min(1),
  url: z.string().url(),
  local_paths: z.array(z.string().min(1)).optional(),
  notes_path: z.string().min(1).optional(),
  notes: z.string().min(1),
});

const scholarlyReadingQueueItemSchema = z.object({
  source_id: z.string().min(1),
  priority: z.number().int().positive(),
  read_for: z.array(z.string().min(1)).min(1),
  status: readingStatusSchema,
  access_notes: z.string().min(1),
  notes_path: z.string().min(1).optional(),
});

const phaseRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  start_year: z.number().int(),
  end_year: z.number().int(),
  summary: z.string().min(1),
  source_refs: sourceRefsSchema,
  review_status: reviewStatusSchema,
});

const actorRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  lifespan: z.string().min(1),
  actor_type: z.string().min(1),
  confession: z.string().min(1),
  summary: z.string().min(1),
  source_refs: sourceRefsSchema,
  review_status: reviewStatusSchema,
});

const powerCenterRecordSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  power_center_type: z.string().min(1),
  summary: z.string().min(1),
  source_refs: sourceRefsSchema,
  review_status: reviewStatusSchema,
});

const relationshipDimensionsSchema = z.object({
  confessional_alignment: z.number().min(0).max(100),
  dynastic_interest: z.number().min(0).max(100),
  constitutional_alignment: z.number().min(0).max(100),
  military_dependence: z.number().min(0).max(100),
  financial_dependence: z.number().min(0).max(100),
  territorial_ambition: z.number().min(0).max(100),
  foreign_policy_pressure: z.number().min(0).max(100),
  personal_trust: z.number().min(0).max(100),
  strategic_dependence: z.number().min(0).max(100),
  fear_of_overreach: z.number().min(0).max(100),
});

const relationshipRecordSchema = z.object({
  id: z.string().min(1),
  from_id: z.string().min(1),
  to_id: z.string().min(1),
  dimensions: relationshipDimensionsSchema,
  summary: z.string().min(1),
  source_refs: sourceRefsSchema,
  review_status: reviewStatusSchema,
});

const gameVariableRecordSchema = z.object({
  role_id: z.string().min(1),
  id: pressureKeySchema,
  name: z.string().min(1),
  description: z.string().min(1),
  low_label: z.string().min(1),
  high_label: z.string().min(1),
  high_is_dangerous: z.boolean(),
});

const pressureMapSchema = z.record(pressureKeySchema, z.number().min(0).max(100));

const pressureConditionRecordSchema = z
  .object({
    pressure: pressureKeySchema,
    min: z.number().min(0).max(100).optional(),
    max: z.number().min(0).max(100).optional(),
  })
  .refine((item) => item.min !== undefined || item.max !== undefined, {
    message: "pressure condition requires min or max",
  });

const pressureThresholdRecordSchema = z.object({
  role_id: z.string().min(1),
  id: z.string().min(1),
  pressure: pressureKeySchema,
  kind: z.enum(["reward", "warning", "crisis"]),
  condition: pressureConditionRecordSchema,
  label: z.string().min(1),
  summary: z.string().min(1),
  memory_tags: z.array(z.string().min(1)).min(1),
  collapse_tier: z.enum(["terminal", "severe"]).optional(),
  source_refs: sourceRefsSchema,
  review_status: reviewStatusSchema,
}).superRefine((threshold, ctx) => {
  if (threshold.kind === "crisis" && threshold.collapse_tier === undefined) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: `crisis threshold ${threshold.id} must declare a collapse_tier`,
      path: ["collapse_tier"],
    });
  }
});

const collapseEndingRecordSchema = z.object({
  title: z.string().min(1),
  legacy: z.string().min(1),
  inheritance: z.string().min(1),
  comparison: z.string().min(1),
  path_signals: z.array(z.string().min(1)),
});

const outcomeConditionRecordSchema = z.object({
  all_of_tags: z.array(z.string().min(1)).optional(),
  none_of_tags: z.array(z.string().min(1)).optional(),
  any_of_tags: z.array(z.array(z.string().min(1)).min(1)).optional(),
  min_dangers: z.number().int().min(0).optional(),
  max_dangers: z.number().int().min(0).optional(),
  min_strengths: z.number().int().min(0).optional(),
  max_strengths: z.number().int().min(0).optional(),
  pressures: z.array(pressureConditionRecordSchema).optional(),
});

const outcomeEndingRecordSchema = z.object({
  title: z.string().min(1),
  defeat: z.boolean().optional(),
  legacy: z.string().min(1),
  inheritance: z.string().min(1),
  comparison: z.string().min(1),
  path_signals: z.array(z.string().min(1)).optional(),
  match: z.array(outcomeConditionRecordSchema).optional(),
});

const outcomePathSignalRecordSchema = z.object({
  any_of_tags: z.array(z.string().min(1)).min(1),
  signal: z.string().min(1),
});

const playableRoleRecordSchema = z.object({
  id: z.string().min(1),
  actor_id: z.string().min(1),
  name: z.string().min(1),
  office: z.string().min(1),
  why_playable: z.string().min(1),
  player_wants: z.array(z.string().min(1)).min(1),
  constraints: z.array(z.string().min(1)).min(1),
  resources: z.array(z.string().min(1)).min(1),
  success_conditions: z.array(z.string().min(1)).min(1),
  failure_conditions: z.array(z.string().min(1)).min(1),
  mvp_suitable: z.boolean(),
  initial_pressures: pressureMapSchema,
  failure_priority: z.array(pressureKeySchema).min(1),
  collapse_endings: z.partialRecord(pressureKeySchema, collapseEndingRecordSchema),
  outcome_endings: z.array(outcomeEndingRecordSchema).min(1),
  outcome_path_signals: z.array(outcomePathSignalRecordSchema),
  woodcuts: z.object({
    default: z.string().min(1),
    by_phase: z.record(z.string().min(1), z.string().min(1)),
  }),
  // The seal/crest shown in the masthead while this reign is on screen.
  crest: z.string().min(1),
  // Character-portrait framing for the role-select page.
  epithet: z.string().min(1),
  portrait_dek: z.string().min(1),
  portrait_beats: z
    .array(
      z.object({
        label: z.string().min(1),
        text: z.string().min(1),
      }),
    )
    .min(2),
  historical_outcome: z.string().min(1).optional(),
  policies: z
    .array(
      z.object({
        id: z.string().min(1),
        name: z.string().min(1),
        default: z.string().min(1),
        stances: z
          .array(
            z.object({
              id: z.string().min(1),
              label: z.string().min(1),
              summary: z.string().min(1),
              weights: z.partialRecord(pressureKeySchema, z.number()),
            }),
          )
          .min(2),
      }),
    )
    .optional(),
  policy_change_cost: z.partialRecord(pressureKeySchema, z.number()).optional(),
  promises: z
    .array(
      z.object({
        id: z.string().min(1),
        party: z.string().min(1),
        text: z.string().min(1),
        kept_by_tags: z.array(z.string().min(1)).optional(),
        broken_by_tags: z.array(z.string().min(1)).optional(),
        broken_by_options: z.array(z.string().min(1)).optional(),
        kept_text: z.string().min(1).optional(),
        broken_text: z.string().min(1),
        penalty: z.partialRecord(pressureKeySchema, z.number()),
        penalty_tags: z.array(z.string().min(1)).optional(),
        reward: z.partialRecord(pressureKeySchema, z.number()).optional(),
      }),
    )
    .optional(),
  clean_victory_titles: z.array(z.string().min(1)).optional(),
  source_refs: sourceRefsSchema,
  review_status: reviewStatusSchema,
});

const causalClaimRecordSchema = z.object({
  id: z.string().min(1),
  historical_fact: z.string().min(1),
  source_backed_interpretation: z
    .string()
    .min(1, "source-backed interpretation is required"),
  causal_claim: z.string().min(1),
  game_abstraction: z.string().min(1),
  player_facing_text: z.string().min(1),
  mechanical_effect: z.string().min(1),
  confidence: confidenceSchema,
  review_status: reviewStatusSchema,
  source_refs: sourceRefsSchema,
});

const decisionPointRecordSchema = z.object({
  id: z.string().min(1),
  actor_or_power_center_id: z.string().min(1),
  date_label: z.string().min(1),
  situation: z.string().min(1),
  known_constraints: z.array(z.string().min(1)).min(1),
  plausible_options: z.array(z.string().min(1)).min(1),
  stakes: z.string().min(1),
  causal_claim_ids: z.array(z.string().min(1)).min(1),
  confidence: confidenceSchema,
  review_status: reviewStatusSchema,
  source_refs: sourceRefsSchema,
});

const stateConditionRecordSchema = z.object({
  all_of_tags: z.array(z.string().min(1)).optional(),
  any_of_tags: z.array(z.string().min(1)).optional(),
  none_of_tags: z.array(z.string().min(1)).optional(),
  pressures: z.array(pressureConditionRecordSchema).optional(),
});

const contestRecordSchema = z.object({
  title: z.string().min(1),
  base_score: z.number().optional(),
  factors: z
    .array(
      z.object({
        label: z.string().min(1),
        weight: z.number(),
        when: stateConditionRecordSchema,
      }),
    )
    .min(1),
  outcomes: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        prospect: z.string().min(1),
        min_score: z.number().optional(),
        consequence: z.string().min(1),
        effects: z.partialRecord(pressureKeySchema, z.number()).optional(),
        memory_tags: z.array(z.string().min(1)).optional(),
      }),
    )
    .min(2)
    .refine((outcomes) => outcomes[outcomes.length - 1].min_score === undefined, {
      message: "the last contest outcome is the default and must omit min_score",
    }),
});

const cardOptionRecordSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  consequence: z.string().min(1),
  effects: z.partialRecord(pressureKeySchema, z.number()),
  causal_claim_ids: z.array(z.string().min(1)).min(1),
  historical_option: z.boolean().optional(),
  memory_tags: z.array(z.string().min(1)).optional(),
  research_tags: z.array(z.string().min(1)).optional(),
  counterfactual_source_status: counterfactualSourceStatusSchema.optional(),
  requires_pressures: z.array(pressureConditionRecordSchema).optional(),
  requires_memory_tags: z.array(z.string().min(1)).optional(),
  requires_any_memory_tags: z.array(z.string().min(1)).min(1).optional(),
  excludes_memory_tags: z.array(z.string().min(1)).optional(),
  contest: contestRecordSchema.optional(),
  makes_promises: z.array(z.string().min(1)).optional(),
  scheduled_effects: z
    .array(
      z.object({
        after: z.number().int().positive(),
        effects: z.partialRecord(pressureKeySchema, z.number()).optional(),
        memory_tags: z.array(z.string().min(1)).optional(),
        note: z.string().min(1),
      }),
    )
    .optional(),
  unavailable_text: z.string().min(1).optional(),
  hidden_when_unavailable: z.boolean().optional(),
});

const cardMemoryVariantRecordSchema = z.object({
  required_memory_tags: z.array(z.string().min(1)).min(1),
  title: z.string().min(1).optional(),
  date_label: z.string().min(1).optional(),
  briefing: z.string().min(1).optional(),
  situation: z.string().min(1).optional(),
});

const cardPressureVariantRecordSchema = z.object({
  conditions: z.array(pressureConditionRecordSchema).min(1),
  title: z.string().min(1).optional(),
  date_label: z.string().min(1).optional(),
  briefing: z.string().min(1).optional(),
  situation: z.string().min(1).optional(),
});

const cardContextLinkRecordSchema = z.object({
  term: z.string().min(1),
  dossier_id: z.string().min(1),
});

const cardRecordSchema = z.object({
  id: z.string().min(1),
  role_id: z.string().min(1),
  decision_point_id: z.string().min(1).optional(),
  phase_id: z.string().min(1),
  woodcut: z.string().min(1).optional(),
  date_label: z.string().min(1),
  title: z.string().min(1),
  briefing: z.string().min(1),
  situation: z.string().min(1),
  historian_note: z.string().min(1),
  source_refs: sourceRefsSchema,
  causal_claim_ids: z.array(z.string().min(1)).min(1),
  review_status: reviewStatusSchema,
  requires_memory_tags: z.array(z.string().min(1)).optional(),
  requires_any_memory_tags: z.array(z.string().min(1)).min(1).optional(),
  excludes_memory_tags: z.array(z.string().min(1)).optional(),
  requires_pressures: z.array(pressureConditionRecordSchema).optional(),
  memory_variants: z.array(cardMemoryVariantRecordSchema).optional(),
  pressure_variants: z.array(cardPressureVariantRecordSchema).optional(),
  context_links: z.array(cardContextLinkRecordSchema).optional(),
  turning_point: z.boolean().optional(),
  forced_course: z
    .object({
      requires_pressures: z.array(pressureConditionRecordSchema).min(1),
      option_id: z.string().min(1),
      note: z.string().min(1),
    })
    .optional(),
  options: z.array(cardOptionRecordSchema).min(2),
});

const dossierRecordSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  dossier_type: z.enum([
    "person",
    "document",
    "institution",
    "concept",
    "place",
    "treaty",
  ]),
  summary: z.string().min(1),
  why_it_matters: z.string().min(1),
  source_refs: sourceRefsSchema,
  review_status: reviewStatusSchema,
});

const gameDatabaseSchema = z.object({
  sources: z.array(sourceRecordSchema).min(1),
  phases: z.array(phaseRecordSchema).min(1),
  actors: z.array(actorRecordSchema).min(1),
  power_centers: z.array(powerCenterRecordSchema).min(1),
  relationships: z.array(relationshipRecordSchema).min(1),
  game_variables: z.array(gameVariableRecordSchema).min(1),
  pressure_thresholds: z.array(pressureThresholdRecordSchema).min(1),
  playable_roles: z.array(playableRoleRecordSchema).min(1),
  causal_claims: z.array(causalClaimRecordSchema).min(1),
  decision_points: z.array(decisionPointRecordSchema).min(1),
  dossiers: z.array(dossierRecordSchema).min(1),
  cards: z.array(cardRecordSchema).min(1),
});

export function validateGameDatabase(database: unknown): GameDatabase {
  const parsed = gameDatabaseSchema.parse(database);
  assertUnique(parsed.sources.map((item) => item.id), "source");
  assertUnique(parsed.phases.map((item) => item.id), "phase");
  assertUnique(parsed.actors.map((item) => item.id), "actor");
  assertUnique(parsed.power_centers.map((item) => item.id), "power center");
  assertUnique(parsed.causal_claims.map((item) => item.id), "causal claim");
  assertUnique(parsed.decision_points.map((item) => item.id), "decision point");
  assertUnique(parsed.dossiers.map((item) => item.id), "dossier");
  assertUnique(parsed.cards.map((item) => item.id), "card");
  // Axis ids and threshold ids are a shared vocabulary reused across roles, so
  // uniqueness is scoped per role rather than global.
  assertUnique(
    parsed.game_variables.map((item) => `${item.role_id}::${item.id}`),
    "game variable",
  );
  assertUnique(
    parsed.pressure_thresholds.map((item) => `${item.role_id}::${item.id}`),
    "pressure threshold",
  );

  const sourceIds = new Set(parsed.sources.map((item) => item.id));
  const phaseIds = new Set(parsed.phases.map((item) => item.id));
  const roleIds = new Set(parsed.playable_roles.map((item) => item.id));
  const actorIds = new Set(parsed.actors.map((item) => item.id));
  const powerCenterIds = new Set(parsed.power_centers.map((item) => item.id));
  const causalClaimIds = new Set(parsed.causal_claims.map((item) => item.id));
  const decisionPointIds = new Set(parsed.decision_points.map((item) => item.id));
  const dossierIds = new Set(parsed.dossiers.map((item) => item.id));

  [
    ...parsed.phases,
    ...parsed.actors,
    ...parsed.power_centers,
    ...parsed.relationships,
    ...parsed.pressure_thresholds,
    ...parsed.playable_roles,
    ...parsed.causal_claims,
    ...parsed.decision_points,
    ...parsed.dossiers,
    ...parsed.cards,
  ].forEach((record) => {
    record.source_refs.forEach((sourceRef) => {
      if (!sourceIds.has(sourceRef)) {
        throw new Error(`Unknown source reference: ${sourceRef}`);
      }
    });
  });

  assertReviewedRecordsUseReadSources(parsed, sourceIds);

  parsed.playable_roles.forEach((role) => {
    if (!actorIds.has(role.actor_id)) {
      throw new Error(`Unknown actor for role ${role.id}: ${role.actor_id}`);
    }
  });

  [...parsed.game_variables, ...parsed.pressure_thresholds].forEach((record) => {
    if (!roleIds.has(record.role_id)) {
      throw new Error(
        `Unknown role_id on axis/threshold ${record.id}: ${record.role_id}`,
      );
    }
  });

  // Every role must define a full axis framing for each of its initial pressures.
  parsed.playable_roles.forEach((role) => {
    const axisIds = new Set(
      parsed.game_variables
        .filter((axis) => axis.role_id === role.id)
        .map((axis) => axis.id),
    );
    Object.keys(role.initial_pressures).forEach((pressure) => {
      if (!axisIds.has(pressure as (typeof parsed.game_variables)[number]["id"])) {
        throw new Error(
          `Role ${role.id} is missing an axis definition for ${pressure}`,
        );
      }
    });
  });

  parsed.relationships.forEach((relationship) => {
    [relationship.from_id, relationship.to_id].forEach((id) => {
      if (!actorIds.has(id) && !powerCenterIds.has(id)) {
        throw new Error(`Unknown relationship endpoint: ${id}`);
      }
    });
  });

  parsed.decision_points.forEach((point) => {
    if (
      !actorIds.has(point.actor_or_power_center_id) &&
      !powerCenterIds.has(point.actor_or_power_center_id)
    ) {
      throw new Error(
        `Unknown decision point actor or power center: ${point.actor_or_power_center_id}`,
      );
    }
    point.causal_claim_ids.forEach((claimId) => {
      if (!causalClaimIds.has(claimId)) {
        throw new Error(`Unknown causal claim in decision point: ${claimId}`);
      }
    });
  });

  parsed.cards.forEach((card) => {
    if (!roleIds.has(card.role_id)) {
      throw new Error(`Unknown role for card ${card.id}: ${card.role_id}`);
    }
    if (!phaseIds.has(card.phase_id)) {
      throw new Error(`Unknown phase for card ${card.id}: ${card.phase_id}`);
    }
    if (card.decision_point_id && !decisionPointIds.has(card.decision_point_id)) {
      throw new Error(
        `Unknown decision point for card ${card.id}: ${card.decision_point_id}`,
      );
    }
    card.causal_claim_ids.forEach((claimId) => {
      if (!causalClaimIds.has(claimId)) {
        throw new Error(`Unknown causal claim in card ${card.id}: ${claimId}`);
      }
    });
    card.context_links?.forEach((link) => {
      if (!dossierIds.has(link.dossier_id)) {
        throw new Error(`Unknown dossier in card ${card.id}: ${link.dossier_id}`);
      }
    });
    if (
      card.forced_course &&
      !card.options.some((option) => option.id === card.forced_course?.option_id)
    ) {
      throw new Error(
        `Unknown forced_course option in card ${card.id}: ${card.forced_course.option_id}`,
      );
    }
    const rolePromises = new Set(
      (parsed.playable_roles.find((role) => role.id === card.role_id)?.promises ?? []).map(
        (promise) => promise.id,
      ),
    );
    card.options.forEach((option) => {
      option.makes_promises?.forEach((promiseId) => {
        if (!rolePromises.has(promiseId)) {
          throw new Error(`Unknown promise in option ${option.id}: ${promiseId}`);
        }
      });
      if (option.historical_option !== true) {
        if (
          !option.counterfactual_source_status ||
          !option.research_tags ||
          option.research_tags.length === 0
        ) {
          throw new Error(
            `Option ${option.id} is missing backend counterfactual tracking`,
          );
        }
      }
      option.causal_claim_ids.forEach((claimId) => {
        if (!causalClaimIds.has(claimId)) {
          throw new Error(
            `Unknown causal claim in option ${option.id}: ${claimId}`,
          );
        }
      });
    });
  });

  return parsed;
}

export function validateScholarlyReadingQueue(
  queue: unknown,
  sources: SourceRecord[],
): ScholarlyReadingQueueItem[] {
  const parsed = z.array(scholarlyReadingQueueItemSchema).parse(queue);
  assertUnique(
    parsed.map((item) => item.source_id),
    "scholarly reading queue source",
  );

  const sourceById = new Map(sources.map((source) => [source.id, source]));
  parsed.forEach((item) => {
    const source = sourceById.get(item.source_id);
    if (!source) {
      throw new Error(`Unknown scholarly reading queue source: ${item.source_id}`);
    }
    if (source.evidence_layer !== "scholarly") {
      throw new Error(
        `Reading queue source is not scholarly: ${item.source_id}`,
      );
    }
    if (
      item.status === "notes_recorded" ||
      item.status === "extraction_ready"
    ) {
      if (!item.notes_path && !source.notes_path) {
        throw new Error(
          `Scholarly source marked read without a notes path: ${item.source_id}`,
        );
      }
    }
  });

  return parsed;
}

function assertReviewedRecordsUseReadSources(
  database: GameDatabase,
  sourceIds: Set<string>,
) {
  const sourceById = new Map(database.sources.map((source) => [source.id, source]));
  const records = [
    ...database.phases,
    ...database.actors,
    ...database.power_centers,
    ...database.relationships,
    ...database.playable_roles,
    ...database.causal_claims,
    ...database.decision_points,
    ...database.cards,
  ];

  records.forEach((record) => {
    if (record.review_status !== "reviewed") return;

    record.source_refs.forEach((sourceRef) => {
      if (!sourceIds.has(sourceRef)) return;
      const source = sourceById.get(sourceRef);
      if (
        source?.evidence_layer === "scholarly" &&
        source.reading_status !== "notes_recorded" &&
        source.reading_status !== "extraction_ready"
      ) {
        throw new Error(
          `Reviewed record ${record.id} cites unread scholarly source ${sourceRef}`,
        );
      }
    });
  });
}

function assertUnique(values: string[], label: string) {
  const seen = new Set<string>();
  values.forEach((value) => {
    if (seen.has(value)) {
      throw new Error(`Duplicate ${label} id: ${value}`);
    }
    seen.add(value);
  });
}
