import { useEffect, useId, useMemo, useState } from 'react';
import { DIFFICULTY_LEVELS, generateRound, verifyScalars } from './logic/span.js';
import {
  MAX_LIVES,
  SCORING,
  TOTAL_ROUNDS,
  TUTORIAL_ROUNDS,
  buildWorkedSolution,
  calculateScoreDelta,
  formatCombinationEquation,
  formatVector,
  getStagedHint,
} from './logic/game.js';
import VectorCard from './components/VectorCard.jsx';
import VectorPlane from './components/VectorPlane.jsx';
import HowToPlayModal from './components/HowToPlayModal.jsx';
import GlossaryDrawer from './components/GlossaryDrawer.jsx';
import TutorialTooltip from './components/TutorialTooltip.jsx';
import VideoGuideModal from './components/VideoGuideModal.jsx';
import ConfettiBurst from './components/ConfettiBurst.jsx';
import './App.css';

const CARD_LABELS = ['a', 'b', 'c'];
const SCALAR_SYMBOLS = ['c₁', 'c₂', 'c₃'];
const SEEN_HELP_KEY = 'span-showdown-seen-help-v1';

function parseScalarValue(raw) {
  const trimmed = String(raw).trim();
  if (trimmed === '') return NaN;
  if (/^-?\d+\s*\/\s*-?\d+$/.test(trimmed)) {
    const [numStr, denStr] = trimmed.split('/');
    const num = Number(numStr.trim());
    const den = Number(denStr.trim());
    if (den === 0) return NaN;
    return num / den;
  }
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : NaN;
}

export default function App() {
  const formId = useId();

  // Help overlays state
  const [showHowToPlay, setShowHowToPlay] = useState(() => {
    try {
      return window.localStorage.getItem(SEEN_HELP_KEY) !== 'true';
    } catch {
      return true;
    }
  });
  const [showGlossary, setShowGlossary] = useState(false);
  const [showVideoGuide, setShowVideoGuide] = useState(false);
  const [showDiffInfo, setShowDiffInfo] = useState(false);

  // Game vs Tutorial mode
  const [mode, setMode] = useState('game'); // 'game' | 'tutorial'
  const [difficulty, setDifficulty] = useState('easy'); // 'easy' | 'medium' | 'hard'
  const [roundNumber, setRoundNumber] = useState(1);
  const [roundSerial, setRoundSerial] = useState(1);
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(MAX_LIVES);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [hintsUsedTotal, setHintsUsedTotal] = useState(0);
  const [history, setHistory] = useState([]);
  const [gameOver, setGameOver] = useState(false);

  // Active round state
  const [round, setRound] = useState(() => generateRound({ difficulty: 'easy' }));
  const [decision, setDecision] = useState(null); // null | 'yes' | 'no'
  const [scalarInputs, setScalarInputs] = useState(() => ['', '', '']);
  const [inputError, setInputError] = useState('');
  const [hintStage, setHintStage] = useState(0); // 0 | 1 | 2
  const [outcome, setOutcome] = useState(null); // { correct, delta, userAnswer, worked }
  const [confettiKey, setConfettiKey] = useState(0);

  // Tutorial state
  const [tutorialIndex, setTutorialIndex] = useState(0);
  const [tutorialStepIndex, setTutorialStepIndex] = useState(0);
  const [tutorialDone, setTutorialDone] = useState(false);

  const activeRound = mode === 'tutorial' ? TUTORIAL_ROUNDS[tutorialIndex] : round;
  const activeTutorialStep =
    mode === 'tutorial' && !tutorialDone && !outcome
      ? TUTORIAL_ROUNDS[tutorialIndex].steps[tutorialStepIndex] ?? null
      : null;

  useEffect(() => {
    if (!showHowToPlay) {
      try {
        window.localStorage.setItem(SEEN_HELP_KEY, 'true');
      } catch {
        // Ignore storage access restrictions
      }
    }
  }, [showHowToPlay]);

  const resetRoundUi = () => {
    setDecision(null);
    setScalarInputs(['', '', '']);
    setInputError('');
    setHintStage(0);
    setOutcome(null);
    setRoundSerial((s) => s + 1);
  };

  const startNewGame = (nextDifficulty = difficulty) => {
    setMode('game');
    setDifficulty(nextDifficulty);
    setTutorialDone(false);
    setRoundNumber(1);
    setScore(0);
    setLives(MAX_LIVES);
    setStreak(0);
    setBestStreak(0);
    setHintsUsedTotal(0);
    setHistory([]);
    setGameOver(false);
    setRound(generateRound({ difficulty: nextDifficulty }));
    resetRoundUi();
  };

  const startTutorial = () => {
    setMode('tutorial');
    setTutorialIndex(0);
    setTutorialStepIndex(0);
    setTutorialDone(false);
    resetRoundUi();
  };

  const parsedPreviewScalars = useMemo(() => {
    if (outcome?.correct && activeRound.inSpan && activeRound.solution) {
      return outcome.submittedScalars ?? activeRound.solution;
    }
    if (outcome && !outcome.correct && activeRound.inSpan && activeRound.solution) {
      return activeRound.solution;
    }
    if (decision !== 'yes') return null;

    const sliced = scalarInputs.slice(0, activeRound.cards.length).map(parseScalarValue);
    return sliced.every((val) => Number.isFinite(val)) ? sliced : null;
  }, [activeRound, decision, outcome, scalarInputs]);

  const hints = useMemo(() => {
    const list = [];
    if (hintStage >= 1) list.push(getStagedHint(activeRound, 1));
    if (hintStage >= 2) list.push(getStagedHint(activeRound, 2));
    return list;
  }, [activeRound, hintStage]);

  const recordRoundOutcome = ({ correct, userAnswer, submittedScalars = null }) => {
    const worked = buildWorkedSolution(activeRound);
    const delta =
      mode === 'tutorial'
        ? 0
        : calculateScoreDelta({
            correct,
            inSpan: activeRound.inSpan,
            cardCount: activeRound.cards.length,
          });

    if (mode === 'game') {
      const nextScore = score + delta;
      const nextLives = correct ? lives : Math.max(0, lives - 1);
      const nextStreak = correct ? streak + 1 : 0;

      setScore(nextScore);
      setLives(nextLives);
      setStreak(nextStreak);
      setBestStreak((prev) => Math.max(prev, nextStreak));
      setHistory((prev) => [
        ...prev,
        {
          roundNumber,
          goal: activeRound.goal,
          cardsCount: activeRound.cards.length,
          inSpan: activeRound.inSpan,
          correct,
          delta,
        },
      ]);
    }

    if (correct) {
      setConfettiKey((k) => k + 1);
    }

    setOutcome({
      correct,
      delta,
      userAnswer,
      submittedScalars,
      worked,
    });
  };

  const handleChooseNo = () => {
    if (outcome || gameOver) return;
    setDecision('no');
    setInputError('');
    const correct = !activeRound.inSpan;
    recordRoundOutcome({ correct, userAnswer: 'NO' });
  };

  const handleChooseYes = () => {
    if (outcome || gameOver) return;
    setDecision('yes');
    setInputError('');
    if (mode === 'tutorial' && activeTutorialStep?.waitFor === 'choose-yes') {
      setTutorialStepIndex((idx) => idx + 1);
    }
  };

  const handleCheckScalars = (event) => {
    event.preventDefault();
    if (outcome || gameOver) return;

    const count = activeRound.cards.length;
    const parsed = scalarInputs.slice(0, count).map(parseScalarValue);
    if (parsed.some((n) => !Number.isFinite(n))) {
      setInputError('Enter a valid number (integers or fractions like 3/2) for every scalar.');
      return;
    }

    setInputError('');
    const correct = activeRound.inSpan && verifyScalars(activeRound.cards, parsed, activeRound.goal);
    recordRoundOutcome({
      correct,
      userAnswer: `YES (${parsed.join(', ')})`,
      submittedScalars: parsed,
    });
  };

  const handleUseHint = () => {
    if (outcome || gameOver || hintStage >= 2) return;
    const nextStage = hintStage + 1;
    setHintStage(nextStage);
    if (mode === 'game') {
      setScore((prev) => prev + SCORING.HINT_COST);
      setHintsUsedTotal((prev) => prev + 1);
    }
  };

  const handleNext = () => {
    if (mode === 'tutorial') {
      if (tutorialIndex + 1 < TUTORIAL_ROUNDS.length) {
        setTutorialIndex((idx) => idx + 1);
        setTutorialStepIndex(0);
        resetRoundUi();
      } else {
        setTutorialDone(true);
        setConfettiKey((k) => k + 1);
      }
      return;
    }

    if (lives <= 0 || roundNumber >= TOTAL_ROUNDS) {
      setGameOver(true);
      if (lives > 0) {
        setConfettiKey((k) => k + 1);
      }
      return;
    }

    setRoundNumber((r) => r + 1);
    setRound(generateRound({ difficulty }));
    resetRoundUi();
  };

  const isGameComplete = mode === 'game' && gameOver;
  const roundsCorrect = history.filter((item) => item.correct).length;
  const didWin = lives > 0 && roundNumber >= TOTAL_ROUNDS && history.length >= TOTAL_ROUNDS;

  const progressTotal = mode === 'tutorial' ? TUTORIAL_ROUNDS.length : TOTAL_ROUNDS;
  const progressCurrent =
    mode === 'tutorial'
      ? tutorialDone
        ? TUTORIAL_ROUNDS.length
        : tutorialIndex + 1
      : roundNumber;
  const progressPercent = Math.round((progressCurrent / progressTotal) * 100);

  const showSpanOverlay = Boolean(outcome && (!activeRound.inSpan || decision === 'no'));
  const showConfetti = Boolean(
    outcome?.correct || (isGameComplete && didWin) || (mode === 'tutorial' && tutorialDone),
  );

  return (
    <div className="app-shell">
      <ConfettiBurst active={showConfetti} burstKey={confettiKey} />

      <header className="topbar">
        <div className="topbar__brand">
          <h1 className="topbar__title">Span Showdown</h1>
          <span className="topbar__subtitle">Linear Algebra Card Duel</span>
        </div>

        <nav className="topbar__actions" aria-label="Game help and modes">
          <button
            type="button"
            className={`btn btn--ghost btn--sm btn--nav ${mode === 'tutorial' ? 'is-active' : ''}`}
            onClick={mode === 'tutorial' ? () => startNewGame() : startTutorial}
            aria-label={mode === 'tutorial' ? 'Exit Tutorial' : 'Start 3-round tutorial'}
            title={mode === 'tutorial' ? 'Exit Tutorial' : 'Interactive Tutorial'}
            aria-pressed={mode === 'tutorial'}
          >
            <svg
              className="btn-nav-icon"
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="17"
              height="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M22 10v6M2 10l10-5 10 5-10 5z" />
              <path d="M6 12v5c3 3 9 3 12 0v-5" />
            </svg>
            <span className="btn-nav-label">
              {mode === 'tutorial' ? 'Exit Tutorial' : 'Tutorial'}
            </span>
          </button>

          <button
            type="button"
            className="btn btn--ghost btn--sm btn--nav"
            onClick={() => setShowGlossary(true)}
            aria-label="Open Concept Glossary"
            title="Concept Glossary"
          >
            <svg
              className="btn-nav-icon"
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="17"
              height="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20" />
            </svg>
            <span className="btn-nav-label">Glossary</span>
          </button>

          <button
            type="button"
            className="btn btn--ghost btn--sm btn--nav"
            onClick={() => setShowVideoGuide(true)}
            aria-label="Watch How to Play Video"
            title="Watch How to Play Video"
          >
            <svg
              className="btn-nav-icon"
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="17"
              height="17"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <polygon points="10 8 16 12 10 16 10 8" fill="currentColor" stroke="none" />
            </svg>
            <span className="btn-nav-label">Video</span>
          </button>

          <button
            type="button"
            className="btn btn--circle"
            onClick={() => setShowHowToPlay(true)}
            aria-label="How to Play"
            title="How to Play"
          >
            ?
          </button>
        </nav>
      </header>

      <main className="main-stage">
        {/* Difficulty Selector */}
        {mode === 'game' && (
          <section className="difficulty-bar" aria-label="Difficulty level">
            <div className="difficulty-bar__row">
              <div className="difficulty-bar__pills" role="group" aria-label="Select difficulty">
                {Object.values(DIFFICULTY_LEVELS).map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    className={`diff-pill ${difficulty === lvl.id ? 'is-active' : ''}`}
                    aria-pressed={difficulty === lvl.id}
                    title={lvl.description}
                    onClick={() => startNewGame(lvl.id)}
                  >
                    {lvl.label}
                  </button>
                ))}
              </div>

              {/* Shown only at <= 600px */}
              <button
                type="button"
                className={`btn-info ${showDiffInfo ? 'is-active' : ''}`}
                aria-expanded={showDiffInfo}
                aria-label="Show difficulty details"
                title={DIFFICULTY_LEVELS[difficulty].description}
                onClick={() => setShowDiffInfo((v) => !v)}
              >
                i
              </button>
            </div>

            <span className={`difficulty-bar__desc ${showDiffInfo ? 'is-open' : ''}`}>
              {DIFFICULTY_LEVELS[difficulty].description}
            </span>
          </section>
        )}

        {/* Progress Bar */}
        <div className="round-progress" aria-label="Round progress">
          <div className="round-progress__meta">
            <span>
              {mode === 'tutorial'
                ? TUTORIAL_ROUNDS[tutorialIndex].label
                : `Round ${roundNumber}/${TOTAL_ROUNDS}`}
            </span>
            <span className="round-progress__pct">{progressPercent}%</span>
          </div>
          <div
            className="round-progress__track"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={progressTotal}
            aria-valuenow={progressCurrent}
          >
            <div className="round-progress__fill" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>

        {/* HUD Bar */}
        {mode === 'game' && (
          <section className="hud" aria-label="Game status">
            <div className="hud__stat hud__stat--round">
              <span className="hud__label">Round</span>
              <span className="hud__value">
                {roundNumber} / {TOTAL_ROUNDS}
              </span>
            </div>
            <div className="hud__stat">
              <span className="hud__label">Score</span>
              <span className="hud__value">{score}</span>
            </div>
            <div className="hud__stat" aria-label={`${lives} of ${MAX_LIVES} lives remaining`}>
              <span className="hud__label">Lives</span>
              <span className="hud__value hud__hearts">
                {Array.from({ length: MAX_LIVES }, (_, i) => (
                  <span key={i} className={i < lives ? 'heart heart--full' : 'heart heart--empty'}>
                    {i < lives ? '♥' : '♡'}
                  </span>
                ))}
              </span>
            </div>
            <div className="hud__stat">
              <span className="hud__label">Streak</span>
              <span className="hud__value">{streak > 0 ? `🔥 ${streak}` : '0'}</span>
            </div>
          </section>
        )}

        {/* Tutorial completion view */}
        {mode === 'tutorial' && tutorialDone ? (
          <section className="summary-card" aria-labelledby="tutorial-done-title">
            <span className="outcome-pill outcome-pill--win">Tutorial Complete!</span>
            <h2 id="tutorial-done-title">Ready for the Showdown</h2>
            <p className="summary-card__lead">
              You practiced spotting full-plane spans, parallel lines outside the span, and the
              parallel-vectors edge case when the goal lies on the line.
            </p>
            <div className="summary-card__actions">
              <button type="button" className="btn btn--secondary" onClick={startTutorial}>
                Replay Tutorial
              </button>
              <button type="button" className="btn btn--primary" onClick={() => startNewGame()}>
                Start 10-Round Game
              </button>
            </div>
          </section>
        ) : isGameComplete ? (
          /* Final Score Screen */
          <section className="summary-card" aria-labelledby="final-score-title">
            <span className={`outcome-pill ${didWin ? 'outcome-pill--win' : 'outcome-pill--lose'}`}>
              {didWin ? 'Victory — 10 Rounds Cleared!' : 'Game Over — Out of Lives'}
            </span>
            <h2 id="final-score-title">Final Score: {score} pts</h2>
            <p className="summary-card__lead">
              {didWin
                ? 'Sharp linear intuition! You navigated independent bases, parallel lines, and zero vectors.'
                : 'No worries—review the worked solutions or try the 3-round tutorial anytime.'}
            </p>

            <div className="summary-metrics">
              <div className="metric-box">
                <span className="metric-box__label">Accuracy</span>
                <span className="metric-box__val">
                  {roundsCorrect} / {history.length}
                </span>
              </div>
              <div className="metric-box">
                <span className="metric-box__label">Best Streak</span>
                <span className="metric-box__val">{bestStreak}</span>
              </div>
              <div className="metric-box">
                <span className="metric-box__label">Lives Left</span>
                <span className="metric-box__val">
                  {lives} / {MAX_LIVES}
                </span>
              </div>
              <div className="metric-box">
                <span className="metric-box__label">Hints Used</span>
                <span className="metric-box__val">{hintsUsedTotal}</span>
              </div>
            </div>

            <ul className="round-recap">
              {history.map((item) => (
                <li key={item.roundNumber} className="round-recap__row">
                  <span>Round {item.roundNumber}</span>
                  <span>Goal {formatVector(item.goal)}</span>
                  <span>{item.cardsCount} cards</span>
                  <span className={item.correct ? 'score-pos' : 'score-neg'}>
                    {item.correct ? '✓' : '✕'} ({item.delta >= 0 ? `+${item.delta}` : item.delta})
                  </span>
                </li>
              ))}
            </ul>

            <div className="summary-card__actions">
              <button type="button" className="btn btn--secondary" onClick={startTutorial}>
                Review Tutorial
              </button>
              <button type="button" className="btn btn--primary" onClick={() => startNewGame()}>
                Play Again
              </button>
            </div>
          </section>
        ) : (
          /* Active Round Workspace */
          <div className="arena">
            <div className="arena__left">
              <div key={roundSerial} className="arena__vectors">
                <div className="panel panel--goal" data-tour="goal">
                  <h2 className="panel__eyebrow">Goal Vector</h2>
                  <VectorCard
                    label="goal"
                    vector={activeRound.goal}
                    variant="goal"
                    dealIndex={0}
                    revealed={Boolean(outcome)}
                  />
                </div>

                <div className="panel panel--cards" data-tour="cards">
                  <h2 className="panel__eyebrow">
                    Dealt Vector Cards ({activeRound.cards.length})
                  </h2>
                  <div className="cards-row">
                    {activeRound.cards.map((vec, idx) => (
                      <VectorCard
                        key={idx}
                        label={CARD_LABELS[idx]}
                        vector={vec}
                        variant={CARD_LABELS[idx]}
                        dealIndex={idx + 1}
                        revealed={Boolean(outcome)}
                        scalarLabel={parsedPreviewScalars ? parsedPreviewScalars[idx] : null}
                      />
                    ))}
                  </div>
                </div>
              </div>

              {/* Decision + Scalar Proof Controls (non-sticky on desktop, sticky bottom bar at <= 600px) */}
              <section
                className={`panel panel--controls ${
                  outcome && !outcome.correct ? 'is-shake' : ''
                }`}
                aria-label="Your decision"
              >
                <div className="controls-header">
                  <h2 className="panel__eyebrow">Is the goal in the span of these cards?</h2>
                  <button
                    type="button"
                    className="btn btn--hint btn--sm"
                    data-tour="hint"
                    disabled={Boolean(outcome) || hintStage >= 2}
                    onClick={handleUseHint}
                  >
                    {hintStage === 0
                      ? mode === 'tutorial'
                        ? 'Hint (Free)'
                        : 'Hint (−1 pt)'
                      : hintStage === 1
                        ? mode === 'tutorial'
                          ? 'Next Hint (Free)'
                          : 'Next Hint (−1 pt)'
                        : 'All Hints Shown'}
                  </button>
                </div>

                {mode === 'game' && difficulty === 'hard' && !outcome && (
                  <p className="hard-prompt">
                    <strong>3-Card Check:</strong> Decide linear independence first—do at least
                    two cards point in different directions (spanning ℝ²), or are all three parallel?
                  </p>
                )}

                <div className="decision-row" data-tour="decision">
                  <button
                    type="button"
                    className={`btn btn--yes ${decision === 'yes' ? 'is-selected' : ''}`}
                    disabled={Boolean(outcome)}
                    onClick={handleChooseYes}
                    aria-pressed={decision === 'yes'}
                  >
                    YES<span className="btn-desktop-suffix"> — In Span</span>
                  </button>
                  <button
                    type="button"
                    className={`btn btn--no ${decision === 'no' ? 'is-selected' : ''}`}
                    disabled={Boolean(outcome)}
                    onClick={handleChooseNo}
                    aria-pressed={decision === 'no'}
                  >
                    NO<span className="btn-desktop-suffix"> — Outside Span</span>
                  </button>
                  {/* Inline mobile hint trigger inside sticky bar (hidden > 600px) */}
                  <button
                    type="button"
                    className="btn btn--hint btn--hint-mobile"
                    disabled={Boolean(outcome) || hintStage >= 2}
                    onClick={handleUseHint}
                    aria-label="Use staged hint"
                  >
                    {hintStage === 0
                      ? mode === 'tutorial'
                        ? 'Hint'
                        : 'Hint (−1)'
                      : hintStage === 1
                        ? mode === 'tutorial'
                          ? 'Hint 2'
                          : 'Hint 2 (−1)'
                        : 'No Hints'}
                  </button>
                </div>

                {decision === 'yes' && !outcome && (
                  <form
                    className="scalars-form"
                    onSubmit={handleCheckScalars}
                    data-tour="scalars"
                    noValidate
                  >
                    <p className="scalars-form__prompt">
                      Find scalars so{' '}
                      <code>
                        {activeRound.cards
                          .map((_, i) => `${SCALAR_SYMBOLS[i]}·${CARD_LABELS[i]}`)
                          .join(' + ')}{' '}
                        = {formatVector(activeRound.goal)}
                      </code>
                    </p>

                    <div className="scalars-row">
                      <div className="scalars-grid">
                        {activeRound.cards.map((_, idx) => {
                          const inputId = `${formId}-scalar-${idx}`;
                          return (
                            <div key={inputId} className="scalar-field">
                              <label htmlFor={inputId} className="scalar-field__label">
                                {SCALAR_SYMBOLS[idx]}
                                <span className="btn-desktop-suffix"> (for {CARD_LABELS[idx]})</span>
                              </label>
                              <input
                                id={inputId}
                                name={`scalar-${idx}`}
                                type="text"
                                inputMode="decimal"
                                autoComplete="off"
                                className="scalar-field__input"
                                value={scalarInputs[idx]}
                                aria-describedby={inputError ? `${formId}-error` : undefined}
                                onChange={(e) => {
                                  const next = [...scalarInputs];
                                  next[idx] = e.target.value;
                                  setScalarInputs(next);
                                  if (inputError) setInputError('');
                                }}
                                placeholder="0"
                              />
                            </div>
                          );
                        })}
                      </div>

                      <div className="scalars-form__actions">
                        <button type="submit" className="btn btn--primary" data-tour="check">
                          Check<span className="btn-desktop-suffix"> Answer</span>
                        </button>
                      </div>
                    </div>

                    {inputError && (
                      <p id={`${formId}-error`} className="form-error" role="alert">
                        {inputError}
                      </p>
                    )}
                  </form>
                )}

                {outcome && (
                  <div className="controls-next-mobile">
                    <button type="button" className="btn btn--primary btn--full" onClick={handleNext}>
                      {mode === 'tutorial'
                        ? tutorialIndex + 1 < TUTORIAL_ROUNDS.length
                          ? 'Next Guided Round →'
                          : 'Finish Tutorial →'
                        : lives <= 0 || roundNumber >= TOTAL_ROUNDS
                          ? 'See Final Score →'
                          : 'Next Round →'}
                    </button>
                  </div>
                )}
              </section>

              {/* Hints & Worked Example (flows right below controls on desktop, above sticky controls on <= 600px) */}
              {(hints.length > 0 || outcome) && (
                <div className="round-feedback-slot">
                  {hints.length > 0 && (
                    <div className="hints-stack" aria-live="polite">
                      {hints.map((h) => (
                        <div key={h.stage} className="hint-banner">
                          <strong>{h.title}:</strong> {h.message}
                        </div>
                      ))}
                    </div>
                  )}

                  {outcome && (
                    <div
                      className={`feedback-panel ${
                        outcome.correct ? 'feedback-panel--correct' : 'feedback-panel--wrong'
                      }`}
                      aria-live="polite"
                    >
                      <div className="feedback-panel__top">
                        <div>
                          <strong className="feedback-panel__status">
                            {outcome.correct ? '✓ Correct!' : '✕ Wrong Answer'}
                          </strong>
                          {mode === 'game' && (
                            <span className="feedback-panel__delta">
                              {outcome.delta >= 0 ? `+${outcome.delta} pt` : `${outcome.delta} pt`}
                              {Math.abs(outcome.delta) !== 1 ? 's' : ''}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          className="btn btn--primary feedback-next-desktop"
                          onClick={handleNext}
                        >
                          {mode === 'tutorial'
                            ? tutorialIndex + 1 < TUTORIAL_ROUNDS.length
                              ? 'Next Guided Round →'
                              : 'Finish Tutorial →'
                            : lives <= 0 || roundNumber >= TOTAL_ROUNDS
                              ? 'See Final Score →'
                              : 'Next Round →'}
                        </button>
                      </div>

                      {outcome.correct && outcome.submittedScalars && (
                        <p className="feedback-panel__user-eq">
                          Your proof:{' '}
                          <code>
                            {formatCombinationEquation(
                              activeRound.cards,
                              outcome.submittedScalars,
                              activeRound.goal,
                            )}
                          </code>
                        </p>
                      )}

                      <div className="worked-solution">
                        <h3>{outcome.correct ? 'Working' : 'Worked Example'}</h3>
                        <p className="worked-solution__headline">{outcome.worked.headline}</p>
                        <ol className="worked-solution__steps">
                          {outcome.worked.steps.map((stepText, idx) => (
                            <li key={idx}>{stepText}</li>
                          ))}
                        </ol>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <aside className="arena__right panel panel--plane" aria-label="Coordinate visualization">
              <h2 className="panel__eyebrow">2D Span Plot</h2>
              <VectorPlane
                goal={activeRound.goal}
                cards={activeRound.cards}
                previewScalars={parsedPreviewScalars}
                showSpanOverlay={showSpanOverlay}
                showGridLabels={mode === 'tutorial' || DIFFICULTY_LEVELS[difficulty].showGridLabels}
                animKey={roundSerial}
              />
            </aside>
          </div>
        )}
      </main>

      <HowToPlayModal
        open={showHowToPlay}
        onClose={() => setShowHowToPlay(false)}
        onStartTutorial={startTutorial}
      />

      <GlossaryDrawer open={showGlossary} onClose={() => setShowGlossary(false)} />

      <VideoGuideModal open={showVideoGuide} onClose={() => setShowVideoGuide(false)} />

      {mode === 'tutorial' && activeTutorialStep && (
        <TutorialTooltip
          roundLabel={TUTORIAL_ROUNDS[tutorialIndex].label}
          step={activeTutorialStep}
          stepIndex={tutorialStepIndex}
          totalSteps={TUTORIAL_ROUNDS[tutorialIndex].steps.length}
          onNextStep={() => setTutorialStepIndex((idx) => idx + 1)}
          onExit={() => startNewGame()}
        />
      )}
    </div>
  );
}
