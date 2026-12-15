import {bindGameWorkspace} from './game-workspace.js';
import {SynthAudio} from '../audio/synth.js';
import {BlinkPatternActivity, FireflyActivity, ExpressionMatchActivity} from '../model/activities.js';
import {OwlSession} from '../model/owlSession.js';
import {decodeSave, encodeSave, sessionFromSave} from '../model/save.js';
import type {ActivityId, Difficulty, Eye} from '../model/types.js';
import {startFallbackCanvas} from './fallbackCanvas.js';

interface Host {
  session?(): unknown;
  signal?: AbortSignal;
  ui?: {
    make?: (tag: string, className?: string) => HTMLElement;
    confirm?(message: string, options?: Record<string, unknown>): Promise<boolean>;
  };
  storage: {
    signedInSubject(): string | null;
    workspaceOwner?(): string | null;
    workspaceMirrorContext?(): ReturnType<Host['storage']['mirrorFileContext']>;
    mirrorFileContext(): Promise<{
      owner: string;
      valid(): boolean;
      path(value: string): string;
      name(value: string): string;
      files: {
        read(path: string): Promise<{data: Uint8Array; version: string; status?: string}>;
        write(path: string, data: Uint8Array | string, version: string | null): Promise<{version: string; status?: string}>;
        stat?(path: string): Promise<{version: string; status?: string}>;
        subscribe?(callback: () => void): () => void;
      };
    }>;
    pickFile?(options: {extensions: string[]; signal?: AbortSignal}): Promise<string | null>;
    pickFolder?(options: {signal?: AbortSignal}): Promise<string | null>;
  };
  w?: {
    title?: string;
    ownerSub?: string;
    launchContext?: {version: 1; storage: 'mirror'; path: string; owner: string};
    owlCompanion?: {dirty: boolean};
  };
}

export interface ViewHandle { dispose(): void; }

const ACTIVITY_LABELS: Record<ActivityId, string> = {
  blink: 'Copy the blink',
  firefly: 'Catch the firefly',
  match: 'Match the expression',
};
const EXPRESSIONS = ['Calm', 'Focused', 'Happy'];
const EYES = ['Left eye', 'Right eye', 'Both eyes'];

export async function startView(container: HTMLElement, signal: AbortSignal, host: Host): Promise<ViewHandle> {
  const doc = container.ownerDocument;
  const make = (tag: string, className = '', text = '') => {
    const element = typeof host.ui?.make === 'function' ? host.ui.make(tag, className) : doc.createElement(tag);
    if (className && !element.className) element.className = className;
    if (text) element.textContent = text;
    return element;
  };
  const button = (label: string, action: () => void) => {
    const element = doc.createElement('button');
    element.className = 'owl-button';
    element.textContent = label;
    element.type = 'button';
    element.setAttribute('aria-label', label);
    element.addEventListener('click', action);
    return element;
  };
  const session = new OwlSession(`owl-${Date.now()}`);
  const audio = new SynthAudio();
  const gameFiles = bindGameWorkspace(host);
  const owner = gameFiles.owner;
  if (host.w) host.w.ownerSub = owner;
  const windowState = host.w?.owlCompanion ?? {dirty: false};
  if (host.w) host.w.owlCompanion = windowState;
  let paused = true;
  let disposed = false;
  let dirty = false;
  let busy = false;
  let revision = 0;
  let savedPath: string | null = null;
  let savedVersion: string | null = null;
  let unwatch = () => {};
  let watchSerial = 0;
  let frame = 0;
  let last = performance.now();
  let animationTime = 0;
  let controlKey = '';

  const valid = () => !disposed && !signal.aborted && container.isConnected && gameFiles.valid();
  const mark = () => {
    dirty = true;
    windowState.dirty = true;
    revision += 1;
  };
  const clearDirty = () => {
    dirty = false;
    windowState.dirty = false;
  };

  const shell = make('div', 'owl-shell');
  const heading = make('div', 'owl-heading');
  const title = make('h2', 'owl-title', 'Owl Companion');
  const subhead = make('p', 'owl-subtitle', 'A quiet character that follows attention, plays short games, and settles when you pause.');
  heading.append(title, subhead);

  const toolbar = make('div', 'owl-toolbar');
  const activitySelect = doc.createElement('select');
  activitySelect.setAttribute('aria-label', 'Activity');
  for (const [id, label] of Object.entries(ACTIVITY_LABELS)) {
    const option = doc.createElement('option');
    option.value = id;
    option.textContent = label;
    activitySelect.append(option);
  }
  const difficulty = doc.createElement('select');
  difficulty.setAttribute('aria-label', 'Difficulty');
  for (const level of [1, 2, 3, 4, 5] as Difficulty[]) {
    const option = doc.createElement('option');
    option.value = String(level);
    option.textContent = `Level ${level}`;
    difficulty.append(option);
  }
  const startButton = button('Start activity', () => void start(activitySelect.value as ActivityId, Number(difficulty.value) as Difficulty));
  const pauseButton = button('Resume', () => togglePause());
  toolbar.append(activitySelect, difficulty, startButton, pauseButton);

  const top = make('div', 'owl-top');
  const character = make('div', 'owl-character-wrap');
  const interaction = make('div', 'owl-interaction');
  top.append(character, interaction);

  const status = make('div', 'owl-status', 'Paused. Select an activity and choose Start activity.');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const warning = make('div', 'owl-warning', '');
  warning.hidden = true;
  warning.setAttribute('role', 'status');

  const help = doc.createElement('details');
  help.className = 'owl-panel';
  const helpSummary = make('summary', '', 'How to play');
  help.append(helpSummary, make('p', '', 'Copy the blink sequence with the eye buttons. Catch the glowing firefly before the timer moves to the next one. Match the owl expression shown in the prompt. The owl rests after inactivity; choose Resume or press an activity button to wake it.'));

  const settings = doc.createElement('details');
  settings.className = 'owl-panel owl-settings';
  const settingsSummary = make('summary', '', 'Settings');
  const soundLabel = make('label', '', 'Sound ');
  const sound = doc.createElement('input');
  sound.type = 'checkbox';
  sound.setAttribute('aria-label', 'Sound effects');
  sound.checked = !session.settings.muted;
  soundLabel.prepend(sound);
  const motionLabel = make('label', '', 'Reduced motion ');
  const motion = doc.createElement('input');
  motion.type = 'checkbox';
  motion.checked = session.settings.reducedMotion;
  motion.setAttribute('aria-label', 'Reduced motion');
  motionLabel.prepend(motion);
  const quietLabel = make('label', '', 'Quiet after inactivity ');
  const quiet = doc.createElement('input');
  quiet.type = 'checkbox';
  quiet.checked = session.settings.quietMode;
  quiet.setAttribute('aria-label', 'Quiet after inactivity');
  quietLabel.prepend(quiet);
  const paletteLabel = make('label', '', 'Palette ');
  const palette = doc.createElement('select');
  palette.setAttribute('aria-label', 'Palette');
  for (const [id, label] of [['ember', 'Ember'], ['moss', 'Moss']]) {
    const option = doc.createElement('option');
    option.value = id;
    option.textContent = label;
    palette.append(option);
  }
  palette.value = session.settings.palette;
  paletteLabel.append(palette);
  settings.append(settingsSummary, soundLabel, motionLabel, quietLabel, paletteLabel);

  const savePanel = doc.createElement('details');
  savePanel.className = 'owl-panel owl-save';
  const saveSummary = make('summary', '', 'Save location');
  const saveRow = make('div', 'owl-save-row');
  const pathInput = doc.createElement('input');
  pathInput.value = '/Owl Companion.game.json';
  pathInput.setAttribute('aria-label', 'Owl save path');
  const chooseFolder = button('Choose folder', () => void chooseFolderPath());
  saveRow.append(pathInput, chooseFolder);
  savePanel.append(saveSummary, saveRow);

  const saveButton = button('Save', () => void save());
  const openButton = button('Open', () => void open());
  const saveActions = make('div', 'owl-save-actions');
  saveActions.append(saveButton, openButton);
  savePanel.append(saveActions);
  shell.append(heading, toolbar, top, status, warning, help, settings, savePanel);
  container.append(shell);

  const visual = startFallbackCanvas(character);
  let lookX = 0, lookY = 0;
  const updateVisual = () => {
    visual.setPose({
      mood: session.mood,
      lookX,
      lookY,
      palette: session.settings.palette,
      reducedMotion: session.settings.reducedMotion,
    });
  };

  const refreshControls = (force = false) => {
    const key = JSON.stringify([session.phase, session.activityId, session.blink?.pattern, session.blink?.inputIndex, session.firefly?.currentTarget, session.match?.target, session.match?.options, session.totalScore, paused]);
    if (!force && key === controlKey) return;
    controlKey = key;
    pauseButton.textContent = paused ? 'Resume' : 'Pause';
    pauseButton.setAttribute('aria-label', pauseButton.textContent);
    interaction.replaceChildren();
    const intro = make('p', 'owl-prompt');
    if (session.phase === 'menu') intro.textContent = 'Choose a game above, then press Start activity.';
    else if (session.phase === 'quiet') intro.textContent = 'The owl is resting. Move the pointer or press Resume to wake it.';
    else if (session.phase === 'result') intro.textContent = `Round complete. Score: ${session.totalScore}.`;
    else if (session.activityId === 'blink' && session.blink) {
      intro.textContent = 'Blink sequence: ' +
        session.blink.pattern.map(eye => EYES[eye]).join(' → ') +
        ` · Step ${session.blink.inputIndex + 1}/${session.blink.pattern.length}`;
      for (let eye = 0; eye < 3; eye += 1) interaction.append(button(EYES[eye], () => respond(eye as Eye)));
    } else if (session.activityId === 'firefly' && session.firefly) {
      const target = session.firefly.currentTarget;
      intro.textContent = target ? `Catch firefly ${session.firefly.stepIndex + 1} of ${session.firefly.targets.length}.` : 'Watching the fireflies.';
      interaction.append(button('Catch current firefly', () => {
        const current = session.firefly?.currentTarget;
        if (current) catchFirefly(current.x, current.y);
      }));
    } else if (session.activityId === 'match' && session.match) {
      intro.textContent = `Choose the ${EXPRESSIONS[session.match.target]} face.`;
      for (const option of session.match.options) interaction.append(button(EXPRESSIONS[option], () => choose(option)));
    }
    interaction.prepend(intro);
    if (session.phase === 'result') interaction.append(button('Next round', () => {
      session.nextRound();
      paused = false;
      mark();
      refreshControls(true);
    }));
  };

  const announce = (message: string) => {
    if (valid()) status.textContent = message;
  };

  function interact() {
    if (!valid()) return;
    session.wake();
    if (!session.settings.muted) audio.unlock();
  }
  async function start(activityId: ActivityId, level: Difficulty) {
    if (!valid() || busy) return;
    busy = true;
    paused = true;
    refreshControls(true);
    const before = revision, snapshot = encodeSave(session);
    try {
      if (dirty && !await host.ui?.confirm?.('Start another activity and discard unsaved progress?', {
        title: 'Unsaved companion progress', confirmLabel: 'Start activity', cancelLabel: 'Keep progress', danger: true, signal,
      })) { announce('Paused. Press Resume to continue.'); return; }
      if (!valid()) return;
      if (revision !== before || encodeSave(session) !== snapshot) throw new Error('Companion changed while confirming; try again.');
      interact();
      session.startActivity(activityId, level);
      paused = false;
      mark();
      announce(`${ACTIVITY_LABELS[activityId]} · Level ${level}.`);
      refreshControls(true);
    } catch (error) {
      announce('Could not start activity: ' + (error instanceof Error ? error.message : 'unknown error'));
    } finally { busy = false; }
  }
  function togglePause() {
    if (!valid()) return;
    paused = !paused;
    if (!paused) {
      session.wake();
      mark();
      announce('Playing.');
    } else announce('Paused.');
    pauseButton.textContent = paused ? 'Resume' : 'Pause';
    pauseButton.setAttribute('aria-label', pauseButton.textContent);
    refreshControls(true);
  }
  function respond(eye: Eye) {
    if (!valid() || paused || session.activityId !== 'blink') return;
    interact();
    const before = session.phase;
    session.respond(eye);
    if (session.phase === 'result' && before !== 'result') {
      if (!session.settings.muted) (session.mood === 'focus' ? audio.wrong : audio.correct);
    } else if (!session.settings.muted) audio.correct();
    mark();
    refreshControls();
  }
  function choose(option: number) {
    if (!valid() || paused || session.activityId !== 'match') return;
    interact();
    const target = session.match?.target;
    session.choose(option);
    if (!session.settings.muted) (option === target ? audio.correct : audio.wrong);
    mark();
    refreshControls();
  }
  function catchFirefly(x: number, y: number) {
    if (!valid() || paused || session.activityId !== 'firefly') return;
    interact();
    const score = session.firefly?.score ?? 0;
    session.tapAt(x, y);
    if (!session.settings.muted && (session.firefly?.score ?? 0) > score) audio.correct();
    mark();
    refreshControls();
  }

  sound.addEventListener('change', () => {
    session.settings.muted = !sound.checked;
    if (sound.checked) audio.unlock();
    else audio.setMuted(true);
    mark();
  });
  motion.addEventListener('change', () => {
    session.settings.reducedMotion = motion.checked;
    visual.setPose({mood: session.mood, lookX, lookY, palette: session.settings.palette, reducedMotion: motion.checked});
    mark();
  });
  quiet.addEventListener('change', () => {
    session.settings.quietMode = quiet.checked;
    if (!quiet.checked && session.phase === 'quiet') session.phase = 'menu';
    mark();
    refreshControls(true);
  });
  palette.addEventListener('change', () => {
    session.settings.palette = palette.value === 'moss' ? 'moss' : 'ember';
    mark();
    updateVisual();
  });

  function setPoseFromPointer(event: PointerEvent) {
    if (!valid()) return;
    const rect = visual.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    lookX = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
    lookY = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
    session.wake();
    updateVisual();
  }
  visual.canvas.addEventListener('pointermove', setPoseFromPointer);
  visual.canvas.addEventListener('pointerdown', event => {
    setPoseFromPointer(event);
    if (session.activityId === 'firefly') {
      const rect = visual.canvas.getBoundingClientRect();
      catchFirefly(((event.clientX - rect.left) / rect.width) * 100, ((event.clientY - rect.top) / rect.height) * 100);
    }
  });
  container.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      togglePause();
      return;
    }
    const eye = ({'1': 0, '2': 1, '3': 2} as Record<string, Eye>)[event.key];
    if (eye !== undefined && session.activityId === 'blink') {
      event.preventDefault();
      respond(eye);
    }
  });
  const suspend = () => {
    if (!valid() || paused) return;
    paused = true;
    refreshControls(true);
    announce('Companion paused when its window lost attention. Press Resume when ready.');
  };
  const visibility = () => {
    if (doc.hidden) suspend();
  };
  const desktopWindow = container.closest('.window');
  const windowObserver = desktopWindow ? new MutationObserver(() => {
    if (desktopWindow.hasAttribute('hidden') || !desktopWindow.classList.contains('focused') || desktopWindow.classList.contains('rolled')) suspend();
  }) : null;
  windowObserver?.observe(desktopWindow!, {attributes: true, attributeFilter: ['class', 'hidden']});
  window.addEventListener('blur', suspend);
  doc.addEventListener('visibilitychange', visibility);

  async function chooseFolderPath(): Promise<void> {
    try {
      const folder = await host.storage.pickFolder?.({signal});
      if (folder === null || folder === undefined || !valid()) return;
      const context = await gameFiles.fileContext();
      if (!valid() || !context.valid()) return;
      pathInput.value = context.path((folder === '/' ? '' : folder) + '/' + context.name(pathInput.value.split('/').pop() || 'Owl Companion.game.json'));
    } catch (error) {
      announce('Could not choose folder: ' + (error instanceof Error ? error.message : 'unknown error'));
    }
  }

  function watch(context: Awaited<ReturnType<Host['storage']['mirrorFileContext']>>, path: string, version: string): void {
    unwatch();
    const serial = ++watchSerial;
    const check = async () => {
      if (!valid() || !context.valid() || savedPath !== path || savedVersion !== version) return;
      try {
        const current = context.files.stat ? await context.files.stat(path) : await context.files.read(path);
        if (serial === watchSerial && (current.status === 'conflict' || current.version !== version)) {
          warning.textContent = current.status === 'conflict' ?
            'This save has conflicting copies. Your current companion is unchanged; resolve the copies in Files.' :
            'The saved companion changed. Save a copy or reopen it when convenient.';
          warning.hidden = false;
        }
      } catch {
        if (serial === watchSerial) {
          warning.textContent = 'The saved companion is unavailable. Your current companion is unchanged.';
          warning.hidden = false;
        }
      }
    };
    unwatch = context.files.subscribe?.(check) || (() => {});
    queueMicrotask(check);
  }

  async function save(): Promise<void> {
    if (!valid() || busy) return;
    busy = true;
    paused = true;
    refreshControls(true);
    const capturedRevision = revision;
    const requested = pathInput.value;
    const snapshot = encodeSave(session);
    windowState.dirty = true;
    try {
      const context = await gameFiles.fileContext();
      const path = context.path(requested);
      if (!path.toLowerCase().endsWith('.game.json')) throw new Error('Use a .game.json file name.');
      let expected: string | null = null;
      try {
        const existing = context.files.stat ? await context.files.stat(path) : await context.files.read(path);
        if (existing.status === 'conflict') throw new Error('Resolve the conflict in Files first.');
        if (path !== savedPath || !savedVersion) {
          const confirmed = await host.ui?.confirm?.('Replace ' + path + '?', {
            title: 'Replace saved companion', confirmLabel: 'Replace', cancelLabel: 'Cancel', danger: true, signal,
          });
          if (!confirmed) {
            announce('Save cancelled.');
            return;
          }
        } else if (existing.version !== savedVersion) {
          throw new Error('The saved companion changed. Save a copy or reopen it.');
        }
        expected = existing.version;
      } catch (error) {
        if (!(error instanceof Error) || error.message !== 'File not found.') throw error;
        if (path === savedPath && savedVersion) throw new Error('The saved companion was removed. Save a copy or reopen it.');
      }
      if (!valid() || !context.valid()) return;
      const result = await context.files.write(path, snapshot, expected);
      if (!valid() || !context.valid()) return;
      savedPath = path;
      savedVersion = result.version;
      pathInput.value = path;
      if (host.w) {
        host.w.title = path.split('/').pop() + ' — Owl Companion';
        host.w.launchContext = Object.freeze({version: 1, storage: 'mirror', path, owner});
      }
      clearDirty();
      if (revision !== capturedRevision || encodeSave(session) !== snapshot) windowState.dirty = dirty = true;
      watch(context, path, result.version);
      announce(result.status === 'conflict' ? 'Saved on this device with conflicting copies. Resolve them in Files.' : gameFiles.temporary ? 'Saved in this tab. Download the file from Files to keep a copy.' : 'Saved to My files; syncing with the server.');
    } catch (error) {
      announce('Could not save: ' + (error instanceof Error ? error.message : 'unknown error'));
    } finally {
      windowState.dirty = dirty;
      busy = false;
    }
  }

  async function open(selected?: string, initialLoad = false): Promise<void> {
    if (!valid() || busy) return;
    busy = true;
    let opened = false;
    paused = true;
    refreshControls(true);
    const before = revision, snapshot = encodeSave(session);
    try {
      if (dirty) {
        const discard = await host.ui?.confirm?.('Open a saved companion and discard the current activity?', {
          title: 'Unsaved companion progress', confirmLabel: 'Discard progress', cancelLabel: 'Keep playing', danger: true, signal,
        });
        if (!discard) {
          announce('Paused. Press Resume to continue.');
          return;
        }
      }
      const choice = selected || await host.storage.pickFile?.({extensions: ['.json'], signal});
      if (!choice || !valid()) return;
      const context = await gameFiles.fileContext();
      const path = context.path(choice);
      const file = await context.files.read(path);
      if (file.status === 'conflict') throw new Error('Resolve the conflict in Files first.');
      if (file.data.byteLength > 8 * 1024 * 1024) throw new Error('Save file is too large.');
      const restored = sessionFromSave(decodeSave(new TextDecoder('utf-8', {fatal: true}).decode(file.data)));
      if (!valid() || !context.valid()) return;
      if (revision !== before || encodeSave(session) !== snapshot) throw new Error('Companion changed while opening; try again.');
      session.applySnapshot(restored.snapshot());
      paused = true;
      activitySelect.value = session.activityId ?? 'blink';
      difficulty.value = String(session.difficulty);
      sound.checked = !session.settings.muted;
      motion.checked = session.settings.reducedMotion;
      quiet.checked = session.settings.quietMode;
      palette.value = session.settings.palette;
      savedPath = path;
      savedVersion = file.version;
      pathInput.value = path;
      if (host.w) {
        host.w.title = path.split('/').pop() + ' — Owl Companion';
        host.w.launchContext = Object.freeze({version: 1, storage: 'mirror', path, owner});
      }
      clearDirty();
      watch(context, path, file.version);
      updateVisual();
      refreshControls(true);
      announce('Companion loaded and paused. Press Resume to continue.');
      opened = true;
    } catch (error) {
      announce('Could not open: ' + (error instanceof Error ? error.message : 'unknown error'));
    } finally {
      if (initialLoad && !opened && valid() && host.w && host.w.launchContext?.path === selected) {
        delete host.w.launchContext;
        host.w.title = 'Owl Companion';
        pathInput.value = '/Owl Companion.game.json';
      }
      busy = false;
    }
  }

  const frameLoop = (now: number) => {
    if (!valid()) return;
    const delta = Math.min(Math.max(0, now - last), 250);
    last = now;
    if (!paused && session.phase !== 'quiet') {
      animationTime += delta;
      session.advance(delta);
      if (session.activityId === 'firefly' && session.phase === 'playing') mark();
    }
    if (session.settings.quietMode && session.phase === 'quiet' && paused) {
      announce('Quiet companion mode. Move the pointer or press Resume to wake the owl.');
    }
    updateVisual();
    refreshControls();
    frame = requestAnimationFrame(frameLoop);
  };
  frame = requestAnimationFrame(frameLoop);

  if (host.w?.launchContext?.storage === 'mirror' && host.w.launchContext.owner === owner) {
    pathInput.value = host.w.launchContext.path;
    const initialPath = host.w.launchContext.path;
    queueMicrotask(() => void open(initialPath, true));
  }

  return {
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(frame);
      watchSerial++;
      unwatch();
      windowObserver?.disconnect();
      window.removeEventListener('blur', suspend);
      doc.removeEventListener('visibilitychange', visibility);
      visual.dispose();
      audio.dispose();
      container.replaceChildren();
    },
  };
}
