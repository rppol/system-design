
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

## case_studies/the_underperforming_teammate.md
**Clips**

- **the-runbook-ships-and-reviews-stall-again** (A)
  - Heading: 8. Playbook
  - Idea: The runbook leaves the work queue for good, but each new PR still has to get past the same overloaded reviewer.
  - Rests on: “The runbook shipping on time doesn't cancel the review-timing slide; naming both, in the same follow-up, is harder than picking the easy half but is the only honest version.”
  - Steps: 1. Send the runbook task and PRs to Dmitri on separate tracks. 2. Move the first two PRs through review before the one-day mark. 3. Move the runbook to the on-call shelf. 4. Hold each of the next four PRs at review past the one-day mark. 5. Carry the four late review records to the follow-up beside the completed runbook.
  - Numbers: §4.4 gives April 19 for the runbook, under 24 hours for the first two PRs, and 2, 3, 2.5, and 3 days for the next four.
  - Nearest: `one-launch-splits-at-two-deadlines`. This shows a recurring wait returning after a one-time task finishes.

**Page faults**

- “The eleven weeks from the first conversation to the escalation were handled well” gives the wrong span. April 6 to June 3 is 58 days, or 8 weeks and 2 days.
- “Elapsed: 3 days, 5 hours.” The timestamps give 3 days, 4 hours, and 48 minutes, which rounds to the stated time. The entry is dated February 11, a day before the February 12 comment. The March 24 entry also describes an event dated April 2.
- “Yours to mine averaged 3.4 days - the longest was PR 4021, which sat 3 days 5 hours.” The average is 81.6 hours, above the stated maximum of about 77 hours.
- “Review-wait time above team median, across the team, Feb-Aug” is listed as “~96 engineer-hours.” Renee's nine PRs alone account for about 680 hours above the median on the stated elapsed-time measure. The page gives no conversion from elapsed wait to engineer-hours. The February to August window also extends past the April 6 conversation, though §9 calls it a cost incurred before that conversation.

## case_studies/translating_a_platform_bet_to_the_cfo.md
**Clips**

- **both-platforms-bill-until-cutover** (A)
  - Heading: 4.3 The arithmetic, shown in full
  - Idea: The old pipeline keeps carrying traffic and charging while the new platform starts billing in parallel.
  - Rests on: “Savings start at month 23, after cutover.”
  - Steps: 1. Send events through the old pipelines and their costs to the ledger. 2. Add build payments on a separate track for months 1 to 18. 3. Send run payments from the new platform to the ledger while events and bills still pass through the old pipelines. 4. Move events to the new platform at the end of month 22 and stop the old bills. 5. Send the difference between the two paths to the savings ledger from month 23.
  - Numbers: §4.3 gives 18 × $75,000 for the build, 4 × $610,000 ÷ 12 for the parallel run, and 4 × $140,000 = $560,000 in vendor bills during that run. The build and parallel run cost $1,553,333 before savings.
  - Nearest: `one-contract-two-clocks`. This shows two systems billing at once until traffic moves. The existing clip follows cash and revenue for one contract.

**Page faults**

- “For 22 months Lumen pays every status-quo cost plus the build” conflicts with §4.3. Build payments stop after month 18. Months 19 to 22 add platform run costs.
- “Every year we do not do this, the number we are walking away from compounds at roughly 20%” applies the vendor's growth rate to savings. The table gives full-year savings growth of about 24.3% from Y3 to Y4 and 23.4% from Y4 to Y5. Total status-quo cost also grows below 20% because $255,000 stays flat.
- “waiting would cost only the ongoing $255K/year of homegrown-pipeline toil” leaves out the vendor savings. With a flat $1.4M vendor fee, the full build still saves $1.4M + $255,000 − $610,000 = $1.045M per full year after cutover.
- “Thursday, Sep 25, 2026” gives the wrong weekday. September 25, 2026 was a Friday.
- “The second attempt, in Q3, used the same facts and got a decision in one 30-minute meeting.” Sections 4.5 and 4.6 say the meeting ended without a priced fallback. Owen approved Phase 1 after the follow-up.

## case_studies/writing_the_promotion_packet.md
**Clips**

- **one-migration-holds-the-packet** (A)
  - Heading: The outcome, and the follow-up conversation with Diego
  - Idea: One unfinished migration holds the promotion until the next cycle, while the committee carries forward the evidence it already accepted.
  - Rests on: “No other changes to the packet anticipated.”
  - Steps: 1. Send the three sections of Noor's packet to July calibration. 2. Move Scope and Ambiguity into the cleared tray. 3. Move the two completed multiplier examples into that tray while the notifications-delivery commitment stops at the completion gate. 4. Route the missing migration back to Noor. 5. Carry the cleared evidence to January and leave one slot open for the migration result.
  - Numbers: The written decision clears two criteria and accepts two of three multiplier examples. July to January is six months.
  - Nearest: `two-rooms-find-the-same-gap`. This shows a deferral that carries forward cleared evidence and sends back only the missing work.

**Page faults**

- “Around month twelve, with the library built and proven on her own team but adoption elsewhere not yet started” conflicts with §3 placing cross-team adoption in months 10 to 18. Section 4 also puts the design approval and first live release in the months 12 to 17 log, after §3 says the build and proof phase ended in month 9.
- “Nine bullets, every one of them true, every one of them shipped.” The ninth says notifications-delivery committed to adopt next quarter. The committee says its migration had yet to start.
- “Five managers, including Liam Foster, meet for ninety minutes to review six packets, Noor's third on the agenda.” The people table identifies Liam as a Staff engineer.

## cross_functional_collaboration/cross_functional_collaboration.md
**Clips**

- **legal-finds-the-same-gap-before-or-after-build** (A)
  - Heading: 14. Case Study
  - Idea: The same privacy concern sends a sketch back for one change or sends a built feature back for redesign and pulls its public launch.
  - Rests on: “The launch was pulled the week it was supposed to ship.”
  - Steps: 1. Send the same usage-sharing sketch down two tracks. 2. Send one sketch to legal before mockups and add a gate that holds back small groups. 3. Send the other sketch through design and build, then send a launch notice to customers. 4. Send the built feature to legal and stop it at the same privacy check. 5. Pull back the launch notice and return the built feature for three weeks of redesign.
  - Numbers: §14 places the late check in week 11 and gives three weeks of redesign. The next feature reached legal in week one. The page gives no minimum group size.
  - Nearest: `one-objection-reroutes-the-plan`. This shows when the same finding arrives determining whether a sketch changes or finished work and a public launch get pulled back.

## design_docs_rfcs_and_adrs/design_docs_rfcs_and_adrs.md
**Clips**

- **the-rejected-plan-gets-built-again** (A)
  - Heading: 14. Case Study
  - Idea: A rejected sharding plan returns to implementation when the team leaves no decision record that a later engineer can find.
  - Rests on: “The two weeks of implementation work were discarded.”
  - Steps: 1. Move the merchant-ID plan from the meeting to implementation and set the regional plan aside. 2. Clear the meeting table without filing a decision record. 3. Bring the regional plan back to a new engineer and move it through scripting and staging. 4. Send the old Slack reference to the engineer and move the duplicate work to the discard pile. 5. Replay with an ADR filed at the meeting. Send the search straight to the rejected plan's rationale and move the engineer to a different option before implementation.
  - Numbers: §14 gives 14 months before the regional plan returned, two weeks of discarded work, and under a minute to find the ADR on a later search.
  - Nearest: `the-repo-remembers-between-sessions`. This shows a missing rejection rationale sending the same plan back into implementation, and a later search stopping that repeat.

## difficult_conversations_and_conflict/difficult_conversations_and_conflict.md
**Clips**
- **two-voices-keep-the-rest-off-the-table** (A)
  - Heading: 6.1 The pool of shared meaning
  - Idea: Two senior reviewers take every turn, so the group picks a design while evidence that could change the choice stays in other people's hands.
  - Rests on: "A design review where the two most senior people argue and everyone else stays quiet is not a review with two data points; it is a review that discarded everyone else's information before the decision got made."
  - Steps: 1. Give each reviewer a test card. 2. The two senior reviewers slide their cards to the center and pass the turn back and forth. 3. Other hands start toward the center, then pull back. 4. A hand stamps the design while the other cards are still held up. 5. Rewind and pass the turn around the table so the missing cards land before the stamp.
  - Numbers: The page names two senior reviewers. It gives no count for the others.
  - Nearest: `tasks-leave-before-the-draw`. Here the people and evidence stay in the room. Who gets a turn decides what reaches the table.

**Page faults**
- "A flat \"this doesn't work\" reads as contempt in a thread and reads as nothing at all said out loud on a call, same eleven characters." The phrase has 17 characters, including two spaces and the apostrophe.

## engineering_career_ladders/engineering_career_ladders.md
none

**Page faults**
- "Covered in §7 with the numbers: in self-selected Blind polls, only 24% of newly-leveled E5 engineers said they planned to stay, and 68% were unhappy with their assigned level (Blind over-indexes on negative sentiment, so read these as direction, not prevalence)." The page goes from §6 to §10. There is no §7.

## executive_communication/executive_communication.md
**Clips**
- **the-ask-moves-ahead-of-the-cutoff** (A)
  - Heading: 14. Case Study
  - Idea: Moving the request to the front lets the VP act on it before the next meeting cuts off the pitch.
  - Rests on: "When the meeting happened, she led with the ask in the first sentence."
  - Steps: 1. Feed the deck across the table one slide at a time, with the request at the back. 2. The VP reaches for the request, but Priya advances the deck in order. 3. The next appointment closes the meeting with the request still in the stack. 4. Rewind and slide the brief across with the request and cost at the top. 5. The VP moves one engineer token to Priya's team and parks the other on a date two weeks out.
  - Numbers: The case has 14 slides, from 4 + 3 + 3 + 2 + 1 + 1. The VP interrupts after 15 seconds with eight minutes left. The six-minute second meeting ends with one of two requested engineers approved.
  - Nearest: `window-edge-cuts-the-name`. Here the speaker moves the request ahead of the cutoff and gets a partial decision.

**Page faults**
- "The lesson Priya took from it, stated the way she later told it to her own reports: the first meeting failed for a structural reason, not a content reason — the same information, in the same person's head, produced a wasted thirty minutes once and a six-minute yes the second time, because the second version was built to survive an interruption at minute one instead of built to be watched start to finish." Thirty minutes was the booking. The meeting ran about eight minutes and 15 seconds, with the interruption at 15 seconds.

## giving_and_receiving_feedback/giving_and_receiving_feedback.md
**Clips**
- **praise-starts-to-trigger-the-shield** (A)
  - Heading: 6.2 Why the feedback sandwich fails
  - Idea: After repeated praise-correction-praise sequences, the listener starts blocking the opening praise as soon as it arrives.
  - Rests on: "Praise-criticism-praise trains exactly the wrong reflex over repeated use: the recipient learns that an opening compliment is the reliable signal a correction is coming, so they brace at the first positive sentence and stop absorbing it as praise at all — which means the technique quietly destroys its own first ingredient the second or third time it's used on the same person."
  - Steps: 1. Send a praise card to the listener, who takes it. 2. Send a correction card, and the listener raises a shield. 3. The closing praise card hits the shield. 4. Run the same sequence again, but the listener lifts the shield as the first praise card approaches. 5. Show that card bounce before the correction leaves the giver's hand.
  - Numbers: Each sequence has three parts. The page puts the learned response on the second or third use.
  - Nearest: `early-no-gives-the-letter-away`. Here repetition teaches the listener to block the signal itself, so the praise stops landing.

**Page faults**
- "Most engineers get almost no formal training in it, deliver it either too vague to act on or too blunt to hear, and receive it defensively even when it's accurate — and the research is uncomfortable on this point: a landmark meta-analysis found that feedback interventions made performance *worse* in a large minority of studies, not better." Section 6.3 says the figure is over 38% of 607 effect sizes across 131 papers. It gives no percentage of studies.

## hedging_commitment_and_disagreement/hedging_commitment_and_disagreement.md
**Clips**
- **the-objection-sets-the-test-bar** (A)
  - Heading: 14. Case Study
  - Idea: Two engineers stop trading objections when one sets a test condition and the other brings back a result against it.
  - Rests on: "if p99 write latency stays under 50ms at our projected peak of 2,000 writes/second, I'd be fine with synchronous."
  - Steps: 1 Pass the same proposal and objection back and forth. 2 Move Marcus's threshold onto an empty chart. 3 Send writes through the synchronous path. 4 Collect their timings and place the p99 marker below the threshold. 5 Send the result back to Marcus with the decision still open.
  - Numbers: The case gives 2,000 writes/second, a 20-minute run, and 38 ms p99. That is 12 ms below the 50 ms threshold.
  - Nearest: `one-thread-blocks-another-feature`. Its call settles the dispute directly. Here the meeting sets the test, and a later result comes back to the person who set the bar.

**Page faults**
- The case calls reporting p99 by Thursday "an outcome-by-date commitment (Section 4's third level)". Section 4 defines a deliverable-by-date as "A specific artifact (a diagnosis, a decision, a number) by a specific time". The promise is to report the number, whatever the test shows.

## incident_communication_and_postmortems/incident_communication_and_postmortems.md
**Clips**
- **the-approval-screen-leaves-out-the-warning** (A)
  - Heading: 6.4 Blameless postmortems
  - Idea: A replay shows that the warning existed when the engineer approved the rollback but stayed outside the approval screen.
  - Rests on: "The rollback approval flow does not surface the deploy dashboard by default; the on-call engineer approved based on the information the tool presented, which did not include the second regression."
  - Steps: 1 Put a warning tile on the deploy dashboard. 2 Send the rollback request to the engineer's approval screen. 3 Leave the warning tile on the separate dashboard as the approval goes through. 4 Freeze at the approval and pull back to show both screens. 5 Replay with the warning tile routed into the approval screen before the click.
  - Numbers: The example names a second regression. It gives no timestamps for this approval.
  - Nearest: `two-voices-keep-the-rest-off-the-table`. There, speakers keep evidence out of a group decision. Here, a tool keeps recorded evidence off the screen where one person acts.
- **one-filing-races-two-deadlines** (A)
  - Heading: 6.8 Regulatory reporting deadlines
  - Idea: Awareness and classification start two clocks for the same filing, and sending that filing starts the clock for the next report.
  - Rests on: "Several clocks can start on the same incident, and the incident commander's timeline is the evidence for when each one started, so the scribe's timestamps (§6.1) matter for compliance as well as for learning."
  - Steps: 1 Move an awareness token onto the timeline and start the first clock. 2 Move a classification token onto the timeline later and start the second clock. 3 Bring both deadline markers toward the same unsent report. 4 Send the report when the first marker reaches it. 5 Use that send to start the clock for the intermediate report.
  - Numbers: The DORA row gives 24 hours from awareness, 4 hours from classification, and 72 hours from the initial filing to the intermediate report. With classification at hour 22 in the clip, the two initial deadlines land at hours 24 and 26. Filing at hour 24 puts the intermediate deadline at hour 96.
  - Nearest: `one-launch-splits-at-two-deadlines`. It sends different work down two lanes. Here two clocks constrain one report, and its dispatch starts a third clock.

**Page faults**
- The running log says "14:26 - Rollback approved, @raj executing". The postmortem puts approval four minutes earlier with "14:22 - rollback approved by exec on-call given revenue exposure".
- Section 4 says "resolved means the underlying cause is actually fixed and monitoring has confirmed it won't recur". Section 6.1 allows "an actual fix deployed or a firm follow-up plan". The all-clear example also calls the issue "resolved" after a rollback alone.
- The escalation example says "Checkout is down for all US customers, started 14:02." The same escalation refers to "the affected 15%".
- "The pattern across all four is a configuration or data change, not a code deploy, pushed to every region at once into code that trusted its input." The DynamoDB row describes a delayed DNS Enactor and cleanup leaving one regional endpoint empty. It gives no simultaneous global push for that incident.

## influence_without_authority/influence_without_authority.md
**Clips**
- **one-sign-off-five-work-queues** (A)
  - Heading: 3. Core Principles
  - Idea: A VP's approval reaches every team at once, but each team still has to make room for the migration in its own sprint.
  - Rests on: "Getting formal sign-off from one VP does not make five team leads write the migration code; each of them re-decides whether to actually do it every sprint until it ships."
  - Steps: 1 Send the proposal to the VP and stamp it. 2 Fan copies out to five team queues. 3 Move the teams' scheduled work into their sprint slots while the migration cards wait. 4 Open the next sprint and let one lead pull the migration into a free slot. 5 Leave the other migration cards at their own queues.
  - Numbers: The principle names one VP and five team leads. The pitfall reports 15% adoption after six months in a separate example. The sprint choices in the clip are illustrative.
  - Nearest: `one-objection-reroutes-the-plan`. It frees approvals waiting behind an objection. Here approval reaches every team before any team makes room for the work.

**Page faults**
- "The fix, applied to the next platform launch by the same team, was the pre-wire protocol in §6.1". The pre-wire protocol is in §6.2. Section 6.1 is "Opening a proposal".
- "He briefed the platform director last, with a two-sentence summary, because by then there was nothing left to discover." The case calls the director an "influencer on the decider" and puts the accountable checkout EM before him. Section 6.3 says "objector, then influencer, then affected, then accountable, then decider last".

## interviewing_as_the_interviewer/interviewing_as_the_interviewer.md
**Clips**
- **the-question-hands-over-the-answer** (A)
  - Heading: 2. Intuition
  - Idea: A leading question gives the candidate an answer to return, while an open probe makes the candidate supply evidence from their own work.
  - Rests on: "A leading question produces evidence about how well the candidate can read your face."
  - Steps: 1 Slide an answer tile from the interviewer to the candidate inside the question. 2 Have the candidate pass the same tile back. 3 Send an empty question frame in the parallel interview. 4 Have the candidate fetch an action tile from a past project and put it in the frame. 5 Place both returned tiles side by side, with each tile still marked by its source.
  - Numbers: Section 6.4 contrasts a possible one-word "yes" with a probe that requires new content. The two lanes show those two examples.
  - Nearest: `the-room-cannot-follow-the-packet`. It shows what survives the trip to the panel. Here the exchange shows who supplied the answer before anyone writes a note.
- **scores-arrive-before-the-first-voice** (A)
  - Heading: 6.7 The debrief and the hiring decision
  - Idea: Interviewers submit their own scores before the meeting so a senior verdict cannot pull those scores toward it before they reach the table.
  - Rests on: "Every interviewer writes and submits an independent score with supporting notes before the debrief meeting starts, so no one's read is contaminated by hearing anyone else's first."
  - Steps: 1 In one room, put the senior interviewer's verdict on the table while everyone else still holds their notes. 2 Show a junior interviewer folding an objection away. 3 Rewind and have each interviewer submit a sealed score and notes before entering. 4 Put all the submissions on the table. 5 Give the junior interviewer the first turn so the objection reaches the group before the senior verdict.
  - Numbers: Section 3 describes five independent assessments. Section 6.7 gives the speaking order from least to most senior.
  - Nearest: `two-voices-keep-the-rest-off-the-table`. It shows evidence withheld during discussion. Here sealed submissions reach the table before discussion can change what people put forward.

## leadership_and_org_vocabulary/leadership_and_org_vocabulary.md
**Clips**

- **the-recovery-plan-has-two-owners** (A)
  - Heading: 6.1 A worked RACI, and where it breaks
  - Idea: A slipped migration sends the recovery plan back and forth between two owners until one person takes it.
  - Rests on: “When the migration slipped by three weeks, neither felt singularly on the hook for the recovery plan, and the postmortem's first finding was "no one owned re-planning once week one revealed the estimate was wrong."”
  - Steps: 1. Marcus and Dana push the migration toward its deadline. 2. It misses the deadline and sends a recovery plan back to Priya. 3. Priya and her manager pass the plan back and forth as work piles up. 4. The manager moves to Consulted and sends input to Priya. 5. Priya returns one plan to both engineers.
  - Numbers: Two engineers, two original owners, one final owner, and a three-week slip, all from the worked RACI.
  - Nearest: `deadlock-two-transfers`. Here the same plan moves between two people who can each take it. The fix gives one person the plan and keeps the other person's input.

- **team-boundaries-become-api-boundaries** (A)
  - Heading: `Conway's Law and the Inverse Conway Maneuver`
  - Idea: Moving work between teams changes which calls cross team boundaries and where an API forms.
  - Rests on: “The practical reading: your system's architecture will end up mirroring your org chart whether you plan it or not, because interfaces between components tend to form wherever two teams need to coordinate.”
  - Steps: 1. Put product and platform pieces in each of two team areas. 2. Send calls across the team line at several points and join each pair with a connector. 3. Replay the build with the platform pieces in one area and the product pieces in the other. 4. Send product calls through one shared gate to reach the platform pieces.
  - Numbers: Two teams from the page's example. The pieces and paths are illustrative.
  - Nearest: `one-sign-off-five-work-queues`. Here moving the teams changes where interfaces form.

**Page faults**

- The case study calls it “just concurrence (nobody objecting).” The definition says, “*Concurrence* means most people are fine with a decision, without every objection being resolved.” Silence can pass the first test without passing the second. A majority can pass the second while some people still object.

## mentorship_and_sponsorship/mentorship_and_sponsorship.md
**Clips**

- **the-setback-reaches-the-sponsor** (A)
  - Heading: 6.2 What a sponsor actually does, concretely
  - Idea: A sponsor gives up their seat for another engineer and shares the cost when the engineer stumbles.
  - Rests on: “When the person they sent to the meeting, or put on the project, or vouched for in calibration, stumbles, a sponsor absorbs some of the consequence rather than distancing themselves from the choice.”
  - Steps: 1. The sponsor passes their meeting seat to the engineer. 2. The engineer walks in with the sponsor's name clipped to their work. 3. A setback sends the work back across the table. 4. The sponsor steps in beside the engineer and takes part of the returning load.
  - Numbers: One seat and two people from the meeting example. The page gives no size for the cost.
  - Nearest: `the-room-cannot-follow-the-packet`. Here a seat moves to someone else, and the cost travels back to the person who gave it up.

- **the-keyboard-goes-back-down-the-ladder** (A)
  - Heading: 6.4 Growing a junior into an owner
  - Idea: Taking the keyboard back clears one task faster and sends later tasks back to the mentor.
  - Rests on: “It is never faster across the six months it takes to grow someone who can do this without you, and every time the keyboard gets taken back, the ladder resets closer to the bottom than it was.”
  - Steps: 1. The mentor types while the junior watches. 2. The keyboard moves to the junior. 3. At a snag, the mentor takes it back and clears the task. 4. The next snag sends the keyboard back to the mentor again. 5. Replay with the keyboard staying put as the mentor moves to review. 6. Routine work goes straight to the junior, and only a serious snag reaches the mentor.
  - Numbers: Four rungs from the delegation ladder and six months from the quoted example.
  - Nearest: `the-question-hands-over-the-answer`. Here the same handoff changes who gets the next task over several rounds of work.

## negotiation_for_engineers/negotiation_for_engineers.md
**Clips**

- **offers-cross-only-where-the-ranges-meet** (A)
  - Heading: 6.1 Getting to Yes — the four principles, named exactly
  - Idea: Each side stops offers beyond its own limit, and a gap between the limits sends the parties to their fallback options.
  - Rests on: “Your reservation price and theirs bound the Zone of Possible Agreement.”
  - Steps: 1. Slide two tracks together, each with a stop set by one party. 2. Send an offer along the shared stretch until both sides take it. 3. Replay with one track ending at week two and the other starting at week three. 4. Send offers from both sides and let each hit the other side's stop. 5. Turn the parties onto their separate fallback paths.
  - Numbers: The page gives a three-week minimum and a two-week maximum, so the gap is one week. The first replay uses an illustrative overlap.
  - Nearest: `only-the-narrow-strip-is-left`. Here each party independently stops offers, and both can leave by separate paths when the tracks fail to meet.

**Page faults**

- “You cannot negotiate well without knowing your own walk-away point (BATNA) before the conversation starts.” Section 6.3 distinguishes the two. The BATNA is what happens if the deal fails. The walk-away point is the worst deal you would accept before taking that alternative.

## performance_reviews_and_promotions/performance_reviews_and_promotions.md
**Clips**

- **the-prevented-incident-leaves-an-empty-slot** (A)
  - Heading: 6.1 The brag doc, kept weekly
  - Idea: A review built from old records can recover what shipped and lose the intervention that stopped a bad change from shipping.
  - Rests on: “None of these generate an artifact on their own — no PR, no ticket, no dashboard entry — which is precisely why they are the first things lost to memory and the first things a thin packet is missing.”
  - Steps: 1. Send a risky migration toward production. 2. A review stops it, and the incident slot stays empty. 3. Move the calendar from March to November. 4. Pull shipped-work records into the packet and leave the prevention slot empty. 5. Replay with a March note that links the review and names its witnesses. 6. Pull that note into the November packet.
  - Numbers: March to November is eight months. The March 4 sample entry names PR `#4021` and two witnesses.
  - Nearest: `the-room-cannot-follow-the-packet`. Here the evidence goes missing during reconstruction, before the packet reaches the panel.

**Page faults**

- “A "no" has exactly three real causes, and they require different responses” conflicts with the calibration table, which gives another failure mode: “A strong packet loses to a louder advocate, or a weak packet wins on manager enthusiasm alone.” The list gives no place to advocacy changing the result when the work and evidence meet the bar and a slot exists.

## precise_technical_vocabulary/precise_technical_vocabulary.md
**Clips**

- **both-step-into-the-same-lane** (A)
  - Heading: `Deadlock` vs `livelock` vs `starvation`
  - Idea: Two people keep clearing a hallway for each other and keep blocking the same lane.
  - Rests on: "**Livelock**: threads are actively running, not blocked, but their state changes are all reactions to each other with no forward progress — two people repeatedly stepping aside for each other in a hallway."
  - Steps: 1. Two people walk toward each other. 2. Both sidestep into the same lane. 3. Both spot the clash and step into the other lane. 4. They repeat while neither reaches the opposite end.
  - Numbers: Two people from the page. Two lanes for the animation.
  - Nearest: `deadlock-two-transfers`. The workers there stop and wait. Here both keep moving, and each move recreates the block.

- **the-link-carries-bytes-the-file-never-gets** (A)
  - Heading: `Throughput` vs `bandwidth` vs `goodput`
  - Idea: Headers and repeat packets cross the same link as file data, but only unique file bytes reach the file.
  - Rests on: "**Goodput** is narrower still: only the useful application payload that arrives, excluding headers, retransmitted duplicates, and protocol framing — goodput is always less than or equal to throughput, which is always less than or equal to bandwidth."
  - Steps: 1. Packets enter a link with some slots empty. 2. File bytes and their wrappers cross together. 3. A repeat packet crosses too. 4. At the receiver, wrappers and the repeat fall into a side tray. 5. Unique file bytes join the file.
  - Numbers: The page gives 10, 7.8, and 7.1 Gbps. The gaps are 2.2 Gbps of unused capacity and 0.7 Gbps of carried bytes excluded from goodput.
  - Nearest: `lost-position-is-skipped-lost-hit-is-resent`. That shows which lost data gets resent. Here the receiver sorts bytes that crossed into file data and overhead, with spare link capacity visible.

- **each-conflict-sends-another-email** (A)
  - Heading: 14. Case Study
  - Idea: Each conflict sends an email and starts the next retry while the ledger keeps a single refund.
  - Rests on: "The client's blanket \"retry on non-2xx\" logic treats 409 as transient and retries, re-firing the email side effect that isn't itself idempotent even though the refund is."
  - Steps: 1. A request puts one refund in the ledger and sends an email. 2. The client times out and sends the same request again. 3. The ledger rejects a second entry, but another email goes to the inbox. 4. The 409 returns to the client and sends the request around again. 5. The inbox fills while the ledger stays at one entry.
  - Numbers: The case compares one landing with five. One 201 and four 409s give one refund and five emails.
  - Nearest: `replay-sends-the-email-twice`. Here the reply itself launches the next replay, and the ledger and inbox take different paths on every retry.

**Page faults**

- "**Durability** is the probability a stored object is not lost, ever, independent of whether it can be fetched right now." The same paragraph measures S3 durability over one year. A one-year probability does not give a lifetime probability.
- "**Lock-free**: at every step, *at least one* thread makes progress, even if any individual thread could be starved forever by bad luck (CAS loops that keep losing)." A failed CAS attempt can be a step in which no operation completes. The guarantee is system-wide progress over time, not progress on every step.
- "A **percentile** answers \"what value does N% of the population fall below\" — p99 latency of 400ms means 99% of requests finished in 400ms or less, and 1% took longer." If all 100 requests finish at 400ms, p99 is 400ms and none take longer.

## scope_impact_and_ownership/scope_impact_and_ownership.md
**Clips**

- **the-page-outlives-the-ticket** (A)
  - Heading: 4.1 Ownership vs. assignment vs. accountability
  - Idea: Dana's ticket closes, the team changes twice, and a later gateway page reaches a team name with no person to receive it.
  - Rests on: "Six months later the gateway starts dropping legitimate traffic under load, and the incident channel has to figure out, in real time, who to page — the ticket that created the rate limiter has long since closed, the platform team has rotated its members twice since, and the wiki page naming the platform team as \"owner\" hasn't been updated to name Dana or anyone else specifically."
  - Steps: 1. The ticket moves to Dana. 2. The rate limiter moves into the gateway and the ticket goes to the closed pile. 3. Team members rotate out twice while the wiki entry stays in place. 4. Requests hit the limiter and drop. 5. The incident page follows the wiki entry to the team name and stops before it reaches a person.
  - Numbers: Two weeks to build, six months to the incident, and two team rotations, all from the case.
  - Nearest: `the-recovery-plan-has-two-owners`. That plan bounces between two people. Here a closed assignment and a stale team entry leave the page without a named recipient.

**Page faults**

- "A high PR count is easy to measure and easy to mistake for impact, but it measures throughput, not leverage or blast radius — 200 small, independently-reviewed PRs against one service can add up to less real impact than the 3-PR retry library from the §3 worked example that four other teams adopted." The §3 Staff row says “gets three of the four teams to adopt it without being asked to chase them down”.
- "The fleet — a bug in the shared library now affects twelve services at once instead of one" gives all twelve services the shared-library bug. The same row assigns those services to four teams, only three of which adopted the library.
- "Quantified consequence: thirty-four of forty services left mid-migration for a year means thirty-four teams are carrying two supported RPC patterns instead of one, and the resulting doubled on-call runbook surface is a cost the engineer who started the migration generated and did not retire — that cost accrues every month the tracking doc stays quiet, whether or not anyone is currently looking at it." `40 - 6 = 34` counts services. The page gives no count of their owning teams.

## scope_prioritization_and_saying_no/scope_prioritization_and_saying_no.md
**Clips**

- **one-person-catches-the-interrupts** (A)
  - Heading: 6.6 Protecting the team's focus
  - Idea: Routing questions to one rotating person lets the rest of the team keep its place in planned work.
  - Rests on: "One person per week (or per sprint) is designated the interrupt-catcher: they take the Slack questions, the \"can someone just look at this\" requests, the small unplanned asks, while everyone else's calendar stays genuinely protected."
  - Steps: 1. Engineers move work along parallel lanes. 2. Questions pull engineers out of several lanes. 3. After answering, each walks back through earlier work before moving forward again. 4. Replay the same questions through one person's lane. 5. The other lanes keep moving. 6. At the week boundary, the duty passes to the next person.
  - Numbers: One person per week or sprint. The page's five-minute question costs thirty minutes in total, which implies twenty-five minutes to resume.
  - Nearest: `one-core-swaps-two-tasks`. That shows a worker switching between tasks. Here the same incoming questions take a different route, so several workers avoid the switch and the reload.

**Page faults**

- “A number that looks objective but is actually five guesses multiplied together” conflicts with §6.5. RICE has four inputs, and the formula multiplies three and divides by effort.
- "Here are three ways to get you something real by the 15th." Option C puts the 15th four weeks away. Option A ships in eight weeks and names no earlier delivery.
- “shippable in one engineer-week without touching the compliance work” conflicts with “the team is already at full capacity against it.” A fully allocated team has zero engineer-weeks free. The case names no source for the extra week.

## staff_plus_archetypes/staff_plus_archetypes.md
**Clips**
- **the-borrowed-badge-stops-peer-warnings** (A)
  - Heading: Right Hand
  - Idea: A Right Hand uses the executive’s badge outside the assigned work, so peers stop bringing them the warnings the executive needs.
  - Rests on: "Within a couple of quarters, other engineers stop bringing the Right Hand real technical concerns — because raising something with them now feels like raising it with the executive directly, with all the political weight that carries — and the Right Hand loses the peer-level technical signal the role depends on to be useful in the first place."
  - Steps: 1. The executive hands over a problem and a badge. 2. Peers bring warning slips to the Right Hand’s desk. 3. The Right Hand takes the badge into meetings beyond that problem. 4. A peer starts toward the desk, sees the badge, and pockets a warning slip. 5. The Right Hand returns to the executive with an empty folder.
  - Numbers: The pitfall gives a couple of quarters for peers to stop bringing concerns.
  - Nearest: `two-voices-keep-the-rest-off-the-table`. Here peers stop sending warnings before the meeting because the person they used to tell now speaks for the executive.

**Page faults**
- “I am the Tech Lead for Checkout.” The packet example credits a Tech Lead with the same Checkout idempotency standard, adoption by 14 services over two quarters, and drop from six duplicate-charge incidents per quarter to zero. The case study calls that work an Architect gap and says Priya became an Architect.

## story_portfolio_and_star_frameworks/story_portfolio_and_star_frameworks.md
**Clips**
- **the-second-probe-runs-off-the-script** (A)
  - Heading: 5. Models & Frameworks Diagrammed
  - Idea: Two answers hold up through the first probe, but only the remembered event has another detail to give when the next probe follows the first.
  - Rests on: "A rehearsed script and a real memory look identical for the first follow-up and diverge sharply on the second — a script has a fixed depth and a memory does not."
  - Steps: 1. Two candidates hand over matching story cards. 2. The first probe reaches into both stories and brings back a detail from each. 3. The second probe follows each detail back to the decision it describes. 4. One probe runs off the end of the script. 5. The other pulls a further detail from the remembered scene and carries it back to the interviewer.
  - Numbers: The first and second follow-ups come from §5.
  - Nearest: `the-question-hands-over-the-answer`. Here both candidates answer the same first probe. The next probe tests how much detail each answer can supply.

**Page faults**
- “A story with no number is an anecdote, not evidence.” §6.4 allows two substitutes when there is no number. One is an observable change in someone’s behavior. The other is a decision made or a risk retired.

## team_health_and_sustainable_pace/team_health_and_sustainable_pace.md
**Clips**
- **each-departure-shortens-the-pager-rotation** (A)
  - Heading: 10. Common Pitfalls
  - Idea: Each engineer who leaves makes the pager come back sooner for those who stay, and new hires inherit the same source of pages.
  - Rests on: "The three new hires inherited the same broken rotation and two of them left within a year."
  - Steps: 1. The pager moves around five desks. 2. Three engineers leave one at a time, and each pass skips another empty desk. 3. The pager bounces between the last two desks while alerts keep arriving. 4. Three hires fill the empty desks and take their turns. 5. Two hires leave, and the pager starts coming back sooner again.
  - Numbers: The pitfall starts with five engineers. Three leave in four months. Three hires bring the group back to five, and two of those hires leave within a year.
  - Nearest: `one-person-catches-the-interrupts`. Here departures shorten the rotation, and hiring leaves the source of the interruptions in place.

- **the-next-retro-starts-with-last-times-card** (A)
  - Heading: 6.7 The retro that changes something
  - Idea: An owner carries a retro item into the work and brings the result back for review before the team adds more items.
  - Rests on: "This alone converts a retro from a venting session into a process with memory."
  - Steps: 1. A loose action card stays on the table as the first retro ends. 2. At the next retro, a second copy of the same card lands on the table. 3. Replay with Priya taking the first card and putting it on her workbench. 4. She brings the card and the rewritten script back at the next retro. 5. The team checks the result while the new cards wait.
  - Numbers: The worked example sets the next Friday retro as the due date and calls for the script to halt on a spike above 2%.
  - Nearest: `the-rejected-plan-gets-built-again`. Here the open item goes to an owner and returns as the next meeting’s first check.

**Page faults**
- “Six quiet signals a staff-plus engineer should notice before a manager does, and the condition each one usually indicates underneath it — see §6.1 for what to do about each.” The table in §6.2 lists seven signals and gives the response for each.
- “He retunes the threshold in an afternoon, which alone should cut weekly volume by roughly a third.” The alert accounted for 5 of roughly 30 pages, about one-sixth. A one-third weekly cut would need a separate weekly breakdown.
- “The book wants pages "very flat over time, with a likely median value of 0", and warns that a component that pages every day (a median above one incident a day) means something else is likely to break soon.” One incident every day gives a median of one. Paging every day does not establish a median above one incident.

## technical_leadership_and_execution/technical_leadership_and_execution.md
**Clips**
- **one-email-crosses-before-the-other-seven** (A)
  - Heading: 6.3 The vertical slice
  - Idea: One real password-reset email crosses the whole system while the other event types are still unwired.
  - Rests on: "The reason to do this before completing any one layer: a fully-built queue with no consumer proves nothing about whether the design works end to end, and a fully-built consumer with no real events flowing into it is being tested against fake data the whole time it's built."
  - Steps: 1. The monolith sends events into a finished queue with no consumer, and they pile up. 2. In a separate lane, a test event enters directly at the consumer and skips the queue. 3. Show the thin build with one password-reset event leaving the monolith. 4. It crosses the queue to the new service, which sends the email to an inbox. 5. Wire the other seven event types into the path the first event took.
  - Numbers: §6.1 gives the first milestone one week and two engineers. One event type goes first, and seven follow, for eight total.
  - Nearest: `one-launch-splits-at-two-deadlines`. Here a single real event proves that all the layers connect before the team builds out the other event types.

**Page faults**
- “A one-line goal decomposed into three milestones and seven assignable pieces.” §6.1 lists three pieces per milestone, for nine.
- “Each numbered line is small enough to estimate in days, has exactly one name next to it, and either merges independently (1.1) or has an explicit, named dependency (1.3 needs 1.2).” Line 2.1 lists two owners, B and C.
- “Last week: wired 3 more event types (billing, password-reset, invite);” The status is dated August 24, 2026. It marks the walking skeleton done on August 10, and §6.1 says that skeleton already wired password-reset.
- “One open risk: digest emails need a design decision on the cron-job boundary by Wednesday or the milestone slips 3-4 days.” The next sentence gives August 27 as the deadline. In 2026, August 27 is Thursday.
- “A payments team completed a migration off a deprecated queueing system in June, on schedule, with a demo that impressed the org: the new path handled 100% of live traffic, correctly, under load.” The case later says legacy tools still sent 2% of traffic through the old queue and had never migrated. If those calls count as live traffic, only 98% moved.

## technical_strategy_and_vision/technical_strategy_and_vision.md
**Clips**
- **past-broker-choices-route-the-next-request** (A)
  - Heading: 5. Models & Frameworks Diagrammed
  - Idea: A shared policy takes shape from prior broker choices, then routes future designs through a default path or an exception review.
  - Rests on: "Here four of five docs chose Kafka, so the strategy writes that down and decides what happens to the SQS outlier."
  - Steps: 1. Five completed design docs arrive at the same table. 2. Four Kafka choices stack together while the SQS choice stays beside them. 3. The stack becomes the default route, and the SQS doc feeds a narrow side route. 4. A new async design takes the Kafka route, while an AWS-native event source takes the SQS route. 5. A design that fits neither route goes to the architecture group for a decision.
  - Numbers: §5 gives four Kafka choices out of five docs. §6.2 gives the architecture group two weeks to answer an exception.
  - Nearest: `the-rejected-plan-gets-built-again`. Here several past decisions form one rule that routes future designs, including a path for exceptions.

**Page faults**
- “A document missing the diagnosis is a goal; one missing the actions is a wish.” §10 gives a counterexample to the first clause. The CTO’s Kubernetes mandate sets a policy without a diagnosis.

## technical_writing_for_engineers/technical_writing_for_engineers.md
**Clips**
- **two-options-miss-the-write-queue** (A)
  - Heading: The MECE test, applied
  - Idea: Two proposed fixes drain the same read queue while writes pile up at the bottleneck.
  - Rests on: "These overlap (a cache improvement and adding replicas both address read load through different means) and are not exhaustive (nothing addresses write load, which turns out to be the actual bottleneck)."
  - Steps: 1. Read and write requests split into two lanes. 2. Writes pile up at a narrow gate. 3. Cache and replica cards move from the proposal into the read lane and divert reads. 4. The vague database card stays on the proposal while writes back up. 5. Rewind and lay out the lanes before placing the cards. 6. Slide each card to the lane it serves. Both fixes land on reads, and the backed-up write lane has an empty slot.
  - Numbers: The weak list has 3 suggestions. The page names 2 that address reads and 0 that address writes.
  - Nearest: `one-to-one-match-leaves-no-duplicate`. Here two different fixes serve the same lane while the queue that needs a fix keeps growing.

**Page faults**
- "The ask is in the first sentence, not the last paragraph." The recommended SCQA opening puts the answer and sign-off ask in sentence 4.
- "What changed: every hedge word is gone, replaced by two numbers and a stated consequence." The rewrite gives 3 latency values: 200 ms, 500 ms, and 340 ms.
- "What changed: the first two sentences were deleted and nothing was lost." The weak opener has 1 sentence.

## upward_and_async_communication/upward_and_async_communication.md
**Clips**
- **the-old-date-collects-commitments** (A)
  - Heading: 6.3 "No surprises" — the arithmetic
  - Idea: The same launch slip moves one date early or pulls apart several downstream plans late.
  - Rests on: "The cost is not about the slip; it is about how long the organization operated on a false premise before finding out."
  - Steps: 1. Split the same project timeline into two lanes, with a launch marker at week 8 in each. 2. At week 2, send a slip notice down the first lane and move its marker to week 10. 3. Let marketing, sales, and dependent teams attach their plans to week 10 in that lane. 4. Keep the second lane's notice at the sender while those teams attach their plans to week 8. 5. Send the late notice and move the second marker to week 10. 6. Pull the second lane's commitments off week 8 and move them back to their owners for replanning.
  - Numbers: §6.3 gives an 8-week plan and a 2-week slip, so the launch moves from week 8 to week 10. The early notice goes out in week 2. The late notice goes out the week before launch.
  - Nearest: `legal-finds-the-same-gap-before-or-after-build`. Here separate teams build plans around a shared date, and a late notice sends those plans back to their owners.

- **the-recap-books-work-nobody-approved** (A)
  - Heading: 6.8 AI meeting summaries as the record
  - Idea: A recap sends tentative work into a sprint and drops the open decision that needs a follow-up.
  - Rests on: "What changed: the weak recap turned a maybe into a commitment, dropped the one item that was explicitly not decided, and left the action item without an owner."
  - Steps: 1. Send a caching proposal and an open fraud-scoring decision out of the meeting toward the recap. 2. Let the recap pass a caching work card through and drop the open decision. 3. Send the recap to a person who missed the meeting. 4. Show that person put caching into the next sprint while the Friday review slot stays empty. 5. Rewind and put the meeting owner between the draft and the recipients. 6. Send a caching spike to Priya and return the open decision to Friday's review with Risk.
  - Numbers: The weak recap promises caching next sprint. The owner's edit assigns a spike to Priya and puts the fraud-scoring decision back on Friday's agenda.
  - Nearest: `the-approval-screen-leaves-out-the-warning`. Here a summary both drops an open decision and creates work that recipients can schedule.

**Page faults**
- "Same fact — the project is two weeks behind — at four different disclosure points." The paragraph gives 2 disclosure points: week 2 and the day before launch.
- "A weekly update that gets read has four fields, in this order, and nothing else:" The case study adds a fifth field, `confidence in current plan: high / medium / low`, as its takeaway.
