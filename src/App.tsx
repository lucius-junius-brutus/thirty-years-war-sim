import { ClipboardList, Handshake, Landmark, RotateCcw, ScrollText, ShieldAlert, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MapPanel } from "./MapPanel";
import { gameDatabase } from "./data/gameDatabase";
import type {
  CardContextLinkRecord,
  CardOptionRecord,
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
  changePolicy,
  normalizeState,
  previewCouncil,
  promisesBrokenByOption,
  promisesMadeByOption,
  resolveContest,
  rulerMustDecide,
  runCouncil,
  scoreOutcome,
  type GameState,
  type PromiseNote,
} from "./game/engine";
import { cardFocusRegions, mapChangesSince } from "./game/map";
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
    const saved = loadGame(storage);
    return saved
      ? normalizeState(gameDatabase, saved)
      : createInitialGameState(gameDatabase, defaultRoleId);
  });
  const [screen, setScreen] = useState<
    "role-select" | "primer" | "prelude" | "play"
  >(() => {
    const storage = getBrowserStorage();
    return storage && loadGame(storage) ? "play" : "role-select";
  });
  const [showAftermath, setShowAftermath] = useState(false);
  // Where the aftermath being shown began in the log (a council sitting covers
  // several entries), and which ordinary matter the ruler has taken in hand.
  const [aftermathFrom, setAftermathFrom] = useState(0);
  const [inHand, setInHand] = useState<string | null>(null);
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
  const aftermathEntries = state.log.slice(aftermathFrom);
  const aftermathDelta = sumDeltas(aftermathEntries);
  const rulerDecides = card
    ? Boolean(rulerMustDecide(gameDatabase, state, card)) || inHand === card.id
    : false;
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

  function commit(next: GameState, from: number) {
    setState(next);
    setDossier(null);
    setInHand(null);
    const storage = getBrowserStorage();
    if (storage) {
      saveGame(storage, next);
    }
    setAftermathFrom(from);
    setShowAftermath(true);
  }

  function commitChoice(cardId: string, optionId: string) {
    commit(chooseOption(gameDatabase, state, cardId, optionId), state.log.length);
  }

  function letCouncilProceed(count: number) {
    commit(runCouncil(gameDatabase, state, count), state.log.length);
  }

  function setPolicy(policyId: string, stanceId: string) {
    const next = changePolicy(gameDatabase, state, policyId, stanceId);
    setState(next);
    const storage = getBrowserStorage();
    if (storage) saveGame(storage, next);
  }

  function restart() {
    const next = createInitialGameState(gameDatabase, defaultRoleId);
    setState(next);
    setScreen("role-select");
    setShowAftermath(false);
    setInHand(null);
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
    setInHand(null);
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
          Rule a divided Empire through the Thirty Years' War, where every
          remedy brings a new trouble.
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
              delta={showAftermath ? aftermathDelta : undefined}
            />
            <PromisesPanel state={state} />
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
                delta={showAftermath ? aftermathDelta : undefined}
                compact
              />
            ) : null}
            {showAftermath && latestEntry ? (
              aftermathEntries.length > 1 ? (
                <CouncilAftermath
                  entries={aftermathEntries}
                  from={aftermathFrom}
                  state={state}
                  delta={aftermathDelta}
                  onContinue={() => setShowAftermath(false)}
                />
              ) : (
                <AftermathPanel
                  entry={latestEntry}
                  state={state}
                  onContinue={() => setShowAftermath(false)}
                />
              )
            ) : card && rulerDecides ? (
              <EventCard
                card={card}
                state={state}
                inHand={inHand === card.id}
                onChoose={commitChoice}
                onReturn={inHand === card.id ? () => setInHand(null) : undefined}
                onSelectDossier={openDossier}
              />
            ) : card ? (
              <CouncilPanel
                state={state}
                onProceed={letCouncilProceed}
                onTakeInHand={(cardId) => setInHand(cardId)}
                onSetPolicy={setPolicy}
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
            {isNarrow ? <PromisesPanel state={state} compact /> : null}
            <MapPanel
              key={state.roleId}
              state={state}
              narrow={isNarrow}
              emphasizeChanges={showAftermath}
              focus={
                showAftermath || !card || !rulerDecides
                  ? []
                  : cardFocusRegions(card)
              }
              heading={
                !card && !showAftermath
                  ? "The Empire at the reign's end"
                  : `The Empire · ${(showAftermath || !rulerDecides ? latestEntry?.date_label : card?.date_label) ?? ""}`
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
            For sixty years the Holy Roman Empire has kept its religions from
            open war by public peace and imperial law. The Peace of Augsburg
            holds Catholics and Lutherans within one law, but it is vague enough
            that each side reads it in its own favour.
          </p>
          <p>
            Three unsettled questions lie under almost every quarrel: church
            lands ruled by Protestants, church property within Lutheran states,
            and the rights of subjects whose religion differs from their
            prince&apos;s. The emperor is expected to judge these according to the
            constitution, and not simply to give orders.
          </p>
          <p>
            Ferdinand learned to govern as archduke of Inner Austria. There he
            restored the Catholic faith by reading old concessions narrowly,
            appointing Catholics and Jesuits to office, and sending out a reform
            commission with soldiers behind it. Bohemia is not Inner Austria. Its
            estates hold older rights of election, charter and consent, and they
            treat religion as a matter of liberties sworn to them by their kings.
          </p>
        </section>
        <div className="prelude-ledger" aria-label="What to watch in play">
          <div>
            <strong>What every choice costs</strong>
            <span>The emperor's authority and the Catholic party's confidence are bought with the trust of the estates, the money in the treasury, and the patience of foreign courts. Each measure moves several of these at once.</span>
          </div>
          <div>
            <strong>Borrowed armies</strong>
            <span>Bavaria, the League and Wallenstein can win battles the crown cannot. Their armies come on their own terms, and every victory gives Sweden or France another reason to come in.</span>
          </div>
          <div>
            <strong>No safe extreme</strong>
            <span>Rule by force alone, and the estates and the rest of Europe turn against you. Rule by concession alone, and the Catholic party and your own house desert you. A reign survives only between the two.</span>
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
          Your reign is measured by {numberWord(axes.length)} pressures. Every
          choice eases some of them and worsens others. You must decide which
          troubles you would rather have.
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
            Push a pressure past its breaking point and it gives way.
            {terminalAxisNames.length > 0 ? (
              <>
                {" "}
                If <strong>{joinWithAnd(terminalAxisNames)}</strong> breaks, the
                reign ends outright. The others can break and the reign go on in
                ruin, until too many give way at once.
              </>
            ) : (
              " Some collapses end everything; others can be survived in ruin."
            )}
          </p>
          <p>
            <span className="primer-rules__label">The council</span>
            You decide the great turning points of the reign yourself. Lesser
            business goes to your council, which settles it by the standing
            orders you give. You may take any matter in hand.
          </p>
          <p>
            <span className="primer-rules__label">Your word</span>
            Some choices pledge your word to a prince, an ally or an estate. A
            broken promise costs more than the choice alone, and is remembered.
          </p>
          <p>
            <span className="primer-rules__label">The verdict</span>
            When your reign ends, your course is set beside the one history
            took, and every time you departed from it is counted. At some turns
            a different choice leads to a different war.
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
  inHand = false,
  onChoose,
  onReturn,
  onSelectDossier,
}: {
  card: CardRecord;
  state: GameState;
  inHand?: boolean;
  onChoose: (cardId: string, optionId: string) => void;
  onReturn?: () => void;
  onSelectDossier: (dossierId: string, anchorEl: HTMLElement) => void;
}) {
  const why = rulerMustDecide(gameDatabase, state, card);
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
      {why === "turning_point" ? (
        <p className="turning-banner">A turning point of the reign</p>
      ) : why === "oath" ? (
        <p className="turning-banner peril">Your word is pledged on every side: you must choose whom to fail</p>
      ) : why === "peril" ? (
        <p className="turning-banner peril">The council will not decide this alone: the reign is in danger</p>
      ) : inHand ? (
        <p className="turning-banner quiet">
          You have taken this matter in hand
          {onReturn ? (
            <button className="link-button" type="button" onClick={onReturn}>
              Leave it to the council
            </button>
          ) : null}
        </p>
      ) : null}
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
                <span>Not possible now</span>
              )}
              {availability.available ? option.label : availability.reason}
              {availability.available ? <PromiseChips state={state} option={option} /> : null}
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
  const mapChanges = mapChangesSince(state, state.log.length - 1);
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
          History went another way: {departed.label}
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
      <PromiseNotes notes={entry.promise_notes ?? []} />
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

// When a choice changes what lies ahead, say so without naming what is coming:
// a sense that history has turned, not a list of future events.
function DocketLines({ changes }: { changes: GameState["log"][number]["docket_changes"] }) {
  const opened = changes.some((change) => change.kind === "added");
  const closed = changes.some((change) => change.kind === "removed");
  const big = changes.length > 2;
  let text: string | null = null;
  if (big && closed) {
    text = "Here the course of events leaves the road history took. What follows was never written in any chronicle.";
  } else if (opened && closed) {
    text = "Some things that were to come will not come now, and others will that would not have.";
  } else if (opened) {
    text = "This will have consequences that history did not see.";
  } else if (closed) {
    text = "Something that history records will not now come to pass.";
  }
  if (!text) return null;
  return <p className={closed ? "fork-line closes" : "fork-line opens"}>{text}</p>;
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
          <h3>What marked the reign</h3>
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
                {found && title === newEnding ? " (new)" : ""}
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
          ? "At every turn where history records a choice, you made the same one."
          : `At ${diverged.length} ${diverged.length === 1 ? "turn" : "turns"} you chose differently from the man himself.`}
      </p>
      {diverged.length > 0 ? (
        <div className="outcome-ledger">
          {diverged.map((row) => (
            <div className="ledger-row diverged" key={`${row.date_label}-${row.title}`}>
              <div className="ledger-head">
                <span>
                  {row.date_label}: {row.title}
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
            {variable.name}: <em>{state}</em>
          </li>
        );
      })}
    </ul>
  );
}

export default App;

function sumDeltas(entries: GameState["log"]) {
  const total: Partial<Record<string, number>> = {};
  for (const entry of entries) {
    for (const [key, value] of Object.entries(entry.pressure_delta ?? {})) {
      total[key] = (total[key] ?? 0) + (value as number);
    }
  }
  for (const key of Object.keys(total)) if (!total[key]) delete total[key];
  return total;
}

function partyOf(promises: { party: string }[]) {
  return joinWithAnd([...new Set(promises.map((promise) => promise.party))]);
}

function PromiseChips({ state, option }: { state: GameState; option: CardOptionRecord }) {
  const breaks = promisesBrokenByOption(gameDatabase, state, option);
  const gives = promisesMadeByOption(gameDatabase, state, option);
  if (!breaks.length && !gives.length) return null;
  return (
    <span className="promise-chips">
      {breaks.length ? <span className="promise-chip breaks">Breaks your word to {partyOf(breaks)}</span> : null}
      {gives.length ? <span className="promise-chip gives">Gives your word to {partyOf(gives)}</span> : null}
    </span>
  );
}

function PromiseNotes({ notes }: { notes: PromiseNote[] }) {
  if (!notes.length) return null;
  return (
    <>
      {notes.map((note) => (
        <p className={`promise-line ${note.kind}`} key={`${note.kind}-${note.promise_id}`}>
          <span>
            {note.kind === "made" ? "Your word given" : note.kind === "kept" ? "Your word kept" : "Your word broken"}
          </span>
          {note.text}
        </p>
      ))}
    </>
  );
}

function PromisesPanel({ state, compact = false }: { state: GameState; compact?: boolean }) {
  const records = new Map(
    (getRole(gameDatabase, state.roleId).promises ?? []).map((promise) => [promise.id, promise]),
  );
  const open = state.promises.filter((promise) => promise.status === "open");
  const kept = state.promises.filter((promise) => promise.status === "kept").length;
  const broken = state.promises.filter((promise) => promise.status === "broken").length;
  if (!state.promises.length) {
    if (compact) return null;
    return (
      <section className="promises-panel">
        <div className="panel-title">
          <Handshake size={17} />
          Your word
        </div>
        <p className="promises-empty">You have given no promises yet. What you promise will be held against you.</p>
      </section>
    );
  }
  return (
    <section className={compact ? "promises-panel promises-panel--compact" : "promises-panel"}>
      <div className="panel-title">
        <Handshake size={17} />
        Your word
      </div>
      {open.length ? (
        <ul>
          {open.map((promise) => {
            const record = records.get(promise.id);
            return (
              <li key={promise.id}>
                <strong>{capitalize(record?.party ?? "")}</strong>
                {compact ? null : <span>{record?.text}</span>}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="promises-empty">No promise stands open.</p>
      )}
      {kept || broken ? (
        <p className="promises-tally">
          {kept ? `Kept: ${kept}` : null}
          {kept && broken ? " · " : null}
          {broken ? `Broken: ${broken}` : null}
        </p>
      ) : null}
    </section>
  );
}

function formatCost(state: GameState, cost: Partial<Record<string, number>>) {
  const axes = getRoleAxes(gameDatabase, state.roleId);
  return Object.entries(cost)
    .map(([key, value]) => `${axes.find((axis) => axis.id === key)?.name ?? key} ${value! > 0 ? "+" : ""}${value}`)
    .join(", ");
}

function CouncilPanel({
  state,
  onProceed,
  onTakeInHand,
  onSetPolicy,
}: {
  state: GameState;
  onProceed: (count: number) => void;
  onTakeInHand: (cardId: string) => void;
  onSetPolicy: (policyId: string, stanceId: string) => void;
}) {
  const role = getRole(gameDatabase, state.roleId);
  const items = previewCouncil(gameDatabase, state);
  const first = items[0];
  const free = state.log.length === 0;
  const cost = formatCost(state, role.policy_change_cost ?? {});
  return (
    <section className="council-panel" aria-label="Council business">
      <div className="panel-title">
        <Landmark size={17} />
        Business of the council
      </div>
      <p className="council-dek">
        Your councillors will settle these matters by your standing orders. The
        next great decision of the reign comes after them.
      </p>
      <ol className="council-items">
        {items.map((item, index) => {
          const gives = promisesMadeByOption(gameDatabase, state, item.option);
          return (
            <li key={item.card.id}>
              <span className="council-date">{item.card.date_label}</span>
              <span className="council-title">{item.card.title}</span>
              <span className="council-course">The council will: {item.option.label}</span>
              {gives.length ? (
                <span className="promise-chip gives">Gives your word to {partyOf(gives)}</span>
              ) : null}
              {index === 0 ? (
                <button className="link-button" type="button" onClick={() => onTakeInHand(item.card.id)}>
                  Take this in hand
                </button>
              ) : null}
            </li>
          );
        })}
      </ol>
      <button
        className="choice-button continue-button"
        type="button"
        onClick={() => onProceed(items.length)}
        disabled={!first}
      >
        <span>Let the council proceed</span>
        {items.length === 1 ? "Settle this matter" : `Settle these ${numberWord(items.length)} matters`}
      </button>
      <div className="standing-orders" aria-label="Standing orders">
        <div className="orders-title">Standing orders</div>
        <p className="orders-dek">
          {free
            ? "Set them as you like before the reign begins."
            : `A change of course is noticed at court: ${cost}.`}
        </p>
        {(role.policies ?? []).map((policy) => (
          <fieldset className="order" key={policy.id}>
            <legend>{policy.name}</legend>
            {policy.stances.map((stance) => {
              const selected = state.policies[policy.id] === stance.id;
              return (
                <button
                  type="button"
                  key={stance.id}
                  className={selected ? "order-stance is-selected" : "order-stance"}
                  aria-pressed={selected}
                  title={stance.summary}
                  onClick={() => onSetPolicy(policy.id, stance.id)}
                >
                  {stance.label}
                </button>
              );
            })}
            <small>{policy.stances.find((stance) => stance.id === state.policies[policy.id])?.summary}</small>
          </fieldset>
        ))}
      </div>
    </section>
  );
}

function CouncilAftermath({
  entries,
  from,
  state,
  delta,
  onContinue,
}: {
  entries: GameState["log"];
  from: number;
  state: GameState;
  delta: Partial<Record<string, number>>;
  onContinue: () => void;
}) {
  const axes = getRoleAxes(gameDatabase, state.roleId);
  const mapChanges = mapChangesSince(state, from);
  const notes = entries.flatMap((entry) => entry.promise_notes ?? []);
  const docket = entries.flatMap((entry) => entry.docket_changes ?? []);
  const deltas = Object.entries(delta)
    .sort(([, a], [, b]) => Math.abs(b as number) - Math.abs(a as number))
    .map(([key, value]) => {
      const variable = axes.find((item) => item.id === key);
      const rising = (value as number) > 0;
      const beneficial = variable?.high_is_dangerous ? !rising : rising;
      return { key, name: variable?.name ?? key, value: value as number, beneficial };
    });
  return (
    <section className="aftermath-panel council-aftermath" aria-label="Aftermath">
      <div className="panel-title">The council has sat</div>
      <ol className="council-record">
        {entries.map((entry) => (
          <li key={entry.card_id}>
            <span className="council-date">{entry.date_label}</span>
            <strong>{entry.title}</strong>
            <span>{entry.choice}</span>
          </li>
        ))}
      </ol>
      {mapChanges.map((change) => (
        <p className="map-line" key={change.rule_id}>
          {change.note}
        </p>
      ))}
      {deltas.length ? (
        <div className="aftermath-deltas" aria-label="Pressure shifts">
          {deltas.map((item) => (
            <span className={item.beneficial ? "delta-chip up" : "delta-chip down"} key={item.key}>
              {item.name} {item.value > 0 ? `+${item.value}` : item.value}
            </span>
          ))}
        </div>
      ) : null}
      <PromiseNotes notes={notes} />
      {entries.flatMap((entry) => entry.deferred_notes ?? []).map((note) => (
        <p className="deferred-line" key={note}>
          {note}
        </p>
      ))}
      <DocketLines changes={docket} />
      <button className="choice-button continue-button" type="button" onClick={onContinue}>
        <span>Continue</span>
        To the next great decision
      </button>
    </section>
  );
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
