# BAE554 batch in Hermes Desktop

The plugin opens fresh Desktop chats and sends plain prompts through the visible composer. It does not use the existing CLI evaluation runner, prefix a slash command, preload a skill, or change your model or profile.

1. Extract this folder. Run the installer from PowerShell in the extracted folder:

   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File .\Install-DesktopBatch.ps1
   ```

   The installer uses `HERMES_HOME` if set, otherwise the Windows native default `%LOCALAPPDATA%\hermes`. If Desktop uses a different data directory, pass it with `-HermesHome`. The plugin is a single file at `desktop-plugins/bae554-bird-batch/plugin.js` inside that directory.
2. In Hermes Desktop, enable **BAE554 bird batch** under **Capabilities → Plugins**. Use the profile with `qwen3.5:4b` as its default model and the bird identification skill installed and enabled. Make sure the profile does not put that skill in `skills.auto_load` or inject it through another customization. For the course's nonzero temperature requirement, confirm the profile/provider sampling configuration before the run. The plugin does not set or measure temperature.
3. Open the Desktop command palette and choose **BAE554: Run one Desktop test**. Check that you see a new chat with the Minnesota woodpecker prompt, a model response, and a notification that one trace was saved.
4. Choose **BAE554: Run 30 Desktop trials**. The plugin sends 10 different prompts three times, one fresh Desktop chat at a time. It writes JSONL records in its own Desktop plugin data folder. Leave the evaluation chat and profile in focus. Use **BAE554: Stop after current trial** to keep completed traces and prevent more prompts from being sent.

If a batch stops after saving at least one trial, use **BAE554: Resume last Desktop batch**. It skips every saved result from the latest batch. If a chat was started but its trace was never saved, the plugin sends that trial again in a fresh chat.

The plugin stops a trial at three unsupported extraction errors, eight tool calls, or 15 minutes. It records the limit reached and continues only after Hermes confirms the interruption. A result with one of these statuses is a stopped trial, not a completed identification. The limits affect the batch controller and leave the installed skill and available tools unchanged.

The suite samples sparse, moderate, specific, and missing-evidence prompts. It includes a fish control with no mention of the skill and a separate prompt that explicitly requests the plumage reference. The trace stores the prompt, answer, session ID, and relevant gateway events. `bird_skill_view_attempted` records a tool call naming the skill, while `bird_main_skill_opened` requires evidence of a successful read of the main file. A reference read is reported separately. Inspect `unclassified_skill_view_calls` before interpreting a missing selection. These observations do not grade the factual quality of the reply.

This uses the [Hermes Desktop Plugin SDK](https://hermes-agent.nousresearch.com/docs/developer-guide/desktop-plugin-sdk). It needs a Desktop build with the documented composer, session state, and folder APIs. The batch loop was tested against simulated Desktop events. The one-prompt command verifies compatibility on your actual installation before starting all 30.
