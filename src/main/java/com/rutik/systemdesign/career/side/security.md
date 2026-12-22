# Security engineer

You find how a system can be attacked, and help its team to repair it. Follow the backend track, and replace some of its proofs with these five. We estimate 145 hours.

**Attack only a system that you own, or a training target that permits it.** For any other system, get written permission first. Without it, a test can be a crime.

Parent: `backend`

"Project led", "Incident owned", and the shared proofs stay. For "Project led", remove one kind of flaw from all services. Start at your level: [New graduate](../backend/entry.md), [Mid](../backend/mid.md), or [Senior](../backend/senior.md).

First jobs are rare. In a 2026 study of the G7 countries, 0.7% of security posts had a junior title. Apply for software posts too, and ask for security work there.

## Security rounds

- Amazon: one or two phone screens, then five interviews, on code review, scripts, threat models, security tests, web flaws, and cryptography.
- Google: one guide, with reports from mostly 2019 to 2022. Security questions, with easy and medium code.
- Meta: we found no source that we could open.

## Service that you attack and repair

`sec-service` build, AI on, replaces `be-service`

Pass when all three are true:

- Ten tests attack the service, and none gets in. You can show three that got in before a repair.
- A friend tried for two hours, and you answered each finding in writing.
- An engineer asked about it for 20 minutes. You answered without AI.

Tasks:

1. **Build a small service** (20 hours): sign-in, private notes, and a file upload, on your computer. Read [REST APIs: Resource Modeling](../../backend/rest_api_design/rest_api_design.md).
2. **Draw the threats** (6 hours): one page with the data, the places where trust changes, and three threats in order. Read [OWASP Threat Modeling](https://cheatsheetseries.owasp.org/cheatsheets/Threat_Modeling_Cheat_Sheet.html).
3. **Learn the attacks** (20 hours): 12 labs on access control, SQL injection, and sign-in, in the [Web Security Academy](https://portswigger.net/web-security), free with an account.
4. **Attack your copy** (15 hours): one test for each attack, and a list of those that got in. A host can forbid attacks, so stay on your computer. Read [Backend Security: A01 to A10](../../backend/backend_security_owasp/backend_security_owasp.md).
5. **Repair it** (12 hours): one change for each hole. Read [Backend Security: Broken and Fixed](../../backend/backend_security_owasp/backend_security_owasp.md).
6. **Let a friend try** (6 hours): your written permission, and an answer to each finding.
7. **Publish it** (6 hours): the repaired code, and a page about what you did not fix.

## Flaw in given code

`sec-review` timed, 45 minutes, AI off, replaces `be-bug`

Pass when both are true in three unknown samples:

- You found the flaw, its attack, its damage, and its repair.
- You reported at most one false flaw.

Tasks:

1. **Write your list** (5 hours): ten questions that you ask of any code. Read [OWASP Secure Code Review](https://cheatsheetseries.owasp.org/cheatsheets/Secure_Code_Review_Cheat_Sheet.html).
2. **Read 20 short samples** (10 hours): 20 answers. A friend sends you [samples from YesWeHack](https://github.com/yeswehack/vulnerable-code-snippets) without the folder name, which is the answer. Do not run them.
3. **Read five real flaws** (10 hours): five answers, compared with the repair. A friend picks a [GitHub advisory](https://github.com/advisories) with a link to the repair, and sends the older file.

## Small script

`sec-script` timed, 45 minutes, AI off, replaces `be-class`

Pass when both are true on two days:

- The script answers a question about an unknown log, such as the five addresses with the most failed sign-ins.
- It handles a broken line and an empty file.

Tasks:

1. **Write four scripts** (8 hours): about 30 lines each, with a test: a log, a list of permissions, secrets in a folder, and the headers of your service.
2. **Do four with the clock** (5 hours): four recordings. A friend makes the file and the question.

## Threat model in 45 minutes

`sec-threat` timed, 45 minutes, AI off, scored by another person, replaces `be-design-mid`, replaces `be-design`

Pass when an engineer confirms all four:

- Before any threat, you asked what the system does and what must stay safe.
- You drew the parts, the data, and the places where trust changes.
- You put three threats in order, each with a reason and a control.
- You named one risk that you accept.

For senior, also design one control, with its cost and what happens when it stops.

Tasks:

1. **Study one model** (4 hours): the drawing and the controls from memory. Read [Backend Security: Securing a Financial Transaction API](../../backend/backend_security_owasp/backend_security_owasp.md).
2. **Do six aloud** (12 hours): six recordings. Start with a photo upload, a smart door lock, and a [payment system](../../hld/case_studies/design_payment_system.md).
3. **Get a score** (3 hours): a yes or a no for each line.

## Threat model of a real launch

`sec-launch` work, replaces `be-feature`

Pass when both are true:

- The team agreed with your model before the launch, and two changes from it are in production.
- One accepted risk is in writing, with the name of who decided.

Tasks:

1. **Ask for one launch** (1 hour): a yes from your manager and the team.
2. **Make the model with the team** (at work): a drawing, and the threats in order.
3. **Get two changes built** (at work): both in production.
4. **Write the result** (2 hours): half a page with the changes and your part.

## Why people stop here

- They struggle with code. A Google security engineer calls this the main reason.
- They list many threats without an order.

## Sources

- [Amazon security engineer](https://atoz.amazon/en-us/jobs/hiring-process/interview-prep/security-engineer) (official, 2026-12)
- [Google security engineer](https://www.techinterview.org/post/3233477866/google-security-engineer-interview/) (guide, 2026-12)
- [Security posts in the G7](https://www.helpnetsecurity.com/2026/08/24/cybersecurity-job-ads-ai-skills-research/) (data, 2026-12)
- [Notes, Google security engineer](https://github.com/gracenolan/Notes) (one report, 2026-12)
