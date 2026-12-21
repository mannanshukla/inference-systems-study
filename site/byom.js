'use strict';

// BYOM is a separate lab track. Keep these indices stable for saved notes and checks.
const byomWeeks = ['Establish a baseline', 'Serve one model', 'Write the control plane', 'Manage live requests', 'Recover and measure'];
const byomProbeSHA = '4278b4f53a673e961a19939e9f9c2b235344ade30d88bb8d0c03d4727138a83e';
const byomRevision = '7ae557604adf67be50417f59c2c2f167def9a775';
const byomDocs = 'https://docs.nvidia.com/dynamo/latest/kubernetes/';
const byomKube = `export PATH="$HOME/.local/bin:$PATH"
export KUBECONFIG="$HOME/.kube/byom-lab"`;
const byomSandbox = `${byomKube}
ctx=$(kubectl config current-context)
kubectl get namespace byom-lab
printf 'Verify the dedicated sandbox. Type the context name (%s) to continue: ' "$ctx"
IFS= read -r confirm
test -n "$ctx" && test "$confirm" = "$ctx" && test "$ctx" != k3d-study && test "$ctx" != kind-byom || exit 1`;
const byomDir = 'cd "$HOME/byom/dynamo" || exit 1';
const byomProbe = 'python3 -IB byom_probe.py';
const byomLabs = [
  {
    title: 'Check GPU access on Ubuntu and Kubernetes',
    ask: 'Can Ubuntu, a container and the Kubernetes scheduler all see the same GPU?',
    hours: '1–2 h', mode: 'Ubuntu', link: ['#first-token/connect', 'Connect to Ubuntu'],
    concept: 'Open an SSH shell on Raman. Use the existing host environment for the inventory and your Day 1 checkout for the project. A working host model proves CUDA works in that environment. Kubernetes needs its own device integration, and a host process can still occupy VRAM outside the scheduler.',
    steps: [
      'Run the inventory below. Compare total and free VRAM. Check for active processes, the current lab services, storage for images and weights, and the installed vLLM version. Keep addresses and logs off the site.',
      'Check the existing study context separately. A blank GPU column means the scheduler has no advertised GPU there. An authorization error means capacity is unknown. Neither result calls for resetting the cluster.',
      'The second block creates a dynamo directory inside ~/byom. Complete the Day 1 setup first if the checkout is missing. Record versions, missing tools and access in an inventory. Keep the existing environment, model directory and CPU exercises intact. If Kubernetes lacks GPU support, you can still do Lab 02 on the host and Labs 05–06 on CPU. Lab 06 needs the pinned config from Lab 02.'
    ],
    blocks: [
      ['Ubuntu · read-only inventory', String.raw`(
cd "$HOME/systems-lab" || exit 1
./bin/lab status
nvidia-smi --query-gpu=name,driver_version,memory.total,memory.free --format=csv
nvidia-smi --query-compute-apps=process_name,used_memory --format=csv
free -h
df -h .
.venv/bin/python -IB -c 'from importlib.metadata import version; print(version("vllm"))'
for tool in go kubebuilder helm docker; do command -v "$tool" || echo "Missing $tool"; done
test -r study.kubeconfig && export KUBECONFIG="$PWD/study.kubeconfig"
"$HOME/.local/bin/kubectl" --context k3d-study get nodes \
  -o 'custom-columns=K8S:.status.nodeInfo.kubeletVersion,GPU:.status.allocatable.nvidia\.com/gpu'
)`],
      ['Ubuntu · create the workspace and verify the supplied client', `(
set -eu
cd "$HOME/byom"
mkdir -p dynamo/results
cd dynamo
test ! -e byom_probe.py || { echo "Review existing probe first"; exit 1; }
scratch=$(mktemp)
trap 'rm -f "$scratch"' EXIT
curl -qfsS --max-time 30 https://inference-systems-study.spwt.app/tools/byom_probe.py -o "$scratch"
printf '%s  %s\\n' '${byomProbeSHA}' "$scratch" | sha256sum -c -
cp -n "$scratch" byom_probe.py
less byom_probe.py
)`]
    ],
    check: 'Write one line for each boundary. Which layer has evidence, which needs a test, and what would prevent a GPU pod from starting? Keep the probe and your measurements separate from the code you write.',
    evidence: 'Host GPU and free memory, scheduler GPU count or unknown, missing prerequisites, first safe next step.',
    refs: [
      ['Schedule GPUs', 'https://kubernetes.io/docs/tasks/manage-gpus/scheduling-gpus/', 'Find the device plugin’s job and the resource the scheduler counts.'],
      ['Install the Dynamo platform', byomDocs+'installation/install-dynamo', 'Compare the cluster, driver and tooling prerequisites with your inventory.']
    ]
  },
  {
    title: 'Measure vLLM directly',
    ask: 'What does a healthy stream look like before you put Dynamo in the path?',
    hours: '2–3 h', mode: 'Host GPU', link: ['#first-token/stream', 'Read a token stream'],
    concept: 'Use the lab’s existing loopback server first. The supplied Python client sends a short synthetic chat request, records the first nonempty content chunk and checks for the end of the stream. It never sends the prompt to this website.',
    steps: [
      'Confirm /v1/models lists lab on port 8000. Look up the exact checkpoint and launch settings. Record the revision as unknown if you cannot prove it from the downloaded files. Never infer a commit from a model name.',
      'For a reproducible baseline, approve the public Qwen snapshot below. Download it by full commit to its own directory with the Hugging Face CLI. You can do this part without GPU access. Once you have exclusive GPU time, run the isolated server. Skip it while any other engine owns the card.',
      'Warm up once, then measure 20 requests at concurrency 1 and 4. Read the JSON lines, including errors. Archive each run under a unique name. Stop only your foreground server with Ctrl+C and verify VRAM returns before starting a Kubernetes worker.'
    ],
    blocks: [
      ['Ubuntu · check the existing lab', `(
${byomDir}
curl -qfsS --noproxy '*' --max-time 5 http://127.0.0.1:8000/v1/models
${byomProbe} --port 8000 --model lab
)`],
      ['Ubuntu · download with the hf CLI, no GPU required', `(
set -eu
${byomDir}
hf download Qwen/Qwen2.5-0.5B-Instruct --revision ${byomRevision} \\
  --local-dir snapshots/qwen-${byomRevision}
)`],
      ['Ubuntu · isolated baseline, only with an idle GPU', `(
${byomDir}
"$HOME/systems-lab/.venv/bin/vllm" serve "$PWD/snapshots/qwen-${byomRevision}" \\
  --host 127.0.0.1 --port 18100 --served-model-name lab \\
  --dtype bfloat16 --max-model-len 4096 --max-num-seqs 4 --gpu-memory-utilization 0.70
)`],
      ['Second Ubuntu shell · capture the baseline', `(
set -eu
${byomDir}
run=$(mktemp -d results/direct.XXXXXX)
${byomProbe} --port 18100
for c in 1 4; do
  ${byomProbe} --port 18100 --requests 20 --concurrency "$c" > "$run/c$c.jsonl"
  tail -1 "$run/c$c.jsonl"
done
)`]
    ],
    check: 'Inspect one row and the summary. HTTP 200 with a truncated stream is a failure. First content includes client and network time. It is a proxy for time to first token. Missing usage means throughput is unknown. Keep the unpinned host check separate from the controlled baseline.',
    evidence: 'Model commit, vLLM and driver, flags, cache state, attempts and failures, p50 first content, p95 completion, tokens/s if available.',
    refs: [
      ['Qwen2.5 0.5B configuration', 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/blob/'+byomRevision+'/config.json', 'Inspect layer count, hidden size and KV heads at the approved commit.'],
      ['vLLM serve', 'https://docs.vllm.ai/en/latest/cli/serve/', 'Check each flag against the installed version and its local help.'],
      ['Hugging Face CLI', 'https://huggingface.co/docs/huggingface_hub/guides/cli', 'Look up revision selection and the local download directory.']
    ]
  },
  {
    title: 'Schedule a GPU pod',
    ask: 'Can a pod reserve one device, run a CUDA operation and release the slot?',
    hours: '3–5 h', mode: 'GPU cluster', link: ['#plan/8', 'Recover and scale'],
    concept: 'Use an isolated, single-node GPU sandbox on the workstation. A CPU-only k3d lab can teach reconciliation, but cannot verify this milestone. Leave the study cluster alone.',
    steps: [
      'Choose a Kubernetes release supported by your Dynamo chart. One route is a dedicated single-node K3s installation with containerd, NVIDIA Container Toolkit and the NVIDIA device plugin. Check for existing runtimes, port conflicts and driver compatibility with the machine owner first.',
      'Follow the installation guides below with administrator access. Use one driver and device integration path. If the NVIDIA GPU Operator manages the plugin, configure it for the existing host driver and runtime. Keep GPU sharing off. Put only the dedicated sandbox credentials in ~/.kube/byom-lab and create a byom-lab namespace there.',
      'Check the context before any write. Verify one allocatable nvidia.com/gpu and no other GPU users. Pick a compatible CUDA-enabled PyTorch image by digest. Create a short-lived Job using the container fragment below. Set restartPolicy to Never and backoffLimit to 0.',
      'Run the Job in byom-lab. Check logs, events and exit status. Wait for its pod to terminate. If Pending, read scheduling events. If scheduled but CUDA fails, inspect runtime selection, device visibility and the image’s CUDA requirements.'
    ],
    blocks: [
      ['Ubuntu · verify the dedicated context and permissions', `(
${byomKube}
kubectl config current-context
kubectl version
helm version --short
kubectl get nodes -o 'custom-columns=K8S:.status.nodeInfo.kubeletVersion,GPU:.status.allocatable.nvidia\\.com/gpu'
kubectl auth can-i create jobs.batch -n byom-lab
kubectl auth can-i create customresourcedefinitions.apiextensions.k8s.io
kubectl -n byom-lab get pods
)`],
      ['Job template · container fragment, supply your image', `name: cuda-check
image: REPLACE_WITH_APPROVED_PYTORCH_IMAGE_DIGEST
command: ["python3", "-c"]
args:
  - |
    import torch
    assert torch.cuda.device_count() == 1
    x = torch.tensor([41], device="cuda")
    assert (x + 1).item() == 42
    print(torch.cuda.get_device_name(0))
resources:
  limits:
    nvidia.com/gpu: 1`, 'yaml']
    ],
    check: 'Save a successful CUDA assertion and the scheduler event for this Job. A second Job requesting two GPUs should remain Pending on a one-GPU node. Capture the reason and remove only that test Job. Treat a missing GPU or cluster permission as a blocker for Lab 04.',
    evidence: 'Cluster and runtime versions, device plugin, Job image digest, CUDA result, scheduling event and cleanup.',
    refs: [
      ['K3s runtime configuration', 'https://docs.k3s.io/advanced', 'Read the NVIDIA runtime and RuntimeClass instructions before choosing a cluster.'],
      ['NVIDIA GPU Operator', 'https://docs.nvidia.com/datacenter/cloud-native/gpu-operator/latest/getting-started.html', 'Find the installation options for pre-installed drivers and toolkits.'],
      ['Kubernetes GPU limits', 'https://kubernetes.io/docs/tasks/manage-gpus/scheduling-gpus/', 'Explain why a request for two devices cannot be scheduled.']
    ]
  },
  {
    title: 'Serve Qwen through NVIDIA Dynamo',
    ask: 'Can you trace a request from Dynamo’s frontend to one vLLM worker?',
    hours: '3–5 h', mode: 'GPU cluster', link: ['#plan/4', 'Compare serving paths'],
    concept: 'Start with a hand-written DynamoGraphDeployment (DGD). The Dynamo operator turns that graph into workloads and services. Use aggregated serving so the same vLLM worker handles prefill and decode. One worker is enough to exercise discovery, streaming and recovery.',
    steps: [
      'Select a stable Dynamo release with a compatible vLLM runtime, GPU and driver. Record the chart versions, CRD version and image digest together. Follow that release’s Helm guide for the CRDs and platform in the sandbox. Confirm the operator watches byom-lab. Inspect the installed API before copying any example.',
      'Adapt the linked vLLM DGD example to one frontend and one worker, each with one replica. Assign only the worker a limit of one GPU. Use the release’s discovery setup and python3 -m dynamo.vllm. Drop multi-GPU flags. Verify supported arguments inside that exact image.',
      'Stage Lab 02’s pinned snapshot in a read-only volume accessible to the worker. Mount only its model directory. Set the worker’s model path to that mount and match dtype, context, sequence cap and memory fraction. Save the manifest as dgd.yaml. Inspect the server dry run, apply it to the sandbox and watch both components.',
      'Find the frontend Service and port. Forward it on loopback, read /v1/models and pass the returned name to the client. Trace a synthetic request in each component. Save a successful graph as a test fixture, then remove that manual graph and wait for worker termination before Lab 07.'
    ],
    blocks: [
      ['Ubuntu · inspect the API and validate your manifest', `(
set -eu
${byomDir}
${byomKube}
kubectl config current-context
kubectl api-resources | grep -i dynamograph
kubectl explain dynamographdeployment.spec
kubectl -n byom-lab apply --dry-run=server -f dgd.yaml
)`],
      ['Ubuntu · apply your reviewed graph in the dedicated sandbox', `(
set -eu
${byomDir}
${byomSandbox}
kubectl -n byom-lab apply -f dgd.yaml
kubectl -n byom-lab get dynamographdeployments,pods,svc
)`],
      ['Ubuntu · after applying dgd.yaml, use the actual Service and port', `(
${byomKube}
printf 'Frontend Service name and port, separated by a space: '
read -r svc port
kubectl -n byom-lab port-forward --address 127.0.0.1 "svc/$svc" "18101:$port"
)`],
      ['Second Ubuntu shell · stream through Dynamo', `(
${byomDir}
curl -qfsS --noproxy '*' --max-time 5 http://127.0.0.1:18101/v1/models
printf '\\nExact model ID: '
IFS= read -r model
${byomProbe} --port 18101 --model "$model"
)`]
    ],
    check: 'Compare the same request with Lab 02. Point to the Service, frontend and GPU worker. A port-forward changes the network path. If vLLM versions differ, report both configurations and avoid attributing latency differences to Dynamo alone.',
    evidence: 'Pinned platform and worker versions, validated graph, discovery method, served ID, first complete stream and GPU release.',
    refs: [
      ['Kubernetes quickstart', byomDocs+'getting-started/quickstart', 'Choose NVIDIA GPU, vLLM and one compatible release.'],
      ['Deploy with DGD', byomDocs+'model-deployment/deploy-with-dgd', 'Identify the frontend and worker in the release-matched manifest.'],
      ['Store model weights', byomDocs+'installation/model-storage/overview', 'Choose a volume strategy for the immutable snapshot.']
    ]
  },
  {
    title: 'Define the ModelDeployment API',
    ask: 'What can a user request, and how will they know which model is actually serving?',
    hours: '3–4 h', mode: 'CPU', link: ['#lesson/6', 'Kubernetes and controllers'],
    concept: 'You own a small namespaced API and a Go controller. NVIDIA owns the DGD API and the controllers below it. Start with one ModelDeployment named demo in byom-lab. A training run, a custom container image or an arbitrary download URL is outside this API.',
    steps: [
      'Reuse the operator from Day 43. If you have not scaffolded it, install compatible Go and Kubebuilder versions and run the first block once. Read the generated types, RBAC markers and reconcile loop before adding code.',
      'Extend modelID and revision with maxModelLen and maxSequences. In GPU mode, require a 40-character lowercase hex commit and positive bounded limits. Keep the mock v1, v2 and broken revisions confined to the separate kind lab. Keep an operator-owned catalog mapping approved model and commit pairs to a verified snapshot, dtype, config, memory budget and worker image.',
      'Reject other resource names or namespaces and unapproved pairs with a clear reason before touching a running graph. Never forward untrusted flags, image names, mount paths or remote code settings. Test a branch name, an unlisted commit and a second resource.',
      'Keep the status fields from Day 44. Add the active profile, target digest, last healthy profile and failed digest. Use the status subresource. Show the requested and active revisions independently. Run make generate, make manifests and make test after editing.'
    ],
    blocks: [
      ['Ubuntu · scaffold once with Go and Kubebuilder', `(
set -eu
cd "$HOME/byom"
mkdir operator
cd operator
kubebuilder init --domain lab.local --repo lab.local/operator
kubebuilder create api --group serving --version v1alpha1 --kind ModelDeployment --resource --controller
)`],
      ['Example · config/samples/demo.yaml in your operator', `apiVersion: serving.lab.local/v1alpha1
kind: ModelDeployment
metadata:
  name: demo
  namespace: byom-lab
spec:
  modelID: Qwen/Qwen2.5-0.5B-Instruct
  revision: "${byomRevision}"
  maxModelLen: 4096
  maxSequences: 4`, 'yaml']
    ],
    check: 'Use envtest for API schema and status tests. It runs an API server and etcd. You must simulate DGD status there. Save a failing case that leaves a previously healthy profile active and creates no new graph.',
    evidence: 'Commit, accepted sample, rejection reasons, status after an invalid update, which checks used envtest.',
    refs: [
      ['Kubebuilder quick start', 'https://book.kubebuilder.io/quick-start', 'Follow the project and API scaffolding steps.'],
      ['CRD validation markers', 'https://book.kubebuilder.io/reference/markers/crd-validation', 'Push field shape and range checks into the API schema.'],
      ['Configure envtest', 'https://book.kubebuilder.io/reference/envtest', 'Check which Kubernetes components actually run in your tests.']
    ]
  },
  {
    title: 'Decide what fits in VRAM',
    ask: 'Why might four requests fit even when forty requests for the same model cannot?',
    hours: '3–4 h', mode: 'CPU', link: ['#first-token/memory', 'Work through KV memory'],
    concept: 'Kubernetes counts GPUs. Your admission policy estimates how much memory a workload needs on one of them. Make this a pure Go function with explicit units. A successful estimate is permission to try a deployment. Only a real startup and load test demonstrate capacity.',
    steps: [
      'Inspect the approved checkpoint. For grouped-query attention, multiply two caches × layers × KV heads × head dimension × bytes per element. Use the KV head count, even when many query heads share a key and value.',
      'Round the maximum total tokens per sequence up to the cache block size and multiply by maxSequences. Count prompt and generated tokens together. Use checked integer arithmetic and validate context length and dtype against the catalog.',
      'Add actual loaded weight bytes, a runtime allowance for activations, CUDA graphs and workspace, and a safety reserve. Compare the result with the configured device fraction. Keep the GPU exclusively assigned. Refuse unknown profiles and hold deployment if another workload occupies the slot.',
      'Calibrate the estimate against startup logs for available KV tokens and observed peaks under load. vLLM may reserve a larger cache pool up front. Never add the same pool twice. Log estimated and observed values separately.'
    ],
    blocks: [
      ['Ubuntu · read the pinned config and check one sequence', `(
${byomDir}
python3 -IB - <<'PY'
import json, pathlib
cfg = json.loads(pathlib.Path("snapshots/qwen-${byomRevision}/config.json").read_text())
dim = cfg.get("head_dim") or cfg["hidden_size"] // cfg["num_attention_heads"]
per_token = 2 * cfg["num_hidden_layers"] * cfg["num_key_value_heads"] * dim * 2
print(per_token, "bytes/token at BF16")
print(per_token * 4096 / 2**20, "MiB for 4096 tokens")
PY
)`],
      ['After implementing internal/admission · run table tests', `(
cd "$HOME/byom/operator" || exit 1
go test ./internal/admission -v -count=1
)`]
    ],
    check: 'Test exact fit, one block over budget, a partially filled block, zero inputs, integer overflow, an unknown revision and an occupied GPU. Assert early rejection leaves the healthy DGD unchanged. On CPU alone, mark these results as policy tests.',
    evidence: 'Formula, units, assumed runtime overhead, boundary cases, predicted capacity and GPU validation still needed.',
    refs: [
      ['Qwen model configuration', 'https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/blob/'+byomRevision+'/config.json', 'Derive the head dimension and count the KV heads.'],
      ['vLLM memory controls', 'https://docs.vllm.ai/en/latest/configuration/conserving_memory/', 'Compare sequence and context limits with the runtime budget.']
    ]
  },
  {
    title: 'Reconcile one Dynamo graph',
    ask: 'If the controller exits just after creating a graph, will the next pass create a second one?',
    hours: '4–6 h', mode: 'Go + GPU', link: ['#lesson/5', 'Distributed systems'],
    concept: 'Write a level-triggered controller. Reconstruct the next safe action from the current ModelDeployment, its durable status and its owned DGD. Kubernetes may deliver repeated events, delayed status or a conflict on any write.',
    steps: [
      'Turn Lab 04’s graph into a deterministic renderer. Resolve the profile and hash the normalized spec, snapshot, image and runtime configuration. Set a controller owner reference and label the child with its parent UID and target digest. Use a stable child name for the single slot.',
      'Watch ModelDeployment and owned DGDs. Use the installed DGD version with typed bindings or an unstructured client. Restrict the controller to the sandbox namespace. Grant writes to the child and parent status, plus only the reads and coordination permissions it needs. Let Dynamo manage its own pods and Services.',
      'Run admission first. In GPU mode render a DGD instead of the mock Pod. If the child is missing, create it once. On AlreadyExists, refetch and verify ownership. If the digest matches, observe it without rewriting it. Refuse a foreign owner. Requeue while pending and re-read on conflicts. Defer changes to a live profile until Lab 09.',
      'Check the current child UID and digest, generation and readiness. Probe discovery and a short completion against the intended frontend. Before committing status, re-read the parent and discard stale observations. Compare status before patching to avoid a watch loop.',
      'Test duplicate reconcile calls, a stale Ready event and a restart after create. Install the CRD in the sandbox. For a local make run session, use a development-only port-forward for probes. For the live test, stop the local process and run one controller pod with namespace-scoped permissions and in-cluster Service DNS. Restart it and check that the same DGD UID serves the next request.'
    ],
    blocks: [
      ['Ubuntu · after implementation, test and install the CRD in the sandbox', `(
set -eu
cd "$HOME/byom/operator"
make generate manifests test
${byomSandbox}
make install
kubectl -n byom-lab apply --dry-run=server -f config/samples/demo.yaml
)`],
      ['Ubuntu · after deploying your controller, request the first graph', `(
set -eu
cd "$HOME/byom/operator"
${byomSandbox}
kubectl -n byom-lab apply -f config/samples/demo.yaml
kubectl -n byom-lab get modeldeployments,dynamographdeployments,pods
kubectl -n byom-lab get dynamographdeployments \\
  -o 'custom-columns=NAME:.metadata.name,UID:.metadata.uid,OWNER:.metadata.ownerReferences[0].uid'
kubectl -n byom-lab get modeldeployment demo -o jsonpath='{.status}'
)`]
    ],
    check: 'Show two reconciles with zero writes on the second, one child after a restart, and a real stream from the operator-created graph. Removing the parent should eventually remove only its owned graph. Test deletion in the sandbox and recreate demo for Lab 08.',
    evidence: 'Go commit, watch and RBAC choices, parent generation, DGD UID across restart, stale event test, GPU stream and deletion result.',
    refs: [
      ['Implement a controller', 'https://book.kubebuilder.io/cronjob-tutorial/controller-implementation', 'Trace reads, child ownership, status updates and requeues.'],
      ['Kubernetes API concepts', 'https://kubernetes.io/docs/reference/using-api/api-concepts/', 'Review resource versions and update conflicts.'],
      ['Owners and dependents', 'https://kubernetes.io/docs/concepts/overview/working-with-objects/owners-dependents/', 'Check namespace rules for owner references.']
    ]
  },
  {
    title: 'Keep a stable endpoint under load',
    ask: 'What should a client see when all slots are occupied or the model is draining?',
    hours: '3–5 h', mode: 'Go + GPU', link: ['#plan/5', 'Bound the queue'],
    concept: 'Put a small Go gateway behind one internal Service. Keep it alive while graphs change. Use it for admission, deadlines and draining. Dynamo’s frontend still handles inference requests and worker discovery.',
    steps: [
      'Extend the Day 15 Go gateway. Start with one replica and the existing client alias, lab. Resolve the verified active frontend Service inside the namespace. Expose GET /v1/models and POST /v1/chat/completions. Map lab to the correct served ID and forward streaming chunks promptly. Keep access private.',
      'Cap body size and in-flight requests. Start with two slots and no waiting queue. Return 429 for saturation and 503 while draining or unready. Set connect and first-response deadlines plus a total request budget. Cancel upstream work on disconnect and always release the slot.',
      'Publish liveness independently of model readiness. Use a generation-specific route and a drain acknowledgement with the active stream count. On lost state, stay closed until a verified route is available. Keep a reachable maintenance response even while the upstream is unavailable.',
      'Use a slow fake upstream in Go tests to hold both slots, time out a call, disconnect and verify the counter returns to zero. Then deploy the gateway, name its Service byom-gateway with port 8080, and repeat with the live worker. Check the status code and first content separately.'
    ],
    blocks: [
      ['Ubuntu · keep the gateway tunnel open', `(
${byomKube}
kubectl -n byom-lab port-forward --address 127.0.0.1 svc/byom-gateway 18102:8080
)`],
      ['Second Ubuntu shell · inspect all attempted requests', `(
${byomDir}
${byomProbe} --port 18102 --model lab --requests 12 --concurrency 4
)`]
    ],
    check: 'Document one complete stream, a stream cancelled by the client, and an intentional overload response. Fast requests can finish before contention. Use a barrier in the fake upstream for a deterministic 429. Label that evidence as simulated.',
    evidence: 'Service route, concurrency cap, deadlines, attempts by status, slot count after cancellation, fake and real results.',
    refs: [
      ['Go HTTP reverse proxy', 'https://pkg.go.dev/net/http/httputil', 'Review response flushing, request rewriting and error handling.'],
      ['Go HTTP server and client', 'https://pkg.go.dev/net/http', 'Follow request cancellation and timeout semantics.'],
      ['Pod lifecycle', 'https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/', 'Distinguish liveness from readiness and termination.']
    ]
  },
  {
    title: 'Roll back a failed model swap',
    ask: 'How do you switch revisions when the old and new worker cannot share the card?',
    hours: '5–7 h', mode: 'Go + GPU', link: ['#plan/8', 'Practice failure recovery'],
    concept: 'Plan for an interruption. The current worker has to release the only GPU before a candidate can start. Keep the gateway alive and make each step safe to resume after a crash.',
    steps: [
      'Persist the last verified full profile, target digest, generation, phase and deadline before starting a swap. Validate the candidate against the catalog and capacity first. Invalid input should leave A serving without a drain.',
      'Tell the gateway to stop accepting new work. Await the correct drain acknowledgement and zero active streams, with a bounded deadline. Finish or explicitly cancel outstanding calls. Delete only the owned graph using a UID precondition. Wait for its worker pod to terminate and the device to become available.',
      'Start the candidate graph from the recorded profile. Check the new UID, model identity and a real completion before opening traffic. If B succeeds, mark it active and retain a known-good snapshot. Ignore stale success from A and re-evaluate any newer desired generation.',
      'For a failure drill, make an otherwise admitted sandbox candidate fail its readiness probe. On deadline, persist the failed digest before cleanup. Drain and release B, recreate A from its saved profile and probe it before reopening. Expose the failed request in status while A serves.',
      'Restart your controller during drain, immediately after deletion and during restore. Resume from recorded state. Suppress retries of the same failed digest until the spec changes or an explicit retry is requested. Bound restore attempts and leave a visible degraded condition if both versions fail.'
    ],
    blocks: [
      ['Recovery contract · turn each arrow into a Go test', `A ready  →  admission rejected      →  A stays ready
A ready  →  drain  →  release A    →  load B  →  probe B  →  B ready
B failed →  save failed digest     →  release B
         →  restore A  →  probe A  →  A ready, B blocked
A failed during restore            →  degraded, gateway closed`, 'text'],
      ['Ubuntu · watch status while you change the sample in another shell', `(
${byomKube}
kubectl -n byom-lab get modeldeployment demo --watch \\
  -o 'custom-columns=GEN:.metadata.generation,SEEN:.status.observedGeneration,PHASE:.status.phase,ACTIVE:.status.activeProfile.revision,FAILED:.status.failedDigest'
)`]
    ],
    check: 'Run one successful change, one rejection before draining and one failed startup with restoration. A changed context limit can test a profile swap. For a model replacement claim, use distinct verified model snapshots. Prove an unrelated reconcile and a controller restart leave B blocked.',
    evidence: 'Observed timeline, graph UIDs, peak worker count, interruption window, active revision after restore, persisted failure and retry test.',
    refs: [
      ['Kubernetes pod termination', 'https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/', 'Trace shutdown and the grace period before deciding when a GPU can be reused.'],
      ['Garbage collection', 'https://kubernetes.io/docs/concepts/architecture/garbage-collection/', 'Explain why an absent parent object alone cannot prove worker exit.']
    ]
  },
  {
    title: 'Run the failure drills and publish evidence',
    ask: 'How much service did clients lose, and which component restored it?',
    hours: '4–6 h', mode: 'GPU cluster', link: ['#plan/10', 'Defend the benchmark'],
    concept: 'Separate process health, model readiness and successful client responses. Keep benchmark inputs fixed across paths. A chart without the failed requests can make a complete outage look fast.',
    steps: [
      'Expose counters for admission decisions, gateway outcomes and rollback attempts. Add histograms for request time and phase durations. Scrape the gateway, controller, Dynamo and vLLM with Prometheus. Inspect their actual metric names. Use DCGM Exporter where supported or sample nvidia-smi separately. Graph errors, in-flight work, GPU memory and latency in Grafana.',
      'Run direct vLLM, the Dynamo frontend and the full gateway in sequence. Match checkpoint, vLLM version, memory limits, warmup and client location where possible. Start with one warmup and 20 attempts at concurrency 1 and 4. Repeat three times. Record rejected calls and port-forward overhead. Try a second approved small model, such as Qwen2.5 1.5B, after pinning and checking its own configuration.',
      'Time a first deployment with uncached weights separately from a restart with local weights. Record image pull and model staging independently. Use disposable storage for a cold run. Leave shared caches intact. Collect request-to-ready, request-to-first-completion and replacement times.',
      'Start serial probes through the stable gateway. Record the event time on the same host. In the isolated namespace, interrupt only a disposable worker, restart your controller, request an oversized profile and trigger Lab 09’s failed candidate. Run one drill at a time and let the service recover between trials.',
      'Report event to first successful completion, the last-good to next-good gap and attempts by outcome. Both timings depend on sample spacing. State the actual interval, timeouts and run count. Attribute a restarted worker to the layer that replaced it. Include a reproducible commit and sanitize the report.'
    ],
    blocks: [
      ['Ubuntu · repeat for each matched path and profile', `(
set -eu
${byomDir}
run=$(mktemp -d results/gateway.XXXXXX)
echo "$run"
${byomProbe} --port 18102 --model lab
for trial in 1 2 3; do
  for c in 1 4; do
    file="$run/trial-$trial-c$c.jsonl"
    ${byomProbe} --port 18102 --model lab --requests 20 --concurrency "$c" > "$file" ||
      echo "Check failed attempts in $file"
    tail -1 "$file"
  done
done
)`],
      ['Ubuntu · one drill per capture, keep the gateway tunnel open', `(
${byomDir}
file=$(mktemp results/drill.XXXXXX)
echo "$file"
${byomProbe} --port 18102 --model lab --timeout 3 --requests 180 --interval 1 | tee "$file"
)`],
      ['Another Ubuntu shell · timestamp the fault and inspect the sandbox', `(
${byomKube}
kubectl -n byom-lab get pods,dynamographdeployments,modeldeployments
date +%s%3N
)`]
    ],
    check: 'The client sends one fixed prompt, uses fresh HTTP connections and exits nonzero if any request fails. It stores observations locally. Percentiles use completed streams. Throughput uses their reported tokens divided by total wall time. Serial samples start at least one second apart and slow calls extend the gap. A lost tunnel is a separate failure.',
    evidence: 'Link to the sanitized report, matched settings, failure denominators, repeat spread, recovery bounds, attribution and remaining limitations.',
    refs: [
      ['vLLM runtime metrics', 'https://docs.vllm.ai/en/latest/usage/metrics/', 'Compare server queues and time to first token against client timing.'],
      ['Prometheus histograms', 'https://prometheus.io/docs/practices/histograms/', 'Choose buckets and aggregate latency observations correctly.'],
      ['NVIDIA DCGM Exporter', 'https://docs.nvidia.com/datacenter/dcgm/latest/gpu-telemetry/dcgm-exporter.html', 'Check the available device metrics for this hardware.']
    ]
  }
];

function byomRelated(index) {
  // Foundation units are optional references. Link by topic rather than by position.
  const number = [2,6,10,4,8,6,2,9,7,10][index];
  return { url: '#byom/' + number, label: 'BYOM lab ' + pad(number) + ' · ' + byomLabs[number-1].title };
}

function byomNext() {
  const done = pathDone('byom');
  const index = byomLabs.findIndex((_,i) => !done.includes(i));
  const finished = index < 0, started = done.length > 0;
  const action = finished ? 'Review report' : (started ? 'Resume lab ' : 'Start lab ') + pad(index+1);
  return { done, started, finished, action, index, url: '#byom/' + (finished ? byomLabs.length : index+1) };
}

function byomCard() {
  const next = byomNext();
  return `<article class="surface resume-card build-resume">
    <div class="path-header"><span class="cap-label">${icon('infra')}BYOM study plan</span>${mono(next.done.length+' / '+byomLabs.length+' labs')}</div>
    ${bar(next.done.length,byomLabs.length)}
    <h2>Bring Your Own Model</h2>
    <p>Write a Go operator that checks GPU capacity, deploys small models with NVIDIA Dynamo and vLLM, and rolls back failed updates.</p>
    <div class="up-next"><span>${next.finished ? 'Complete' : 'Lab '+pad(next.index+1)}</span>${esc(byomLabs[next.index]?.title || 'Review your evidence')}</div>
    <div class="study-links">${buttonLink(next.url,next.action,'play',true)}${textLink('#byom','View all labs')}</div>
  </article>`;
}

function byomArchitecture() {
  const rows = [
    ['Deployment', [['ModelDeployment',5],['Go controller',7],['Dynamo graph',4],['Dynamo operator',4]]],
    ['Request', [['Client',2],['Go gateway',8],['Dynamo frontend',4],['vLLM on GPU',4]]]
  ];
  return `<section class="surface reading-block byom-architecture">
    <div class="block-heading">${iconTile('layers','violet',true)}<h2>What you’re building</h2></div>
    ${rows.map(([label,nodes]) => `<div class="byom-lane"><h3>${label}</h3>
      <ol>${nodes.map(([name,id]) => `<li><a href="#byom/${id}" aria-label="${esc(name)} · Lab ${id}">${esc(name)}</a></li>`).join('')}</ol></div>`).join('')}
    ${prose('Your controller decides which model may run and writes a DynamoGraphDeployment. NVIDIA’s operator creates the frontend and worker. Your gateway limits traffic and drains requests before a swap. vLLM runs the model.')}
    ${fold('What counts as a finished project?',prose('Apply a pinned model, stream a reply, reject an oversized request without taking the service down, then restore the last healthy model after a failed swap. Restart the controller mid-swap and reproduce the result from a clean checkout.') +
      prose('Keep the Go code, manifests, tests and a run report together. Credit the supplied client and vendor manifests. Label simulations, real GPU runs and untested work separately. With one GPU, measure the interruption. Multi-node scheduling, worker selection and disaggregated serving are outside this experiment.'))}
  </section>`;
}

function byomIndex() {
  const {done,index,url,action,finished} = byomNext();
  return `<div class="reading byom">
    ${pageHead('Bring Your Own Model','Build a Kubernetes platform for small language models on one RTX 4090. Use NVIDIA Dynamo and vLLM to serve them, then prove your Go controller can recover a failed deployment.',
      `<div class="lesson-meta">${icon('infra')}BYOM <i></i> 5 weeks <i></i> 10 labs <i></i> Ubuntu · 24 GB VRAM · 128 GB RAM</div>`)}
    <section class="surface resume-card build-resume byom-start">
      <div class="path-header"><span class="cap-label">${icon('play')}${finished ? 'Report review' : 'Week '+(Math.floor(index/2)+1)+' · Lab '+pad(index+1)}</span>${mono(done.length+' / '+byomLabs.length+' labs')}</div>
      ${bar(done.length,byomLabs.length)}
      <h2>${esc(byomLabs[index]?.title || 'Reproduce your results')}</h2>
      <p>${esc(byomLabs[index]?.ask || 'Check that each conclusion has a matching test and a saved observation.')}</p>
      <div class="study-links">${buttonLink(url,action,'play',true)}${textLink('#first-token/connect','Connect to Ubuntu')}${downloadScript('byom-report.md')}</div>
    </section>
    ${byomArchitecture()}
    <section class="page-section">${sectionHead('Five-week plan',textLink('#progress','Your progress'))}
      ${prose('Aim for two labs a week. Time estimates exclude driver setup and downloads. If GPU access is blocked, start the API and admission tests in Labs 05 and 06. Each lab has its own notes and completion check on this device.')}
      ${byomWeeks.map((week,w) => `<section class="byom-week">
        <h3><span>Week ${w+1}</span>${esc(week)}</h3>
        <nav class="unit-list list-surface" aria-label="Week ${w+1} labs">${[2*w,2*w+1].map(i => {
          const lab = byomLabs[i], checked = done.includes(i);
          return `<a href="#byom/${i+1}" class="unit-row${checked?' completed':''}">
            <span class="unit-number">${pad(i+1)}</span>
            <span class="row-copy"><strong>${esc(lab.title)}</strong><span>${esc(lab.ask)}</span></span>
            <span class="task-count">${checked?'Complete ✓':esc(lab.mode+' · '+lab.hours)}</span>${icon('chevron')}</a>`;
        }).join('')}</nav></section>`).join('')}
    </section>
    <div class="return-line">${textLink('#plan','Review the foundations')}</div>
  </div>`;
}

function byomEstimate(context, sequences) {
  // Illustrative BF16 Qwen2.5-0.5B. A catalog profile supplies actual values in Go.
  const bytes = 2 * 24 * 2 * 64 * 2;
  const kv = Math.ceil(context / 16) * 16 * sequences * bytes / 2**30;
  const fixed = 1 + 3 + 2, cap = 24 * .70;
  return { kv, fixed, cap, total: fixed + kv, fits: fixed + kv <= cap };
}

function byomBudgetReadout(context, sequences) {
  const b = byomEstimate(context,sequences);
  return `<div class="byom-budget-label"><strong>${b.fits?'Fits estimate':'Over budget'}</strong>
      <span>${b.total.toFixed(3)} / ${b.cap.toFixed(1)} GiB</span></div>
    <div aria-hidden="true" class="byom-memory${b.fits?'':' over'}"><i style="width:${100*b.fixed/b.cap}%"></i><i style="width:${100*Math.min(b.kv,b.cap-b.fixed)/b.cap}%"></i></div>
    <div class="byom-budget-label"><span>Fixed allowance · ${b.fixed} GiB</span><span>KV · ${b.kv.toFixed(3)} GiB</span></div>`;
}

function byomBudget() {
  return `<section class="surface reading-block byom-budget" data-byom-budget>
    <div class="block-heading">${iconTile('inference','violet',true)}<h2>Test the admission rule</h2></div>
    ${prose('Simulation only. Qwen2.5 0.5B with BF16 KV uses 2 × 24 layers × 2 KV heads × 64 dimensions × 2 bytes, or 12 KiB per token. Try 32,768 tokens and 32 sequences. Which term pushes the request over budget?')}
    <div class="trace-controls">
      <label>Tokens per sequence<select id="byom-context">${[512,2048,4096,8192,16384,32768].map(n=>`<option value="${n}" ${n===4096?'selected':''}>${n}</option>`).join('')}</select></label>
      <label><span>Concurrent sequences · <output id="byom-count" for="byom-sequences">4</output></span><input type="range" id="byom-sequences" min="1" max="64" value="4"></label>
    </div>
    <div id="byom-readout" aria-live="polite">${byomBudgetReadout(4096,4)}</div>
    ${prose('Example assumptions include 1 GiB for weights, 3 GiB for runtime overhead, 2 GiB of reserve and 16-token blocks. The cap is 70% of an illustrative 24 GiB device. Replace these assumptions with measured inputs before admitting real work.')}
  </section>`;
}

function updateByomBudget() {
  const sequences = Number($('#byom-sequences').value);
  $('#byom-count').value = sequences;
  $('#byom-readout').innerHTML = byomBudgetReadout(Number($('#byom-context').value),sequences);
}

function byomLab(index) {
  const lab = byomLabs[index], n = index+1;
  const neighbors = byomLabs.map((item,i) => ['#byom/'+(i+1),'Lab '+pad(i+1)+' · '+item.title]);
  neighbors.push(['#byom','Review all labs']);
  return `<div class="reading byom">
    ${pathNav('byom',byomLabs.map((_,i) => [i+1,pad(i+1)]),index)}
    ${pageHead(lab.title,lab.ask,`<div class="lesson-meta">${textLink('#byom','All labs')}<i></i> Week ${Math.ceil(n/2)} · Lab ${pad(n)}<i></i>${esc(lab.mode)}<i></i>${esc(lab.hours)}</div>`)}
    <section class="surface reading-block">
      ${prose(lab.concept)}
      <div class="study-links">${textLink(...lab.link)}${n===1||n===2||n===10 ? downloadScript('byom_probe.py') : ''}${n===1||n===10 ? downloadScript('byom-report.md') : ''}</div>
    </section>
    ${n===6 ? byomBudget() : ''}
    <section class="surface reading-block">
      <div class="block-heading">${iconTile('pencil','violet',true)}<h2>Lab steps</h2></div>
      <ol class="build-list">${lab.steps.map(step => `<li>${esc(step)}</li>`).join('')}</ol>
    </section>
    <section class="surface reading-block">
      <div class="block-heading">${iconTile('terminal','violet',true)}<h2>${n===9?'Recovery cases and checks':'Commands and examples'}</h2></div>
      ${lab.blocks.map(([label,code])=>snippet(label,code)).join('')}
    </section>
    ${sources(lab.refs.map(([title,url,description]) => ({title,url,description})), 'Study references')}
    <section class="surface reading-block">
      <div class="block-heading">${iconTile('target','violet',true)}<h2>Check your work</h2></div>
      ${prose(lab.check)}
      ${noteBox('sys-unit-byom-'+index,'Lab '+pad(n)+' evidence · keep private details out',lab.evidence)}
      ${pathMark('byom',index,'I ran the checks and recorded the outcome and limitations')}
    </section>
    ${pathNeighbors(neighbors,index)}
    <div class="return-line">${textLink('#byom','Back to all BYOM labs')}</div>
  </div>`;
}
