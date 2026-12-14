## 0.6.42

- Continue explicitly requested deployments when Full access is on instead of accepting inspection-only deferrals or asking for the same go-ahead again. Preserve real blockers and specific missing-input questions. Repeated no-progress deferrals are reported as incomplete rather than success.
- Accept an enabled SSH connection by ID or its exact unique display name; ambiguous or disabled names remain rejected.

## 0.6.41

- Generate optional working notes only when the active task is compacted, not when completed prior conversations are omitted. Do not instruct the model to repeat runtime checks after compaction; completed ledger evidence remains usable.

## 0.6.40

- Preserve actual remote command output in the progress ledger ahead of command text, including empty/negative results. Keep ledger JSON complete during compaction so the model can conclude from completed server checks.

## 0.6.39

- Bound optional working-note requests to 90 seconds and 1,200 output tokens; continue from actual tool history if note generation fails.
- Accept compatible DSML delimiter spacing and reject malformed action/result echoes instead of showing them as answers.
- Keep native tool calling during format recovery rather than switching protocols after malformed output.

## 0.6.38

- Finish credential-location questions from actual metadata evidence without forcing unrelated source reads.
- Prioritize credential-shaped files over review/evidence files in the discovery result; report the actual scan count separately.

## 0.6.37

- Discover saved credential locations in hidden project configuration folders before asking users to provide another token. Return paths and field-presence metadata without secret values.
- Keep credential discovery project-scoped, reject symlink escapes and discard results after project/access changes. Support the same native and text-action tool formats.

## 0.6.36

- Add source maps, lexical symbols and reference searches, project check discovery, check execution with actual exit status, saved-server status and logs, project-scoped memory search and explicit-file Git checkpoints.
- Show available tools in Workbench → Toolbox. Native and structured-text compatibility modes share the same tool handlers and permissions.
- Do not call symbol results full-source reads or treat a combined command's final exit code as proof that all checks passed.
- Keep tool discovery compact enough for smaller contexts and prioritize explicitly requested tool schemas.

## 0.6.35

- Explain when Ask/Plan mode cannot run SSH commands for a saved-server task, instead of silently falling back to web searches.
- Prefer direct saved-VPS tools for operational server tasks. Offer browser tools after a direct server attempt; preserve explicit browser requests and explanatory questions.

## 0.6.34

- Show browser loading status, page-load failures and renderer crashes instead of leaving a blank window without an explanation. Keep Reload available after a failed initial navigation.
- Report unfinished or failed browser loads to the model instead of returning an empty page as successful evidence.
- Keep browser navigation within the granted website scope on redirects.

## 0.6.33

- Distinguish user messages with right-aligned blue bubbles and an explicit Your message label. Assistant replies use a separate left-aligned style and AI reply label, preserving the chosen assistant name.
- Keep speaker colors separate from app accent colors across light, dark and hacker themes.
- Use plain-English explanations by default, including when context management compacts built-in instructions.

## 0.6.32

- Recover automatically from provider stream parsing and connection failures using a complete response from the same model. Completed tool evidence stays in the task; partial tool calls are discarded.
- Cancel only the failed model stream when its events are malformed, preserving other operations and access permissions.
- Keep subsequent requests to the affected connection in non-streaming mode for the current app session. Stop and authentication failures do not trigger this fallback.

## 0.6.31

- Fixes blank startup and freezes caused by repeatedly loading and saving very large tool observations inside the main history file.
- Archives large observations losslessly on disk, deduplicates identical output and keeps compact references in chat history. The model can page through the complete original observation using `read_tool_result`.
- Migrates existing saved history while preserving an exact original backup, all conversations, model settings and session selection.
- Moves Mac history loading/saving and project search off the interface thread; Electron history storage uses a separate worker. Saves are serialized and changes during a save are coalesced.
- Search returns contextual match previews instead of copying complete generated-file lines into every result; full source remains available through file tools. Large match sets are archived instead of flooding the interface.
- Shows startup progress and protects existing history from being overwritten when loading fails. A slow model-provider refresh no longer keeps the startup screen over the workspace.

## 0.6.30

This release brings the current Mac, Windows and Linux source together with the accumulated updates since 0.6.3.

- Saved VPS/SSH connections let the selected model inspect remote servers and run commands with your existing OpenSSH setup.
- Connect GitHub to a local project through the official GitHub MCP server using the GitHub CLI login on your computer. The native layer keeps credentials out of model requests.
- Project chats and history persist across restarts; reopening a project resumes its previous conversation.
- Full access runs authorized file edits, commands and available app/browser/extension actions without per-action review. Review mode and Stop remain available; OS permissions still apply.
- Model discovery shows formats, runtime requirements and hardware guidance. Existing model/provider settings are preserved; no model is bundled or downloaded automatically.
- Connection checks now count SSH/MCP actions correctly, retain successful empty results, reuse repeated read-only observations and accept a finished report without forcing unrelated source inspection.
- Compact tool discovery names the MCP tools and reserves room for results. Recovery and model checkpoints follow the original task instead of always restarting source analysis.
- Shared regression coverage includes the real agent loop: one GitHub read, duplicate-read reuse, one SSH command and an accepted final report. A live Mac check with an existing model completed both integrations and the report without follow-up steering.

## 0.6.29

- SSH commands and MCP tool calls now count as performed actions, so completed connection reports are accepted instead of triggering another verification cycle.
- Reuse successful read-only MCP observations within the current task, including empty results and schema-default-equivalent arguments. Failed calls remain retryable; writes and rejected actions are not replayed.
- Preserve connection results in the compact progress ledger and use task-specific recovery guidance. Model checkpoints can finish runtime checks without inventing source-analysis work.
- Show MCP tool names in the compact discovery catalog and reserve space for tool results when selecting schemas.

## 0.6.26

- Recall-only questions no longer trigger the fresh-file evidence gate. Negated requests such as “not a request to analyse the folder again” remain recall-only; explicitly requested current checks still require fresh evidence.
- Regression coverage verifies that a restored conversation can answer from history without file reads or commands.

## 0.6.25

- Reopening a project resumes its last conversation instead of always creating a blank chat. App startup restores the last project and selected chat; existing saved chats migrate automatically.
- New chats receive historical project findings and can retrieve saved conversations through project_history. Folder histories stay separate and survive app restarts and model switches.
- Historical findings are distinguished from current source/runtime verification. Interrupted actions are recorded, never replayed automatically. Full access remains session-only.
- Project history & memory shows saved-conversation counts alongside optional user-written notes.

## 0.6.24

- Recognizes complete DeepSeek DSML tool-call batches through the normal offered-tool, access and execution pipeline, in native and text compatibility modes.
- Truncated or malformed DSML requests enter format recovery instead of being accepted as a finished report. Native calls remain authoritative to prevent duplicate actions; quoted examples remain ordinary text.
- Regression coverage follows malformed response, repaired read and completed report through the actual agent loop.

## 0.6.23

- Trusted Full access runs every reviewed action under the session grant, including actions carrying a confirmation question and connected extension actions.
- Removes native project/home path boundaries and credential/Git filename exclusions in Full access; supports absolute paths and external symlink targets.
- Allows ordinary secure-field actions in Full access while preserving optional private password entry.
- Review mode, Stop, checkpoints, fresh UI references and operating-system authentication remain available.

# 0.6.22

- Full access removes default dependency/build and ordinary hidden-file discovery filters and permits project configuration files. Explicit user exclusions remain effective.
- Full access can read/edit internal project symlinks; resolved targets still stay inside the project and protected credential/Git paths remain unavailable.
- Computer file browsing includes ordinary hidden folders and removes the 150-entry listing ceiling on Mac, Windows and Linux.

# 0.6.21

- Preserve a balanced completed/unread path ledger at the front of compact context. Group source candidates by directory rather than treating each test file as its own directory.
- The same model can request concrete next source reads in its checkpoint. Valid discovered paths run through normal read tools and permission checks; the model then continues from actual results.
- Checkpoints use the configured automatic response budget instead of a separate output ceiling.

# 0.6.20

- Track successful terminal source reads as partial inspection evidence, separate from revision hashes and runtime checks.
- Coach repeated shell reads and inventories without withdrawing authorized tools.
- A model checkpoint can finish representative analysis from terminal evidence; reading test source does not count as running it.

# 0.6.19

- Static analysis can discuss readiness, validation and test coverage without being forced to run tests or mutate files. Explicit requests to run checks still require real fresh results.
- Verification coaching preserves a working tool protocol. Reporting-only turns accept final prose without requiring a tool-action envelope.

# CyMalika release notes

## 0.6.18

- Removes fixed project/user-file size rejection, project discovery depth/count limits, search-result ceilings, command length/duration/output ceilings, inference response byte ceilings and count-based chat eviction.
- Defaults inference responses to runtime/provider automatic budgeting and recovery to continuing with the same model until completion or Stop. Adds a configurable inference timeout and visible empty-response diagnostics.
- Makes the behavioral prompt editable and the last effective system prompt inspectable. No app topic blacklist is added. Mode/tool/permission contracts remain enforced independently.
- Removes the managed loaded-model upper bound and attachment import size ceilings. Existing model, provider and credential storage are preserved; no model download is performed.
- See [Budgets and prompts](LIMITS_AND_PROMPTS.md) for exact scope, automatic paging and remaining platform/permission boundaries.

## 0.6.17

- Explicit answer-only/no-tools requests do not trigger the computer-task completion checker. A chat report can finish without being mistaken for a request to browse or save a file.

## 0.6.16

- Stores cut-off report sections in model history as well as the visible chat and pins the actual report ending for continuation across compaction. Empty continuations retry with the same model while retaining the report.
- Final turns without tool schemas can use the configured reply size up to the remaining context budget rather than the tool-turn fraction.

## 0.6.15

- Each working-note checkpoint includes all tool results since the previous checkpoint, including large batches, so early results in a batch are not silently skipped. Evidence excerpts share the available request budget.

## 0.6.14

- Accepts an extra explicit `args` envelope for built-in command calls, while retaining native command validation and authorization. Custom tools keep their original argument shape.
- Malformed working-note responses preserve prior notes and cannot mark analysis complete.

## 0.6.13

- Working notes prioritize coverage and remaining steps in a compact structured response. For representative read-only analysis, the same model can mark its inspection complete and transition to the final report; this does not establish runtime readiness or execute any action.

## 0.6.12

- When history compaction begins, the same selected model periodically creates working notes from actual tool evidence. Findings and unfinished steps remain pinned across later requests; notes are labeled as fallible summaries, with full evidence retained in the saved chat. No second model is used.

## 0.6.11

- Seeds analysis recovery from the entire actual project index and ranks less-inspected directories first. Candidate paths remain hints, never fabricated evidence or automatic reads.

## 0.6.10

- Analysis recovery carries real discovered unread paths across context compaction and temporarily focuses on source reading. Varied inventory commands no longer reset an explicit read-only analysis loop.

## 0.6.9

- Removes the arbitrary 8 MB combined chat save ceiling on Mac and Electron.
- Keeps only the latest internal recovery reminder in model requests; the full transcript remains saved. Recovery reminders no longer duplicate the entire evidence ledger.

## 0.6.8

- Recovery keeps reading tools available for analysis and guides the model toward unread source instead of forcing a partial answer. New source evidence clears the recovery streak.
- Pins the original user task across context compaction and puts analysis recovery guidance before the compact evidence ledger.
- Continues native responses cut off by provider output limits with the same model.

## 0.6.7

- Automatically fits built-in guidance, tool schemas and history to the configured model window. Full access no longer requires sending every expanded tool definition on every turn.
- Large catalogs use a tool selector that exposes any currently permitted tool on demand without expanding permissions. Full chat and tool evidence remain saved; only request copies are compacted.
- Task rounds default to zero (until completion or Stop); removes the old 30-round settings ceiling and 16K response-field ceiling. Existing saved connections migrate to unlimited rounds once. Context accepts the model’s configured size without a preset-only ceiling.
- Provider context-length errors retry the same task with progressively smaller requests. Model memory, API/runtime capabilities, native access rules and protected OS authentication remain real constraints.

## 0.6.6

- Full access command authorization no longer falls back to review because the model included confirmation text. Both project and user-folder commands use the session grant.
- Full access can be enabled during an active Build task and continues its pending command/edit instead of leaving a checked switch with no grant. Enabling access preserves prepared native operations; disabling still cancels them.

## 0.6.5

- The sidebar Computer access control is now labeled Full access. Its session grant also authorizes routine project/user-file edits, commands and app/browser navigation without individual approval cards.
- Changes, checkpoints, undo controls and command output remain visible. Turning Full access off stops the current task and restores ordinary review; grants are not persisted across relaunch.
- Ask/Plan restrictions, stale-write hashes, native tool boundaries and explicit sensitive-action confirmations remain in place. Protected OS authentication remains a direct-user step.

## 0.6.4

- Searches Hugging Face across all formats and resolves exact model IDs and links. Non-GGUF models are visible instead of being filtered out.
- Shows model format, task, architecture, quantization, reported weight sizes, local hardware and runtime/access requirements before a download. Unknown metadata and architecture support are explicit.
- Adds guided connections for LM Studio, llama.cpp, MLX-LM, vLLM, SGLang, TGI and other OpenAI-compatible chat APIs, with server model listing and explicit profile selection.
- Keeps the active model when saving a connection. API keys stay session-only and clear when the new connection URL or runtime changes.
- Lists models from the active non-Ollama API. Other runtimes are connected rather than installed/launched automatically; the managed runtime installer remains Ollama-only.

## 0.6.3

- Detects repeated reads, searches, failed calls and unchanged actions. Reuses actual earlier file evidence instead of executing duplicate reads/searches.
- Bounds prolonged exploration on verification tasks and requires a fresh approved command result before accepting a verification claim.
- Keeps a bounded task progress ledger visible after context compaction and switches to a focused recovery turn when calls stop producing new evidence. Edits and commands still require review.
- Recognizes configuration blockers from actual check results and asks for the missing deployment/configuration detail instead of claiming readiness or endlessly rereading.
- Large files can be inspected in bounded line ranges. Partial excerpts cannot silently become full-file replacements.
- Preserves historical checker invocations as references through compaction, without treating their results or approvals as current. Help requests and missing executables do not satisfy validation.
- Preserves action arguments in text compatibility history. Stop isolates late responses so a stopped task cannot continue tools in a newer conversation.

## 0.6.2

- Malformed tool calls now trigger bounded correction with the same selected model instead of terminating the task with a parser error.
- Ollama text compatibility uses an action-specific JSON schema, including the selected tool's required arguments.
- Explicit function/name envelopes are recognized without guessing actions from prose. Invalid arguments never execute.
- Recovery retains earlier tool results and approval requirements. If three correction attempts fail, the task reports verified progress and an incomplete outcome.

## 0.6.1

- Renamed the application and repository to CyMalika.
- Updated app windows, default assistant identity, installers, terminal commands and documentation links.
- Rebuilt the screenshots, narrated video, GIF, captions and beginner handbook with the new name.
- Existing workspace data and model connections migrate on first launch. Custom assistant names are preserved. No model download is required.

## 0.6.0

- Adds Models & downloads: installed-model size and memory information, explicit Ollama/Hugging Face GGUF downloads with progress/cancel, exact-name removal confirmation, and model load/unload controls.
- Reuses existing Ollama services. New users can review, checksum-verify and install an app-managed official runtime, then start it without a system-wide service. External engines are never stopped by CyMalika.
- Saved connection switching is available in chat; profiles keep generation settings independently from appearance and assistant identity. API keys remain session-only.
- Settings → Appearance now offers a custom assistant name, rendered as plain text and included in identity instructions.
- The shared UI supports macOS, Windows and Linux; runtime/platform, model format, hardware and provider capabilities still apply. See the model library guide for setup and limitations.

## 0.5.9

- Coffee now plays a single glossy coffee-and-water swirl, splashes across the app, and says “Thanks man” before returning to chat. No sugar or milk imagery is used. The effect dismisses automatically after 5.5 seconds, does not intercept clicks or change keep-awake behavior, and respects reduced motion.
- The shared effect uses a bounded, disposable WebGL renderer with a CSS fallback on systems without WebGL.

## 0.5.8

- Adds secure password entry for inspected website/app password fields. The user approves and enters the value in a separate native window; the model receives only a field reference and filled/cancelled status. Passwords are not written to chat, disk, clipboard or model tool arguments. Filling does not click Sign in; the website/app can react to input.
- Secret entry is bound to a fresh target and cancelled on Stop/access revocation or target changes. Known plaintext values are redacted from subsequent observations. Screenshots are disabled for a secure-entry session to avoid exposing reflected values.
- Website permission requests are queued for explicit origin/permission review instead of being silently granted or denied. Supported requests depend on the platform; separate OS privacy/authentication may still need direct user approval.
- Exposes ordinary desktop permission buttons through a fresh-snapshot, reviewed action, with actual control labels and readback required. Permission checkbox state is exposed on native desktop backends.
- Touch ID, protected OS authentication/elevation and secure-desktop screens are not bypassed. Unsupported native password setters report a specific limitation.

## 0.5.7

- Replaces blanket handoff instructions for sensitive actions with explicit, specific user confirmation before using an available reviewed tool.
- Action cards can display the model's confirmation question, including the target and consequences. Approval applies to that action; Reject still prevents execution and retries.
- Computer access alone does not approve purchases, permissions, agreements, credential entry, CAPTCHA/security-warning interactions or permanent deletion. Password/secret values must stay out of chat and logs. Existing protected-field, operating-system, site and tool limits are reported accurately and are not removed by approval.
- Regression checks exercise the actual confirmation-card renderer with no real purchases, account changes, deletion or credential entry.

## 0.5.6

- macOS uses cooperative app activation and raises the target browser window before verifying focus; input is still refused if the correct app is not foreground.

- Computer tasks continue past app discovery and browser inspection instead of asking the user to open an ordinary target page.
- A new reviewed browser-navigation tool opens a website in a new tab of the chosen running browser, preserving its existing session and tabs. Mac navigation uses the native browser URL-opening API without address-bar typing. Windows/Linux navigation uses fresh accessibility snapshots between inputs. The model must inspect the resulting page.
- Combined website-and-report tasks check for navigation, observation, a successful file save, and a matching readback before accepting completion. Rejected actions stop recovery.
- Navigation guidance distinguishes CyMalika Browser's separate session from an existing Chrome/Safari login and keeps login, permission and production confirmations with the user.
- New-tab keyboard support is shared across macOS, Windows and Linux. Existing models and saved settings are preserved.

## 0.5.5

- Turning Coffee on now shows a brief, non-blocking sip animation over the current chat, then automatically disappears after one sip. Keep-awake remains on.
- Removed the separate Coffee screen, replay button and Back to work step. Colours stay in the sidebar. Reduced-motion users see a short static confirmation.
- Added regression and packaged-app checks for automatic dismissal, rapid off/on cycles and unchanged native keep-awake state.

## 0.5.4

- App colour now changes the whole workspace, dialogs, editor and sidebar, independently of Coffee being on or off. Light/dark/hacker modes still work.
- Coffee opens a full-window drinking animation with app colour controls. Back to work closes the animation while keeping Coffee on; Show drinking animation reopens it. On Mac, Coffee holds display, system idle and disk idle assertions, matching `caffeinate -dim`. Closing the lid and manual Sleep remain available.
- Enter sends a chat message. Shift+Enter inserts a line break, and Command/Ctrl+Enter still sends. IME composition does not send prematurely.
- Project Explorer groups folders and files, supports collapse/search and sidebar resizing, and opens files in a tabbed, syntax-coloured source viewer with line numbers. Manual draft edits remain separate until reviewed and saved.

## 0.5.3

- Fixed context fitting for large JSON-encoded source results, including the final evidence summary. Compaction now measures the serialized request and leaves saved history unchanged.
- Added Coffee in the sidebar: keep the computer and display awake while CyMalika is open, with an animated cup taking a sip. Normal sleep returns when switched off or when the app exits.
- Cycle six coffee colours, step back, or pick a swatch. The colour is remembered; Coffee starts off after an app restart. Reduced-motion preferences are respected.
- Uses macOS power assertions and Electron power blockers on Windows/Linux; it does not change system sleep settings or override lid closure or manual Sleep.

## 0.5.2

- Repeated identical discovery requests trigger compatibility recovery and are not executed indefinitely. Duplicate progress messages are hidden.
- Investigations finish with an evidence summary when they exhaust their steps or stop making progress. Questions cannot confirm readiness based only on filenames/search results.
- Search prioritizes source over documentation and accepts a path filter. File discovery accepts a filename substring.
- Added regression coverage for repeated searches, progress-only answers, source-prioritized search and scoped search.

## 0.5.1

- Large single-task conversations now compact older observations automatically instead of stopping with a context-budget error. The full saved chat is preserved.
- Context estimates reserve room for instructions, tools and the model reply; project indexes scale with the configured context.
- Compaction keeps tool calls paired with their results and tells the model to re-read partial evidence before editing.
- Validated with the existing local Ollama model discovering and fixing a disposable project, then running its tests; an oversized-read variant exercises compaction. This is a focused reliability check, not a claim of parity with hosted coding models.

- One Computer access switch enables session app discovery, internet browsing and user-folder file tools, with no per-app or per-origin setup.
- The same selected model can discover running/installed apps, request opening an app, browse/search websites, find text files, propose saves, and request commands in a chosen user directory.
- No selected coding project or manual file attachment is needed for computer tasks. Project scope remains separate.
- Turning access off cancels pending work, closes CyMalika Browser and revokes broad access. App quit and interface recovery reset it too.
- Proposed writes, commands, app launches, clicks and typing remain reviewable. Hidden credential stores, OS permissions and protected human-only actions retain their boundaries.
- The existing local model passed a real shared-loop test discovering notes and saving a correct summary in a disposable user folder.

The local Mac build is signed and notarized. This does not download or switch models. The public 0.4.0 release remains separate from this local candidate until new release assets are published.

---

# CyMalika 0.4.1 local candidate

- Chat-first layout with Activity closed by default and clearer mode hints.
- Direct Computer use setup: select an app, connect it, describe the task in chat.
- File, command and computer-action reviews appear in the conversation; command output stays with its review card.
- Smaller context-relevant tool menus, bounded retries for chat-only completion claims, and explicit failure when no action happened. Rejected actions are not retried.
- Clearer computer tool schemas and validation before showing approval requests.
- Interface recovery cancels pending work, disconnects advanced access, and preserves saved conversations and the selected model. Native Mac also provides View → Reload Interface and Stop Task.
- Hidden thinking envelopes and updated in-app guidance. Light, dark and Hacker themes remain available.

This candidate uses existing models. The local Mac build is signed and notarized. See VALIDATION.md for the checks and their limits; the public 0.4.0 downloads remain the previous release.

---

# CyMalika 0.4.0

Computer tools now extend beyond the native Mac app.

- Windows UI Automation and Linux AT-SPI can discover allowed apps, inspect controls, replace editable text and activate buttons.
- Windows and Linux X11 add reviewed pointer clicks, supported key combinations, scrolling and window capture.
- Single-use snapshots, process identities, password-field redaction, window ownership checks and cancellation protect app boundaries.
- Access includes an explicit **Select all listed apps** option for the session.
- Windows/Linux use Ctrl + Alt + Shift + F12 for global stop when the desktop allows it; the visible Stop button remains available.
- The beginner handbook and computer-use guide explain setup and platform differences.

## Signing status

**Mac:** Developer ID Application signed by N&RDRIVEWAYS&PATIOS LTD (CQC6547AK7), hardened runtime, trusted timestamp, Apple notarization and stapled tickets. The installed application passes Gatekeeper as Notarized Developer ID.

**Linux:** packages have GitHub build-provenance attestations, in addition to release SHA-256 checksums. This is supply-chain verification; Linux has no Apple notarization service.

**Windows:** the applications and installers are still unsigned by a trusted Windows publisher. A request for free open-source signing review has been sent to SignPath. The signed-build pipeline is prepared and refuses unsigned candidates when signing is required. An enrollment request is not an issued certificate.

## Desktop limits

Normal operating-system permissions apply. Windows protected/elevated windows and secure desktops are not bypassed. Linux X11 supports pointer/key/capture tools; Wayland currently supports exposed accessibility operations, with compositor-mediated pointer and capture sessions still outstanding. Choose allowed apps and review actions in CyMalika. No model weights are included or downloaded.

## 0.6.27 — Saved server connections

Added VPS/SSH profiles, connection tests, enable/disable controls and model tools for remote shell commands. Existing SSH aliases, agents and private-key paths are supported on macOS, Windows and Linux with OpenSSH installed. Full access executes remote commands directly; normal review includes the server and command. Host keys remain strictly checked. Model settings and existing chats are preserved. Password-only and interactive MFA SSH sessions are not supported.
## 0.6.43

- Pause the model after a prolonged repeated-action loop.
- Restore the active goal and preserved evidence in the recovery message.
- Stop continuous recovery from sending the same model more repeated turns.

