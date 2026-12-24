
## ai_era_engineering_leadership/ai_era_engineering_leadership.md
**Clips**

- **tasks-leave-before-the-draw** (A)
  - Heading: The follow-up study (METR, February 24, 2026).
  - Idea: Developers pull tasks from the study before the random draw, so neither arm can measure those tasks.
  - Rests on: "METR calls this very weak evidence and likely a lower bound, because developers declined to join rather than work without AI, and 30% to 50% said they held back tasks they did not want to do without AI."
  - Steps: 1 Developers bring stacks of task cards to a splitter. 2 Some turn back with their whole stacks. 3 Others pull selected cards from their stacks and keep them. 4 The remaining cards fall through the splitter into the AI and no-AI lanes. 5 Both lanes finish while the withheld cards sit outside the study.
  - Numbers: 30% to 50% of developers said they withheld tasks. The page gives no share of cards withheld.
  - Nearest: `timeouts-push-hard-requests-into-the-other-arm`. Here tasks leave before assignment and reach neither arm.

- **saved-time-changes-the-task-mix** (A)
  - Heading: Why speed and value diverge.
  - Idea: Cheaper PRs free time for extra PRs, so output count rises faster than the value of the work.
  - Rests on: "In its worked example, AI halves the time to write a PR but not a document; uplift is +33% on the old mix of tasks and +50% on the new mix, and value lands between the two."
  - Steps: 1 Two PR cards and two document cards fill a four-hour strip. 2 Each PR card gives back half its space. 3 Slide the same four cards together to fill three hours. 4 Fit two extra PR cards into the freed hour. 5 All six cards drop an equal counter chip, but the extra PRs drop smaller pieces onto the value scale.
  - Numbers: The page gives half-time PRs and gains of 33% and 50%. The clip uses illustrative hours: 4 tasks in 3 hours versus 4 in 4 gives 33% higher output per hour. 6 in 4 versus 4 in 4 gives 50%.
  - Nearest: `short-job-fits-before-the-reservation`. Here one task type gets cheaper, changes the mix of work, and widens the gap between output count and value.

**Page faults**

- "Add a test for each of the three response codes." The spec names four codes: `504`, `599`, `402`, and `403`.
- "Do not retry on a 402 or 403; those are correctly-rejected charges and a retry would double-charge." A correctly rejected charge leaves no first charge to duplicate.
- "This handles the happy path correctly, but the retry logic in `processPayment` retries on every exception type including `ValidationError`, which means a permanently invalid request gets retried 3 times before failing — that's 3x the load on the payment gateway for something that will never succeed." One initial call plus three retries makes four calls. A total of three calls would mean two retries.

## behavioral_interview_systems/behavioral_interview_systems.md
**Clips**

- **the-room-cannot-follow-the-packet** (A)
  - Heading: 2. Intuition
  - Idea: Warm delivery stays in the room while evidence of the candidate's own actions travels to the hiring panel.
  - Rests on: "If your answer only makes sense with your tone of voice and your face doing half the work, it dies the moment it becomes twelve lines of someone else's typed notes."
  - Steps: 1 Two candidates tell the same incident with the same warmth. 2 One points to the whole team. The interviewer cannot attach the repair to that candidate and leaves the action slot blank. 3 The other candidate takes the repair from their own workbench and hands over the before and after page counts. 4 Both folders travel through a wall to a panel that never saw the interviews. 5 The panel opens one folder with a gap and one with an action linked to a result.
  - Numbers: Twelve lines is the page's illustration. The strong answer in §6.6 gives about 40 pages a week before the fix and about 6 after.
  - Nearest: `camera-misses-the-waiting`. Here the record loses both the delivery and any action the interviewer cannot tie to the candidate. The panel sees only that record.

**Page faults**

- "Score comes from specificity, first-person ownership, a number, a real conflict, and a real "what I'd do differently" — four things that have nothing to do with how smoothly the sentences flow." The sentence lists five things.

## business_and_finance_vocabulary/business_and_finance_vocabulary.md
**Clips**

- **one-contract-two-clocks** (A)
  - Heading: 4.2 Cash
  - Idea: The same delivery schedule can put cash in the bank before or after the matching revenue reaches the income statement.
  - Rests on: "They diverge constantly: an annual contract paid upfront creates cash ahead of the matching recognized revenue, while a capitalized project (§4.5) shows as cash out immediately but expenses slowly over years."
  - Steps: 1 Split the screen into two copies of the same annual contract. 2 Send the full payment from the first customer to the bank. 3 Move one month of delivered service into each income statement. 4 On the other side, place the matching invoice on a 90-day track to the bank. 5 Advance both sides through more delivery months so revenue trails cash on the first side and cash trails revenue on the second.
  - Numbers: §4.1 gives $1.2M over 12 months, or $100K a month. §4.2 gives 90-day payment terms.
  - Nearest: `row-dated-before-its-commit`. Here two records move on separate schedules, and either one can lead.

- **later-savings-arrive-smaller** (A)
  - Heading: `NPV and the Discount Rate`
  - Idea: Equal savings lose more present value the farther back they travel, so the discount rate can change the funding decision.
  - Rests on: "Raise the discount rate to 15% (a riskier-bet hurdle) and this specific three-year case turns NPV-negative, which is the whole reason the discount rate you use is itself a decision worth stating out loud in the proposal."
  - Steps: 1 Put the upfront cost on one side of a scale at year zero. 2 Send three equal savings blocks back from years one, two, and three. 3 Each block loses a fraction at every year boundary it crosses. 4 Stack what reaches year zero and show it just covering the cost. 5 Run the same blocks through the 15% gates and show the stack falling short.
  - Numbers: The page gives $600K upfront and $250K per year for three years. At 10%, the rounded blocks sum to $621,714, leaving $21,714. At 15%, they sum to about $570,806, leaving a $29,194 shortfall.
  - Nearest: `each-one-paid-fills-the-pot`. Here each payment shrinks with distance before it reaches the pot, and the same payments can leave a surplus or a shortfall.

**Page faults**

- "It sits directly above gross profit on the income statement, so a dollar of COGS reduces gross margin one-for-one, and it is increasingly the site of a live fight: several vertical SaaS vendors have publicly disclosed multiple points of year-over-year gross-margin compression attributed specifically to AI inference and GPU costs, because that spend is COGS the moment it serves production traffic." One dollar of COGS reduces gross profit by one dollar. The page's gross margin formula also divides that change by revenue.
- "Because it strips out more, contribution margin is typically a *higher* percentage than gross margin for the same company — a SaaS business commonly running around 80% contribution margin against roughly 70% gross margin is a normal, not suspicious, gap." In the page's example, contribution margin subtracts fewer costs. It leaves out the fixed hosting cost that gross margin subtracts.
- "At $800K/month gross burn against $650K/month recognized revenue, net burn is $150K/month — with $6M in the bank that's 40 months of runway, not the 7.5 months you'd get from dividing cash by gross burn." The page defines net burn using cash collected. The 40 months requires $650K in monthly collections.
- "The project is underwater until partway through year three, when discounted cumulative cash flow finally crosses zero — the NPV worked calculation in §4.3 in cumulative form." The worked schedule only shows a crossing when the year-three payment lands. The balance at the end of year two is still −$166,115.
- "A SaaS sales-efficiency metric: ((current quarter ARR − prior quarter ARR) × 4) / prior-quarter S&M spend." The page defines ARR as already annualized. Multiplying by four annualizes a change in quarterly revenue, not a change in ARR.
- "NPV favors build by about $14.6K over three years, but the opportunity cost of the delay is six times that." $80K ÷ $14.6K is about 5.5.
- "AT CURRENT SCALE (140,000 free users): $940,800/year in COGS with zero offsetting revenue — a pure gross-margin drag, since free-to-paid conversion is a measured 2.1%, meaning 97.9% of this spend serves users who will likely never pay." The total works if 40 queries is the mean. The page gives the median. A 2.1% conversion rate measures users, and the page says heavier users are more likely to convert, so it does not give the spend share.
- "Recomputing: cost per customer was $187/year 18 months ago and is $203/year now — a 9% increase against 1.6x revenue growth per customer over the same window, meaning the business got meaningfully *more* efficient on a unit basis even while the total bill grew." The case gives 1.6x **customer** growth. With spend rising from $1.4M to $2.6M, spend per customer rises about 16%, from $187 to about $217.
- "THE EXCEPTION: AI-search free-tier usage — $940K/year in inference COGS against a 2.1% free-to-paid conversion rate, with 97.9% of that spend serving users unlikely to ever pay." The same case gives $340K/year for the whole AI-search feature. It gives no separate date or cost basis that would explain why the free tier alone costs more.

## case_studies/getting_a_migration_approved.md
**Clips**

- **one-objection-reroutes-the-plan** (A)
  - Heading: 2. The People and What Each One Wants
  - Idea: A private objection changes the migration order and frees the approvals that were waiting on Checkout.
  - Rests on: "Convincing Mikael is most of convincing everyone."
  - Steps: 1. Send copies of the draft to four teams. 2. Stop Checkout's copy at Mikael and leave the other approvals in their trays. 3. Move Priya from the group to Mikael's desk and bring back two objection cards. 4. Add one card to the revocation path and move Checkout from the front of the proposed route to the back. 5. Send the revised route to Dana, then to the other team leads. 6. Move their approval cards onto one calendar.
  - Numbers: Four teams in sections 1 and 2. Two objections in section 4.3. Checkout is fourth in the approved order in section 4.4. The private talk was on April 22 and the decision was on May 6, 14 days later.
  - Nearest: `unopened-email-waits-for-a-question`. Here the reply changes the plan and releases approvals that depend on one team.

**Page faults**

- "seven words" introduces "What would make you say no to this?" The question has eight words.
- "The RFC sat untouched from February 16 to April 20" gives the period as eleven weeks. That is 63 days, or nine weeks. February 2 to April 20 is eleven weeks.
- "Sam Okafor's team signed off on May 6 and committed to starting Billing's dual-write phase by June 1, second in the sequence after Partner API." Section 4.5 puts Partner API's shadow start 30 days after sign-off. The May 6 sign-off gives June 5, four days after Billing was due to start. Section 4.7 also says the shadow periods cannot overlap.

## case_studies/saying_no_to_a_vp.md
**Clips**

- **one-launch-splits-at-two-deadlines** (A)
  - Heading: 4.7 The outcome
  - Idea: The customer deal introduces a second deadline and a funded work lane, so detection can ship while correlation is still in build.
  - Rests on: "She picked a fourth — Option B plus a funded fast-follow — using a budget lever nobody on the engineering side knew existed."
  - Steps: 1. Send two work blocks toward the public launch gate on one lane. 2. Fill the lane with the detection block and leave part of the correlation block outside the gate. 3. Move the customer contract from Renata's folder to a second gate farther down the calendar. 4. Move two contractors onto a separate lane and send correlation down it. 5. Send detection through the first gate while correlation is still in build. 6. Send correlation through the second gate and move the signed contract back to Sales.
  - Numbers: The memo lists 30 engineer-weeks for detection and 70 for full correlation. Section 4.6 adds two contractors and sets November 2 and December 5 as the gates. Section 4.7 puts the correlation release on December 3 and the signature on December 4.
  - Nearest: `split-releases-raise-the-count-only`. Here each part serves a different deadline, and a separate crew keeps both parts moving.

**Page faults**

- "live for seven weeks before anyone building it had been asked." The release went live at 9:04 a.m. and reached Sam at 11:40 a.m. the same day, 2 hours and 36 minutes later. Seven weeks was the time to launch.
- "8 engineers x 7 weeks to Nov 2 = 56 engineer-weeks." The same memo says the two borrowed engineers were approved through September 21. Even allowing a full week for both, the stated staffing gives at most 6 × 7 + 2 × 1 = 44 engineer-weeks.
- "30 then 60 (contractor)" assigns 60 engineer-weeks to the fast-follow. The two contractors start September 21 and have 75 elapsed days to December 5, about 21.4 engineer-weeks between them.
- "It is also: sent to 340 people including Renata's peers before Renata has heard it from Sam directly" describes a send. Section 4.2 says, "It was never sent."

## case_studies/the_amazon_loop.md
**Clips**

- **two-rooms-find-the-same-gap** (A)
  - Heading: 3. The Approach
  - Idea: Two separate interviews send matching Ownership gaps to the debrief, where they block the L6 offer even as the other evidence passes.
  - Rests on: "When their two notes turned out to say the same thing, that stopped being one weak answer and became one signal, collected twice — which is exactly the distinction that decides this candidate's outcome."
  - Steps: 1. Send matching Ownership tabs to two closed rooms. 2. Bring Dana into each room and send a different question across each desk. 3. Have each interviewer file a strip with a blank space for Dana's own decision. 4. Bring all five strips to the debrief and align the two Ownership strips so their blanks line up. 5. Feed the evidence into the L6 gate and stop it at the empty Ownership slot. 6. Send the offer through the L5 gate.
  - Numbers: Five rounds and two Ownership assignments on the sheet in section 3. The debrief moves the offer from L6 to L5 in sections 5 and 9.
  - Nearest: `the-room-cannot-follow-the-packet`. Here two independent probes converge on one rubric gap, which blocks a level even when the other evidence passes.

**Page faults**

- "Eight of the sixteen principles are covered across the five rounds; the remaining eight are not probed at all in this loop" conflicts with the assignment sheet. Five rounds with two slots each give ten slots. Ownership appears twice, so nine principles are covered and seven are unprobed.
- "using a different question from Maya's, in a different room, three hours later" conflicts with the round times on the assignment sheet. Round 1 starts at 9:00 a.m. and Round 3 at 11:15 a.m., 2 hours and 15 minutes apart.

## case_studies/the_disagreement_that_went_wrong.md
**Clips**

- **one-thread-blocks-another-feature** (A)
  - Heading: 4.3 The two-week stalemate
  - Idea: One PR dispute spreads to two teams and blocks a second feature, while a direct call reaches the same decision before the dispute spreads.
  - Rests on: "A planned feature, \"reserve-at-checkout for limited drops,\" which depended on the checkout flow being stable, slips from its October 15 target to October 29 because neither team wants to build on top of a checkout path that might change shape under them."
  - Steps: 1. Start two lanes with the same PR and objection. 2. In the first lane, move the thread into a review room, then split it into two team channels. 3. Send a deadline ticket back toward the stalled PR and queue the dependent feature behind it. 4. Bring in the manager's decision and move the feature from October 15 to October 29. 5. In the second lane, move the two engineers from the PR into a call and bring both risk cards into one shared doc. 6. Send the same decision out of that doc and let the feature pass its original date.
  - Numbers: Four extra engineers in section 4.3. October 15 to October 29 is 14 days. The alternate path runs from 3:00 p.m. to 3:40 p.m. in section 4.8.
  - Nearest: `gossip-stops-the-other-pages`. Here the branches pull more people into the dispute and hold up a separate deliverable, while the replay reaches the same decision without the delay.

**Page faults**

- "Both of them did it for the other before either tried to persuade." The transcript shows Owen restating Renata's case and then giving his own. Renata confirms his account and argues for her timeout. She does not restate Owen's case first.

## case_studies/the_sev1_and_its_postmortem.md
**Clips**

- **status-updates-pass-the-repair-queue** (A)
  - Heading: 4.2 The status page, all four posts, verbatim
  - Idea: Status posts reach merchants on a separate clock while the repair crew is still finding or fixing the cause.
  - Rests on: "The 16:00 post is the one worth studying hardest, because it has zero new information in it and gets posted anyway."
  - Steps: 1. Split the incident alert into a repair lane and a status lane. 2. Send the first post to a merchant while the cause card is still on the repair bench. 3. Deliver a recovery update, then let checkout requests flow again while the repair card stays on the bench. 4. Show the merchant refreshing an unchanged page. 5. Send the 16:00 update past the work still in progress. 6. Move the verified fix off the bench and send the all-clear to the merchant.
  - Numbers: Section 4.2 lists five posts at 14:14, 14:44, 15:15, 16:00, and 17:52 UTC. Section 4.4 puts the verified fix at 17:40 UTC.
  - Nearest: `alert-waits-before-it-rings`. Here the clock sends a post even when no new finding has arrived and the repair is still open.

**Page faults**

- "The status page, all four posts, verbatim" says four. The section lists five published posts.
- "the 22-minute gap between the incident's onset and any post at all" conflicts with the 14:02 onset and 14:14 first post, a 12-minute gap. A merchant posting 22 minutes after onset would post at 14:24, ten minutes after the specific update. The page says the vague draft never went live.
- "Dana's draft-then-revise cycle took four extra minutes beyond the 15-minute internal SLA" conflicts with the 14:06:15 declaration and the 14:14 post, about eight minutes apart.
- "58% trough, currently recovering after a mitigation at 14:52." The DM is stamped 14:47, five minutes before that mitigation. The 14:44 public update also says the mitigation had already happened.
- "status page has been updated three times." Only the 14:14 and 14:44 posts precede the 14:47 DM. The third is at 15:15.
- "Over the full 65-minute window before the metric was back above 99.9%" gives the same attempt and failure totals that the postmortem assigns to 14:02 through 15:02, a 60-minute window.
- "checkout-router had no client-side timeout on that call" conflicts with the published rewrite, which says the client inherited a 30-second library default.
- "a SEV2 six months earlier" refers to April. The SEV1 was on August 11, about four months later.
