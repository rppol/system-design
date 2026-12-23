# MLOps

An MLOps or ML platform engineer runs the models that other people train, and builds the platform for it. The person knows which version answers, can bring an old one back, and notices when the answers go wrong. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [SRE and DevOps](../sre_and_devops/sre_and_devops.md).

- Levels come from Google, Amazon, and Microsoft. The companies publish no official conversion, so the match comes from guides and from the titles in their job posts. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) has the sources and two more companies.
- Google and Amazon posts print a title and no level number, and most Microsoft posts print a career stage such as IC3. The match of a stage to a number is the author's. For a role with its own title, the numbers here follow the same step of the software engineer titles.
- Each expectation names its source. A job post is the text of one team in one company. Posts and guides of others stand beside the three companies where they say more, or where the three publish nothing.
- A recruiter finds four different jobs behind this title, so read the duties in the post ([KORE1](https://www.kore1.com/mlops-interview-questions-2026/), guide from a recruiter that earns a fee, 2026-12).
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates. No step needs a GPU.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| **First project** | Small programs without help, and a site with a database | A site that one other person uses |
| **New graduate**<br>Google L3<br>Amazon L4<br>Microsoft 59, 60 | Defined tasks in serving and testing models | A model service where each answer names its version, and an old version returns in a minute |
| **Mid**<br>Google L4<br>Amazon L5<br>Microsoft 61, 62 | Well-scoped platform features, from design to monitoring | One feature that a model team uses, and wrong answers found while all health checks were green |
| **Senior**<br>Google L5<br>Amazon L6<br>Microsoft 63, 64 | Platform projects from design to improvement in production | A release path that two or more model teams use alone |
| **Staff**<br>Google L6<br>Amazon: no title<br>Microsoft 65, 66 | The architecture of the ML platform for complex projects | Two other teams that changed their work because of a written direction |
| **Principal**<br>Google L7, L8<br>Amazon L7, L8<br>Microsoft 67 to 69 | Platform capabilities that many teams adopt | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

A new graduate is Google L3 (Software Engineer, ML Infrastructure), Amazon L4 (SDE I), and Microsoft 59 to 60 (Software Engineer). The three companies post this work under software engineer titles, so those levels are shown.

### Expected of a new graduate

- The scope is a defined task. Google L3 writes clean code and fixes bugs, with close mentorship. Amazon SDE I writes code for defined tasks, and is on call within the first year. Microsoft 59 works on tasks that somebody else scoped, and 60 begins to finish work without close supervision (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google post for early careers in 2027 asks for a PhD. The person learns the systems for training and serving models from end to end, and finds and builds improvements of their efficiency ([Google](https://www.google.com/about/careers/applications/jobs/results/139786798740972230-software-engineer-ml-infrastructure-phd-early-career-2027)).
- No first level post for this work was found at Amazon or Microsoft in December 2026.
- Time before the next level: about 1.5 to 2 years at Google and at Amazon, and about two years at Microsoft from 59 to 61. A much longer stay can count against a person at Google and Amazon (Design Gurus).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, ML infrastructure, early career 2027](https://www.google.com/about/careers/applications/jobs/results/139786798740972230-software-engineer-ml-infrastructure-phd-early-career-2027) (official posts of one company each, 2026-12)
- [SambaNova, ML infrastructure engineer, new graduate](https://sambanova.ai/sambanova-available-positions/?gh_jid=6224938004) (official post of one company, 2026-12)
- [MLOps interviews, KORE1](https://www.kore1.com/mlops-interview-questions-2026/) (guide from a recruiter that earns a fee, 2026-12)
- [Entry level posts, Skillenai](https://www.cpapracticeadvisor.com/2026/08/06/top-tech-entry-jobs-are-data-analysts-and-software-engineers/188151/) (data, 2026-12)

## New graduate to mid

Mid is Google L4 (Software Engineer III, AI/ML infrastructure), Amazon L5 (SDE II or Machine Learning Engineer II), and Microsoft 61 to 62 (Software Engineer II).

### Expected of a mid engineer

- The scope is a feature. At all three companies, this level owns one from design to launch without close supervision, and helps newer engineers. At Microsoft, 62 covers several related features (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google L4 post for cloud infrastructure asks for two years of Python or C++, and one of machine learning from end to end ([Google](https://www.google.com/about/careers/applications/jobs/results/93546764220408518-software-engineer-iii-aiml-google-cloud-compute-infrastructure)).
- One Amazon Machine Learning Engineer II post asks for three years of software and two of design. The person owns the larger part of the software that serves models ([Amazon](https://www.amazon.jobs/en/jobs/10587705/machine-learning-engineer-ii-aws-inference-optimization)).
- One Microsoft post at stage IC3 designs and builds distributed systems that run AI workloads in containers for many regions ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557041124)).
- Time before the next level: commonly two to three years at Google, two or more at Amazon, and two to four at Microsoft from 61 to 63. Google L4 and Amazon L5 have no limit, so many people stay longer (Design Gurus).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, Software Engineer III, AI/ML infrastructure](https://www.google.com/about/careers/applications/jobs/results/93546764220408518-software-engineer-iii-aiml-google-cloud-compute-infrastructure), [Amazon, Machine Learning Engineer II, inference](https://www.amazon.jobs/en/jobs/10587705/machine-learning-engineer-ii-aws-inference-optimization), [Microsoft, Software Engineer II, AI containers](https://apply.careers.microsoft.com/careers/job/1970393557041124) (official posts of one company each, 2026-12)
- [Reddit, ML platform engineer](https://job-boards.greenhouse.io/reddit/jobs/8486997) (official post of one company, 2026-12)
- [MLOps interviews, KORE1](https://www.kore1.com/mlops-interview-questions-2026/) (guide, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Mid to senior

Senior is Google L5 (Senior Software Engineer), Amazon L6 (Sr. SDE or Senior Machine Learning Engineer), and Microsoft 63 to 64 (Senior Software Engineer).

### Expected of a senior engineer

- The scope is a system or a large project. Google L5 leads major projects, and is often the technical lead of a team. Amazon SDE III leads large projects, and needs influence outside the own team and documents that changed how others work. Microsoft 63 owns a system from end to end, and 64 often owns work of more than one team (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google L5 post asks for five years of software and three of machine learning from end to end. The person finds performance problems in training and serving, and builds tools for other engineers ([Google](https://www.google.com/about/careers/applications/jobs/results/88663248965903046-senior-software-engineer-cloud-aiml-infrastructure)).
- One Amazon Senior Machine Learning Engineer post asks for five years of software and of leading design. The person makes the serving of models faster, turns the needs of scientists into solutions that are ready for production, and mentors ([Amazon](https://www.amazon.jobs/en/jobs/10591841/senior-machine-learning-engineer-sagemaker-inference)).
- One Microsoft senior post leads the architecture of the same container platform for AI workloads ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557130770)).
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

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, senior engineer, cloud AI/ML infrastructure](https://www.google.com/about/careers/applications/jobs/results/88663248965903046-senior-software-engineer-cloud-aiml-infrastructure), [Amazon, senior machine learning engineer, inference](https://www.amazon.jobs/en/jobs/10591841/senior-machine-learning-engineer-sagemaker-inference), [Microsoft, senior engineer, AI containers](https://apply.careers.microsoft.com/careers/job/1970393557130770) (official posts of one company each, 2026-12)
- [Reddit, senior ML platform engineer](https://job-boards.greenhouse.io/reddit/jobs/8486996) (official post of one company, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Senior to staff

Staff is Google L6 (Staff Software Engineer) and Microsoft 65 to 66 (Principal Software Engineer). Amazon has no staff title, and goes from L6 (senior) to L7 (Principal). Google L6 leads a large project or a whole product area, and reviews designs across teams. Microsoft 65 works across an organization, and settles technical disputes between teams (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for L6 asks for eight years of software, and five of leading ML design and its optimization from end to end ([Google](https://www.google.com/about/careers/applications/jobs/results/80478094640456390-staff-software-engineer-aiml-google-cloud)). One Stripe post for a staff engineer on its ML platform owns the architecture of large projects, and leads work of several teams ([Stripe](https://stripe.com/jobs/search?gh_jid=7939868)). Both are official posts, 2026-12.

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

Principal is Google L7 to L8 (Senior Staff and Principal Engineer), Amazon L7 to L8 (Principal and Senior Principal), and Microsoft 67 to 69 (upper Principal Software Engineer, then Partner). Google L7 drives the technology strategy of a major part of the company, and L8 the direction of whole divisions. Amazon L7 sets the direction of an organization or a product area. Microsoft 67 affects a whole division, and Partner sets direction for major parts of the company (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Roblox post for a principal engineer on its ML platform asks for capabilities that many teams adopt, and for a full and shared GPU fleet ([Roblox](https://careers.roblox.com/jobs/7872401?gh_jid=7872401), official post, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.

