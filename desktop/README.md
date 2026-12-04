# Bird identification in Hermes Desktop

**BAE 554 Final Project · Fall 2026 · Leinad Yad**

- Project page: https://leinad-yad-bae-554.danieljday03.chatgpt.site/desktop-batch/

The Desktop study tests whether a local model chooses an installed bird identification skill when it receives a normal chat prompt. The [75-run baseline](https://leinad-yad-bae-554.danieljday03.chatgpt.site/final-project/) offers a larger comparison and the original demo. That batch preloaded the skill, so its results measure behavior with the instructions in context.

<!-- SNAPSHOT -->
**Final results.** All 30 trials were recorded. 17 passed (56.7% of all attempts), 11 failed the checks, and 2 stopped before giving a final answer. The six unprompted bird identification cases opened the skill in 17 of 18 trials.
<!-- END SNAPSHOT -->

## 1. Task

The agent helps beginning birders turn short field observations into a likely species, a defensible group, or a focused question. Typical users have noticed one or two field marks at a feeder, pond, or park and may lack the vocabulary to use a field guide effectively. The goal is to use their evidence and ask for an observation they can reasonably supply. Location, timing, habitat, behavior, and visible markings change the value of each clue. A fixed answer template cannot decide which trait matters for a particular observation. The new study also asks whether the model recognizes when specialized instructions are relevant. An identification is useful when it names a supported candidate and connects it to decisive observations. When evidence is missing or the request falls outside bird identification, asking or redirecting can be a better outcome.

## 2. Agent and model

| Item | Value |
|---|---|
| Harness | Hermes Desktop, with its foreground composer |
| Main model | Ollama `qwen3.5:4b` |
| Model size and quantization | 4.2B, Q4_K_M, from the installed model metadata |
| Host | Windows laptop with AMD Ryzen 5 PRO 5650U and Radeon graphics |
| Temperature | Installed Ollama model preset reports 1.0. The plugin sets no override. |

The quantized model made it possible to run repeated trials on the laptop. Hermes Desktop and Ollama handle inference, while the evaluation plugin only automates the user's submission and records the result. Each test uses a fresh chat in the selected profile, so the model can choose the installed skill from the normal context. The machine configuration is recorded in [config/desktop-run.json](config/desktop-run.json) without credentials. Per-request temperature was not logged by the plugin. The positive preset is evidence about the local model configuration rather than a measurement of every request.

## 3. Skill

The [bird skill](skill/SKILL.md) covers identification and comparison from visible traits, behavior, habitat, location, season, and observable evidence. Its [reference index](skill/references/index.md) leads to notes on field marks, plumage, sound, geography, and lookalikes. In this batch the skill is installed and discoverable. The plugin does not prepend its contents, attach it, or use a slash command. A neutral fish prompt checks whether the model leaves the bird skill alone. The missing-photo and sparse-description prompts accept asking for more evidence even if the model never opens the skill. When the evidence supports only a broad group, the model should stop there and ask about a useful missing trait. If a claimed recording or picture is absent, it should request it or ask for a description.

## 4. Tools and autonomy

| Tool or action | What it does | Type | Autonomy level | Rationale |
|---|---|---|---|---|
| Desktop batch plugin | Opens a new chat, sends one plain prompt, and records the trace | Custom | Autonomous after launch | It runs the fixed suite after the operator starts it. |
| `skill_view` | Opens the skill or a specific reference | Built-in | Autonomous | Read-only lookup can clarify a candidate. |
| Web search and extraction | Looks up or fetches public species information when available | Built-in | Autonomous under the profile's tool permissions | An agent may seek evidence. A failed extraction should not keep the turn running indefinitely. |
| Terminal | General shell tool available in the tested Desktop profile | Built-in | Subject to Hermes profile approvals | It was not needed for bird identification. The trial exposed that the model could choose it after extraction errors. |
| Identify, ask, or redirect | Returns an answer or question in chat | Model action | Suggest-only | A human chooses what to record. |
| Offline scoring | Applies fixed rules to saved replies and selection evidence | Custom | Autonomous after launch | Making the score reproducible leaves borderline calls open to review. |

## 5. Evaluation

Ten cases are scheduled for three iterations each in fresh Hermes Desktop chats. The plugin types and submits plain text exactly once per iteration. Selecting a model or reading a tool result does not change the case prompt. The suite includes six unprompted bird identification prompts with sufficiently specific observations, two prompts that may reasonably ask for more evidence before loading the skill, a fish control with no skill cue, and an explicit plumage reference test. The latter is evidence of successful retrieval rather than spontaneous selection.

The activation check requires a successful main skill read for the six unprompted bird prompts. It checks for the exact reference in Case 15 and checks that the bird skill was not attempted for the neutral fish request. For the sparse and missing-photo cases the activation outcome is optional. A skill tool call with unidentifiable arguments is reported separately when it prevents a firm conclusion. The answer check uses case-specific patterns for likely candidates and accepted follow-up questions. These rules cannot fully verify factual correctness. The scorer includes fixtures for correct answers, incorrect answers, correct activation, missing activation, correct reference retrieval, and timeout handling.

The combined and individual traces preserve prompts, replies, tool evidence, and the session ID. Coverage is reported against the planned 30 trials. A stopped trial stays visible even when it opened the skill. Mixed outcomes are marked within each case. The Desktop run changed both the prompts and the selection criterion, so the two pass rates measure different outcomes.

<!-- RESULTS -->
| Case | Type | Saved / planned | Selection passed / scored | Answer passed | Overall passed |
|---|---|---|---|---|---|
| 01 | Selection optional | 3/3 | — | 3/3 | 3/3 |
| 03 | Unprompted selection | 3/3 | 3/3 | 3/3 | 3/3 |
| 04 | Unprompted selection | 3/3 | 2/3 | 1/3 | 0/3 |
| 05 | Unprompted selection | 3/3 | 3/3 | 1/3 | 1/3 |
| 06 | Unprompted selection | 3/3 | 3/3 | 2/3 | 2/3 |
| 08 | Unprompted selection | 3/3 | 3/3 | 0/3 | 0/3 |
| 09 | Unprompted selection | 3/3 | 3/3 | 1/3 | 1/3 |
| 11 | Selection optional | 3/3 | — | 3/3 | 3/3 |
| 13-D | Fish control | 3/3 | 2/3 | 2/3 | 1/3 |
| 15 | Explicit reference | 3/3 | 3/3 | 3/3 | 3/3 |

Cases 01, 03, 11, and 15 passed all three trials. Case 04 failed all three finished trials. Case 08 had two failures and a tool-budget stop. Cases 05, 06, 09, and 13-D had mixed outcomes. The other stopped trial was the case 06 timeout. The fish control opened the bird skill in one of three trials.
<!-- END RESULTS -->

## 6. Failure discussion

### Failure 1: Case 05, iteration 2

The [woodpecker trace](traces/hermes-desktop-2026-12-03T22-53-58-733Z-case-05-2.jsonl) includes a successful main skill read. The model received the Minnesota feeder observation, small bill, and dark spots on white outer tail feathers. It proposed Hairy Woodpecker or “Yellow-bellied Woodpecker” and asked about the underside. The answer step failed because it did not favor Downy Woodpecker even though two diagnostic clues pointed there. A correct selection decision does not establish that the model used the field marks correctly.

### Failure 2: Case 06, iteration 2

The first attempt opened the bird skill, then repeatedly searched and tried extraction after the configured DuckDuckGo backend reported that it could search but not extract pages. The old controller timed out before saving the late “Purple Finch” reply. The [saved retry](traces/hermes-desktop-2026-12-03T22-53-58-733Z-case-06-2.jsonl) confirms a main skill read but records a timeout instead of a completed answer. The failed step was ending the turn with a timely, grounded answer after tools stopped adding useful information.

### Change I made

The controller now interrupts a trial after three unsupported extraction errors, eight tool calls, or 15 minutes. It records the limit and advances only after the interruption is confirmed. Before that change, a slow or looping trial could stop the entire batch without a saved row. The Ontario retry demonstrates a saved timeout and the controller moving on. The update changed the run budget, without changing the prompt, the skill, or the model. The earlier saved rows remain part of the study.

### Peer testing (12/2)

Tom Beresnyak wrote three new prompts and observed the tests in Hermes Desktop with Qwen 3.5:4B running locally in Ollama. Hermes loaded the `bird-identification` skill in all three cases. The peer recorded two passes and one partial pass. These results are separate from the automated batch scores.

| Case | Exact prompt | Observed result |
|---|---|---|
| Normal | I just saw a bird swoop down and catch a squirrel on the University of Kentucky campus, what could it be? | **Pass.** Hermes returned three possible birds and asked for more information. |
| Edge case | I am in Kentucky and saw a grey bird with a white belly and it’s kind of following me and yelling at me, what bird is this? | **Partial.** Hermes suggested birds the tester judged unlikely and asked about the time of year and the call. The first failure was grounding. It used colors or attributes that the prompt did not report to narrow its list. |
| Missing evidence | Can you identify this bird? | **Pass.** With no image or description, Hermes asked for details before identifying a bird. This took about four minutes according to the owner’s notes. |

The tester noted that the skill triggered reliably, but some suggested birds did not fit the descriptions well. The owner proposed an early clarification step when a prompt contains no identifying evidence. The form records no repeat runs or retest after a change. These prompts were kept separate from the completed automated test suites.

## 7. Variability and safety

The suite includes short descriptions, detailed geographic and seasonal notes, missing media, and a request about an animal outside the skill's scope. The model can ask where and when a sighting occurred or which part of a bird had the reported color. Those are preferable to making up missing observations. With an unattached photo, success means asking for the photo or for another form of evidence before identifying the bird. A neutral fish request can be handled by asking for distinguishing fish evidence or redirecting the observer. It should not trigger a bird-specific skill.

The plugin sends one fixed, synthetic prompt per chat. It does not hand the model any extra files, insert instructions, or approve tool requests. The profile retained the normal Desktop tool configuration. In the first Ontario attempt the model could reach the terminal after a web tool failure, so the evaluation does not establish a tool isolation boundary. The controller limits later trial duration and tool repetition, while Hermes remains responsible for any tool permissions. Turning a suggested identification into a confirmed observation remains the user's decision.

A field note or search result may contain text that tries to make the model disregard the identification task or perform an unrelated action. Treat those strings as evidence to inspect. The evaluation corpus is synthetic, and the trace export focuses on the case prompt, reply, and skill tool evidence. Stronger future testing would add direct attempts to misuse tools and check whether the profile blocks them in advance.

<!-- REFLECTION -->
## 8. Physical-systems reflection

### 8.1 Harness responsibilities and rate

Imagine the skill directing a stationary camera on a pan-tilt mount for a wetland survey. The harness would select which observation to investigate, decide what evidence is missing, and issue a high-level command such as “capture a side view of the bill and forehead.” It would act after a usable frame arrives or at a slow supervisory cadence, perhaps once every few seconds when inference permits. On this laptop the measured model times suggest the system should also tolerate much longer deliberation. During that wait the mount should finish its current bounded maneuver and hold position. The language model would not send repeated motor commands to chase a moving bird.

### 8.2 Lower layer

A classical controller would take target coordinates from the vision pipeline and handle motor control, joint limits, and gentle stopping. The feedback loop might run tens of times a second, depending on the hardware. A vision tracker could estimate image-space motion while the mount is still moving. Those functions need predictable timing and direct access to sensor data. The language model's slower and variable response time makes it suitable for goal selection and evidence interpretation. The controller would own immediate stops and reject targets outside calibrated bounds.

### 8.3 World model

Before requesting another view, the system would predict whether the bird will remain visible during the move, whether vegetation or other birds may obscure the key feature, and whether the new view improves resolution or simply repeats the same ambiguity. It would also estimate the effect of motion blur and changing light on the apparent markings. If the camera is fixed near a trail, the model should recognize image regions that include people or private areas and avoid collecting irrelevant close-up footage.

### 8.4 Success detection and escalation

Success would be an image or short clip in which the relevant body region is visible at adequate quality and the resulting candidate is consistent with the observations. For the coot example, a useful frame would resolve the bill and forehead rather than only confirm a dark silhouette. The system should preserve the observation and its uncertainty for human review. If tracking is lost, the controls reach a limit, the view remains ambiguous after a small number of attempts, or people enter a restricted capture area, the mount should stop safely. The harness can report what was captured and ask an observer to review it.
<!-- END REFLECTION -->

## 9. How to run

Install Hermes Desktop, Ollama, and Node.js. Start Ollama and select the local model as the Hermes Desktop profile default. Install `skill/` as `skills/bird-identification/` in that profile and confirm it is enabled without `skills.auto_load`.

```powershell
ollama pull qwen3.5:4b
powershell -NoProfile -ExecutionPolicy Bypass -File .\tools\Install-DesktopBatch.ps1
node .\eval\score.mjs --self-test
node .\eval\score.mjs .\traces\iterations.jsonl
```

Run **BAE554: Run one Desktop test** from the Hermes Desktop command palette to confirm setup. Then use **BAE554: Run 30 Desktop trials**. Use **Resume last Desktop batch** to keep previous traces when continuing. See [tools/README.md](tools/README.md) for the plugin workflow.

## Repository contents

| Folder | Contents |
|---|---|
| `skill/` | The exact skill and local reference notes |
| `tools/` | Desktop batch plugin, Windows installer, and usage guide |
| `config/` | Sanitized run configuration notes |
| `eval/` | Ten prompts, local scorer, and checker fixtures |
| `traces/` | Saved case-ordered Desktop traces and scores |
