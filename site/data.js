// Day numbers are permanent. The last week has six sessions.
const weeks = [
  {
    title: "Model API and Linux",
    project: "Ship a local model worker",
    idea: "Your first version of Bring Your Own Model (BYOM) runs a mock worker on CPU. Its replies let you test the HTTP contract before you serve a pinned model with vLLM. Later, your Go operator will manage an NVIDIA Dynamo deployment on Raman’s RTX 4090.",
    deliver: "A tested chat endpoint, a process diagram and a recorded request to each revision.",
    days: [
      ["Serve your first model request", "Start a mock model server on Raman. Fix the failing empty-message test in worker.py. Send a real HTTP request and verify the response identifies v1."],
      ["Pin the model contract", "Document the lab alias, model revision, input limit and status codes. Reject missing messages, non-list values and unsupported streaming. Add three regression tests."],
      ["Trace the listening socket", "Find the PID bound to 19101. Match it to the Python command and socket descriptor in /proc. Compare resident and virtual memory."],
      ["Switch revisions manually", "Stop only your mock with Ctrl+C. Start v2 on the same port. Send the exact same request again. Write down what clients can observe while the port is unbound."],
      ["Separate readiness from liveness", "Start broken. Compare /v1/models, /ready and chat. Add /live that reports 200 while the process can handle HTTP even if the model is unready."],
      ["Measure your baseline", "Restore v1. Run 30 serial requests. Use Python to count statuses and find the median successful latency. Keep failures in the denominator for availability."],
      ["Tag the first release", "Recreate the worker from your tracked files in a fresh directory. Record setup and one successful and one invalid request in README.md."]
    ],
    refs: [
      ["OSTEP · Processes", "https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-intro.pdf"],
      ["OSTEP · Virtual memory", "https://pages.cs.wisc.edu/~remzi/OSTEP/vm-intro.pdf"]
    ],
  },
  {
    title: "Networking and vLLM",
    project: "Measure the path to the GPU",
    idea: "A connection, a response header and the first generated text arrive at different times. Follow one request through each boundary, then save a baseline for the Dynamo experiment.",
    deliver: "A pinned model profile and a baseline with the request shape, timing definition and limitations. Label any mock runs.",
    days: [
      ["Trace the request path", "Draw laptop → SSH → Raman loopback → worker. Compare localhost resolution with numeric IPv4. Record where DNS, TLS and TCP are used or absent."],
      ["Add a latency budget", "Launch v1 with a 500 ms delay. Compare connection, first byte and full response timings. Set a client timeout of 100 ms and check the worker logs."],
      ["Check GPU access on Raman", "Inventory the RTX 4090, free VRAM, current services and Kubernetes access. Set up the measurement client in your Day 1 checkout."],
      ["Probe vLLM and pin Qwen", "Check which model the existing endpoint serves. If it advertises lab and can take a request, capture one short stream. Pin Qwen2.5 0.5B to an immutable Hugging Face revision."],
      ["Validate the response contract", "Write a client adapter for non-streaming replies. Test missing choices and unknown revisions. Then identify what proves a streamed reply finished."],
      ["Record a direct vLLM baseline", "Run the pinned profile with one client and then four. Capture attempts, latency and token counts. If the GPU is busy, use a delayed mock and document what is still unmeasured."],
      ["Write the serving contract", "Specify how the gateway maps lab to a verified model. Document timeouts, stream termination and which request proves a revision is serving."]
    ],
    refs: [
      ["Beej · Network programming, §§2–5", "https://beej.us/guide/bgnet/html/split/"],
      ["NVIDIA · GPU Operator", "https://docs.nvidia.com/datacenter/cloud-native/gpu-operator/latest/"],
      ["Baseten · Inference Engineering", "https://www.baseten.co/inference-engineering/book/"]
    ],
  },
  {
    title: "Go and concurrency",
    project: "Put a gateway in front of the worker",
    idea: "A reverse proxy owns the client connection while forwarding work. The gateway is where you can bound concurrency and stop admitting traffic during a rollout.",
    deliver: "A Go gateway on 19100 with deadlines, cancellation, in-flight counts and a drain switch.",
    days: [
      ["Create the Go module", "Create gateway/ and a Go module. Bind an HTTP server to loopback port 19100 with GET /live. Write a test with httptest before running the server."],
      ["Forward chat and discovery", "Use Go’s reverse proxy to route chat and model discovery to your fixed mock upstream. Preserve streaming flushes and errors. Reject client-selected backend URLs."],
      ["Propagate cancellation", "Give outbound calls a deadline. Map deadline exceeded to a JSON 504. Verify a canceled incoming request cancels an httptest upstream waiting on its context."],
      ["Bound active requests", "Use a buffered channel to cap active requests at four. Distinguish saturation from an unavailable revision. Release each permit on every exit path."],
      ["Drain requests by generation", "Protect the draining flag and in-flight count under one lock. Tie each drain to a deployment generation and reject new work with 503."],
      ["Route across test workers", "Run two CPU fixtures on different ports with the same revision. Compare round robin with least in-flight routing under unequal delays. Keep single-slot mode as the default."],
      ["Test overload and cancellation", "Use a slow fake upstream to race cancellation against a drain. Check deadlines, overload and disconnects with the race detector."]
    ],
    refs: [
      ["A Tour of Go · Concurrency", "https://go.dev/tour/concurrency/1"],
      ["Go · ReverseProxy", "https://pkg.go.dev/net/http/httputil"],
      ["Go · Race detector", "https://go.dev/doc/articles/race_detector"],
      ["Go · Context", "https://go.dev/blog/context"]
    ],
  },
  {
    title: "Rollout state machine",
    project: "Make deployment decisions in Go",
    idea: "A planner receives a snapshot and chooses one action. Keeping I/O out of Plan makes failures reproducible without a cluster.",
    deliver: "All 12 supplied tests pass, plus tests for conflicting signals, failed recovery and duplicate observations.",
    days: [
      ["Read the failing tests", "Run the Go planner suite. Group cases by admission, replacement, readiness and recovery. Draw the actions needed to go from v1 to v2."],
      ["Reject unsafe changes", "Implement approval, telemetry freshness and capacity checks for a proposed replacement. Preserve a healthy running revision when a candidate is refused."],
      ["Drain before stopping", "Add drain and stop transitions. Assume Drained means admission is closed and active work is zero. Test repeated observations and no simultaneous worker creation."],
      ["Wait for readiness", "Handle the empty slot, startup and verified candidate. Set last-good only after an inference check proves the candidate revision."],
      ["Restore the previous revision", "Implement reject-and-stop, start-last-good and hold for a rejected target. Give a failed rollback its own terminal state. Do not retry indefinitely."],
      ["Test contradictory observations", "Add cases for stale telemetry, simultaneous Ready and Failed, no last-good on first boot and recovery failure. State precedence in comments."],
      ["Replay a rollout", "Build a tiny Go driver that feeds successive snapshots through Plan. Print actions for a healthy switch and a bad switch. Compare with the project simulator."]
    ],
    refs: [
      ["MIT 6.5840 · Distributed systems", "https://pdos.csail.mit.edu/6.824/"],
      ["Learn Go with Tests", "https://quii.gitbook.io/learn-go-with-tests"],
      ["Kubernetes · Controllers", "https://kubernetes.io/docs/concepts/architecture/controller/"]
    ],
  },
  {
    title: "Durable desired state",
    project: "Survive retries and lost responses",
    idea: "A rollout request can commit before its caller times out. Saving the request identity makes retries safe. Later the Kubernetes API will replace this prototype store.",
    deliver: "A local SQLite prototype that deduplicates submissions and prevents a stale completion from overwriting a newer generation.",
    days: [
      ["Give a deployment a stable identity", "Define the slot, model ID, pinned revision, serving limits, request key and monotonic generation. Decide which fields determine whether two requests are equivalent."],
      ["Persist a request", "Use Python sqlite3 with a unique key and parameterized statements. Return the original generation for identical retries. Reject a key reused for a different revision."],
      ["Lose an acknowledgment", "Simulate an exception after commit. Reopen the database with a fresh connection and retry the same command."],
      ["Reject stale completion", "Implement conditional status updates requiring the expected generation. Submit v2 before the late v1 result arrives."],
      ["Handle concurrent writers", "Submit the same key from two independent connections. Exercise unique constraint handling and a bounded timeout. Avoid unbounded retry loops."],
      ["Persist the last healthy profile", "Store the verified profile and a failed target digest in SQLite. Crash after recording a failed candidate, then restart and reject a duplicate request for that target."],
      ["Map the design to Kubernetes", "Map requested revision to spec, observed generation and recovery state to status. Document which storage responsibilities move to the API server. Retire SQLite as a source of truth for the cluster version."]
    ],
    refs: [
      ["DDIA · Designing Data-Intensive Applications", "https://dataintensive.net/"],
      ["Google SRE · Managing critical state", "https://sre.google/sre-book/managing-critical-state/"],
      ["Google SRE · Cascading failures", "https://sre.google/sre-book/addressing-cascading-failures/"]
    ],
  },
  {
    title: "Kubernetes and NVIDIA Dynamo",
    project: "Serve one model through Dynamo",
    idea: "First follow the mock through a Pod and Service in kind. On a separate GPU sandbox, NVIDIA’s operator turns a DynamoGraphDeployment (DGD) into a frontend and a vLLM worker. Compare their request paths.",
    deliver: "A working CPU Service and a versioned one-worker graph. Capture a real stream if the hardware is ready, or keep an explicitly untested graph fixture.",
    days: [
      ["Package the CPU worker", "Build the non-root mock image for kind. Compare the local runtime with what a dedicated GPU cluster needs to expose Raman’s card."],
      ["Separate the two cluster contexts", "Create the kind-byom cluster, load your mock image and create its namespace. Verify the dedicated GPU sandbox separately before using it."],
      ["Verify GPU scheduling", "Deploy a single CPU replica in kind. In an available GPU sandbox, prove a short Job can reserve one device, execute a CUDA operation and release it."],
      ["Install the NVIDIA Dynamo operator", "Expose the mock through a Service. Select a compatible Dynamo platform and vLLM runtime for the GPU sandbox. Inspect the operator’s API and watch scope."],
      ["Describe a single-GPU graph", "Write dgd.yaml for one Dynamo frontend and one aggregated vLLM worker. Match Day 13’s pinned model and serving limits. Trace the Service path to the worker."],
      ["Stream through Dynamo", "Check how readiness changes the mock Service’s endpoints. With the GPU available, apply your graph, forward its frontend on loopback and send the same request used for the baseline."],
      ["Identify who replaces the worker", "Observe a disposable mock Pod being replaced. Distinguish the roles of the Deployment, Dynamo operator and your future controller. Save the graph fixture and release the GPU."]
    ],
    refs: [
      ["Kubernetes · Architecture", "https://kubernetes.io/docs/concepts/architecture/"],
      ["Kubernetes · Services", "https://kubernetes.io/docs/concepts/services-networking/service/"],
      ["kind · Local cluster quick start", "https://kind.sigs.k8s.io/docs/user/quick-start/"],
      ["Docker · Multi-stage builds", "https://docs.docker.com/build/building/multi-stage/"],
      ["Kubernetes · Deployments", "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/"]
    ],
  },
  {
    title: "Go operator and Dynamo graphs",
    project: "Reconcile a ModelDeployment",
    idea: "Your controller resolves an approved profile and owns one child. In kind the child is a mock Pod. In GPU mode it is a DynamoGraphDeployment. Keep the two controllers from writing the same workloads.",
    deliver: "A Go reconciler tested against duplicate events, conflicting status updates and restarts. Keep hardware deployment behind the memory checks in Week 8.",
    days: [
      ["Scaffold the BYOM operator", "Create a namespaced ModelDeployment API in ~/byom/operator with Kubebuilder. Identify the spec, status subresource, controller and RBAC markers."],
      ["Define a pinned ModelDeployment", "Add modelID, revision, maxModelLen and maxSequences. Define observedGeneration, runningRevision, lastGoodRevision, rejectedRevision and conditions. Validate sample requests."],
      ["Resolve the approved profile", "Read the parent and child, check slot ownership and translate observed state into your Day 22 planner. Handle a deleted parent, a missing child and stale status."],
      ["Render the Dynamo graph in Go", "Create a single owned mock Pod in kind. Turn Day 40’s DGD fixture into a deterministic Go renderer and check its owner and worker settings without deploying it."],
      ["Watch the right child", "Retire the lab Deployment in kind, then apply the demo resource. Route its Service to the owned mock Pod and add the corresponding DGD watch for GPU mode."],
      ["Guard the readiness update", "Reconcile observations against the expected UID, revision and generation. Discard stale success and patch only changed status fields."],
      ["Prove reconciliation is repeatable", "Delete your mock child and observe its replacement. Restart the manager with a healthy child. In envtest, replay a duplicate DGD create and a stale status event."]
    ],
    refs: [
      ["Kubebuilder · Controller implementation", "https://book.kubebuilder.io/cronjob-tutorial/controller-implementation"],
      ["Kubebuilder · Quick start", "https://book.kubebuilder.io/quick-start"],
      ["Kubernetes · Controllers", "https://kubernetes.io/docs/concepts/architecture/controller/"]
    ],
  },
  {
    title: "GPU admission and scheduling",
    project: "Admit the first operator-managed model",
    idea: "Kubernetes counts GPU devices. Your Go admission check estimates whether the selected model, KV cache and runtime fit. Test the policy before you let the reconciler deploy the graph.",
    deliver: "An admission test suite and a trace of the first controller-managed graph. Distinguish a real GPU stream from simulated status.",
    days: [
      ["Define a capacity snapshot", "Add total MiB, unrelated use, reserve, timestamp and revision estimate to the planner adapter. Treat a missing field as unknown."],
      ["Read telemetry", "Collect five read-only nvidia-smi samples. Compare total, used and free memory. If process attribution is uncertain, mark it unknown. Use synthetic numbers for deterministic tests."],
      ["Budget weights and KV cache", "Read the pinned Qwen configuration. Derive bytes per token, round each sequence to cache blocks and compare memory at different concurrency limits."],
      ["Enforce the VRAM budget", "Add a pure Go admission function. Combine model weights, the KV requirement, runtime overhead and reserve. Reject an unsafe target before you drain the serving revision."],
      ["Handle stale observations", "Simulate a delayed sample and a missing GPU. Wait with a bounded requeue and write an explanatory condition. Refresh the sample and verify progress."],
      ["Gate the Dynamo deployment", "Validate your rendered graph against the installed DGD API. Test exact fit, overflow, stale telemetry and competing requests. Install your CRD only in the verified sandbox."],
      ["Let the operator deploy Qwen", "Deploy your controller in the GPU sandbox. Apply demo, verify a real response through the resulting frontend and restart the controller. Without GPU access, replay the lifecycle with simulated DGD status."]
    ],
    refs: [
      ["NVIDIA · GPU Operator", "https://docs.nvidia.com/datacenter/cloud-native/gpu-operator/latest/"],
      ["NVIDIA · nvidia-smi", "https://docs.nvidia.com/deploy/nvidia-smi/index.html"],
      ["Kubernetes · Scheduling", "https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/"],
      ["Baseten · Inference Engineering", "https://www.baseten.co/inference-engineering/book/"]
    ],
  },
  {
    title: "Gateway, drain and rollback",
    project: "Recover a failed Dynamo rollout",
    idea: "Keep the gateway running while you change a graph. One GPU means the old worker must release the card before the new one can start. Measure how long clients wait for a working revision.",
    deliver: "Three traces covering a successful switch, an admission rejection and recovery from a failed update. Record which ran on hardware.",
    days: [
      ["Route the gateway to Dynamo", "Keep the public alias lab. In GPU mode, route it to the verified Dynamo frontend. In kind, use a supervised forward to the mock. Exercise concurrency limits at the same client address."],
      ["Acknowledge a drain", "Expose a private drain, status and resume interface keyed by generation. Wait for zero in-flight work or an explicit deadline. Keep the maintenance response reachable during the swap."],
      ["Release the single GPU slot", "Record intent before disruption. Drain the gateway, delete the owned child with a UID precondition and wait for confirmed worker exit. Recheck capacity before starting the candidate."],
      ["Verify the candidate revision", "Probe discovery and make a short completion through the new frontend. Confirm the expected revision and child identity before promoting it and reopening traffic."],
      ["Roll back a failed model swap", "Give an admitted candidate a failing readiness probe in the isolated sandbox, or use the broken mock. Persist the failure, release the candidate and restore the last healthy profile."],
      ["Stop a rollback loop", "Retry reconciliation after a restore. Block the same failed target until the profile changes or an explicit retry is requested. Inject a failed restoration and bound further attempts."],
      ["Measure the interruption", "Send probes through the stable gateway during a healthy change, a rejected request and a failed startup. Separate the client-visible interruption from the controller’s recovery time."]
    ],
    refs: [
      ["Kubebuilder · Controller implementation", "https://book.kubebuilder.io/cronjob-tutorial/controller-implementation"],
      ["Kubernetes · Probes", "https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/"],
      ["Google SRE · Cascading failures", "https://sre.google/sre-book/addressing-cascading-failures/"]
    ],
  },
  {
    title: "Observability and isolation",
    project: "Trace requests across the serving stack",
    idea: "Client outcomes show impact. Controller events explain decisions. Match gateway, Dynamo and vLLM measurements to find which phase consumed the time.",
    deliver: "A dashboard or metrics report, a tested access policy and one incident runbook.",
    days: [
      ["Define good service", "Write an objective for a correct revision within your measured latency budget. Count rejected and timed-out requests. State how planned maintenance is treated."],
      ["Instrument the serving path", "Expose bounded Prometheus counters and latency histograms. Compare gateway pressure with Dynamo and vLLM metrics. Add GPU memory to a Grafana view when available."],
      ["Trace a graph replacement", "Correlate the parent generation, DGD and Pod UIDs with gateway outcomes. Separate admission, drain, image pull, model load and readiness."],
      ["Limit controller permissions", "Review the controller’s service account in each namespace. Check that the GPU adapter can manage its DGD while NVIDIA’s operator manages the underlying workloads."],
      ["Test isolation", "Design a default-deny policy and allow only intended probes and clients. Identify whether your kind CNI enforces policy before claiming isolation. Document how port-forward differs."],
      ["Plan storage and recovery", "Compare baking mock data into the image with a read-only model cache on a persistent volume. Trace a missing-volume failure and document recovery."],
      ["Diagnose a failed request", "Induce one failure in the isolated lab. Use endpoint health, logs and metrics to distinguish a lost tunnel, a missing worker and a model failing readiness. Restore known-good state."]
    ],
    refs: [
      ["Google SRE · Service objectives", "https://sre.google/sre-book/service-level-objectives/"],
      ["Google SRE · Four golden signals", "https://sre.google/sre-book/monitoring-distributed-systems/"],
      ["Prometheus · Histograms", "https://prometheus.io/docs/practices/histograms/"],
      ["Kubernetes · RBAC", "https://kubernetes.io/docs/reference/access-authn-authz/rbac/"],
      ["Kubernetes · Network policies", "https://kubernetes.io/docs/concepts/services-networking/network-policies/"],
      ["Kubernetes · Persistent volumes", "https://kubernetes.io/docs/concepts/storage/persistent-volumes/"]
    ],
  },
  {
    title: "Distributed failure modes",
    project: "Prove the controller can restart",
    idea: "Consensus protects recorded state. It cannot make an external action execute exactly once. Exercise the gap between issuing an action and recording the result.",
    deliver: "A repeatable restart matrix demonstrating safe behavior after stale, duplicate and conflicting observations.",
    days: [
      ["Trace stale state", "Run the three-replica exercise. Write AB and read C, then BC. Relate a stale read to an operator about to act on an old generation."],
      ["Study a lost leader", "Read Raft sections 5.1–5.4. Draw an isolated leader and a connected majority. Explain why your local kind cluster cannot prove control-plane high availability."],
      ["Inject an update conflict", "Race an update to the demo object against a status patch. Retry only after re-reading state. Bound retries and add jitter."],
      ["Restart after drain", "Stop only your local manager after drain acknowledgment. Restart and reconstruct progress from durable status and gateway state."],
      ["Restart after deletion", "Interrupt reconciliation after removing the old worker. Verify a new manager rechecks ownership, slot availability and desired generation before creating a Pod."],
      ["Restart during rollback", "Stop your test controller after it stores a rejected digest. Let the restarted manager finish restoring the saved graph. Verify that it does not relaunch the faulty candidate."],
      ["Consolidate the matrix", "Repeat every restart scenario. Include missing telemetry, a lost response, duplicated events and stale writes. State which invariants were checked and which remain untested."]
    ],
    refs: [
      ["MIT 6.5840 · Distributed systems", "https://pdos.csail.mit.edu/6.824/"],
      ["Google SRE · Managing critical state", "https://sre.google/sre-book/managing-critical-state/"],
      ["DDIA · Designing Data-Intensive Applications", "https://dataintensive.net/"],
      ["Raft · Sections 5.1–5.3 (PDF)", "https://raft.github.io/raft.pdf"]
    ],
  },
  {
    title: "Benchmarking and failure recovery",
    project: "Measure the complete serving path",
    idea: "Replay the same request against direct vLLM, the Dynamo frontend and the stable gateway. Separate client transport, model work and deployment time. Never mix mock timings into GPU results.",
    deliver: "Raw trial logs, a reproducible report and a demo of both a successful deployment and a rollback.",
    days: [
      ["Freeze the benchmark protocol", "Specify pinned revisions, batch limits, warmup, timing definitions and success criteria for direct vLLM, Dynamo and the gateway. List every difference you cannot control."],
      ["Validate the load generator", "Add scheduled arrivals and bounded concurrency to the serial mock probe. Compare its failure counts with the supplied streaming client. Test delayed and truncated replies."],
      ["Compare vLLM, Dynamo and the gateway", "Measure the same approved profile through each serving path in sequence. Repeat the workload at concurrency 1 and 4. Keep the 4090 exclusive and save every attempt."],
      ["Time cold starts and replacements", "Measure image pull, model staging, first readiness and first completion separately. Compare replacement against a refusal before drain."],
      ["Benchmark recovery", "Run isolated fault trials for worker loss, a controller restart, an oversized profile and a failed deployment. Keep the gateway address stable and measure what clients experience."],
      ["Reconcile predictions with hardware", "Compare predicted memory with observed peaks and reported KV capacity. Try a second pinned small model only after validating its own profile. Identify any steps tested only in kind."],
      ["Record the BYOM demo", "Apply an approved revision, stream a response, reject an oversized profile and recover from a failed deployment. Explain the control path and the request path."]
    ],
    refs: [
      ["Google SRE · Service objectives", "https://sre.google/sre-book/service-level-objectives/"],
      ["Prometheus · Histograms", "https://prometheus.io/docs/practices/histograms/"],
      ["Google SRE · Postmortems", "https://sre.google/sre-book/postmortem-culture/"],
      ["NVIDIA · GPU Operator", "https://docs.nvidia.com/datacenter/cloud-native/gpu-operator/latest/"]
    ],
  },
  {
    title: "Portfolio and interviews",
    project: "Defend your model platform",
    idea: "A strong project shows an engineering decision, its failure modes and the evidence that changed your mind.",
    deliver: "A release, a demo, a technical write-up and defensible résumé bullets.",
    days: [
      ["Rebuild from a clean checkout", "Follow your README from the Day 1 mock to the GPU graph using locked dependencies and immutable revisions. Keep credentials, downloaded weights and raw results out of Git."],
      ["Run a coding screen", "Reimplement the planner or bounded gateway without notes in 40 minutes. Test cancellation, unknown capacity and duplicate events."],
      ["Design the fleet version", "Sketch a multi-tenant service with a scheduler, per-node capacity, artifact distribution and durable state. Mark each part that does not exist in your prototype."],
      ["Prepare an on-call story", "Choose one actual failure during this project. Describe symptoms, competing hypotheses, evidence, repair and a regression test. Compare with a real VP incident without merging the two."],
      ["Write the project evidence", "Trace each proposed résumé bullet back to your own code, a repeatable test and a saved result. Distinguish the gateway and controller you wrote from NVIDIA Dynamo, vLLM and the supplied fixtures."],
      ["Defend the release", "Walk through one request and one failed model change without notes. Explain admission, recovery and which single-GPU assumptions break across a fleet. Publish a sanitized release checklist."]
    ],
    refs: [
      ["Google SRE · Postmortems", "https://sre.google/sre-book/postmortem-culture/"],
      ["Kubebuilder · Controller implementation", "https://book.kubebuilder.io/cronjob-tutorial/controller-implementation"]
    ],
  },
];

const checks = [
  "Four green tests and a 200 response containing hello from v1.",
  "A bad request returns 400 without a worker crash.",
  "A diagram linking curl, the loopback interface, port, PID and descriptor.",
  "Two replies with the same alias and different revisions.",
  "An automated test showing a live process with a 503 readiness check.",
  "A CSV summary with sample count, error count and median.",
  "A reproducible v0.1 demo with your fix committed.",
  "Label which machine owns each port.",
  "Explain why a client timeout does not guarantee server cancellation.",
  "A host and cluster inventory, an integrity-checked client and a list of prerequisites still missing.",
  "The exact model commit and a first-content observation. Label any unknown host revision or skipped hardware check.",
  "Tests for malformed replies, a missing revision and a stream that ends before [DONE].",
  "Two labeled runs with the model, runtime flags, warmup, concurrency and failed attempts recorded.",
  "An API contract that works against the mock and explains how you will verify a Dynamo worker.",
  "The health route returns 200 and unknown paths return 404.",
  "An httptest showing a content chunk reaches the caller before the response closes.",
  "A delayed response times out within a stated tolerance.",
  "Four blocked requests, a fifth returning 429 and a new request admitted after one finishes.",
  "An idempotent drain test that waits for the final active stream without accepting new calls.",
  "An explanation of why two CPU workers do not imply two available GPUs.",
  "A repeatable test that returns the in-flight count to zero after every exit path.",
  "Identify the three passing cases and explain all nine failures.",
  "Unapproved and oversized candidates reject. Unknown capacity waits.",
  "Both replace and drained cases pass.",
  "A starting candidate never promotes before readiness.",
  "All 12 baseline tests pass.",
  "Four additional cases with explicit outcomes.",
  "Two traces with at most one running revision.",
  "A schema and two examples showing a duplicate request and a conflicting update.",
  "Three tests for creation, duplicate and conflict.",
  "Exactly one row and the same generation after restart.",
  "The late v1 status update modifies zero rows.",
  "One canonical request survives repeated races.",
  "A restart test showing the fallback is recoverable and the rejected candidate stays blocked.",
  "A field-by-field migration note. No dual writes.",
  "A reproducible CPU image containing only the worker and catalog, plus a runtime compatibility checklist.",
  "Two clearly distinguished contexts or a recorded blocker. The existing study cluster is unchanged.",
  "Pod events and a CUDA assertion, or a reviewed Job manifest labeled untested. Explain how an unschedulable request differs from a runtime failure.",
  "The mock Service and endpoints, a release lockfile and the DGD schema. Mark whether you checked it against a live cluster.",
  "A reviewed graph with the correct model mount and exactly one GPU request. Save the validation result and any blockers.",
  "A complete stream and an explanation of the request path, or a CPU readiness trace with the GPU test deferred.",
  "An ownership diagram, before and after UIDs for the CPU test, and evidence of cleanup for any manual GPU graph.",
  "A reproducible scaffold in Git with the group serving.lab.local and a written ownership boundary.",
  "A schema, one valid GPU sample and rejection tests for unapproved input. Keep the CPU fixtures usable.",
  "Tests for missing, conflicting and running children plus a deterministic target digest.",
  "A stable graph fixture and a test proving repeated rendering produces the same child.",
  "A successful mock request and a test that refuses to adopt an unrelated graph.",
  "A stale Ready event that cannot promote a new target, plus a no-op reconcile with no writes.",
  "The same healthy UID after restart, one replacement after deletion and no duplicate graph in the simulated test.",
  "A fixture with documented units and a stale timestamp.",
  "A redacted snapshot labeled real or simulated.",
  "A checked calculation in bytes and a worked example explaining when the profile crosses the budget.",
  "A passing boundary test and a rejection that leaves the current graph untouched.",
  "A test showing stale data cannot trigger an eviction.",
  "Passing policy tests, a validated sample and the reason for any deferred cluster step.",
  "A trace from ModelDeployment to one owned DGD, the worker UID before and after restart and an explicitly labeled inference result.",
  "A complete request, an overload response and a cancellation test with no leaked permits.",
  "A trace of one accepted stream finishing while new arrivals get 503. A stale resume command cannot reopen traffic.",
  "A transition trace that never places two workers on the one serving slot.",
  "One successful swap with a saved healthy profile and evidence a stale response cannot promote the wrong revision.",
  "A timeline showing A serving again while the requested B stays rejected. No manual change to the desired revision was needed.",
  "A persistent failed digest and a visible degraded state if both the candidate and fallback fail.",
  "A table of attempts, errors, the last good completion and the next good completion for each outcome.",
  "A sample good-event calculation over 100 attempts.",
  "A dashboard or saved queries showing attempts, failures, latency, queue depth and memory where available.",
  "An annotated timeline for one deployment and one unanswered question.",
  "A least-privilege matrix, an allowed action and a denied action verified against the right identity.",
  "A capability check and two expected network flows.",
  "A storage design for pinned weights and a diagnostic checklist.",
  "A five-line runbook identifying who restored service and what the client saw.",
  "Two different results and one guard against stale actions.",
  "An election trace and a clear limit on the experiment.",
  "A test that never overwrites a newer desired revision.",
  "The rollout continues without a leaked drain or duplicate child.",
  "A trace with a single replacement.",
  "A restart regression test and the active revision after recovery.",
  "A table with expected and observed outcomes.",
  "A versioned protocol and blank results table. Define exactly when the recovery clock starts and stops.",
  "A validated record format with attempted, skipped, failed and completed requests and timestamps.",
  "Per-trial success counts, latency percentiles and output throughput when token counts are available. Identify configuration differences.",
  "Cold, warm and replacement traces with cache conditions recorded. A rejected profile should keep the prior worker serving.",
  "Repeated recovery traces with failures included, a sampling bound and the component responsible for recovery.",
  "A real-versus-simulated evidence table, the largest estimation error and one policy improvement.",
  "A reproducible demo and sanitized report, with measured interruption and remaining limitations.",
  "A second setup that reproduces the claimed results or a precise account of the differences.",
  "A timed attempt plus corrected tests.",
  "A design diagram with a clear implementation boundary.",
  "A two-minute recorded answer.",
  "Up to two defensible bullets. Leave out any deployment or measurement you did not verify.",
  "A tagged build, an architecture diagram, a benchmark report and an honest list of outstanding work."
];

const drills = [
  ["What proves a worker served the right revision?", "A 200 only proves that a handler replied. Check the revision and a known response together."],
  ["Can a fast 200 response still be a failed generation?", "Yes. Headers can arrive before the first content. A stream can emit text and still stop before [DONE]. Count incomplete streams separately from valid completions."],
  ["When should a permit be released?", "Release once on every exit path, including cancellation. Verify a canceled request cannot permanently exhaust capacity."],
  ["Why separate planning from execution?", "A pure function is cheap to test. The executor still needs fresh state and idempotent actions because a plan can become stale."],
  ["What is safe to retry after a lost response?", "Look up the stable key and compare its payload. A unique row does not guarantee that external side effects ran only once."],
  ["Which component runs the model?", "The Dynamo frontend receives the HTTP request. The vLLM worker performs prefill and decode. The NVIDIA operator manages the graph’s workloads. Kubernetes schedules the worker onto the device."],
  ["How do you recover from a crash just after creating a DGD?", "Refetch the parent and its fixed-name child, confirm UID ownership and compare the target digest. Observe a matching child. Refuse a foreign owner. Retry status writes only with fresh state."],
  ["Does an allocatable GPU prove the model fits?", "It describes a schedulable device. Free memory also depends on unrelated processes, the runtime and the requested KV cache. Validate the estimate against real startup and load observations."],
  ["Why is readiness alone insufficient?", "A stale worker may answer successfully. Check the immutable requested revision with a real request before promotion."],
  ["How can a falling p95 conceal an outage?", "Rejected requests disappear from a success-only latency distribution. Count all attempts and report availability separately."],
  ["Can a reader observe a write that lacked a majority?", "The toy register can expose a partial write. Consensus protocols use more than overlapping read and write sets to decide commitment."],
  ["How would you justify a speedup?", "Compare identical workloads and environments with repeated trials, and explain the tradeoff in errors or resource use."],
  ["What changes at a hundred GPUs?", "Explain how slot ownership, placement and failure domains change. Identify the first assumption you would measure."]
];

const infraRoles = [
  ["Hyperbolic", "Serve traffic through worker failures. Explain GPU capacity, routing and recovery.", 3, 9, 12, "https://jobs.ashbyhq.com/hyperbolic/a7d51b64-c8ef-4386-8b3e-c7b391cfa582/"],
  ["Prime Intellect", "Diagnose a distributed training failure. Draw the network path and explain what a single GPU cannot test.", 6, 8, 10, "https://www.primeintellect.ai/careers/297d925e-5a42-40bd-b02f-5c928d226f18"],
  ["Baseten", "Defend controller reconciliation, Kubernetes rollouts and a live model update.", 7, 9, 12, "https://jobs.ashbyhq.com/baseten/bbf1b1a9-c90e-438d-8e5c-2bac67cc8df0/"],
  ["fal", "Detect a sick node, limit false positives and automate recovery across a fleet.", 8, 10, 12, "https://jobs.ashbyhq.com/fal-ai/b8c5f81c-89c4-45c7-a1d9-3c190a523268"],
  ["GPU clouds", "Practice hardware validation, network isolation and escalation using the Lightning AI role as a reference.", 2, 8, 10, "https://job-boards.greenhouse.io/lightningai/jobs/7722285003"]
];

// Preserve bookmarks and evidence from the earlier ten-lab version of BYOM.
const formerLabDays = [10, 11, 37, 39, 43, 52, 46, 57, 61, 78];
function courseRouteForLab(id) {
  const d = formerLabDays[Number(id) - 1];
  return d ? '#day/' + d : '#course';
}
