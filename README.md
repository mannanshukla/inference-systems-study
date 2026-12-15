# Systems Lab

A self-paced workspace for infrastructure, site reliability engineering, and GPU inference. The course includes 16 lessons with hands-on experiments, a 10-step RTX 4090 setup guide, 25 timed interview questions, and 10 project-story prompts.

[Open the live study lab](https://inference-systems-study.spwt.app/)

## Run locally

From the repository root, start a static HTTP server with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory site
```

Open [the local preview](http://127.0.0.1:8000/). The browser fetches the course data over HTTP. The site needs no build step or package installation.

## Project files

- [site/](site/) contains the files deployed to Spawnpoint. Use this directory as the static site root.
- [site/library.json](site/library.json) holds the lessons, resources, experiments, interview checkpoints, setup guide, and story prompts.
- [original/index.html](original/index.html) preserves the single-page version from before the redesign.
- [Curriculum and interaction inventory](docs/curriculum-and-interactions.json) records the original content, controls, and storage keys.
- [Overview illustration](docs/overview-illustration.txt) documents the processor artwork and its generation prompt.

## Saved progress

The browser stores mastery, checklists, interview ratings, and notes in local storage for each origin. The live site and a local preview have separate progress. Keep existing lesson, question, setup, and story indices stable when editing the course so saved entries continue to match their prompts.
