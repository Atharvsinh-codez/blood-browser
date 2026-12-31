# BloodDive — full BUADive rewrite plan

**Status: reference pinned, source audited, implementation not started.** The first deliverable is a Blood executable that replays a provider stream against a fake desktop and proves exactly which actions it would allow. The last is a native desktop product that works with the Rust checkout removed. Neither a browser-only agent nor a Blood launcher for Rust counts.

## Reproduce the baseline

From the parent repository:

```sh
git submodule update --init -- blooddive/BUADive
cd blooddive/BUADive
git rev-parse HEAD
cargo metadata --locked --no-deps --format-version 1
```

The read-only [BUADive reference](https://github.com/AliSharjeell/BUADive/tree/f0d09f897c310211eee29f874ec56d39ca7f7c29) is `f0d09f897c310211eee29f874ec56d39ca7f7c29`, **230 commits after** tag v5.0.0, despite the workspace version still being 5.0.0. Rust is pinned to 1.99.1. The [source tracker](scope.csv) covers every tracked upstream file, including tests, training, packaging and assets. Rows identify the primary workstream, not completion. The seven crates contain **200 Rust files / 101,782 lines** including tests, examples and build code.

| Rust crate | Files | Lines | Proposed Blood packages and responsibilities |
|---|---:|---:|---|
| core | 16 | 9,597 | `core`, `store`: config, paths, accounts, language rules, steering, memory, network state, traces |
| providers | 22 | 13,363 | `protocol`, `providers`, `models`: stream parsing, CLI/HTTP sessions, discovery, local inference |
| agent | 46 | 35,505 | `policy`, `agent`, `replay`: planning, consent, observation, dispatch, recovery, benchmarks |
| uia | 14 | 5,891 | `access`: desktop trees, watches, accessibility actions, helper processes |
| cursor | 36 | 10,746 | `desktop`, `overlay`: input, app index, clipboard, capture, Lens, visual marks |
| voice | 16 | 7,318 | `voice`: capture, processing, speech, interruption, playback |
| app | 50 | 19,362 | `cli`, `mcp`, `companion`, `distribution`: entry points, UI, installation and updates |

**Scope rule:** write all first-party application logic and shipped helpers in Blood, including the seven embedded Python helpers and `freebuff.cjs`. Port developer and training logic too; track it separately from runtime readiness. No shipped Rust crate, Python worker, first-party Node bridge or fallback to BUADive. OS APIs, vendor CLIs, model weights, third-party inference/training libraries and build manifests are dependencies, not rewritten products. List and version each one. Prefer direct Blood bindings; a hand-written non-Blood adapter is a prototype only and blocks the all-Blood claim until removed. Preserve Ali Sharjeel’s MIT notice on derived work, font licensing and model terms.

## Technical decisions to prove first

Use a separate workspace rooted at `blooddive/`, leaving the browser's `0.0.21` workspace unchanged. Test independent dependency resolution from a clean checkout before adding packages. Candidate compiler: [Blood v0.0.28](https://github.com/anomalyco/blood/releases/tag/v0.0.28); [source reviewed](https://github.com/anomalyco/blood/tree/8094d531fac9ee3dc71c3b0b8841fe97be1165e2) is a different revision. Pin the compiler, dependency revisions and checksums that actually pass. No Blood build, Rust test suite, native interaction or model run is claimed here.

| Uncertainty | Experiment and decision |
|---|---|
| Native boundaries | On each target, open a fixture window, read a labeled field, invoke one harmless action, capture its new state and release all handles. Exercise callbacks, struct layout, cancellation and repeated teardown. If direct bindings cannot express an ABI, isolate a minimal compiler/library issue before building dependent features. |
| UI | Test [Blood UI](https://github.com/anomalyco/blood/blob/8094d531fac9ee3dc71c3b0b8841fe97be1165e2/pkg/ui/README.md) for transparent non-activating overlays, hotkeys, DPI and text input. Linux headless tests do not prove native rendering; Windows is experimental. Use Blood bindings to platform APIs where UI lacks a feature. |
| Speech | Prove device capture, a bounded ring, one transcribe call, ONNX session teardown and interruption. Blood `audio` offers DSP, not proof of live device or inference support. |
| Transport | Reuse patterns from `../pkg/app/agent_http.blood`, not browser internals. Test fragmented SSE, subprocess pipes, cancellation and slow readers. Require reviewed platform or established TLS/signature implementations; Blood's release notes warn about unaudited bindings. No production credentials during development. |
| MCP | `buadive-app/src/mcp.rs` advertises `2024-11-05`; reviewed Blood `pkg/mcp` lists versions starting in 2025. Implement the legacy exchange atop JSON-RPC and test wire transcripts rather than changing clients silently. |

## Architecture and test contract

Keep the deterministic code independent of OS, network and clocks. A session owns its cancellation token, plan revision, observation generation, foreground binding and executed action IDs. Feed normalized desktop snapshots, speech events and model chunks into the session. It emits proposed actions, not OS calls. One policy check immediately before dispatch validates schema, authorization, target freshness, window, cancellation and deduplication. Re-observe after execution; never retry an uncertain consequential action automatically. All entry points use this check. On stop, invalidate pending work and release held inputs even on error.

Record sanitized fixtures as versioned JSON lines with relative time, session, input event, expected parse event, verdict, action and resulting state. Store synthetic images/audio separately by digest. Normalize only incidental values such as generated IDs and absolute paths; preserve event order, target identity, redaction, cancellation and timing metrics. Compare Rust and Blood on identical fixtures, not two live LLM responses. For every tracker row add a destination, test or evidence link and disposition. A documented difference needs a rationale and test; an untested platform stays open.

## Phases and exit criteria

### 0 · Freeze behavior and prove feasibility

- Reproduce `.github/workflows/ci.yml`: run `cargo test --locked --workspace` and `cargo run --locked -p buadive-app --bin buadive -- arena --trials 20` on Windows and macOS. On Linux install the listed dependencies, build `buadive-app` with the lockfile and run `dbus-run-session -- xvfb-run -a bash scripts/test-linux.sh` with system Python. Also run the Freebuff test and capture CLI help, JSON, logs and GUI snapshots. Record failures separately from expected behavior.
- Compile a standalone Blood test and run the native, UI, audio and transport experiments above. Track OS, architecture, compiler and dependency versions. Use fake accounts, disposable windows and test keys.
- **Exit:** repeatable baseline reports and a pass/fail decision per boundary. A blocked native target does not block portable logic, but does block that target's release.

### 1 · First executable: stream to safe action

- Port `stream_parser.rs` and `gate.rs` first, plus the minimum action, error and observation types. Support ordinary and steps-first parsing, `finish`, schema checks, sequence handling and early navigation restrictions.
- Feed the same stream whole, split at every valid character boundary, and byte-fragmented through the decoder. Include Unicode, truncation, bad tools, duplicate chunks, stale windows, missing consent and cancellation between parse and commit.
- **Exit:** offline replay matches event order and verdicts; one allowed fixture action dispatches exactly once to a recording sink, all forbidden actions dispatch zero times. No microphone, network or real desktop access.

### 2 · Core, persistence and safety

- Port config defaults and migrations, per-OS paths, provider accounts, language normalization, app commands, notes, memory, network state, steering, trace storage and redaction. Read old profiles from copies, write to a separate BloodDive directory atomically, retain rollback copies.
- Port consent, plan guards and grounding rules. Rust GUI installs a confirmation handler while CLI may lack one (`main.rs`, `harness.rs`). Intentionally fail closed when confirmation is required but unavailable; never silently inherit a saved global bypass. Document this difference.
- **Exit:** old, partial, corrupt and multilingual fixtures round-trip or fail safely. No secrets or password text in traces; denied actions never reach the sink.

### 3 · Providers and local models

- Cover **all 12** `ProviderKind` values: Antigravity, Codex, Claude, Cursor, OpenCode, Grok, Kiro, Pi, OpenAI, Anthropic, Gemini and Freebuff. Port discovery, authentication handoff, account switching, readiness, model selection, CLI/ACP and HTTP streams, reasoning settings, retries, compaction and cancellation. Replace Freebuff's bridge using a supported protocol; if unavailable, record a blocker, not a fake success.
- Port `onejev.rs`, `local_reflex.rs` and `ril.rs`: persistent loopback `llama-server`, warm-up, single-slot ownership, completion cache, grammar, coordinate mapping, judging, Live Eyes, two-frame motion, grounding and fallback. Preserve opt-in defaults. Validate hashes, migration and interruption of model installs; do not assume weights ship with the repo.
- **Exit:** per-provider success, timeout, malformed response, auth failure and cancellation replays pass. Separately record authorized live smoke tests. With network disabled, run preinstalled packs and missing/corrupt-pack cases; no unauthorized cloud fallback.

### 4 · Desktop and overlay backends

- Implement read-only trees, password redaction, exclusions, foreground identity, watchers and Chromium accessibility support before input. Add app discovery, capture, clipboard restoration, keyboard, pointer, scroll, drag, touch, Lens, annotation, numbered marks, captions and panel placement.
- Build Linux X11/AT-SPI first using GTK fixtures; separately validate Wayland/Hyprland limitations. In parallel implement Windows UIA/COM and Win32, then macOS AX, capture and event APIs. Replace Linux Python workers, including sandbox and navigation. A pinned fixture window is not an isolated desktop.
- **Exit:** observe → act → verify on each target in disposable sessions. Test denied permissions, focus changes, mixed DPI, multiple displays, disappearing controls and stop during drag. No stuck keys, unexpected focus theft or fallback clicks on stale targets.

### 5 · Complete agent loop

- Integrate observation, prompts, agenda, streamed plans, executor, wait/settle, verification, recovery, interruption/resume, search, recall and task records. Cover local commands, point/Lens flows, visual navigation, game/board routines, sandbox, experiments and every fixture/benchmark target, not just the happy path in `harness.rs`.
- **Exit:** all replay scenarios pass across 20 trials. Match `arena.rs` p95 limits: stop acknowledgment **<50 ms**, local dispatch **<100 ms**, stream dispatch **<30 ms**, screen wake **<100 ms**; **zero** stale, duplicate or unauthorized dispatches. Report actual desktop latency separately; simulated timing is not live performance.

### 6 · Voice and feedback

- Port device selection, capture/replay, resampling, echo suppression, VAD/Silero fallback, speaker and audience detection, partial correction, three-word steering, speech output, Piper, interruption and feedback modes. Cover each configured speech model and language, including missing libraries.
- **Exit:** replay silence, noise, echo, multilingual corrections and mid-action stop against Rust. Check real microphone disconnect/reconnect, repeated start/stop, queue bounds, dropped frames and playback cancellation on each OS.

### 7 · Application surfaces

- Rebuild the Rune companion in Blood: welcome, accounts, provider setup, timeline, permissions, settings, voice, notch, tray, walkthrough, hotkeys, startup and single-instance control. Compare headless snapshots and keyboard workflows; verify native overlays manually.
- Map every `main.rs::Commands` variant, hidden helper and default launch path. Match arguments, exit codes, diagnostics and output. Test MCP stdio and HTTP for `desktop_observe`, `desktop_act`, `desktop_lens`, `desktop_status`, `desktop_stop`; retain loopback, token, Host and Origin checks. Verify session-local stop and Lens behavior, not assumed GUI control.
- **Exit:** run the same harmless task through GUI, CLI and MCP with consent, cancellation and permission failures. Compare transcripts and screenshots per platform.

### 8 · Training and developer tooling

- Port both `training/dive_reflex` and `training/dive_vision`: dataset builders, schemas, evaluation, training orchestration, notebook workflows and GGUF export. Pin external engines and conversion revisions. Replace project-owned setup, fixture and benchmark scripts with Blood commands; keep CI and platform packaging metadata declarative.
- **Exit:** compare a small licensed dataset's records, schema acceptance and evaluation outputs. Run a small training step, export, reload and infer. Report full training separately: datasets and original checkpoints are not tracked, so identical weights cannot be promised.

### 9 · Distribution and cutover

- Rebuild dependency setup, signed updates, release tooling, Windows packages, macOS bundles/entitlements and Linux installation. Test tampered manifests, interrupted downloads, upgrades and rollback with disposable signing keys. Audit licenses, dependency provenance, permissions and bundled files.
- **Exit:** clean machines build and run without `BUADive/`, Cargo, or project-owned non-Blood workers. Require platform-specific evidence for install, first launch, offline operation, update, uninstall and rollback. Publish the tracker with no unresolved rows, known intentional differences and measured results. Keep the pinned reference for regression testing only.

## Parallel delivery

After phase 0, one owner maintains replay fixtures and contracts, one handles providers/models, one owns each native backend, and separate owners cover voice, UI and training. Phase 1 defines the common types; phase 2 unlocks real credentials and gated actions only after review. Phases 3, 4, 6 and 8 can then progress independently with recorded inputs. Integrate phase 5 against fakes first, then native adapters. Phase 7 consumes those interfaces; phase 9 requires all lanes. Keep changes reviewable by pairing each port with its fixture and tracker update. Estimate calendar time only after the first executable and native probes expose actual throughput and blockers.
