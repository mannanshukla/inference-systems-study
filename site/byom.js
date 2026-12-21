'use strict';

// The daily assignments in data.js own the schedule. These resources support individual days.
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

const servingSources = [
  {
    link: ["#first-token/connect", "Connect to Ubuntu"],
    refs: [
      ["Schedule GPUs", "https://kubernetes.io/docs/tasks/manage-gpus/scheduling-gpus/", "Find the device plugin’s job and the resource the scheduler counts."],
      ["Install the Dynamo platform", "https://docs.nvidia.com/dynamo/latest/kubernetes/installation/install-dynamo", "Compare the cluster, driver and tooling prerequisites with your inventory."],
    ]
  },
  {
    link: ["#first-token/stream", "Read a token stream"],
    refs: [
      ["Qwen2.5 0.5B configuration", "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/blob/7ae557604adf67be50417f59c2c2f167def9a775/config.json", "Inspect layer count, hidden size and KV heads at the approved commit."],
      ["vLLM serve", "https://docs.vllm.ai/en/latest/cli/serve/", "Check each flag against the installed version and its local help."],
      ["Hugging Face CLI", "https://huggingface.co/docs/huggingface_hub/guides/cli", "Look up revision selection and the local download directory."],
    ]
  },
  {
    link: ["#plan/8", "Recover and scale"],
    refs: [
      ["K3s runtime configuration", "https://docs.k3s.io/advanced", "Read the NVIDIA runtime and RuntimeClass instructions before choosing a cluster."],
      ["NVIDIA GPU Operator", "https://docs.nvidia.com/datacenter/cloud-native/gpu-operator/latest/getting-started.html", "Find the installation options for pre-installed drivers and toolkits."],
      ["Kubernetes GPU limits", "https://kubernetes.io/docs/tasks/manage-gpus/scheduling-gpus/", "Explain why a request for two devices cannot be scheduled."],
    ]
  },
  {
    link: ["#plan/4", "Compare serving paths"],
    refs: [
      ["Kubernetes quickstart", "https://docs.nvidia.com/dynamo/latest/kubernetes/getting-started/quickstart", "Choose NVIDIA GPU, vLLM and one compatible release."],
      ["Deploy with DGD", "https://docs.nvidia.com/dynamo/latest/kubernetes/model-deployment/deploy-with-dgd", "Identify the frontend and worker in the release-matched manifest."],
      ["Store model weights", "https://docs.nvidia.com/dynamo/latest/kubernetes/installation/model-storage/overview", "Choose a volume strategy for the immutable snapshot."],
    ]
  },
  {
    link: ["#lesson/6", "Kubernetes and controllers"],
    refs: [
      ["Kubebuilder quick start", "https://book.kubebuilder.io/quick-start", "Follow the project and API scaffolding steps."],
      ["CRD validation markers", "https://book.kubebuilder.io/reference/markers/crd-validation", "Push field shape and range checks into the API schema."],
      ["Configure envtest", "https://book.kubebuilder.io/reference/envtest", "Check which Kubernetes components actually run in your tests."],
    ]
  },
  {
    link: ["#first-token/memory", "Work through KV memory"],
    refs: [
      ["Qwen model configuration", "https://huggingface.co/Qwen/Qwen2.5-0.5B-Instruct/blob/7ae557604adf67be50417f59c2c2f167def9a775/config.json", "Derive the head dimension and count the KV heads."],
      ["vLLM memory controls", "https://docs.vllm.ai/en/latest/configuration/conserving_memory/", "Compare sequence and context limits with the runtime budget."],
    ]
  },
  {
    link: ["#lesson/5", "Distributed systems"],
    refs: [
      ["Implement a controller", "https://book.kubebuilder.io/cronjob-tutorial/controller-implementation", "Trace reads, child ownership, status updates and requeues."],
      ["Kubernetes API concepts", "https://kubernetes.io/docs/reference/using-api/api-concepts/", "Review resource versions and update conflicts."],
      ["Owners and dependents", "https://kubernetes.io/docs/concepts/overview/working-with-objects/owners-dependents/", "Check namespace rules for owner references."],
    ]
  },
  {
    link: ["#plan/5", "Bound the queue"],
    refs: [
      ["Go HTTP reverse proxy", "https://pkg.go.dev/net/http/httputil", "Review response flushing, request rewriting and error handling."],
      ["Go HTTP server and client", "https://pkg.go.dev/net/http", "Follow request cancellation and timeout semantics."],
      ["Pod lifecycle", "https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/", "Distinguish liveness from readiness and termination."],
    ]
  },
  {
    link: ["#plan/8", "Practice failure recovery"],
    refs: [
      ["Kubernetes pod termination", "https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/", "Trace shutdown and the grace period before deciding when a GPU can be reused."],
      ["Garbage collection", "https://kubernetes.io/docs/concepts/architecture/garbage-collection/", "Explain why an absent parent object alone cannot prove worker exit."],
    ]
  },
  {
    link: ["#plan/10", "Defend the benchmark"],
    refs: [
      ["vLLM runtime metrics", "https://docs.vllm.ai/en/latest/usage/metrics/", "Compare server queues and time to first token against client timing."],
      ["Prometheus histograms", "https://prometheus.io/docs/practices/histograms/", "Choose buckets and aggregate latency observations correctly."],
      ["NVIDIA DCGM Exporter", "https://docs.nvidia.com/datacenter/dcgm/latest/gpu-telemetry/dcgm-exporter.html", "Check the available device metrics for this hardware."],
    ]
  },
];

const servingDays = {
  10: {
    guide: [
      "Check VRAM, active services, driver, vLLM version and space for weights. A working host process proves CUDA works on the host. It says nothing about which Kubernetes nodes can schedule a GPU.",
      "Compare the scheduler inventory with the host. A blank GPU column means no GPU is advertised. A permission error leaves capacity unknown. Leave running workloads alone.",
      "Use your Day 1 checkout. Create ~/byom/dynamo and verify the supplied client before using it. Keep measurements local and record any missing dependencies.",
    ],
    sources: [0],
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
)`],
    ],
  },
  11: {
    guide: [
      "Check /v1/models on port 8000. Run the probe only if it lists lab and the service can take a test request. Look up the exact checkpoint and launch settings. Record the revision as unknown if you cannot prove it from the downloaded files. Never infer a commit from a model name.",
      "Download the approved snapshot by full commit to a separate directory. Save config.json for Day 52. This step works on CPU. Keep the existing service running.",
    ],
    sources: [1],
    blocks: [
      ['Ubuntu · check the existing lab', `(
${byomDir}
curl -qfsS --noproxy '*' --max-time 5 http://127.0.0.1:8000/v1/models || exit 1
printf '\\nIs lab available for a test request? Type yes to proceed: '
IFS= read -r ready
test "$ready" = yes || exit 0
${byomProbe} --port 8000 --model lab
)`],
      ['Ubuntu · download with the hf CLI, no GPU required', `(
set -eu
${byomDir}
hf download Qwen/Qwen2.5-0.5B-Instruct --revision ${byomRevision} \\
  --local-dir snapshots/qwen-${byomRevision}
)`],
    ],
  },
  12: {
    guide: [
      "Compare a completed reply with a stream that stops early. Use test fixtures if you skipped the host probe. HTTP 200 with a truncated stream is a failure. First content includes client and network time. It is a proxy for time to first token. Missing usage means throughput is unknown. Keep the unpinned host check separate from the controlled baseline.",
    ],
    sources: [1],
  },
  13: {
    guide: [
      "Use the isolated server only with exclusive access to the 4090. Run the second block from another terminal after the server is ready. Save the vLLM version, flags and driver alongside the results.",
      "Warm up once, then measure 20 requests at concurrency 1 and 4. Read the JSON lines, including errors. Archive each run under a unique name. Stop only your foreground server with Ctrl+C and verify VRAM returns before starting a Kubernetes worker.",
    ],
    sources: [1],
    blocks: [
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
)`],
    ],
  },
  18: {
    guide: [
      "Cap body size and in-flight requests. Start with four slots and no waiting queue. Return 429 for saturation and 503 while draining or unready. Set connect and first-response deadlines plus a total request budget. Cancel upstream work on disconnect and always release the slot.",
    ],
    sources: [7],
  },
  21: {
    guide: [
      "Document one complete stream, a stream cancelled by the client, and an intentional overload response. Fast requests can finish before contention. Use a barrier in the fake upstream for a deterministic 429. Label that evidence as simulated.",
    ],
    sources: [7],
  },
  36: {
    guide: [
      "Choose a Kubernetes release supported by your Dynamo chart. One route is a dedicated single-node K3s installation with containerd, NVIDIA Container Toolkit and the NVIDIA device plugin. Check for existing runtimes, port conflicts and driver compatibility with the machine owner first.",
    ],
    sources: [2],
  },
  37: {
    guide: [
      "Follow the installation guides below with administrator access. Use one driver and device integration path. If the NVIDIA GPU Operator manages the plugin, configure it for the existing host driver and runtime. Keep GPU sharing off. Put only the dedicated sandbox credentials in ~/.kube/byom-lab and create a byom-lab namespace there.",
    ],
    sources: [2],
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
    ],
  },
  38: {
    guide: [
      "Check the context before any write. Verify one allocatable nvidia.com/gpu and no other GPU users. Pick a compatible CUDA-enabled PyTorch image by digest. Create a short-lived Job using the container fragment below. Set restartPolicy to Never and backoffLimit to 0.",
      "Run the Job in byom-lab. Check logs, events and exit status. Wait for its pod to terminate. If Pending, read scheduling events. If scheduled but CUDA fails, inspect runtime selection, device visibility and the image’s CUDA requirements.",
      "Save a successful CUDA assertion and the scheduler event for this Job. A second Job requesting two GPUs should remain Pending on a one-GPU node. Capture the reason and remove only that test Job. If the GPU or permissions are missing, continue in kind. Record the blocker and defer live Dynamo commands.",
    ],
    sources: [2],
    blocks: [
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
    nvidia.com/gpu: 1`, 'yaml'],
    ],
  },
  39: {
    guide: [
      "Check that the CUDA Job from Day 38 succeeded before installing anything. If you lack GPU access, inspect the published chart and schema and continue with the mock Service. Choose a compatible Dynamo release, vLLM runtime and driver. Record chart versions, CRD version and image digest together. With the sandbox verified, follow that release’s Helm guide for the CRDs and platform. Confirm the operator watches byom-lab. Inspect the installed API before copying any example.",
    ],
    sources: [3],
  },
  40: {
    guide: [
      "Adapt the linked vLLM DGD example to one frontend and one worker, each with one replica. Assign only the worker a limit of one GPU. Use the release’s discovery setup and python3 -m dynamo.vllm. Drop multi-GPU flags. Verify supported arguments inside that exact image.",
      "Stage Day 11’s pinned snapshot in a read-only volume accessible to the worker. Mount only its model directory. Set the worker’s model path to that mount and match dtype, context, sequence cap and memory fraction. Save the manifest as dgd.yaml. Validate with a server dry run. Without a live cluster, keep the fixture marked unverified.",
    ],
    sources: [3],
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
    ],
  },
  41: {
    guide: [
      "Apply your reviewed graph in byom-lab only if the device is free. Watch both components. Find the frontend Service and port. Forward it on loopback, read /v1/models and pass the returned name to the client. Trace a synthetic request in each component.",
    ],
    sources: [3],
    blocks: [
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
)`],
    ],
  },
  42: {
    guide: [
      "Compare the same request with Day 13. Point to the Service, frontend and GPU worker. A port-forward changes the network path. If vLLM versions differ, report both configurations and avoid attributing latency differences to Dynamo alone.",
      "Save the working manifest as a fixture for Day 46. Stop the tunnel, remove only your manual graph in the GPU sandbox and wait for its worker to terminate. Verify the card is free.",
    ],
    sources: [3],
  },
  43: {
    guide: [
      "Install compatible Go and Kubebuilder versions. Scaffold once in the Day 1 checkout. If operator/ already exists, inspect it before changing anything. Locate the generated Go types, RBAC markers and Reconcile method.",
    ],
    sources: [4],
    blocks: [
      ['Ubuntu · scaffold once with Go and Kubebuilder', `(
set -eu
cd "$HOME/byom"
mkdir operator
cd operator
kubebuilder init --domain lab.local --repo lab.local/operator
kubebuilder create api --group serving --version v1alpha1 --kind ModelDeployment --resource --controller
)`],
    ],
  },
  44: {
    guide: [
      "Use a namespaced resource with the four fields below. In GPU mode, require a 40-character lowercase hex commit and positive bounded limits. Keep the mock v1, v2 and broken revisions confined to the separate kind lab. Keep an operator-owned catalog mapping approved model and commit pairs to a verified snapshot, dtype, config, memory budget and worker image.",
      "Add the active profile, target digest, last healthy profile and failed digest. Use the status subresource. Show the requested and active revisions independently. Run make generate, make manifests and make test after editing.",
    ],
    sources: [4],
    blocks: [
      ['Example · config/samples/demo.yaml in your operator', `apiVersion: serving.lab.local/v1alpha1
kind: ModelDeployment
metadata:
  name: demo
  namespace: byom-lab
spec:
  modelID: Qwen/Qwen2.5-0.5B-Instruct
  revision: "${byomRevision}"
  maxModelLen: 4096
  maxSequences: 4`, 'yaml'],
    ],
  },
  45: {
    guide: [
      "Reject other resource names or namespaces and unapproved pairs with a clear reason before touching a running graph. Never forward untrusted flags, image names, mount paths or remote code settings. Test a branch name, an unlisted commit and a second resource.",
    ],
    sources: [4],
  },
  46: {
    guide: [
      "Turn Day 40’s graph into a deterministic renderer. Resolve the profile and hash the normalized spec, snapshot, image and runtime configuration. Set a controller owner reference and label the child with its parent UID and target digest. Use a stable child name for the single slot.",
    ],
    sources: [6],
  },
  47: {
    guide: [
      "Watch ModelDeployment and owned DGDs. Use the installed DGD version with typed bindings or an unstructured client. Restrict the controller to the sandbox namespace. Grant writes to the child and parent status, plus only the reads and coordination permissions it needs. Let Dynamo manage its own pods and Services.",
    ],
    sources: [6],
  },
  48: {
    guide: [
      "Test the accepted case with a fake admission decision. Wire in real memory checks on Day 55. In GPU mode render a DGD instead of the mock Pod. If the child is missing, create it once. On AlreadyExists, refetch and verify ownership. If the digest matches, observe it without rewriting it. Refuse a foreign owner. Requeue while pending and re-read on conflicts. Defer changes to a live profile until Day 58.",
      "Check the current child UID and digest, generation and readiness. Probe discovery and a short completion against the intended frontend. Before committing status, re-read the parent and discard stale observations. Compare status before patching to avoid a watch loop.",
    ],
    sources: [4, 6],
  },
  49: {
    guide: [
      "Use envtest for API schema and status tests. It runs an API server and etcd. You must simulate DGD status there. Save a failing case that leaves a previously healthy profile active and creates no new graph.",
      "Reconcile twice against the same input. Count creates and updates on each pass. Simulate a stale Ready event, a conflict and a manager restart after creation.",
    ],
    sources: [4],
  },
  52: {
    guide: [
      "Inspect the approved checkpoint. For grouped-query attention, multiply two caches × layers × KV heads × head dimension × bytes per element. Use the KV head count, even when many query heads share a key and value.",
      "Round the maximum total tokens per sequence up to the cache block size and multiply by maxSequences. Count prompt and generated tokens together. Use checked integer arithmetic and validate context length and dtype against the catalog.",
    ],
    sources: [5],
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
    ],
  },
  53: {
    guide: [
      "Add actual loaded weight bytes, a runtime allowance for activations, CUDA graphs and workspace, and a safety reserve. Compare the result with the configured device fraction. Keep the GPU exclusively assigned. Refuse unknown profiles and hold deployment if another workload occupies the slot.",
    ],
    sources: [5],
  },
  55: {
    guide: [
      "Replace the fake admission decision before enabling the DGD path. Run the policy tests first. In the dedicated sandbox, install your CRD, then dry-run the sample. Keep the controller stopped until Day 56.",
      "Test exact fit, one block over budget, a partially filled block, zero inputs, integer overflow, an unknown revision and an occupied GPU. Assert early rejection leaves the healthy DGD unchanged. On CPU alone, mark these results as policy tests.",
    ],
    sources: [5, 6],
    blocks: [
      ['After implementing internal/admission · run table tests', `(
cd "$HOME/byom/operator" || exit 1
go test ./internal/admission -v -count=1
)`],
      ['Ubuntu · after implementation, test and install the CRD in the sandbox', `(
set -eu
cd "$HOME/byom/operator"
make generate manifests test
${byomSandbox}
make install
kubectl -n byom-lab apply --dry-run=server -f config/samples/demo.yaml
)`],
    ],
  },
  56: {
    guide: [
      "Run one controller Pod with namespace-scoped permissions and in-cluster DNS. Confirm no local copy is running. After the first graph serves, restart the controller and verify the same DGD UID still serves.",
      "Use the last two commands from Day 41 with the new frontend Service. Save the completion alongside the parent and graph UIDs. Verify a second reconcile makes no writes. Removing the parent should eventually remove only its owned graph. Test deletion in the sandbox and recreate demo for Day 57. For a CPU replay, inject graph observations and report the stream as untested.",
    ],
    sources: [6],
    blocks: [
      ['Ubuntu · after deploying your controller, request the first graph', `(
set -eu
cd "$HOME/byom/operator"
${byomSandbox}
kubectl -n byom-lab apply -f config/samples/demo.yaml
kubectl -n byom-lab get modeldeployments,dynamographdeployments,pods
kubectl -n byom-lab get dynamographdeployments \\
  -o 'custom-columns=NAME:.metadata.name,UID:.metadata.uid,OWNER:.metadata.ownerReferences[0].uid'
kubectl -n byom-lab get modeldeployment demo -o jsonpath='{.status}'
)`],
    ],
  },
  57: {
    guide: [
      "Extend the Day 15 Go gateway. Start with one replica and the existing client alias, lab. Resolve the verified active frontend Service inside the namespace. Expose GET /v1/models and POST /v1/chat/completions. Map lab to the correct served ID and forward streaming chunks promptly. Keep access private.",
      "Use a slow fake upstream in Go tests to hold all four slots, time out a call, disconnect and verify the counter returns to zero. Then deploy the gateway, name its Service byom-gateway with port 8080, and repeat with the live worker. Check the status code and first content separately.",
    ],
    sources: [7],
    blocks: [
      ['Ubuntu · keep the gateway tunnel open', `(
${byomKube}
kubectl -n byom-lab port-forward --address 127.0.0.1 svc/byom-gateway 18102:8080
)`],
      ['Second Ubuntu shell · inspect all attempted requests', `(
${byomDir}
${byomProbe} --port 18102 --model lab --requests 12 --concurrency 8
)`],
    ],
  },
  58: {
    guide: [
      "Publish liveness independently of model readiness. Use a generation-specific route and a drain acknowledgement with the active stream count. On lost state, stay closed until a verified route is available. Keep a reachable maintenance response even while the upstream is unavailable.",
      "Persist the last verified full profile, target digest, generation, phase and deadline before starting a swap. Validate the candidate against the catalog and capacity first. Invalid input should leave A serving without a drain.",
    ],
    sources: [7, 8],
  },
  59: {
    guide: [
      "Tell the gateway to stop accepting new work. Await the correct drain acknowledgement and zero active streams, with a bounded deadline. Finish or explicitly cancel outstanding calls. Delete only the owned graph using a UID precondition. Wait for its worker pod to terminate and the device to become available.",
    ],
    sources: [8],
    blocks: [
      ['Recovery contract · turn each arrow into a Go test', `A ready  →  admission rejected      →  A stays ready
A ready  →  drain  →  release A    →  load B  →  probe B  →  B ready
B failed →  save failed digest     →  release B
         →  restore A  →  probe A  →  A ready, B blocked
A failed during restore            →  degraded, gateway closed`, 'text'],
    ],
  },
  60: {
    guide: [
      "Start the candidate graph from the recorded profile. Check the new UID, model identity and a real completion before opening traffic. If B succeeds, mark it active and retain a known-good snapshot. Ignore stale success from A and re-evaluate any newer desired generation.",
    ],
    sources: [8],
  },
  61: {
    guide: [
      "For a failure drill, make an otherwise admitted sandbox candidate fail its readiness probe. On deadline, persist the failed digest before cleanup. Drain and release B, recreate A from its saved profile and probe it before reopening. Expose the failed request in status while A serves.",
    ],
    sources: [8],
    blocks: [
      ['Ubuntu · watch status while you change the sample in another shell', `(
${byomKube}
kubectl -n byom-lab get modeldeployment demo --watch \\
  -o 'custom-columns=GEN:.metadata.generation,SEEN:.status.observedGeneration,PHASE:.status.phase,ACTIVE:.status.activeProfile.revision,FAILED:.status.failedDigest'
)`],
    ],
  },
  62: {
    guide: [
      "Use a stable digest of the requested profile. Reconcile it again after restoring A and after a restart. Track restoration attempts separately so a broken fallback cannot loop forever.",
    ],
    sources: [8],
  },
  63: {
    guide: [
      "Run one successful change, one rejection before draining and one failed startup with restoration. A changed context limit can test a profile swap. For a model replacement claim, use distinct verified model snapshots. Check that B stays blocked. Keep the timeline for the restart tests in Week 11.",
    ],
    sources: [8],
  },
  65: {
    guide: [
      "Expose counters for admission decisions, gateway outcomes and rollback attempts. Add histograms for request time and phase durations. Scrape the gateway, controller, Dynamo and vLLM with Prometheus. Inspect their actual metric names. Use DCGM Exporter where supported or sample nvidia-smi separately. Graph errors, in-flight work, GPU memory and latency in Grafana.",
    ],
    sources: [9],
  },
  76: {
    guide: [
      "Compare today’s restore with the two earlier restart points. Resume from recorded state. Suppress retries of the same failed digest until the spec changes or an explicit retry is requested. Bound restore attempts and leave a visible degraded condition if both versions fail.",
    ],
    sources: [8],
  },
  78: {
    guide: [
      "Start the report with a commit, hardware, versions, exact model ID and revision. Fix one prompt, output cap and concurrency schedule. Define first content, completed stream, rejection and timeout. Keep each path’s raw results in its own directory.",
    ],
    sources: [9],
  },
  79: {
    guide: [
      "The client sends one fixed prompt, uses fresh HTTP connections and exits nonzero if any request fails. It stores observations locally. Percentiles use completed streams. Throughput uses their reported tokens divided by total wall time. Serial samples start at least one second apart and slow calls extend the gap. A lost tunnel is a separate failure.",
    ],
    sources: [9],
  },
  80: {
    guide: [
      "Drain the gateway and retire your test ModelDeployment. Wait for its worker to exit and confirm the GPU is free before starting direct vLLM on 18100. Stop that server and check VRAM before recreating demo. Measure the same graph through its frontend on 18101 and the gateway on 18102. Reuse the setup from Days 13, 41, 56 and 57.",
      "Run the block once for each port. Match checkpoint, vLLM version, memory limits, warmup and client location where possible. Start with one warmup and 20 attempts at concurrency 1 and 4. Repeat three times. Record rejected calls and port-forward overhead.",
    ],
    sources: [9],
    blocks: [
      ['Ubuntu · repeat for each matched path and profile', `(
set -eu
${byomDir}
printf 'Local port (18100 direct, 18101 frontend, 18102 gateway): '
IFS= read -r port
case "$port" in 18100|18101|18102) ;; *) exit 1 ;; esac
printf 'Model ID from /v1/models: '
IFS= read -r model
test -n "$model"
run=$(mktemp -d "results/path-$port.XXXXXX")
echo "$run"
${byomProbe} --port "$port" --model "$model"
for trial in 1 2 3; do
  for c in 1 4; do
    file="$run/trial-$trial-c$c.jsonl"
    ${byomProbe} --port "$port" --model "$model" --requests 20 --concurrency "$c" > "$file" ||
      echo "Check failed attempts in $file"
    tail -1 "$file"
  done
done
)`],
    ],
  },
  81: {
    guide: [
      "Time a first deployment with uncached weights separately from a restart with local weights. Record image pull and model staging independently. Use disposable storage for a cold run. Leave shared caches intact. Collect request-to-ready, request-to-first-completion and replacement times.",
    ],
    sources: [9],
  },
  82: {
    guide: [
      "Start serial probes through the stable gateway. Record the event time on the same host. In the isolated namespace, interrupt only a disposable worker, restart your controller, request an oversized profile and trigger Day 61’s failed candidate. Run one drill at a time and let the service recover between trials.",
      "Report event to first successful completion, the last-good to next-good gap and attempts by outcome. Both timings depend on sample spacing. State the actual interval, timeouts and run count. Attribute a restarted worker to the layer that replaced it. Include a reproducible commit and sanitize the report.",
    ],
    sources: [9],
    blocks: [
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
)`],
    ],
  },
  83: {
    guide: [
      "Calibrate the estimate against startup logs for available KV tokens and observed peaks under load. vLLM may reserve a larger cache pool up front. Never add the same pool twice. Log estimated and observed values separately.",
      "Summarize attempts, failures and completed streams for every run. Show the spread across repeats. Explain any differences in image, model configuration, prompt, tunnel or cache state before comparing paths.",
    ],
    sources: [5, 9],
  },
  84: {
    guide: [
      "Attach the raw trial IDs, a sanitized reproduction command and your interpretation. Label each result as a mock, simulation or hardware measurement. Leave untested cases visibly open.",
    ],
    sources: [9],
  },
};

function byomEstimate(context, sequences) {
  // Illustrative BF16 Qwen2.5-0.5B. A catalog profile supplies actual values in Go.
  const bytes = 2 * 24 * 2 * 64 * 2;
  const kv = Math.ceil(context / 16) * 16 * sequences * bytes / 2**30;
  const fixed = 1 + 3 + 2, cap = 24 * .70;
  return { kv, fixed, cap, total: fixed + kv, fits: fixed + kv <= cap };
}
