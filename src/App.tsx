import { ClipboardList, RotateCcw, ScrollText, ShieldAlert, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MapPanel } from "./MapPanel";
import { gameDatabase } from "./data/gameDatabase";
import type {
  CardContextLinkRecord,
  CardRecord,
  DossierRecord,
} from "./domain/types";
import {
  buildCounterfactualLedger,
  chooseOption,
  createInitialGameState,
  getCurrentCard,
  getDesignerReport,
  getForcedOption,
  getOptionAvailability,
  getOptionsForCard,
  getPressureWarnings,
  getRole,
  getRoleAxes,
  getRoleThresholds,
  resolveContest,
  scoreOutcome,
  type GameState,
} from "./game/engine";
import { cardFocusRegions, latestMapChanges } from "./game/map";
import { clearGame, loadGame, saveGame } from "./game/save";
import { endingTitlesForRole, loadDiscoveredEndings, recordEnding } from "./game/codex";
import { resolveWoodcut } from "./game/woodcut";

const defaultRoleId = "role_ferdinand_ii";

// Roles with an authored prelude scene; others go straight from select to play.
const rolesWithPrelude = new Set(["role_ferdinand_ii"]);

function woodcutFor(role: ReturnType<typeof getRole>, card: CardRecord) {
  return `${import.meta.env.BASE_URL}assets/${resolveWoodcut(role, card)}`;
}

function useMediaQuery(query: string) {
  const supported =
    typeof window !== "undefined" && typeof window.matchMedia === "function";
  const [matches, setMatches] = useState(
    () => supported && window.matchMedia(query).matches,
  );
  useEffect(() => {
    if (!supported) return;
    const media = window.matchMedia(query);
    const onChange = () => setMatches(media.matches);
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [query, supported]);
  return matches;
}

function App() {
  const [state, setState] = useState<GameState>(() => {
    const storage = getBrowserStorage();
    if (!storage) {
      return createInitialGameState(gameDatabase, defaultRoleId);
    }
    return loadGame(storage) ?? createInitialGameState(gameDatabase, defaultRoleId);
  });
  const [screen, setScreen] = useState<
    "role-select" | "primer" | "prelude" | "play"
  >(() => {
    const storage = getBrowserStorage();
    return storage && loadGame(storage) ? "play" : "role-select";
  });
  const [showAftermath, setShowAftermath] = useState(false);
  const [dossier, setDossier] = useState<{
    id: string;
    anchorEl: HTMLElement;
  } | null>(null);
  const [showDesigner, setShowDesigner] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState(defaultRoleId);
  const designerEnabled = isDesignerMode();

  const isNarrow = useMediaQuery("(max-width: 860px)");
  const role = getRole(gameDatabase, state.roleId);
  // Whose reign themes the page: the picker's selection before play, the reign
  // itself once underway. Drives both the masthead crest and the colour scheme.
  const onboarding = screen === "role-select" || screen === "primer";
  const activeRole = getRole(
    gameDatabase,
    onboarding ? selectedRoleId : state.roleId,
  );
  const card = getCurrentCard(gameDatabase, state);
  const outcome = state.completed ? scoreOutcome(gameDatabase, state) : null;
  const latestEntry = state.log.at(-1);
  const [discovered, setDiscovered] = useState(() => loadDiscoveredEndings(getBrowserStorage()));
  const [newEnding, setNewEnding] = useState<string | null>(null);
  useEffect(() => {
    if (!outcome) return;
    const storage = getBrowserStorage();
    const { codex, isNew } = recordEnding(storage, discovered, state.roleId, outcome.title);
    if (isNew) {
      setDiscovered(codex);
      setNewEnding(outcome.title);
    }
    // Record once per finished campaign.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcome?.title, state.roleId]);
  const selectedDossier = dossier
    ? gameDatabase.dossiers.find((item) => item.id === dossier.id)
    : undefined;

  function openDossier(dossierId: string, anchorEl: HTMLElement) {
    setDossier({ id: dossierId, anchorEl });
  }

  function commitChoice(cardId: string, optionId: string) {
    const next = chooseOption(gameDatabase, state, cardId, optionId);
    setState(next);
    setDossier(null);
    const storage = getBrowserStorage();
    if (storage) {
      saveGame(storage, next);
    }
    setShowAftermath(true);
  }

  function restart() {
    const next = createInitialGameState(gameDatabase, defaultRoleId);
    setState(next);
    setScreen("role-select");
    setShowAftermath(false);
    setDossier(null);
    const storage = getBrowserStorage();
    if (storage) {
      clearGame(storage);
    }
  }

  // Picking a character does not begin play: it opens the primer that explains
  // how a reign is won or lost. The reign itself begins from there.
  function choosePrimer(roleId: string) {
    setSelectedRoleId(roleId);
    setScreen("primer");
    setDossier(null);
    const storage = getBrowserStorage();
    if (storage) {
      clearGame(storage);
    }
  }

  function startRole(roleId: string) {
    const next = createInitialGameState(gameDatabase, roleId);
    setState(next);
    setScreen(rolesWithPrelude.has(roleId) ? "prelude" : "play");
    setShowAftermath(false);
    setDossier(null);
    const storage = getBrowserStorage();
    if (storage) {
      clearGame(storage);
    }
  }

  function enterFirstReport() {
    setScreen("play");
    setDossier(null);
  }

  return (
    <main className="app-shell" data-role={activeRole.id}>
      <header className={screen === "play" ? "masthead masthead-compact" : "masthead"}>
        <button className="quiet-button" type="button" onClick={restart}>
          <RotateCcw size={16} />
          New campaign
        </button>
        <img
          className="seal"
          src={`${import.meta.env.BASE_URL}assets/${activeRole.crest}`}
          alt={`Seal of ${activeRole.name}`}
        />
        <p className="eyebrow">A Thirty Years' War Political Simulator</p>
        <h1>Empire in Ashes</h1>
        <p className="dek">
          Survive a collapsing imperial order where every useful decision
          creates another problem.
        </p>
      </header>

      {screen === "role-select" ? (
        <RoleSelect
          roles={gameDatabase.playable_roles}
          discovered={discovered}
          selectedId={selectedRoleId}
          onSelect={setSelectedRoleId}
          onStart={choosePrimer}
        />
      ) : screen === "primer" ? (
        <MechanicsPrimer
          role={activeRole}
          onBack={() => setScreen("role-select")}
          onBegin={() => startRole(selectedRoleId)}
        />
      ) : screen === "prelude" ? (
        <FerdinandPrelude role={role} onContinue={enterFirstReport} />
      ) : (
        <section className="desk-grid" aria-label="Political desk">
          <aside className="side-panel">
            <PressurePanel
              state={state}
              delta={showAftermath ? latestEntry?.pressure_delta : undefined}
            />
            {designerEnabled ? (
              <button
                className="quiet-button side-toggle"
                type="button"
                onClick={() => setShowDesigner((current) => !current)}
              >
                <ClipboardList size={16} />
                Designer view
              </button>
            ) : null}
            {designerEnabled && showDesigner ? <DesignerPanel state={state} /> : null}
          </aside>

          <section className="main-panel">
            {isNarrow ? (
              <PressurePanel
                state={state}
                delta={showAftermath ? latestEntry?.pressure_delta : undefined}
                compact
              />
            ) : null}
            {showAftermath && latestEntry ? (
              <AftermathPanel
                entry={latestEntry}
                state={state}
                onContinue={() => setShowAftermath(false)}
              />
            ) : card ? (
              <EventCard
                card={card}
                state={state}
                onChoose={commitChoice}
                onSelectDossier={openDossier}
              />
            ) : (
              <OutcomePanel
                state={state}
                outcome={outcome}
                onRestart={restart}
                discovered={discovered[state.roleId] ?? []}
                newEnding={newEnding}
              />
            )}
            <MapPanel
              key={state.roleId}
              state={state}
              narrow={isNarrow}
              emphasizeChanges={showAftermath}
              focus={
                showAftermath || !card
                  ? []
                  : cardFocusRegions(card)
              }
              heading={
                !card && !showAftermath
                  ? "The Empire at the reign's end"
                  : `The Empire · ${(showAftermath ? latestEntry?.date_label : card?.date_label) ?? ""}`
              }
            />
          </section>
        </section>
      )}

      {selectedDossier && dossier ? (
        <DossierPopover
          dossier={selectedDossier}
          anchorEl={dossier.anchorEl}
          onClose={() => setDossier(null)}
        />
      ) : null}
    </main>
  );
}

function FerdinandPrelude({
  role,
  onContinue,
}: {
  role: ReturnType<typeof getRole>;
  onContinue: () => void;
}) {
  return (
    <section className="prelude-screen" aria-label="Ferdinand II's position">
      <article className="prelude-card">
        <img
          className="woodcut-band"
          src={`${import.meta.env.BASE_URL}assets/woodcut-eagle.svg`}
          alt=""
          aria-hidden="true"
        />
        <div className="dispatch-meta">
          <span>Historical position</span>
          <span>Before play begins</span>
        </div>
        <div className="date-ribbon">Before 1617</div>
        <h2>Ferdinand II's Position</h2>
        <p className="office">{role.office}</p>
        <section className="historical-brief prelude-brief">
          <p>
            Ferdinand&apos;s story begins inside the Holy Roman Empire, where
            religious division has been contained through public peace and
            imperial law. The Peace of Augsburg keeps Catholics and Lutherans
            inside one legal order, but it leaves enough ambiguity for both sides
            to claim that the settlement favors them.
          </p>
          <p>
            Three unsettled questions lie under almost every quarrel:
            ecclesiastical territories governed by Protestants, church property
            inside Lutheran lands, and the rights of subjects whose confession
            differs from their ruler&apos;s. The emperor is expected to judge within
            the constitution, not simply command it from above.
          </p>
          <p>
            Ferdinand&apos;s own political schooling comes from his years as
            archduke of Inner Austria, where Catholic restoration advanced by
            narrow readings of old concessions, favored appointments, Jesuit
            personnel, and a reform commission backed by troops. Bohemia is not
            Inner Austria: its estates preserve older claims of election,
            charter, privilege, and consent, and they can treat religious policy
            as a question of sworn liberty.
          </p>
        </section>
        <div className="prelude-ledger" aria-label="What to watch in play">
          <div>
            <strong>What every choice costs</strong>
            <span>Imperial command and Catholic confidence are bought against estate trust, a solvent treasury, and the patience of foreign courts. Each measure moves several at once.</span>
          </div>
          <div>
            <strong>The price of borrowed arms</strong>
            <span>Bavaria, the League, and a Wallenstein win battles the crown cannot — but armies on loan set their own terms, and every visible victory gives Sweden or France a reason to enter.</span>
          </div>
          <div>
            <strong>No safe extreme</strong>
            <span>Rule by force alone and the estates and Europe turn against you; rule by concession alone and Catholic confidence and the dynasty fall away. A reign survives only between the two.</span>
          </div>
        </div>
        <button className="choice-button start-role" type="button" onClick={onContinue}>
          <span>Begin</span>
          Enter the first decision
        </button>
      </article>
    </section>
  );
}

function getBrowserStorage() {
  if (typeof window === "undefined") {
    return null;
  }
  const storage = window.localStorage;
  if (
    !storage ||
    typeof storage.getItem !== "function" ||
    typeof storage.setItem !== "function" ||
    typeof storage.removeItem !== "function"
  ) {
    return null;
  }
  return storage;
}

function isDesignerMode() {
  if (typeof window === "undefined") {
    return false;
  }
  return new URLSearchParams(window.location.search).get("designer") === "1";
}

function RoleSelect({
  roles,
  discovered,
  selectedId,
  onSelect,
  onStart,
}: {
  roles: ReturnType<typeof getRole>[];
  discovered: Record<string, string[]>;
  selectedId: string;
  onSelect: (roleId: string) => void;
  onStart: (roleId: string) => void;
}) {
  const role = roles.find((item) => item.id === selectedId) ?? roles[0];
  return (
    <section className="role-select" aria-label="Choose a role">
      <div className="role-card">
        <div className="panel-title">
          <ShieldAlert size={17} />
          Choose your office
        </div>
        {roles.length > 1 ? (
          <div className="role-chooser" role="tablist" aria-label="Playable characters">
            {roles.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={item.id === role.id}
                className={
                  item.id === role.id ? "role-chip role-chip--active" : "role-chip"
                }
                onClick={() => onSelect(item.id)}
              >
                {item.name}
              </button>
            ))}
          </div>
        ) : null}
        <p className="portrait-epithet">{role.epithet}</p>
        <h2>{role.name}</h2>
        <p className="office">{role.office}</p>
        <p className="portrait-dek">{role.portrait_dek}</p>
        <dl className="portrait-beats">
          {role.portrait_beats.map((beat) => (
            <div className="portrait-beat" key={beat.label}>
              <dt>{beat.label}</dt>
              <dd>{beat.text}</dd>
            </div>
          ))}
        </dl>
        {(discovered[role.id]?.length ?? 0) > 0 ? (
          <p className="portrait-dek">
            Endings discovered: {discovered[role.id].length} of{" "}
            {endingTitlesForRole(role).length}
          </p>
        ) : null}
        <button
          className="choice-button start-role"
          type="button"
          onClick={() => onStart(role.id)}
        >
          <span>Choose</span>
          Play {role.name}
        </button>
      </div>
    </section>
  );
}

function MechanicsPrimer({
  role,
  onBack,
  onBegin,
}: {
  role: ReturnType<typeof getRole>;
  onBack: () => void;
  onBegin: () => void;
}) {
  const axes = getRoleAxes(gameDatabase, role.id);
  // The axes whose collapse ends the reign on their own, named for the player.
  const terminalAxisNames = getRoleThresholds(gameDatabase, role.id)
    .filter((t) => t.kind === "crisis" && t.collapse_tier === "terminal")
    .map((t) => axes.find((a) => a.id === t.pressure)?.name)
    .filter((name, index, list): name is string =>
      Boolean(name) && list.indexOf(name) === index,
    );

  return (
    <section className="primer-screen" aria-label="How the game works">
      <div className="role-card primer-card">
        <div className="panel-title">
          <ShieldAlert size={17} />
          Before you begin
        </div>
        <p className="portrait-epithet">{role.name} · {role.epithet}</p>
        <h2>How a reign is won or lost</h2>
        <p className="portrait-dek">
          Your reign is measured along {numberWord(axes.length)} pressures. Every
          useful choice eases some and worsens others — there is no costless
          move, only which problem you would rather have.
        </p>

        <dl className="primer-axes">
          {axes.map((axis) => (
            <div className="primer-axis" key={axis.id}>
              <dt>{axis.name}</dt>
              <dd>
                <span
                  className={
                    axis.high_is_dangerous ? "axis-pole" : "axis-pole axis-pole--danger"
                  }
                >
                  {axis.low_label}
                </span>
                <span className="axis-track" aria-hidden="true" />
                <span
                  className={
                    axis.high_is_dangerous ? "axis-pole axis-pole--danger" : "axis-pole"
                  }
                >
                  {axis.high_label}
                </span>
              </dd>
            </div>
          ))}
        </dl>

        <div className="primer-rules">
          <p>
            <span className="primer-rules__label">Collapse</span>
            Push a pressure past its breaking point and it collapses.
            {terminalAxisNames.length > 0 ? (
              <>
                {" "}
                Let <strong>{joinWithAnd(terminalAxisNames)}</strong> break and the
                reign ends outright; the others can be survived in ruin — until too
                many give way at once.
              </>
            ) : (
              " Some collapses end everything; others can be survived in ruin."
            )}
          </p>
          <p>
            <span className="primer-rules__label">The verdict</span>
            When your reign closes, your road is laid against the one history
            actually took — every turn you departed from the record is counted.
          </p>
        </div>

        <div className="primer-actions">
          <button className="quiet-button" type="button" onClick={onBack}>
            Choose another
          </button>
          <button className="choice-button start-role" type="button" onClick={onBegin}>
            <span>Begin</span>
            Take up the reign
          </button>
        </div>
      </div>
    </section>
  );
}

function numberWord(n: number): string {
  const words = [
    "zero",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
  ];
  return words[n] ?? String(n);
}

function joinWithAnd(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function PressurePanel({
  state,
  delta,
  compact = false,
}: {
  state: GameState;
  delta?: Partial<Record<string, number>>;
  compact?: boolean;
}) {
  const warnings = new Map(
    getPressureWarnings(
      state.pressures,
      getRoleThresholds(gameDatabase, state.roleId),
    ).map((warning) => [warning.pressure, warning.message]),
  );

  return (
    <section className={compact ? "pressure-panel pressure-panel--compact" : "pressure-panel"}>
      <div className="panel-title">
        <ScrollText size={17} />
        Pressures
      </div>
      {getRoleAxes(gameDatabase, state.roleId).map((variable) => {
        const value = state.pressures[variable.id];
        const danger = variable.high_is_dangerous ? value >= 65 : value < 35;
        const change = delta?.[variable.id] ?? 0;
        const warning = warnings.get(variable.id);
        return (
          <div
            className={`pressure${change ? " changed" : ""}${warning ? " at-risk" : ""}`}
            key={variable.id}
          >
            <div className="pressure-row">
              <span>{variable.name}</span>
              <span className="pressure-amount">
                {change ? (
                  <span
                    className={`pressure-delta show ${change > 0 ? "up" : "down"}`}
                  >
                    {change > 0 ? `+${change}` : change}
                  </span>
                ) : null}
                <b className={danger ? "danger" : ""}>{value}</b>
              </span>
            </div>
            <div className="meter" aria-hidden="true">
              <div
                className={danger ? "meter-fill danger-fill" : "meter-fill"}
                style={{ width: `${value}%` }}
              />
            </div>
            {warning ? (
              <small className="pressure-alarm">⚠ {warning}</small>
            ) : (
              <small>{value >= 50 ? variable.high_label : variable.low_label}</small>
            )}
          </div>
        );
      })}
    </section>
  );
}

function EventCard({
  card,
  state,
  onChoose,
  onSelectDossier,
}: {
  card: CardRecord;
  state: GameState;
  onChoose: (cardId: string, optionId: string) => void;
  onSelectDossier: (dossierId: string, anchorEl: HTMLElement) => void;
}) {
  const options = getOptionsForCard(card, state);
  const forced = getForcedOption(card, state);
  const role = getRole(gameDatabase, state.roleId);
  // A card that exists only off the historical line.
  const offHistory =
    !card.options.some((option) => option.historical_option) &&
    card.options.some((option) => option.research_tags?.includes("alt_history_branch"));

  return (
    <article className="event-card">
      <img
        className="woodcut-band"
        src={woodcutFor(role, card)}
        alt=""
        aria-hidden="true"
      />
      <div className="date-ribbon">{card.date_label}</div>
      <h2>
        {card.title}
        {offHistory ? <span className="branch-badge">Alternate history</span> : null}
      </h2>
      <section className="historical-brief">
        <LinkedParagraph
          text={card.briefing}
          links={card.context_links}
          onSelectDossier={onSelectDossier}
        />
        <LinkedParagraph
          text={card.situation}
          links={card.context_links}
          onSelectDossier={onSelectDossier}
        />
      </section>

      {forced ? (
        <p className="forced-banner">
          <span>The decision is no longer yours</span>
          {card.forced_course?.note}
        </p>
      ) : null}
      <div className="choices" aria-label="Choices">
        {options.map((option) => {
          const availability = getOptionAvailability(option, state);
          const contest =
            option.contest && availability.available
              ? resolveContest(gameDatabase, option, state)
              : null;
          const button = (
            <button
              className="choice-button"
              disabled={!availability.available}
              key={option.id}
              type="button"
              title={availability.reason}
              onClick={() => onChoose(card.id, option.id)}
            >
              {availability.available ? null : (
                <span>Not credible in this situation</span>
              )}
              {availability.available ? option.label : availability.reason}
            </button>
          );
          if (!contest || !option.contest) return button;
          const rank = option.contest.outcomes.findIndex(
            (outcome) => outcome.id === contest.outcome_id,
          );
          const oddsClass =
            rank === 0
              ? "prospect__odds is-good"
              : rank === option.contest.outcomes.length - 1
                ? "prospect__odds is-bad"
                : "prospect__odds";
          return (
            <div className="choice-wrap" key={option.id}>
              {button}
              <div className="prospect" aria-label={`Prospects: ${contest.title}`}>
                <div className="prospect__head">
                  <span>{contest.title}</span>
                  <span className={oddsClass}>{contest.prospect}</span>
                </div>
                {contest.factors.length ? (
                  <ul>
                    {contest.factors.map((factor) => (
                      <li
                        key={factor.label}
                        className={factor.weight > 0 ? "is-plus" : "is-minus"}
                      >
                        {factor.label}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <ul>
                    <li>Nothing you have done tells for or against you.</li>
                  </ul>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </article>
  );
}

function LinkedParagraph({
  text,
  links = [],
  onSelectDossier,
}: {
  text: string;
  links?: CardContextLinkRecord[];
  onSelectDossier: (dossierId: string, anchorEl: HTMLElement) => void;
}) {
  if (links.length === 0) {
    return <p>{text}</p>;
  }

  const activeLinks = [...links].sort((a, b) => b.term.length - a.term.length);
  const parts: Array<string | { link: CardContextLinkRecord; text: string }> = [];
  let cursor = 0;

  while (cursor < text.length) {
    const match = activeLinks
      .map((link) => ({
        link,
        index: text.toLowerCase().indexOf(link.term.toLowerCase(), cursor),
      }))
      .filter((item) => item.index >= 0)
      .sort((a, b) => a.index - b.index || b.link.term.length - a.link.term.length)[0];

    if (!match) {
      parts.push(text.slice(cursor));
      break;
    }
    if (match.index > cursor) {
      parts.push(text.slice(cursor, match.index));
    }
    parts.push({
      link: match.link,
      text: text.slice(match.index, match.index + match.link.term.length),
    });
    cursor = match.index + match.link.term.length;
  }

  return (
    <p>
      {parts.map((part, index) =>
        typeof part === "string" ? (
          <span key={`${part}-${index}`}>{part}</span>
        ) : (
          <button
            className="context-link"
            key={`${part.link.dossier_id}-${index}`}
            type="button"
            onClick={(event) =>
              onSelectDossier(part.link.dossier_id, event.currentTarget)
            }
          >
            {part.text}
          </button>
        ),
      )}
    </p>
  );
}

function DossierPopover({
  dossier,
  anchorEl,
  onClose,
}: {
  dossier: DossierRecord;
  anchorEl: HTMLElement;
  onClose: () => void;
}) {
  const panelRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{
    top: number;
    left: number;
    width: number;
    maxHeight: number;
    placement: "above" | "below";
  } | null>(null);

  useLayoutEffect(() => {
    function place() {
      const a = anchorEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const margin = 12;
      const gap = 8;
      const width = Math.min(360, vw - margin * 2);
      const panelH = panelRef.current?.offsetHeight ?? 280;
      const spaceBelow = vh - a.bottom - gap - margin;
      const spaceAbove = a.top - gap - margin;
      const below = spaceBelow >= Math.min(panelH, 220) || spaceBelow >= spaceAbove;
      const maxHeight = Math.max(160, below ? spaceBelow : spaceAbove);
      const top = below
        ? a.bottom + gap
        : Math.max(margin, a.top - gap - Math.min(panelH, maxHeight));
      const left = Math.min(Math.max(margin, a.left), vw - width - margin);
      setPos({ top, left, width, maxHeight, placement: below ? "below" : "above" });
    }
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchorEl]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="dossier-overlay" onClick={onClose}>
      <aside
        ref={panelRef}
        className={`dossier-popover dossier-popover--${pos?.placement ?? "below"}`}
        role="dialog"
        aria-label="Dossier"
        onClick={(event) => event.stopPropagation()}
        style={
          pos
            ? {
                top: pos.top,
                left: pos.left,
                width: pos.width,
                maxHeight: pos.maxHeight,
              }
            : { visibility: "hidden" }
        }
      >
        <button
          className="dossier-close"
          type="button"
          onClick={onClose}
          aria-label="Close dossier"
        >
          <X size={14} />
        </button>
        <div className="panel-title">Dossier</div>
        <h3>{dossier.title}</h3>
        <p className="dossier-type">{dossier.dossier_type}</p>
        <p>{dossier.summary}</p>
        <strong>Why it matters</strong>
        <p>{dossier.why_it_matters}</p>
      </aside>
    </div>
  );
}

function DesignerPanel({ state }: { state: GameState }) {
  const report = getDesignerReport(gameDatabase, state);

  return (
    <section className="designer-panel" aria-label="Designer docket">
      <div className="panel-title">
        <ClipboardList size={16} />
        Designer docket
      </div>
      <DesignerLine label="Current dispatch" value={report.current_card_id ?? "none"} />
      <DesignerLine
        label="Remaining dispatches"
        value={`${report.remaining_cards.length}`}
      />
      <div className="designer-scroll">
        {report.remaining_cards.slice(0, 12).map((card) => (
          <article key={card.card_id}>
            <b>{card.card_id}</b>
            <span>
              {card.date_label} - {card.title}
            </span>
          </article>
        ))}
      </div>
      <div className="designer-group">
        <strong>Current courses</strong>
        {report.current_options.map((option) => (
          <p key={option.option_id}>
            <b>{option.available ? "open" : "locked"}</b> {option.option_id}
            {option.reason ? ` - ${option.reason}` : ""}
          </p>
        ))}
      </div>
      <div className="designer-group">
        <strong>Active thresholds</strong>
        {report.active_thresholds.map((threshold) => (
          <p key={threshold.threshold_id}>
            <b>{threshold.kind}</b> {threshold.label}
          </p>
        ))}
        {report.active_thresholds.length === 0 ? <p>None at this point.</p> : null}
      </div>
      <div className="designer-group">
        <strong>Skipped or gated</strong>
        {report.skipped_cards.slice(0, 8).map((card) => (
          <p key={card.card_id}>
            <b>{card.card_id}</b> - {card.reasons.join("; ")}
          </p>
        ))}
        {report.skipped_cards.length === 0 ? <p>None at this point.</p> : null}
      </div>
      <div className="designer-group">
        <strong>Memory tags</strong>
        <p>{report.memory_tags.length ? report.memory_tags.join(", ") : "none"}</p>
      </div>
    </section>
  );
}

function DesignerLine({ label, value }: { label: string; value: string }) {
  return (
    <p className="designer-line">
      <strong>{label}</strong>
      <span>{value}</span>
    </p>
  );
}

function AftermathPanel({
  entry,
  state,
  onContinue,
}: {
  entry: GameState["log"][number];
  state: GameState;
  onContinue: () => void;
}) {
  const roleId = state.roleId;
  const axes = getRoleAxes(gameDatabase, roleId);
  const mapChanges = latestMapChanges(state);
  const playedCard = gameDatabase.cards.find((item) => item.id === entry.card_id);
  const historical = playedCard?.options.find((option) => option.historical_option);
  const departed = historical && historical.id !== entry.option_id ? historical : null;
  const deltas = Object.entries(entry.pressure_delta ?? {})
    .filter(([, value]) => value)
    .sort(([, a], [, b]) => Math.abs(b) - Math.abs(a))
    .map(([key, value]) => {
      const variable = axes.find((item) => item.id === key);
      const rising = (value as number) > 0;
      // A shift "helps" Ferdinand when a good pressure rises or a dangerous one falls.
      const beneficial = variable?.high_is_dangerous ? !rising : rising;
      return { key, name: variable?.name ?? key, value: value as number, beneficial };
    });

  return (
    <section className="aftermath-panel" aria-label="Aftermath">
      <div className="panel-title">Aftermath</div>
      <strong>{entry.choice}</strong>
      <p>{entry.aftermath ?? entry.consequence}</p>
      {entry.contest ? (
        <div className="contest-result">
          <strong>{entry.contest.title}</strong>
          <p className="contest-title">{entry.contest.outcome_label}</p>
          {entry.contest.factors.length ? (
            <ul>
              {entry.contest.factors.map((factor) => (
                <li key={factor.label}>
                  {factor.weight > 0 ? "For you: " : "Against you: "}
                  {factor.label}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      {departed ? (
        <p className="fork-line closes">
          History went another way — {departed.label}
        </p>
      ) : null}
      {mapChanges.map((change) => (
        <p className="map-line" key={change.rule_id}>
          {change.note}
        </p>
      ))}
      {deltas.length ? (
        <div className="aftermath-deltas" aria-label="Pressure shifts">
          {deltas.map((delta) => (
            <span
              className={delta.beneficial ? "delta-chip up" : "delta-chip down"}
              key={delta.key}
            >
              {delta.name} {delta.value > 0 ? `+${delta.value}` : delta.value}
            </span>
          ))}
        </div>
      ) : null}
      {entry.deferred_notes?.map((note) => (
        <p className="deferred-line" key={note}>
          {note}
        </p>
      ))}
      <DocketLines changes={entry.docket_changes ?? []} />
      <button className="choice-button continue-button" type="button" onClick={onContinue}>
        <span>Continue</span>
        Proceed to the next decision
      </button>
    </section>
  );
}

// Doors opened and closed by a choice. A branch can open or close a whole arc at
// once, so more than two in one direction are gathered into a single line.
function DocketLines({ changes }: { changes: GameState["log"][number]["docket_changes"] }) {
  const added = changes.filter((change) => change.kind === "added");
  const removed = changes.filter((change) => change.kind === "removed");
  const lines: { kind: "added" | "removed"; text: string }[] = [];
  if (added.length > 2) {
    lines.push({
      kind: "added",
      text: `A new road opens — ${added.map((c) => c.title).join(", ")} now enter the record.`,
    });
  } else {
    added.forEach((c) =>
      lines.push({ kind: "added", text: `A door opens — ${c.date_label}, ${c.title} now enters the record.` }),
    );
  }
  if (removed.length > 2) {
    lines.push({
      kind: "removed",
      text: `The road history took closes — ${removed.map((c) => c.title).join(", ")} will not come forward in the same form.`,
    });
  } else {
    removed.forEach((c) =>
      lines.push({
        kind: "removed",
        text: `A door closes — ${c.date_label}, ${c.title} will not come forward in the same form.`,
      }),
    );
  }
  return (
    <>
      {lines.map((line) => (
        <p className={line.kind === "added" ? "fork-line opens" : "fork-line closes"} key={line.text}>
          {line.text}
        </p>
      ))}
    </>
  );
}

function OutcomePanel({
  state,
  outcome,
  onRestart,
  discovered,
  newEnding,
}: {
  state: GameState;
  outcome: ReturnType<typeof scoreOutcome> | null;
  onRestart: () => void;
  discovered: string[];
  newEnding: string | null;
}) {
  const role = getRole(gameDatabase, state.roleId);
  const allEndings = endingTitlesForRole(role);
  const failed = Boolean(outcome?.failure);
  const endDate = state.log.at(-1)?.date_label ?? "";
  const endYear = endDate.match(/\d{4}/)?.[0] ?? endDate;

  return (
    <article className={`event-card outcome-card${outcome?.defeat ? " is-defeat" : ""}`}>
      <div className="dispatch-meta">
        <span>{failed ? "The reign breaks off" : "Memorial of the reign"}</span>
        {endDate ? <span>As of {endDate}</span> : null}
      </div>
      {endYear ? <div className="date-ribbon">{endYear}</div> : null}
      <p className="outcome-eyebrow">The verdict of the record</p>
      <h2>{outcome?.title ?? "Campaign Complete"}</h2>
      <p className="situation">{outcome?.legacy}</p>
      <p className="situation">{outcome?.inheritance}</p>
      {outcome?.path_signals.length ? (
        <div className="outcome-path">
          <h3>Marks on the record</h3>
          <ul>
            {outcome.path_signals.map((signal) => (
              <li key={signal}>{signal}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="outcome-columns">
        <div>
          <h3>What held</h3>
          <OutcomeList
            items={outcome?.strengths ?? []}
            fallback="Nothing stood secure."
            pressures={state.pressures}
            roleId={state.roleId}
          />
        </div>
        <div>
          <h3>What gave way</h3>
          <OutcomeList
            items={outcome?.dangers ?? []}
            fallback="Nothing was driven to ruin."
            pressures={state.pressures}
            roleId={state.roleId}
          />
        </div>
      </div>
      <CounterfactualLedger state={state} />
      {outcome?.comparison ? (
        <p className="historian-note">
          <span className="historian-note__label">Against the record</span>
          {outcome.comparison}
        </p>
      ) : null}
      <section className="codex" aria-label="Endings discovered">
        <h3>
          Endings discovered for {role.name}: {discovered.length} of {allEndings.length}
        </h3>
        <ul>
          {allEndings.map((title) => {
            const found = discovered.includes(title);
            return (
              <li
                key={title}
                className={
                  !found ? "is-locked" : title === newEnding ? "is-new" : undefined
                }
              >
                {found ? title : "An ending not yet reached"}
                {found && title === newEnding ? " — new" : ""}
              </li>
            );
          })}
        </ul>
      </section>
      <button className="choice-button restart-choice" type="button" onClick={onRestart}>
        <span>Return</span>
        Begin a new campaign
      </button>
    </article>
  );
}

function CounterfactualLedger({ state }: { state: GameState }) {
  const ledger = buildCounterfactualLedger(gameDatabase, state);
  // Only forks where history records a course are counterfactuals; show those.
  const recorded = ledger.filter((row) => row.historical_label);
  if (recorded.length === 0) {
    return null;
  }
  const diverged = recorded.filter((row) => row.diverged);
  const kept = recorded.length - diverged.length;

  return (
    <section className="outcome-path" aria-label="The road not taken">
      <h3>The road not taken</h3>
      <p className="situation">
        {diverged.length === 0
          ? "At every recorded fork, the reign held to the course history attests — the same road, walked again."
          : `At ${diverged.length} ${diverged.length === 1 ? "turn" : "turns"} the reign broke from the record — proof, in your own hand, that it could have run otherwise.`}
      </p>
      {diverged.length > 0 ? (
        <div className="outcome-ledger">
          {diverged.map((row) => (
            <div className="ledger-row diverged" key={`${row.date_label}-${row.title}`}>
              <div className="ledger-head">
                <span>
                  {row.date_label} — {row.title}
                </span>
                <span>Departed from the record</span>
              </div>
              <div className="ledger-cols">
                <div className="ledger-col">
                  <strong>You chose</strong>
                  <span>{row.chosen_label}</span>
                </div>
                <div className="ledger-col">
                  <strong>History records</strong>
                  <span>{row.historical_label}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
      {kept > 0 && diverged.length > 0 ? (
        <p className="ledger-kept-note">
          At the other {kept} recorded {kept === 1 ? "turn" : "turns"}, you held to
          history&apos;s course.
        </p>
      ) : null}
    </section>
  );
}

function OutcomeList({
  items,
  fallback,
  pressures,
  roleId,
}: {
  items: string[];
  fallback: string;
  pressures: GameState["pressures"];
  roleId: string;
}) {
  if (items.length === 0) {
    return <p>{fallback}</p>;
  }
  const axes = getRoleAxes(gameDatabase, roleId);
  return (
    <ul>
      {items.map((key) => {
        const variable = axes.find((item) => item.id === key);
        if (!variable) {
          return <li key={key}>{key}</li>;
        }
        // The qualitative read the pressure panel uses, as the reign's final state.
        const value = pressures[variable.id];
        const state = value >= 50 ? variable.high_label : variable.low_label;
        return (
          <li key={key}>
            {variable.name} — <em>{state}</em>
          </li>
        );
      })}
    </ul>
  );
}

export default App;
