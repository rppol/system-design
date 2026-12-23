# SRE, DevOps, and platform: new graduate to mid

You work in a team that runs services or tools. At the end, others use your target and runbook, and you can pass a mid-level loop in practice. We estimate 100 to 250 hours for interview practice. The work proof takes months.

From another track, first pass "Server that you can rebuild" in [SRE: new graduate](entry.md).

## Target for one service

`sre-target` work

Pass when all three are true:

- A production service has a target that you proposed, and its owner accepted it in writing.
- An alert follows what the user sees. You have the number of useless alerts in a month before and after.
- Another person used your runbook in a real case without you.

Tasks:

1. **Ask for one service** (1 hour): a yes from your manager and the owner. A service of your old team, a release pipeline, or an internal tool also counts.
2. **Propose the target** (6 hours): one page with what the user notices, the numbers of 30 days, and the target. Read [SRE Principles: Defining an SLI](../../devops/sre_principles_and_slos/sre_principles_and_slos.md).
3. **Change the alerts** (at work): a list of last month's alerts with the action that each one caused. Ask the owner to delete those without one. Read [Alerting: A symptom alert](../../devops/visualization_and_alerting/visualization_and_alerting.md).
4. **Write the runbook** (4 hours): the checks in order, the first repair, and who to call. Read [Incidents: A runbook](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).
5. **Watch a person use it** (at work): a better version, with each stop repaired.

## Simulated outage

`sre-outage` timed, 45 minutes, AI off

Pass when all three are true on three days:

- The shop answers 200 again. You tried a quick way back before you studied why.
- In the first ten minutes you wrote to the users: what fails, since when, and when you write again.
- You named the cause, `answer.txt` agrees, and you said what stops it next time.

Tasks:

1. **Learn the order** (3 hours): a card for the first ten minutes. Read [Incidents: Declaring an incident and Mitigation-first patterns](../../devops/incident_management_and_oncall/incident_management_and_oncall.md). New to Kubernetes? Read [Kubernetes Objects](../../devops/kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md).
2. **Do five outages** (9 hours): five recordings on the cluster below, with the minutes without a 200. For the last two, a friend adds faults with `k` before each command, and reads those of an AI tool first.
3. **Do two as a talk** (3 hours): a friend or an AI chat hides a fault. You name each command and what you expect, and they say what it shows. Google does this, says one guide.

## Setup for the outage

Install Docker, `kubectl`, and [kind](https://kind.sigs.k8s.io/docs/user/quick-start/). All are free for personal use. On Windows, use WSL. Give Docker 4 GB of memory, our estimate: Kubernetes asks for [2 GB or more](https://kubernetes.io/docs/setup/production-environment/tools/kubeadm/install-kubeadm/). The setup ran on our Mac. Nobody tested the shop, the faults, or the other tasks.

```bash
mkdir -p outage-k8s && cd outage-k8s
k() { kubectl --context kind-outage "$@"; }
kind create cluster --name outage
k create deployment shop --image=stefanprodan/podinfo:7.1.0 --port=9898
k patch deployment shop -p '{"spec":{"strategy":{"type":"Recreate","rollingUpdate":null}}}'
k expose deployment shop --port=80 --target-port=9898
k run user --image=curlimages/curl -- sh -c 'while sleep 1; do curl -s -m 2 -o /dev/null -w "%{http_code}\n" http://shop; done'
cat > break.sh <<'END'
k() { kubectl --context kind-outage "$@"; }
faults=(
"k set selector service/shop app=shop2"
"k set resources deployment/shop --limits=memory=6Mi"
"k set image deployment/shop podinfo=stefanprodan/podinfo:7.1.9"
"k set env deployment/shop PODINFO_PORT=9999"
"k cordon outage-control-plane; k delete pod -l app=shop"
"k scale deployment/coredns -n kube-system --replicas=0"
)
f=${faults[RANDOM % ${#faults[@]}]}
echo "$f" > answer.txt
eval "$f" > /dev/null 2>&1
END
```

1. Work only with `k`. It cannot reach another cluster. kind changes the default of `kubectl`, so select your context again.
2. To see what the user gets, run `k logs user -f --timestamps`.
3. To break it, run `bash break.sh`.
4. After each session, run `kind delete cluster --name outage`. At the end, delete the folder and the `kindest/node` image.

## Update of 5,000 servers

`sre-fleet` timed, 45 minutes, AI off, scored by another person

Pass when an engineer confirms all four:

- You gave the servers in each wave, the wait after it, and the total hours.
- You know which server has which version.
- You named the signal that stops the update, and the way back.
- You said what happens when the control system stops in the middle.

Tasks:

1. **Study one rollout** (4 hours): one page with waves, waits, and stop signals. Read [Deployment: Cell- and wave-based rollout](../../devops/deployment_strategies/deployment_strategies.md) and [Fleet Upgrade: Wave schedule and Halt criteria](../../devops/case_studies/design_kubernetes_fleet_upgrade_program.md).
2. **Do four aloud** (12 hours): four recordings: a kernel update, a file for each web server, a new certificate, and [log collection](../../devops/case_studies/design_log_aggregation_pipeline.md).
3. **Get a score** (3 hours): a yes or a no for each pass line.

## The same in every track

- [Coding, mid](../base/rounds.md): `coding-mid`
- [Stories, mid](../base/rounds.md): `stories-mid`
- [Mock, mid](../base/rounds.md): `mock-mid`

## Two ways up

- Promotion: do "Ask for one service" this week.
- Change of company: start with the coding proof and the two timed proofs. If the post names Terraform or CI/CD, add [Terraform: Reading the plan and Drift](../../devops/infrastructure_as_code_terraform/infrastructure_as_code_terraform.md).

## Why people stop here

- They never led an outage. One recruiter says that each SRE loop asks about one.

## Sources

- Rounds: [Google](https://prepfully.com/interview-guides/google-site-reliability-engineer.md) and [Meta](https://prepfully.com/interview-guides/meta-production-engineer.md) (guide, 2026-12)
- [SRE interviews, KORE1](https://www.kore1.com/sre-interview-questions/) (guide from a recruiter that earns a fee, 2026-12)

Next: [SRE: mid to senior](senior.md)
