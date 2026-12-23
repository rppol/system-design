# MLOps

An MLOps or ML platform engineer runs the models that other people train, and builds the platform for it. The person knows which version answers, can bring an old one back, and notices when the answers go wrong. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [SRE and DevOps](../sre_and_devops/sre_and_devops.md).

- No published level guide for this title was found. The general expectations come from the reliability engineer guide of Dropbox (IC1, IC2, IC3, IC5, IC6). The expectations of the field come from job posts, each one the text of a single company in December 2026. Reddit has the same role at two levels. The match with the level names here is the author's.
- A recruiter finds four different jobs behind this title, so read the duties in the post ([KORE1](https://www.kore1.com/mlops-interview-questions-2026/), guide from a recruiter that earns a fee, 2026-12).
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates. No step needs a GPU.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | Defined tasks in serving and testing models | A model service where each answer names its version, and an old version returns in a minute |
| Mid | Well-scoped platform features, from design to monitoring | One feature that a model team uses, and wrong answers found while all health checks were green |
| Senior | Platform projects from design to improvement in production | A release path that two or more model teams use alone |
| Staff | The architecture of the ML platform for complex projects | Two other teams that changed their work because of a written direction |
| Principal | Platform capabilities that many teams adopt | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- The person knows the basics of operating systems or networks, debugs simple problems, and automates simple tasks ([Dropbox IC1](https://dropbox.github.io/dbx-career-framework/ic1_reliability_engineer.html)).
- One SambaNova post for new graduates asks for a bachelor's degree, strong Python, basic systems design, PyTorch, and a serving framework such as vLLM. The person builds inference features and endpoints, writes tests for accuracy, and debugs latency and reliability ([SambaNova](https://sambanova.ai/sambanova-available-positions/?gh_jid=6224938004)).
- The lowest level in the guide of the recruiter has three years of experience. So prepare for an SRE or backend interview too, and look for a team with models in production.

### Steps to new graduate

The build takes about 32 hours, on top of the server and the coding practice of [SRE and DevOps](../sre_and_devops/sre_and_devops.md#first-project-to-new-graduate). Plan 300 to 600 with all practice.

1. **Train a small model** (6 hours): the minutes of a taxi ride from its distance, hour, and zones, with 50,000 rows of the [New York taxi trips](https://www.nyc.gov/site/tlc/about/tlc-trip-record-data.page). Keep the next month apart.
2. **Put it behind an address** (8 hours): a service that loads one version, and logs each input, answer, and version.
3. **Record each version** (6 hours): the data hash, the commit, the packages, the random seed, and the score. Read [Versioning: Reproducibility manifest](../../mlops/artifact_versioning_and_lineage/artifact_versioning_and_lineage.md).
4. **Add a gate** (8 hours): a release compares the candidate with the running model and can refuse it. Read [Model Registry: The promotion gate](../../mlops/model_registry_and_packaging/model_registry_and_packaging.md).
5. **Go back** (4 hours): one command brings the old version back, and a test shows the same old answers.
6. **Find faults on a Linux server** and practice scripts, as in [SRE and DevOps](../sre_and_devops/sre_and_devops.md#first-project-to-new-graduate).
7. **Practice the rounds and apply**, also for general software engineer posts. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Getting the interview](../getting_the_interview/getting_the_interview.md).

### Evidence of a new graduate

- From one old answer, the model, the data, and the code are found in five minutes.
- That version was built again, and it gives the same answers to 100 requests.
- The release refused a model that is worse on a fixed test.
- One command brought the old version back in one minute.

### Reasons people stay at first project

- They can train a model and never ran one for other people (author's advice).
- Few entry posts exist. Platform engineer posts had an entry share of 2.9% in US posts of spring 2026 ([Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/)).

### Sources for new graduate

- [Dropbox IC1 reliability engineer](https://dropbox.github.io/dbx-career-framework/ic1_reliability_engineer.html) (level guide, 2026-12)
- [SambaNova, ML infrastructure engineer, new graduate](https://sambanova.ai/sambanova-available-positions/?gh_jid=6224938004) (official post of one company, 2026-12)
- [MLOps interviews, KORE1](https://www.kore1.com/mlops-interview-questions-2026/) (guide from a recruiter that earns a fee, 2026-12)
- [Entry level posts, Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/) (data, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- The person debugs system problems, finds bottlenecks, and reduces toil with automation ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_reliability_engineer.html)).
- One Reddit post asks for three to four years. The person owns well-scoped platform features from design to monitoring, with guidance on scope, and learns the needs of ML engineers ([Reddit](https://job-boards.greenhouse.io/reddit/jobs/8486997)).
- Interviews: the recruiter suggests three talks. One is on which model runs and how it is replaced, one on a real fault, and one on an own system.

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Own one feature that a model team uses**, from design to monitoring, with a number from before and after.
2. **Compare live data with training data** (6 hours): one page with each input and answer next to the training data. Read [Monitoring: Signal classes](../../mlops/production_quality_monitoring_and_drift/production_quality_monitoring_and_drift.md).
3. **Practice silent faults** (11 hours): a friend hides one of eight, such as kilometers in place of miles, or an old model under the new name. Do five rounds of 45 minutes, and bring back good answers before the search for the cause.
4. **Practice the release of a model** (17 hours): four designs of 45 minutes aloud. Start with a fraud model whose true result comes after 45 days. Read [Delivery: Deployment strategy matrix](../../mlops/progressive_delivery_for_model_servers/progressive_delivery_for_model_servers.md) and [AI Release Pipeline](../../mlops/case_studies/design_an_ai_release_pipeline.md).
5. **For another company, practice the rounds**. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a mid engineer

- A model team uses the feature, and the person who owns it can show its number from before and after.
- In a drill, all health checks stayed green, and a number showed which answers are wrong and since when. Good answers returned before the cause was known.
- In a release design of 45 minutes, an engineer confirms four points: the time of the true result came first, a copy of the traffic and a small share of users are told apart, one signal stops the release, and the rule for skipping the gate is written.

### Reasons people stay at new graduate

- They watch the servers and never the answers (author's advice).
- Promotions follow evidence of work at the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- [Dropbox IC2 reliability engineer](https://dropbox.github.io/dbx-career-framework/ic2_reliability_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Reddit, ML platform engineer](https://job-boards.greenhouse.io/reddit/jobs/8486997) (official post of one company, 2026-12)
- [MLOps interviews, KORE1](https://www.kore1.com/mlops-interview-questions-2026/) (guide, 2026-12)

## Mid to senior

### Expected of a senior engineer

- The person improves the reliability and efficiency of an important system with its owners, and decides which risk to fix first ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_reliability_engineer.html)).
- The senior version of the Reddit post asks for five or more years. The person owns projects from technical design through launch and monitoring to further improvement ([Reddit](https://job-boards.greenhouse.io/reddit/jobs/8486996)). The words "well-scoped" and "with guidance" are gone.

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours.

1. **Watch two model releases** (6 hours): each step, its wait, and its owner.
2. **Choose what to buy, build, and leave** (8 hours). Read [ML Platform: What not to build](../../mlops/ml_platform_architecture_and_build_vs_buy/ml_platform_architecture_and_build_vs_buy.md).
3. **Write the design, and lead its build**. Read [Design Docs](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
4. **Move two model teams**: one release by each, while the builder only watches.
5. **Write the result** (2 hours): the days from a finished model to production, from before and after.
6. **Lead one model incident or its review**. Read [AI Incidents: First 15 minutes](../../mlops/ai_incident_response_and_reliability/ai_incident_response_and_reliability.md).
7. **Practice capacity** (19 hours): the number of GPUs for a load, the loss of one zone, and the start time of a new copy, in four designs aloud. Start with [an ML platform](../../devops/case_studies/design_ml_platform_infrastructure.md). Read [Inference Capacity: Capacity arithmetic](../../mlops/inference_autoscaling_and_capacity_planning/inference_autoscaling_and_capacity_planning.md) and [Model Loading: The arithmetic](../../mlops/model_storage_loading_and_cold_start/model_storage_loading_and_cold_start.md).
8. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). For another company, read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- Two or more model teams release on the path that this person led, without help.
- The days from a finished model to production are known from before and after.
- The manager agrees in writing that this person led it.
- In a capacity design of 45 minutes, an engineer confirms four points: the requests and the longest wait came first, the number of GPUs is calculated and one rate is measured, the loss of one zone is covered, and users get something while a new copy starts.

### Reasons people stay at mid

- They build a platform that no model team asked for (author's advice).
- More work of the same size does not show the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for senior

- [Dropbox IC3 reliability engineer](https://dropbox.github.io/dbx-career-framework/ic3_reliability_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Reddit, senior ML platform engineer](https://job-boards.greenhouse.io/reddit/jobs/8486996) (official post of one company, 2026-12)

## Senior to staff

A staff reliability engineer defines the main reliability targets of an area and drives its strategy ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_reliability_engineer.html), level guide, 2026-12). One Stripe post for a staff engineer on its ML platform asks for ten or more years. The person owns the architecture of large projects, sets direction where the needs are unclear, and leads work of several teams ([Stripe](https://stripe.com/jobs/search?gh_jid=7939868), official post of one company, 2026-12).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal engineer owns goals of the whole organization or company ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_reliability_engineer.html), level guide, 2026-12). One Roblox post for a principal engineer on its ML platform asks for capabilities that many teams adopt, a full and shared GPU fleet, success metrics that improve each quarter, and help for senior engineers ([Roblox](https://careers.roblox.com/jobs/7872401?gh_jid=7872401), official post of one company, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
