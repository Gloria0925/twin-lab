# DWELL — Residential Agent Lab

A working, local 3D research sandbox for evidence-aware residential control. English-first interface with smaller Chinese annotations.

**Scientific boundary:** this is an uncalibrated simulation twin, not a validated digital twin of a real home. The default planner is a deterministic policy, not Thinking LoRA. Default behaviour records are synthetic. No real sensor, physical device or model weights are bundled.

## Run

```sh
cd "/Users/gloria/Desktop/PhD 汇报/twin-lab"
npm install
npm run dev
```

Open http://127.0.0.1:4173/. `npm run build` creates the standalone static frontend in `dist/`. `npm run preview` serves that build. Stop any existing server on port 4173 first. The original report website is unchanged.

## A two-minute walkthrough

1. Keep **A warmer evening** selected. Rotate/zoom the 3D apartment; click a room label. **Thermal** displays simulated temperatures; **Agent view** hides unavailable sensor values in the 3D view. Charts and counterfactuals remain explicitly researcher-side evaluations.
2. Click **Run agent**. Missing temperature produces an information request, not a fabricated measurement.
3. Click **Read simulated sensor**, then **Run agent** again. Observe the six stages, evidence sources, device constraints and matched-state 60-minute forecast.
4. Click **Approve & simulate**. Devices change and the environment advances 15 minutes. Air-conditioning consumes electricity and affects temperature. Rejecting a plan issues no new command.
5. Try **A quieter night** to see the washing-machine request blocked; **When a device fails** rejects offline AC; **An empty home?** asks about other occupants before switching off loads.
6. **Experiments → Run 54 episodes** calculates 6 scenarios × 3 local policies × 3 seeds. Results are simulation demonstrations, not publication results. Export includes initial/final states, observations, proposals, checks and trajectories.
7. **Research notes** explains seven primary papers and exactly what this implementation borrows. Read [RESEARCH.md](RESEARCH.md) for the proposed journal study, ablations and completion criteria.

## Resident data

**Behaviour memory** imports one household's CSV/JSON with `timestamp,household_id,device,on`. Supported device IDs are listed in the dialog. Naive timestamps are interpreted as Hong Kong time; explicit offsets are supported. The demonstration clock starts on 2026-10-08. Only records earlier than the simulated decision are retrieved, within ±3 hours of time of day. There is no embedding/RAG implementation: retrieval is a transparent temporal filter.

Imported rows stay in browser memory and disappear on refresh. They do not enter the fixed benchmark. No imported data is included in this repository. Session/benchmark exports are local downloads. With a connected model, observations and aggregate memory are sent to the endpoint you configure; the default local policies make no model requests.

## Connect actual Qwen/LoRA inference

Start your own OpenAI-compatible inference service containing the actual model, then run this in another terminal:

```sh
cd "/Users/gloria/Desktop/PhD 汇报/twin-lab"
LLM_BASE_URL=http://127.0.0.1:8000/v1 LLM_MODEL=your-qwen-lora npm run model-server
```

Optional `LLM_API_KEY` stays server-side. The adapter listens only on localhost:4174; Vite proxies `/api`. Select **Connected LLM** in the UI. A failed call produces an error, never a silent deterministic replacement. The response schema is in `src/model-schema.js`; actions still require local verification and approval. Checking adapter status checks configuration, not model availability. The static build needs a separately hosted API for remote deployment; no deployment was performed.

## Verification and structure

- `npm test`: simulation invariants, masking, constraints, history import, time rollover, model output validation and HTTP integration with a **mock** upstream. This does not test model intelligence.
- `node scripts/browser-qa.mjs`: browser workflow, boundary scenarios, import/export, experiment table, references and mobile overflow. This machine-specific QA script uses bundled Playwright and installed Chrome.
- `src/simulation.js`: deterministic multi-zone 1R1C environment; 1-minute integration.
- `src/agent.js`: local policies, memory filter, verifier, 60-minute counterfactual and paired benchmark.
- `src/Apartment.jsx`: Three.js visualization of that same environment state.
- `server/model-server.js`: optional inference adapter; `src/model-schema.js`: model I/O contract.

See [RESEARCH.md](RESEARCH.md) before interpreting any numerical outcome as evidence about buildings, residents or LLMs.
