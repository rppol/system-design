# SRE, DevOps, and platform

These engineers keep systems up, make releases safe, and build the tools that other engineers use. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it.

- Levels come from Google, Amazon, and Microsoft. The companies publish no official conversion, so the match comes from guides and from the titles in their job posts. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) has the sources and two more companies.
- Google and Amazon posts print a title and no level number, and most Microsoft posts print a career stage such as IC3. The match of a stage to a number is the author's. For a role with its own title, the numbers here follow the same step of the software engineer titles.
- Each expectation names its source. A job post is the text of one team in one company. Posts and guides of others stand beside the three companies where they say more, or where the three publish nothing.
- Three names share this path. SRE interviews weigh reliability targets and incidents, DevOps interviews weigh pipelines and infrastructure tools, and platform interviews weigh internal tools for engineers ([Design Gurus](https://www.designgurus.io/blog/devops-vs-sre-vs-platform-engineer-interview), guide that sells a course, 2026-12). Companies mix the names, so read the duties in the post.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| **First project** | Small programs without help, and a site with a database | A site that one other person uses |
| **New graduate**<br>Google L3<br>Amazon L4<br>Microsoft 59, 60 | Simple automation, basic Linux and networks, and work from runbooks | A server that one command builds again, and faults found aloud |
| **Mid**<br>Google L4<br>Amazon L5<br>Microsoft 61, 62 | Repairs of system problems, and toil removed with automation | An accepted target for one service, and a runbook that another person used |
| **Senior**<br>Google L5<br>Amazon L6<br>Microsoft 63, 64 | The reliability of at least one important system improved, with its owners | One reliability problem of two or more teams removed, and an outage led |
| **Staff**<br>Google L6<br>Amazon: no title<br>Microsoft 65, 66 | Reliability targets and strategy for a whole area | Two other teams that changed their work because of a written direction |
| **Principal**<br>Google L7, L8<br>Amazon L7, L8<br>Microsoft 67 to 69 | The technical direction of an organization or a division | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

A new graduate is Google L3 (Software Engineer, SRE), Amazon L4 (Systems Development Engineer I), and Microsoft 59 to 60 (Site Reliability Engineer). In December 2026, few Amazon posts had the title SRE in the author's search. Its Systems Development Engineer is the closest role, and has the same steps in its titles.

### Expected of a new graduate

- The scope is a defined task. Google L3 writes clean code and fixes bugs, with close mentorship. Amazon SDE I writes code for defined tasks, and is on call within the first year. Microsoft 59 works on tasks that somebody else scoped, and 60 begins to finish work without close supervision (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Microsoft post at stage IC2 describes the first level. The person learns how large systems and their layers depend on each other, tests basic changes, uses existing tools to repair problems with guidance from other engineers, and joins on-call rotations ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557007828)).
- One Amazon Systems Development Engineer post asks for one year of automation work, one modern language, and Linux. The person builds health checks, diagnosis, and repair features that lower manual work ([Amazon](https://www.amazon.jobs/en/jobs/10617389/systems-development-engineer)).
- No first level post for this work was found at Google in December 2026.
- Time before the next level: about 1.5 to 2 years at Google and at Amazon, and about two years at Microsoft from 59 to 61. A much longer stay can count against a person at Google and Amazon (Design Gurus).
- An associate has basic knowledge of tools such as Ansible, Terraform, Kubernetes, and Prometheus, and of Linux and networks. The person follows runbooks and improves them ([GitLab associate SRE](https://handbook.gitlab.com/job-description-library/engineering/infrastructure/site-reliability-engineer/)).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Microsoft, site reliability engineer IC2](https://apply.careers.microsoft.com/careers/job/1970393557007828), [Amazon, systems development engineer](https://www.amazon.jobs/en/jobs/10617389/systems-development-engineer) (official posts of one company each, 2026-12)
- [GitLab SRE](https://handbook.gitlab.com/job-description-library/engineering/infrastructure/site-reliability-engineer/) (level guide, 2026-12), for the list of tools
- [Google](https://prepfully.com/interview-guides/google-site-reliability-engineer.md) and [Meta](https://prepfully.com/interview-guides/meta-production-engineer.md) rounds, Prepfully (guide, 2026-12)
- [Entry level posts, Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/) (data, 2026-12)

## New graduate to mid

Mid is Google L4 (Software Engineer III, SRE), Amazon L5 (Systems Development Engineer II), and Microsoft 61 to 62 (Site Reliability Engineer II).

### Expected of a mid engineer

- The scope is a feature. At all three companies, this level owns one from design to launch without close supervision, and helps newer engineers. At Microsoft, 62 covers several related features (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google L4 post for SRE asks for two years of software development. The person writes and reviews system code, and finds the source of problems and their effect on service operation ([Google](https://www.google.com/about/careers/applications/jobs/results/135467478980403910-software-engineer-iii-site-reliability-engineering-compute-infrastructure)).
- One Amazon Systems Development Engineer II post asks for three years of software and two of design, with networks, storage, and operating systems. The person finds the root cause of problems across products ([Amazon](https://www.amazon.jobs/en/jobs/10575903/systems-development-engineer-ii-fo-support)).
- One Microsoft post at stage IC3 asks for two years. The person keeps services available, investigates complex failures on call, automates repeated work, forecasts capacity, and writes runbooks ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557078045)).
- Time before the next level: commonly two to three years at Google, two or more at Amazon, and two to four at Microsoft from 61 to 63. Google L4 and Amazon L5 have no limit, so many people stay longer (Design Gurus).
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
- They repair by hand, and the same problem returns. The Microsoft post above names automation of repeated work at this level.
- Promotions follow work at the next level over a longer time ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, Software Engineer III, SRE](https://www.google.com/about/careers/applications/jobs/results/135467478980403910-software-engineer-iii-site-reliability-engineering-compute-infrastructure), [Amazon, systems development engineer II](https://www.amazon.jobs/en/jobs/10575903/systems-development-engineer-ii-fo-support), [Microsoft, site reliability engineer II](https://apply.careers.microsoft.com/careers/job/1970393557078045) (official posts of one company each, 2026-12)
- [Google](https://prepfully.com/interview-guides/google-site-reliability-engineer.md) and [Meta](https://prepfully.com/interview-guides/meta-production-engineer.md) rounds, Prepfully (guide, 2026-12)
- [SRE interviews, KORE1](https://www.kore1.com/sre-interview-questions/) (guide from a recruiter that earns a fee, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Mid to senior

Senior is Google L5 (Senior Software Engineer, SRE), Amazon L6 (Sr. Systems Development Engineer), and Microsoft 63 to 64 (Senior Site Reliability Engineer).

### Expected of a senior engineer

- The scope is a system or a large project. Google L5 leads major projects, and is often the technical lead of a team. Amazon SDE III leads large projects, and needs influence outside the own team and documents that changed how others work. Microsoft 63 owns a system from end to end, and 64 often owns work of more than one team (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google L5 post for SRE asks for five years of software, three of large distributed systems, and two of leading projects. The person improves services in their whole life, from design advice and launch reviews to operation ([Google](https://www.google.com/about/careers/applications/jobs/results/82241001548063430-senior-software-engineer-site-reliability-engineering-technical-infrastructure)).
- One Amazon Sr. Systems Development Engineer post asks for four years of software and systems work, and for leading the design and deployment of complex solutions in production ([Amazon](https://www.amazon.jobs/en/jobs/10613624/senior-systems-development-engineer-aws-resilience)).
- One Microsoft post at stage IC4 defines indicators and targets, leads or supports the response to incidents, writes reviews with lasting repairs, and uses the numbers to choose the next work ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557078044)).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, senior software engineer, SRE](https://www.google.com/about/careers/applications/jobs/results/82241001548063430-senior-software-engineer-site-reliability-engineering-technical-infrastructure), [Amazon, senior systems development engineer](https://www.amazon.jobs/en/jobs/10613624/senior-systems-development-engineer-aws-resilience), [Microsoft, senior site reliability engineer](https://apply.careers.microsoft.com/careers/job/1970393557078044) (official posts of one company each, 2026-12)
- [NALSD](https://sre.google/workbook/non-abstract-design/) and [drills](https://sre.google/sre-book/accelerating-sre-on-call/), Google (official, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Senior to staff

Staff is Google L6 (Staff Site Reliability Engineer) and Microsoft 65 to 66 (Principal Site Reliability Engineer). Amazon has no staff title, and goes from L6 (senior) to L7 (Principal). Google L6 leads a large project or a whole product area, and reviews designs across teams. Microsoft 65 works across an organization, and settles technical disputes between teams (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for a staff SRE asks for eight years, and sets the technical strategy and roadmap of several quarters for one area ([Google](https://www.google.com/about/careers/applications/jobs/results/80431549006127814-staff-site-reliability-engineer-compute-runtimes-site-reliability-engineering)). One Microsoft post at stage IC5 defines the reliability strategy and the targets, leads the most complex incidents, and influences design in other organizations ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557043442)). Both are official posts, 2026-12.

A good design exercise for this path: a payment service runs in one region. If that region fails, payments return in five minutes, and nobody pays twice. Compare with [two regions](../../devops/case_studies/design_multi_region_dr_architecture.md).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

Principal is Google L7 to L8 (Senior Staff and Principal Engineer), Amazon L7 to L8 (Principal and Senior Principal), and Microsoft 67 to 69 (upper Principal Site Reliability Engineer, then Partner). Google L7 drives the technology strategy of a major part of the company, and L8 the direction of whole divisions. Amazon L7 sets the direction of an organization or a product area. Microsoft 67 affects a whole division, and Partner sets direction for major parts of the company (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). No post for a principal SRE above these levels was found at the three companies.

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.

