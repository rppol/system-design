# ml: clips, stills and page faults

Source: `src/main/java/com/rutik/systemdesign/ml/`. Paths below are relative to it.
Strength: A = the page is hard to understand without the clip, B = the clip helps.
"Rests on" is copied from the page. "Same idea" names a page that can show the same clip.

## active_learning_and_weak_supervision/active_learning_and_weak_supervision.md

Clips

- **label-at-the-boundary** (A)
  - Heading: 2, Intuition (also 5, Pool-based active learning loop)
  - Idea: each bought label near the decision line moves the line, a label far from it changes nothing.
  - Rests on: "Active learning spends budget *at the boundary*, where one label resolves the most ambiguity"
  - Steps: 1 two groups of grey points, a rough line from a small seed. 2 a random label lands deep in one side, the line stays. 3 again, stays. 4 start again: the model marks the points near the line. 5 a person labels one, the line moves. 6 retrain, mark again, label, the line settles. 7 same labels spent, better line.
  - Numbers: none needed. Point places are example values. 2-5x fewer labels (1) for the last caption.
  - Diagram: adds to the pool-based loop flowchart.
  - Same idea: `case_studies/design_ner_pipeline.md`, `llm/data_flywheels_and_continuous_learning`.
- **confident-blind-spot-never-asked** (B): a model sure and wrong in one region never queries it, a random share does (10, Pitfall 3).
- **batch-of-near-copies** (B): top-k by uncertainty picks one tight cluster, diversity spreads the batch (10, Pitfall 2).
- **copied-rule-votes-twice** (B): two copies of one 70% rule always win the vote, a label model down-weights them (3).

Stills

- 6, "Walk one example" (three pool examples): three small bar charts of A, B, C class probabilities, each marked with the function that picks it (C least confidence 0.6000, A margin 0.0200, B entropy 1.2877).

Page faults

- 5, quadrant chart: "Broad keyword": [0.6, 0.55] is in quadrant 1, "Ideal keep", at 0.55 accuracy. The text says high-coverage low-accuracy functions "should be pruned or fixed". Put it below 0.5 on the y axis.

## active_learning_and_weak_supervision/semi_supervised_learning.md

Clips

- **unlabeled-points-show-the-gap** (A)
  - Heading: 2, Intuition
  - Idea: with a few labels alone the decision line cuts through a cluster, the unlabeled points show the empty gap and the line moves into it.
  - Rests on: "With only labels you would draw a boundary that cuts straight through a valley."
  - Steps: 1 one labeled point of each class. 2 a line halfway between them. 3 grey unlabeled points appear in two curved clusters. 4 the line cuts through one cluster: wrong. 5 the line moves into the low-density gap. 6 each cluster takes the colour of its one label. 7 if the clusters mix classes, the same move is wrong.
  - Numbers: none needed. Point places are example values.
  - Diagram: none for this, new.
  - Same idea: `self_supervised_and_contrastive_learning/`, `unsupervised_learning/`.
- **wrong-guess-becomes-a-label** (A)
  - Heading: 10, Pitfall 1 (also 4.3 and 14)
  - Idea: a sure but wrong pseudo-label goes into the training set, the model learns it and gets surer.
  - Rests on: "The model labels its own uncertain predictions as ground truth, retrains on them, and grows MORE confident in its mistakes each round -> error compounds."
  - Steps: 1 a few labeled points, many unlabeled. 2 bar 0.6 lets a wrong guess pass. 3 it joins the labeled set. 4 retrain, the line bends around it. 5 its neighbours now pass the bar too. 6 after three rounds a small class is gone, gold test accuracy 0.78 to 0.71 while pseudo-label accuracy reads 0.94. 7 one fix: bar 0.95, strong view, labels made again each step.
  - Numbers: tau 0.6 and 0.95; 0.78, 0.71, 0.94, three rounds (14).
  - Diagram: adds to the self-training loop (5.2).
  - Same idea: `computer_vision/self_supervised_vision.md`, `llm/data_flywheels_and_continuous_learning`.
- **labels-flow-along-the-graph** (B): seed labels hop along strong edges and stop at the weak 0.1 edge (5.3).
- **confidence-gate-opens-as-model-learns** (B): 6 of 64 pass the 0.95 gate early, 58 of 64 late, so FixMatch needs no ramp (6.2).
- **teacher-trails-the-student** (B): the EMA teacher smooths the jitter of the student, half-life 693 steps (6.3).

Stills

- 6.3 Mean Teacher: flowchart. Two views of one input go to student and teacher, MSE between the outputs, gradient to the student only, EMA 0.999 from student to teacher, BatchNorm buffers copied.
- 6.6: a line chart of fraction of max weight over step/ramp_steps: 0.7, 6.0, 28.7, 73.2, 95.1, 100%, against a straight linear ramp.
- 10, Pitfall 8: three bars. From scratch 48%, FixMatch 81%, linear probe on DINOv2 79%, all on 250 labels.

Page faults

- 14: the case study says "only 5,000 (1%) are labeled" and "no budget to label more", then "Carve out a *randomly-sampled* 5,000-image gold test set". The test set would use every label or need new ones.
- 14 against 13 item 10: the case study reports the SSL delta against a from-scratch model (78%). Best practice 10 says "not against a from-scratch model".
- 1 says FixMatch reaches "~88–94% test accuracy on CIFAR-10 with only 40 labels". The 5.4 chart has 88 at 40 labels and 94 at 250. 94 at 40 labels looks wrong (needs source).
- 7 and Q&A: UDA on IMDb with "20 labeled examples per class". The paper may say 20 examples in total (needs source).
- 6.3: "Ten times less retention per step" for 0.999 to 0.99. The step forgets ten times more, retention is not ten times less. Wording.

## adversarial_ml_and_robustness/adversarial_ml_and_robustness.md

Clips

- **small-steps-stay-in-the-box** (A)
  - Heading: 6, FGSM and PGD
  - Idea: one big signed step lands on a corner of the allowed box, many small steps with a pull back into the box find a worse point.
  - Rests on: "Take many small FGSM steps instead of one big one, and after every step drag the input back inside the epsilon-ball if it wandered out."
  - Steps: 1 a clean input in a square box of side epsilon, the class boundary near it. 2 FGSM reads the slope once, jumps to a corner. 3 it is still on the right side. 4 start again: PGD begins at a random point. 5 small steps, the slope is read again each time. 6 a step leaves the box, it is pulled back to the edge. 7 it slides along the edge and crosses the boundary.
  - Numbers: epsilon 0.03, alpha 0.007, 40 steps (6). The path and the boundary are example values.
  - Diagram: adds to the FGSM/PGD flowchart (5).
  - Same idea: `llm/llm_security` if it shows gradient attacks on prompts, else none.
- **hidden-gradient-looks-safe** (A)
  - Heading: 14, Broken -> fix (also 10, Pitfall 2)
  - Idea: a step that passes no gradient back blinds the attack and not the model's weakness, an adapted attack gets through.
  - Rests on: "The JPEG step simply returned near-zero gradients, so the attack never found a direction to move in."
  - Steps: 1 image goes through JPEG, then the model. 2 the attack asks for the slope. 3 nothing comes back through JPEG, the image stays. 4 score reads 0.70 robust. 5 BPDA treats JPEG as identity on the way back. 6 the slope arrives, the image moves, the label flips. 7 real robust accuracy 0.06.
  - Numbers: JPEG quality 75, 0.70, 0.06, 40 steps (14).
  - Diagram: adds to the defense pipeline, new for this.
  - Same idea: none.
- **noisy-copies-vote-for-a-radius** (A)
  - Heading: 6, Randomized smoothing
  - Idea: vote over many noisy copies of one input, and the share of the winner gives a radius that no attack can cross.
  - Rests on: "the more decisively the top class survives noise, the further you can prove no attack reaches."
  - Steps: 1 one input point near a boundary. 2 noisy copies scatter around it. 3 each copy gets a label. 4 count: the top class has 99%. 5 a circle of radius 0.582 appears. 6 a point closer to the boundary: 60%, circle 0.063. 7 an even vote gives no circle.
  - Numbers: sigma 0.25, p_top 0.5/0.6/0.99, R 0/0.063/0.582 (6 table).
  - Diagram: none, new.
  - Same idea: none.
- **tiny-changes-add-up** (B): 784 pixels each move 0.1 and the score moves 7.84 (3).
- **trigger-wakes-the-backdoor** (B): the poisoned model is right on clean input and wrong only with the patch (5).

Stills

- 6, norms: three shapes around one point, a square for L-infinity, a circle for L2, a single-axis spike for L0, with the two example vectors marked.
- 6, "Walk the radius": a line of R = 0.25 x Phi_inverse(p_top) from 0.5 to 0.999.

Page faults

- 6, norms: "L0 = 1        (25x smaller". The other L0 is 4, so 1 is 4 times smaller.
- 14 Broken -> fix: the calls pass `eps=8 / 255`, but `pgd_attack` takes `epsilon`. Both calls fail with a TypeError.
- 14 Step 1: "They run AutoAttack", but `evaluate_robustness` runs 40-step PGD.
- 5, evasion diagram: "label: panda 0.99". The known figure from the paper is panda 57.7% (needs source).

## anomaly_detection/anomaly_detection.md

Clips

- **few-cuts-isolate-the-outlier** (A)
  - Heading: 4.4, Isolation Forest
  - Idea: random cuts fence off a lone point after a few splits, a point inside a crowd needs many.
  - Rests on: "Anomalies require **fewer splits to isolate** (shorter root-to-leaf path)."
  - Steps: 1 a dense cloud and one far point. 2 a random cut. 3 two more cuts, the far point is alone: depth 3, score 0.816. 4 start again with a point in the cloud. 5 cut after cut, still not alone. 6 at depth 11 it is alone: score 0.475. 7 many trees, average the depth, 0.5 is the normal pivot.
  - Numbers: depths 3 and 11, scores 0.816 and 0.475, c(256) 10.24 (4.4 table). The page caps trees at depth 8, so say 11 is the estimated path.
  - Diagram: none on this page, new.
  - Same idea: `ensemble_methods/random_forests.md` 4.5, `case_studies/design_anomaly_detection.md`, `case_studies/design_fraud_detection.md`. One clip.
- **alert-bar-moves-precision-recall** (A)
  - Heading: 6.2, What the threshold actually costs
  - Idea: move the bar up the score axis: false alarms fall fast, caught anomalies fall slowly, the team's budget picks the row.
  - Rests on: "Moving the threshold trades one directly for the other"
  - Steps: 1 scores of 100,000 normal and 100 anomalies on one axis. 2 bar at p95: 5,097 alerts, 97 caught, precision 1.9%. 3 p99: 1,085 alerts. 4 p99.5: 578. 5 p99.9: 160 alerts, 60 caught, 37.5%. 6 p99.99: 45 alerts, 35 caught. 7 a team can read 200 a day, so p99.9.
  - Numbers: all from the 6.2 table.
  - Diagram: adds to the histogram and the sweep chart (5). Keep the fault below in mind.
  - Same idea: `case_studies/cross_cutting/model_calibration_and_thresholding.md`, `model_evaluation_and_selection/`, `imbalanced_data_and_leakage_traps/`. One clip for all.
- **small-shift-piles-up** (A)
  - Heading: 6.5, `cusum` (also 4.1, collective anomaly)
  - Idea: each reading looks normal, but the running sum of the excess climbs until it crosses the alarm line.
  - Rests on: "Two-sided CUSUM: catches small persistent mean shifts (change points)."
  - Steps: 1 readings jitter around the target. 2 the running sum stays near zero. 3 the mean rises a little, no point leaves the normal band. 4 each excess over k is added. 5 the sum climbs. 6 it crosses h: alarm. 7 a per-point rule never fired.
  - Numbers: k, h and the readings are example values, run through the code of 6.5.
  - Diagram: none, new.
  - Same idea: `monitoring_and_drift_detection/`, `case_studies/design_anomaly_detection.md`, `time_series_forecasting/`.
- **incident-raises-its-own-bar** (A)
  - Heading: 14, BROKEN -> FIX (also 6.2, clean reference set)
  - Idea: if an outage feeds the history, the quantile rises and the alert goes quiet.
  - Rests on: "excluding flagged points stops a 30-minute outage from dragging the threshold up until it silences itself."
  - Steps: 1 a week of scores, the bar at p99.9. 2 an outage starts, alerts fire. 3 the high scores join the history. 4 the bar climbs. 5 the outage goes on, no alerts. 6 start again: flagged points stay out. 7 the bar holds, the alerts continue. 8 cost: a real new level keeps firing until reset.
  - Numbers: q 0.999, window 10,080, 30 minutes (14).
  - Diagram: none, new. Settle the fault below first.
  - Same idea: `case_studies/design_anomaly_detection.md`, `monitoring_and_drift_detection/`.
- **sparse-beside-a-dense-crowd** (B): LOF compares the neighbour radius of a point with that of its neighbours (4.6).
- **spike-widens-the-next-band** (B): a flagged spike left in the context hides the next one, replace it by the median (6.8).

Stills

- 6.6, Mahalanobis walk: scatter with the tilted ellipse of rho 0.9, A (140, 70) inside at D2 4.21, B (140, 30) outside at 80.
- 4.6 LOF: a dense cluster, a loose cluster, one point just off the dense one.
- 6.7 POT: a density tail with u at the 98th percentile, the fitted GPD above u, z_q at tail probability 1e-4.

Page faults

- 14 code: flagged points never enter the history, so each value added is at or below the current p99.9. The threshold can only ratchet down, and "flags about 1 in 1,000 clean points" is then not true by construction.
- 5 against 6.2: the sweep chart says p99.9 precision "~0.55", recall 0.42. The 6.2 table says 0.375 and 0.60 for the same base rate.
- Q&A on Isolation Forest: "a subsample of just 256 points ... so training is O(n·t·log ψ)". With fixed subsamples, training is O(t ψ log ψ), and O(n t log ψ) is scoring (needs source).
- 6.6: "card-testing / account-takeover shape" for "a few huge charges". Card testing is many small charges (needs source).
- 6: the sections are in the order 6.5, 6.8, 6.6, 6.7.

## case_studies/case_studies.md

Clips: none. An index page. The dependency map is a fine still.

Stills: none.

Page faults: none found.

## case_studies/cross_cutting/cross_cutting.md

Clips: none. An index table.

Stills: none.

Page faults

- "Adding a New Cross-Cutting Sub-File": step 4 says update `../README.md` (case studies learning path). That file is `../case_studies.md`.

## case_studies/cross_cutting/drift_monitoring_and_retraining.md

Clips

- **inputs-warn-before-labels** (A)
  - Heading: 3, Core Principles (also 10, first pitfall)
  - Idea: the input shift shows the same hour, the accuracy drop shows only when the labels come.
  - Rests on: "Input distribution monitoring catches drift earlier — before it causes outcome degradation."
  - Steps: 1 a time line, model serving, AUC 0.88. 2 inputs shift. 3 PSI crosses 0.2 at once. 4 no labels yet, AUC chart still empty. 5 wrong decisions pile up. 6 72 hours later labels arrive. 7 AUC reads 0.71. 8 the PSI alarm came days earlier.
  - Numbers: 72 h (3), PSI 0.2 (6.1), AUC 0.88 and 0.71 (2).
  - Diagram: adds to the pipeline and to the label latency flowchart.
  - Same idea: `monitoring_and_drift_detection/`, `mlops/` monitoring pages. One clip.
- **action-erases-the-label** (A)
  - Heading: 10, "Ignoring the feedback loop"
  - Idea: the model blocks a case, so the bad outcome never happens, and the next model learns that such cases are fine.
  - Rests on: "When a model's predictions drive actions (fraud alerts, churn interventions), those actions change the labels in future training data."
  - Steps: 1 model scores two risky cases. 2 it acts on one. 3 the one left alone turns out bad: label 1. 4 the blocked one gets label 0. 5 retrain. 6 the new model scores that type lower. 7 one fix: hold out a random few.
  - Numbers: none. Say "in this example".
  - Diagram: none, new.
  - Same idea: `case_studies/design_fraud_detection.md`, `design_churn_prediction.md`, `design_credit_risk_scoring.md`, `recommender_systems/`, `causal_inference_and_ml/`. One clip.
- **psi-grows-bin-by-bin** (B): current data slides across the ten reference bins and the sum crosses 0.1 and 0.2 (6.1).
- **shadow-before-promote** (B): challenger scores the same traffic for 7 days without deciding (5, state diagram).

Stills

- 4.1: three small panels on one example. Data drift: the points move, the boundary stays right. Concept drift: the points stay, the true boundary moves. Label shift: the share of positives changes.

Page faults

- 4.1 concept drift row: "feature SHAP values shift" with "P(X) stable". The model is fixed and the inputs are the same in law, so its SHAP values cannot shift.
- Q&A on label latency: "retraining daily makes no sense if labels arrive every 3 days". With a 72 h lag, a new day of labels still arrives each day.
- 5: "Minimum retraining cadence = label lag + train time + shadow period". That sum is the delay from data to production, not how often one can retrain.
- 5 state diagram "challenger worse — reject" and Q&A "meets or exceeds" against 6.3 code, which promotes a challenger up to 0.5pp worse.

## case_studies/cross_cutting/experimentation_and_online_evaluation.md

Clips

- **peeking-finds-a-false-win** (A)
  - Heading: 6.4, Broken Pattern, Peeking and Early Stopping
  - Idea: with no real effect the p-value still wanders, so looking every day and stopping at the first dip finds false wins.
  - Rests on: "checking significance daily and stopping when p < 0.05"
  - Steps: 1 two equal groups, no true effect. 2 one look at day 14 against the 0.05 line. 3 start again: look each day. 4 the p-value wanders. 5 day 6 it dips below, stop, "win". 6 the full run would have ended above. 7 over 10,000 such tests, 21.5% stop with a false win, not 5%.
  - Numbers: 14 days, 0.05, 21.5%, 10,000 runs (6.4). The one p-value path is an example.
  - Diagram: adds to the bar chart of looks.
  - Same idea: `ml_system_design/ab_testing_for_ml.md`, `case_studies/design_experimentation_platform.md`, `probability_and_statistics/`. One clip.
- **two-rankers-one-list** (A)
  - Heading: 7, Netflix, and Q&A on interleaving
  - Idea: two rankers take turns to fill one list for one user, and the clicks count for the ranker that placed the item.
  - Rests on: "Items are drawn alternately from each model's ranking (team draft interleaving or balanced interleaving)."
  - Steps: 1 ranker A list, ranker B list. 2 A puts its top item. 3 B puts its top item not yet there. 4 turns go on, list full. 5 the user clicks. 6 each click goes to its ranker. 7 B wins for this user, over 100x fewer users needed than A/B.
  - Numbers: ">100x fewer subscribers" (7). Items and clicks are example values.
  - Diagram: none, new.
  - Same idea: `case_studies/design_search_ranking.md`, `recommender_systems/retrieval_and_ranking.md`, `information_retrieval_and_search/`.
- **shared-drivers-spoil-the-split** (A)
  - Heading: 7, Lyft (also 14, marketplace)
  - Idea: both groups draw on the same drivers, so the split cheats itself, and switching the whole zone by time period removes that.
  - Rests on: "a treated driver who is dispatched faster is not available to control passengers"
  - Steps: 1 one zone, a few drivers, riders in two groups. 2 the new matcher takes the near driver first. 3 the control rider waits longer. 4 the gap looks bigger than it is. 5 start again: the whole zone runs one arm. 6 30 minutes later it flips. 7 the first 5 minutes of each period are dropped.
  - Numbers: 30 min periods, 5 min burn-in, trips about 20 min (14).
  - Diagram: none, new.
  - Same idea: `case_studies/design_marketplace_matching.md`, `design_dynamic_pricing.md`, `causal_inference_and_ml/`.
- **cuped-takes-out-the-past** (B): subtracting each user's pre-period level narrows the spread, rho 0.7 leaves 0.51 of the variance (5).

Stills

- 10, Novelty effect: a line of lift by week, high in week 1, flat by week 4.
- 4.2 switchback: a time strip of one zone, A/B blocks with shaded burn-in.

Page faults

- 14, churn: the metric is "90-day subscription renewal rate", and CUPED cuts the run "from 12 weeks to 7 weeks". A 90-day outcome needs about 13 weeks after enrolment.

## case_studies/cross_cutting/feature_store_and_point_in_time_correctness.md

Clips

- **join-looks-only-backward** (A)
  - Heading: 5, PIT Join Correctness
  - Idea: each training row takes the last value written before its label time, a plain join takes today's value and leaks the future.
  - Rests on: "looking backward only, never forward"
  - Steps: 1 a time line for user_001. 2 value 3 at 00:01. 3 the label event, churned, at 14:32. 4 value 4 at 16:00. 5 a plain join takes the current value 4: future data. 6 the as-of join walks back from 14:32 and takes 3. 7 0.97 AUC offline becomes 0.62 in production with the plain join.
  - Numbers: 00:01, 14:32, 16:00, values 3 and 4 (5), 0.97 and 0.62 (6.2).
  - Diagram: adds to the three tables and the flowchart.
  - Same idea: `ml_system_design/feature_store_design.md`, `data_pipelines_and_processing/`, `imbalanced_data_and_leakage_traps/`, `feature_engineering/`, `mlops/` feature store. One clip.
- **stale-value-served-in-silence** (B): the stream job breaks, the store keeps the old count, only an age check sees it (10).
- **two-pipelines-drift-apart** (B): one side fixes "cancelled orders", the other does not, so train and serve differ (10).

Stills: none. The tables and diagrams cover the structures.

Page faults

- 12, feature time against write time: "a feature written at 03:00 ... will appear "available" for events that happened at 02:30" if you use write time. With write time 03:00, a backward join excludes it at 02:30.
- 10, write time pitfall: a value stamped 02:00 cannot be joined to a label at 23:55 the day before by a backward join, so the example does not show the fault.
- 3: "requires using the *event time* ... not the write time", then the same paragraph says the value is only available after it was ingested at 14:45.
- Q&A on the 02:00 pipeline: the run "reflects data ... up to pipeline execution time", then "includes data from 02:00-23:59". A run at 02:00 cannot hold later data.
- 3 and 5 say strictly before, 6.2 comment and the Feast Q&A say `<=`.

## case_studies/cross_cutting/model_calibration_and_thresholding.md

Clips: no A. The reliability chart is a good still, and the moving bar is **alert-bar-moves-precision-recall** (anomaly_detection).

- **same-order-wrong-numbers** (B): shift every score by 0.3, the ranking and AUC stay, the decisions at a threshold change (3, Q&A on AUC).
- **bins-bend-back-to-the-line** (B): isotonic fit moves each bin onto the diagonal, ECE 0.22 to 0.04, AUC unchanged (14).

Stills

- 4.2 / 6.3: total cost against threshold for C(FP) 5 and C(FN) 200, minimum near 0.024, with 0.5 marked.

Page faults

- 4.1 flowchart and 4.2: "Lowest t meeting recall target". Recall rises as t falls, so the lowest t is always 0. It must be the highest t that meets the target.
- Q&A on thresholds: FN costs "10-100x" FP, "so the threshold is set low (0.1-0.3)". The page's formula gives 1/11 to 1/101, that is 0.01 to 0.09.
- 4.2 table: a fixed precision threshold is illustrated with "<5% false positive rate". Precision and false positive rate are different measures.
- Q&A on imbalance: plain cross-entropy is said to give probabilities "systematically too low for positives" under imbalance. Log loss is a proper score, so this needs source.

## case_studies/cross_cutting/responsible_ai_fairness_and_explainability.md

Clips

- **gap-widens-each-retrain** (B): fewer offers to one group give less data from it, and the next model offers fewer still (12, amplification).
- **proxy-brings-the-attribute-back** (B): drop the race column, zip code still carries it, the selection gap stays (6.2).

Stills

- Impossibility Q&A: two groups of 100 squares with different base rates, one score with equal precision, the unequal false positive rates counted out. Example values.
- 4.3 SHAP: a waterfall from the baseline to one prediction.

Page faults

- 2 says "Fixing fairness often improves overall model quality". 8 says any constraint "must reduce or maintain (never improve) accuracy".
- 8 table: threshold adjustment has accuracy cost "None (same model)". It changes decisions, so accuracy at the decision changes.
- 6.3 code: "Top 4 negative SHAP values = the 4 adverse factors". The page's credit model predicts `default`, so the adverse factors are the top positive values.

## case_studies/design_ads_click_prediction.md

Clips

- **wrong-pctr-wrong-price** (A)
  - Heading: Intuition / 11 calibration Q&A.
  - Idea: the price per click divides by the winner's own pCTR, so a pCTR too high makes the winner pay too little while the ranking looks fine.
  - Rests on: "CPC_1 = (bid_2 × pCTR_2) / pCTR_1. Because the winner's pCTR is in the denominator, over-predicting it lowers the price charged"
  - Steps: 1 two ads with bid and pCTR 2 rank by bid x pCTR 3 charge winner runner-up score / own pCTR 4 double the winner's pCTR 5 price halves 6 scale all pCTR together and show the price holds, so the fault is the winner's error against the truth.
  - Numbers: example bids; "predict 2% when the true rate is 1% and the platform collects half". Note: if every pCTR scales by the same factor, the CPC formula cancels it (see fault).
  - Diagram: none on the page for the auction.
  - Same idea: design_marketplace_matching, design_dynamic_pricing (auction pages if any).
- **sampled-negatives-inflate-scores** (A)
  - Heading: 4.6 negative downsampling correction.
  - Idea: dropping 99 of 100 non-clicks turns a 1% click rate into about 50% in the training set, and the q formula brings the score back.
  - Rests on: "At raw_proba=0.50, q=0.01: corrected = 0.5 / (0.5 + 0.5/0.01) = 0.5 / 50.5 ≈ 0.0099 (≈ 1%)"
  - Steps: 1 grid of 1 click and 99 non-clicks 2 keep every click 3 keep 1 non-click 4 the model sees 1 in 2 5 apply formula, back to 1% 6 change q to 0.002, keep the old formula, predictions 4.2x high.
  - Numbers: 3 sankey, 4.6, 9 Failure 2.
  - Diagram: adds to the sankey.
  - Same idea: design_fraud_detection and imbalanced-data pages; one clip can serve them.

Stills

- 9 Failure 1: none needed.

Page faults

- 9 Failure 2: CPC divides by the winner's pCTR "so a 4.2x-too-high pCTR means advertisers were charged about 4.2x too little". The formula is (bid_2 x pCTR_2) / pCTR_1. A uniform 4.2x error is in both and cancels. Same in the Intuition: "a pCTR twice too high halves the price".
- 3 and 5: the pipeline shows the q correction before training ("Downsample 99% negatives + correction q"), 4.6 applies it at inference.
- 5: "calibrated_ctr = raw_ctr / (raw_ctr + (1 - raw_ctr) / q). Platt scaling absorbs this correction automatically if calibrated on the original (unsubsampled) distribution." 4.3 code applies the correction and then Platt. Not a contradiction, doubt.
- 4.3 code: NE uses the entropy of the base rate, but 7 table says "Model improvement over base logistic regression". 11 says the baseline is the average CTR.
- 4.4: `platt_scaler.predict` gets a logit (`ctr_logit`) but the correction formula needs a probability.
- 8 CalibrationBucket: ratio uses the bucket midpoint, not the mean predicted CTR.
- 9 Failure 1: during the outage zero embeddings give "~1% for all ads", yet the detected ratio "jumped to 0.31". A mean near the true rate would give a ratio near 1. Doubt.
- 11 conversion Q&A: "purchase rate ~1-5% of clicks, vs click rate 1-2% of impressions" is called "much sparser"; per impression it is, per trial it is not. Doubt, minor.

## case_studies/design_anomaly_detection.md

Clips: uses **small-shift-piles-up** (CUSUM, 5 and 11: +0.6 sigma, k 0.5, h 5, alarm near step 50), **few-cuts-isolate-the-outlier**, **alert-bar-moves-precision-recall**.

- **alerts-merge-into-one-incident** (B): alerts close in time join by union-find into one incident (5, correlation).
- **lag-turns-into-delay** (B): 100K/s in and 80K/s out builds 36M messages, 7.5 minutes late (9 Failure 3).

Stills

- 4.1 autoencoder / 9 Failure 1: none needed.

Page faults

- 5 sankey: "10000 raw alerts" go wholly to "Timestamp grouping", then 1 incident and 9999 suppressed. Fine as sums. The host-failure text says "> 3 co-occurring" while the code has min_group_size=3 and never uses it.
- 4.1 AlertCorrelator: cooldown key is set for every anomaly, but `timestamp_proximity` union is transitive, so a chain 30 s apart joins without limit. Doubt.
- 5 CUSUM chart: starts at 0 at "0 min" and reaches 5 at "50 min", but the alarm needs S > h, so it is step 51. Trivial.
- 1: false positive budget 0.1% of 9.6M windows gives 9,600/day; 2 and 8 give a measured 2,880 alerts/day after grouping, while 9 Failure 1 recall and Intuition say on-call reads them. Doubt, no fault in sums.
- 4.1 IsolationForest score: comment says "decision_function: lower = more anomalous; typically in [-0.5, 0.5]" and "Raw score: -1 (anomaly) to 1 (normal)". Two ranges for one value.
- 11 new-normal Q&A: "CUSUM resets its baseline when cumulative drift persists for > 6 hours". The CUSUMDetector code has no such rule; it resets on every alarm and keeps mu.

## case_studies/design_autonomous_driving_perception.md

Clips

- **track-is-born-coasts-and-dies** (A)
  - Heading: 5.4 Track Lifecycle State Machine.
  - Idea: a track must be seen three times before the planner sees it, and a hidden object lives on by prediction before it is deleted.
  - Rests on: "Confirmed and Occluded tracks both reach the planner so a brief occlusion is bridged by Kalman prediction rather than dropped from the scene."
  - Steps: 1 one detection, tentative, planner sees nothing 2 third hit, confirmed 3 pedestrian goes behind a car 4 two misses, occluded, predicted box moves on 5 re-detected, same ID 6 another run, ten misses, deleted 7 a one-frame noise blip never reaches planner.
  - Numbers: 3 hits, 2 misses, 10 misses, 10 Hz.
  - Diagram: adds motion to the state diagram.
  - Same idea: computer_vision tracking pages, if any.
- **predict-then-correct** (A)
  - Heading: 4.1 Kalman tracker / tracker update.
  - Idea: the filter guesses where the box will be, then moves part way to the measurement, more for a sharp sensor than a blurry one.
  - Rests on: "Predict every track forward FIRST, so association is scored against where the track is expected to be now, not where it was last frame."
  - Steps: 1 track with velocity 2 predict next position and widen the uncertainty circle 3 LiDAR measure, move close to it 4 camera measure, move less 5 miss, circle grows.
  - Numbers: dt 0.1 s, LiDAR 0.05 m, camera 0.2 m, 30 m/s moves 3 m per cycle.
  - Diagram: none.
  - Same idea: any Kalman section (time series, ETA); doubt.
- **sharp-swerve-loses-the-track** (B): constant velocity prediction misses, the gate rejects, a new ID appears, 0.8 s without the car (9 Failure 2).

Stills

- 5.1: a BEV grid picture, camera features lifted and LiDAR points dropped into the same cells. Facts: 100 m x 100 m, 0.1 m.
- 9 Failure 3: bar of pedestrian recall per distance band is possible, but only 80-120 m has numbers (97.2 to 88.4). No still.

Page faults

- 5.2: radar is the fallback, "A pedestrian at 40m in fog: camera confidence 30%, LiDAR confidence 40%, radar confidence 90%". A radar with a low-cross-section pedestrian at 90% is doubtful; 11 rain answer says radar sees "a stationary object with low radar cross-section". needs source.
- 4.3: zero padding comment says "estimated_v = true_v / 5". That holds only for one real frame. Minor.
- 5.3 and 5.4: "miss detections for K=3 consecutive frames are deleted" but 5.4 and code let confirmed tracks coast 10. 5.3 is only the tentative rule.
- 5.4 says deleted after 3 misses for tentative "3 consecutive misses", table says "3 hits in 5 frames"; the code never checks the 5-frame window (confirms after any 3 hits). 
- 9 Failure 2 raises coasting to 15 frames; 11 occlusion Q&A says "tentatively lost" up to 10 and deleted "> 15". 11 rain Q&A still says 10. Three values.
- 11 compute Q&A: "Models are ranked by safety priority" 1 to 5 with radar 4 above camera BEV, then "stage 5 is dropped first (camera BEV), then stage 3". It also says the Orin "sustains the full pipeline at 90ms", while 10 says 88 ms budget and about 63 ms measured.
- 2 and 10: 14 table says TensorRT "< 60ms total inference" while the budget inference stages are 25+30+15 = 70 ms run in turn, 45 overlapped. Doubt.
- 10: "Training cluster: 128× A100 nodes" after the page warns that 64 A100s are 8 instances. Nodes vs GPUs unclear.
- 1 and 9: pedestrian target "> 99.5% at > 30m range" in 1, "at all distances" in 11.

## case_studies/design_churn_prediction.md

Clips

- **riskiest-are-not-the-movable** (A)
  - Heading: 4.5 Budgeted Targeting.
  - Idea: a budget spent down the risk ranking goes to people no offer moves, the same budget ranked by uplift goes to those the offer changes.
  - Rests on: "Being right about *who will churn* is not being right about *who to contact*."
  - Steps: 1 crowd of dots, four kinds (persuadable, sure thing, lost cause, sleeping dog) 2 sort by churn risk, lost causes rise to the top 3 send 10,000 offers, 105 saved 4 random pick, 222 5 sort by uplift, persuadables rise 6 2,044 saved, 1 sleeping dog.
  - Numbers: 4.5 output (saves 222, 105, 2044; mean p0 0.14, 0.62, 0.35; sleeping dogs 1216, 1267, 1).
  - Diagram: replaces the 4.4 two-gate flowchart or sits beside it.
  - Same idea: causal_inference uplift pages; one clip for both.
- **contact-until-value-runs-out** (B): walk down the uplift ranking until uplift x 150 falls under 2.05, about 1.4 points (4.5, 11).
- **late-joiner-still-counts** (B): the 30-day label drops new subscribers, weekly rows keep them and the survival curve multiplies down (4.7).
- **qini-curve-rises-by-cut** (B): incremental saves counted cut by cut from treated against control (4.8).
- uses **join-looks-only-backward** (4.6, churners 0 vs stayers 15) and **action-erases-the-label** (Pitfall 5, no emails, open rate dies).

Stills

- Vocabulary / 4.4: 2x2 of churn without offer against churn with offer: persuadable, sure thing, lost cause, sleeping dog.
- 4.6: time line with snapshot, 14-day feature window behind, 30-day label window ahead, broken window reaching past.
- 4.7: three survival curves at weeks 4, 13, 26 (0.64/0.23/0.06, 0.89/0.68/0.47, 0.97/0.91/0.82).

Page faults

- 11 targeting Q&A: "low churn risk, positive uplift → offer unnecessary". A positive uplift means the offer helps; the page's sure thing has about zero uplift.
- 11 retrain Q&A: gate "challenger ECE ≤ 0.10". 1 and 8 say ECE ≤ 0.08, and 8 calls 0.10 harmful. Holdout for AUC is "90-day" there and "30-day cohort" in 8(a).
- Pitfall 1: 180 saves per 10k is scaled to 1,800 per day for 90 days = 160k customers. 2 says only ~500k distinct customers a month get the ~6 repeat touches, so daily saves cannot add up like that. Doubt.
- Holdout size: 10% (2 table, 11), 5% (5 Decision 6), "5-10%" (4.5), cost "~$315k" (5) and "$300k" (11).
- 2 Business case uses "5% incremental retention lift" (20k of 400k churners) while 4.5 shows about 20 saves per 100 contacts. Different bases, doubt.
- 2: "a 10% holdout ... fills it in ~1 day" for a 30-day churn outcome: enrolment takes a day, the result 30 days. Wording.

## case_studies/design_content_feed_ranking.md

Clips

- **pick-marks-down-its-lookalikes** (A)
  - Heading: 5.3 DPP for diversity / 4.1 DPPReranker.
  - Idea: the feed is filled one post at a time, and each pick lowers the worth of posts like it, so a weaker different post wins next.
  - Rests on: "DPP models diversity explicitly: the probability of selecting a set of posts is proportional to the determinant of the kernel matrix, which is large when posts are both high-quality (diagonal entries = relevance scores) and diverse"
  - Steps: 1 eight posts as score bars in topic colours 2 pick the top one 3 same-topic bars shrink 4 pick again, another colour 5 shrink its lookalikes 6 final list beside the pure score order.
  - Numbers: example values; diversity_weight 0.3.
  - Diagram: none for DPP on the page.
  - Same idea: recommender and retrieval MMR pages.
- **position-steals-the-click** (A)
  - Heading: 4.1 IPS / 5.5 feedback loop.
  - Idea: the same post gets 3x the clicks at the top, so raw logs teach position, and weighting a click by 1 / position chance takes it out.
  - Rests on: "post at position 1 gets 3x more clicks than position 5, not because it is 3x better"
  - Steps: 1 two equal posts, one at slot 1, one at slot 5 2 clicks pile 3:1 3 model ranks the top one higher 4 shuffle 1% of traffic to measure the slot effect 5 weigh each click by 1/propensity 6 piles even out.
  - Numbers: 3x, 1% randomized bucket; examples for counts.
  - Diagram: none.
  - Same idea: design_search_ranking, recommenders; one clip.
- **unclicked-is-not-yet-no** (B): a shown post waits 48 hours before it is a negative, a late click flips it (5.4).
- **zero-weight-lets-bait-up** (B): quality weight 0.2 to 0 and bait climbs the feed (9 Failure 3).
- uses the Bloom filter clip of cs_fundamentals for Failure 2 (filter fills, false positives to 14%).

Stills

- 5.1 MMoE: one input, eight experts, three softmax gates, three towers. The page has no diagram of it.
- 4.3: none needed.

Page faults

- 3 flowchart and 1: ads at 4,12,25,40 give 4 ads in 100 posts, below the required 5-10%.
- 4.1: the TaskTower ends in Sigmoid for every task, but the docstring says dwell is "MSE loss for regression task (dwell time in seconds)".
- 4.1 aggregate_scores: "Posts older than freshness_decay_hours receive 50% freshness credit". exp(-1) is 37%.
- 4.1 ips_corrected_label: docstring says negatives have "IPS weight = 1", the function returns a label (0, or 1/propensity above 1) and no weight.
- 4.2 dpp_greedy_map_correct: gain is L[i,i] minus the sum of squared raw kernel rows. That is not the Schur complement, so it is not the incremental Cholesky of 11. needs check.
- 11 feedback Q&A: "100K likes over 24 hours has the same density as one with 4K likes over 1 hour". The formula count / (age_h + 1) gives 4,000 and 2,000.
- 11 DPP Q&A: cut "from 800 to ~200" and "800x800 matrices". 3 sends only 150 to the DPP stage.
- 7 vs 9 Failure 2: Bloom "10M bits, 5 hash functions ... at ~1M items" vs "10M items per user ... 0.1%". 10M seen posts per user in 7 days is as many as a whole day of new posts. Doubt.
- 3 diagram "PyTorch 4xA100, 6h/week" vs 10 "8× A100 ... 12 hours".
- 10: p4d at $32.77/hr. design_ads_click_prediction says this price ended June 2025 ($21.958).

## case_studies/design_credit_risk_scoring.md

Clips: no new A. Declined applicants never get a label, and each model inherits it: use **action-erases-the-label** (4.3, Pitfall 1).

- **wrong-way-split-is-refused** (B): a split that would lower risk as utilisation rises is thrown out, and the fitted curve stays one way (4.2, 4.5).
- **only-the-swapped-move-the-loss** (B): two models approve 35% each, kept applicants cancel out, swaps carry the $1.2M (4.6).

Stills

- 4.6: 2x2 of champion against challenger decisions with counts and bad rates (29,001 at 2.7%, 5,999 at 4.3%, 5,999 at 8.3%).
- 4.5 / Pitfall 3: predicted PD against one feature, bumpy unconstrained line beside the monotone one. Example shape, worst bump 32 points.
- 4.3: applicants split into approved (labelled) and declined (no label), loop to the next training set.

Page faults

- Pitfall 5: the model is calibrated at 3% and the market falls to 1.8%. Without recalibration the scores and cutoff do not move, so a falling rate does not by itself raise approvals from 36% to 48% or make the book "much riskier"; stale PDs are too high, which is stricter.
- 5 Decision 1: scorecard has "4pp lower AUC than constrained GBDT", then "0.865 vs 0.845, a 2pp gain". Also unconstrained is "2pp higher", the table shows 0.873 against 0.865.
- Intuition: the challenger "swaps ~6,000 of 100,000 applicants". 4.6 swaps 5,999 in and 5,999 out.
- 2: "2M applications/year × 7 years = 14M training examples". Only approved ones (35%) have an outcome, and the last 2 years are unlabelled.
- 2: average funded balance $1,000, while 1 gives personal loans of $2k-$50k. Doubt.
- 8 Runbook 4: title is "disparate impact > 0.05" (a difference), symptom is a ratio below 80%.
- 11 BNPL: "a higher threshold (lower risk tolerance) for larger amounts". The threshold is a maximum PD, so lower tolerance is a lower threshold.

## case_studies/design_customer_ltv_prediction.md

Clips

- **still-active-is-not-finished** (A)
  - Heading: Intuition / 4.1 Survival Label Construction.
  - Idea: at the cutoff many customer histories are only cut, not ended, and counting them as finished drags the estimate down.
  - Rests on: "Models that ignore censoring systematically under-predict LTV by treating incomplete observations as complete ones."
  - Steps: 1 customer life lines start at different dates 2 cutoff line drops 3 ended ones marked churned, running ones hidden past the line 4 naive read takes each length as final, average is low 5 survival read keeps running ones as "at least this long" 6 survival curve steps down only at real ends, sits higher 7 reveal the futures.
  - Numbers: example values; churn rule 90 days with no order.
  - Diagram: none for censoring on the page.
  - Same idea: churn hazard section, any survival analysis page; one clip.
- uses **join-looks-only-backward** (4.6, revenue_to_date 400 holds the 300 label; 100 point in time).

Stills

- 4.7: the ZILN shape, a spike of 60% at 0 and a long tail, with P50 0, P75 37, mean 45, P90 123 marked.
- 4.7 / 11: one customer's outcome spread beside the narrow spread of a segment mean, P25 marked on both.
- 5 Decision 7: $120 baseline split into $84 caused by spend and $36 organic.

Page faults

- 4.2 title: "Contractual Reference Model". BG/NBD is the model for non-contractual settings (silent dropout), as the vocabulary table says.
- Pitfall 5 says "bid on P25 LTV" from a per-customer spread (P10 $1, P90 $180). 4.7 says bidding at the outcome P25 bids $0 and the bid cap must be the segment-mean P25.
- Day-0 model is three things: BG/NBD (5 Decision 1, 6), a pre-conversion feature model (11 cold start), ZILN (5 Decision 6). BG/NBD also needs repeat history.
- Pitfall 7: damage was stopped after 9 days and caught by "the next revealed month". 8 says the revealed loop is 12 months long.
- Pitfall 7: JPY "values about 150x larger per unit". The numbers are 150x larger, each unit is worth less.

## case_studies/design_demand_forecasting.md

Clips

- **totals-made-to-agree** (A)
  - Heading: 5.5 Hierarchical Reconciliation via MinT.
  - Idea: forecasts made level by level do not add up; bottom-up overwrites the top, MinT moves every level, the noisier ones most.
  - Rests on: "MinT (Minimum Trace Reconciliation) adjusts all hierarchy levels simultaneously to be internally consistent while minimizing total forecast error."
  - Steps: 1 tree of one national and three stores with error bars 2 stores sum to less than national 3 bottom-up: national drops to the sum, leaf noise goes up 4 rewind 5 MinT: all move, tight ones little, wide ones more 6 totals match.
  - Numbers: example values (national 100, stores 30, 25, 30).
  - Diagram: adds a picture to the Hierarchy Manager flowchart box.
  - Same idea: time series forecasting pages.
- **empty-shelf-hides-demand** (A)
  - Heading: Intuition / 11 censored demand Q&A.
  - Idea: on stockout days sales equal the stock, so the model learns lower demand, orders less and runs out sooner.
  - Rests on: "under-forecasting shows up as empty shelves and lost sales that the sales data then hides."
  - Steps: 1 daily demand bars 2 stock line 3 sales are cut at the line 4 next forecast fits the cut bars 5 order shrinks, line drops 6 cut again 7 mask stockout days and the forecast holds.
  - Numbers: example values.
  - Diagram: none.
  - Same idea: dynamic pricing, recommender feedback loops (action-erases-the-label is the label form).
- **window-walks-forward** (B): the training window grows and the validation block slides ahead, shuffled folds let week 40 predict week 35 (4.2). A time series page may own it.
- uses **join-looks-only-backward** (Failure 1, future promotions).

Stills

- 11 P90 Q&A: demand distribution with the order line at q* = 10/11 for a $10 short and $1 over, at 0.5 for equal costs.
- 5.6: cold start, new product takes the average of 5 neighbours. Optional.

Page faults

- 5.4: "P10 for understocking risk, P90 for overstocking risk". Ordering at P90 guards against understocking, P10 against overstocking, as the next sentence says.
- 2 and 5.1 train on 8 weeks of history (72M rows), 4.1 docstring says 2 years of daily sales for the same 72M, and features include a 365-day lag that 8 weeks cannot give (dropna would drop every row).
- 9M "active" pairs (2) vs 2M "active" pairs with sales in last 4 weeks (10).
- 9 Failure 3: nightly lag features for all 10B pairs written to DynamoDB. 10 says never do that and prices one 10B write at $6,250.
- 10: S3 "Compressed 5:1: $2,392/month training + $2,691/month archive". $2,392 is the uncompressed training figure.
- 4.1: BIAS report sets `stockout_rate = (actuals == 0).mean()`. Zero sales is not a stockout.
- 9 Failure 2: clipping -0.3 to 0 is said to make sparse SKUs "ordered to 0 units across all stores even when some stores had positive demand". Clipping one store cannot zero another. Doubt.
- 1: "MAE below 15%" has no percent form, elsewhere WMAE.
- 11 cold start: NaN lags are "median-imputed"; LightGBM takes NaN and the 4.1 code drops those rows.

## case_studies/design_document_ai_extraction.md

Clips

- **misread-digit-breaks-the-sum** (B): every field reads with high confidence, a 3 read as 8 makes the lines sum to 445 against a printed 245, the sum check vetoes (4.6).
- **vendor-earns-and-loses-the-fast-tier** (B): 50 confirmed documents and error at most 8% move a vendor to the encoder, a template change moves it back (4.8, 8.4).
- uses **bins-bend-back-to-the-line** (4.5 raw 0.90 gives 83.8% precision).

Stills

- 4.6: the two invoices side by side, clean and misread, with line sum, printed subtotal and delta 200.

Page faults

- 2: "blended average ~ 1.8 pages/document". The mix gives 0.7x1.5 + 0.15x1 + 0.1x2 + 0.05x2 = 1.5. Head/tail rows give 880,000 pages, the line above says 900,000.
- 2 prices "1x A10G" at $734/month. 10, 7 and 5.1 use two GPUs (about $1,468). 5.1 "All-encoder ~$1,145 (2x GPU)" is 476,000 x $2.40/1,000, not a 2-GPU price.
- 5.2: the calibrated gate clears 14.0% of fields, and every field must clear, yet STP is 62 to 82%. With 14% per field, document STP would be near 0.
- 8.2: "64% of pages (born-digital + head-tier share)". (404 + 306) / 880 = 81%.
- 10: VLM peak "~28 pages/minute". 170,000 / 43,200 min x 5 = 20.
- Section refs: 3, 6 and 4.3 code call the arithmetic check "§4.4", it is 4.6.
- LayoutLMv3 weights may be non-commercial (CC BY-NC-SA), which would block this use. needs source.

## case_studies/design_dynamic_pricing.md

Clips

- **own-prices-flatten-the-slope** (A)
  - Heading: 4.5 Causal Elasticity.
  - Idea: sellers raise price when demand is high, so the line through history is flat; random prices bring the true slope back.
  - Rests on: "Regress sales on those prices and the model learns \"high price goes with high sales\", which is the merchandiser's reaction to demand, not the customer's reaction to price."
  - Steps: 1 true demand curve, slope -1.8 2 a shock lifts the curve 3 seller raises price, dot lands up and right 4 weak day: curve drops, price cut, dot down and left 5 line through dots: -0.60 6 prices set by coin instead 7 shocks now scatter up and down only 8 line returns to -1.8.
  - Numbers: -1.8, -0.60 (4.5).
  - Diagram: none; adds to 4.5.
  - Same idea: causal inference confounding pages; demand forecasting.
- **two-bots-run-the-price-away** (B): 0.9983x and 1.270589x chase each other, 1.268 a day; an 8% step cap and $120 ceiling hold it (4.7).
- **bad-feed-walks-price-to-floor** (B): a feed in cents throws the band above the ceiling, bounds are infeasible, price steps down 8% three times (Pitfall 6).

Stills

- 4.6: profit and units against price, $22.50 and $30 marked: profit 95.3%, units 59.6%.
- 4.8: siloed $84/$70, 920 units, $38,560 against joint $100/$83.33, 733 units, $41,333.

Page faults

- Intuition: $50M profit on $1B revenue, "1% price improvement is worth roughly $4M". 1% of revenue is $10M (20%). The 8.7% average assumes a much higher margin.
- 4.2: bounded Brent search called "gradient optimization" over a LightGBM model, which is a step function of price. It can miss the best step. 4.4 takes elasticity from a 1% price change, which in a tree model is often exactly 0.
- 4.1: "the coefficient on log(price) is the price elasticity", but the model is LightGBM and has no coefficient.
- 4.3: the bandit's Beta reward is units sold over stock, so the cheapest arm wins; stock is not the count of exposures.
- 2 and 10: optimizer costs 1 ms per SKU while one model prediction costs 3 to 5 ms and the optimizer makes many.
- Pitfall 4: price +15% "drove a 20% increase in revenue", so units rose with price.
- Pitfall 7: a 2.1% order drop over 3 weeks on $40M a month is about $0.6M, not $2.5M.

## case_studies/design_eta_prediction.md

Clips

- **slow-segments-rarely-line-up** (A)
  - Heading: 4.5 Combining Quantiles.
  - Idea: a trip's p90 is far below the sum of segment p90s because slow segments rarely all happen on one trip.
  - Rests on: "the p90 of a 25-segment trip is far below the sum of 25 segment p90s, because the segments do not all run slow at once."
  - Steps: 1 a route of segments, each with its p90 bar 2 stack all bars: the summed line 3 drive one trip: some slow, some fast 4 drive many trips, dots pile up 5 line under 90% of dots 6 summed line sits far above 7 band 632 s against 366 s.
  - Numbers: coverage 98.2% and 89.4%, bands 632 s and 366 s (4.5).
  - Diagram: adds to 4.5; keeps the bar chart.
  - Same idea: any latency percentile page (tail latency across hops).
- **nine-to-one-pull-finds-p90** (A)
  - Heading: 4.2 Quantile Regression / 11.
  - Idea: charging a short guess nine times a long one moves the best guess from the middle to the point nine tenths up.
  - Rests on: "At α = 0.9 an underestimate costs 9x an overestimate"
  - Steps: 1 trip times as dots on a line 2 a guess marker 3 dots above pull up with weight 1, dots below pull down with 1: rests at the middle 4 raise the up weight to 9 5 marker climbs 6 rests with 9 dots below, 1 above.
  - Numbers: ten example dots.
  - Diagram: none.
  - Same idea: demand forecasting quantiles, dynamic pricing P20, supervised learning losses.
- **sorted-ratios-pick-the-multiplier** (B): held-out actual/estimate ratios are sorted, the one at the 90% mark is the factor (4.5, 11).
- **jam-hides-in-an-endless-window** (B): a buffer that never drops probes holds 60 km/h long after the jam; the 30 s window reads 12 at once (4.3).

Stills

- 4.3: speed against time, broken and fixed medians, jam at 300 s.
- 4.7: coverage per city and hour slice, Seattle evening at 75.9% under a global 88.8%.

Page faults

- 4.2 comment, Pitfall 1 and Q&A on quantile regression: a mean above the median (right skew) is said to make trips "late more often than early". It is the reverse: a prediction above the median means fewer than half arrive later.
- 4.5 says never sum segment p90s, but 3 has the model emit "p90 per segment" and 4.6 serves the p90 head per segment row.
- Decision 4: new cities "gain 3+ months of trip data before fine-tuning begins". Q&A cold start fine-tunes within 30 days.
- 2: 1.67M segment speed updates/s. 10 assumes 250k GPS probes/s in, too few to refresh 50M segments every 30 s.
- Decision 3: "sin(2π×23/24) ≈ sin(2π×0/24) = both near 0". The first is -0.26, and sin alone also puts noon near 0; the sin and cos pair gives continuity.
- 1 puts the 200k req/s in one "major city"; 2 spreads it over 50 cities, 20k at most in one.

## case_studies/design_experimentation_platform.md

Clips

- **unseen-users-water-down-the-lift** (A)
  - Heading: 4.2 Event and Metric Pipeline.
  - Idea: people who were eligible but never saw the feature sit in both averages and shrink the measured gain.
  - Rests on: "every eligible-but-never-exposed user is silently averaged into the denominator on both sides, dragging the measured effect toward zero in direct proportion to how rarely the feature actually rendered."
  - Steps: 1 two arms of 10 user dots 2 only 4 in each scroll to the carousel 3 treatment lifts only those who saw it 4 average over all: small gap 5 the 6 who never saw it fade out 6 average over the 4: full gap 7 multiply back by 40% to quote the whole population.
  - Numbers: 8 pp true, 40% exposure, 3.0 pp and 7.9 pp (4.2).
  - Diagram: adds to the bar chart by exposure rate, keep it.
  - Same idea: A/B testing page, marketplace.
- **new-salt-new-bucket-per-layer** (B): one user hashed with three salts lands in unrelated arms; inside a layer two tests get ranges that cannot overlap (3, 4.1).
- **one-heavy-user-is-not-a-thousand-trials** (B): impressions of one user move together, so counting them as separate gives 12.6% false alarms against 4.6% (4.3).
- uses **peeking-finds-a-false-win**, **cuped-takes-out-the-past**, **two-rankers-one-list**, **shared-drivers-spoil-the-split** (experimentation_and_online_evaluation).

Stills

- 4.4 SRM: two arm bars, 500,000 and 489,800, chi2 105.1. Optional.

Page faults

- 4.3 CUPED code: `cuped_adjust` subtracts each arm's own pre-period mean, so the adjusted lift always equals the raw lift ($0.2460 both) and chance imbalance between arms stays. It needs the pooled mean.
- 2 and its table: 1M users/day/arm "takes ~5 days" for n = 207,936. It is 0.21 days. The 0.5 pp guardrail needs 24 days at 5,000/day, not "at 5%-segment traffic".
- 4.1, 5, 11: "55,000 concurrent in-flight calls". 9.6B/day is 111k/s, x 5 ms = about 555.
- 3, 4.1, 5: config reaches every client within ~30 s. 3 table and 10: mobile fetches about 3 times a day.
- 4 summary table says the 23.7-day case is "Flagged"; the output shows `flagged: False`. 4.4 prose and 8 say the gate blocks launch, the code says it does not.
- 11: a bundle signature is said to stop an intermediary leaking salts. Signing gives no secrecy.

## case_studies/design_fraud_detection.md

Clips

- **recent-months-look-clean** (A)
  - Heading: 2 Scale Estimation / 11 delayed labels.
  - Idea: chargebacks trickle in for 120 days, so the newest months seem to have less fraud than they do.
  - Rests on: "The 120-day label lag means the freshest data is always partly unlabelled"
  - Steps: 1 six monthly columns of payments, each with the same hidden fraud 2 reports arrive: old columns fill 3 newest column is nearly empty 4 a model reads "empty" as honest 5 weeks pass, the newest fills too 6 cut off the last 120 days for training.
  - Numbers: 120 days (2, 6). Arrival shares are example values.
  - Diagram: none.
  - Same idea: **unclicked-is-not-yet-no** (content feed), churn, credit risk.
- **late-writer-reads-as-zero** (B): the stream job lags, the spend key expires, a busy card reads 0 spent and passes (Failure 1).
- uses **action-erases-the-label** (11 blocked payments never charge back), **alert-bar-moves-precision-recall** (4.1), **few-cuts-isolate-the-outlier** not needed here.

Stills

- 9 Failure 4 / 11: of 1,000 payments, 1 fraud; where 0.8 caught and 0.0008 false blocks sit.

Page faults

- 3 sankey: rules block 150 and the model blocks 5 of every 1,000 payments, fraud is 1 in 1,000. That is at most about 1% precision for the rules and 20% for the model band, against "greater than 99.9% precision".
- 4.1: SMOTE runs before the k-fold split, so synthetic copies leak across folds. F0.5 picks the block line, which does not enforce 99.9% precision.
- 4.3 builds 12 features for a model that 4.1 trains on 19, and always returns empty reason codes.
- 8 A/B: precision of blocks is read as "chargeback rate in blocked set". 11 says a blocked payment can never charge back.
- 10: "500K decisions/day requiring SHAP (review queue + blocks)". 2 gives 17.3M review items a day plus blocks. SHAP is 10 ms here and 50 to 100 ms in 11.
- Failure 1: "increase the fraud threshold from 0.85 to 0.70". It is lowered.
- 8 and 11 retrain on a rolling 30-day window; 11 also says to leave out the last 120 days because their labels are partial.
- 11 review queue: auto-approves 0.40 to 0.60. 1 and 8 runbook 2 say review or hold them.
- 8: auto-approved fraud rate alert "> 0.3% (vs 0.1%)". 0.1% is the rate over all traffic; approved traffic should be far lower.

## case_studies/design_harmful_content_detection.md

Clips

- **one-percent-of-innocent-swamps-the-guilty** (A)
  - Heading: 2 Scale Estimation, false-positive arithmetic.
  - Idea: when violations are rare, a small error rate on the innocent outnumbers every true catch.
  - Rests on: "That is **49.75M wrongful flags/day**, dwarfing the 22.5M true positives it catches."
  - Steps: 1 1,000 post dots, 5 are violating 2 model catches 90% of the 5 3 it also flags 1% of the 995 4 flagged dots gather in one box: innocents are two in three 5 tighten the error rate 6 innocents drain out of the box, at 0.005% almost none left.
  - Numbers: 0.5% prevalence, 90% recall, 1% FPR, precision 31% (2).
  - Diagram: none.
  - Same idea: evaluation, imbalanced data, anomaly and fraud pages. One clip.
- **tighter-front-filter-flatters-the-model** (A)
  - Heading: 9 Pitfall 4.
  - Idea: a stricter cheap filter makes the next model's precision look better while the whole system misses more.
  - Rests on: "Stage-2 precision looked *better* (the survivors were more obviously bad) while overall recall quietly fell"
  - Steps: 1 mixed dots, some violations look mild 2 cheap filter line 3 survivors reach the model: two meters, stage precision and total recall 4 line tightens 5 mild violations drop to "allowed" 6 precision meter rises 7 recall meter falls 8 a random audit of the allowed pile finds them.
  - Numbers: 2% of 25M = 500k (Pitfall 4). Dot counts are example values.
  - Diagram: adds to the sankey.
  - Same idea: retrieval cascades in search ranking and recommender pages.
- **audit-looks-where-misses-hide** (B): more labels on the score band under the threshold, reweighted, narrows the estimate from 26.8k to 16.6k (4.7).
- **harm-sorted-queue-beats-arrival-order** (B): a quarter of the queue holds most harm: 95.9% against 25.5% (4.9).
- uses **join-looks-only-backward** (Pitfall 7, strike count).

Stills

- 4.2: score line with t_review and t_auto, the three zones, and the review budget that caps the middle one.

Page faults

- 2: overall prevalence "~0.5%", but "spam ~1-3%", one policy above the total. Pitfall 2 then has 50M spam auto-actions a day against 25M violations of all kinds.
- 3 sankey: the 10M new review items use the whole 10M human budget, leaving none for the 500k appeals and 30k audit labels of 2.
- 4.2 code: for a policy that forbids auto-action, items over t_auto go to humans but are still charged as wrongful actions. 4.6 code does it right. Its grid also starts at 0.5, so t_review cannot go "low" as the prose says.
- 4.5 code: NFKC is said to fold homoglyphs; it does not fold look-alike letters across scripts. The de-space line joins every word of any string under 40 characters.
- 4.6: "227k vs 199k" for spam is explained with "a missed scam costs 2.5x"; the policy in the run is spam.

## case_studies/design_image_classification_pipeline.md

Clips

- **batch-leaves-when-full-or-late** (A)
  - Heading: 4.4 Dynamic-Batching Delay.
  - Idea: a batch goes when it is full or when the oldest request times out, so a long timer hurts only when traffic is light.
  - Rests on: "The batcher sends a batch the moment it reaches max_batch_size, so the delay only bites when traffic is too light to fill 64 slots"
  - Steps: 1 slots filling, a timer on the first request 2 peak: 64 arrive in 12.8 ms, batch leaves early 3 off-peak: slots fill slowly 4 50 ms timer fires with about 25 in 5 first request has waited 50 ms, over budget 6 timer at 5 ms: small batches of about 3 leave often.
  - Numbers: 64, 5,000 and 500 req/s, 12.8 ms, 128 ms, 50 and 5 ms (4.4).
  - Diagram: none, new.
  - Same idea: model serving pages, mlops serving, LLM batching.
- **new-class-is-a-mean-of-five** (B): the mean of 5 to 20 embeddings becomes a point and new images go to the nearest point (5, 11).
- **python-loop-unmakes-the-batch** (B): one GPU call per request turns a batch of 64 back into 64 calls (4.2). Can be a part of the first clip.

Stills

- none needed; 4.4 numbers go with the clip.

Page faults

- 2 and 10 training: Ray stores images resized to 224x224, while validation and serving resize the short side to 256 and crop 224. Training and serving see different pictures.
- 4.1: phase 1 sets `requires_grad=False` but `model.train()` still updates the frozen BatchNorm statistics.
- 5: new categories by nearest prototype need the 1536-d embedding, but the served TensorRT model outputs only 1,000 logits.
- 3 diagram "10M + 1M/day" and 8 "Fine-tune on 1M new images" against 2 and 10: only about 10k a day are labelled.
- 11: nodes scale 20 to 40 "in 3 minutes". Failure 1 says a GPU node takes 6 to 8 minutes.
- 11 MD5 answer: "different metadata but same content" is said to hit the cache, the next point says different EXIF bytes miss. The second is right.
- 5 and 4.4 use 5,000 req/s per node (before the cache), 2 and 10 use 3,000.
- 11: prototype classes graduate at 500 examples in one answer, 100+ in another and in 8.
- 8 uses PSI, 4.3 code uses a KS test at p < 0.05 and no PSI; hourly on large samples it would flag tiny shifts.

## case_studies/design_llm_hybrid_support_triage.md

Clips

- uses **rare-miss-decides-the-p99** (`backend`, latency_budgets_and_slo_math), at 4.3, with a 15% slow LLM branch.
- **label-now-fix-later** (B): the ticket gets a provisional queue at once, the LLM answers later, an agent's own move beats the late answer (3, 4.7). The sequence diagram shows most of it.
- **category-graduates-out-of-the-llm** (B): reviewed labels pile up per tail category, at 300 it joins the fast model and its LLM calls stop (4.5).

Stills

- 10: cost per year against tickets per month, flat GPU line and rising all-LLM line, with the true crossing.

Page faults

- 2: the lines sum to $0.0013 per call (0.0004 + 0.0006 + 0.0003), but the page uses $0.0007, and "without caching" would be $0.0067. With $0.0013 all-LLM is $31,200 a year, over budget, and every cost table moves.
- 1 "under $20k/year all-in" against 5.1 year-1 $55,450.
- 4.3: "Even at p = 0.005 ... the p99 would still land in the LLM branch". Wrong: below 1% slow, p99 is in the fast branch.
- 10: crossover "near 400k tickets/month". The GPU alone is $8,700 a year and all-LLM at 400k is $3,360; they meet above 1M.
- 5.1 counts one GPU ($8,700), 8 and 10 run two for availability.
- 8.6 alerts above $0.0004 a ticket; steady state is $12,750 / 24M = $0.00053.
- 8.1: tau = 1.0 is said to roll back to phase 1 (shadow), but it sends every ticket to the live fallback. 8.2 "raise tau toward 0" should be lower.
- 8.1: tau = 0.90 "keeps fallback volume low (~39% of traffic". 8.3 says costs reverse at 40% and alerts above 25%.
- 4.2 code returns queue "pending_review", not a provisional label as 3 and 4.3 say.
- 4.7: ordering compares the ticket's `enqueue_seq`, the message's own number is never passed in.
- Pitfall 1: "~1.4M tickets routed outside SLO" is all 21 days of traffic; only about 15% took the slow path.
- Pitfall 5: tail accuracy 71% not 85% lowers blended accuracy by about 1.9 points (270k x 0.14 / 2M), not four.
- Doubt: 4.5 needs 300 reviewed labels, but a median tail category with tens of tickets a month and 10% review needs years.

## case_studies/design_marketplace_matching.md

Clips

- **squared-wait-spares-the-unlucky-one** (A)
  - Heading: 4.5.
  - Idea: the smallest total wait can leave one rider far out; squaring each wait makes the solver share the pain.
  - Rests on: "the solver happily gives a few riders very long pickups to save many short ones"
  - Steps: 1 two riders, two cars 2 pairing one: waits 1 and 10, total 11 3 pairing two: 6 and 6, total 12 4 the total rule picks one, the 10-minute rider waits on 5 square the waits: 101 against 72 6 the pick flips 7 stadium result: p90 16.9 to 13.9, worst 23.2 to 16.1.
  - Numbers: steps 2 to 5 are made up, say so; step 7 from 4.5.
  - Diagram: none, new.
  - Same idea: none seen.
- uses **wait-a-little-match-together** (`hld` list), at 4.3, 4.5 and 4.8.
- uses **shared-drivers-spoil-the-split** (`cross_cutting/experimentation`), at 4.6, with +16.9 against +2.6.
- **near-but-picky-driver-costs-more** (B): an offer can be declined, so the near driver's expected time is 2.95 min and the far one's 2.33 (4.7).
- **percent-error-picks-the-wrong-model** (B): a miss of 1 trip in a tiny zone weighs like 60 downtown (4.9).
- **low-supply-guess-comes-true** (B): no surge, no new drivers, and the next model learns the zone needs no surge (Pitfall 3).

Stills

- 4.8: window length against pickup time and window wait, with the 3 s limit.

Page faults

- 2: "1M rides/hour peak" and "50k requests/minute peak" (3M an hour) disagree.
- 1 "10M concurrent trips globally" against 2 "10M rides/day".
- 2 counts 250k position writes a second, 7 sizes Kafka for "GPS updates (50k msg/s)".
- Pitfall 1: batching is said to cut surge wait by 4 to 6 minutes, but 4.5 finds only about 6% on the mean in a stadium surge.
- Doubt 10: "$0.50 take-rate contribution from improved match quality" times "6% improvement" seems to count the gain twice.

## case_studies/design_ml_platform.md

Clips

- uses **half-placed-jobs-wait-for-each-other** (`devops` list), at 5 Decision 3.
- uses **async-failover-loses-commits** (other list), at Failure 2.
- uses **join-looks-only-backward** (`cross_cutting/feature_store`), at 5 Decision 1 and 11.
- **total-score-up-key-users-down** (B): AUC rises while the ranking for the top 1% of users drops 8%, and the gate must check both (4.3).
- **alias-moves-model-stays** (B): promote and roll back are one label that points at another version (4.1, 11).

Stills

- none; the diagrams on the page cover the structure.

Page faults

- 10 retrains the fraud model monthly and the recommender weekly; 8 says weekly and daily.
- 4.1 `log_model` picks sklearn by `hasattr(model, "save")`, but sklearn estimators have no `save`, so they fall to the pyfunc branch.
- Failure 2: lost writes "resumed" when the new primary "caught up". Lost writes cannot be caught up; only a new materialization run restores them.
- 4.1 Redis "6 shards x 2 nodes (1 primary + 1 replica each)", 7 says "6 shards, 2 replicas".

## case_studies/design_multi_touch_attribution.md

Clips

- **ad-follows-the-buyers-anyway** (A)
  - Heading: 4.5, 4.6.
  - Idea: an ad shown to people who already mean to buy looks strong, until a random half is kept from seeing it.
  - Rests on: "Retargeting is shown to people who already looked at a product, so they convert more whether or not they see the ad."
  - Steps: 1 a crowd, a fifth with intent 2 retargeting lands mostly on them 3 buyers light up, mostly among those who saw it 4 the model gives the ad credit 5 split the reached crowd at random, hide the ad from half 6 both halves buy alike 7 credit shrinks toward 0.
  - Numbers: intent 20%, reach 70% against 5%, lift 0, 36,000 eligible (4.5, 4.6).
  - Diagram: none, new.
  - Same idea: experimentation pages, `design_customer_ltv_prediction` uplift.
- **remove-a-channel-and-count-the-loss** (A)
  - Heading: 4.2.
  - Idea: delete one channel from the path graph, send its inflow to Null, and the drop in reach of Conversion is its worth.
  - Rests on: "a channel's removal effect is the drop in reachable Conversion probability when its node is deleted and its inflow is redirected to Null."
  - Steps: 1 dots walk from Start over channels 2 count the share that converts 3 delete Search 4 dots that would enter it fall to Null 5 new share 6 effect = 1 - new/old 7 repeat per channel 8 scale effects to add to 100%.
  - Numbers: the page gives none; make up a small graph and say so.
  - Diagram: adds to the flowchart in 4.2.
- **coverage-shapley-is-an-equal-split** (A)
  - Heading: 4.5.
  - Idea: if a path counts as soon as any of its channels joins, the first joiner takes it all, and over all join orders each channel is first equally often.
  - Rests on: "the Shapley value of an OR game splits its value equally among the channels on the path"
  - Steps: 1 one sale worth 90 on a path with 3 channels 2 channels join one by one 3 the first takes 90, the rest add 0 4 run all 6 orders 5 each is first twice 6 each gets 30 7 that is the linear split.
  - Numbers: 90 and 3 channels are made up.
  - Diagram: none, new.
- uses **join-looks-only-backward** (`cross_cutting/feature_store`), at 4.7.

Stills

- 1 or 4.1: one path of 3 touches split by first, last, linear and time-decay, as four bars.

Page faults

- 1 asks "< 10% error on holdout", 8 passes below 15%, 11 says recalibrate above 20%.
- 4.1 dedup floors to the clock hour, so two touches minutes apart across the hour both stay, against "within 1-hour window".
- 4.4: with the channel off in the holdout, the difference-in-differences is negative when the channel works, yet it is returned as "true_incrementality"; the t-test compares post levels, not the differences.
- 5 Decision 4: split mobile and desktop paths are "both attributed zero"; the desktop path has the conversion and gets credit.
- 11 removal effect is told as "removed all paths that include channel C", which is not the node deletion of 4.2.

## case_studies/design_ner_pipeline.md

Clips

- **window-edge-cuts-the-name** (A)
  - Heading: 4.5.
  - Idea: overlapping windows see an entity near an edge with little context or cut in half, so keep the copy from the window that saw most around it.
  - Rests on: "trust the prediction made from the window where the span has the most context on both sides"
  - Steps: 1 long line of text, three windows 2 a company name lies at 1980 to 2023 3 window 0 sees only its head, window 2 only its tail 4 exact dedupe keeps three pieces 5 drop spans that touch an inner edge 6 "Watson Health" seen twice, 37 against 950 chars of context 7 keep the second.
  - Numbers: windows 0-2000, 1000-3000, 2000-4000, spans and scores in 4.5.
  - Diagram: none, new.
  - Same idea: RAG chunking pages (cut at a chunk edge).
- **best-path-beats-best-tags** (A)
  - Heading: 4.1.
  - Idea: picking the top tag for each word can give an impossible row, scoring whole paths with tag-to-tag costs cannot.
  - Rests on: "A plain BERT softmax head treats each token independently"
  - Steps: 1 four words, tag scores under each 2 take the top one each time 3 I-ORG appears after O 4 add scores on the links between tags, O to I-ORG very low 5 walk left to right, keep the best path into each tag 6 trace back 7 a valid row.
  - Numbers: made up; page gives 0.8% invalid outputs and +3 ms (5).
  - Diagram: none, new.
- uses **alert-bar-moves-precision-recall** (`anomaly_detection`), at 4.6, one bar per type.
- **checksum-throws-out-the-order-number** (B): the Luhn sum passes the card number and fails a look-alike order reference (4.6).
- **eval-pages-leak-into-training** (B): the sampler picks unsure documents from the same stream as the golden set, reported F1 climbs 0.88 to 0.93, the audit stays flat (Pitfall 8).

Stills

- 4.2: one word split into subword pieces with character offsets and tags.

Page faults

- Pitfall 4: a path with 2 uncertain entities cannot score 0.91 as a whole; the path's probability is never above any part's. Long documents score low, not high. 11 says the same wrong thing.
- Runbooks 1 and 3 are reversed: with "confidence < 0.75 goes to review", lowering to 0.60 sends fewer spans, raising to 0.85 sends more.
- 4.2 code gives every span the whole-sequence confidence, which Pitfall 4 says was fixed; its dedupe keeps the earliest span, not the more confident one.
- 3 "64-token overlap" against stride 256; in this tokenizer `stride` is the overlap itself.
- 10: an 800-token document needs 3 windows, not 2: ceil((800 - 512) / 256) + 1.
- 11 window merge keeps "the one with higher confidence", 4.5 and 5 say context decides.
- 1 "2,000 documents/minute in batch mode", 2 uses 2,000 a minute for the sync API.
- 2 "500K labeled spans/day" against 50K a day reviewed (10); 10's 85K reviewed spans a day is over that too.
- 4.4: the TITLE example has no overlap, so it shows no nesting; code `range(start+1, min(start+L+1, seq_len))` never includes the last token.
- Pitfall 7 adds `[ .-]` separators, the 4.6 `CARD_RE` still has only space and dash.
- 8 golden set is 500 docs, Pitfall 8 says 2,000.

## case_studies/design_nlp_classification_pipeline.md

Clips

- **good-average-hides-a-bad-class** (A)
  - Heading: 4.5, Pitfall 6.
  - Idea: one confidence bar for all classes lets a confusable class through at low precision while the overall figure looks fine; a bar per class fixes it.
  - Rests on: "The aggregate precision looks fine because the easy classes dominate the average."
  - Steps: 1 dots for four classes on a confidence scale, wrong ones marked 2 one bar at 0.90 3 overall meter reads 96% 4 split by class, billing disputes read about 70% 5 each class gets its own bar 6 easy bars slide down, more pass 7 the hard bar slides up or to "always escalate".
  - Numbers: 96%, 70%, 1,800 a day (Pitfall 6), target 97% (4.5).
  - Diagram: none, new.
  - Same idea: `design_ner_pipeline` per-type thresholds, `cross_cutting/model_calibration`.
- uses **batch-of-near-copies** (`active_learning`), at runbook 3.
- uses **join-looks-only-backward** (`cross_cutting/feature_store`), at 8 metadata features.
- **rules-vote-and-abstain** (B): keyword rules vote on tickets, two disagree and the ticket stays unlabelled (4.7).
- **held-out-model-points-at-the-bad-label** (B): each fold is scored by a model that never saw it, a confident other class flags the label (4.6).

Stills

- none; 4.6 kappa sum is clear as text.

Page faults

- 3 and Intuition: the LLM serves 2% at 1,200 ms, so more than 1% of documents are that slow and p99 cannot be "< 25ms" (5 Decision 1).
- Average "8ms" is impossible too: 5 ms for all, plus 25 ms for 25%, plus 1,200 ms for 2% is about 35 ms.
- Cascade "~20% of BERT's serving cost" / "a fifth" (3), but 10 gives $768 for both cascade and all-DistilBERT, plus $7,800 a month of LLM.
- Intuition shares 70% + 30% + 5% exceed 100.
- 10: at 0.5 ms a document, 5,000 a second needs 2.5 cores, not 40.
- 10 sends 30% to DistilBERT, 3 sends 25%.
- Doubt 8: agreement above 90% is asked on the human queue, which holds by design the documents the model is unsure of.
- needs source: A100 on-demand $4.10/h here against $2.74 on other case pages.

## case_studies/design_notification_ranking.md

Clips

- **price-line-turns-until-harm-fits** (A)
  - Heading: 4.2.
  - Idea: one price on harm draws a line through all candidates; raise it and the line turns, sends drop out, until total harm fits the budget.
  - Rests on: "one number, lambda, the price of one unit of harm, turns a global constraint into a local decision"
  - Steps: 1 candidates as dots, harm across, gain up 2 price 0: all sent, harm meter over budget 3 raise the price, line tilts 4 dots under the line drop 5 meter falls 6 too high, gain lost, step back 7 meter sits on the budget 8 each new candidate is judged by the line alone.
  - Numbers: 70% sent, budget 30% of send-all harm, +3% gain and +35% harm for gain-only (4.2).
  - Diagram: none, new.
  - Same idea: threshold and budget pages with a dual price.
- **big-volume-wins-week-one-loses-later** (A)
  - Heading: 4.6.
  - Idea: more pushes lift this week's activity, but each week some users turn push off for good, so the lines cross.
  - Rests on: "The 35-per-week line starts highest and ends lowest."
  - Steps: 1 three crowds at 5, 10, 35 a week 2 week 1: the 35 crowd is busiest 3 users switch off and fade 4 the 35 crowd thins fast 5 week 4 readings cross 6 week 26: order is reversed.
  - Numbers: table in 4.6; reachable after 26 weeks from the code: about 3% at 35, 59% at 5.
  - Diagram: the xychart shows the lines; the clip adds the users who leave.
- uses **riskiest-are-not-the-movable** (`design_churn_prediction`), at 4.1.
- uses **join-looks-only-backward** (`cross_cutting/feature_store`), at 4.4 and Pitfall 4.
- **quiet-hours-on-the-wrong-clock** (B): one UTC window slides to a different night hour in each city (4.4).
- **likes-gather-into-one-push** (B): a short window holds candidates and sends one with a count (4.5).
- **seen-template-rests-then-returns** (B): a penalty drops a just-used message and fades by half-life (4.4).

Stills

- 4.3: three value-minus-harm curves with their peaks at 6, 11 and 5 pushes.

Page faults

- 1 and 10 require 60 s p95 event to device, but activity pushes wait in a 2 to 5 minute window (4.5, sequence diagram, W = 180 s).
- Pitfall 5: a UTC check blocks 03:30 to 13:30 in India, so it cannot send "between 03:30 and 08:00"; the leak is 22:00 to 03:30 local.
- 4.6: "a quarter of its users can no longer be reached". The code (0.4% per push, 35 a week) leaves about 3% reachable at week 26. "Few of its users ever disable" at 5 a week is about 41%.
- 2 labels "session within 24 h", the label table says 2 h.
- 10: idempotency keys use the 50k/s peak for 24 h; the average is 10k/s, so about 5 times too large.

## case_studies/design_people_you_may_know.md

Clips

- **famous-profile-collects-every-invite** (A)
  - Heading: 4.5.
  - Idea: ranked by who gets clicked, invites pile on a few famous people who ignore them; times the chance of accept, they spread out and more become friends.
  - Rests on: "The product score sends fewer invites and gets 24% more accepted connections, and the most-targeted profile receives a third as many invites."
  - Steps: 1 viewers and targets, one famous 2 rank by P(send): arrows rush to it 3 most stay pending 4 multiply by P(accept), arrows move 5 more turn into links 6 cap at 20, pile gone 7 but total links fall.
  - Numbers: table in 4.5 (accepted 26,164 / 32,463 / 19,401; max per target 6,241 / 1,982 / 15).
  - Diagram: none, new.
  - Same idea: dating or job matching, marketplace pages.
- **walks-that-keep-coming-home** (A)
  - Heading: 4.2.
  - Idea: many short random walks that restart at the viewer; the visit counts show the close circle.
  - Rests on: "Personalized PageRank runs random walks from the viewer that restart with a fixed probability, so nodes reached by many short paths get high visit counts."
  - Steps: 1 graph with viewer lit 2 one walk hops, then jumps home 3 more walks, nodes grow with visits 4 a node on many short paths swells 5 a far node stays small 6 lower restart chance: walks drift to the big hub.
  - Numbers: restart 0.3, about 2.3 steps (4.2); graph drawn is made up.
  - Diagram: none, new.
  - Same idea: any PageRank mention.
- **treated-invites-lift-the-control-arm** (A)
  - Heading: 4.7.
  - Idea: users split one by one send invites across the line, so control rises too and the gap shrinks; splitting by friend groups keeps the invites inside.
  - Rests on: "a treated viewer who sends more invites raises the inbox and the connection count of control users."
  - Steps: 1 friend groups, users coloured at random 2 treated send more 3 invites land on control 4 both bars rise, gap small 5 colour whole groups 6 invites stay inside, gap widens 7 fewer units, more noise.
  - Numbers: Pitfall 7 (+1.2% against +2.1%, illustrative).
  - Diagram: none, new.
  - Same idea: experimentation pages; **shared-drivers-spoil-the-split** is the supply form.
- uses **join-looks-only-backward** (`cross_cutting/feature_store`), at 4.4.
- **the-predicted-edge-is-in-the-degree** (B): read after the window, both degrees already count the new edge (4.4).
- **hub-friend-floods-the-walk** (B): one friend with a huge list fills the two-hop set, a cap samples it (4.1).
- **one-clinic-number-links-strangers** (B): many strangers share one contact, the gate drops the lone signal (4.6).
- **hide-the-neighbors-to-train-the-newcomer** (B): edges dropped in training, so a zero-edge user still gets a place (4.3).

Stills

- 4.1: one viewer, one shared friend with few links and one hub, with the Adamic-Adar weight on each path.

Page faults

- 8 wants the share of suggestions whose only signal is a contact "near zero after the gate"; the gate (4.6) lets a lone contact with fan-in of 50 or less pass, and contacts are the main day-one source.
- 4.4: "a pair that was not connected at t0 but connected before training ran is a positive"; labels are edges in (t0, t1] and the code never removes a negative that connects later.
- Decision 2, doubt: 8e8 path visits a second at 1e8 per core-second (2) is 8 cores, so it does not by itself argue for batch.

## case_studies/design_question_answering_system.md

Clips

- **new-query-encoder-old-passage-map** (A)
  - Heading: 4.6.
  - Idea: questions and passages share one space only as a trained pair; change one side and the nearest passages are the wrong ones.
  - Rests on: "Their outputs share a space only because they were trained jointly."
  - Steps: 1 passage dots on a map 2 a question lands next to its answer 3 retrain the question encoder alone 4 the same question lands elsewhere 5 nearest dots are unrelated 6 recall meter drops 7 fix: re-embed all passages, swap both at once.
  - Numbers: recall@100 87% to 34% (Pitfall 6); 100M passages, about 14 A100-hours (10).
  - Diagram: none, new.
  - Same idea: vector database and RAG pages, any change of embedding model.
- uses **bins-bend-back-to-the-line** (calibration page), at 4.5 and Pitfall 7.
- uses **alert-bar-moves-precision-recall** (anomaly detection), at 4.5 abstention threshold.
- uses **two-companies-one-cache-key** (`backend/design_multitenant_api_gateway`), at Pitfall 8, cache with no permission group.
- **best-end-lands-before-best-start** (B): two separate argmax picks give a backwards span (4.2).
- **wrong-first-hop-sends-the-second-astray** (B): the bridge name feeds the second search (4.4).
- **answer-lost-at-an-early-gate** (B): a passage cut by the retriever can never reach the reader (Intuition).
- **small-hot-index-beside-the-weekly-one** (B): a changed policy is found the same day (Pitfall 3b).

Stills

- none: the two flows and the tables cover the shapes.

Page faults

- 2 and 10: passages are 100 tokens, but the reader input is sized as 20 x 512 = 10,240 tokens; with a short question it is near 2,600.
- 4.3 says "the ~88% recall@100 in the requirements"; 1 says "≥ 85%".
- 4.1 and 4.3: similarity "is the dot product", yet the retriever code normalizes the query and the Q&A says cosine. The code also calls DPRModel.forward with 2 of its 4 arguments.
- 4.4 code: hop one asks the whole original question, so the reader is asked for the founders, not for the bridge company of the diagram's sub-query 1.
- Pitfall 6: "near-random" beside recall@100 of 34%; random picks from 100M would be near 0 (doubt, BM25 half may explain it).
- 1 wants P95 under 150 ms, the diagram sends low confidence to T5 and the table gives T5 350 ms; the 100-passage reranker is not in the latency sum (doubt).

## case_studies/design_real_time_personalization.md

Clips

- **matching-only-counts-where-the-old-policy-agreed** (A)
  - Heading: 4.6.
  - Idea: scoring a new ranker on old logs by keeping matching rows counts one segment far too often; weighting each row by one over its show chance repairs it.
  - Rests on: "Matched replay weights segment 2 (where both policies pick item 0) by 0.85 and segments 0 and 1 by 0.05 each"
  - Steps: 1 three user groups and the old policy's item 2 new policy picks per group 3 keep matching log rows 4 one group piles up 85 rows, the others 5 each 5 average 0.063 6 weight the rare rows by 20 7 piles level out 8 average 0.077, the truth.
  - Numbers: 4.6 (0.85 and 0.05, 0.0626, 0.0767, 0.0477).
  - Diagram: none, new.
  - Same idea: experimentation page, notification ranking 4.8.
- uses **time-budget-shrinks** (`hld/resilience_patterns`), at 4.7.
- uses **three-tries-on-each-floor** (`fault_tolerance_patterns`), at Pitfall 7.
- uses **join-looks-only-backward**, at Pitfall 2.
- uses **position-steals-the-click**, at Pitfall 1.
- **query-point-drifts-with-each-click** (B): the session vector moves the search point from old taste to today's intent (4.2).
- **renamed-event-becomes-a-row-of-zeros** (B): the app renames an event, the count falls to 0 and no error shows (Pitfall 8).

Stills

- none.

Page faults

- 4.6 and Pitfall 6 ask a floor of 0.01 probability per item; 10 explores a pool of 1,000 items with q = 0.001. 1,000 x 0.01 = 10, not possible.
- 2 says HNSW returns "top-100 candidates"; 3, 4.2 and 10 use 500.
- Runbook 1 calls an item index older than 48 hours stale; the same page rebuilds the full index weekly (Pitfall 4, Q&A).

## case_studies/design_recommendation_engine.md

Clips

- **popular-item-is-pushed-away-in-every-batch** (A)
  - Heading: 11 (log-frequency correction), 4.1, 5.
  - Idea: with in-batch negatives a popular item is a wrong answer in many rows, so it is pushed away too hard; taking off log p evens the push.
  - Rests on: "the chance an item is used as a negative is proportional to its popularity."
  - Steps: 1 a batch of user and item pairs 2 one hit item and one rare item 3 batch after batch, the hit shows up as others' negative 4 it drifts away from users who like it 5 count how often each appears 6 subtract log p from its score 7 both sit where taste puts them.
  - Numbers: batch 4,096; frequencies drawn are made up.
  - Diagram: none, new.
  - Same idea: video recommendation and retrieval pages.
- **only-shown-items-get-to-learn** (A)
  - Heading: 9, Failure 2; Intuition.
  - Idea: items that are shown get clicks, clicks make them shown more, and new items never get a first chance until some slots are kept for them.
  - Rests on: "A feedback loop that only learns from what it already showed also narrows the catalog every week"
  - Steps: 1 old hits and new videos 2 show by score 3 clicks land only on shown ones 4 retrain: hits score higher 5 loops until new videos vanish from the slots 6 keep slots for new ones 7 some earn clicks and join.
  - Numbers: new-item share 15% to 3% in 3 months; 15% exploration (Failure 2).
  - Diagram: none, new.
  - Same idea: video recommendation, content feed.
- uses **new-query-encoder-old-passage-map** (`design_question_answering_system`), at 8 Runbook 1.
- uses **nearest-point-in-the-next-cell** (`database`), at 4.2 and 5 IVF.
- uses **pick-marks-down-its-lookalikes** (`design_content_feed_ranking`), at 4.5 MMR.
- **two-indexes-in-memory-at-the-swap** (B): old and new index both sit in RAM, the node is killed (Failure 1).
- **vectors-expire-while-the-new-ones-load** (B): TTL runs out before the write job ends (Failure 3).
- **small-fresh-shard-beside-the-big-index** (B): a new upload is found in minutes, folded in at night (11).

Stills

- none.

Page faults

- Negatives per positive: 2 and 10 say 4,095 (batch 4,096); 4.4 and Failure 4 use 511; 5 says "Sample 1000 negatives per positive".
- 1 requires Recall@100 > 95%; 5 calls 0.90-0.95 the usual band and 8 alerts only below 93%.
- Intuition gives ranking "about 20 ms"; the diagrams and chart give 30 ms.
- 10: a node with 8 vCPU does "5K QPS" at 8 ms each, which needs 40 cores. Ranker: 2,500 QPS at 5 ms needs 12.5.
- 4.2: IndexIVFPQ is built without METRIC_INNER_PRODUCT, so it returns L2 distances, not the cosine scores the comment says.
- 5 adds +0.05 to scores and calls for calibrated probabilities; the ranker is LambdaRank, whose scores are not probabilities (doubt).

## case_studies/design_search_ranking.md

Clips

- **one-champion-or-two-good-places** (A)
  - Heading: 4.5 RRF constant k, 4.2.
  - Idea: the constant k sets how much a first place is worth; raise it and an item good in both lists passes the item that is first in only one.
  - Rests on: "This prevents a product that is #1 in BM25 but #500 in dense from dominating"
  - Steps: 1 two ranked lists, word match and meaning 2 item A: 1st and 500th, item B: 5th in both 3 each place turns into 1/(k+rank) 4 k = 0: A 1.002, B 0.4, A on top 5 k grows, the first-place bar shrinks 6 k = 60: A 0.018, B 0.031 7 B passes A.
  - Numbers: computed from the formula in 4.5.
  - Diagram: none, new.
  - Same idea: every hybrid search page (QA 4.3, llm RAG).
- uses **position-steals-the-click**, at 4.3, 5 and Failure 2.
- uses **join-looks-only-backward**, at 4.4.
- uses **two-rankers-one-list**, at 11 interleaving.
- uses **small-fresh-shard-beside-the-big-index** (`design_recommendation_engine`), at Failure 1.
- **pair-read-together-or-apart** (B): ready item vectors answer at once; a cross-encoder must read each pair, so it takes only the top 50 (11).

Stills

- none.

Page faults

- 4.3 code: theta is per row and gamma starts at 1, so every unclicked theta becomes 0 and gamma = clicks / clicks = 1 at each position. No debiasing happens (the fault Failure 2 tells of).
- 10: "7x r5.large (2 vCPU)... each handles 8K QPS" at 8 ms single thread; 2 cores give 250 QPS.
- 10: ranker nodes with 8 vCPU serve 2,500 QPS at 5 ms inference, which needs 12.5 cores.
- 3: the cross-encoder runs on GPU for about 10% of queries; 10 has no GPU server or cost for it.
- 3 post-ranker demotes out-of-stock "to position 18-20 (not removed)"; retrieval filters in_stock=true and inventory>0.
- Failure 2: "~1B clicks" from 5% of traffic in 2 weeks; 500M/day x 5% x 14 = 350M, and random order draws fewer.
- 5: a 256-dim output "halves index size"; 256 is a third of 768, and PQ32 codes are 32 bytes at any dim.
- 3 gives the query encoder 4 ms, 5 gives 8 ms.
- 4.1 uses a label of 0.5 with rank:ndcg and exponential gain; needs source on whether XGBoost takes fractions.

## case_studies/design_semantic_search_engine.md

Clips

- uses **new-query-encoder-old-passage-map** (`design_question_answering_system`), at 4.6 and Pitfall 4. This page has a runnable form of it.
- uses **filter-after-search-leaves-four** (`database/vector_databases`), at 4.7 and Pitfall 6.
- uses **one-champion-or-two-good-places** (`design_search_ranking`), at 4.2.
- uses **nearest-point-in-the-next-cell** (`database`), at Pitfall 2 nprobe.
- uses **small-fresh-shard-beside-the-big-index** (`design_recommendation_engine`), at 4.5.
- uses **pair-read-together-or-apart** (`design_search_ranking`), at Intuition and 11.
- **one-old-snapshot-mixes-two-maps** (B): a restore puts v1 vectors into the v2 index, those documents are never found again and the average hardly moves (Pitfall 7).
- **keyword-lookalike-is-pushed-away** (B): training moves a same-words, other-meaning document off the query (4.4).
- **first-numbers-search-all-numbers-rescore** (B): a short prefix of the vector picks candidates, the full vector orders them (11, Matryoshka).

Stills

- none.

Page faults

- 2 sizes the re-ranker as 4 x c5.2xlarge (32 vCPU) for 2,000 q/s. 2,000 x 100 pairs x 2.5 ms = 500 cores.
- 1 requires Recall@100 > 0.90; Decision 1 picks 128 dims, which its own table gives 0.88.
- 4.1 code indexes all-MiniLM-L6-v2 at 384 dims; the design is 128 dims (4.5 also uses 384).
- 10: "10 shards x 2M docs" is 20M for a 10M corpus; 0.5 GB a shard is 1M docs.
- 8: 100k documents in the delta is "8 hours of accumulation"; at 10k an hour (2) it is 10 hours.
- 7 says IVF has "No real-time updates (requires rebuild)"; 4.1 and 4.5 add vectors to the trained IVF index.
- 8 Runbook 1: for an IVF index out of memory it says "HNSW to IVF downgrade".

## case_studies/design_video_recommendation.md

Clips

- **watch-time-weight-reorders-the-list** (A)
  - Heading: 4.2.
  - Idea: by clicks the lurid video wins; weight each click by the seconds watched and the long-watched one moves to the top.
  - Rests on: "Ranking by that score orders videos by how much time the user is expected to spend"
  - Steps: 1 two videos, equal impressions 2 the lurid one gets more clicks and ranks first 3 watch bars grow from each click: tiny against long 4 each click now weighs its seconds 5 non-clicks weigh 1 6 score bars swap.
  - Numbers: made up, say so.
  - Diagram: none, new.
  - Same idea: content feed, recommender objective pages.
- **ten-minute-cut-shrinks-long-videos** (A)
  - Heading: 4.7, Pitfall 7.
  - Idea: a label cut off 10 minutes after the impression trims only long watches, so each retrain shows long videos less.
  - Rests on: "A fixed cutoff, say 10 minutes, truncates every watch still in progress, and truncation grows with video length"
  - Steps: 1 watches of 3, 20 and 60 minutes as growing bars 2 the cutoff line at 10 minutes 3 the long bars are cut there 4 the ranker learns short labels 5 long videos drop out of the slots, round by round 6 fix: the deadline scales with length 7 full bars, but more labels held open.
  - Numbers: share of videos over 20 minutes 18% to 11%, watch time -2.4%, state 15 to 39 GB (Pitfall 7, illustrative).
  - Diagram: none, new.
  - Same idea: **still-active-is-not-finished**.
- uses **popular-item-is-pushed-away-in-every-batch** (`design_recommendation_engine`), at 4.6 and Pitfall 8, recall 0.71 to 0.52.
- uses **position-steals-the-click**, at Decision 4 and Pitfall 3.
- uses **answer-lost-at-an-early-gate**, at Pitfall 4.
- uses **pick-marks-down-its-lookalikes**, at 4.5.
- uses **littles-law-shop** (`hld/capacity_estimation`), at 10 label-join state.
- **each-goal-mixes-its-own-experts** (B): three gates take different blends of the same experts (4.3).
- **one-head-runs-high-on-mobile** (B): one score's scale grows, AUC stays, the fused order changes (Pitfall 9).

Stills

- none.

Page faults

- 4.3 code adds exp(watch logit), in expected seconds, to 0.3 x P(like) and -1.5 x P(not interested). The last two are at most 1.5 and cannot stop regretted content.
- Pitfall 9 and 8 say fusion multiplies the heads; the code adds them.
- Pitfall 7 cites a release gate on impression share by duration "(§8)"; 8 has no duration gate.
- 4.6: at alpha 0.01 the average "forgets with a time constant of about 100 steps". B is updated only when the item is seen, so it is 100 sightings; a rare video takes far more steps.

## case_studies/design_visual_search.md

Clips

- **street-and-studio-pairs-pull-together** (A)
  - Heading: 4.2.
  - Idea: street and shop photos of one product start far apart; training pulls each pair together and pushes other products away.
  - Rests on: "The loss pulls matched pairs together and pushes other products apart."
  - Steps: 1 shop photos as dots, close variants near each other 2 their street photos land far off, the domain gap 3 a street query picks a wrong neighbour 4 one batch: pairs joined by lines 5 pairs pull in, others push out 6 repeat 7 the query now lands by its product 8 variants still crowd each other.
  - Numbers: recall@10 0.37 to 0.93, recall@1 0.06 to 0.38 (4.2 run).
  - Diagram: none, new.
  - Same idea: `self_supervised_and_contrastive_learning/`, `computer_vision/open_vocabulary_and_vision_foundation.md`.
- uses **rough-list-then-exact-order** (`database/design_vector_search_platform`), at 4.3.
- uses **filter-after-search-leaves-four** (`database/vector_databases`), at 4.4, 1.9 of 50.
- uses **new-query-encoder-old-passage-map** (`design_question_answering_system`), at 4.6 and Pitfall 1.
- uses **small-hot-index-beside-the-weekly-one** (`design_question_answering_system`), at 4.7.
- uses **two-indexes-in-memory-at-the-swap** (`design_recommendation_engine`), at 4.6 migration.
- uses **answer-lost-at-an-early-gate**, at 4.1 category filter.
- uses **small-shift-piles-up**, at 4.9, PSI 0.008, 0.050, 0.368.
- uses **slowest-shard-decides** (`hld/database_sharding`), at runbook 6.
- **one-threshold-merges-the-colors** (B): lower the match bar and the blue and green shirts join one group (4.5, Pitfall 4).
- **other-sellers-copy-is-pushed-away** (B): a skipped copy of the clicked product is mined as a negative (Pitfall 5).

Stills

- 4.5: listings as dots, links above the threshold, connected groups, then ten copies folded into one result slot.

Page faults

- Decision 4: "A longer shortlist raises recall (0.89 to 0.97 in §4.3 as the scan widens)". In 4.3 the shortlist stays 500; nprobe goes 32 to 128.
- 4.4: post-filter when more than 20% pass, "search 3k, keep k". At 20% pass, 3k gives about 0.6k rows.
- Pitfall 8: "the effect is shown in §4.3". 4.3 shows no codebook trained on a biased sample.
- 10 (doubt): "~2,600 forward passes/s" equals 2,000 x 1.3 embeddings; detector passes (2,000) are not counted.

## causal_inference_and_ml/causal_inference_and_ml.md

Clips

- **split-by-sickness-flips-the-verdict** (A)
  - Heading: 5, Confounding.
  - Idea: pooled, admission looks deadly; split into sick and healthy, it helps in both groups.
  - Rests on: "the aggregate says +12.18 pp and every subgroup says the treatment helps"
  - Steps: 1 1,000 patient dots, admitted and not 2 death rate bars: 26.05% against 13.87% 3 colour the sick 4 most admitted dots are sick 5 split into two panels 6 sick 30 against 40 7 healthy 5 against 10.
  - Numbers: table in 5.
  - Diagram: adds to the U, T, Y graph.
  - Same idea: statistics pages (Simpson's paradox).
- **weights-rebuild-two-matching-crowds** (A)
  - Heading: 4, IPW.
  - Idea: rare cases count more until both arms have the same mix, and the naive sign flips.
  - Rests on: "60 treated healthy patients get inflated to 600 because they are the rare ones"
  - Steps: 1 two arms with unequal mixes 2 each group gets its e 3 weight 1/e or 1/(1-e) 4 blocks stretch 5 both arms are now 400 sick, 600 healthy 6 compare means: 0.150 against 0.220.
  - Numbers: table in 4.
  - Diagram: none for IPW.
- **early-cohort-serves-as-a-rising-control** (A)
  - Heading: 4, staggered adoption; Pitfall 6.
  - Idea: a treated cohort whose effect still grows is used as the control, so its rise is subtracted.
  - Rests on: "The -1 comes from treating cohort E's growing effect as if it were a time trend."
  - Steps: 1 two lines over four periods 2 E switches on at p2 and climbs 3 first comparison, L as control: +3 4 L switches on at p4 5 second comparison, E as control: E also rose by 3 6 result -1 7 average: +1.0, truth +3.5.
  - Numbers: 4.
  - Diagram: none, new.
- **take-x-out-of-both-then-fit** (A)
  - Heading: 4 and 5, Double ML.
  - Idea: remove what X predicts from T and from Y; the slope left in the residuals is the effect.
  - Rests on: "regressing the outcome residual on the treatment residual yields a debiased ATE"
  - Steps: 1 scatter of Y on T, colour by X 2 the pooled slope is wrong 3 model predicts T from X, arrows move each dot sideways 4 model predicts Y from X, dots move down 5 colours now mix 6 fit the line.
  - Numbers: made up, say so.
  - Diagram: adds to the pipeline.
- uses **treated-invites-lift-the-control-arm** (`design_people_you_may_know`), at Pitfall 3.
- uses **riskiest-are-not-the-movable** (`design_churn_prediction`), at uplift segments and 14.
- **second-subtraction-removes-the-season** (B): treated +9, control +6, what is left is +3 (4, DiD).
- **lines-already-diverge-before-launch** (B): DiD reports +3 when the true effect is +1 (4).
- **nudge-divided-by-take-up** (B): 0.08 over 0.40; a small take-up blows up the noise (4, IV).
- **one-rare-unit-carries-weight-100** (B): e = 0.01 swings the estimate; trim (4, Pitfall 1).
- **effect-hides-in-an-after-treatment-feature** (B): the coupon raises sessions and the model credits sessions (Pitfall 5).

Stills

- 4, DiD: two lines before and after, with the dashed no-treatment line, 42 to 51 and 38 to 44.
- 4, IV: Z to T to Y, hidden confounder on T and Y, no arrow Z to Y; 0.20, 0.60, 0.26, 0.34.

Page faults

- 3: "ATT is the largest in magnitude" among "five defensible answers", but CATE(sick) -10.00 is larger than ATT -9.21.
- 5 calls sickness "unmeasured" (diagram "unobserved"); 4 weights on e(x) by sickness and recovers the truth, which needs sickness measured.
- 14 table: persuadables have tau > 0.08, about 0.11 mean, yet 2.1M recipients give 46,800 total conversions, 2.23%. An uplift of 0.11 alone would add about 231,000.
- 14 table: "Revenue per email $3.40" and "$12.80". With $85 a conversion: 48,200 x 85 / 8M = $0.51; 46,800 x 85 / 2.1M = $1.89.
- 14 code: the Qini function says "relative to random targeting" and subtracts no random line.
- 14 Pitfall 3: the overfit model has "Qini on test set 0.31 vs 0.19 train". Overfitting gives train above test.
- 7: "Uber — experiment platform Minerva". needs source (Minerva is known as an Airbnb system).

## computer_vision/computer_vision.md

Clips

- **one-threshold-two-overlaps** (A)
  - Heading: 14, NMS.
  - Idea: NMS keeps the top box and deletes what overlaps it; one bar cannot serve a duplicate and two close scratches.
  - Rests on: "the window where ONE threshold serves both is 0.36 < iou_thr <= 0.68"
  - Steps: 1 two boxes on one scratch, IoU 0.68 2 two close scratches, IoU 0.36 3 bar at 0.70: the duplicate lives 4 bar slides to 0.30: a real scratch dies 5 bar at 0.45: both right.
  - Numbers: 14.
  - Diagram: none, new.
  - Same idea: `object_detection.md`.
- **walk-down-the-list-to-get-ap** (A)
  - Heading: 6, IoU, AP, mAP.
  - Idea: take predictions in order of confidence; each moves a point on precision-recall; the area is AP.
  - Rests on: "Predictions sorted by confidence, highest first. Every metric below is computed walking down this list"
  - Steps: 1 five ranked boxes, three truths 2 TP: point goes right 3 TP again 4 FP: point drops 5 TP: recall 1 6 FP 7 flatten to the best later precision 8 fill the area: 0.917.
  - Numbers: 6.
  - Diagram: none, new.
  - Same idea: `object_detection.md`, ranking metric pages.
- **receptive-field-widens-layer-by-layer** (B): one output cell traced back, 3 then 7, then 19 after the stem (3).
- **batch-of-one-breaks-the-norm** (B): train mode normalizes by the batch itself (12).

Stills

- 6, IoU: the truth box with P1 (0.30) and P2 (0.65), overlap shaded.
- 14, Pitfall 3: a 1920x1080 frame squashed to a square against letterboxed with pads.

Page faults

- 6, COCO sweep .917 .884 .851 .802 .740 ... does not follow from the table's IoUs 0.82, 0.65, 0.30, 0.55, 0.11. At 0.60 AP is 0.667, at 0.70 to 0.80 it is 0.333, above that 0; the mean is about 0.42, not 0.612.
- 14: "18ms/frame (within the 33ms budget)" with 12 cameras at 30 FPS on one Jetson is 360 frames/s; 18 ms a frame gives about 55.
- 14: code gives clustered scratches 0.3 and says a lower threshold keeps nearby positives. The walk on the same page shows 0.30 gives "real scratch erased". A lower bar deletes more.
- 14, Pitfall 2 code: "one global NMS IoU" of 0.7 -> "small clustered defects merged". A high bar keeps more boxes.
- 6: "largest legal crop ... side 554.3 px" of a 640x480 photo. A square of 554 px does not fit in 480 rows.
- 4: "DeepLab v3+ ... mIoU ~89% ADE20K". needs source (89 looks like the PASCAL VOC figure).

## computer_vision/image_segmentation.md

Clips

- **one-blob-gets-one-seed** (A)
  - Heading: 14, watershed seeds.
  - Idea: water rises from seeds; two touching nuclei with one seed flood into one, with a seed at each distance peak they meet at a wall.
  - Rests on: "Two nuclei that touch form one blob in the foreground mask, so the broken version can only ever return one instance for them"
  - Steps: 1 two discs that touch 2 threshold: one blob 3 one seed floods it: one nucleus 4 rewind, draw distance to the edge 5 two peaks 6 two seeds flood 7 a wall where they meet.
  - Numbers: mask AP 0.74 to 0.82.
  - Diagram: none, new.
- **uneven-stamps-make-a-checkerboard** (A)
  - Heading: Pitfall 2, 12.
  - Idea: a transposed convolution stamps its kernel at each stride; 3 wide at stride 2 covers some cells twice.
  - Rests on: "Those artifacts appear when the transposed-conv kernel size is not divisible by the stride (for example kernel 3 with stride 2), causing uneven overlap in the output."
  - Steps: 1 a small grid of equal values 2 stamp 3 cells 3 move by 2, one cell counted twice 4 repeat: 1,2,1,2 5 the pattern in 2D 6 kernel 2, stride 2: flat.
  - Numbers: coverage counts, from the arithmetic.
  - Diagram: none, new.
  - Same idea: `convolutional_neural_networks/`, `generative_models/`.
- **blank-mask-still-scores-high** (B): predict no lesion at all, accuracy stays 81.3%, Dice falls to 0 (6).
- **easy-pixels-go-dim** (B): gamma rises and confident pixels fade from the loss, 11 to 1 becomes 560 to 1 (6).
- **edges-cross-on-the-skip-link** (B): the decoder mask is blurred until the encoder detail is added (5, U-Net).
- **overlapping-windows-average-the-seams** (B): tiles slide over a large image and the overlaps are averaged (12).

Stills

- 5, ASPP: a 3x3 kernel at rates 1, 2, 6 on a pixel grid, footprints 3, 5, 13, nine weights each.
- 12, RoI Pool against RoI Align: a box snapped to the grid against one sampled in place.

Page faults

- 14: 420 ms a patch, 100k+ patches, 8 cores, "a full slide in ~3 minutes". 100,000 x 0.42 / 8 is about 87 minutes.
- 13, item 5: 0% on one class "will have high mean mIoU if the zero class is rare". mIoU is unweighted; rarity has no effect (6 says the rare pole drags a full third).
- Pitfall 3: with a zero prediction "the denominator is near zero". The denominator holds the truth pixels too, so it is not near zero when the object exists.
- 5: "ASPP runs four parallel dilated convolutions". The diagram has one 1x1 and three dilated.
- 8 says SAM ViT-H "~50ms/img"; 13 says encoding one image takes about 150 ms.
- 7: "nnU-Net ... won 33 of 53 segmentation challenges at MICCAI 2023". needs source (the paper's figure is older and counts target structures).
- 3: ASPP is "The key innovation in DeepLab v3+". needs source (ASPP is from DeepLab v2).

## computer_vision/object_detection.md

Clips

- **tiles-keep-the-dent-big** (A)
  - Heading: 14, BROKEN to FIX.
  - Idea: shrinking the frame cuts a small defect to a few pixels; native tiles keep it, and overlaps are merged.
  - Rests on: "Downscaling by 3x shrinks a 30x30 px damage region to 10x10 px"
  - Steps: 1 1920x1080 frame with a 30 px dent 2 shrink to 640 3 dent is 10 px, about one stride-8 cell 4 rewind 5 lay 640 tiles at x 0, 512, 1024, 1280 and y 0, 440 6 dent stays 30 px 7 a seam object found twice, one box removed.
  - Numbers: 14.
  - Diagram: none, new.
- **lost-boxes-get-a-direction** (A)
  - Heading: 6, GIoU.
  - Idea: IoU stays 0 however far two boxes are; the empty part of the enclosing box still changes, so the loss can pull.
  - Rests on: "GIoU separates them, `1.7778` versus `1.9444`"
  - Steps: 1 target and a far box 2 IoU meter at 0 3 slide the box nearer, meter stays 0 4 draw the enclosing box 5 shade the empty part 6 it shrinks as the box nears 7 boxes overlap, IoU rises.
  - Numbers: 6 table.
  - Diagram: none, new.
- **one-to-one-match-leaves-no-duplicate** (A)
  - Heading: 4, NMS-free; 5, DETR.
  - Idea: with several positives per object, training makes several boxes; with one match per object, only one box learns to fire.
  - Rests on: "One-to-many assignment gives each object several positive predictions, which trains fast but produces duplicates that NMS must remove."
  - Steps: 1 two objects, many query boxes 2 one-to-many links 3 three boxes per object fire 4 NMS removes 5 rewind, one-to-one matching 6 other boxes learn "no object" 7 two boxes remain, no NMS.
  - Numbers: made up.
  - Diagram: adds to the DETR pipeline.
- uses **walk-down-the-list-to-get-ap** (`computer_vision`), at 6 mAP, with the missed fourth object.
- uses **one-threshold-two-overlaps** (`computer_vision`), at 3 NMS and Pitfall 1.
- **soft-nms-turns-the-score-down** (B): overlapping neighbours lose score and are not deleted (3).
- **small-anchors-never-match-never-learn** (B): 32 px anchors over 8 px drones, all negative (Pitfall 2).
- **box-edge-guess-sharpens-layer-by-layer** (B): a spread over one edge position narrows (4, D-FINE).

Stills

- 7: a 5 px sign inside one stride-8 cell at 100 m, against 11 px with the 30 degree lens.
- 3, FPN: the top-down path and side links between levels.

Page faults

- 3, NMS walk at 0.45: "keep K, B2, B3". IoU of B2 and B3 is 7,225 / 12,775 = 0.57, so B3 is removed.
- 6, `compute_map`: predictions are sorted inside each image only and `score_list` is never used, so AP does not follow one global ranking.
- 6, `giou_loss`: it subtracts `iou * enc_area` as the intersection. The intersection is not IoU times the enclosing area.
- 14: the SLA is 60 fps, and the fix gives "~32ms, still 30+ fps". That misses the SLA.
- 14: "4 patches per image" of 320x320 on 1920x1080 cannot cover the frame; the code text on the same page needs 8 tiles of 640.
- 5: DETR tokens "HW/32". A stride-32 map has HW/1024 tokens.
- 4 says YOLOv8-L is "~50 fps on V100"; the 8 table, headed V100, says ~100 fps.
- 4: DETR "uses a CNN backbone + FPN", and YOLOv8 cells predict "confidence". needs source (the original DETR has no FPN; YOLOv8 has no objectness score).

## computer_vision/open_vocabulary_and_vision_foundation.md

Clips

- **the-class-list-is-typed-at-query-time** (A)
  - Heading: 3, 5.
  - Idea: each patch is a box with a vector; a typed phrase becomes a new point, and the nearest boxes answer, with no training.
  - Rests on: "`txt2` can grow from 3 classes to 3,000 with no retraining."
  - Steps: 1 image cut into patches, each drops a dot in one space 2 type "bolt": a dot appears 3 near patches light their boxes 4 type a new word: new dot, new boxes 5 type a part number: its dot lands far from all patches 6 rewrite it in plain words: it lands near.
  - Numbers: none, positions made up.
  - Diagram: adds to the two-pipeline flowchart.
- **one-click-follows-the-object** (B): a prompt on frame 1, the memory carries the mask through the clip (4D).
- **label-the-pile-then-serve-a-small-one** (B): the large model labels offline, then leaves; the small one serves (5). The flowchart shows most of it.
- **pixel-labels-drop-out-quietly** (B): pixel corners in normalized label files, each labelled image is skipped, mAP 0.04 (14).
- **text-encoded-once-for-every-frame** (B): re-encoding 1,000 names each frame doubles the cost (6).

Stills

- 10, Pitfall 2: score piles for a common and a rare phrase, one cutoff through both.
- 4D: one click on a shirt, three masks (shirt, torso, person) with their scores.

Page faults

- none found.

## computer_vision/self_supervised_vision.md

Clips

- **old-keys-stay-usable-in-the-queue** (A)
  - Heading: 6, MoCo momentum update.
  - Idea: a slow copy encodes the keys, so keys made 256 steps ago still match today's; a fast copy makes them stale.
  - Rests on: "every key in the queue is comparable to the current query"
  - Steps: 1 query encoder moves each step, key encoder trails 2 each batch drops its keys on a belt 3 oldest fall off 4 old keys are coloured by the encoder that made them 5 m 0.999: colours nearly alike 6 m 0.9: old keys from an unrelated encoder 7 the match fails.
  - Numbers: 6, 0.999^256 = 0.77.
  - Diagram: adds to the MoCo queue flowchart.
  - Same idea: target networks in `reinforcement_learning/`.
- **sharpen-and-center-hold-the-middle** (A)
  - Heading: 4, DINO.
  - Idea: sharpening alone lets one output win every image, centering alone makes all flat; together they hold.
  - Rests on: "Remove either one and DINO collapses."
  - Steps: 1 five bars for one image 2 sharpen: one tall bar 3 show many images: always d1 4 subtract the running center 5 d1 falls, d2 leads 6 center with no sharpening: flat 7 both: in between.
  - Numbers: 4 walk; entropy 1.40, 0.80, 1.02.
  - Diagram: none, new.
- uses **street-and-studio-pairs-pull-together** (`design_visual_search`), at 2 contrastive pairs.
- **hard-negatives-arrive-with-the-batch** (B): a bigger batch brings close look-alikes, loss goes 0.00003 to 0.88 (6).
- **all-outputs-slide-to-one-point** (B): with no predictor or stop-gradient, the loss reaches 0 and the dots merge (4, BYOL).
- **neighbours-can-no-longer-fill-the-hole** (B): mask ratio rises from 15% to 75% and copying stops working (4, MAE).
- **patch-map-blurs-while-the-score-climbs** (B): long training, global accuracy up, patch features noisy, Gram anchoring holds them (4).
- **colour-jitter-mixes-the-slices** (B): three CT slices as channels bleed into each other (14).

Stills

- 4, MAE: a 14x14 patch grid, 49 visible, 147 hidden, then rebuilt.
- 12: complete collapse (one dot) beside dimensional collapse (dots on a line).

Page faults

- 6, MAE: dividing by N in place of the mask count "shrinks by 4x". 147/196 is 0.75, so it shrinks by a quarter.
- 8 table: DINOv2 "14M dataset curation"; 12 says 142M images.
- 10, Pitfall 5: BYOL "evaluated with KNN (only 74.3%)"; 8 gives 74.3% as its linear probe.
- 10, Pitfall 1 gives 58% at batch 256; 12 gives "~55% (batch 256)".
- 14: "lung window -500 to +1500 HU". Lung tissue is near -800 HU, and the code on the same page centres windows from -600 to 400.
- 10, Pitfall 4 and 13: without BatchNorm in the predictor, "collapse happens consistently". needs source (published work trains BYOL without batch statistics).
- 3 and 5: SimCLR "τ=0.07". needs source (0.07 is the MoCo value).

## computer_vision/three_d_vision_and_neural_rendering.md

Clips

- **one-pixel-costs-more-far-away** (A)
  - Heading: 3, 5, stereo.
  - Idea: as a point moves away the shift between the two views shrinks, so one pixel of error spans far more depth.
  - Rests on: "The same one-pixel matching error costs 5 cm at 2 m and 4.6 m at 20 m."
  - Steps: 1 two cameras, one point at 2 m 2 the two image dots, 43 px apart 3 move to 8.6 m, shift 10 px 4 move to 20 m, shift 4 px 5 wobble one pixel at each distance 6 the depth band grows.
  - Numbers: diagram in 5.
  - Diagram: replaces the ASCII stereo figure.
- **pixel-feature-spreads-along-its-ray** (A)
  - Heading: 4D, 5, Lift-Splat-Shoot.
  - Idea: a pixel does not know its depth, so its feature spreads along the ray by the depth odds, then all rays add up in the top-down grid.
  - Rests on: "All frustums from all cameras are \"splatted\" (sum-pooled) into the BEV grid"
  - Steps: 1 one pixel, one ray 2 depth bars over the ray 3 copies of the feature placed, faint or strong 4 more pixels, a fan 5 a second camera 6 cells sum 7 a wrong extrinsic turns one fan.
  - Numbers: made up.
  - Diagram: adds to the LSS flowchart.
  - Same idea: autonomous driving perception case study.
- **light-runs-out-along-the-ray** (A)
  - Heading: 4E, 6.4.
  - Idea: each sample takes part of the light that is left, so the first solid thing gets nearly all the weight.
  - Rests on: "`T_i` is the light that survives to sample `i`"
  - Steps: 1 a ray through a thin slab 2 sample dots 3 density bars 4 a light meter walks the ray, full in empty air 5 drops fast in the slab 6 weight bars appear 7 pixel colour and depth 3.91.
  - Numbers: slab 3.9 to 4.1, depth 3.91 from 6.4.
  - Diagram: none, new.
- **blobs-clone-split-and-fade** (A)
  - Heading: 4F, training.
  - Idea: where detail is missing small blobs are copied and large ones cut in two; opacity is reset and unused ones are removed.
  - Rests on: "small Gaussians are cloned, large ones are split into two smaller ones"
  - Steps: 1 sparse SfM dots become blobs 2 a thin edge: high gradient 3 small blob cloned 4 big blob split, size / 1.6 5 opacity reset to near zero 6 useful ones return 7 the rest vanish.
  - Numbers: 4F.
  - Diagram: none, new.
- **shuffle-the-points-same-max** (B): reorder the cloud, the max bars do not move; a flatten does (4B, 6.3).
- **pillars-flatten-into-a-picture** (B): columns of points become one 2D grid for a 2D CNN (4C).
- **car-moves-during-one-sweep** (B): 100 ms at 108 km/h is 3 m of smear (Pitfall 6).
- **splats-stay-small-after-rescale** (B): centres move apart, sizes do not, the room turns to dots (14).

Stills

- 3: a small near object and a large far one on the same pixel rays.
- 3, Pitfall 1: OpenCV and OpenGL camera axes side by side.

Page faults

- 10, Pitfall 1: "Left-multiplying flips the world instead and mirrors the scene". diag(1,-1,-1) is a half turn about x (determinant +1); it does not mirror.
- 5: "64 + 128 samples" gives "about 123 million MLP queries". needs source (the coarse pass may add 64 queries a ray, 256 in all).

## computer_vision/video_understanding.md

Clips

- **same-step-count-different-seconds** (A)
  - Heading: 14.
  - Idea: taking frames a fixed number apart covers 3.6 s on one camera and 1.5 s on another; picking by time covers the same 4 s on both.
  - Rests on: "At 25 fps that spans 3.6 seconds. At 60 fps it spans 1.5 seconds."
  - Steps: 1 two tapes of one 4 s event, sparse and dense ticks 2 take every 6th frame, 16 picks 3 25 fps picks reach 3.6 s 4 60 fps picks stop at 1.5 s 5 recall 0.86 vs 0.52 6 pick by seconds 7 both reach the end.
  - Numbers: 14.
  - Diagram: none, new.
- **each-patch-looks-along-time-then-across** (A)
  - Heading: 4D, 5.
  - Idea: instead of every patch looking at every patch of every frame, it looks at its own spot in other frames, then at its own frame.
  - Rests on: "each block first attends over time (each patch to the same patch position in the other frames), then over space"
  - Steps: 1 a stack of 8 frames, one patch lit 2 joint: lines to all 1,568 3 divided: lines down the time column, 8 4 then across its frame, 196 5 204 against 1,568 6 after both, news from any spot has reached it.
  - Numbers: 4D, 5.
  - Diagram: adds to the TimeSformer block flowchart.
  - Same idea: attention factorisation, check `transformers` pages of other sections.
- **view-recuts-permute-moves** (A)
  - Heading: 10, Pitfall 1.
  - Idea: `view` keeps the numbers in memory order and only cuts them in new places, so frames land in channel slots.
  - Rests on: "`view` and `reshape` reinterpret the same memory in a new shape. `permute` moves the axes."
  - Steps: 1 a strip of blocks, coloured by frame, marked by channel 2 grid T by C 3 view: same strip, cut C by T 4 a channel row holds mixed colours 5 permute: blocks fly to new places 6 rows are clean.
  - Numbers: 4 frames, 3 channels.
  - Diagram: none, new.
  - Same idea: tensor strides in `pytorch_deep_dive/`.
- **reversed-clip-same-average** (B): door frames play both ways, the mean is one and the same (4A, 12).
- **neighbour-frame-gives-the-patch-away** (B): random mask lets a hidden patch copy from the next frame, a tube mask does not (5).
- **quick-event-falls-between-samples** (B): 8 frames 1.25 s apart miss a slip (3).
- **small-filter-copied-along-time** (B): I3D stacks t copies and divides by t; a still video gives the same output (3).

Stills

- 4C, SlowFast: slow wide pathway, fast thin pathway, lateral links, alpha 8, beta 1/8. The page has no drawing of it.
- 4F, 6.5: truth and predicted segment on a time line with their overlap over union.

Page faults

- 14: the alert "must fire within 5 seconds of the event"; "latency is under 3 seconds: a 4-second window ends, the clip is classified". Counted from the event, the window alone can add up to 4 s, so the 3 s figure is from window end.

## computer_vision/vision_transformers.md

Clips

- **shifted-window-joins-neighbours** (A)
  - Heading: 4 Swin, 5, 12.
  - Idea: patches talk only inside a window; the next block moves the window grid, so patches across an old border now share one.
  - Rests on: "tokens at window boundaries in W-MSA are now in the interior of a shifted window, enabling cross-window information flow."
  - Steps: 1 a patch grid cut into windows 2 one patch's news fills its window only 3 the grid shifts by half a window 4 the news crosses the old border 5 shift back, spreads further 6 far corner reached after a few blocks.
  - Numbers: window 7x7; draw 4x4 and say so.
  - Diagram: none, new (the Swin flowchart shows stages only).
- **resize-as-a-line-mixes-row-ends** (A)
  - Heading: 10, Pitfall 1 as code.
  - Idea: stretching the position table as one line blends the end of a row with the start of the next; as a grid it does not.
  - Rests on: "the end of row 0 and the start of row 1 are neighbours in the flattened sequence and get blended"
  - Steps: 1 a small grid, each row one colour 2 unroll into a line 3 stretch 4 new cells at row ends mix two colours 5 fold back: smears at the edges 6 stretch the grid in 2D: clean.
  - Numbers: 14x14 to 24x24; draw 4x4 to 6x6.
  - Diagram: none, new.
- **one-score-takes-all-until-divided** (B): four bars at 16, 8, 0, -8 put 0.9997 on one; divided by 8 they spread (3). Same idea likely in `llm/` attention pages.
- **window-cost-stays-a-straight-line** (B): tokens grow, the all-pairs square outruns the row of small squares (4).
- **long-vector-wins-until-cut-to-length** (B): raw vectors in an L2 index match by size, unit vectors by direction (14).

Stills

- 3: attention matrix with the diagonal blocks of windows beside the full square.
- 4 DeiT: teacher, distillation token and class token.

Page faults

- 12: 512x512 at patch 8 is "44x more expensive than 224x224"; section 4 gives 436.7x (4096^2 / 196^2).
- 12, patch size: "784 tokens — 16x more expensive attention", then "requires 4x more computation and memory"; the Short line says "four times the token count and attention compute".
- 14: "FAISS IVF-PQ index", then "FAISS IVFFlat"; IVFFlat does not compress, so "compressed by IVF-PQ to 5GB" does not fit. float32 IVFFlat would hold about 15 GB.
- 10, Pitfall 3: 80% with templates; 4 gives 76.2% for the largest CLIP named there. needs source.
- 12: without positional embeddings "ViT performs ~15% worse". needs source.
- 7: DALL-E 3 with a "CLIP ViT image encoder", Tesla with a "Swin Transformer backbone", Face ID with ViT variants. needs source.

## continual_learning/continual_learning.md

Clips

- **new-task-drags-the-weights-off** (A)
  - Heading: 2, 6.3.
  - Idea: training on task B walks the shared weights out of task A's good region; EWC makes the weights A needed stiff, so the walk bends.
  - Rests on: "Forgetting happens when that pull moves weights the old tasks depended on."
  - Steps: 1 two-weight plane, A's low valley, dot inside 2 B's valley elsewhere 3 plain steps: dot walks to B 4 A's accuracy bar falls 5 rewind, a stiff spring on the weight A needs 6 dot moves along the free weight 7 both bars stay up.
  - Numbers: made up; say so.
  - Diagram: none, new.
- **mask-hides-the-old-against-new-choice** (A)
  - Heading: 6.2, 10 Pitfall 1.
  - Idea: with the task id the model picks between two classes; without it the newest classes win every time.
  - Rests on: "The mask removes the hardest part of Class-IL, choosing between old and new classes"
  - Steps: 1 ten logit bars, an image of an old digit 2 the newest pair's bars are tallest 3 mask: grey out all but the true pair 4 right answer, 96% 5 lift the mask 6 newest bar wins, 31%.
  - Numbers: Pitfall 1 (illustrative).
  - Diagram: none, new.
- **new-class-rows-grow-taller** (A)
  - Heading: 6.9, Pitfall 5.
  - Idea: many new examples against few old ones make the new classes' weights long, so they win; rescaling them to the old mean evens the race.
  - Rests on: "The weight vectors of new classes grow larger, and the model predicts new classes too often."
  - Steps: 1 bars of weight length, old classes level 2 new classes arrive with many examples, few old in the buffer 3 new bars grow 4 predictions pile on new: 58% where 20% is fair 5 shrink new bars to the old mean 6 pile evens out.
  - Numbers: Pitfall 5.
  - Diagram: none, new.
  - Same idea: class imbalance in `imbalanced_data_and_leakage_traps/`.
- **fifo-drops-old-reservoir-keeps-all** (A)
  - Heading: 6.6, 10 Pitfall 3, 14.
  - Idea: a last-N buffer loses every class that stops arriving; a random-slot buffer keeps a thinning sample of all of them.
  - Rests on: "A reservoir (or a class-balanced) buffer keeps a sample of the whole history."
  - Steps: 1 a stream of coloured items by period 2 two buffers of 8 slots 3 FIFO slides, the first colour is gone 4 reservoir: a new item takes a random slot with chance 8 / seen 5 chance falls as the stream grows 6 all colours remain.
  - Numbers: made up small; rule from 6.6.
  - Diagram: none, new.
- **conflicting-part-is-cut-from-the-step** (B): the new gradient leans against the memory gradient and that part is removed (5, 6.8; the ASCII shows the result).
- **opposite-gradients-cancel-before-squaring** (B): +3 and -3 average to 0, their squares average 9 (Pitfall 2).
- **diagonal-sinks-while-old-tasks-hold** (B): loss of plasticity, each new task learned a bit worse (6.10).

Stills

- 4.1: split MNIST, the three scenarios as three output layers.

Page faults

- 14: the gate "blocks a model whose BWT is below -3 points", and the chosen row (DER++ with weight aligning) has BWT -4.
- 14: FIFO of 8,000 images, 40 classes of about 300 (12,000) a month: the old classes are all gone in month one, not "by month four".
- 14: "weight aligning removes almost for free" reads a change from 21% to 10% across rows that also switch ER to DER++.
- 6.3: the shape check "skips a classifier layer that grew new output units"; it drops the penalty on the old rows too, not only the new ones.

## convolutional_neural_networks/convolutional_neural_networks.md

Clips

- **one-filter-slides-and-skips-the-edge** (A)
  - Heading: 3, output size.
  - Idea: one small set of weights stops at each place and writes one number; stride and padding set how many stops fit, and a part jump is dropped.
  - Rests on: "leftover pixels at the far edge are silently discarded."
  - Steps: 1 7x7 grid, 3x3 window 2 it stops, nine products sum to one output cell 3 slides on, same nine weights 4 stride 2 on an 8-wide row: last column never touched 5 add padding 6 window reaches it, output grows by one.
  - Numbers: made up small; 3(c) gives 112 to 55, then 56.
  - Diagram: none, the page has no picture of convolution.
- **receptive-field-widens-layer-by-layer** (A, B on `image_segmentation`)
  - Heading: 3, 5, 6.
  - Idea: each layer reaches kernel minus one further, counted in steps that every earlier stride made bigger.
  - Rests on: "Every layer widens the window by its kernel minus one — but scaled by how much the image has already been shrunk underneath it."
  - Steps: 1 one output cell 2 trace back one 3x3: 3 pixels 3 two layers: 5 4 put a stride 2 below 5 the same layer now adds twice as much 6 run the eight layers: 7 to 83.
  - Numbers: table in 6.
  - Diagram: adds to the xychart in 5.
- **gradient-takes-the-shortcut** (A)
  - Heading: 3, 5, 12.
  - Idea: through plain layers the signal going back is multiplied smaller at each one; the added path carries it past them whole.
  - Rests on: "the gradient can flow through the addition node without passing through any nonlinearity."
  - Steps: 1 a tower of blocks 2 a signal starts at the top 3 shrinks at each block 4 almost nothing at the bottom 5 add the skip lane 6 full signal arrives 7 a block with F(x)=0 passes input on.
  - Numbers: made up factor; say so.
  - Diagram: adds to the residual block flowchart.
  - Same idea: `training_deep_networks/`, `neural_network_fundamentals/`.
- uses **batch-of-one-breaks-the-norm** (`image_segmentation`), at 10 War story 3.
- **filter-split-into-space-then-channels** (B): one 3D filter becomes a flat pass per channel plus a 1x1 mix, and the multiply count falls 8.7 times (4, 5).
- **taps-spread-to-see-further** (B): dilation 2 covers 5x5 with 9 weights (12).
- **old-domain-statistics-misread-new-inputs** (B): frozen BatchNorm on infrared input (10 War story 4).

Stills

- 3: max and average pooling on one 4x4 block with numbers.
- 4: standard filter cube beside depthwise plus pointwise.

Page faults

- 3: "3x3 conv, P=0, S=1: output shrinks by 2 each side". By the formula it loses 2 in all, 1 each side.
- 14: pos_weight 249 makes a missed pcb_crack "249x more costly in the loss than a false negative for the majority \"ok\" class". 249 is against pcb_crack's own negatives; "ok" at 82% gets 0.18/0.82 = 0.22.
- 3: 161 GB is "larger than any single GPU". needs source (192 GB cards exist).

## data_pipelines_and_processing/data_pipelines_and_processing.md

Clips

- uses **join-looks-only-backward** (this list), at 10 Pitfall 2 and 12, point-in-time.
- **one-hot-key-holds-the-whole-stage** (A)
  - Heading: 6, skew and shuffle cost.
  - Idea: a shuffle sends every row of one key to one task, so the stage waits for it; a random salt spreads the key, then a second pass adds the parts.
  - Rests on: "A shuffle stage is only as fast as its single fattest partition, and the partition key alone decides how fat that is."
  - Steps: 1 rows coloured by key in input parts 2 they fly to reducers by key 3 one reducer takes 80% 4 task bars: all done but one 5 add a salt, the colour splits into shades 6 bars level 7 second small pass adds the shades.
  - Numbers: 6: 2.67 h, 75 s if even, 3.2 min with 50 salts.
  - Diagram: adds to the narrow and wide flowchart.
  - Same idea: **one-key-fills-one-shard** (`hld/database_sharding`) is storage, this is one job stage.
- **small-table-travels-big-table-stays** (B): shuffle join moves both sides, broadcast copies 10 MB to 20 nodes (6, 12).
- uses **watermark-closes-window** (`hld/stream_processing`), at 12, late data.
- uses **second-run-changes-nothing-or-appends-again** (`devops`), at 3 and 12, idempotency.
- **clock-zones-move-the-day** (B): a local-time and a UTC count of "days since" differ near midnight (10 Pitfall 1).

Stills

- 6: the four sizing numbers on one time line: arrival 5.93 MB/s against 34 MB/s.

Page faults

- 6: a 26 hour job on a daily schedule falls behind "one day per day". It falls behind 2 hours a day.
- 14, code: `session_count_30d` counts gaps over 30 minutes, which is one less than the number of sessions.
- 6, skew: the 400 GB hot partition assumes every row is shuffled; the code shown uses count and sum, which Spark adds up on the map side first. needs source.
- 14: the first schema example says a default read loses the new column, the last says old rows read as NaN. needs source.

## distributed_training/distributed_training.md

Clips

- **chunks-go-round-the-ring-twice** (A)
  - Heading: 6, Ring AllReduce.
  - Idea: each GPU passes one slice to its neighbour; one lap adds the slices, a second hands the sums out, so no GPU ever sends the whole gradient.
  - Rests on: "Chop the gradient into N pieces, pass the pieces around the circle twice — once to add them up, once to hand the finished sums back"
  - Steps: 1 four GPUs in a ring, each with four coloured slices 2 all send one slice at once 3 it adds into the neighbour's 4 after three hops each owns one full sum 5 second lap copies sums 6 all four match 7 compare: one master link takes everything.
  - Numbers: 3 GB on 8 GPUs sends 5.25 GB each; draw 4.
  - Diagram: none, new.
  - Same idea: `llm/` and `cuda/` collective pages.
- **one-layer-is-gathered-used-and-freed** (A)
  - Heading: 4 FSDP2, 5.
  - Idea: each GPU keeps a quarter of every layer; just before a layer runs all four quarters are collected, then dropped again.
  - Rests on: "Before a layer runs, AllGather transiently materializes its full weights, which are freed right after"
  - Steps: 1 three layers cut in four across four GPUs 2 layer 1 lights, quarters fly in 3 memory bar rises 4 compute 5 copies vanish, bar falls 6 layer 2 7 backward: gradient quarters are summed back to owners.
  - Numbers: 112 GB to 1.75 GB a GPU at 64 (5).
  - Diagram: adds to the FSDP2 flowchart.
- **stages-wait-while-the-pipe-fills** (A)
  - Heading: 4, 5, 12.
  - Idea: a stage cannot start until the one before hands over, so there are gaps at both ends; more micro-batches shrink their share, and 1F1B lets backward start early.
  - Rests on: "the horizontal offset is the fill/drain \"bubble\" where a stage sits idle waiting for its first micro-batch"
  - Steps: 1 four stage lanes 2 first block crosses alone 3 the lanes below wait 4 backward runs the other way 5 count the gaps 6 eight blocks: gaps are a smaller part 7 1F1B order, fewer activations held.
  - Numbers: 4 stages, 4 and 8 micro-batches.
  - Diagram: replaces the ASCII figure, which is wrong (see faults).
- **bucket-leaves-while-backward-still-runs** (A)
  - Heading: 5, scaling.
  - Idea: gradients of the last layers are sent while the first layers are still computed, so most of the network time is hidden.
  - Rests on: "so DDP fires an AllReduce per full 25 MB bucket while the backward pass continues."
  - Steps: 1 compute bar, then a 21 ms send bar: 82.6% 2 cut the gradient into buckets 3 each bucket leaves as it fills 4 send bars slide under compute 5 5 ms left over: 95% 6 slower link between nodes: more sticks out, 84%.
  - Numbers: 5.
  - Diagram: none, new.
- **each-zero-stage-shards-one-more** (B): 112 GB falls to 38.5, 26.25, 14 as optimizer, gradients, weights are cut (5).
- **layer-traffic-stays-inside-the-node** (B): HSDP keeps per-layer moves on NVLink, one sum a step crosses nodes (4).
- **one-dead-rank-stops-all** (B): the others wait in the next collective; with torchft the live replica groups go on (4, 12).
- uses **slowest-shard-decides** (`hld/database_sharding`), at 12 stragglers.

Stills

- 4: 2D DeviceMesh for HSDP, replicate by shard.
- 6: LR warmup ramp with the global batch.

Page faults

- 2: GPT-3 on one A100 "would take 8,000 years". 3.14e23 / (312e12 x 0.4) is about 80 years. 1,024 GPUs at 45% gives 25 days, not 34.
- 5: the "1F1B schedule" figure runs all F then all B (the GPipe order), and stage 0 does B4 before stage 3 has done F4.
- 4: 8-way tensor parallel gives "~1x" throughput. TP splits each matmul over the 8 GPUs, so one sample runs much faster.
- 9: "NVLink (600 Gbps)"; 4 and 12 say 600 GB/s.
- 3: 312 TFLOP/s is "BF16 with sparsity"; 7 and 14 call 312 the dense peak.
- 14: "50-60% MFU is strong; below 35%" against 3 and 12: well tuned is 38-45%.
- 14: a 1B model at 25 MB buckets makes "40" AllReduce calls; in BF16 it is 2 GB, about 80. The bucket formula also divides by num_gpus.
- 12: "multiply the learning rate by N (keeping the number of steps constant)". Steps per epoch fall by N, as section 3 shows.
- 12: activation memory O(sqrt(layers)) "roughly a 33-40% reduction"; sqrt scaling cuts far more.
- 8 table: DDP memory per GPU "Full model x N".
- 4: "280 x 8-way TP x 35-way PP" reads as 280-way data parallel; 280 looks like the node count. needs source.

## ensemble_methods/ensemble_methods.md

Clips

- **shared-mistakes-survive-the-vote** (A)
  - Heading: 3, 6.
  - Idea: averaging cancels only the errors each model makes alone; the part they share stays, so the curve stops falling.
  - Rests on: "`B` only decides how quickly you arrive at a floor that `ρ` already fixed."
  - Steps: 1 dots as each model's guesses around a target 2 errors split into an own part and a shared part 3 add models: own parts cancel 4 the average stops at the shared offset 5 curve bar falls then flattens at 0.2 6 lower the sharing: floor drops.
  - Numbers: rho 0.2: 1.0, 0.36, 0.28, 0.208; floor 0.2.
  - Diagram: adds to the xychart in 6.
- **each-tree-closes-a-tenth-of-the-gap** (A)
  - Heading: 5, boosting.
  - Idea: every new tree is fitted to what is still wrong and adds only a small share of its answer.
  - Rests on: "every new tree is allowed to nudge that total only a little bit toward whatever is still wrong."
  - Steps: 1 number line, truth 10, guess 6 2 gap drawn 3 a tree learns the gap 4 takes a tenth 5 new, smaller gap 6 hops shorten 7 a tree that fits noise at rate 0.5 jumps far.
  - Numbers: 6.4, 6.76, 7.08, 7.38, 7.64.
  - Diagram: adds to the boosting flowchart.
  - Same idea: `gradient_boosting.md`, make one clip.
- **held-out-fold-fills-the-score-column** (A)
  - Heading: 5 stacking, 10 Pitfall 2.
  - Idea: each row's score comes from a model that did not train on it; a model scoring its own rows looks far better than it is.
  - Rests on: "every training row is scored only by base models that never saw it"
  - Steps: 1 rows in five folds, an empty score column 2 train on four, score the fifth 3 rotate until full 4 the second learner reads the column 5 wrong way: train on all, score all 6 scores near perfect 7 live data: they are not.
  - Numbers: 5 folds; 0.95 against 0.86 (12).
  - Diagram: replaces the K-fold flowchart.
  - Same idea: `stacking_and_blending.md`, make one clip.
- **draw-with-return-leaves-a-third-out** (B): bootstrap picks, never-picked rows score that tree (12). Make it on `random_forests.md`.
- **many-weak-votes-outvote-the-errors** (B): 1, 25, 101 voters at 0.55, 0.50, 0.45 (3).

Stills

- 3: bias squared, variance and noise as stacked bars for tree, bagged trees, stump, boosted stumps.

Page faults

- 5 caption: bootstrap models "are near-independent"; 6 says two trees on overlapping samples "make many of the same mistakes".
- 14: the diagram ends in "Calibrated p(fraud)", but the code has no calibration step and uses balanced class weights.
- 14: base learners are "trained on different feature views"; `build_stack` gives all three the same X.
- 12, shrinkage: "let early stopping find the right depth". Early stopping picks the number of rounds.

## ensemble_methods/gradient_boosting.md

Clips

- **next-stump-picks-a-new-cut** (A)
  - Heading: 5, "Walk two rounds".
  - Idea: each round the leftovers change, so the next stump cuts somewhere else and solved rows stop mattering.
  - Rests on: "it is solving a different problem, because its target column changed."
  - Steps: 1 six dots and a flat line at 30 2 leftover bars -20 -20 0 0 20 20 3 a cut slides, stops after x=2 4 line steps to 10 and 40 5 bars shrink 6 cut slides again, stops after x=4 7 rows 5 and 6 reach zero.
  - Numbers: squared error 1600, 400, 100 (5).
  - Diagram: adds to the residual flowchart.
- uses **each-tree-closes-a-tenth-of-the-gap** (`ensemble_methods.md`), at 3 and the shrinkage table.
- **missed-row-takes-half-the-weight** (B): AdaBoost weights 0.2 each become 0.5 and 0.125; a wrong label keeps growing (4.6, 10).
- **same-patient-on-both-sides** (B): admissions of one patient move between folds, then are tied together (14).

Stills

- 8: residual against pseudo-residual for squared error, Huber, MAE as three curves.

Page faults

- 5 "REGULARISATION DIAGRAM": left end is labelled "Variance" and "Bias" is right, but the left values (max_depth=2, η=0.01) are the high-bias end.
- 10 Pitfall 3 "Target Leakage": a feature that is stale in production is training-serving skew, not target leakage.
- 8 table: Random Forest missing values "No"; newer scikit-learn forests accept NaN. needs source.

## ensemble_methods/random_forests.md

Clips

- **draw-with-return-leaves-a-third-out** (A)
  - Heading: 3 Bootstrap, 5 OOB.
  - Idea: drawing N times with return picks some rows twice and misses others, and the missed rows test that tree.
  - Rests on: "Draw N tickets out of a hat of N, putting each one back after you read it"
  - Steps: 1 ten numbered tickets 2 draw one, copy it, put it back 3 ten draws, some repeat 4 never drawn tickets stay lit 5 tree trains on the copies 6 the lit rows score it 7 next tree, other rows light.
  - Numbers: 10 rows, 34.9% out; limit 36.8% (table in 3).
  - Diagram: replaces the ASCII "Bootstrap Sampling and OOB".
- **hide-the-strong-column-and-trees-differ** (A)
  - Heading: 3 Feature Subsampling, 5.
  - Idea: if every node sees all columns all trees start the same way; offering a random few makes them differ.
  - Rests on: "At every node, hide all but `m` of the columns, so the one dominant feature cannot be chosen everywhere by every tree."
  - Steps: 1 three trees, one gold column 2 all roots pick gold, trees identical 3 reset 4 each node gets 6 random columns of 40 5 gold shows up at only some roots 6 trees take different shapes.
  - Numbers: p=40, m=6, 15% at the root.
  - Diagram: adds to the per-node flowchart.
- uses **shared-mistakes-survive-the-vote** (`ensemble_methods.md`), at 3 Variance.
- uses **few-cuts-isolate-the-outlier** (anomaly_detection), at Isolation Forest.
- **shuffle-one-column-watch-the-score** (B): permutation importance on held-out rows (6, 12).
- **many-valued-id-wins-empty-splits** (B): more thresholds, more credit in MDI, no value on new data (5, 10).

Stills

- none; diagrams cover the rest.

Page faults

- 8 table, 12: scikit-learn forests "do NOT handle missing values", "NaN inputs raise an error". Version 1.4 added NaN support. needs source.
- 12: "RandomForestImputer" reads as a library class; scikit-learn has none. needs source.
- 14 and 7: fewer features cut latency 8.5ms to 1.2ms (8ms to 2ms). Forest scoring cost follows trees and depth, not feature count. needs source.
- 12 Extra Trees: "maximum regularisation (smallest trees)"; random thresholds tend to grow larger trees. needs source.

## ensemble_methods/stacking_and_blending.md

Clips

- uses **held-out-fold-fills-the-score-column** (`ensemble_methods.md`), at 3, 5 and Pitfall 1.
- uses **shared-mistakes-survive-the-vote** (`ensemble_methods.md`), at 3 Diversity.
- **leaked-column-takes-the-vote** (B): weight bars go from XGB 0.266 to 1.216 when its column is memorised, and the honest two shrink (10).
- **clone-model-fixes-no-row** (B): averaging with a near copy leaves the bad rows bad, a different model cancels them (3).

Stills

- none; the page has its diagrams and tables.

Page faults

- 4.3: "level-2 adds 0.5-2% AUC over level-1 stacking; level-3 adds 0.1-0.5%". The 5 caption and 12 say 0.1-0.5% and under 0.1%.
- 13: practice 5 "do not reuse fold-specific models", practice 6 "average across all K fold models". 12 and Pitfall 6 disagree the same way.
- 6 "Optimising Blend Weights": SLSQP on AUC. AUC is a step function of the weights, so the numeric gradient is 0 and the start weights come back. needs source.
- 12: C=0.01 "shrinks all weights toward equal". L2 shrinks them toward zero.
- 12 calibration: Random Forest probabilities "too extreme near 0 and 1"; `random_forests.md` says they are pulled to the middle.
- 10 Pitfall 1: "XGBoost's OOF predictions on training data were essentially memorised". Out-of-fold predictions cannot be; these are in-sample.

## ensemble_methods/xgboost_lightgbm.md

Clips

- **good-split-pulls-the-signs-apart** (A)
  - Heading: 3, Second-Order Taylor Expansion.
  - Idea: a node whose gradients cancel scores zero, and a cut that sorts plus from minus creates score on both sides.
  - Rests on: "**Gain measures un-mixing, not size.**"
  - Steps: 1 eight rows as up and down arrows in one box 2 they cancel, score 0 3 a cut slides across 4 three up arrows go left 5 child scores rise 1.29 and 1.00 6 a bad cut mixes both sides, scores stay near 0 7 a toll of 2 rejects the good cut.
  - Numbers: G = -1.5 and +1.5, H = 0.75 and 1.25, gain 1.14.
  - Diagram: adds to 3.
- **level-fills-a-row-leaf-chases-gain** (A)
  - Heading: 3 and 5, growth.
  - Idea: with the same number of splits one tree grows a full row and the other digs down one branch.
  - Rests on: "leaf-wise spends it on the one leaf that will pay back the most."
  - Steps: 1 two roots 2 both split 3 left splits both children 4 right splits only the best leaf 5 again, deeper 6 count leaves: equal, shapes differ 7 small data: a leaf holds two rows.
  - Numbers: the row counts in the 5 diagram; made-up gains .95, .82, .74 as there.
  - Diagram: replaces the 5 two-tree flowchart.
- **keep-the-wrong-rows-upweight-the-rest** (A)
  - Heading: 3, GOSS.
  - Idea: keep the rows still badly wrong, sample a few of the others, and weight each survivor for the rows it stands for.
  - Rests on: "then shout the survivors' votes louder so the tally still comes out right."
  - Steps: 1 rows as bars by gradient size 2 sort 3 keep top 20% 4 pick 10% of all from the rest 5 others fade, total weight shrinks 6 survivors grow 8 times 7 total is back.
  - Numbers: 100,000 rows: 20,000 + 10,000, 8x.
  - Diagram: none, new.
- **sparse-columns-pack-into-one** (B): three exclusive columns become one with offset values (3, EFB).
- **sibling-histogram-is-parent-minus-child** (B): build one child only (5).
- **missing-rows-try-both-sides** (B): each split picks the side with more gain (10, 12).

Stills

- 3: λ against leaf weight and gain as two curves.

Page faults

- 3 GOSS block: "Randomly sample b% from remaining". Below it: "`b` is a fraction of the **whole** dataset".
- 3 EFB: bundle shown as B=1, A=2, C=3, B=4, A=5, C=6 (row numbers), but the text says A holds 1-2, B 3-4, C 5-6.
- 5 caption: "symmetric 8-leaf tree"; the diagram has 4 leaves.
- 5 split diagram and 12: gain formula lacks the 1/2 of section 3.
- 8: 20 rounds at η=0.05 "accumulate that same 0.8571", while the next lines say g and h change each round, so w* shrinks.
- 12: "int16 per bin vs float32 in XGBoost"; XGBoost hist bins too. needs source.
- 14: `scale_pos_weight` 9 in a CTR model, with no recalibration step before the output is used as a probability.

## experiment_tracking_and_versioning/experiment_tracking_and_versioning.md

Clips

- **random-draws-try-more-values-than-a-grid** (A)
  - Heading: 4 HPO strategies, 12.
  - Idea: when one knob matters, nine grid points try it at three values and nine random points at nine.
  - Rests on: "beats grid search in high-dimensional spaces because most hyperparameters do not matter and the ones that do differ per dataset"
  - Steps: 1 square: useful knob across, idle knob up 2 3x3 grid appears 3 drop points to the bottom axis: 3 marks 4 nine random points 5 drop them: 9 marks 6 a score hill over the axis, random lands nearer the top.
  - Numbers: 9 trials; hill made up.
  - Diagram: none, new.
  - Same idea: `model_evaluation_and_selection/automl_and_nas.md`.
- **pruner-cuts-the-slow-trials-short** (A)
  - Heading: 5 sweep loop, 10 Pitfall 4.
  - Idea: trials worse than the median at epoch 5 stop there, so the budget saved is the epochs never run.
  - Rests on: "a pruner does not remove trials from the budget, it truncates them"
  - Steps: 1 loss curves grow, one lane each 2 warmup line at epoch 5 3 median mark drawn 4 worse curves stop 5 others run to 50 6 epoch blocks: filled against empty.
  - Numbers: 200 x 50 = 10,000; 60% pruned gives 4,600.
  - Diagram: adds to the sweep flowchart.
- **same-path-holds-new-rows** (B): the logged path is unchanged while the rows behind it change; a digest differs (3, 10).
- **alias-moves-back-to-roll-back** (B): `@champion` jumps to the older version, no files move (5).
- **last-run-overwrites-the-best-model** (B): fifty runs write one path (10).

Stills

- none; five diagrams.

Page faults

- 4: 7 hyperparameters, "a 4-value grid on the same axes would already have cost 256 runs". 4^7 = 16,384; 256 is 4^4.
- 8 table: Comet has "No built-in" search and "No" data versioning. Comet has an Optimizer and Artifacts. needs source.
- 6 W&B code: adds `best_model.pt` to the artifact but never writes it.

## fairness_and_responsible_ai/fairness_and_responsible_ai.md

Clips

- **base-rate-forces-false-alarms-apart** (A)
  - Heading: 5.4, 6.2.
  - Idea: hold precision and catch rate equal, then change how many real positives a group has, and its false alarm rate must move.
  - Rests on: "then a score that means the same thing for both groups must make mistakes at different rates for both groups"
  - Steps: 1 two grids of 100 people 2 group A 52 real positives, B 35 3 catch 72 in 100 of each 4 add false alarms until 65% of flags are right 5 count alarms over the negatives 6 42% against 21% 7 equalise the alarms: precision breaks.
  - Numbers: 6.2.
  - Diagram: replaces the 5.4 ASCII block.
- **one-cutoff-gives-two-catch-rates** (A)
  - Heading: 6.7, 10.
  - Idea: one cut through two score shapes catches different shares of the real positives; a cut per group evens them, and needs the group at every decision.
  - Rests on: "`ThresholdOptimizer` takes an already-trained (possibly unfair) model and picks per-group decision thresholds that satisfy a target constraint exactly, at the cost of needing the protected attribute at every decision."
  - Steps: 1 two score hills of qualified people 2 one line at 0.5 3 shaded catch 81% and 61% 4 line splits in two 5 B's slides left until 81 6 a group tag appears on each applicant.
  - Numbers: 81% and 61% (10, 12); hill shapes made up.
  - Diagram: none, new.
- uses **proxy-brings-the-attribute-back** (`case_studies/cross_cutting`), at 4.5 and 6.8.
- **same-four-counts-three-denominators** (B): row, row, column, total light up in one matrix (4.1).

Stills

- uses the two-group impossibility grid (cross_cutting).

Page faults

- 6.8 fix code: `ThresholdOptimizer` wraps the already fitted `model` (`prefit=True`) but fits and predicts with `zip_code_target_enc` dropped. The model expects that column.
- 6.9 flip test: `flipped[child] = x_row[child]` changes nothing, so features the attribute causes are never updated, against its own docstring.
- 10: mutual information "roughly 0.4 nats". With ZIP signals N(0.65, 0.08) and N(0.30, 0.08) the groups barely overlap, so it is near 0.64.
- 12: Apple Card shows a proxy at work "on a model that never saw a gender field". 7 says the regulator found no fair-lending violation; the proxy cause is not shown. needs source.

## feature_engineering/feature_engineering.md

Clips

- **row-reads-its-own-label-back** (A)
  - Heading: 6, target encoding leak.
  - Idea: a category mean built from all rows carries each row's own answer back to it; built from the other folds it cannot.
  - Rests on: "this number was computed FROM this row's own label"
  - Steps: 1 rows with employer and label 2 average per employer flows back into a new column 3 a lone employer's column equals its label 4 reset, split into folds 5 average from the other folds only 6 the lone employer falls back to the overall rate.
  - Numbers: ACME 0.667 against 0.500; ZORP 1.0 against 0.5.
  - Diagram: replaces the 5 out-of-fold flowchart.
  - Same idea: `imbalanced_data_and_leakage_traps/`.
- **one-typo-squashes-the-ruler** (B): an added 500 packs five values into 8% of the min-max line; median and IQR leave them spread (6).
- **small-category-leans-on-the-average** (B): the trust weight slides from 0.09 to 0.998 as rows arrive (6).
- **space-empties-into-the-shell** (B): the share of points near a face grows 0.2 to 0.99 with dimensions (6).
- **midnight-wraps-next-to-eleven** (B): hours bend from a line into a circle (12).

Stills

- 6 binning: one number line with both sets of cuts over the ten ages.

Page faults

- 6 scalers: z-score is "Crushed too, but less". Both maps are linear, so the five values fill the same share, about 8%, of the span up to 500.
- 6 code: the `build_pipeline` docstring promises target encoding for high cardinality; the code uses `OrdinalEncoder`.
- 10 Pitfall 1: AUC 0.84 to 0.79 "entirely explained" by scaler leakage with 100,000 test rows. Far too large for mean and std. needs source.
- 14 Pitfall 2: LightGBM "treats inf as missing" and "sends inf to left child arbitrarily". needs source.

## generative_models/generative_models.md

Clips

- **kl-pulls-codes-into-one-cloud** (A)
  - Heading: 3, ELBO.
  - Idea: without the KL term codes sit in far islands and a random draw lands in a gap; with it they overlap into one cloud, and too much of it wipes them out.
  - Rests on: "without it you have an ordinary autoencoder whose codes are scattered points, so drawing z ~ N(0, I) at generation time lands in empty space and decodes to noise."
  - Steps: 1 images become dots in a plane, scattered 2 random draw hits a gap, noise out 3 KL pulls blobs to the centre 4 blobs overlap 5 draw now hits a blob 6 raise beta: all blobs become the same circle 7 outputs identical.
  - Numbers: beta 0.2, 1, 4; positions made up.
  - Diagram: none, new beside the VAE flowchart.
- **generator-hops-from-mode-to-mode** (A)
  - Heading: 3, mode collapse; 10.
  - Idea: nothing rewards variety, so the generator piles onto one peak, the critic learns that spot, and the pile jumps to the next.
  - Rests on: "D eventually learns \"that exact image is fake\", G hops to another single mode"
  - Steps: 1 eight data clusters on a ring 2 generator dots spread 3 all slide to one 4 critic shades that spot 5 dots jump to another 6 and again 7 with a working critic they cover all eight.
  - Numbers: made-up positions.
  - Diagram: adds to the GAN flowchart.
- **noise-buries-the-pixel-on-a-schedule** (A)
  - Heading: 6, forward process.
  - Idea: each step is one mix of the clean image and noise, and the schedule alone moves the weight from one to the other.
  - Rests on: "a noised image is just a weighted blend of the clean image and one noise draw, and the schedule alone decides the mixing ratio."
  - Steps: 1 small picture and a noise square 2 two weight bars 3 t=50 picture clear 4 t=400 faint 5 t=900 gone 6 linear curve drops early, cosine later.
  - Numbers: weights .985/.170, .442/.897, .017/1.000.
  - Diagram: replaces the alpha_bar xychart.
- **many-small-steps-walk-noise-into-data** (A)
  - Heading: 5 and 6, reverse process; 8.
  - Idea: from pure noise the network removes a little each step; a straighter path lets a sampler take far fewer, longer steps.
  - Rests on: "rectified flow / flow matching, which learns a straight-line path between noise and data instead of a curved one"
  - Steps: 1 noise dots, data shape faint 2 one dot's curved path in many short hops 3 big hops on the curve miss 4 path straightens 5 four hops land 6 all dots together.
  - Numbers: 1000, 50, 4 steps (4); paths made up.
  - Diagram: replaces the forward/reverse chain.
- **guidance-stretches-past-the-prompt** (A)
  - Heading: 5 U-Net caption, 6 CFG.
  - Idea: two noise guesses, with and without the prompt; the step goes along their difference, scaled beyond the prompted one.
  - Rests on: "Extrapolate in the direction of the condition."
  - Steps: 1 point x 2 arrow without prompt 3 arrow with prompt 4 difference arrow 5 scale 1 lands on the prompted tip 6 scale 7.5 goes far past 7 a distilled model already stretched, stretched again, flies off.
  - Numbers: 7.5 (6, war story 5).
  - Diagram: none, new.
- **randomness-steps-off-the-gradient-path** (B): eps moves to a side input so the gradient reaches mu and sigma (3).
- **coarse-map-first-then-finer** (B): VAR predicts 1x1, 2x2 up to 16x16 maps (4).
- **student-learns-two-teacher-steps-as-one** (B): step count halves again and again (4).
- **average-of-two-sharp-answers-is-blur** (B): pixel MSE (12).

Stills

- none needed beyond the clips.

Page faults

- 6 reparameterization walk: dL/dz = +0.40 is read as "the loss wanting z larger". Gradient descent would make z smaller.
- 3: non-saturating loss shown by loss values -0.0513 and 2.9957 as "almost no slope" and "steep". Those are values; the slopes are 1.05 and 20.
- 6 CFG code calls `sample_one_step_with_eps`, which the scheduler does not define.
- 14: 400 images an hour; 5,000 per class for two classes is 25 hours, not 12.5. At 1.8 s an image on 4 GPUs the rate is 8,000 an hour, so 400 fits the 36 s DDPM figure.
- 14: "20% sample = 200 images per class" of 5,000; 20% is 1,000.
- 14: pitfall 1 says FID falls to 24 with cosine; the results table says 26.4.

## gpu_and_hardware_optimization/gpu_and_hardware_optimization.md

Clips

- **one-weight-read-serves-the-whole-batch** (A)
  - Heading: 6, minimum runtime; 5 roofline.
  - Idea: decoding streams all the weights for very little math; more sequences reuse the same read and climb the sloped roof.
  - Rests on: "batching (amortize one weight read across many sequences) or speculative decoding"
  - Steps: 1 weights in memory, a narrow pipe, idle compute units 2 14 GB stream for one token 3 units flash briefly, wait 4 two, eight, many tokens share the stream 5 dot climbs the slope 6 ridge at 156, now compute is the limit.
  - Numbers: 14 GB, 2 TB/s, 7 ms, 312 TFLOP/s, ridge 156 (6).
  - Diagram: adds to the roofline xychart.
  - Same idea: llm inference pages.
- **recompute-a-segment-instead-of-keeping-it** (A)
  - Heading: 5, gradient checkpointing.
  - Idea: forward keeps only a few layer outputs; backward rebuilds one stretch at a time, uses it and drops it, so the peak stays low and time grows.
  - Rests on: "keeps only ~sqrt(L) checkpoints and recomputes the rest during the backward pass"
  - Steps: 1 row of layers, memory bar 2 keep all: bar full, overflow 3 reset, keep every third 4 backward reaches a gap 5 rerun that stretch 6 use, free 7 next stretch 8 bar stayed low, clock longer.
  - Numbers: 9 layers drawn; about 33% more compute (5).
  - Diagram: replaces the standard-vs-checkpoint flowchart.
  - Same idea: distributed_training; llm training pages.
- **fused-ops-make-one-trip** (B): three round trips to memory become one (5).
- **gpu-waits-while-the-loader-decodes** (B): prefetch overlaps load with compute (10, 14).
- **attention-is-tiled-never-stored** (B): the N x N matrix never reaches HBM (7).

Stills

- 6 precision: two stacked bars, FP32 112 GB and BF16 98 GB, split into weights, gradients, Adam.

Page faults

- 14: "bf16 mixed precision ---> halve optimizer-state memory", and the Q and Pitfall 3 say the same. 6 says Adam m and v are "unchanged (FP32)". 8 table "2x vs FP32" also clashes with 6's 12.5%.
- 6: SMs "were busy, running unfused elementwise kernels" and nvidia-smi shows high use. 14: "GPUs idle 40% of the time waiting on the CPU data pipeline".
- 14: removing 40% idle alone gives 1.67x, the whole 1.66x claimed for five fixes. doubt.
- 2: an op "above the line" of the roofline is compute-bound. Nothing can sit above the roof; the test is left or right of the ridge.
- 3 and 8: sqrt(L) checkpoints but "~33-40% memory reduction"; 14 Q says 30% memory at 25% compute against 33% elsewhere.
- 12 MFU: "6 × param_count × tokens_per_step × n_layers_approximation"; 6 has no layer term.
- 9 "Do NOT increase num_workers beyond 8 on a single machine"; 12 "4 workers per GPU (so ... 32 workers for 8-GPU)".

## graph_neural_networks/graph_neural_networks.md

Clips

- **each-layer-hears-one-hop-further** (A)
  - Heading: 3, message passing walk.
  - Idea: a node reaches its neighbour's neighbours only by relaying, one hop per layer.
  - Rests on: "Node 1 has no edge to node 2 or node 3. But node 0's layer-1 vector already\n  contained them"
  - Steps: 1 five-node graph, each node its own colour 2 colours travel along edges 3 node 0 holds 1, 2, 3 4 round two 5 node 1 gets 2 and 3 through 0 6 node 4 gets 0 through 3.
  - Numbers: graph and h_1 [0.71, 2.00] then [1.03, 1.79] (3).
  - Diagram: replaces the MSG/AGGREGATE flowchart.
- **repeated-averaging-turns-every-arrow-one-way** (A)
  - Heading: 8, oversmoothing.
  - Idea: each layer squeezes node vectors toward one direction; only length, set by degree, is left.
  - Rests on: "every node ends up pointing in the *same direction* and differs only in length."
  - Steps: 1 five arrows fanned out 2 layer 1, fan closes by half 3 layer 2 4 layers 4 to 8, arrows overlap 5 lengths stay different 6 they match the degree bars.
  - Numbers: distance 2.98, 1.30, 0.73, 0.45; lengths 1, .71, .86, .99, .69 (8).
  - Diagram: none, new.
- **plain-sum-blows-up-the-hub** (B): unscaled sums grow 3.3x a layer to 38,000 (4).
- **mean-forgets-how-many-neighbours** (B): sum gives 4 and 3, mean gives 2 and 2 (4, GIN).
- **sample-a-fixed-handful** (B): cost stays 276 nodes while the graph grows (4).
- **test-label-leaks-along-an-edge** (B): a random split lets messages cross into training (10).

Stills

- 8 heterophily: two small graphs, neighbours same colour against mixed, with the homophily ratio.

Page faults

- 12: oversmoothing gives "the dominant eigenvector of the graph's normalized Laplacian". It is the normalized adjacency (8).
- 12: "all node embeddings to converge to the same vector"; 8: "the embeddings do not literally become one point".
- 14: fanout [25,10,5] "max 1250 sampled neighbours" and "1.28M nodes". 25 + 250 + 1250 = 1525 per seed, 1.56M per batch.
- 14: "Model size ... 2.4 GB" for a 3-layer 256-wide GraphSAGE. Weights would be a few MB. doubt.
- 9 "<100K nodes: full-batch"; 13 "never full-batch" above 100K; 11 "single A100 handles graphs up to ~5M nodes full-batch".
- 14: fanout [25, 10] "2-hop" beside "3 layers".

## imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md

Clips

- **synthetic-point-lands-in-enemy-ground** (A)
  - Heading: 6.1, SMOTE.
  - Idea: new rare rows sit on lines between rare neighbours; when a neighbour is across the other class, the new rows land inside it.
  - Rests on: "the\nline runs straight through them and manufactures labelled-positive rows in a\nregion that is empirically negative."
  - Steps: 1 few red dots in a blue field 2 pick one, link its neighbours 3 slide to 0.37 along a line 4 new dot 5 repeat, cluster thickens 6 one neighbour sits past a blue pocket 7 new red dots inside the blue.
  - Numbers: lambda 0.37 and the three coordinates (6.1); positions made up.
  - Diagram: adds to the SMOTE arithmetic block.
- **test-row-leaves-a-child-in-training** (A)
  - Heading: 10, Pitfall 3.
  - Idea: oversampling before the split blends rows that later go to test into rows that stay in training.
  - Rests on: "synthetic minority points had been interpolated using\nneighbors that ended up in the \"held-out\" test set."
  - Steps: 1 rare rows 2 synthetic rows drawn between pairs, links shown 3 split line falls 4 links cross it 5 score high 6 rewind: split first 7 blend inside training only 8 score drops.
  - Numbers: PR-AUC 0.88 offline, 0.31 live.
  - Diagram: none, new.
- **balancing-slides-every-probability-up** (A)
  - Heading: 6.6.
  - Idea: balancing the training set moves the whole score curve by one constant; subtracting it puts the real rates back.
  - Rests on: "Resampling taught the model a base rate that does not exist"
  - Steps: 1 100 rare among 9,900 2 S-curve on true rates 3 copy rare rows to 1:1 4 curve slides left 5 a row reads 0.50, true 0.01 6 class weights give the same slide 7 subtract 4.6, curve returns 8 threshold bar moves, curve does not.
  - Numbers: log 99 = 4.5951; 0.50 to 0.0100 (6.6).
  - Diagram: adds to 6.6.
- **false-alarms-crush-precision-barely-move-roc** (A)
  - Heading: 6.5.
  - Idea: the same new false alarms are a sliver of 9,900 negatives and most of the alert queue.
  - Rests on: "Same 300 rows. ROC barely notices them because it divides by 9,900;\nprecision is crushed because it divides by 400."
  - Steps: 1 huge grey pile, 100 red 2 bar drops, 30 red and 40 grey flagged 3 two dots on ROC and PR axes 4 bar drops, 60 and 340 5 ROC dot barely moves right 6 PR dot falls 7 two more points, curves close.
  - Numbers: the four-row table; 0.898 and 0.247 (6.5).
  - Diagram: none, new.
  - Same idea: `anomaly_detection/`, model evaluation.
- uses **alert-bar-moves-precision-recall** (anomaly_detection), at section 5 confusion matrix and 6.4.
- uses **easy-pixels-go-dim** (computer_vision), at 6.3 focal loss; it flips 8.7:1 to 1:5.7.
- uses **row-reads-its-own-label-back** (feature_engineering), at 6.8.
- uses **same-patient-on-both-sides** (name from an earlier ml page), at 6.9.
- uses **leaked-column-takes-the-vote** (name from an earlier ml page), at 10 Pitfall 2.
- **embargo-cuts-a-gap-before-the-test-window** (B): rows next to the cut are dropped (14).

Stills

- none; 5 and 6 already draw the rest.

Page faults

- 14: the embargo answer says a window at the cutoff "still absorbs a sliver of\nvalidation-period activity". `velocity_1h` and `velocity_24h` look back, so a training row cannot see later rows. Label delay would be the reason.

## information_retrieval_and_search/information_retrieval_and_search.md

Clips

- **swap-is-pushed-by-what-it-gains** (A)
  - Heading: 4.5 and 6, LambdaRank.
  - Idea: each wrong pair pushes two documents apart, as hard as the metric would gain from swapping them.
  - Rests on: "LambdaRank reweights that same gradient by the change in NDCG that swapping the pair would cause."
  - Steps: 1 four ranked cards A C B D, scores 2 C above B is wrong 3 ghost swap, NDCG bar rises .92 to 1.0 4 arrows push B up, C down 5 put the same pair at ranks 1 and 2 6 bar gain larger, arrows thick 7 cards reorder.
  - Numbers: 0.0803 x 0.5498 = 0.0441; thicker case 0.37 x 0.69.
  - Diagram: adds to the RankNet/LambdaRank flowchart.
- **same-list-four-scores-move-apart** (B): reorder five results, P@5 stays while MRR and NDCG move (6).
- uses **big-hops-then-small-hops** (database/vector_databases), at 4.2 and 12 HNSW.
- uses **nearest-point-in-the-next-cell** (database), at 6 IVF.
- uses **rough-list-then-exact-order** (database/design_vector_search_platform), at 5 reranking.

Stills

- 6 BM25: score against term count for k1 0, 1.2, 5 with the ceiling line; a second panel for b over length. database.md has the same k1 curve.

Page faults

- 6: moving the rel=3 document from rank 3 to 1 makes "`NDCG@5` jumps to `1.000`". [3,0,2,0,1] gives 8.89/9.39 = 0.946; a swap with rank 1 is also below 1.
- 10 Pitfall 3: ef_search 20 gives recall "0.65"; the 5 chart shows 82 at 10 and 93 at 50. doubt, corpora may differ.
- 14: sparse and dense run side by side in the diagram, but total 46 ms adds both (12 + 18). In parallel it is 34. Adding stage times also does not give a p99.
- 8 table: IVF memory is "Lowest of the ANN options", IVF-PQ "Very low (compressed vectors)".

## information_theory/information_theory.md

Clips

- **forward-kl-spreads-reverse-kl-picks-one** (A)
  - Heading: 3 and 5, KL direction.
  - Idea: one bell fitted to two peaks spreads over both under one direction and sits on one under the other, because of which side does the weighting.
  - Rests on: "Forward KL(p||q) is large wherever p has mass but q does not, so it forces q to spread\nacross every mode"
  - Steps: 1 two-peak bars p, one bell q 2 red cost where p is and q is not 3 q widens, covers both, fills the valley 4 reset 5 red cost where q is and p is not 6 q shrinks onto one peak 7 show both.
  - Numbers: the chart shapes, rescaled to sum to 1.
  - Diagram: replaces the two xycharts.
  - Same idea: `generative_models/`, variational inference.
- **pure-noise-looks-like-drift** (A)
  - Heading: 14, Pitfall 2.
  - Idea: two samples of the same source differ by a large KL when the window is small, so a fixed threshold fires on nothing.
  - Rests on: "at `n = 20` the *expected* KL from pure sampling noise is\n`1.256`"
  - Steps: 1 reference bars 2 threshold 0.05 on a gauge 3 draw 20 samples from it, ragged bars, gauge slams 4 100 samples 5 1,000 6 5,000, bars match, gauge quiet.
  - Numbers: mean KL 1.256, 0.408, 0.052, 0.010; fires 100, 100, 62, 0%.
  - Diagram: none, new beside the table.
  - Same idea: drift monitoring pages.
- **rare-outcome-big-surprise-small-share** (B): coin bias slides, surprise times frequency gives the entropy (3).
- **split-drains-the-confusion** (B): 1.0 bit falls to 0.469 in each child; a useless split drains none (4).

Stills

- 3 entropy: curve of H against p for one coin, marked at 0.5 and 0.9.

Page faults

- 5 KL charts: "true p" sums to 0.96, the forward fit to 1.36, the reverse fit to 0.74. None is a distribution.

## interpretability_and_explainability/interpretability_and_explainability.md

Clips

- **pay-each-feature-as-it-walks-in** (A)
  - Heading: 6, Shapley values.
  - Idea: what a feature adds depends on who came before, so average its pay over every order.
  - Rests on: "Line the features up in every possible order, pay each one exactly what it added to the prediction when it walked in the door"
  - Steps: 1 bar at 0.20, goal 0.80 2 I, D, A walk in, bar climbs in slices 3 reorder to D, A, I, slices change size 4 run all six 5 stack each colour 6 divide by six 7 three slices fill 0.60 exactly.
  - Numbers: the eight coalition values; 0.367, 0.167, 0.067.
  - Diagram: none, new beside the table.
  - Same idea: `case_studies/cross_cutting/responsible_ai`.
- **twin-column-covers-the-shuffled-one** (A)
  - Heading: 6 and 10, permutation importance.
  - Idea: shuffle one of two copies and the model leans on the other, so both score near zero though the pair matters.
  - Rests on: "shuffling A alone barely hurts the model because B still carries the signal"
  - Steps: 1 score bar, columns A and B twins 2 shuffle A, score holds 3 restore, shuffle B, holds 4 both marked useless 5 drop both, score collapses 6 group them, shuffle together, big drop.
  - Numbers: made up.
  - Diagram: none, new.
- **wider-circle-draws-another-line** (A)
  - Heading: 6, LIME.
  - Idea: the width of the weighting circle picks which points count, and the fitted local line turns with it.
  - Rests on: "the surrogate is now fit to a completely different cloud of points"
  - Steps: 1 curved boundary, one instance 2 sampled points 3 narrow weights, far dots fade 4 line fitted 5 widen, dots light up 6 line tilts, feature ranking swaps.
  - Numbers: sigma 0.75 and 2.598; weight at D 2: 0.0008 against 0.553. Points made up.
  - Diagram: none, new.
- uses **shuffle-one-column-watch-the-score** (name from an earlier ml page), at 6 permutation importance.
- **maps-weighted-by-gradient-make-the-heatmap** (B): last-layer maps scaled and summed, negatives cut (5, Grad-CAM).
- **black-baseline-blinds-black-pixels** (B): IG gives a dark tumor no credit (10).
- **grid-makes-impossible-people** (B): a partial dependence sweep builds age 20 with 40 years employed (6).

Stills

- 6 PDP and ICE: crossing ICE lines that average to a flat PDP.

Page faults

- 6: income is worth 0.30 first and 0.45 last, explained as debt and age having "\"used up\" part of the shared signal in the first case". It adds less when first, before anything is used up; the features reinforce each other.
- 14 code comment: shap flag "is slated to raise in shap 0.48"; 11 lists shap 0.54.1. needs source for what 0.48 did.

## jax_and_xla/jax_and_xla.md

Clips

- **python-runs-once-then-the-tape-replays** (A)
  - Heading: 2 and 10, tracing.
  - Idea: the Python runs one time with blank placeholders to write an op list; later calls run the list only, so prints and counters stop.
  - Rests on: "Inside `jit` both ran only on the tracing call, so the list held one tracer and the counter read 1 forever."
  - Steps: 1 function lines and a counter 2 blank boxes walk the lines 3 ops drop onto a tape, counter 1 4 real values run the tape 5 again, again 6 counter still 1.
  - Numbers: none needed.
  - Diagram: adds to the cache-key flowchart.
- **new-length-means-new-compile** (A)
  - Heading: 5 sequence diagram; 10 Pitfall 1.
  - Idea: each new batch shape builds a new program and stalls; padding to a few buckets makes later batches reuse them.
  - Rests on: "A shape is part of the compiled program, so each new length is a new program."
  - Steps: 1 cache shelf empty 2 length 317 arrives, long compile 3 402, another 4 shelf fills, clock crawls 5 rewind, pad to 512 6 batches hit one box 7 five boxes in all.
  - Numbers: 214 compiles cut to 5 (14).
  - Diagram: replaces the sequence diagram.
- **thrown-away-branch-poisons-the-gradient** (A)
  - Heading: 6 and 10 Pitfall 5, jnp.where.
  - Idea: both branches are computed; going back, zero times the bad branch's infinity gives NaN that spreads.
  - Rests on: "the unused `log(0)` branch still produced `-inf` and its zero cotangent turned into NaN."
  - Steps: 1 input 0 splits to both branches 2 log gives -inf 3 select keeps 0.0 4 value looks fine 5 gradient runs back 6 0 x inf = NaN 7 NaN reaches the weights 8 double where blocks it.
  - Numbers: p = 0.
  - Diagram: none, new.
  - Same idea: `pytorch_deep_dive/`, torch.where.
- uses **fused-ops-make-one-trip** (gpu_and_hardware_optimization), at 5 HBM chart.
- uses **recompute-a-segment-instead-of-keeping-it** (gpu_and_hardware_optimization), at 6 remat.
- **scan-compiles-the-block-once** (B): 24 unrolled copies against one looped body (14).
- **mesh-cuts-the-array-two-ways** (B): rows split over data, columns over model (5).
- **compiler-gathers-what-you-did-not-ask** (B): an auto layout pulls the whole activation to every device (10, Pitfall 6).

Stills

- none; the ASCII mesh and the charts carry the rest.

Page faults

- none found.

## linear_algebra_and_calculus/linear_algebra_and_calculus.md

Clips

- **two-arrows-refuse-to-turn** (A)
  - Heading: 4, eigendecomposition.
  - Idea: a matrix turns almost every arrow; two only grow.
  - Rests on: "Almost every direction gets rotated when you apply a matrix. A handful of special directions do not"
  - Steps: 1 ring of arrows 2 apply the matrix slowly 3 most swing 4 (1,1) stretches 5x in place 5 (1,-2) stretches 2x 6 apply again, others lean toward (1,1).
  - Numbers: A = [[4,1],[2,3]], eigenvalues 5 and 2.
  - Diagram: none, new.
- **circle-rotates-stretches-rotates** (A)
  - Heading: 4, SVD.
  - Idea: any matrix is a turn, a stretch on the axes, and another turn; dropping the small stretch flattens the ellipse to a line.
  - Rests on: "Whatever a matrix does to space, it can always be broken into exactly three steps"
  - Steps: 1 unit circle with two marked axes 2 turn by V^T 3 stretch 6.71 and 2.24 4 turn by U 5 matches A 6 shrink the small stretch to 0 7 90% of the energy left.
  - Numbers: A = [[3,0],[4,5]]; 45 of 50.
  - Diagram: adds to the SVD flowchart.
- **blame-multiplies-back-through-the-net** (A)
  - Heading: 6, chain rule walk.
  - Idea: values go forward and are kept; the gradient walks back, multiplying one local factor at each edge; a closed gate makes it zero.
  - Rests on: "Had `z1` been negative, that factor would be `0`, and\n`dL/dw1 = 0.9 * 2.0 * 0 * 3.0 = 0`"
  - Steps: 1 chain x to L 2 forward fills 1.7, 1.7, 2.9, 0.405 3 0.9 starts back 4 times 2.0 5 times 1 6 times 3.0 = 5.4 7 weights move, loss 0.129 8 rerun with gate shut, zero.
  - Numbers: all in the walk.
  - Diagram: replaces the backward flowchart.
  - Same idea: `neural_network_fundamentals/`, `training_deep_networks/`.
- **many-factors-vanish-or-blow-up** (B): 0.5 and 1.5 multiplied fifty times (6).
- **uncentred-axis-points-at-the-mean** (B): first component aims at the cloud, then recentre and it lies along it (10).
- **step-downhill-on-a-stretched-bowl** (B): the gradient step on x^2 + 3y^2, 7.00 to 3.04 (6).

Stills

- 3 dot product: shadow of a on b, 24/5 = 4.8, 16 degrees.

Page faults

- 14: 280M x 512 float32 is called "143 GB"; the table and the PCA answer say 573 GB, which is right.
- 14: HNSW with M=32 over 280M vectors has a "22 GB" index. int8 vectors alone are 18 GB and bottom-level links at 4 bytes are about 72 GB.
- 14: "PC1 variance = 12.4, PC64 variance = 0.02 -> 620x"; the interview answer says "12.4x more variance than the 64th".
- 14: "10M products/day" embedded, but "1.5M product additions and deletions since last week".
- 10 Pitfall 4: `b += lr * dL_db` with a (batch, out) right side "updating b to shape `(batch, out_features)`". NumPy refuses to grow an in-place target; it raises at once.
- 10 Pitfall 1: the shape assert passes in the only case where the wrong axis runs silently (square W); `W += lr * grad` also climbs the loss.
- 5 scree chart: ten bars already sum to 85.5%, the text says about 50 components give 85%. doubt, chart may be generic.

## meta_learning_and_few_shot/meta_learning_and_few_shot.md

Clips

- **new-class-gets-a-centre-and-the-query-picks** (A)
  - Heading: 4.1 and 5, prototypes.
  - Idea: a new class is just the mean of its few examples; one example gives a jumpy centre, five give a steady one, and no weights change.
  - Rests on: "Going from 1 shot to 5 shots does not change what is being estimated"
  - Steps: 1 embedding plane, trained and frozen 2 one dot per new class 3 query picks nearest, wrong 4 four more dots each 5 centres move in 6 query picks right.
  - Numbers: about 49% to 68% at 5 way; positions made up.
  - Diagram: replaces the ASCII episode picture.
- **adapt-a-copy-then-move-the-start** (A)
  - Heading: 4.2 and 6, MAML.
  - Idea: each task adapts a throwaway copy; its query score moves only the shared starting point, so later copies need fewer steps.
  - Rests on: "You never keep the adapted weights; you only keep what they taught you about where to start."
  - Steps: 1 one start dot, three task targets 2 copies walk five steps to their support 3 score on query 4 arrows return to the start 5 copies vanish 6 start moves 7 rounds: start settles where all are near 8 Reptile: just step toward the copy.
  - Numbers: scalar toy, theta 1.0 to 1.192, meta-gradient -1.46 against -1.62.
  - Diagram: replaces the MAML flowchart.
- **held-out-class-was-already-learned** (B): a pretrained backbone turns 63% into 91% (5, 10).
- **one-class-batch-subtracts-itself** (B): train-mode batch norm on five photos pushes each prototype to one point (14).
- **prototype-cached-under-the-episode-number** (B): label 0 returns the last episode's class (6, 10).

Stills

- none.

Page faults

- 10 Pitfall 1: "Sixteen of the 20" miniImageNet test classes are in ImageNet-1k. miniImageNet is drawn from ImageNet, so all 20 are; 5 says "20 of those SAME 1000 classes".

## ml_interview_patterns/ml_interview_formats_and_rounds.md

Clips

- none of strength A: the page is advice and schedules, its flows are already drawn.
- **tied-scores-change-auc-with-row-order** (B): shuffle equal scores and a count-below AUC moves; counting a tie as half holds still (14).

Stills

- none.

Page faults

- none found.

## ml_interview_patterns/ml_interview_patterns.md

Clips

- uses **alert-bar-moves-precision-recall** (anomaly_detection), at 5 threshold chart.
- **threshold-slides-to-the-cost-ratio** (B): the cut moves from 0.5 to 0.0099 when a miss costs 100 reviews (6.1).
- **mass-moves-between-bins-and-psi-adds-up** (B): five equal bars tilt, terms stack to 0.135 (6.1).
- **half-the-lift-four-times-the-traffic** (B): the sample bar for 10, 5, 2.5% lift (6.1).

Stills

- none; the page draws its flows and curves.

Page faults

- 5 quadrant chart: GBT at [0.55, 0.80] sits in "Ideal - rare"; the caption calls it "the pragmatic middle".

## ml_system_design/ab_testing_for_ml.md

Clips

- **subtract-what-you-knew-before-the-test** (A)
  - Heading: 5 and 6, CUPED.
  - Idea: taking out the part of each user's number that last week predicts shrinks the spread, not the gap between arms, so the arms pull apart sooner.
  - Rests on: "CUPED subtracts the part of each user's metric that a pre-experiment covariate already explains, shrinking variance without shifting the expected value."
  - Steps: 1 two wide overlapping arm clouds 2 plot each user against last week 3 a slope appears 4 slide each dot by the slope 5 cloud narrows 6 arm means stay 7 sample bar halves.
  - Numbers: rho 0.7, variance -49%, 30 days to 15; dots made up.
  - Diagram: replaces the CUPED flow.
- uses **two-rankers-one-list** (information_retrieval or recommender list), at 5 interleaving.
- uses **peeking-finds-a-false-win** (experiment page), at 5 sequential and 14: 7 looks give 16.6%.
- uses **treated-invites-lift-the-control-arm** (graph case study), at 10 SUTVA.
- uses **half-the-lift-four-times-the-traffic** (B, ml_interview_patterns), at 5 sample size.
- **twenty-looks-one-lucky-win** (B): false positive chance climbs 5% to 64% as metrics are added (8).
- **uneven-split-voids-the-lift** (B): a crash drops users from one arm before the lift is read (10).

Stills

- none.

Page faults

- none found.

## ml_system_design/classical_ml_vs_llm.md

Clips

- uses **rare-miss-decides-the-p99** (database), at 14: 15% of tickets wait on the LLM, p50 stays 10 ms, p99 is 1,150 ms.
- **unsure-ticket-ships-first-corrects-later** (B): a low-confidence ticket is queued at once and the LLM fixes the label off the path (5, 14).
- **discounts-slide-the-crossover-right** (B): batch then cache lower the LLM line and the crossing moves from 1M to 5.9M a month (8).

Stills

- 6 and 8: two cost lines against calls per day, flat-plus-fixed (classical) and steep (LLM). Crossings: 54,800/day at $0.002; 344,400/day cheap tier; 34,400/day capable tier.

Page faults

- 14 cost table: hybrid year 1 "~$55,550". Page parts give 40,000 build + 12,850 = 52,850; 2,700 is not explained.

## ml_system_design/design_framework.md

Clips

- uses **position-steals-the-click** (recommender case study), at 6 step 2 and 10.
- uses **join-looks-only-backward** (feature case study), at 6 step 3.
- **ranker-groups-cut-the-wrong-rows** (B): unsorted impressions make group sizes slice across requests, with no error (14).

Stills

- none.

Page faults

- 14: "P99 < 100ms total, P50 < 35ms" and "Total: ~40ms P50, ~80ms P99". P50 40 ms misses the 35 ms budget.
- 5 and 14 give one design two sets of numbers: "total ~70ms P99" vs "~80ms P99"; "baseline 0.52" vs "0.48"; "recall@500 over 0.85" vs "> 0.90".

## ml_system_design/feature_store_design.md

Clips

- uses **join-looks-only-backward** (feature case study), at 5 point-in-time join: 47 kept, 49 is from the future.
- **long-expiry-serves-a-dead-job-quietly** (A)
  - Heading: 6 freshness budget, and 10 TTL pitfall.
  - Idea: when the hourly job dies, a 2 h expiry turns into misses and an alarm; a 24 h expiry keeps serving the old value and nothing shows.
  - Rests on: "A 24x factor does not make the system more available — it converts a loud failure into a silent one."
  - Steps: 1 hourly ticks refresh a key 2 job dies 3 two lanes, TTL 2 h and 24 h 4 value ages in both 5 short lane expires, alarm 6 long lane still answers 7 predictions use a day-old number.
  - Numbers: 2x against 24x, up to 23 more silent hours; values made up.
  - Diagram: adds to 6; sits beside the materialize flow.
  - Same idea: any cache TTL page (hld or database), check there first.

Stills

- none.

Page faults

- 6 rule "TTL >= 2 x update_interval" vs 6 and 14 "card fraud_rate ... TTL set 25 h" on a daily update, "(~1x)". One missed run then expires the key after 1 h.
- 5 write path: "Streaming aggregates land in Redis within ~60s. The TTL is set to twice the update interval" with "TTL 2h". Doubt: 2 h is twice the 1 h window, not twice the update interval.

## ml_system_design/latency_and_throughput_optimization.md

Clips

- uses **slowest-shard-decides** (database or hld list), at 5 fan-out tail: 100 calls make 63% of requests slow.
- uses **batch-leaves-when-full-or-late** (serving case study), at 5 dynamic batching.
- uses **rare-miss-decides-the-p99** (database), at 14 caching: mean drops to 12.6 ms, P99 stays 18 ms.
- **same-rent-fewer-predictions** (B): at a tenth of the load the GPU's cost per prediction goes from cheaper to 3.1x dearer (6).

Stills

- none.

Page faults

- 5 cascade: "effective cost of 0.8·$0.001 + 0.2·$0.01 = $0.0028/req". Escalated requests also ran tier 1 (the latency sum counts it: 47 ms). Cost is 0.001 + 0.2·0.01 = $0.003, 70% cheaper, not 72%.
- 8 cache table: "a hit whenever the next request lands inside the window: hit_rate = 1 - exp(-T/m)". That holds only if each hit restarts the TTL. With TTL set on write, hit rate is T/(T+m): 30 min gives 75%, not 95%. needs source for which the design means.

## ml_system_design/ml_system_design.md

Clips

- uses **join-looks-only-backward** (feature case study), at 3 and 13 point-in-time.
- uses **position-steals-the-click** (recommender case study), at 14 pitfall 2.
- **two-code-paths-one-feature** (B): the same event goes through SQL and Python and comes out as two values (5 skew diagram, 10).
- **model-age-saws-up-until-the-swap** (B): staleness climbs to 24 h or 1 h, and labels arrive an hour late under both (14).

Stills

- none.

Page faults

- none found.

## ml_system_design/training_pipeline_design.md

Clips

- **same-test-rows-cancel-the-shared-noise** (A)
  - Heading: 6 gate, and 14 BROKEN to FIX.
  - Idea: scored on different rows, two models' AUCs wobble too much to tell 0.003 apart; scored on the same rows they rise and fall together and the gap holds steady.
  - Rests on: "Pairing removes the variance that the two models share (the same hard and easy rows), which is most of it, so a real 0.003 gain becomes detectable and a fake one stops passing."
  - Steps: 1 two test sets, two AUC dots 2 resample: dots jump, order flips 3 one shared test set 4 resample: dots move together 5 plot the gap 6 wide gap band shrinks 7 gap stays above zero.
  - Numbers: 0.798 and 0.802, floor 0.003; spread made up.
  - Diagram: new at 14.
  - Same idea: A/B pages' variance cut; model_evaluation paired tests, one clip can serve both.
- uses **shadow-before-promote** (B, fairness or experiment page), at 5 progressive deployment.
- uses **join-looks-only-backward**, at 14 step 2.
- **scaler-sees-the-test-rows** (B): mean and scale are computed before the split, so test values reach training (10).
- **thirty-hours-only-six-of-them-training** (B): wait 18 h, run 6, deploy 6 (10); the ASCII timeline shows most of it.

Stills

- none.

Page faults

- 14 step 4: "AUC must exceed 0.802 (current production: 0.798)". 6 walk for the same pipeline: "gate 1 absolute AUC 0.802 >= 0.780 pass". Floor differs, and 0.802 does not exceed 0.802.

## mlflow_deep_dive/mlflow_deep_dive.md

Clips

- uses **alias-moves-back-to-roll-back** (experiment tracking page), at 5 alias sequence.
- **alias-moves-pods-keep-the-old-version** (B): running pods serve v7 until restarted while new pods load v8 (5).
- **unsigned-model-takes-swapped-columns** (B): a reordered dict swaps age and amount, no error; a signature puts them back (6, pitfall 2).
- **gc-deletes-bytes-under-a-live-alias** (B): a soft-deleted run still backs champion, gc erases its files (6).

Stills

- none.

Page faults

- 10 pitfall 1 says "assert client.list_artifacts(run_id) is one line and would have caught it". 6 and pitfall 7 say that in MLflow 3 the run holds no model artifact and the call "returned an empty list for every new run". The assert no longer tells a missing model from a logged one.

## mlops_and_ci_cd/mlops_and_ci_cd.md

Clips

- uses **third-bad-reading-aborts-the-canary** (devops list) or any canary clip, at 5 rollout state machine.
- uses **alias-moves-back-to-roll-back** (experiment tracking page), at 10 war story 3.
- uses **shadow-before-promote**, at 4 shadow mode.
- **renamed-column-turns-a-feature-empty** (B): the producer renames a column, NaN flows to serving for 3 days; a contract fails the producer's PR instead (4, 10).
- **rollback-reads-the-overwritten-value** (B): promotion rewrites PREV_MODEL_VERSION, so rollback points at the bad model (10).

Stills

- 4 data contracts: flow producer CI, table, consumer ingest, model; contract gate in the producer's CI (blocks the merge), Great Expectations after ingest (reports bad data already in).

Page faults

- none found.

## model_compression_and_efficiency/model_compression_and_efficiency.md

Clips

- **one-outlier-coarsens-every-step** (A)
  - Heading: 6 quantization arithmetic.
  - Idea: the 256 levels stretch to cover the widest value, so one outlier pushes all the other weights onto a coarse grid.
  - Rests on: "Every other weight in the tensor is now quantized 6.8x more coarsely,"
  - Steps: 1 weights on a number line, -0.62 to 1.14 2 256 ticks laid over it 3 each dot snaps to a tick 4 one weight moves to 11.4 5 ticks spread 6 dots jump far to snap 7 per-channel: outlier gets its own line.
  - Numbers: scale 0.006902 to 0.047137, zero point -38.
  - Diagram: adds to 6; beside the PTQ flow.
- **temperature-lifts-the-losing-classes** (A)
  - Heading: 6 temperature.
  - Idea: raising T melts the winner's bar so the order of the losers becomes visible, and too high flattens that order away.
  - Rests on: "`T` trades *visibility* of the dark knowledge against its *sharpness*."
  - Steps: 1 four bars at T=1, one tall 2 T rises 3 losers grow 4 T=4: dog, cat, horse, truck readable 5 student copies this shape 6 T keeps rising 7 bars level out.
  - Numbers: logits 8, 2, 1, 0.5; 0.996 to 0.645; cat to truck 4.48x to 1.45x to 1.
  - Diagram: adds to 6.
  - Same idea: any sampling temperature page in llm.
- **night-images-fall-off-the-calibrated-range** (B): ranges fixed on daytime samples clip night activations (10).
- **low-rank-strips-pass-break-even** (B): two strips grow with r until they outsize the matrix at 512 (4).
- **deleted-zeros-still-need-an-address** (B): 80% sparse stores values plus as many indices, 2.5x not 5x (6).
- **cut-filter-shrinks-two-layers** (B): removing a channel also removes the next layer's input slice (5 pruning).

Stills

- none.

Page faults

- none found.

## model_evaluation_and_selection/automl_and_nas.md

Clips

- uses **pruner-cuts-the-slow-trials-short** (experiment tracking page), at 5.3 successive halving; the rungs can carry 81 epoch-units each.
- **worker-promotes-without-waiting-for-the-rung** (A)
  - Heading: 6.3 ASHA.
  - Idea: synchronous halving leaves workers idle until the slowest trial ends; ASHA moves a good trial up as soon as it can.
  - Rests on: "ASHA differs from synchronous SHA in one decisive way: it never blocks."
  - Steps: 1 four workers, nine trials 2 one trial runs long 3 sync lane: three workers sit idle 4 async lane: top finisher climbs a rung 5 free workers start new trials 6 async finishes first.
  - Numbers: eta 3, rungs 1, 3, 9 epochs; times made up.
  - Diagram: adds to 6.3.
- **free-skip-takes-the-weight-early** (B): parameter-free skips win the softmax before convolutions warm up, so discretising yields a shallow net (6.5, pitfall 2).
- **supernet-paths-share-one-set-of-weights** (B): every candidate is a path through one net, so training one moves the others' scores (4.4, pitfall 3).

Stills

- none.

Page faults

- 14 objective: lambda = 0.002 per ms, "(0.2 accuracy points per 10 ms over)". 10 ms x 0.002 = 0.020, which is 2 accuracy points.

## model_evaluation_and_selection/model_evaluation_and_selection.md

Clips

- **refit-on-new-samples-and-the-curves-wobble** (A)
  - Heading: 5 bias-variance.
  - Idea: bias is how far the average fit sits from the truth, variance is how much fits differ when the training rows change.
  - Rests on: "how wrong your model's *shape* is, how much your answer *wobbles* depending on which data you trained it on, and how much noise was in the data to begin with"
  - Steps: 1 true curve and noisy dots 2 draw samples, fit a straight line each: lines agree, all miss 3 fit a deep model each: curves thrash 4 average each bundle 5 gap = bias, spread = variance 6 mark both on the U curve.
  - Numbers: complexity 1, 5, 10 with totals 0.90, 0.43, 0.91; fits made up.
  - Diagram: adds to the U curve.
  - Same idea: supervised_learning pages; one clip serves all.
- uses **false-alarms-crush-precision-barely-move-roc**, at 5 ROC and PR.
- uses **alert-bar-moves-precision-recall**, at 5 threshold chart.
- uses **bins-bend-back-to-the-line**, at 5 reliability diagram.
- uses **random-draws-try-more-values-than-a-grid**, at 4 tuning.
- uses **held-out-fold-fills-the-score-column** (ensemble stacking) only if it reads as plain k-fold; the ASCII rotation is enough.
- **inner-loop-tunes-outer-fold-judges** (B): the outer fold stays covered while the inner loop searches (5 nested CV).
- **best-of-twenty-on-test-flatters-itself** (B): the winner of 20 test looks falls on fresh data (10 pitfall 2).

Stills

- none.

Page faults

- 8 table: column "Insensitive to imbalance" marks AUC-PR "Yes". 5 says its baseline is the positive rate ("AUC-PR random baseline = 10 / 1010"), so AUC-PR moves with imbalance.

## model_selection_and_algorithm_choice/model_selection_and_algorithm_choice.md

Clips

- none of strength A: the page is matrices, flows and worked tables that stills cover.
- **correction-graded-on-its-own-rows** (B): isotonic steps hug the hold-out they were fitted on, so the reported error is too good (14).
- uses **bins-bend-back-to-the-line**, at 14 calibration code (order stays, scale moves).

Stills

- none.

Page faults

- 4.2 says the "Overfitting risk" case (complex model, little data) "is exactly the mistake §6.1 demonstrates". 6.1 reports the DNN tying LightGBM (0.992 and 0.989) and says "A synthetic benchmark cannot demonstrate the tabular deep-learning gap".

## model_serving_and_inference/model_serving_and_inference.md

Clips

- **finished-sequence-frees-its-slot-at-once** (A)
  - Heading: 4 batching, and 14 pitfall 1.
  - Idea: a static batch holds every slot until the longest answer ends; continuous batching hands a finished slot to the next request at the next step.
  - Rests on: "Static batching forms a fixed batch and runs all sequences to completion together, so short requests wait for the longest and the GPU pads."
  - Steps: 1 four slots, answers of unequal length 2 short ones end 3 static lane: slots idle, queue grows 4 continuous lane: queued request drops in 5 long one still running 6 count done in each lane.
  - Numbers: lengths made up.
  - Diagram: adds to 4 and 14.
  - Same idea: llm serving pages; one clip serves all.
- uses **batch-leaves-when-full-or-late** (serving case study), at 5 dynamic batching.
- uses **littles-law-shop**, at 6 sizing.
- uses **shadow-before-promote** and any canary clip, at 5 deployment strategies.
- **fixed-cost-spreads-until-the-knee** (B): the 4 ms launch cost divides over more samples, then per-sample time takes over at 32 (6).
- **traffic-arrives-before-the-model-is-loaded** (B): no readiness probe, 15 s of 500s (10).

Stills

- none.

Page faults

- 6 percentiles: "P(all five fast) = 0.99^5 = 0.95099 / So 50ms is the end-to-end p95.1, not the p99." and "roughly 1 request in 20 exceeds 50ms". A hop over 10 ms does not push the sum over 50 (11 + 4 x 2 = 19 ms). 4.9% is the share with some slow hop. The true p99 of a sum of independent hops is at or below the summed p99s in the usual case; needs source for the exact bound.

## monitoring_and_drift_detection/monitoring_and_drift_detection.md

Clips

- **rule-moves-while-inputs-stay-put** (A)
  - Heading: 4 and 5, concept drift.
  - Idea: the input cloud keeps its shape while the true boundary turns, so input tests stay green and only late labels show the errors.
  - Rests on: "Most dangerous type: cannot be detected from input statistics alone"
  - Steps: 1 points and a boundary 2 PSI gauge green 3 the true rule rotates, points keep their places 4 gauge stays green 5 labels arrive late 6 wrong points light up 7 accuracy drops.
  - Numbers: made up.
  - Diagram: adds to the 2x2 flow.
  - Same idea: **inputs-warn-before-labels** (earlier ml page) is the other order.
- **more-rows-turn-a-tiny-shift-into-an-alarm** (A)
  - Heading: 6 statistical against practical significance.
  - Idea: the gap between the two curves stays the same while the pass line shrinks with window size, until a harmless shift pages someone.
  - Rests on: "**PSI and `D` are sample-size invariant; p-values are not.**"
  - Steps: 1 two near-equal curves, gap D 2 threshold bar above D at n=1,000 3 window grows 4 bar falls 5 crosses D near 9,300 6 alarm 7 PSI needle never moves.
  - Numbers: D 0.0199; limit 0.0608 to 0.0019; PSI 0.0024.
  - Diagram: new at 6.
  - Same idea: **pure-noise-looks-like-drift** is the small-window end.
- uses **mass-moves-between-bins-and-psi-adds-up** (B, ml_interview_patterns), at 5 PSI walk.
- uses **small-shift-piles-up** for trend alerts, at 5 four weeks.
- **one-false-page-per-feature-adds-up** (B): 150 tests at 0.05 give a clean run 0.05% of the time (10).
- **vanished-category-blows-up-kl-not-js** (B): one empty bucket sends KL to infinity while the midpoint keeps JS finite (6).

Stills

- 6 KS statistic: two step curves (reference, production) on session seconds with the widest gap marked, D = 0.40 at x = 9.

Page faults

- 5 bands: chart and walk alert at 0.2 ("0.1 watch, 0.2 alert"); the text under them says "0.1 and 0.25 are not statistical constants". Doubt: two alert lines for one scale.

## multi_task_and_multi_objective_learning/multi_task_and_multi_objective_learning.md

Clips

- **conflicting-part-is-cut-from-the-step** (A; named B on an earlier page, make it A here)
  - Heading: 6.7 PCGrad.
  - Idea: added raw, two opposed gradients give task 1 no progress; cut each one's clashing part first and both losses fall.
  - Rests on: "The naive sum scores **exactly zero** against task 1"
  - Steps: 1 two arrows 135 degrees apart 2 raw sum arrow 3 its shadow on g1 is nothing 4 project g1 off g2 5 project g2 off g1 6 add 7 shadows on both are positive.
  - Numbers: g1 (3,-1), g2 (-2,4), sums (1,3) and (3,4), dots 0 and 10, 5 and 10.
  - Diagram: new at 6.7; 6.8 MGDA arrow (1,1) as a last frame.
- **each-gate-mixes-its-own-experts** (B): two tasks weight the same experts differently and drift apart (5.2).
- **tasks-mute-themselves-without-the-fee** (B): drop the log-sigma term and every weight runs to zero (6.5).
- **one-likely-report-sinks-the-better-item** (B): negative exponent multiplies B down by 1,180 (6.9).
- uses **unclicked-is-not-yet-no** for the missing survey label, at 14.

Stills

- 6.7 and 6.8: vector picture of g1, g2, naive sum, PCGrad sum, MGDA direction (the clip covers it if made).

Page faults

- none found.

## natural_language_processing/attention_and_seq2seq.md

Clips

- **each-output-word-reads-its-own-mix** (A)
  - Heading: 1, 3 and 5.
  - Idea: instead of one fixed summary, the decoder re-weights the source words afresh for every word it writes.
  - Rests on: "the decoder at each step dynamically queries the encoder to retrieve a weighted combination"
  - Steps: 1 six source words, one squeezed vector, words lost 2 keep all six states 3 decoder writes "Le", weights light up "The" 4 "chat" lights "cat" 5 rows stack into the heatmap.
  - Numbers: weights 0.83, 0.10, 0.05, 0.02 from the walk.
  - Diagram: replaces the ASCII heatmap and adds to the flow.
  - Same idea: recurrent_neural_networks attention; one clip serves both.
- **second-best-first-word-wins-the-sentence** (A)
  - Heading: 5 beam search.
  - Idea: greedy takes the best first word and is stuck; keeping two half sentences finds the better whole one.
  - Rests on: "Beam search keeps BOTH alive to step 2 and discovers \"Un\" wins: 0.36 vs 0.12 overall."
  - Steps: 1 two first words, 0.6 and 0.4 2 greedy drops "Un" 3 ends at 0.12 4 rewind, keep both 5 expand both 6 0.36 wins.
  - Numbers: 0.6 x 0.2, 0.4 x 0.9.
  - Diagram: adds to the beam tree.
- **one-wrong-word-leads-the-rest-astray** (A)
  - Heading: 3 exposure bias, 10 pitfall 2.
  - Idea: trained on the true previous word, the decoder meets its own mistake at run time and drifts further each step.
  - Rests on: "During inference, it receives its own (potentially wrong) predictions"
  - Steps: 1 training lane: true word fed each step 2 one slip, next input still true 3 free lane: slip fed back 4 next word off 5 error spreads.
  - Numbers: made up.
  - Diagram: new at 3.
- **length-penalty-flips-the-winner** (B): alpha 0 keeps the short beam, 0.6 the long one (6).
- **nucleus-shrinks-when-the-model-is-sure** (B): p = 0.9 keeps five tokens on a flat row and one on a peaked row (6).
- **big-scores-make-softmax-one-hot** (B): variance grows with d_k, dividing by its root holds it at 1 (10).

Stills

- none.

Page faults

- none found.

## natural_language_processing/bert_and_pretrained_models.md

Clips

- uses **temperature-lifts-the-losing-classes**, at 6 knowledge distillation.
- **padding-drags-the-sentence-vector** (B): forget the mask and the mean moves toward pad vectors, cosine 0.84 (6).
- **masked-word-reads-both-sides** (B): the blank is settled by words on its left and right, which a causal mask would hide (2, 3).
- **deeper-layers-move-slower** (B): layer-wise learning rates shrink toward the embeddings (10).

Stills

- none.

Page faults

- none found.

## natural_language_processing/language_modeling.md

Clips

- **shaved-slivers-are-poured-by-variety** (A)
  - Heading: 4.2 and 6.3, Kneser-Ney.
  - Idea: take a fixed sliver off every seen count and hand the pool to words by how many different words they follow, not by how often they occur.
  - Rests on: "Shave a fixed sliver off every count you did observe, add up all the slivers, and hand that pooled mass to the lower-order model"
  - Steps: 1 two count bars after "the" 2 cut 0.75 off each 3 slivers pool in a jar 4 "francisco" and "city" with equal raw counts 5 count their different left neighbours, 1 and 3 6 jar pours 3 times more into "city" 7 unseen words are above zero.
  - Numbers: d 0.75, P_KN(cat|the) 0.125 + 0.107; 1/24 and 3/24.
  - Diagram: adds to the backoff tree.
- **one-unseen-pair-zeroes-the-sentence** (B): one zero factor sends perplexity to infinity (10).
- **add-one-drowns-the-evidence** (B): a word seen 7 times ends only 8 times above a never seen one (6.2).
- **drop-a-word-and-pay-a-flat-fee** (B): stupid backoff shortens the context and multiplies by 0.4 each time (7).

Stills

- none.

Page faults

- none found.

## natural_language_processing/natural_language_processing.md

Clips

- uses **batch-leaves-when-full-or-late**, at 14 dynamic batching.
- **filter-keeps-its-loudest-spot** (B): a width-2 filter slides over words and max pooling keeps one number, wherever the phrase sits (6 TextCNN).

Stills

- none.

Page faults

- 14 batch budget: "p99 latency 45ms under load" against "~80 ms of batch compute". A p99 cannot be below the time of one batch.
- 14: "served in well under 10 ms" (idle server) against "one ticket alone would also cost most of that 80ms". The 80 ms is 1000 / 12.5, a batch interval, not a measured compute time.

## natural_language_processing/nlp_evaluation_and_metrics.md

Clips

- uses **temperature-lifts-the-losing-classes**, at 6 ECE and calibration.
- **one-short-span-is-two-errors** (B): tagging "Jobs" for "Steve Jobs" adds a false alarm and a miss (6 NER F1).
- **repeated-word-is-credited-only-twice** (B): clipping turns five "the" from 1.0 into 0.4 (3).
- **each-token-grabs-its-nearest-meaning** (B): BERTScore row and column maxima, 0.92 where BLEU gives 0 (5).

Stills

- none.

Page faults

- none found.

## natural_language_processing/sequence_labeling_and_crf.md

Clips

- **keep-one-way-into-each-tag-then-walk-back** (A)
  - Heading: 5 Viterbi trellis.
  - Idea: sweep left to right, keep only the best way into each tag, then follow the pointers back from the best end.
  - Rests on: "To find the best way to reach this tag at this position, look at"
  - Steps: 1 empty 3 by 3 trellis 2 fill "Elon" 3 for each tag at "Musk" three arrows arrive, two fade 4 the O to I-PER arrow is forbidden 5 fill "spoke" 6 pick O 7 walk back to B-PER, I-PER, O.
  - Numbers: full table on the page, final -3.0.
  - Diagram: replaces the ASCII trellis.
- **fewer-exits-win-without-looking** (A)
  - Heading: 4.3 label bias.
  - Idea: when each step must share out all its probability, a state with one exit keeps everything whatever the word says, and its path wins.
  - Rests on: "Branch A wins by 0.05 while never having looked at the observation at all."
  - Steps: 1 fork A and B, 0.5 each 2 word arrives, favours b1 3 A passes 1.0 on 4 B splits 0.9 and 0.1 5 A path 0.50 beats 0.45 6 CRF view: one total at the end, B wins.
  - Numbers: from the walk; the CRF frame is made up.
  - Diagram: new at 4.3.
- uses **best-path-beats-best-tags**, at 5 and 10 pitfall 1.
- uses **window-edge-cuts-the-name** (case study), at 14.
- **past-times-future-gives-one-token-its-odds** (B): forward and backward sweeps meet, gamma 0.75, 0.20, 0.05 (6.2).
- **pull-out-the-biggest-before-exponentiating** (B): naive exp gives zero, shifting by the max keeps it (10 pitfall 4).

Stills

- none.

Page faults

- Doubt: 2 "On CoNLL-2003 the CRF layer buys +1-2 F1 over a softmax head" against 14 "on CoNLL it adds ~+0.2 F1 (BERT already learned transitions)". The first may mean an LSTM encoder but does not say so.

## natural_language_processing/syntactic_parsing.md

Clips

- **stack-shifts-and-arcs-until-only-root** (A)
  - Heading: 6 arc-standard.
  - Idea: words move from a queue to a stack, and each arc pops the dependent, so a tree appears in 2n moves.
  - Rests on: "every token is pushed onto the stack exactly once and popped exactly once"
  - Steps: 1 queue "she eats red apples", stack ROOT 2 shift twice 3 left arc, "she" leaves 4 shift "red", "apples" 5 left arc amod 6 right arc obj 7 right arc root; tree stands.
  - Numbers: the 8 step table.
  - Diagram: adds to the state diagram.
- **short-spans-fill-the-chart-first** (A)
  - Heading: 5 CKY chart.
  - Idea: the parser fills one-word cells, then pairs, then longer spans, each cell built from two finished shorter ones.
  - Rests on: "it is filled bottom-up by combining shorter spans"
  - Steps: 1 four words, empty upper triangle 2 width 1 tags 3 "red apples" makes NP 4 "eats" + NP makes VP, two splits tried 5 "she" + VP makes S 6 follow back to the tree.
  - Numbers: 0.4 tree, 10 cells.
  - Diagram: replaces the ASCII chart.
- **one-early-wrong-move-starves-later-arcs** (B): a greedy shift error cannot be undone and a beam keeps the other path (10 pitfall 1).
- **best-head-each-makes-a-loop** (B): per-word argmax gives a cycle, a spanning tree decoder breaks it (10 pitfall 2).

Stills

- 2 and 3 telescope: two trees side by side, the phrase "with the telescope" hung on "saw" (p 0.0028) and on "man" (p 0.0014). The page has only a table.

Page faults

- none found.

## natural_language_processing/text_classification.md

Clips

- uses **alert-bar-moves-precision-recall**, at 5 threshold chart.
- uses **easy-pixels-go-dim** (B, idea of focal loss), at 6.5.
- **one-unseen-word-vetoes-the-class** (B): without smoothing one zero sends the spam score to minus infinity (6.1).
- **softmax-labels-fight-sigmoids-do-not** (B): a second true label gets pushed down when all share one budget (10 pitfall 3).
- **unsure-tickets-climb-to-the-big-model** (B): 85% stop at the linear model, 15% go on (14).

Stills

- none.

Page faults

- 9 "5K+ labeled examples (fewer, and NB may still win - see the learning curve in §5)" and "The dataset is <1K examples (BERT overfits; NB is stronger)", but the §5 chart has BERT above NB at every size (82 against 72 at 100 examples).
- Doubt: 14 linear baseline "macro-F1 0.81"; 6.6 builds a fold "holding the case study's reported" recalls and gets macro-F1 0.785.

## natural_language_processing/text_representation_and_retrieval.md

Clips

- uses **rough-list-then-exact-order** (other section), at 5 and 14: two retrievers, then the cross encoder.
- **each-query-word-grabs-its-best-match** (B): row maxima of the word grid add to 2.24; one clip with **each-token-grabs-its-nearest-meaning** (evaluation page).
- **long-page-is-far-but-points-the-same-way** (B): euclidean picks the wrong document, cosine does not (3).

Stills

- none.

Page faults

- 1 "Late interaction (ColBERT): ... Best quality" against the 4.1 table: ColBERT nDCG@10 0.401, below TAS-B 0.408 and the cross encoder 0.413.

## natural_language_processing/tokenization_deep_dive.md

Clips

- **top-pair-is-glued-and-the-counts-change** (A)
  - Heading: 3 and 5, BPE merge loop.
  - Idea: glue the most frequent neighbour pair, recount, and the new symbol can be part of the next winner.
  - Rests on: "Each merge changes the counts for the next round"
  - Steps: 1 four words as letters with copy counts 2 pair tally, e-s 9 3 glue es everywhere 4 new pair es-t appears at 9 5 glue est 6 lo, then low 7 symbol counter 79 to 47.
  - Numbers: from the walk.
  - Diagram: adds to the merge loop.
  - Same idea: llm tokenization_and_embeddings; one clip for both.
- **pieces-are-pruned-when-the-split-survives-without-them** (B): deleting "lo" costs nothing, deleting "est" costs 6 log units (6 Unigram).
- **wordpiece-picks-the-pair-that-never-parts** (B): i-d wins on the ratio although e-s is three times as frequent (6).

Stills

- none.

Page faults

- Doubt, two pages differ: here "unaffordable" -> ["una", "##ff", "##ord", "##able"]; bert_and_pretrained_models.md says ["un", "##afford", "##able"]. needs source.

## natural_language_processing/topic_modeling.md

Clips

- **one-word-leaves-and-picks-a-new-topic** (A)
  - Heading: 6.1 collapsed Gibbs.
  - Idea: lift one word out of the counts, score each topic by what the document likes times what the word likes, draw again, put it back.
  - Rests on: "pluck a token, decrement two counters, score `K` options, sample"
  - Steps: 1 ticket with words coloured by topic 2 lift "refund", two counters drop 3 document bars, shipping leads 4 word bars, billing leads 10 to 1 5 multiply, billing 73% 6 wheel spins 7 word recolours, counters rise.
  - Numbers: the walk's three topics.
  - Diagram: new at 6.1.
- **low-alpha-commits-high-alpha-smears** (B): one document's topic bars go from two spikes to flat as alpha grows (4.3).
- **many-topics-split-billing-into-shards** (B): perplexity keeps falling while coherence drops and twins appear (5.3, 6.4).
- **refit-renames-topic-12** (B): an unseeded UMAP renumbers themes and the volume chart shows a false spike (14).

Stills

- none.

Page faults

- none found.

## natural_language_processing/word_embeddings.md

Clips

- **neighbours-pull-close-random-words-push-off** (A)
  - Heading: 3 and 5, negative sampling.
  - Idea: each training pair moves the true neighbour's arrow toward the centre word and a few drawn words away, until meaning shows as distance.
  - Rests on: "The first term pushes the true context up (toward σ=1); each negative term pushes"
  - Steps: 1 arrows at random 2 window on a sentence picks "fox", "brown" 3 draw 3 noise words 4 brown pulled in 5 noise pushed out, the wrong-scoring one hardest 6 window slides many times 7 like words cluster.
  - Numbers: scores +2.0, -1.5, +0.3, -0.8 and gradients from the walk; positions made up.
  - Diagram: adds to the negative sampling flow.
- uses **keyword-lookalike-is-pushed-away** idea, no extra clip.
- **dropped-the-widens-the-window** (B): subsampling removes "the", so farther content words come inside the window (3).
- **one-space-rotates-onto-the-other** (B): fastText vectors turn until shared words line up with GloVe (14).
- **unseen-word-is-built-from-pieces** (B): n-gram vectors add up for "kicking" (5).

Stills

- 6 analogy: parallelogram of man, king, woman and the target landing by "queen" (cosine 0.9997), with "woman" 0.84 and "king" 0.81 marked as excluded.

Page faults

- none found.

## neural_network_fundamentals/neural_network_fundamentals.md

Clips

- **hidden-layer-moves-xor-until-one-line-splits-it** (A)
  - Heading: 3 worked XOR example.
  - Idea: four points no line can split slide to new places under the hidden layer, where one line can.
  - Rests on: "The hidden layer bends the input space so that the output layer's single line can separate it"
  - Steps: 1 four points, two colours 2 lines tried, all fail 3 h1 = ReLU(x1+x2) axis grows 4 h2 = ReLU(x1+x2-1) 5 points travel, two same colour land together 6 one line y = h1 - 2 h2 splits.
  - Numbers: the table: (0,0),(1,0),(1,0),(2,1).
  - Diagram: new at 3.
  - Same idea: supervised support_vector_machines kernel lift, if it shows one.
- uses **blame-multiplies-back-through-the-net**, at 5 backward walk and the 0.25^N table.
- uses **many-factors-vanish-or-blow-up** (B), at 6 initialisation: std 1.0, 0.03 or 32 after ten layers.
- **zero-weights-keep-neurons-twins** (B): equal neurons get equal gradients and never part (6).
- **closed-gate-passes-no-blame** (B): the neuron with z = -0.2 gets no update (5).
- **same-transaction-scores-change-with-its-batch** (B): BatchNorm left in train mode (14 pitfall 1).

Stills

- none.

Page faults

- 14: "50% fraud examples (from the 50x oversample ratio), while the true fraud rate is 0.05%". 50x on 0.05% gives 0.025 / (0.025 + 0.9995) = 2.4%, not 50%.
- 14 metrics: precision 0.87, recall 0.93, FPR 0.28% need a fraud rate near 2%. At the stated 0.05%: 0.000465 / (0.000465 + 0.0028) = 14% precision. The rule-based row (0.72, 0.61, 2.1%) has the same problem.

## optimization_theory/optimization_theory.md

Clips

- uses **gradient-descent-rate** (marker already in the page), at 3.
- **velocity-adds-along-and-cancels-across** (A)
  - Heading: 4.2 momentum and 5 walk.
  - Idea: remembered steps pile up in the steady direction and cancel in the zigzag one, so the path through a narrow valley straightens.
  - Rests on: "Add a velocity term to dampen oscillations in high-curvature directions and accelerate in low-curvature directions."
  - Steps: 1 narrow valley from above 2 plain steps bounce wall to wall 3 momentum arrow = 0.9 old + new 4 cross parts cancel 5 along parts add 6 flat stretch: 0.29 covered against 0.08.
  - Numbers: 8 step walk, beta 0.9, lr 0.01; valley shape made up.
  - Diagram: new at 5.
- **l2-penalty-is-shrunk-for-the-noisy-weight** (A)
  - Heading: 10 pitfall 1.
  - Idea: inside Adam the penalty is divided by each weight's gradient history, so busy weights barely decay; AdamW shrinks all alike.
  - Rests on: "the adaptive scaling divides the L2 term by sqrt(v_hat), which reduces the effective regularization strength non-uniformly"
  - Steps: 1 two equal weights, one with big gradients, one small 2 same penalty added to both 3 divide by gradient size 4 busy weight hardly moves, quiet one shrinks a lot 5 AdamW: shrink after the step, both equal.
  - Numbers: made up.
  - Diagram: new.
- **the-very-first-adam-step-is-three-times-too-long** (B): zero-started averages, 3.16x without correction (5).
- **same-step-size-for-huge-and-tiny-gradients** (B): Adam divides each gradient by its own history (5).
- **saddle-looks-flat-until-you-step-sideways** (B): zero gradient, one direction up, one down (7).

Stills

- none.

Page faults

- 14: "Effective throughput (tokens/s) | 2.1M ... 2.8M" on 8 A100 training an 8B model. 2.1M / 8 = 262,000 tokens/s per GPU; at about 6 x 8e9 operations per token that is 1.3e16 per second per GPU, some 40 times an A100. needs source for the A100 peak.

## privacy_preserving_ml/privacy_preserving_ml.md

Clips

- **pairwise-masks-cancel-only-in-the-sum** (A)
  - Heading: 6.5 secure aggregation.
  - Idea: each pair of clients adds and subtracts the same random number, so every upload looks like noise but the total is exact.
  - Rests on: "Masks m_ij and −m_ij cancel in the sum, so the server recovers Σuᵢ without seeing any uᵢ."
  - Steps: 1 three clients with numbers 2 pairs agree on masks 3 one adds, the other subtracts 4 uploads look random 5 server adds 6 masks vanish in pairs 7 true sum stands.
  - Numbers: made up small numbers.
  - Diagram: replaces the masked flow at 6.5.
- **one-loud-record-is-cut-before-the-noise** (A)
  - Heading: 6.2 DP-SGD.
  - Idea: clip each example's gradient to the same length first, then noise of that size can hide any single one.
  - Rests on: "This caps any single record's contribution"
  - Steps: 1 per-example arrows, one huge 2 average follows the huge one 3 circle of radius C 4 long arrow shrinks 5 sum 6 add noise cloud 7 remove one record, result stays inside the cloud.
  - Numbers: C = 1.0; arrows made up.
  - Diagram: adds to the DP-SGD flow.
- **teachers-vote-and-noise-guards-the-tally** (B): 250 split teachers, noisy argmax, student sees only labels (6.6).
- **each-release-drains-the-budget** (B): 50 queries at epsilon 1 add to 50 (10 pitfall 2).

Stills

- 4.3 definition: two overlapping noise curves for the count with and without one person, wide at epsilon 0.1 (b = 10), narrow at epsilon 8 (b = 0.125).

Page faults

- 4.4: after advanced composition 0.49, "RDP / moments accountant tightens it roughly 10x again, to ~0.05". 10,000 steps of 0.001 give a privacy-loss spread of sqrt(10000) x 0.001 = 0.1, so epsilon at delta 1e-5 is near 0.4, not 0.05.

## probability_and_statistics/probability_and_statistics.md

Clips

- **averages-of-a-skewed-crowd-turn-into-a-bell** (A)
  - Heading: 3 Central Limit Theorem.
  - Idea: keep drawing from a lopsided population and the means of each draw pile up into a bell that narrows as the draw grows.
  - Rests on: "Individual user session durations stay\nbrutally right-skewed forever; the *average* of 30 of them is close to Gaussian."
  - Steps: 1 lopsided histogram 2 grab 5, mark the mean 3 repeat, pile grows 4 grab 30 5 pile is a narrow bell 6 original stays lopsided.
  - Numbers: se 0.45 at n=5, 0.18 at n=30 (sigma 1); shape made up.
  - Diagram: adds to the narrowing chart, which starts from a bell.
- **one-interval-in-twenty-misses-the-truth** (A)
  - Heading: 4.3 confidence interval.
  - Idea: repeat the experiment and each run draws its own interval; the truth stays put and about 19 of 20 cover it.
  - Rests on: "recipe that, run over and over on fresh samples, brackets the truth 95% of the time."
  - Steps: 1 fixed true line 2 one sample, one interval 3 more samples, intervals jump around 4 most cross the line 5 one misses, red 6 from one interval you cannot tell which kind you hold.
  - Numbers: se 0.066, half width 0.13; samples made up.
  - Diagram: new.
- uses **one-percent-of-innocent-swamps-the-guilty**, at 3 Bayes walk.
- uses **peeking-finds-a-false-win** and **twenty looks** style, at 10 and 14.
- **data-outgrows-the-prior** (B): Beta(70,50) sits at 0.583, Beta(6010,4010) is back on 0.600 (4.2).

Stills

- 4.2 coin: prior Beta(10,10), likelihood and posterior Beta(70,50) on one axis, MLE 0.600, MAP 0.585.

Page faults

- 5 test chart text: "you reject H0 whenever |z| > 1.96 (p-value < 0.05) and fail to reject inside the tails". It should be between the tails.

## pytorch_deep_dive/pytorch_deep_dive.md

Clips

- **timer-stops-before-the-gpu-starts** (A)
  - Heading: 6 asynchronous execution.
  - Idea: Python drops work into a queue and reads the clock while the GPU has not yet run it.
  - Rests on: "you measured how fast Python can fill an outbox."
  - Steps: 1 clock starts 2 two kernels go into the queue, each returns at once 3 clock stops, 13 us 4 GPU starts 5 4.2 ms pass 6 with synchronize the clock waits for the queue to drain.
  - Numbers: 8 us, 5 us, 4 ms, 0.2 ms (page diagram).
  - Diagram: adds to the sequence diagram, on a true time axis.
- **free-holes-too-small-for-the-next-block** (A)
  - Heading: 6 fragmentation.
  - Idea: freed blocks stay in PyTorch's cache as scattered holes, so a big request fails although the free total would fit it.
  - Rests on: "11.43 GiB is sitting in the cache in blocks none of which is 2 GiB\ncontiguous."
  - Steps: 1 segments fill with blocks of mixed sizes 2 some are freed, holes remain 3 nvidia-smi view does not change 4 ask for one large block 5 no hole fits, OOM 6 expandable segments join the space and it fits.
  - Numbers: 11.43 GiB free in cache, 2 GiB request (OOM message); block layout made up.
  - Diagram: adds to the block state diagram.
  - Same idea: cuda memory management, devops memory pages.
- **ninth-new-value-drops-to-eager-for-good** (A)
  - Heading: 6 guards and recompilation.
  - Idea: each new string value compiles another copy, and at the limit of 8 the function stops compiling for good.
  - Rests on: "When\na frame accumulates `recompile_limit` (verified `= 8` in 2.14) specializations, **it stops trying and runs eager\nforever**"
  - Steps: 1 call, guard, compile 2 same value reuses 3 new string, new copy 4 copies stack to 8 5 next value hits the limit 6 falls back to eager 7 old values no faster to fix, tensor argument keeps one copy.
  - Numbers: limit 8; tensor argument 1 compile. Doubt: whether already compiled copies still run after the limit; check before drawing step 7.
  - Diagram: adds to the compile pipeline flow.
- uses **view-recuts-permute-moves**, at 5 storage and strides.
- uses **bucket-leaves-while-backward-still-runs**, at 6 DDP.
- uses **recompute-a-segment-instead-of-keeping-it**, at 6 checkpointing.
- uses **python-runs-once-then-the-tape-replays**, at 6 torch.compile.
- **prefix-makes-every-key-miss** (B): module. keys find no slot, strict=False says nothing (state_dict traps).

Stills

- 6 DataLoader, pinned memory: two copy paths, pageable through a staging buffer (blocking) and pinned by DMA (async).

Page faults

- 6 checkpointing: "checkpointing every layer stores O(1) activations and\nrecomputes everything". Each layer's input is saved, so it stores O(N); O(1) contradicts the next sentence, where sqrt(N) stores less.
- 6 GradScaler: clipping scaled gradients gives threshold "`1.0 / scale` ... i.e. no clipping at all early on". A threshold 65536 times too small clips far too much, not nothing.
- 5 memory chart: the bars sum to 13+13+26+52+9+4 = 117 GiB per GPU, more than an 80 GiB card, and it counts bf16 params and bf16 grads beside an fp32 master, while the precision table says autocast keeps fp32 weights.
- 14 case study: step 1 finds "a 480 ms gap" between steps; step 2 says "1.55 s of the 2.9 s was pipeline" and the gap fell under 20 ms.
- 6 GradScaler: gradients of 1e-6 to 1e-8 "flush to zero" because they are below 6.1e-5. fp16 subnormals reach 6e-8, so this holds only where the hardware flushes them (doubt, needs source).

## recommender_systems/collaborative_filtering.md

Clips

- **remove-the-mean-and-twins-become-opposites** (A)
  - Heading: 4.2 Cosine and Pearson walk.
  - Idea: two rating arrows that point almost the same way point opposite ways once each user's average is taken off.
  - Rests on: "Same pair, same numbers, and the two metrics disagree as violently as they possibly can: `+0.92` against `-1.00`."
  - Steps: 1 Ana 5,4,3 and Ben 3,4,5 as arrows 2 close together, cos 0.92 3 mark each mean, 4 4 slide the mean out 5 arrows swing to +1,0,-1 and -1,0,+1 6 opposite, -1.00.
  - Numbers: page walk.
  - Diagram: new.
- **one-click-places-the-new-listener** (A)
  - Heading: 4.4 ALS folding in.
  - Idea: with item points fixed, one click places the new user near that item, and its unplayed neighbour scores high too.
  - Rests on: "BladeRun scores `0.913` off zero interactions"
  - Steps: 1 three films as points 2 new user at zero 3 one click on Alien, weight 41 4 user moves to 0.26, -0.07 5 project onto each film 6 BladeRun 0.91, Notting Hill -0.05.
  - Numbers: page walk.
  - Diagram: new.
- **hold-one-side-and-solve-the-other** (B): users move while items stay, then swap, until both settle (5.1).

Stills

- 4.3 latent space: three users and three films as 2D points, sci-fi and romance axes.

Page faults

- 14: "User factors (8M x 128) → Redis (TTL 24h), ~400MB with float16". 8M x 128 x 2 bytes is about 2 GB.
- 10 pitfall 1: zeros as negatives made the model "recommend only non-clicked items". Pushing zeros down would not do that (doubt).

## recommender_systems/content_and_hybrid.md

Clips

- uses **each-layer-hears-one-hop-further**, at 5.3 LightGCN propagation.
- uses **repeated-averaging-turns-every-arrow-one-way**, at 10 pitfall 5.
- **decay-lets-new-taste-move-the-profile** (B): 100 action likes hold the mean until old ones fade (10 pitfall 3).
- **raw-scores-let-one-side-own-the-blend** (B): alpha 0.5 gives 86/14 until CF scores are rescaled (4.3).

Stills

- 4.3 alpha ramp: score against interaction count, switching step beside the weighted ramp, 0.62 to 0.80.

Page faults

- Pitfall 3 asks that items over 180 days old "contribute <10% of their original weight"; best practice 2 gives "exponential decay with 180-day half-life", which leaves 50% at 180 days.

## recommender_systems/deep_learning_recommenders.md

Clips

- **same-history-new-user-vector-for-each-ad** (A)
  - Heading: 4.9 DIN target attention.
  - Idea: the candidate item picks which past behaviours count, so one history gives a different user vector for every candidate.
  - Rests on: "DIN scores each behaviour against the candidate"
  - Steps: 1 history of shoes, phone, tent 2 a fixed pool gives one dot 3 candidate phone case, phone behaviour lights up 4 user dot moves there 5 swap candidate to boots, weights and dot move 6 more matching items, longer vector (no softmax).
  - Numbers: made up weights.
  - Diagram: new.
  - Same idea: uses of each-output-word-reads-its-own-mix (attention).
- uses **popular-item-is-pushed-away-in-every-batch**, at 6 logQ correction.
- uses **one-score-takes-all-until-divided**, at 6 temperature walk.
- uses **answer-lost-at-an-early-gate**, at 4.10 and pitfall 7 (GSU drops).
- **growing-the-arrow-wins-every-dot-product** (B): a longer item vector beats a better aimed one until both are normalized (5.1).

Stills

- 5.1: in-batch score grid, B by B, diagonal as positives.

Page faults

- Pitfall 5: with right padding "padding tokens at end positions were attended to by real tokens at earlier positions". A causal mask stops earlier positions from reading later ones, so this cannot happen.

## recommender_systems/generative_recommenders.md

Clips

- **each-codebook-explains-what-is-left-over** (A)
  - Heading: 5.2 RQ-VAE residual chain.
  - Idea: pick the nearest code, subtract it, and let the next codebook pick for the leftover, so similar items share the first tokens.
  - Rests on: "Each level quantizes what the previous level left unexplained"
  - Steps: 1 item point among level 0 codes 2 jump to nearest, token 214 3 draw the leftover arrow 4 zoom into it 5 level 1 picks 87 6 level 2 picks 3 7 a similar new item lands on 214, 87, last token differs.
  - Numbers: 3 x 256 codes, 16.7M IDs; points made up.
  - Diagram: replaces the flow at 5.2.
- uses **second-best-first-word-wins-the-sentence**, at 5.3 beam search over IDs.
- uses **new-query-encoder-old-passage-map**, at pitfall 2 tokenizer drift.
- uses **one-score-takes-all-until-divided**, at 3 why HSTU drops softmax (doubt, loose fit).
- **generative-list-takes-the-front-slots** (B): a plain concat gives 18% where 5% was set; dedupe and reserve 25 slots (14).
- **unused-code-never-comes-back** (B): a dead RQ-VAE code gets no gradient, K-means re-seeds it (6).

Stills

- 6 collisions: share of items with a unique ID against items over address space, mark 5.6x headroom (1 in 6 collide) and Snap 32.1%.

Page faults

- 6 decoding: beam width 10 scores "2,560 candidates per level, `7,680` total". The first level has one start token, so 256, total 5,376; diagram 5.3 shows the 256.

## recommender_systems/online_learning_and_bandits.md

Clips

- **bonus-drains-until-the-leader-takes-back** (A)
  - Heading: 4.2 UCB1 walk.
  - Idea: a little-tried arm wins on its bonus, each pull shrinks that bonus, and at some pull the better mean wins again.
  - Rests on: "Arm 4 gets pulled, which raises n_4 and t together."
  - Steps: 1 two bars, mean plus bonus 2 new arm 1.39 beats 0.56 3 pull, bonus shrinks 4 10, 20, 30 pulls 5 leader bar creeps up 6 pull 33, 0.5723 under 0.5725 7 leader picked.
  - Numbers: page walk table.
  - Diagram: adds to the 5.1 chart.
- **each-draw-picks-a-winner-and-curves-sharpen** (A)
  - Heading: 4.4 Thompson sampling.
  - Idea: draw one number from each arm's curve and show the highest, so wide curves get tried and narrow ones settle.
  - Rests on: "At each step: sample p_i ~ Beta(alpha_i, beta_i) for each arm; select arm with highest p_i."
  - Steps: 1 flat curves 2 draw a dot on each 3 highest wins 4 click or not reshapes that curve 5 many rounds, leaders narrow 6 wide new arm sometimes draws high 7 more data, it settles low.
  - Numbers: Beta(82,920), (41,960), (52,950), (4,11); round order made up.
  - Diagram: replaces the text block at 5.2.
- **only-the-seen-direction-loses-its-doubt** (A)
  - Heading: 4.5 LinUCB walk.
  - Idea: showing one kind of context shrinks the bonus along that direction only, so a new kind of user still gets explored.
  - Rests on: "x2's bonus never moved off 1.000, because no x2 data ever arrived."
  - Steps: 1 round doubt region on two axes 2 show x1, width shrinks on x1 3 again 4 x1 bonus 1, 0.71, 0.58, 0.5 5 x2 stays 1 6 a x2 user arrives and the arm is tried.
  - Numbers: page walk.
  - Diagram: new.
- uses **matching-only-counts-where-the-old-policy-agreed**, at pitfall 1 IPS (doubt on fit).
- **one-over-p-lifts-the-rarely-shown-arm** (B): 60 clicks times 10 recovers arm B's 6 percent (pitfall 1).
- **mean-ranking-stops-exploring** (B): posterior means send every slot to the leader, draws spread them (14).

Stills

- none. Regret curves and the loop exist.

Page faults

- 8 table: "Epsilon-greedy (eps decayed 0.99^t) | ~0". Exploration then ends after a few hundred steps, so zero regret over 20 seeds looks wrong (needs a rerun).

## recommender_systems/recommender_systems.md

Clips

- uses **rough-list-then-exact-order**, at 5.1 multi-stage pipeline.
- uses **walk-down-the-list-to-get-ap**, at 6 ranking metrics (NDCG and MAP rise while recall holds).
- uses **only-shown-items-get-to-learn**, at 10 pitfall 1 popularity loop.
- uses **position-steals-the-click**, at 10 pitfall 4.
- none of its own: the rest is covered on the sub-pages.

Stills

- 6 ranking metrics: ten-slot strip, hits at 2,5,9 beside hits at 1,2,3, four scores under each.

Page faults

- 3 sparsity walk: under 0.01% of 200M x 6,000 observed means at most 0.6 interactions per user, implausible for a video service beside the walk's 300-rating user (doubt, needs source).
- 14: "FAISS ANN: top-1000 candidates (~20ms)" over 15k item vectors with IVF-PQ. A flat scan of 15k x 128 takes about 1 ms (doubt).

## recommender_systems/retrieval_and_ranking.md

Clips

- uses **position-steals-the-click**, at 5.2 and 6 IPW.
- uses **swap-is-pushed-by-what-it-gains**, at 5.3 LambdaMART.
- uses **pick-marks-down-its-lookalikes**, at 6 MMR.
- uses **nearest-point-in-the-next-cell**, at 5.5 IVF nprobe.
- uses **filter-after-search-leaves-four**, at 14 filtering.
- uses **rough-list-then-exact-order**, at 5.1.
- **only-the-score-gap-enters-bpr** (B): shift both scores by 100, the loss stays; wrong costs 8x right (6).

Stills

- none. Pipeline, position bias and IVF diagrams exist.

Page faults

- 5.5 gives the rule "`n_lists` between `sqrt(N)` and `4*sqrt(N)`"; section 14 uses n_lists=512 for 3M listings, where sqrt(N) is 1,732.

## recurrent_neural_networks/recurrent_neural_networks.md

Clips

- **gate-carries-one-fact-past-the-noise** (A)
  - Heading: 5 LSTM cell, 6 gate equations.
  - Idea: a fact stored in the cell rides along while later inputs pass by, because the gate multiplies by nearly 1 and new content is added; a plain RNN halves it each step.
  - Rests on: "The cell state c_t is updated by ADDITION (the orange `+` node), not multiplication."
  - Steps: 1 two lanes, same first token 2 next token: RNN mixes and shrinks it 3 LSTM forget 0.99 keeps it 4 a small write adds on top 5 100 steps 6 RNN 0.000027, LSTM 0.366 7 gate at 0 wipes it.
  - Numbers: factors 0.9, 0.99 (page); inputs made up.
  - Diagram: adds to the LSTM flow.
- uses **each-output-word-reads-its-own-mix**, at 5 seq2seq with attention.
- uses **one-wrong-word-leads-the-rest-astray**, at 10 exposure bias.
- **many-factors-vanish-or-blow-up** (name used earlier, B): 0.9 and 1.1 over 100 steps (5).
- **state-leaks-into-the-next-document** (B): the hidden state is not reset between documents (10 war story 4).
- **backward-pass-waits-for-the-last-frame** (B): a two-way model cannot emit while audio still arrives (10 war story 3).

Stills

- none. Unrolled, LSTM, GRU, two-way and decay diagrams exist.

Page faults

- 4 table: Bidirectional LSTM use case "Encoding (BERT-like)". BERT is a Transformer, not an LSTM; ELMo is the two-way LSTM case.

## recurrent_neural_networks/state_space_models.md

Clips

- **fixed-state-cannot-give-back-the-exact-clause** (A)
  - Heading: 5 constant state against KV cache.
  - Idea: the cache keeps a new slot per token while the state is overwritten in place, so only the cache can return an early value word for word.
  - Rests on: "The SSM state\nis a *lossy, fixed-size* summary that gets overwritten every step"
  - Steps: 1 two lanes, token 1 is a dollar figure 2 cache adds a slot, state stirs it in 3 many tokens, cache grows to 6 GB 4 state stays 3 MB 5 ask for the figure 6 cache reads slot 1 7 state returns a blur.
  - Numbers: 3 MB, 6 GB at 32K (page); figure made up.
  - Diagram: replaces the ASCII ledger.
  - Same idea: llm kv-cache.
- **pairs-merge-until-every-prefix-is-known** (A)
  - Heading: 6 parallel scan.
  - Idea: each step is a multiply and add that can be joined with its neighbour, so all states come out in a few rounds instead of one by one.
  - Rests on: "That\ncombine operator is associative, so a Hillis-Steele scan can build every prefix in `log2(L)`\nrounds."
  - Steps: 1 eight steps in a chain, lit one at a time 2 reset 3 round 1 joins with 1 back 4 round 2 with 2 back 5 round 3 with 4 back 6 all done in 3 7 count: more joins, less waiting.
  - Numbers: 8 steps drawn; 1,024 steps in 10 rounds (page).
  - Diagram: adds to the three modes flow.
  - Same idea: cuda and cs prefix scan.
- uses **gate-carries-one-fact-past-the-noise**, at 3 selectivity (loose fit).
- uses **state-leaks-into-the-next-document**, at 14 recycled slot.
- **token-sets-how-fast-the-state-forgets** (B): a per-token step size makes the state hold or overwrite (3).

Stills

- 6 discretization: exact and Euler B_bar against step size, 2.5% apart at 0.05.

Page faults

- none found.

## reinforcement_learning/offline_rl.md

Clips

- **unseen-action-spike-is-picked-and-never-corrected** (A)
  - Heading: 5 extrapolation error.
  - Idea: a wrong high guess where there is no data gets chosen by max and copied into other values; online a trial would knock it down, offline nothing does.
  - Rests on: "in the online loop, a bad estimate corrects itself"
  - Steps: 1 true curve and data dots near 0 2 learned Q fits the dots, flies up at the ends 3 max picks the end 4 online: try it, spike drops 5 offline: no try, spike feeds the next target and grows 6 CQL presses unseen actions down.
  - Numbers: chart at 5 (11.0 against 0.5); growth made up.
  - Diagram: adds to the Q-spike chart.
  - Same idea: reinforcement_learning page.
- **goal-reward-walks-back-one-state-per-sync** (A)
  - Heading: 6 check the 8.26 by hand.
  - Idea: value moves one state further from the goal with each target sync, so a table read early calls an unreached action worthless.
  - Rests on: "400 epochs give four Bellman\nbackups, exactly enough to carry the goal reward four steps back to `Q(0, forward)`."
  - Steps: 1 five-state chain, all 0 2 sync 1, state 3 gets 10 3 sync 2 to state 2 4 sync 3 5 sync 4, state 0 gets 8.29 6 stay still reads -0.10 7 sync 5, stay jumps to 7.78.
  - Numbers: page.
  - Diagram: new.
  - Same idea: reinforcement_learning value iteration.
- **long-episodes-leave-one-run-carrying-the-weight** (A)
  - Heading: 6 horizon collapse.
  - Idea: per-step ratios multiply along a run, so after many steps a few runs hold almost all the weight.
  - Rests on: "At `H=1`, 20,000 logged trajectories are worth 16,003 real samples"
  - Steps: 1 many equal bars 2 multiply by a ratio each step 3 bars spread 4 H=20, 621 worth 5 H=100, 11 worth 6 the estimate hangs on a few bars.
  - Numbers: ESS table.
  - Diagram: new.
- uses **matching-only-counts-where-the-old-policy-agreed**, at 6 IPS against DR.
- **max-of-noisy-guesses-rises-with-more-actions** (B): all true values 0, best guess 0.85, 1.54, 2.51 sigma (3 worked example).
- **pooled-propensity-averages-two-places-away** (B): 0.02 and 0.04 become 0.03 and the estimate drops 14% (14).
- **shift-end-is-not-the-end** (B): a time cut read as terminal drops V(next) (10 pitfall 3).

Stills

- none. Loop, spike and family spectrum exist.

Page faults

- 5 spike chart: "The flat line is the true value of each action; it peaks near 0.2". A line with a peak is not flat.

## reinforcement_learning/reinforcement_learning.md

Clips

- **clip-caps-the-gain-but-not-the-penalty** (A)
  - Heading: 6 PPO clipped objective.
  - Idea: as the new policy moves away from the old, a good action stops paying past 1.2, while a bad move keeps costing in full.
  - Rests on: "Rows 2 and 3 have the *identical* ratio of 1.4918 and behave completely differently."
  - Steps: 1 ratio axis, line ratio x A for A positive 2 dot slides right, gain climbs 3 at 1.2 the line goes flat, no more push 4 same ratio with A negative 5 penalty keeps falling 6 mirror at 0.8 for moving away from a bad action.
  - Numbers: four rows of the walk, eps 0.2.
  - Diagram: new.
- **frozen-target-stops-the-chase** (A)
  - Heading: 5 DQN target network.
  - Idea: if the target comes from the network being trained, each step moves the target too; a frozen copy holds it still until the next sync.
  - Rests on: "Freezing the target breaks the feedback loop that otherwise makes Q-values\noscillate."
  - Steps: 1 estimate and target dots 2 one net: step toward target, target jumps away 3 overshoot, swings grow 4 copy and freeze 5 estimate settles on it 6 sync, new still target.
  - Numbers: 10K sync (page); swings made up.
  - Diagram: adds to the DQN flow.
- uses **goal-reward-walks-back-one-state-per-sync** (offline_rl), at 6 Q-learning walk (reward moves back one state per visit).
- uses **only-the-seen-direction-loses-its-doubt**, at 14 LinUCB.
- **replay-buffer-shuffles-away-the-run-of-near-copies** (B): consecutive steps against random draws (10 pitfall 2).
- **lower-gamma-fades-the-far-reward** (B): a payoff 50 steps out keeps 0.5% or 60% of its value (5).

Stills

- 5 Bellman walk: three-state chain with Q values written back from the goal, deterministic and 80% cases.

Page faults

- 4.1 taxonomy puts AlphaZero under "Model-Based (learns environment dynamics P(s'|s,a))". AlphaZero is given the game rules; MuZero is the one that learns dynamics.
- 14: LinUCB memory is "3.9 TB (infeasible)", yet the same table reports its online A/B CTR and p99.

## self_supervised_and_contrastive_learning/self_supervised_and_contrastive_learning.md

Clips

- uses **hard-negatives-arrive-with-the-batch**, at 4 InfoNCE easy against hard negatives.
- uses **one-score-takes-all-until-divided**, at 6 temperature sweep.
- uses **neighbours-pull-close-random-words-push-off**, at 5 SimCLR pull and push (word case, same motion).
- uses **all-outputs-slide-to-one-point**, at 5 BYOL and SimSiam collapse.
- uses **old-keys-stay-usable-in-the-queue**, at 7 MoCo.
- uses **sharpen-and-center-hold-the-middle**, at 8 DINO.
- **target-trails-the-online-network** (B): at m = 0.996 the copy moves 0.4% of the gap per step (6 EMA).
- **patch-maps-blur-while-the-probe-still-rises** (B): a longer run loses dense features, a Gram teacher holds patch likeness (4 DINOv3, pitfall 6).

Stills

- none. SimCLR, MLM, BYOL, SimSiam, GraphCL and I-JEPA flows exist.

Page faults

- 4 SCARF: "Predict which features were corrupted", while the code block is headed "Self-supervised Contrastive Learning for tabular data" (two views pulled together).
- SCARF corruption rate: "20–40%" at 4, "20–60%" in the Q&A, and "0.6 is a strong default" in best practices.
- 14: "visual search top-10 recall@100 = 0.87" mixes two cut-offs.

## speech_and_audio_ml/speech_and_audio_ml.md

Clips

- **repeats-merge-then-blanks-drop** (A)
  - Heading: 5 CTC blank-collapse.
  - Idea: frame outputs squeeze into text by merging repeats and then removing blanks, and the blank is what keeps a double letter.
  - Rests on: "The blank between the two E-runs is not decoration"
  - Steps: 1 nine frames S S _ E E _ E E _ 2 equal neighbours merge 3 blanks fall out 4 SEE 5 rewind, remove the middle blank 6 four Es merge into one 7 SE.
  - Numbers: page strip.
  - Diagram: replaces the text block.
- **blank-moves-the-audio-a-label-moves-the-text** (A)
  - Heading: 5 RNN-Transducer.
  - Idea: the decoder walks a grid, stepping along audio on a blank and along the text on a letter, so words come out while sound still arrives.
  - Rests on: "Emitting a real label advances the label position u without consuming new audio; emitting blank advances the audio frame t."
  - Steps: 1 grid, frames across, letters up 2 frame arrives 3 blank, step right 4 letter, step up 5 two letters on one frame 6 partial text grows 7 end of path.
  - Numbers: made up word and path.
  - Diagram: adds to the joint network flow.
- **fast-tone-sampled-slowly-poses-as-a-slow-one** (A)
  - Heading: 3 sampling rate and Nyquist.
  - Idea: samples taken too far apart fit a lower wave just as well, so high content folds down.
  - Rests on: "what happens to content above `f_max`: it folds back down and masquerades as a lower tone"
  - Steps: 1 wave and dense samples 2 samples spread apart 3 past twice per cycle, ambiguity 4 draw the slow wave through the same dots 5 fast wave fades 6 8 kHz line: fricatives fold.
  - Numbers: 8 kHz sampling, 4 kHz limit; tone made up (5 kHz poses as 3 kHz).
  - Diagram: new.
- uses **each-codebook-explains-what-is-left-over**, at 4 neural codecs and 6 residual VQ.
- uses **many-small-steps-walk-noise-into-data**, at 6 flow matching (close, not the same).
- uses **one-threshold-two-overlaps**, at 4 and 8 speaker verification EER.
- uses **each-output-word-reads-its-own-mix**, at 5 LAS attention.
- **window-slides-and-stacks-the-spectrogram** (B): 25 ms window hops 10 ms, each frame becomes a column (5).

Stills

- none. Front end, frame overlap, mel, RNN-T and codec diagrams exist.

Page faults

- 5 mel chart: x-axis gives 0, 250, 500 ... 8000 Hz equal spacing, so the line looks near straight or rising faster and hides the compression its title claims.

## supervised_learning/bayesian_methods.md

Clips

- uses **one-percent-of-innocent-swamps-the-guilty**, at 3 base-rate walk.
- uses **each-draw-picks-a-winner-and-curves-sharpen**, at 5.2 and 6.3 Beta updates (narrowing part).
- **copies-of-one-clue-push-to-certainty** (B): fifteen 80/20 votes add 1.386 log-odds each, up to 0.999999999 (10 pitfall 3).
- **one-unseen-word-zeroes-the-class** (B): the product drops to 0 until one pseudocount lifts it (5.4).
- **tiny-factors-fall-through-the-floor** (B): 200 factors of 0.001 become 0.0, the log sum stays -1381 (3).
- **refitted-vocabulary-shifts-the-columns** (B): stored counts point at other words after a refit (14).

Stills

- 6.2: log score of the free-free-meeting email as stacked bars, spam -14.2 against ham -16.9.

Page faults

- none found.

## supervised_learning/decision_trees.md

Clips

- **leaf-rent-rises-and-weak-branches-fall** (A)
  - Heading: 4.3 cost-complexity pruning.
  - Idea: charge each leaf a rent; as the rent rises, the branches that buy the least error are cut first and a smaller tree wins.
  - Rests on: "At `alpha = 0` rent is free, so the memorizing 50-leaf tree wins on training error alone"
  - Steps: 1 bushy tree, rent 0 2 score bar per tree 3 rent 0.01, 18 leaves wins 4 weakest branches fold 5 rent 0.10, 4 leaves wins 6 test accuracy rises then dips.
  - Numbers: page table and 5.4 chart.
  - Diagram: adds to the pruning chart.
- uses **good-split-pulls-the-signs-apart**, at 3 split walk.
- uses **refit-on-new-samples-and-the-curves-wobble**, at 5.5 depth against accuracy.
- **each-depth-boxes-in-one-more-pocket** (B): regions cut until each noise point has its own box (5.3).
- **forecast-stays-flat-past-the-last-leaf** (B): a tree cannot go above the highest value it saw (10 pitfall 3).
- **user-id-offers-a-cut-everywhere** (B): many unique values fake a high importance (10 pitfall 2).

Stills

- 3 variance split: eight house prices with the good and the bad grouping and their means.

Page faults

- 5.2: the third node shows 7 A and 6 B (rows of 4+3 and 3+3) but is scored as 0.57 and 0.43, Gini 0.49. The drawn node is 0.54 and 0.46, Gini 0.497.

## supervised_learning/linear_models.md

Clips

- **fixed-steps-hit-zero-shrinking-steps-never-do** (A)
  - Heading: 4.2 L1 against L2.
  - Idea: L1 pushes a useless weight by the same amount each step and lands on zero, L2 takes a share of what is left and never arrives.
  - Rests on: "Both start at 0.5 and both land on 0.350000 after one step"
  - Steps: 1 two dots at 0.5 2 both move to 0.35 3 L1 0.20, L2 0.245 4 L1 0.05 5 L1 clamps at 0 and stays 6 L2 0.058 after six, still positive.
  - Numbers: page walk.
  - Diagram: new.
- **twin-features-let-the-weights-swing** (A)
  - Heading: 5.4 multicollinearity.
  - Idea: two near-copies make a long flat valley, so tiny data changes throw the weights far apart while predictions barely move.
  - Rests on: "elongated valley\n                                 many near-optimal w vectors"
  - Steps: 1 round bowl, one low point 2 make feature 2 copy feature 1, bowl stretches 3 nudge data, low point slides far 4 weights swing +5/-3, then -2/+4 5 sum stays 2 6 ridge tilts the valley floor, one point holds.
  - Numbers: made up.
  - Diagram: replaces the ASCII landscapes.
- uses **gradient-descent-rate**, at 6.1 lr 0.1 against 1.1.
- uses **l2-penalty-is-shrunk-for-the-noisy-weight**, at 4.2 (same page idea, loose).
- uses **alert-bar-moves-precision-recall**, at 14 threshold.
- **same-coefficient-moves-the-middle-most** (B): odds times 1.35 adds 7 points at 0.5 and 2 at 0.9 (6.4).

Stills

- none. Sigmoid, lasso path and quadrant exist.

Page faults

- 14: AUC 0.87 with recall 0.81 and precision 0.42 at 3% fraud needs a false-positive rate near 3.5%, where an AUC 0.87 curve usually has recall near 0.4 (doubt).

## supervised_learning/supervised_learning.md

Clips

- **rescaling-flips-the-nearest-neighbour** (A)
  - Heading: 10 pitfall 4.
  - Idea: in raw units the dollar axis decides who is near; after z-scores the ratio axis counts and another point is nearest.
  - Rests on: "The nearest neighbour flipped from A to B on identical data with an identical metric."
  - Steps: 1 query, A, B, dollar axis huge, ratio axis flat 2 circle reaches A first 3 stretch the ratio axis, shrink dollars 4 A flies away 5 circle now reaches B 6 distances 3.2 and 0.21.
  - Numbers: page walk.
  - Diagram: new.
  - Same idea: k-NN and SVM.
- uses **refit-on-new-samples-and-the-curves-wobble**, at 5.2 bias and variance.
- uses **false-alarms-crush-precision-barely-move-roc**, at 14 precision walk.
- none of its own for the pipeline, selection tree and lifecycle: stills show them.

Stills

- none. Quadrant, pipeline, curves and boundaries exist.

Page faults

- 14: AUC-PR 0.891 beside precision 20.1% at recall 0.85. Area is then at most about 0.85 + 0.15 x 0.201 = 0.88.

## supervised_learning/support_vector_machines.md

Clips

- **only-the-gutter-points-hold-the-road** (A)
  - Heading: 3 hard margin, KKT.
  - Idea: the widest road rests on the few points at its edges, so moving or deleting a far point changes nothing.
  - Rests on: "Delete it and the model is byte-identical."
  - Steps: 1 two groups, a thin line 2 road widens until it touches 3 touching points light up 4 delete a far point, road stays 5 move a support point, road turns 6 alpha zero for the rest.
  - Numbers: margin 0.89 (page walk); points made up.
  - Diagram: adds to the margin ASCII.
- **slack-price-flips-the-road-from-wide-to-narrow** (A)
  - Heading: 3 soft margin.
  - Idea: C prices each step inside the road; cheap slack keeps the road wide, dear slack halves it.
  - Rests on: "Below `C = 5.357` the optimizer prefers the twice-as-wide road"
  - Steps: 1 wide road with two points inside 2 narrow clean road beside it 3 price bar C = 0.1 4 raise C, wide score climbs 5 past 5.36 the narrow one wins 6 margin 0.89 to 0.45.
  - Numbers: page table.
  - Diagram: adds to 5.2.
- **lift-the-ring-and-a-flat-cut-separates** (A)
  - Heading: 5.3 kernel trick.
  - Idea: points no line can split get a third coordinate, a flat plane splits them, and the cut seen from above is a circle.
  - Rests on: "A plain\nhyperplane there is a curved boundary back in the original input space."
  - Steps: 1 inner dots, outer ring 2 lines all fail 3 raise each point by its distance squared 4 slide a flat plane between 5 look from above, a circle 6 note only dot products were needed.
  - Numbers: made up; kernel check 225 = 225 from page.
  - Diagram: adds to the 5.3 flow.
- **large-gamma-shrinks-each-bubble-to-its-point** (A)
  - Heading: 4.1 RBF gamma.
  - Idea: as gamma grows each support vector reaches less far and the boundary breaks into islands around single points.
  - Rests on: "Large `gamma` gives each support vector a tiny bubble"
  - Steps: 1 wide bumps, smooth line 2 gamma up, bumps narrow 3 line bends 4 islands around points 5 new point falls between islands 6 K at distance 2: 0.67 against 0.0003.
  - Numbers: page walk.
  - Diagram: new.
- **genes-picked-first-find-signal-in-noise** (B): choosing genes on all samples leaks fold labels (14).

Stills

- none needed beyond the margin and C diagrams once fixed.

Page faults

- 5.2: C = 0.01 gives "Wide margin ... Fewer support vectors" and C = 100 "More support vectors". A wider margin holds more points, so small C has more.
- 3 walk: point D (+1, f = 0) is listed for a hard-margin separator, which requires y f >= 1.
- 14: "12 support vectors out of 160" from `LinearSVC` at C = 0.01. LinearSVC exposes no support vectors, and so small a C would not leave 12 (doubt).

## time_series_forecasting/time_series_forecasting.md

Clips

- **forecast-the-change-then-add-the-level-back** (A)
  - Heading: ARIMA, ARIMA(1,1,1) walk.
  - Idea: the model works on differences, so it predicts the next step from the last step and last miss, then adds it to the last value.
  - Rests on: "undo the differencing (the \"integrated\" step)"
  - Steps: 1 rising series 200, 210 2 take differences, series flattens 3 0.6 x 10 = 6 4 miss -4 x 0.3 = -1.2 5 change 4.8 6 stack on 210, 214.8.
  - Numbers: page walk.
  - Diagram: adds to the ARIMA flow.
- **forecast-origin-rolls-and-never-sees-ahead** (A)
  - Heading: Backtesting; pitfall 1.
  - Idea: train up to a date, score the weeks after it, move the date; shuffled rows let lag values from the future in and look far better than live.
  - Rests on: "validation always sits strictly after\nthe training window"
  - Steps: 1 week timeline 2 train 1-52, score 53-56 3 slide, fold 2, fold 3 4 now shuffle the weeks 5 test week sits between train weeks 6 8% in the lab, 31% live.
  - Numbers: page.
  - Diagram: replaces the fold flow.
- **one-quiet-day-blows-up-the-percent-error** (B): day 5 alone lifts MAPE from 6% to 43% (metrics walk).
- **model-echoes-itself-and-drifts** (B): one-step model fed its own outputs for 30 steps (pitfall 5).

Stills

- ACF against PACF for MA(q): the mirror case has no chart, a pair of bar charts.

Page faults

- Tradeoffs: ARIMA "Data required | 50+ points" and Prophet "No (CI via Bootstrap)" in Probabilistic. Prophet returns intervals, and 14 asks to "match Prophet's P10/P90".
- Tradeoffs: "OOV series | DeepAR Yes, LightGBM No", while principle 7 calls LightGBM with lags a global model (doubt).
- 14: forecast generation "Prophet only 11 hr" but "Ensemble 3.8 hr", though the ensemble runs Prophet for every SKU.

## time_series_forecasting/time_series_foundation_models.md

Clips

- **revenue-weights-flip-the-winner** (A)
  - Heading: 10 pitfall 1; 14.
  - Idea: with one vote per SKU the tail wins the average for the new model; with votes sized by revenue the few head SKUs turn the result round.
  - Rests on: "the win came almost entirely from the 30,000\nlow-volume tail SKUs where forecast error costs almost nothing"
  - Steps: 1 many small dots, a few big ones, all same size at first 2 most small dots turn green 3 average: new model 12% better 4 dots swell to revenue share 5 head is 78% and red 6 verdict flips 7 route head and tail apart.
  - Numbers: 40,000 SKUs, 200 head, 78%, head 19% worse, tail 41% better.
  - Diagram: adds to 5.3.
  - Same idea: split-by-sickness-flips-the-verdict (loose).
- uses **nine-to-one-pull-finds-p90**, at 6.3 and 14 reorder.
- **short-window-never-sees-last-year** (B): a 512-step context slides over 1,095 days and drops the older cycle (10 pitfall 2).
- **median-order-runs-dry-half-the-time** (B): order to p50 and then to p90 (14).

Stills

- none. Roster and decision table cover the rest.

Page faults

- 6.2: "TSFM wins by ~22%". The four rows average 41.4 against 49.6, about 17% lower.
- 5.3: two `bar` series in one xychart are drawn on top of each other, so one hides the other.

## training_deep_networks/training_deep_networks.md

Clips

- **new-mask-every-step-same-average** (A)
  - Heading: Decoding Normalization and Dropout.
  - Idea: each step silences other units and doubles the rest, so over many steps each unit averages its clean value, which is what inference uses.
  - Rests on: "train-time expectation and inference output agree, unit for unit"
  - Steps: 1 four units 1,2,3,4 2 mask two, double two 3 new mask, again 4 running average bar settles on 2 for u2 5 turn masks off, same level 6 remove the doubling, inference jumps to twice.
  - Numbers: page walk.
  - Diagram: new.
- **scaled-loss-lifts-tiny-gradients-and-a-blowup-halves-it** (A)
  - Heading: Mixed Precision Training.
  - Idea: tiny gradients vanish in fp16 unless the loss is scaled up; an inf makes the step be skipped and the scale halved.
  - Rests on: "if any gradient is\ninf/nan the step is skipped and the scale factor is halved"
  - Steps: 1 number line with fp16 floor and ceiling 2 small gradients fall below the floor 3 scale by 2^16, all shift up 4 divide back in fp32 5 one batch hits the ceiling, inf 6 step skipped 7 scale halves.
  - Numbers: 2^16, 6.10e-05 from page.
  - Diagram: adds to the mixed precision flow.
- **long-gradient-is-shortened-not-turned** (B): [3,4,12] shrinks to length 1 with the same direction (clipping walk).
- **batch-is-recentred-then-given-its-own-scale** (B): 2,4,6,8 go to mean 0, then 0.5 and 1.5 (batch norm walk).
- uses **blame-multiplies-back-through-the-net**, at 3 the 50-layer walk.
- uses **gradient-descent-rate**, at 2 learning rate.
- uses **velocity-adds-along-and-cancels-across**, at 4 momentum.

Stills

- none. Loop, schedule, clipping and precision are drawn.

Page faults

- 14 pitfall 1: "NaN loss from gradient underflow", and the table shows the norm "Exploded 142". Underflow gives zero gradients; NaN and spikes come from overflow.
- 14: the fp32 Adam checkpoint is 56 GB. Weights 28 GB plus m and v 56 GB make 84 GB, and weights alone 28 GB (doubt).

## transfer_learning_and_domain_adaptation/transfer_learning_and_domain_adaptation.md

Clips

- **random-head-bends-the-features-before-it-learns** (A)
  - Heading: 4.1 LP-FT.
  - Idea: a random head sends big wrong gradients into good features and moves the seen points away from the unseen ones; fit the head first and they move little.
  - Rests on: "fine-tuning with a fixed or random head distorts the pretrained lower layers while the head is still being learned, which hurts OOD accuracy"
  - Steps: 1 two classes of features, seen solid, unseen faded 2 random boundary at a wrong angle 3 train all: seen points rush, faded stay 4 faded now on the wrong side 5 rewind, turn only the head 6 then nudge all, both stay right.
  - Numbers: table -7 and +3 OOD; positions made up.
  - Diagram: new.
- **reversed-gradient-stirs-the-two-domains-together** (A)
  - Heading: 5 DANN.
  - Idea: a second head learns to tell source from target, and its gradient flipped moves the features until it cannot.
  - Rests on: "the reversed gradient pushes the feature extractor the opposite way"
  - Steps: 1 source and target clouds apart 2 domain line splits them 3 gradient arrow flips at the gate 4 target cloud drifts in 5 line fails 6 class line still works.
  - Numbers: none; made up positions.
  - Diagram: adds to the DANN flow.
- **forced-overlap-pushes-common-points-into-the-rare-class** (A)
  - Heading: 10 pitfall 6.
  - Idea: when class shares differ, making the two feature clouds match must move some of one class onto the other.
  - Rests on: "Forcing the two feature marginals to match required moving some target examples of the frequent class onto the rare class's region."
  - Steps: 1 source: 4% rare 2 target: 11% rare 3 align clouds as wholes 4 sizes of the two parts do not fit 5 surplus spills into the other region 6 recall of damaged drops to 49%.
  - Numbers: 4%, 11%, 14 table.
  - Diagram: new.
- **frozen-weights-keep-new-running-averages** (A)
  - Heading: 10 pitfall 1; 6.1.
  - Idea: in train mode a frozen layer still rewrites its stored mean and variance with every small batch, so evaluation sees other statistics than pretraining.
  - Rests on: "`requires_grad_(False)` stops gradients but does not stop BatchNorm from updating its running statistics."
  - Steps: 1 lock on the weights 2 stored mean dot beside them 3 batches of 8 arrive 4 dot creeps each time 5 about ten batches and it is the new data 6 eval mode: dot holds still.
  - Numbers: momentum 0.1, batch 8, 94% against 81%.
  - Diagram: new.
- **predicted-mix-is-unmixed-by-the-error-table** (B): 66/34 counted, 70/30 true, undone by C inverse (6.7).
- **single-class-burst-narrows-the-model** (B): TENT on batches of 4 of one class drifts to one answer (10 pitfall 5).
- uses **wrong-guess-becomes-a-label**, at 6.10 pseudo-labels.
- uses **same-patient-on-both-sides**, at 14 frames on both sides.
- uses **new-task-drags-the-weights-off**, at 3 controlled forgetting.

Stills

- none. Unfreezing grid, schedule, TENT sequence and ladder are drawn.

Page faults

- none found.

## uncertainty_quantification_and_conformal_prediction/uncertainty_quantification_and_conformal_prediction.md

Clips

- **one-bar-from-held-out-scores-decides-every-set** (A)
  - Heading: 6 split conformal.
  - Idea: sort the calibration scores, set the bar at one rank, then every label under the bar joins the set, so set size shows difficulty.
  - Rests on: "The threshold never changed — only the model's scores\ndid — and set size fell out automatically as a measure of difficulty."
  - Steps: 1 twenty scores as dots 2 they sort 3 count to rank 19, bar at 0.78 4 confident input: one label under 5 ambiguous: two 6 diffuse: three 7 odd input: none, empty set.
  - Numbers: page walk.
  - Diagram: adds to the split conformal flow.
- **one-pad-widens-every-interval-until-coverage-holds** (A)
  - Heading: 6 CQR.
  - Idea: record how far each truth falls outside its interval, take one rank of those, and pad all intervals by it.
  - Rests on: "finds the single pad `q` that would have fixed almost all of them."
  - Steps: 1 ten intervals of width 6 2 truths dropped in, four miss 3 signed miss distances 4 sort, rank 10 = 1.9 5 all intervals grow by 1.9 each side 6 6/10 to 10/10, width 9.8.
  - Numbers: page table.
  - Diagram: new.
- **shared-bar-covers-the-common-class-and-starves-the-rare** (A)
  - Heading: 6 marginal coverage; 10 pitfall 6; 14 step 4.
  - Idea: one bar can give 90% on average while the rare class gets 55%; a bar per class fixes it at the price of bigger sets.
  - Rests on: "A conformal classifier can\nhit exactly 90% overall while covering the common class 97% of the time and a rare class 55%\nof the time."
  - Steps: 1 two piles of scores, big and small 2 one bar over both 3 overall gauge reads 90% 4 split gauges: 97 and 55 5 give each pile its own bar 6 rare bar rises, its sets grow.
  - Numbers: page; 5 to 1 class sizes follow from them.
  - Diagram: new.
- **members-agree-on-seen-ground-and-fan-out-beyond** (A)
  - Heading: 5 deep ensemble.
  - Idea: models that agree where there was data drift apart where there was none, and that spread is the doubt.
  - Rests on: "their variance is the epistemic signal, spiking exactly where\nthe sampled models disagree"
  - Steps: 1 data dots in one region 2 five curves fit, all close there 3 extend axis, curves split 4 input slides right 5 spread bar grows 6 more dots there, curves close up.
  - Numbers: made up.
  - Diagram: adds to the ensemble flow.
  - Same idea: refit-on-new-samples-and-the-curves-wobble (different cause).
- **average-bound-breaks-on-many-single-deployments** (B): CRC means 0.098 yet 39.5% of splits exceed 0.10, LTT none (6).
- **far-input-flattens-the-softmax** (B): SNGP variance divides the logits far from training points (6).
- uses **bins-bend-back-to-the-line**, at reliability diagram.
- uses **temperature-lifts-the-losing-classes**, at temperature scaling.

Stills

- none. Quadrant, reliability, coverage and lambda charts exist.

Page faults

- 5 split conformal node: "q_hat = the ceil((n+1)(1 - alpha)) / n -th smallest s_i". It is the ceil(...)-th smallest; ceil/n is the quantile level.
- 14 outcome: "every automated decision now carries a finite-sample 95% guarantee". Pitfall 6 says the guarantee is "averaged over all inputs", so it does not hold for the singletons alone.

## unsupervised_learning/gaussian_mixtures_and_em.md

Clips

- **shares-and-bells-take-turns-until-both-settle** (A)
  - Heading: 3 principles 2, 3, 5.
  - Idea: split each point's share between two bells, refit the bells from the shares, and repeat until the fit stops improving.
  - Rests on: "if you knew which component each point came from, estimating `mu_k, Sigma_k`"
  - Steps: 1 points 1,2,3,8,9, bells at 2 and 7 2 each point fills two-colour by share 3 right bell slides to 8 4 bells tighten 5 shares update 6 likelihood -12.19, -10.16, -8.60, -8.47, stop.
  - Numbers: page walk.
  - Diagram: adds to 5.1 and 5.2.
- **floor-rises-to-touch-then-pushes-the-likelihood-up** (A)
  - Heading: 6.1 monotonicity.
  - Idea: the E-step lifts a lower curve until it touches the true one, the M-step climbs the lower curve, and the true one can only be higher.
  - Rests on: "Reading EM as floor-raising rather than as two ad-hoc update rules is what makes the two steps obviously necessary."
  - Steps: 1 bumpy true curve 2 floor curve rises to touch at theta 3 walk to the floor's top 4 look up: truth is higher still 5 gap 0.63 6 new floor closes it 7 repeat.
  - Numbers: -12.19, -10.79, -10.16.
  - Diagram: new.
- **one-bell-shrinks-onto-a-single-point** (A)
  - Heading: 6.3; 5.4.
  - Idea: a bell that sits on one point can get thinner and taller without end and the score shoots up, unless a floor holds the width.
  - Rests on: "a component's mean can drift onto a single point and its covariance shrinks toward z"
  - Steps: 1 two bells, one lone point 2 small bell moves onto it 3 narrows, rises 4 score jumps 5 off the chart, error 6 rerun with a width floor, bell stops.
  - Numbers: reg_covar 1e-6.
  - Diagram: adds to 5.4.
- **shrinking-circles-turn-soft-shares-into-hard-picks** (B): as epsilon goes to 0 the 82/18 split becomes 100/0, which is k-means (4.3).

Stills

- none. Loop, curves, states and geometry are drawn.

Page faults

- none found.

## unsupervised_learning/unsupervised_learning.md

Clips

- **assign-then-move-until-no-point-switches** (A)
  - Heading: 5 Lloyd's algorithm.
  - Idea: give each point to its nearest centre, move each centre to its mean, and repeat; the error only falls.
  - Rests on: "objective trail:  170.00 -> 54.80 -> 32.76 -> 26.50 -> 16.75 -> 9.33 -> 9.33"
  - Steps: 1 points 1,2,4,8,9,11, centres at 1 and 2 2 colour by nearest 3 right centre jumps to 6.8 4 point 2 switches 5 centre to 8 6 point 4 switches 7 nothing moves, error 9.33.
  - Numbers: page walk.
  - Diagram: adds to the Lloyd flow.
- **cluster-spreads-only-through-crowded-points** (A)
  - Heading: 5 DBSCAN.
  - Idea: a crowded point pulls in its neighbours and each crowded neighbour carries on; an edge point joins and stops, a lone one is noise.
  - Rests on: "Not dense itself, but inside some core point's circle — it joins, it never recruits"
  - Steps: 1 five points A to E 2 circle on A, three inside, core 3 spread to B, C 4 C's circle reaches D 5 D has two, joins, stops 6 E alone, noise 7 shrink circle to 1.2, D drops out.
  - Numbers: page walk.
  - Diagram: adds to the DBSCAN flow.
- **axis-turns-until-the-shadow-is-widest** (A)
  - Heading: 5 PCA.
  - Idea: turn a line through the centred cloud and watch the spread of the points' shadows; the widest angle is the first component.
  - Rests on: "it is building new axes as rotations of them."
  - Steps: 1 five points, centred 2 line flat, shadows, spread 2.5 3 turn, spread grows 4 at (0.59, 0.80) peak 6.90 5 other axis holds 0.10 6 drop it, points slide onto the line.
  - Numbers: page walk.
  - Diagram: adds to the PCA flow.
  - Same idea: uncentred-axis-points-at-the-mean (linear algebra).
- **linkage-rule-changes-which-pair-merges** (B): four points end as 3+1 under single and 2+2 under complete (6).
- uses **rescaling-flips-the-nearest-neighbour**, at 3 age against income.

Stills

- 5 silhouette: the six points on a line with a and b for x = 4 as two spans.

Page faults

- none found.

## TOTALS

- Pages: 132.
- Clips: 207 of strength A, 284 of strength B (repeat names counted once).
- Stills: 102.
- Page faults: 435 lines, doubts included.
