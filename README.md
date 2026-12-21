# Raman · Systems Engineering

[Open Raman](https://inference-systems-study.spwt.app/) to continue the 90-day distributed systems course. Bring Your Own Model (BYOM) is the project you build throughout the course. Each day has one completion mark and one entry in the [notebook](https://inference-systems-study.spwt.app/#notes).

## Where to start

- [Day 1](https://inference-systems-study.spwt.app/#day/1) sets up the local mock worker. [Course](https://inference-systems-study.spwt.app/#course) lists all 13 weeks and [Project](https://inference-systems-study.spwt.app/#project) describes the rollout controller.
- [Day 13](https://inference-systems-study.spwt.app/#day/13) establishes the direct vLLM baseline. [Day 39](https://inference-systems-study.spwt.app/#day/39) introduces NVIDIA Dynamo. Write the [Go operator](https://inference-systems-study.spwt.app/#day/43), [budget GPU memory](https://inference-systems-study.spwt.app/#day/52) and [deploy a pinned model](https://inference-systems-study.spwt.app/#day/56) in the same checkout.
- [Day 61](https://inference-systems-study.spwt.app/#day/61) tests rollback. [Week 12](https://inference-systems-study.spwt.app/#day/78) compares direct vLLM, Dynamo and the gateway, then measures recovery. Keep mock results separate from measurements on the RTX 4090.
- [Foundations](https://inference-systems-study.spwt.app/#plan) retains the original ten units and 50 tasks as optional background. Each unit links to a related course day.
- [First-token lab](https://inference-systems-study.spwt.app/#first-token) follows one request through a routing decision, a private SSH tunnel, a streaming client, a KV cache estimate, monitoring and a replay. You can run the simulations without a GPU.
- [vLLM internals](https://inference-systems-study.spwt.app/#internals) links four experiments to versioned source code and tests for scheduling, speculative decoding, cache management and multi-host routing.
- [Lab notebook](https://inference-systems-study.spwt.app/#labs) includes runnable checks for every lesson. The foundation exercises use the existing host runtime and CPU Kubernetes deployment. BYOM needs a separate GPU-enabled sandbox for live Kubernetes checks.

The terminal examples assume a Mac client and a private Ubuntu lab. Check the prerequisites in [Connect](https://inference-systems-study.spwt.app/#first-token/connect) before using them. Enter destinations only in your terminal. Keep notes free of credentials, private prompts, network details and raw logs.

## Run locally

From the repository root, start a static HTTP server with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open [the local preview](http://127.0.0.1:8000/). The browser fetches the course data over HTTP. The site needs no build step or package installation.

Run `node --test tests/study.test.js` with Node.js 20+, Python 3.9+ and Go 1.22+ to check course links, calculations and agreement between the browser replay and the downloadable Python model.

## Project files

- [site/](site/) contains the files deployed to Spawnpoint. Use this directory as the static site root.
- [site/data.js](site/data.js), [site/labs.js](site/labs.js), [site/studio.js](site/studio.js) and [site/studio.css](site/studio.css) run the recovered December 19 Raman course. Commit `7139a89` preserves the five original public files including the homepage. The later fleet extension was unavailable.
- [site/raman-plan.js](site/raman-plan.js) adds the daily readings, practical work and memory calculator to Raman. The earlier Systems Lab interface remains available in [site/foundations.html](site/foundations.html).
- [raman-starter/](raman-starter/) contains the reconstructed CPU exercises. Run `python3 -IB scripts/package_raman.py` after editing the fixtures or the shared stream probe. This rebuilds [site/tools/byom.zip](site/tools/byom.zip) and updates the checksum shown on Day 1. The Python and Go exercises begin with one and nine intentionally failing tests respectively.
- [site/library.json](site/library.json) holds the lessons, resources, experiments, interview checkpoints, setup guide, and story prompts.
- [site/workbench.json](site/workbench.json) holds the two guided paths and ten study units. [site/models.js](site/models.js) contains the deterministic calculations.
- [site/byom.js](site/byom.js) contains the serving exercises, references and command examples keyed by course day.
- [site/tools/](site/tools/) contains the loopback BYOM probe and report, routing simulator and first-token lab client. When changing `byom_probe.py`, update `byomProbeSHA` in `site/byom.js`. CI checks the digest, parses examples and exercises the probe with a fake local HTTP endpoint.
- [capstone/](capstone/) archives the previous project outside the published site. Old `#engine` and `#byom` bookmarks open the course.
- [original/index.html](original/index.html) preserves the single-page version from before the redesign.
- [Curriculum and interaction inventory](docs/curriculum-and-interactions.json) records the original content, controls, and storage keys.
- [Overview illustration](docs/overview-illustration.txt) documents the processor artwork and its generation prompt.

## Deployment

Before publishing, compare the live files with the deployed commit and preserve any changes made outside Git. Every push to `main` queues a [GitHub Actions deployment](https://github.com/mannanshukla/inference-systems-study/actions/workflows/deploy.yml). The workflow validates the site, verifies the existing Spawnpoint project ID, name, and URL, then uploads the committed contents of `site/`. It waits for the deployment to finish and checks the live homepage against the commit.

The GitHub `production` environment is restricted to `main`. To rotate its `SPAWNPOINT_TOKEN` secret, create a replacement in the [Spawnpoint console](https://app.getspawnpoint.com/console#tokens) and run the following command in this repository. Paste the token into the hidden prompt.

```sh
gh secret set SPAWNPOINT_TOKEN --env production
```

Run the workflow manually on `main` to verify the new token before revoking the old one.

## Saved progress

Raman retains its `byom-v1-<day>-note` and `byom-v1-<day>-done` entries. The browser stores mastery, checklists, interview ratings and notes in local storage for each origin. The live site and a local preview have separate progress. Keep existing lesson, question, setup, story, path and task indices stable. Each unit retains the five consecutive task indices and `sys-week-*` evidence key from the original [Time to First Token](https://github.com/patchy631/time-to-first-token) inspired schedule.

Numbered `#byom/…` bookmarks redirect to the matching day via `formerLabDays` in `site/data.js`. The notebook and Markdown export read earlier `sys-path-byom` checkmarks and `sys-unit-byom-*` evidence alongside that day. They leave the original keys and daily completion state unchanged. Progress on the previous project is never imported as BYOM work. The progress page shows archived `sys-path-engine` and `sys-unit-engine-*` entries only when present. The browser never connects to the workstation or reads lab results.
