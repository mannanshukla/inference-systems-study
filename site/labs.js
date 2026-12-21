const post=`curl -i -H 'Content-Type: application/json' --data-binary @request.json http://127.0.0.1:19101/v1/chat/completions`;
const ctx=`cd ~/byom
export KUBECONFIG="$HOME/byom/kind.config"
k() { kubectl --context kind-byom -n byom "$@"; }
kubectl config current-context`;
const infraSetup=()=>`<p>Open two SSH sessions to Raman. Use Python 3.9+, curl and a new directory. The fixture binds only to loopback. Keep the existing model on 8000 running.</p>
<a href="tools/byom.zip" download>Download the complete starter ↓</a>
${snippet('A · one-time setup on Ubuntu',`(
 set -eu
 mkdir "$HOME/byom"
 cd "$HOME/byom"
 curl -fsSL https://inference-systems-study.spwt.app/tools/byom.zip -o starter.zip
 echo '4d68b0b5a129b07c502918f986b8bc0a02eb2bba1126bf177533abf582ab3e57  starter.zip' | sha256sum -c -
 python3 -m zipfile -e starter.zip .
 git init
)`)}
<p>If ~/byom already exists, the installer stops. Reuse your existing checkout. Inspect worker.py before starting it. The supplied Python server returns canned responses without loading weights.</p>
${snippet('A · see the failing test, then start the mock',`cd ~/byom
python3 -m unittest -v
python3 worker.py`)}
${snippet('B · send a valid chat request',`cd ~/byom
${post}`)}
<p>Expect HTTP 200 and revision v1. Now edit chat() in worker.py. Before computing the reply, reject a missing, non-list or empty messages field with status 400 and an error object.</p>
${snippet('B · verify your change',`python3 -m unittest -v
git status --short`)}
<p>All four tests should pass. Restart the mock with Ctrl+C in A and run python3 worker.py again. Send the valid request again, then try the empty input below. Save your own code change in Git.</p>
${snippet('B · expect HTTP 400',`curl -i -H 'Content-Type: application/json' -d '{"model":"lab","messages":[]}' http://127.0.0.1:19101/v1/chat/completions`)}`;
function infraLab(i,d){
if(d===1)return infraSetup();
let commands=[
`ss -ltnp | grep 19101
curl -i http://127.0.0.1:19101/ready
${post}
python3 probe.py -n 30 > baseline.csv
head baseline.csv`,
`getent hosts localhost
curl -sS -o /dev/null -w 'connect=%{time_connect} first=%{time_starttransfer} total=%{time_total}\\n' -H 'Content-Type: application/json' --data-binary @request.json http://127.0.0.1:19101/v1/chat/completions
nvidia-smi
curl -fsS http://127.0.0.1:8000/v1/models`,
`# First time only
mkdir gateway && cd gateway && go mod init lab.local/gateway
# After implementing the gateway, inside gateway/
go test -race ./...
go run .`,
`cd ~/byom/planner
go test -v ./...
go test -run TestPlan/oversize -v`,
`cd ~/byom
python3 -c 'import sqlite3; print(sqlite3.sqlite_version)'
python3 -m unittest -v test_ledger`,
`docker build -t byom-worker:v1 .
export KUBECONFIG="$HOME/byom/kind.config"
kind create cluster --name byom --kubeconfig "$KUBECONFIG"
kubectl --context kind-byom create namespace byom
kind load docker-image byom-worker:v1 --name byom`,
`mkdir operator && cd operator &&
kubebuilder init --domain lab.local --repo lab.local/operator &&
kubebuilder create api --group serving --version v1alpha1 --kind ModelDeployment --resource --controller`,
`nvidia-smi --query-gpu=name,memory.total,memory.used,memory.free --format=csv
cat catalog.json
(cd planner && go test -v ./...)`,
`k get modeldeployments,pods -w`,
`k auth can-i list pods
k get networkpolicies
k get events --sort-by=.metadata.creationTimestamp
curl -fsS http://127.0.0.1:19103/metrics`,
`python3 replicas.py --write AB --read C
python3 replicas.py --write AB --read BC
python3 replicas.py --write A --read AB`,
`python3 probe.py --port 19100 -n 100 > steady.csv
head steady.csv`,
`git status --short
git diff --stat
python3 -m unittest -v
(cd planner && go test ./...)
(cd gateway && go test -race ./...)
(cd operator && make test)`
];
let hints=[
'Run one mock in shell A. Stop only that process with Ctrl+C before changing revisions. Try python3 worker.py --revision v2 or --revision broken. Restore v1 after each exercise.',
'Use python3 worker.py --delay-ms 500 to simulate latency. Only run python3 stream_probe.py --on-host if the service on port 8000 lists the alias lab. It sends a small real generation request. Otherwise record mock timings only.',
'Install Go 1.22+ and a C compiler for race tests. Write the gateway yourself using net/http and httptest. Start with a fixed upstream of http://127.0.0.1:19101 and a loopback listener on 19100. The starter has no gateway yet.',
'The starter has 12 table-driven Go tests. Three already pass. Keep the baseline tests unchanged and add edge cases. Run the full suite after every transition.',
'Create ledger.py and test_ledger.py in the repository root. Use a fresh temporary database per test. Use BEGIN IMMEDIATE or guarded writes and verify row counts. Never store cluster credentials in SQLite.',
'Install Docker, kind and kubectl. Write the Dockerfile first. Copy only worker.py and catalog.json, run as a non-root user and use python worker.py --container inside the Pod. Run setup once. This cluster uses CPU fixtures only.',
'Follow the Kubebuilder quick start for prerequisites. Use the generated module’s Go version. Scaffold once in a new folder. Inspect generated resources and point the manager only at the kind-byom context.',
'Keep the controller on the host and start with synthetic measurements. For the optional vLLM adapter, match the served name in the models listing, send the smoke request using that name and verify its response model. Keep the public alias lab in the gateway. Reserve 3072 MiB of 24576 MiB and subtract unrelated usage. Test the equality boundary. Do not schedule real GPU Pods on an occupied card.',
'Run the controller locally. Give the gateway a loopback-only admin port 19103. For the mock, use a supervised port-forward on 19102 to the active Pod. Reconnect after UID changes. Place deadlines on probes.',
'Implement /metrics before fetching it. Check permissions for the service account separately from your own user. Use the private kind cluster for policy experiments.',
'The register script is a toy, separate from the real API server. Compare its results with the simulator. For process failures, stop only the foreground manager and restart it in the same lab context.',
'The supplied probe is serial. Extend it for fixed-rate arrivals before interpreting outage duration. Use a new filename per run. Run the gateway on 19100 and keep CPU and real model data separate.',
'Run each check from a clean checkout with dependencies installed. Verify your README includes both the CPU-only path and the limits on any GPU evidence.'
];
return `<p>${hints[i]}</p>${i===2?ext(['Install Go','https://go.dev/doc/install']):''}
${i>=6&&i<=9?snippet('First in each SSH session · expect kind-byom',ctx):''}
${snippet('Week '+(i+1)+' · from ~/byom · run relevant lines only',commands[i])}
${i===2?snippet('Separate shell · after implementing routing', 'cd ~/byom\npython3 probe.py --port 19100 -n 10'):''}
${i===3?'<a href="#project">Try a failed rollout in the simulator →</a>':''}
${i===5?snippet('Each new shell after setup',ctx)+snippet('After writing your manifests · use a second shell for curl',`k apply -f deployment.yaml
k apply -f service.yaml
k get deploy,rs,pods,svc,endpointslices
k port-forward service/worker 19102:80`)+snippet('Verify through the forward',post.replace('19101','19102')):''}
${i===6?snippet('From operator/ after importing lab.local/modelrollout',`go mod edit -replace lab.local/modelrollout=../planner
go mod tidy
make generate manifests
# Review the CRD and RBAC before installation
test "$(kubectl config current-context)" = kind-byom && make install && make run`)+snippet('After retiring the old lab Deployment · new shell with k defined',`k apply -f - <<'YAML'
apiVersion: serving.lab.local/v1alpha1
kind: ModelDeployment
metadata:
  name: demo
spec:
  modelID: lab
  revision: v1
YAML
k get modeldeployments,pods`):''}
${i===8?snippet('Second shell · after implementing rejection and recovery',`k patch modeldeployment demo --type merge -p '{"spec":{"revision":"broken"}}'`):''}
${i===10?'<a href="#quorum">Open the replica simulator →</a>':''}`
}
