# Systems Lab

A self-paced workspace for infrastructure, site reliability engineering and GPU inference. Each of the 16 lessons starts with a question, explains the mechanism and asks you to predict an experiment. The course also includes a 10-step RTX 4090 setup guide, 36 timed interview questions and 10 project-story prompts.

[Open the live study lab](https://inference-systems-study.spwt.app/)

## Where to start

- [BYOM study plan](https://inference-systems-study.spwt.app/#byom) is the main project. Ten labs across five suggested weeks take you from a vLLM baseline on one RTX 4090 to a Kubernetes operator for NVIDIA Dynamo. Implement admission, a streaming gateway, replacement and rollback. [Start with the access checks](https://inference-systems-study.spwt.app/#byom/1). The website provides a local workload client and a blank report. The operator, gateway and deployment are exercises for the learner.
- [Foundations](https://inference-systems-study.spwt.app/#plan) retains the original ten units and 50 tasks as optional background. Each unit links to a related BYOM lab.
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

Run `node --test tests/study.test.js` with Node.js 20+ and Python 3 to check course links, calculations and agreement between the browser replay and the downloadable Python model.

## Project files

- [site/](site/) contains the files deployed to Spawnpoint. Use this directory as the static site root.
- [site/library.json](site/library.json) holds the lessons, resources, experiments, interview checkpoints, setup guide, and story prompts.
- [site/workbench.json](site/workbench.json) holds the two guided paths and ten study units. [site/models.js](site/models.js) contains the deterministic calculations.
- [site/byom.js](site/byom.js) contains the five-week lab sequence, architecture links, commands and interactive memory estimate. [site/byom.css](site/byom.css) supplies the project-specific layout.
- [site/tools/](site/tools/) contains the loopback BYOM probe and report, routing simulator and first-token lab client. When changing `byom_probe.py`, update `byomProbeSHA` in `site/byom.js`. CI checks the digest, parses examples and exercises the probe with a fake local HTTP endpoint.
- [capstone/](capstone/) archives the previous project outside the published site. Old `#engine` bookmarks open the BYOM study plan.
- [original/index.html](original/index.html) preserves the single-page version from before the redesign.
- [Curriculum and interaction inventory](docs/curriculum-and-interactions.json) records the original content, controls, and storage keys.
- [Overview illustration](docs/overview-illustration.txt) documents the processor artwork and its generation prompt.

## Deployment

Every push to `main` queues a [GitHub Actions deployment](https://github.com/mannanshukla/inference-systems-study/actions/workflows/deploy.yml). The workflow validates the site, verifies the existing Spawnpoint project ID, name, and URL, then uploads the committed contents of `site/`. It waits for the deployment to finish and checks the live homepage against the commit.

The GitHub `production` environment is restricted to `main`. To rotate its `SPAWNPOINT_TOKEN` secret, create a replacement in the [Spawnpoint console](https://app.getspawnpoint.com/console#tokens) and run the following command in this repository. Paste the token into the hidden prompt.

```sh
gh secret set SPAWNPOINT_TOKEN --env production
```

Run the workflow manually on `main` to verify the new token before revoking the old one.

## Saved progress

The browser stores mastery, checklists, interview ratings and notes in local storage for each origin. The live site and a local preview have separate progress. Keep existing lesson, question, setup, story, path and task indices stable. Each unit retains the five consecutive task indices and `sys-week-*` evidence key from the original [Time to First Token](https://github.com/patchy631/time-to-first-token) inspired schedule.

BYOM uses `sys-path-byom` and `sys-unit-byom-*` for checkmarks and evidence. Progress on the previous project is never imported as BYOM work. The progress page shows archived `sys-path-engine` and `sys-unit-engine-*` entries only when present. The browser never connects to the workstation or reads lab results.
