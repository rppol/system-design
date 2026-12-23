# Security engineering

A security engineer finds how a system can be attacked, and helps its team to repair it. This page shows the whole path, from a first project to principal: what each level expects, what to do to reach it, and what shows that a person works at it. The path is close to [Backend](../backend/backend.md).

Attack only a system that you own, or a training target that permits it. For any other system, get written permission first. Without it, a test can be a crime.

- The expectations come from the security engineer guide of Dropbox (IC2 to IC6). It has no level for new graduates, so the first level uses its software engineer guide. The match with the level names here is the author's. The [level grid](../../soft_skills/engineering_career_ladders/engineering_career_ladders.md) maps the names of other companies.
- The steps and the evidence are the author's advice, unless a source stands next to them. All study times on this page are the author's estimates.

## Levels

| Level | What is expected | Main evidence |
|---|---|---|
| First project | Small programs without help, and a site with a database | A site that one other person uses |
| New graduate | Defined tasks with guidance, tested code, and basic attacks and defenses | A service that was attacked and repaired, with a test for each attack |
| Mid | Small security problems owned, from risk to working control | A threat model of a real launch, with two changes in production |
| Senior | Open security problems solved with other teams | One kind of flaw removed from all services, and an incident led |
| Staff | A plan over years that lowers risk for several teams | Two other teams that changed their work because of a written direction |
| Principal | The hardest security problems of a whole company | Leaders who plan from a document that this person wrote |

## No code to first project

This level is the same for every path. A person writes small programs from an empty file, without notes or AI, builds a site with a database, and has one other person who uses it. It takes about 540 to 990 hours with the coding practice.

Read [First program and first project](../first_program_and_project/first_program_and_project.md) for the steps.

## First project to new graduate

### Expected of a new graduate

- Defined tasks are finished on time, with guidance. Code is clear and tested ([Dropbox IC1, software](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html)).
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

- [Dropbox IC1 software engineer](https://dropbox.github.io/dbx-career-framework/ic1_software_engineer.html) (level guide, 2026-12)
- [Google security engineer, techinterview.org](https://www.techinterview.org/post/3233477866/google-security-engineer-interview/) (guide, 2026-12)
- [Security posts in the G7, Help Net Security](https://www.helpnetsecurity.com/2026/08/24/cybersecurity-job-ads-ai-skills-research/) (data, 2026-12)
- [Notes of a Google security engineer](https://github.com/gracenolan/Notes) (one report, 2026-12)

## New graduate to mid

### Expected of a mid engineer

- The person works on small, defined security problems and owns the solution, also when the way to it is open. The work lowers small risks to applications ([Dropbox IC2](https://dropbox.github.io/dbx-career-framework/ic2_security_engineer.html)).
- The person tests systems with code review and attacks, applies basic principles such as least privilege, writes and runs security code, and helps in incidents (Dropbox IC2).
- The person knows the tools and goals of attackers, and how common defenses work and fail (Dropbox IC2).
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

- [Dropbox IC2 security engineer](https://dropbox.github.io/dbx-career-framework/ic2_security_engineer.html) and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)
- [Amazon security engineer](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/security-engineer) (official, 2026-12)

## Mid to senior

### Expected of a senior engineer

- The person solves unclear security problems in large components, chooses among several solutions, and works across teams ([Dropbox IC3](https://dropbox.github.io/dbx-career-framework/ic3_security_engineer.html)).
- The person has deep knowledge of at least one security field, does risk analyses that others can use for a decision, and leads others in incidents (Dropbox IC3).
- Short measures lower the risk while the long fix is built (Dropbox IC3).
- At the upper end, the person leads work of several teams, owns complex incidents, and turns trends in incidents into strategy ([Dropbox IC4](https://dropbox.github.io/dbx-career-framework/ic4_security_engineer.html)).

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

- Dropbox [IC3](https://dropbox.github.io/dbx-career-framework/ic3_security_engineer.html) and [IC4](https://dropbox.github.io/dbx-career-framework/ic4_security_engineer.html) security engineer, and [promotion principles](https://dropbox.github.io/dbx-career-framework/promotion_principles.html) (level guide, 2026-12)

## Senior to staff

A staff security engineer sets a plan over years that lowers risk for several teams, works where no strategy exists yet, and owns the response to the most sensitive incidents ([Dropbox IC5](https://dropbox.github.io/dbx-career-framework/ic5_staff_security_engineer.html), level guide, 2026-12).

Read [Senior to staff](../staff_and_principal/staff_and_principal.md#senior-to-staff) for the full list of expectations, steps, and evidence.

## Staff to principal

A principal security engineer leads the most difficult security work across organizations, prepares for threats before they come, and connects business goals to security spending ([Dropbox IC6](https://dropbox.github.io/dbx-career-framework/ic6_principal_security_engineer.html), level guide, 2026-12).

Read [Staff to principal](../staff_and_principal/staff_and_principal.md#staff-to-principal) for the full list.
