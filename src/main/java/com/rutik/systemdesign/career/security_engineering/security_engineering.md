# Security engineering

A security engineer finds how a system can be attacked, and helps its team to repair it. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [Backend](../backend/backend.md).

Attack only a system that you own, or a training target that permits it. For any other system, get written permission first. Without it, a test can be a crime.

- Levels come from Google, Amazon, and Microsoft. The companies publish no official conversion, so the match comes from guides and from the titles in their job posts. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) has the sources and two more companies.
- Google and Amazon posts print a title and no level number, and most Microsoft posts print a career stage such as IC3. The match of a stage to a number is the author's. For a role with its own title, the numbers here follow the same step of the software engineer titles.
- Each expectation names its source. A job post is the text of one team in one company. Posts and guides of others stand beside the three companies where they say more, or where the three publish nothing.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| **First project** | Small programs without help, and a site with a database | A site that one other person uses |
| **New graduate**<br>Google L3<br>Amazon L4<br>Microsoft 59, 60 | Defined tasks with guidance, tested code, and basic attacks and defenses | A service that was attacked and repaired, with a test for each attack |
| **Mid**<br>Google L4<br>Amazon L5<br>Microsoft 61, 62 | Reviews, threat models, and controls, done alone for a product | A threat model of a real launch, with two changes in production |
| **Senior**<br>Google L5<br>Amazon L6<br>Microsoft 63, 64 | Open security problems solved with other teams | One kind of flaw removed from all services, and an incident led |
| **Staff**<br>Google L6<br>Amazon: no title<br>Microsoft 65, 66 | The security of a whole platform, or the strategy of one security field | Two other teams that changed their work because of a written direction |
| **Principal**<br>Google L7, L8<br>Amazon L7, L8<br>Microsoft 67 to 69 | The hardest security problems of a whole company | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

A new graduate is Google L3 (Security Engineer II, by convention, says [one guide](https://www.techinterview.org/post/3233477866/google-security-engineer-interview/)), Amazon L4 (Security Engineer I), and Microsoft 59 to 60 (Security Engineer). All three companies have their own security engineer titles.

### Expected of a new graduate

- The scope is a defined task. Google L3 writes clean code and fixes bugs, with close mentorship. Amazon SDE I writes code for defined tasks, and is on call within the first year. Microsoft 59 works on tasks that somebody else scoped, and 60 begins to finish work without close supervision (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Amazon Security Engineer post for graduates of 2027 asks for knowledge of one security field, such as networks, access control, or cryptography, and for code or scripts in one language. The person builds controls and defenses with experienced colleagues ([Amazon](https://www.amazon.jobs/en/jobs/10557132/security-engineer-2027-us)).
- No first level post for this work was found at Google or Microsoft in December 2026.
- Time before the next level: about 1.5 to 2 years at Google and at Amazon, and about two years at Microsoft from 59 to 61. A much longer stay can count against a person at Google and Amazon (Design Gurus).
- Interviews test code. Candidates at Google describe security questions with easy and medium code, in reports mostly from 2019 to 2022 ([techinterview.org](https://www.techinterview.org/post/3233477866/google-security-engineer-interview/)).
- Few posts are for juniors. In a 2026 study of the G7 countries, 0.7% of security posts had a junior title ([Help Net Security](https://www.helpnetsecurity.com/2026/08/24/cybersecurity-job-ads-ai-skills-research/)). A software post with security work inside the company is a second way in (author's advice).

### Steps to new graduate

The builds and drills take about 120 hours. With practice and mocks, plan 300 to 600.

1. **Build a small service** (20 hours): sign-in, private notes, and a file upload, on an own computer.
2. **Draw the threats** (6 hours): the data, the places where trust changes, and three threats in order. Read [OWASP Threat Modeling](https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html).
3. **Learn the attacks** (20 hours): 12 labs on access control, SQL injection, and sign-in in the [Web Security Academy](https://portswigger.net/web-security), free with an account.
4. **Attack the own copy** (15 hours): one test for each attack. A host can forbid attacks, so stay on the own computer. Read [Security: section 4](../../backend/backend_security_owasp/backend_security_owasp.md).
5. **Repair it** (12 hours): one change for each hole. Read [Security: SQL Injection, Broken and Fixed](../../backend/backend_security_owasp/backend_security_owasp.md).
6. **Let a friend try for two hours** (6 hours), with written permission, at the same computer. Answer each finding in writing.
7. **Publish the repaired code** (6 hours) without secrets, with a page about what is not fixed.
8. **Practice code each week** (6 hours a week). Read the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md).
9. **Read code with flaws** (25 hours): ten questions to ask of any code, 20 [samples from YesWeHack](https://github.com/yeswehack/vulnerable-code-snippets) without the folder name, and five real flaws from [GitHub advisories](https://github.com/advisories). Do not run the samples. Read [OWASP Secure Code Review](https://cheatsheetseries.owasp.org/cheatsheets/Secure_Code_Review_Cheat_Sheet.html).
10. **Write small scripts under time** (13 hours): a log, a list of permissions, secrets in a folder, and the headers of the service.
11. **Practice the rounds and apply**, also for software posts. Read [Interview rounds](../interview_rounds/interview_rounds.md) and [Getting the interview](../getting_the_interview/getting_the_interview.md).

### Evidence of a new graduate

- Ten tests attack the service, and none gets in. Three of them got in before a repair.
- In a 20-minute talk without AI, the author explained each finding.
- In three unknown samples of 45 minutes, the flaw, its attack, its damage, and its repair are right, with at most one false flaw.
- A script written in 45 minutes answers a question about an unknown log, and handles a broken line and an empty file.

### Reasons people stay at first project

- They struggle with code. A Google security engineer calls coding essential, also for people who do not like it ([Nolan](https://github.com/gracenolan/Notes)).
- They collect course certificates and have no own repaired system (author's advice).

### Sources for new graduate

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Amazon, security engineer 2027](https://www.amazon.jobs/en/jobs/10557132/security-engineer-2027-us) (official posts of one company each, 2026-12)
- [Google security engineer, techinterview.org](https://www.techinterview.org/post/3233477866/google-security-engineer-interview/) (guide, 2026-12)
- [Security posts in the G7, Help Net Security](https://www.helpnetsecurity.com/2026/08/24/cybersecurity-job-ads-ai-skills-research/) (data, 2026-12)
- [Notes of a Google security engineer](https://github.com/gracenolan/Notes) (one report, 2026-12)

## New graduate to mid

Mid is Google L4 (Security Engineer), Amazon L5 (Security Engineer II), and Microsoft 61 to 62 (Security Engineer II).

### Expected of a mid engineer

- The scope is a feature. At all three companies, this level owns one from design to launch without close supervision, and helps newer engineers. At Microsoft, 62 covers several related features (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google Security Engineer post asks for two years each of security engineering, of reviews or threat models, and of code. The person designs, builds, and checks controls ([Google](https://www.google.com/about/careers/applications/jobs/results/94461557894718150-security-engineer-enterprise-security)).
- One Amazon Security Engineer II post asks for a degree and one year of experience with threat models, code review, penetration tests, and one language ([Amazon](https://www.amazon.jobs/en/jobs/10628373/security-engineer-ii-amz10593754)).
- One Microsoft Security Engineer II post at stage IC3 reviews code and deployments, shows the real effect of a flaw in a safe way, and is the security contact for product teams ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557007527)).
- Time before the next level: commonly two to three years at Google, two or more at Amazon, and two to four at Microsoft from 61 to 63. Google L4 and Amazon L5 have no limit, so many people stay longer (Design Gurus).
- Interviews: Amazon has one or two phone screens, then five interviews of 60 minutes, on code review, scripts, threat models, security tests, web flaws, cryptography, and fundamentals. Its page gives no level.

### Steps to mid

The work takes months, and practice cannot replace it. Interview practice takes 100 to 250 hours.

1. **Ask for one launch** (1 hour): a yes from the manager and the team.
2. **Make the threat model with the team**: a drawing, and the threats in order.
3. **Get two changes built**, and write down one accepted risk with the name of the person who decided.
4. **Write the result** (2 hours): the changes and the person's own part.
5. **Own one control or alert of the team**, and help in one incident. Read [Incidents: A runbook](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).
6. **Practice threat models** (19 hours): one model from memory, then six of 45 minutes aloud. Start with a photo upload, a smart door lock, and a [payment system](../../hld/case_studies/design_payment_system.md). Read [Backend Security: Securing a Financial Transaction API](../../backend/backend_security_owasp/backend_security_owasp.md).
7. **For another company, practice the rounds**. Read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a mid engineer

- A team agreed with the threat model before its launch, and two changes from it are in production.
- One accepted risk is in writing, with the name of who decided.
- In a threat model of 45 minutes, an engineer confirms four points: what the system does and what must stay safe came first, the parts, the data, and the places where trust changes are drawn, three threats have a reason and a control, and one risk is accepted.

### Reasons people stay at new graduate

- They send lists of findings, and no team changes anything (author's advice).
- Promotions follow evidence of work at the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for mid

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, security engineer](https://www.google.com/about/careers/applications/jobs/results/94461557894718150-security-engineer-enterprise-security), [Amazon, Security Engineer II](https://www.amazon.jobs/en/jobs/10628373/security-engineer-ii-amz10593754), [Microsoft, Security Engineer II](https://apply.careers.microsoft.com/careers/job/1970393557007527) (official posts of one company each, 2026-12)
- [Amazon security engineer](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/security-engineer) (official, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Mid to senior

Senior is Google L5 (Senior Security Engineer), Amazon L6 (Senior Security Engineer), and Microsoft 63 to 64 (Senior Security Engineer).

### Expected of a senior engineer

- The scope is a system or a large project. Google L5 leads major projects, and is often the technical lead of a team. Amazon SDE III leads large projects, and needs influence outside the own team and documents that changed how others work. Microsoft 63 owns a system from end to end, and 64 often owns work of more than one team (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels)).
- One Google Senior Security Engineer post asks for five years each of security engineering, of reviews or threat models, and of code. The person leads reviews of designs and launches, and builds lasting patterns for access rights ([Google](https://www.google.com/about/careers/applications/jobs/results/99718000864568006-senior-security-engineer-google-cloud-business-platform)).
- One Amazon Senior Security Engineer post asks for five years of finding risks and planning their repair, and for work as a mentor or technical lead. The person leads whole reviews of complex services ([Amazon](https://www.amazon.jobs/en/jobs/10485499/senior-security-engineer-proactive-security)).
- One Microsoft post at stage IC4 attacks production systems with permission, finds out if a service can detect and stop an attack, and builds tools that make this work faster ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557076226)).

### Steps to senior

The work takes quarters, and practice cannot replace it. Interview practice takes 120 to 250 hours.

1. **Choose one kind of flaw that returns** (6 hours): count it in all services, with the damage of each case. Read [Scope and Impact](../../soft_skills/scope_impact_and_ownership/scope_impact_and_ownership.md).
2. **Write the design** (15 hours): two options that remove the whole kind, with their cost, and a short measure for now. Read [Design Docs](../../soft_skills/design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md).
3. **Move the teams over**, with a check in the release that stops the flaw. Read [Influence: Pre-wiring, step by step](../../soft_skills/influence_without_authority/influence_without_authority.md).
4. **Write the result** (2 hours): the count from before and after, and the name of each builder.
5. **Lead one incident or its review**, and finish two actions. Read [Blameless postmortem template](../../devops/incident_management_and_oncall/incident_management_and_oncall.md).
6. **Practice the design of one control** (12 hours): its cost, and what happens when it stops.
7. **For a promotion, write the case**. Read [the promotion packet](../../soft_skills/case_studies/writing_the_promotion_packet.md). For another company, read [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of a senior engineer

- One kind of flaw is gone from all services, with a count from before and after, and a check stops its return.
- Two or more teams built from this person's design.
- An incident or its review was led by this person, and two actions are finished.
- In a threat model of 45 minutes, one control is designed with its cost and its failure.

### Reasons people stay at mid

- They fix flaws one by one, and the same kind comes back (author's advice).
- They block a launch and offer no other way (author's advice).
- More work of the same size does not show the next level ([Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html)).

### Sources for senior

- Levels of [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), and [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), Design Gurus (guide, 2026-12)
- [Google, senior security engineer](https://www.google.com/about/careers/applications/jobs/results/99718000864568006-senior-security-engineer-google-cloud-business-platform), [Amazon, senior security engineer](https://www.amazon.jobs/en/jobs/10485499/senior-security-engineer-proactive-security), [Microsoft, senior security engineer](https://apply.careers.microsoft.com/careers/job/1970393557076226) (official posts of one company each, 2026-12)
- [Dropbox promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12). No such page of the three companies was found

## Senior to staff

Staff is Google L6 (Staff Security Engineer) and Microsoft 65 to 66 (Principal Security Engineer). Amazon has no staff title, and goes from L6 (senior) to L7 (Principal). Google L6 leads a large project or a whole product area, and reviews designs across teams. Microsoft 65 works across an organization, and settles technical disputes between teams (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for a staff security engineer asks for eight years, and leads the security of a whole platform ([Google](https://www.google.com/about/careers/applications/jobs/results/109200273162805958-staff-security-engineer)). One Microsoft post at stage IC5 sets the direction and strategy for threat detection across Teams and related services ([Microsoft](https://apply.careers.microsoft.com/careers/job/1970393557078681)). Both are official posts, 2026-12.

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

Principal is Google L7 to L8 (Senior Staff Security Engineer and Principal Engineer), Amazon L7 to L8 (Principal and Senior Principal), and Microsoft 67 to 69 (upper Principal Security Engineer, then Partner). Google L7 drives the technology strategy of a major part of the company, and L8 the direction of whole divisions. Amazon L7 sets the direction of an organization or a product area. Microsoft 67 affects a whole division, and Partner sets direction for major parts of the company (Design Gurus: [Google](https://www.designgurus.io/blog/google-software-engineer-levels), [Amazon](https://www.designgurus.io/blog/amazon-sde-levels), [Microsoft](https://www.designgurus.io/blog/microsoft-software-engineer-levels), guide, 2026-12). One Google post for a senior staff security engineer asks for ten years of security and of technical leadership ([Google](https://www.google.com/about/careers/applications/jobs/results/136794369398055622-senior-staff-security-engineer-security-engineering-cloud-ciso)). One Amazon post for a principal security engineer sets the review method for applications in the whole company, and decides on the architecture of its most critical ones ([Amazon](https://www.amazon.jobs/en/jobs/3200807/principal-security-engineer-sdo-appsec-emea)). Both are official posts, 2026-12.

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.

