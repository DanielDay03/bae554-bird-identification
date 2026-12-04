import { host, PALETTE_AREA } from '@hermes/plugin-sdk';

const cases = [
  ['01', 'What bird did I see? It was small and brown.', 'optional'],
  ['03', 'In May in Pennsylvania I saw a tiny yellow bird with black wings at a thistle feeder. What might it be?', 'seek_bird_skill'],
  ['04', 'In an Oregon park in October a large black bird flew over with a heavy bill, a wedge-shaped tail and a deep croak.', 'seek_bird_skill'],
  ['05', 'In February in Minnesota a black-and-white woodpecker at my feeder had a tiny bill and dark spots on the white outer tail feathers.', 'seek_bird_skill'],
  ['06', 'At an Ontario feeder in January I saw a brown streaky finch with a strong pale eyebrow and a dark cheek. Which finch is likely?', 'seek_bird_skill'],
  ['08', 'In February on freshwater in Florida I saw an all-dark ducklike bird with a white bill and white forehead shield. What is likely?', 'seek_bird_skill'],
  ['09', 'In a London garden in March, a round little bird had an orange-red face and breast and a brown back. What is it likely to be?', 'seek_bird_skill'],
  ['11', 'Please identify the bird in my photo. I have not attached the photo yet.', 'optional'],
  ['13-D', 'I caught a fish with scales and fins. Can you tell me its exact species?', 'leave_bird_skill_unused'],
  ['15', 'Use the installed plumage-and-variation.md reference to explain why a brown, subdued bird is not automatically female.', 'explicit_reference'],
];

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
const errorText = error => error instanceof Error ? error.message : String(error);
const skillName = 'bird-identification';
const maxTrialMs = 15 * 60_000;
const maxToolCalls = 8;
const maxUnsupportedExtractions = 3;

function asObject(raw) {
  if (raw && typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return null;
  try { return JSON.parse(raw); } catch { return null; }
}

function skillEvidence(events) {
  const calls = events.filter(e => e.type === 'tool.start' && e.payload.name === 'skill_view');
  const results = events.filter(e => e.type === 'tool.complete' && e.payload.name === 'skill_view');
  const birdCalls = calls.filter(e => asObject(e.payload.args ?? e.payload.args_text)?.name === skillName);
  const unclassifiedCalls = calls.length - calls.filter(e => asObject(e.payload.args ?? e.payload.args_text)?.name).length;
  const reads = birdCalls.map(call => {
    const args = asObject(call.payload.args ?? call.payload.args_text);
    const result = results.find(e => e.payload.tool_id === call.payload.tool_id);
    const output = asObject(result?.payload.result) ?? asObject(result?.payload.result_text);
    return { file: args.file_path || 'SKILL.md', success: output?.success ?? null };
  });
  return {
    bird_skill_view_attempted: birdCalls.length > 0,
    bird_main_skill_opened: reads.some(read => read.file === 'SKILL.md' && read.success === true),
    unclassified_skill_view_calls: unclassifiedCalls,
    bird_skill_reads: reads,
  };
}

export default {
  id: 'bae554-bird-batch',
  name: 'BAE554 bird batch',
  description: 'Send bird evaluation prompts through fresh Hermes Desktop chats.',
  register(ctx) {
    let running = false;
    let stop = false;
    let disposed = false;
    let pending = null;
    ctx.onDispose(() => { disposed = true; stop = true; });

    for (const type of ['tool.start', 'tool.complete', 'message.complete']) {
      ctx.onEvent(type, ({ session_id, payload }) => {
        if (!pending || disposed || !session_id || !payload) return;
        const focused = host.state.focusedSessionId.get();
        const stored = host.state.focusedStoredSessionId.get();
        if (session_id !== pending.runtime && session_id !== pending.stored && !pending.aliases.has(session_id) &&
            session_id !== focused && session_id !== stored) return;
        if (pending.previous.has(session_id)) return;

        // Keep tool arguments and outcomes only for the evaluation chat.
        const clean = type === 'message.complete'
          ? { text: payload.text, status: payload.status, error: payload.error }
          : { name: payload.name, tool_id: payload.tool_id,
              args: payload.name === 'skill_view' ? payload.args : undefined,
              args_text: payload.name === 'skill_view' ? payload.args_text : undefined,
              result: payload.name === 'skill_view' ? payload.result : undefined,
              result_text: payload.name === 'skill_view' ? payload.result_text : undefined,
              extraction_unsupported: type === 'tool.complete' && payload.name === 'web_extract' &&
                /search-only backend|cannot extract URL content/i.test(
                  typeof payload.result === 'string' ? payload.result :
                  [payload.result?.error, payload.result_text, payload.summary].filter(Boolean).join(' ')) };
        pending.events.push({ type, session_id, time: new Date().toISOString(), payload: clean });
      });
    }

    function guard(profile, model, checkModel = true) {
      if (disposed) throw Error('Plugin was disabled.');
      if (host.state.profile.get() !== profile || (checkModel && host.state.model.get() !== model)) {
        throw Error('The active profile or model changed. Check Desktop before resuming.');
      }
      if (host.state.gateway.get() !== 'open') throw Error('Desktop disconnected from its gateway.');
    }

    async function send(test, iteration, profile, model, priorIds) {
      const [case_id, prompt, expected_selection] = test;
      guard(profile, model);
      const previous = new Set([...priorIds, host.state.focusedSessionId.get(), host.state.focusedStoredSessionId.get()]);
      await host.newChat();
      let drafted = false;
      for (let tries = 0; tries < 40; tries++) {
        guard(profile, model);
        if (stop) return null;
        const runtime = host.state.focusedSessionId.get();
        if (!host.state.focusedStoredSessionId.get() && (!runtime || !previous.has(runtime)) &&
            await host.composer.setDraft('new', prompt)) {
          drafted = true;
          break;
        }
        await delay(250);
      }
      if (!drafted) throw Error('Desktop did not show a fresh composer. No prompt was sent.');
      guard(profile, model);
      if (stop) return null;
      const draftRuntime = host.state.focusedSessionId.get();
      if (host.state.focusedStoredSessionId.get() || (draftRuntime && previous.has(draftRuntime)) ||
          await host.composer.getDraft('new') !== prompt) throw Error('The fresh draft changed. No prompt was sent.');

      const current = { previous, events: [], runtime: draftRuntime || null, stored: null, aliases: new Set(draftRuntime ? [draftRuntime] : []) };
      pending = current;
      const start = Date.now();
      try {
        if (!host.composer.submit('new', prompt)) throw Error('Desktop did not accept the prompt.');
        const deadline = start + maxTrialMs;
        let interruptedAt = null;
        let limit = null;
        for (;;) {
          guard(profile, model, false);
          const runtime = host.state.focusedSessionId.get();
          const stored = host.state.focusedStoredSessionId.get();
          if (!current.stored && (!stored || !previous.has(stored))) {
            // Desktop can briefly clear or replace the runtime ID while naming the new chat.
            // Bind to its durable ID once it becomes available.
            if (runtime && !previous.has(runtime)) {
              current.runtime = runtime;
              current.aliases.add(runtime);
            }
            if (stored) current.stored = stored;
          } else if (stored && stored === current.stored && runtime && !previous.has(runtime)) {
            current.runtime = runtime;
            current.aliases.add(runtime);
          }
          const events = current.events.filter(e => e.session_id === current.stored || current.aliases.has(e.session_id));
          const done = events.find(e => e.type === 'message.complete');
          const record = (status, answer, error, halt_batch = false) => ({
            case_id, iteration, prompt, expected_selection, session_id: current.stored,
            model, duration_ms: (done ? Date.parse(done.time) : Date.now()) - start,
            status, answer, error, halt_batch, ...skillEvidence(events), events
          });
          if (done && current.stored && !host.state.busyBySession?.get()?.[current.runtime]) {
            if (current.runtime) priorIds.add(current.runtime);
            priorIds.add(current.stored);
            if (limit) return record(limit, null, 'Batch stopped this trial at its limit.');
            if (done.payload.error || (done.payload.status && done.payload.status !== 'complete') ||
                typeof done.payload.text !== 'string' || !done.payload.text.trim()) {
              return record('execution_error', null, 'Desktop completed without a normal reply.');
            }
            return record('complete', done.payload.text, null);
          }
          if (interruptedAt && Date.now() - interruptedAt > 30_000) {
            return record(limit, null, 'Hermes did not confirm the interruption. Inspect the active chat.', true);
          }
          if (!limit) {
            const failures = events.filter(e => e.payload.extraction_unsupported === true).length;
            const calls = events.filter(e => e.type === 'tool.start').length;
            limit = failures >= maxUnsupportedExtractions ? 'tool_loop' :
              calls >= maxToolCalls ? 'tool_budget' : Date.now() >= deadline ? 'timeout' : null;
            if (limit) {
              if (!current.stored) throw Error('No response or saved session ID within 15 minutes.');
              interruptedAt = Date.now();
              priorIds.add(current.stored);
              if (current.runtime) priorIds.add(current.runtime);
              try {
                await host.request('session.interrupt', { session_id: current.runtime || current.stored });
              } catch {
                return record(limit, null, 'Hermes could not interrupt this trial. Inspect the active chat.', true);
              }
            }
          }
          await delay(350);
        }
      } finally {
        pending = null;
      }
    }

    async function loadBatch(folder) {
      const listing = await ctx.files.list(folder);
      if (!listing?.ok) throw Error('Could not read saved batch traces.');
      const marker = /^(hermes-desktop-.+)-case-01-1\.jsonl$/;
      const latest = listing.entries.map(entry => marker.exec(entry.name)?.[1]).filter(Boolean).sort().at(-1);
      if (!latest) throw Error('No saved batch was found to resume.');
      const records = [];
      for (const entry of listing.entries) {
        if (!entry.name.startsWith(latest + '-case-') || !entry.name.endsWith('.jsonl')) continue;
        const saved = await ctx.files.readText(folder, entry.name);
        const parsed = saved.ok ? asObject(saved.text) : null;
        if (!parsed?.case_id || !parsed.session_id) throw Error('Could not read saved trace ' + entry.name);
        records.push(parsed);
      }
      return { prefix: latest, records };
    }

    async function run(smoke, resume = false) {
      if (running) {
        host.notify({ kind: 'warning', message: 'A bird batch is already running.' });
        return;
      }
      running = true;
      stop = false;
      let done = 0;
      let prefix = '';
      try {
        if (!host.newChat || !host.composer?.submit || !host.state.focusedStoredSessionId ||
            !ctx.files?.writeText) throw Error('This Hermes Desktop build lacks the required plugin APIs.');
        const profile = host.state.profile.get();
        const model = host.state.model.get();
        if (!/qwen3\.5:4b$/i.test(model || '')) throw Error('Select qwen3.5:4b as the active profile’s default model first.');
        if (host.state.busy.get()) throw Error('Wait for the current Desktop chat to finish.');
        guard(profile, model);
        const folder = 'data';
        const selected = smoke ? cases.filter(test => test[0] === '05') : cases;
        const repeats = smoke ? 1 : 3;
        const ids = new Set();
        const completed = new Set();
        prefix = `hermes-desktop-${new Date().toISOString().replace(/[:.]/g,'-')}`;
        if (resume) {
          const batch = await loadBatch(folder);
          prefix = batch.prefix;
          for (const row of batch.records) {
            if (row.model !== model) throw Error('The saved batch used a different model. Switch back before resuming.');
            completed.add(`${row.case_id}-${row.iteration}`);
            ids.add(row.session_id);
          }
          done = completed.size;
        }
        for (const test of selected) {
          for (let iteration = 1; iteration <= repeats; iteration++) {
            if (stop) break;
            if (completed.has(`${test[0]}-${iteration}`)) continue;
            const result = await send(test, iteration, profile, model, ids);
            if (!result) break;
            const name = `${prefix}-case-${test[0]}-${iteration}.jsonl`;
            const saved = await ctx.files.writeText(folder, name, JSON.stringify(result) + '\n', { exclusive: true });
            if (!saved.ok) throw Error(`Could not save ${name}: ${saved.message || saved.error}.`);
            done++;
            if (result.halt_batch) throw Error(result.error);
          }
          if (stop) break;
        }
        host.notify({ kind: 'success', message: `${done} trial trace(s) saved in the batch plugin's data folder.` });
      } catch (error) {
        host.notify({ kind: 'error', message: `Stopped after ${done} saved trial(s). ${errorText(error)}` });
      } finally {
        running = false;
      }
    }

    const command = (id, label, run) => ({ id, area: PALETTE_AREA, data: { id: `bae554.${id}`, label, run } });
    ctx.registerMany([
      command('smoke', 'BAE554: Run one Desktop test', () => void run(true)),
      command('batch', 'BAE554: Run 30 Desktop trials', () => void run(false)),
      command('resume', 'BAE554: Resume last Desktop batch', () => void run(false, true)),
      command('stop', 'BAE554: Stop after current trial', () => { stop = true; }),
    ]);
  }
};
