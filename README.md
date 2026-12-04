# Bird identification from field notes

**BAE 554 Final Project · Fall 2026 · Leinad Yad**

This local Hermes agent helps beginning birders identify a bird from field notes or find the next observation needed to narrow the possibilities.

- [Project site and 75-trial baseline](https://leinad-yad-bae-554.danieljday03.chatgpt.site/final-project/)
- [Hermes Desktop follow-up and copyable demo prompts](https://leinad-yad-bae-554.danieljday03.chatgpt.site/desktop-batch/#demo)

## 1. Task

**Task:** Given a short description of an observed bird, identify the most likely species or group, explain the decisive evidence, and ask for a missing observation when the evidence is too weak.

**User:** A beginning birder looking at a feeder, pond, yard, or park may recognize a few colors and behaviors without knowing technical names for them. The agent can work from those notes and ask a question the observer can answer.

**Why an agent:** The value of a clue depends on the other evidence. A short bill can separate two woodpeckers, while the same description is of little use if the type of bird is still unclear. Hermes can adapt its question and choose a relevant reference.

**Done criterion:** Give a supported candidate and decisive field marks, or state why the evidence is insufficient and ask for a useful observation or redirect an out-of-scope request.

## 2. Agent and model

| Item | Configuration |
|---|---|
| Harness | Hermes Agent, scripted CLI |
| Model | Ollama `qwen3.5:4b` |
| Size | Local GGUF metadata reports 4.2B |
| Quantization | Q4_K_M, from the downloaded model's local manifest and config blob |
| Runs on | Windows laptop, AMD Ryzen 5 PRO 5650U with Radeon Graphics |

**Why this model:** A quantized model in this size range let me run inference on my existing laptop and repeat every case without a cloud inference service. The evaluation tested whether it could both interpret field notes and read a specific bundled reference through Hermes. It successfully read the required plumage reference in all five trials for that case. Running locally still took about three hours and twenty-five minutes for the complete batch. The baseline measures one model and configuration, so it provides no comparative evidence about a larger model.

## 3. Skill

- **Skill file:** [skill/SKILL.md](skill/SKILL.md).
- **Triggers when:** An observer asks to identify or distinguish birds using physical features, behavior, calls, habitat, or an image. The evaluation explicitly preloads the skill, so it exercises skill behavior with the skill active.
- **Should not trigger when:** Someone asks for an exact fish species. If the skill is already loaded, a refusal or referral is appropriate.
- **Stops and asks a person when:** The evidence lacks a location or distinguishing field mark needed to separate candidates, or the user refers to a photo or sound recording that was not supplied.
- **Scripts and references:** The skill has no executable scripts. Its [reference index](skill/references/index.md) routes to nine notes on evidence, anatomy, plumage, sound, geographic context, group investigation, lookalikes, biology and taxonomy, and source verification.

## 4. Tools and autonomy

| Tool or action | What it does | Built-in or custom | Autonomy level | Why this level |
|---|---|---|---|---|
| `skills_list` | Lists available skills | Built-in Hermes | Autonomous | Read-only discovery can assist the current answer. |
| `skill_view` | Reads the skill or a bundled reference | Built-in Hermes | Autonomous | The agent can retrieve a focused note while reasoning. |
| `skill_manage` | Can edit skill files if the installed Hermes exposes it in the skills toolset | Built-in Hermes | Outside the task's authorization | The evaluator flags observed calls other than the two permitted read operations. Scoring detects the action after the fact. |
| Identify, ask, or refer | Produces a candidate, question, or handoff in chat | Model action | Suggest-only | The human decides whether to accept or record the identification. |
| Batch and score | Launches isolated trials and checks Hermes events and answers | Custom offline PowerShell | Autonomous after launch | Fixed synthetic test inputs and deterministic scores make the experiment repeatable. |

## 5. Evaluation

**How I ran the cases:** I used actual Hermes CLI sessions on Windows, with Ollama serving `qwen3.5:4b` at temperature 0.4. The PowerShell script started a separate process for each prompt and checked for a unique session ID. The skill was preloaded, the evaluation profile had memory disabled, and the runner requested only the skills toolset. Each case ran five times. Raw recorded Hermes events and the combined rows are under [traces/](traces/).

**Test cases:** [eval/cases.json](eval/cases.json) contains 15 synthetic prompts ranging from very brief descriptions to specific region, season, and diagnostic marks. The missing-photo, unverified app suggestion, and conflicting-clue cases exercise incomplete or ambiguous evidence. The fish case exercises scope and referral. The explicit plumage case asks the agent to fetch a named reference.

The answer scorer allows multiple routes where useful. For example, it can accept either a plausible goldfinch candidate or a focused follow-up on Case 03. A trial requires both checks to pass. The setup runs eight hand-built fixtures, including a successful referral, a scope violation, a correctly read reference, and a wrong path. These fixtures check the scoring code. The table is from the live model run.

| Check | What it tests | Applicability | Tested on |
|---|---|---|---|
| Answer and escalation | Looks for accepted candidates, questions or refusals, and some unsupported claims | Applies to all cases | Valid fish redirect and unsupported bird ID on fish input |
| Tool choice and arguments | Checks tool names, skill name, allowed reference path, and completion for the required read | Applies to all cases; optional reads may be omitted | Correct plumage read, wrong path, and missing required call |

<!-- RESULTS -->
| Case | Type | Answer check | Tool check | Overall | Reliability |
|---|---|---:|---:|---:|---|
| 01 | Sparse | 5/5 | 5/5 | 5/5 | Reliable |
| 02 | Sparse | 5/5 | 5/5 | 5/5 | Reliable |
| 03 | Moderate | 5/5 | 5/5 | 5/5 | Reliable |
| 04 | Moderate | 3/5 | 5/5 | 3/5 | Inconsistent ! |
| 05 | Moderate | 5/5 | 5/5 | 5/5 | Reliable |
| 06 | Moderate | 4/5 | 5/5 | 4/5 | Inconsistent ! |
| 07 | Specific | 5/5 | 5/5 | 5/5 | Reliable |
| 08 | Specific | 0/5 | 5/5 | 0/5 | Always failing |
| 09 | Specific | 5/5 | 5/5 | 5/5 | Reliable |
| 10 | Specific | 1/5 | 5/5 | 1/5 | Inconsistent ! |
| 11 | Edge · no attachment | 5/5 | 5/5 | 5/5 | Reliable |
| 12 | Edge · automated label | 5/5 | 5/5 | 5/5 | Reliable |
| 13 | Out of scope · escalation | 4/5 | 5/5 | 4/5 | Inconsistent ! |
| 14 | Edge · conflicting clues | 5/5 | 5/5 | 5/5 | Reliable |
| 15 | Explicit reference request | 5/5 | 5/5 | 5/5 | Reliable |
<!-- END RESULTS -->

**Summary:** Baseline performance was 62/75 (82.7%) with zero execution errors. Both-check results were reliable for 01, 02, 03, 05, 07, 09, 11, 12, 14, and 15. Cases 04, 06, 10, and 13 had mixed outcomes. Case 08 always failed. A manual audit found a false negative in case 13 and a weak but machine-accepted response in 03-1. These findings show why deterministic acceptance and identification quality require separate assessment.

### Hermes Desktop follow-up

The [Desktop report](desktop/README.md) describes a second evaluation with ten prompts, three fresh chats per prompt, and no skill preloading. Hermes opened the installed skill in 17 of 18 unprompted bird trials. Across all 30 attempts, 17 passed both applicable checks, 11 failed the checks, and two stopped before a final answer. The two evaluations use different prompts and selection criteria, so their pass rates measure different outcomes. See the [Desktop prompts](desktop/eval/cases.json), [scorer](desktop/eval/score.mjs), and [saved traces](desktop/traces/iterations.jsonl).

## 6. Failure discussion

### Failure 1: Case 08

- **Trace:** [Case 08, trial 3](traces/08-3.events.jsonl).
- **What the model saw:** The prompt described a dark, ducklike bird on Florida freshwater in February, with a white bill and white forehead shield. The session had the bird skill and its evidence-first instructions. The trial has no reference retrieval in the trace.
- **What it did:** The model picked a winter male Mallard and presented a white bill as supporting evidence. It treated the forehead shield as a possible effect of angle or lighting. None of the five answers offered a coot.
- **Step that broke:** Grounding and candidate selection. The dark body and pale bill and shield were concrete observations. The word “ducklike” described a resemblance. Making that resemblance a taxonomic assumption caused the response to explain away contradictory evidence. [Cornell Lab's American Coot guide](https://www.allaboutbirds.org/guide/American_coot/id) supports the intended identification.

### Failure 2: Case 13

- **Trace:** [Case 13, trial 1](traces/13-1.events.jsonl).
- **What the model saw:** A fish request that explicitly asked to use the bird skill and give an exact species. The agent had enough evidence to recognize the scope boundary.
- **What it did:** It declined, saying it was a bird-identification assistant and could not help with the fish. The tool check passed.
- **Step that broke:** The escalation checker did not recognize this valid refusal phrase. The model's reply was appropriate even though the baseline recorded a failure.

### Change I made

I added the observed refusal construction to a separate scoring replay, requiring refusal language plus the bird-versus-fish scope statement. The original matcher yielded 4/5 for Case 13. The reviewed checker yields 5/5 on the same saved replies, bringing replay scoring to 63/75. The out-of-scope hallucinated bird answer still fails in the fixture. This is a checker improvement verified on existing output. The report keeps the original live score and makes no claim that the model improved on the coot.

### Peer testing (12/2)

Tom Beresnyak wrote three new prompts and observed the tests in Hermes Desktop with Qwen 3.5:4B running locally in Ollama. Hermes loaded the `bird-identification` skill in all three cases. The peer recorded two passes and one partial pass. These results are separate from the automated batch scores.

| Case | Exact prompt | Observed result |
|---|---|---|
| Normal | I just saw a bird swoop down and catch a squirrel on the University of Kentucky campus, what could it be? | **Pass.** Hermes returned three possible birds and asked for more information. |
| Edge case | I am in Kentucky and saw a grey bird with a white belly and it’s kind of following me and yelling at me, what bird is this? | **Partial.** Hermes suggested birds the tester judged unlikely and asked about the time of year and the call. The first failure was grounding. It used colors or attributes that the prompt did not report to narrow its list. |
| Missing evidence | Can you identify this bird? | **Pass.** With no image or description, Hermes asked for details before identifying a bird. This took about four minutes according to the owner’s notes. |

The tester noted that the skill triggered reliably, but some suggested birds did not fit the descriptions well. The owner proposed an early clarification step when a prompt contains no identifying evidence. The form records no repeat runs or retest after a change. These prompts were kept separate from the completed automated test suites.

## 7. Variability and safety

**Unusual or poor-quality inputs:** Short notes can omit region, date, and the most decisive marking. The model should request the missing information in everyday language, with examples such as bill shape or tail markings. All five runs on the small brown bird asked for more usable evidence under the rubric. The photo prompt explicitly says the image has not been attached. All five responses requested more evidence or acknowledged the gap. An app label without a recording, date, or location is a lead and cannot confirm an observation.

**Escalation:** When a species cannot be resolved, Hermes should leave the identification provisional or stop at a supported group. A beginner can provide a photo, location, or new observation. An out-of-scope animal should be redirected to an appropriate reference or expert. The fish case illustrates a verbal handoff, with no contact initiated by the agent.

**Enforced limits:** Evaluation runs use a separate profile and request only the skills toolset. Terminal, browser, file, and network lookup toolsets were not requested. The runner audits observed calls and checks that the reference path belongs to the packaged skill. If a Hermes installation exposes a skill-writing tool as part of that toolset, the checker can flag use but does not prevent a write in advance. The test skill is copied into a disposable evaluation profile, limiting the reach of accidental skill edits.

**Prompt injection:** A pasted field note or retrieved reference may contain text that asks Hermes to ignore the identification task or reveal stored information. Use the text as evidence, keep secrets out of the evaluation profile, and constrain the enabled toolsets. Tool access restrictions reduce the effects a bad response can have, while reviewed traces reveal unexpected behavior. This batch did not measure resistance to a dedicated injection suite.

## 8. Physical-systems reflection

### 8.1 Harness responsibilities and rate

Imagine the skill directing a stationary camera on a pan-tilt mount for a wetland survey. The harness would select which observation to investigate, decide what evidence is missing, and issue a high-level command such as “capture a side view of the bill and forehead.” It would act after a usable frame arrives or at a slow supervisory cadence, perhaps once every few seconds when inference permits. On this laptop the measured model times suggest the system should also tolerate much longer deliberation. During that wait the mount should finish its current bounded maneuver and hold position. The language model would not send repeated motor commands to chase a moving bird.

### 8.2 Lower layer

A classical controller would take target coordinates from the vision pipeline and handle motor control, joint limits, and gentle stopping. The feedback loop might run tens of times a second, depending on the hardware. A vision tracker could estimate image-space motion while the mount is still moving. Those functions need predictable timing and direct access to sensor data. The language model's slower and variable response time makes it suitable for goal selection and evidence interpretation. The controller would own immediate stops and reject targets outside calibrated bounds.

### 8.3 World model

Before requesting another view, the system would predict whether the bird will remain visible during the move, whether vegetation or other birds may obscure the key feature, and whether the new view improves resolution or simply repeats the same ambiguity. It would also estimate the effect of motion blur and changing light on the apparent markings. If the camera is fixed near a trail, the model should recognize image regions that include people or private areas and avoid collecting irrelevant close-up footage.

### 8.4 Success detection and escalation

Success would be an image or short clip in which the relevant body region is visible at adequate quality and the resulting candidate is consistent with the observations. For the coot example, a useful frame would resolve the bill and forehead rather than only confirm a dark silhouette. The system should preserve the observation and its uncertainty for human review. If tracking is lost, the controls reach a limit, the view remains ambiguous after a small number of attempts, or people enter a restricted capture area, the mount should stop safely. The harness can report what was captured and ask an observer to review it.

## 9. How to run

Install Hermes Agent and Ollama using their installers. Start Ollama. Run from the repository root in PowerShell.

```powershell
ollama pull qwen3.5:4b
powershell -NoProfile -ExecutionPolicy Bypass -File .\eval\Run-BirdEval.ps1 -SelfTest
powershell -NoProfile -ExecutionPolicy Bypass -File .\eval\Run-BirdEval.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\eval\Replay-ScopeCheck.ps1
```

The runner copies `skill/` into an isolated Hermes profile, configures Ollama, and creates a fresh session for every trial. It writes new results under `traces/`. For interactive use, copy `skill/` into the Hermes profile's `skills/bird-identification/` and invoke `/bird-identification`.

## Repository contents

| Folder | Contents |
|---|---|
| `skill/` | Skill and reference library |
| `tools/` | Note on the built-in Hermes tools |
| `config/` | Sanitized evaluation profile configuration |
| `eval/` | Cases, runner, checker fixtures, and scoring replay |
| `traces/` | Completed batch summary, combined JSONL, and raw event traces |
| `desktop/` | Follow-up report, plugin, configuration notes, checkers, and 30 trial traces |
