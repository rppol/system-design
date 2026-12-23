# SRE, DevOps, and platform

These engineers keep systems up, make releases safe, and build the tools that other engineers use. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it.

- Three names share this path. SRE interviews weigh reliability targets and incidents, DevOps interviews weigh pipelines and infrastructure tools, and platform interviews weigh internal tools for engineers ([Design Gurus](https://www.designgurus.io/blog/devops-vs-sre-vs-platform-engineer-interview), guide that sells a course, 2026-12). Companies mix the names, so read the duties in the post.
- The expectations come from three published level guides: the reliability engineer guide of Dropbox (IC1, IC2, IC3, IC5, IC6), the site reliability engineer guide of GitLab, and the DevOps engineer guide of the UK government. The match with the level names here is the author's. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) maps the names of other companies.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | Simple automation, basic Linux and networks, and work from runbooks | A server that one command builds again, and faults found aloud |
| Mid | Repairs of system problems, and toil removed with automation | An accepted target for one service, and a runbook that another person used |
| Senior | The reliability of at least one important system improved, with its owners | One reliability problem of two or more teams removed, and an outage led |
| Staff | Reliability targets and strategy for a whole area | Two other teams that changed their work because of a written direction |
| Principal | The reliability of a whole company | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- The person knows the basics of operating systems, networks, or hardware, debugs simple system problems, and automates simple tasks. Code is clear and tested ([Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_reliability_engineer.html)).
- An associate has basic knowledge of tools such as Ansible, Terraform, Kubernetes, and Prometheus, and of Linux and networks. The person follows runbooks and improves them ([GitLab associate SRE](https://handbook.gitlab.com/job-description-library/engineering/infrastructure/site-reliability-engineer/)).
- A junior DevOps engineer helps to build under supervision ([UK government](https://ddat-capability-framework.service.gov.uk/role/development-operations-devops-engineer/)).
- Interviews: Google has practical code and scripts, Linux or networks, troubleshooting, and a design with machine counts, in one guide. Its second SRE track is close to software engineering. Meta often starts with a short quiz about Linux. It plans no design round for graduates, but some report an open design question.
- Openings are few. Platform engineer posts had the lowest entry share of all roles in a count of 20,867 US posts, with 2.9% ([Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/)).

### Steps to new graduate

The builds and drills take about 95 hours. With practice and mocks, plan 300 to 600.

1. **Serve one page** (13 hours): a program that saves notes, behind nginx, in a [Multipass](https://canonical.com/multipass/docs/latest/how-to-guides/install-multipass/) machine on a laptop, with 1 GB.
2. **Explain each layer** (12 hours): the output of commands for the name, the connection, the process, and its open files. Read [Networking: Diagnosing DNS](../../devops/networking_for_devops/networking_for_devops.md) and [Linux: Inspecting a process](../../devops/linux_and_os_fundamentals/linux_and_os_fundamentals.md).
3. **Practice code each week** (6 hours a week): four new problems, and two repeats of missed ones. Read the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).
4. **Write the server as code** (15 hours): one Ansible file, and a second run that changes nothing. Read [Configuration: Ansible playbook](../../devops/configuration_management/configuration_management.md).
5. **Delete the server and build it again with the old notes** (8 hours). Read [Shell: silently produced empty backups](../../devops/shell_scripting_and_automation/shell_scripting_and_automation.md).
6. **Put it online** (14 hours): a public server, and another one that checks it each minute. The [Google Cloud trial](https://docs.cloud.google.com/free/docs/free-cloud-features) gives 300 US dollars for 90 days, and needs a card. Delete the project afterwards.
7. **Write scripts on a large log** (14 hours): six scripts of 45 minutes, such as the busiest addresses in a log of 1 GB with broken lines. Read [Missing Semester: shell](https://missing.csail.mit.edu/2026/course-shell/).
8. **Find faults aloud** (19 hours): six rounds of 30 minutes on the broken Linux server in [Practice servers](practice_servers.md), then five servers from [SadServers](https://sadservers.com/scenarios).
9. **Practice the rounds and apply**, also for general software engineer posts. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Getting the interview](../getting_the_interview/getting_the_interview.md).

### Evidence of a new graduate

- The server was deleted, and one command built it again with its data in 15 minutes.
- It was online for 14 days with a check each minute, and the cause of each failure is known.
- In a 20-minute talk without AI, the author explained the path from the address to the process.
- A script, run only in the last ten minutes of 45, gives the right answer on a log of 1 GB with less than 100 MB of memory.
- On three days, a fault in a server was found and repaired in 30 minutes, with a prediction spoken before each command.

### Reasons people stay at first project

- Few posts exist at this level, as the count above shows. General software engineer posts are a wider way in: 14.3% of them were entry or junior in the same count.
- They know tools and cannot explain the layers below them (author's advice).

### Sources for new graduate

- [Dropbox IC1 reliability engineer](https://dropbox.github.io/dbx-career-framework/ic1_reliability_engineer.html), [GitLab SRE](https://handbook.gitlab.com/job-description-library/engineering/infrastructure/site-reliability-engineer/), and [UK government DevOps engineer](https://ddat-capability-framework.service.gov.uk/role/development-operations-devops-engineer/) (level guide, 2026-12)
- [Google](https://prepfully.com/interview-guides/google-site-reliability-engineer.md) and [Meta](https://prepfully.com/interview-guides/meta-production-engineer.md) rounds, Prepfully (guide, 2026-12)
- [Entry level posts, Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/) (data, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- The person debugs system problems, finds bottlenecks, and reduces toil with automation. The person begins to see how systems fail, and works with teams to lower the risk ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_reliability_engineer.html)).
- An SRE knows four technical areas in general and one in depth, responds to emergencies on call, plans and runs changes, and finds root causes ([GitLab SRE](https://handbook.gitlab.com/job-description-library/engineering/infrastructure/site-reliability-engineer/)).
- A DevOps engineer builds complex work without extra support, and removes what blocks delivery ([UK government](https://ddat-capability-framework.service.gov.uk/role/development-operations-devops-engineer/)).
- Dropbox gives 1.5 to 2 years as the typical time before this level ([promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html)).
- Interviews: Meta adds a design round, and asks for a safe update of many servers. One recruiter says that every SRE interview tests incident management ([KORE1](https://www.kore1.com/sre-interview-questions/)).

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Ask for one service** (1 hour): a release pipeline or an internal tool also counts. The manager and the owner agree.
2. **Propose a target** (6 hours): what the user notices, the numbers of 30 days, and the target. Read [SRE Principles: Defining an SLI](../../devops/sre_principles_and_slos/sre_principles_and_slos.md).
3. **Change the alerts**: list the alerts of a month with the action that each one caused, and delete those without one. Read [Alerting: A symptom alert](../../devops/visualization_and_alerting/visualization_and_alerting.md).
4. **Write the runbook** (4 hours): the checks in order, the first repair, and who to call. Then watch another person use it, and repair each stop. Read [Incidents: A runbook](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).
5. **Practice outages** (15 hours): five rounds of 45 minutes on the broken service in [Practice servers](practice_servers.md), and two rounds as a talk. Read [Incidents: Declaring an incident and Mitigation-first patterns](../../devops/incident_management_and_oncall/incident_management_and_oncall.md) and, if Kubernetes is new, [Kubernetes Objects](../../devops/kubernetes_workloads_and_objects/kubernetes_workloads_and_objects.md).
6. **Practice a fleet update** (19 hours): design the update of 5,000 servers in 45 minutes aloud. Do four: a kernel, a file for each web server, a new certificate, and [log collection](../../devops/case_studies/design_log_aggregation_pipeline.md). Read [Deployment: Cell- and wave-based rollout](../../devops/deployment_strategies/deployment_strategies.md) and [Fleet Upgrade: Wave schedule and Halt criteria](../../devops/case_studies/design_kubernetes_fleet_upgrade_program.md).
7. **For DevOps posts, add Terraform**. Read [Terraform: Reading the plan and Drift](../../devops/infrastructure_as_code_terraform/infrastructure_as_code_terraform.md).
8. **For another company, practice the rounds**. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a mid engineer

- A production service has a target that this person proposed, and its owner accepted it in writing.
- An alert follows what the user sees, and the number of useless alerts in a month is known from before and after.
- Another person used the runbook in a real case, without its author.
- In an outage drill of 45 minutes, the service answers again, users got a message in the first ten minutes, and the cause is right.
- In a fleet update, an engineer confirms four points: the servers in each wave and the total hours, the version of each server, the signal that stops the update with the way back, and what happens when the control system stops in the middle.

### Reasons people stay at new graduate

- They never led an outage (author's advice).
- They repair by hand, and the same problem returns. Dropbox expects automation in place of toil at this level.
- Promotions follow work at the next level over a longer time ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- [Dropbox IC2 reliability engineer](https://dropbox.github.io/dbx-career-framework/ic2_reliability_engineer.html), [promotion guidelines](https://dropbox.github.io/dbx-career-framework/promotion_guidelines.html), and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [GitLab SRE](https://handbook.gitlab.com/job-description-library/engineering/infrastructure/site-reliability-engineer/) and [UK government DevOps engineer](https://ddat-capability-framework.service.gov.uk/role/development-operations-devops-engineer/) (level guide, 2026-12)
- [Google](https://prepfully.com/interview-guides/google-site-reliability-engineer.md) and [Meta](https://prepfully.com/interview-guides/meta-production-engineer.md) rounds, Prepfully (guide, 2026-12)
- [SRE interviews, KORE1](https://www.kore1.com/sre-interview-questions/) (guide from a recruiter that earns a fee, 2026-12)

## Mid to senior

### Expected of a senior engineer

- The person improves the reliability and efficiency of at least one important system with the team that owns it, finds its largest risks, and decides what to fix first ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_reliability_engineer.html)).
- At the upper end, the person helps to define the reliability targets of the team, and finds patterns in incidents ([Dropbox IC4](https://dropbox.github.io/dbx-career-framework/ic4_reliability_engineer.html)).
- A senior SRE knows most technical areas, two of them in depth. The person leads projects with large gains in reliability or cost, plans capacity, and runs blameless reviews ([GitLab senior SRE](https://handbook.gitlab.com/job-description-library/engineering/infrastructure/site-reliability-engineer/)).
- A senior DevOps engineer makes deployments repeatable, scalable, and highly available, and coaches others ([UK government](https://ddat-capability-framework.service.gov.uk/role/development-operations-devops-engineer/)).
- Interviews: Google calls its design round NALSD. Its book says that sound reasoning matters more than the final number ([Google SRE workbook](https://sre.google/workbook/non-abstract-design/)).

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours.

1. **Find the problem** (6 hours): the causes behind the outages of one year, with the lost minutes of each. Pick a cause that no team owns. For DevOps or platform work, it can be slow releases, or a tool that each team builds again. Read [Scope and Impact](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md) and [Platform Engineering: Common Pitfalls](../../devops/platform_engineering_and_idp/platform_engineering_and_idp.md).
2. **Write the design** (15 hours): two options, the cost of each, and the way back. Read [Design Docs: Google's design doc anatomy](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Agree on the limit**: what stops when the error budget is empty, with a written yes from the product owner. Read [SRE Principles: Error-budget policy](../../devops/sre_principles_and_slos/sre_principles_and_slos.md).
4. **Bring two teams over**, and switch the old way off for them.
5. **Write the result** (2 hours): both numbers, the person's own part, and the name of each builder.
6. **Lead one outage**: decide and write, while another person is at the keyboard. Read [Incidents: Incident Command roles](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).
7. **Close the actions of the review** within 30 days, each with an owner and a date.
8. **Run a drill for others** (6 hours): 45 minutes from an old outage. A less senior engineer leads the repair. Read [Accelerating SREs to On-Call: Disaster Role Playing](https://sre.google/sre-book/accelerating-sre-on-call/).
9. **Practice design with machine counts** (30 hours): first the example of Google in its [workbook](https://sre.google/workbook/non-abstract-design/), then a card of speeds for disk, network, and memory, then six designs aloud. Start with [logs](../../devops/case_studies/design_log_aggregation_pipeline.md), [metrics](../../devops/case_studies/design_observability_platform.md), and [container images](../../devops/case_studies/design_container_registry.md). Read [Capacity Estimation: Latency Ladder](../../hld/capacity_estimation/capacity_estimation.md).
10. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). For another company, read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- Two or more teams use the change in production, with a number from before and after.
- An error budget or another written limit decided at least one release.
- The timeline of an outage with two or more teams shows what this person decided, and when.
- The review actions that would stop the outage next time are in production.
- A less senior engineer led the repair in a prepared drill.
- In a design of 45 minutes, an engineer confirms four points: the design began with one machine and its first limit, the machines of each part are counted aloud, the loss of one data center is covered, and a tenfold load or half the money changed the design.

### Reasons people stay at mid

- They are the best at repair, so each outage comes to them, and nobody else learns it (author's advice).
- The review has actions, and nobody closes them (author's advice).
- More work of the same size does not show the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for senior

- Dropbox [IC3](https://dropbox.github.io/dbx-career-framework/ic3_reliability_engineer.html) and [IC4](https://dropbox.github.io/dbx-career-framework/ic4_reliability_engineer.html) reliability engineer, and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [GitLab SRE](https://handbook.gitlab.com/job-description-library/engineering/infrastructure/site-reliability-engineer/) and [UK government DevOps engineer](https://ddat-capability-framework.service.gov.uk/role/development-operations-devops-engineer/) (level guide, 2026-12)
- [NALSD](https://sre.google/workbook/non-abstract-design/) and [drills](https://sre.google/sre-book/accelerating-sre-on-call/), Google (official, 2026-12)

## Senior to staff

A staff reliability engineer owns the definition of the main reliability targets in an area, finds patterns in incidents across the company, and drives the reliability strategy of important systems ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_reliability_engineer.html), level guide, 2026-12). At GitLab, a staff SRE proposes and drives changes of the architecture that affect the whole company ([GitLab](https://handbook.gitlab.com/job-description-library/engineering/infrastructure/site-reliability-engineer/), level guide, 2026-12).

A good design exercise for this path: a payment service runs in one region. If that region fails, payments return in five minutes, and nobody pays twice. Compare with [two regions](../../devops/case_studies/design_multi_region_dr_architecture.md).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal reliability engineer delivers a goal of the whole company in reliability, sets the strategy with directors, and defines the systems that the company needs for it ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_reliability_engineer.html), level guide, 2026-12). In the UK government guide, a principal DevOps engineer champions new technology and makes security, stability, and capacity part of each service ([UK government](https://ddat-capability-framework.service.gov.uk/role/development-operations-devops-engineer/), level guide, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
