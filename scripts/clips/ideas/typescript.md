
## asynchrony_in_the_type_system/asynchrony_in_the_type_system.md
**Clips**

- **the-loop-drops-the-final-count** (A)
  - Heading: 6.7 `AsyncGenerator<T, TReturn, TNext>`
  - Idea: A loop takes each item and stops at the final reply, while a manual reader takes the page count from that same reply.
  - Rests on: “The loop drops the final value.”
  - Steps: 1. Slide two pages into the generator, one at a time. 2. Move each page's items through the loop into a display. 3. Send the final reply with the page count inside. The stop gate closes and the count falls away. 4. Replay with a manual `next()` reader. The reader opens the final reply and lifts out the count.
  - Numbers: Two pages for the clip. `pages++` adds one per fetched page, so the final count is 2.
  - Nearest: `generator-pauses-and-keeps-its-place`. This shows where the terminal value goes after the last yield.

**Page faults**

- “When the timer wins, `fetchUser` keeps running and holds its socket, and when `fetchUser` wins, the timer still fires and rejects a promise nobody listens to.” `Promise.race` attaches a rejection handler to the timer promise. A late rejection cannot change the settled result.

## case_studies/design_a_typed_plugin_host.md
**Clips**

- **progress-callbacks-become-one-stream-result** (A)
  - Heading: 4.5 Version skew: refuse early, adapt explicitly
  - Idea: The adapter collects callback updates while the v2 promise runs, then sends one result through the v3 iterator.
  - Rests on: “It wraps it.”
  - Steps: 1. Send rows from the host through the adapter into the v2 plugin. 2. Send progress chips back into the adapter while the host waits at the iterator. 3. Merge the chips in the adapter. 4. Send the plugin's completion signal back to the adapter. 5. Release the merged result to the waiting host as one yield.
  - Numbers: v2 supplies the callbacks and completion promise. v3 receives one yield from `yield total`. Use two progress chips for the clip.
  - Nearest: `one-line-shrinks-to-one-number`. This shows callback data crossing into a pull iterator only after a separate completion signal arrives.

**Page faults**

- “The job runner checks the first value from any `write`:” The code checks `out[Symbol.asyncIterator]` on the returned object before it reads any yielded value.

## case_studies/design_a_typed_sdk_for_a_public_api.md
none

**Page faults**

- “A consumer on `node16` resolves `import` to a `.js` file, finds no sibling declaration it trusts, and the import is typed from whatever fallback exists.” The displayed layout puts `esm/index.d.ts` next to `esm/index.js`. TypeScript can find it through the `.js` target even when the explicit `types` condition is unreachable. The layout also marks the CJS folder with `"type": "commonjs"`, which §9.3 says was missing in the masquerading incident.
- “The `@deprecated` tag is an addition to the report, so it fits in a minor, and editors draw a strikethrough at every call site.” §9.4 says “1.1 deprecated `invoices.pay()` with a line in the changelog only, no `@deprecated` tag.”
- “Raising the floor lets the generator emit `NoInfer` and `const` type parameters without a second declaration copy.” Both features predate the old 5.8 floor. §9.2 also says the generator emitted `NoInfer<T>` in 1.2.0 and it resolved on 5.8.

## case_studies/design_an_end_to_end_contract_for_three_consumers.md
**Clips**

- **the-oldest-snapshot-misses-the-middle-client** (A)
  - Heading: 4.7 The breaking-change gate against 15 snapshots
  - Idea: A field can enter and leave the contract between two matching snapshots while a client that shipped in between still needs it.
  - Rests on: “Comparing against the oldest build alone misses a field that was added in 4.20 and removed later.”
  - Steps: 1. Slide the oldest snapshot onto a release timeline with an empty field slot. 2. Add a field tile to the 4.20 snapshot and send a copy to a phone. 3. Pull the field tile from the candidate and move the candidate to the gate. 4. Compare it with the oldest snapshot. Their empty slots line up and the candidate passes. 5. Bring the 4.20 snapshot to the gate. Its field tile hits the empty slot and stops the candidate.
  - Numbers: Build 4.20 comes from §4.7. The full gate checks 15 snapshots, from main, the warehouse pin, and 13 mobile builds.
  - Nearest: `new-chunk-must-agree-with-what-already-ran`. This shows a compatibility break visible only in a middle snapshot, even when the endpoints agree.

- **the-server-sends-the-status-the-client-can-read** (A)
  - Heading: 4.5 The added enum value (BROKEN, then FIX)
  - Idea: The server sends an older status to an old client, and the client can use a generic badge if a future status slips through.
  - Rests on: “The fix has two layers, one in the server and one in every client.”
  - Steps: 1. Send `partially_refunded` to the old phone. Its six badge slots reject the tile and leave the card blank. 2. Replay with requests from a v12 phone and a v14 client. 3. Route the v12 reply through the server fallback and send `refunded` to the phone. 4. Send `partially_refunded` straight to the v14 client. 5. Send an unfamiliar status past the server gate to a client with the fix. Its decoder routes the tile to the generic badge.
  - Numbers: Mobile 4.18 uses contract v12 with six statuses. `ADDED_IN` puts the seventh at v14.
  - Nearest: `old-reader-steps-over-the-new-field`. This shows the server choosing a substitute based on client version and the client routing a missed value to a fallback badge.

**Page faults**

- “Nullable means "present, may be `null`".” In the OpenAPI 3.1 example, `required` controls presence and `type: ["string", "null"]` permits `null`. A field can be both optional and nullable.
- “Every snowflake id is above `2^53`, so every id rounds to a nearby even value.” Being above `2^53` does not imply rounding. For example, `2^53 + 2` is exactly representable.

## case_studies/design_the_type_layer_for_a_schema_driven_form_engine.md
**Clips**

- **separate-groups-stop-the-case-product** (A)
  - Heading: 4.8 The ceiling codegen still has
  - Idea: Moving independent switches into separate objects lets the checker compare each local choice without expanding every combined choice.
  - Rests on: “Independent sections move into their own sub-groups (`incident.glass`, `incident.towing`), so each switch owns an object and the values type becomes a set of separate unions instead of one product.”
  - Steps: 1. Slide three switch decks into one incident object. 2. Send a whole-object prefill to the checker. 3. Split each case card across all choices in the next deck until the joined cards fill the screen. 4. Pull the decks into separate objects inside the incident. 5. Send the prefill again and route each part to its own deck. Show the three decks staying separate.
  - Numbers: Use 2, 3, and 2 cases for the clip, following the page's two- and three-case switches. That gives 12 combined cards or 7 local cases. The page measures 279,936 combinations at 14 switches.
  - Nearest: `each-new-one-meets-all-before`. This shows each whole combination splitting again at the next switch, then shows how object boundaries stop that expansion.

**Page faults**

- “Both read the same file, so a schema change updates both or neither.” §9.4 says “One merged before `forms:check` was added to CI.” The runtime read the changed JSON while the committed types stayed stale.
- “The cast and the validation sit in one generated file, from one source.” The cast is in `forms/generated/motor-claim.ts`. The generator validates the schema before it emits that file.

## case_studies/diagnose_a_fourteen_minute_type_check.md
**Clips**

- **separate-removals-count-shared-work-twice** (A)
  - Heading: 4.8 Ablation: alone, then in sequence
  - Idea: Each isolated trial starts with a full copy of the build, so adding its savings to the others can count work that a joint run removes only once.
  - Rests on: “The single savings add to 813 seconds.”
  - Steps: 1. Copy the baseline work strip into three isolated trials. 2. Pull one cause out of each trial and move the saved pieces into a pile. 3. Put all three fixes on a single baseline strip and move its saved pieces to a second pile. 4. Line up the piles. Slide the unmatched pieces out of the isolated pile to show the excess.
  - Numbers: The isolated trials save 82 + 260 + 471 = 813 seconds. The joint run saves 842 − 118 = 724 seconds. The excess is 89 seconds.
  - Nearest: `overlapping-requests-share-one-bill`. This shows why savings measured in separate experiments count shared work more than once.

- **two-type-copies-force-a-structural-walk** (A)
  - Heading: 4.5 Cause B: two copies of `@types/react`
  - Idea: Separate React declaration copies send the checker through structural comparisons that sharing one copy can avoid.
  - Rests on: “The two declarations are separate symbols, so the checker cannot use identity or cached variance.”
  - Steps: 1. Send the library and app to separate declaration shelves. 2. Bring their types to the comparison point. 3. Open the types and walk the branches and fields they require. 4. Merge the shelves after deduplication and replay the comparison. 5. Follow both React references to their shared declarations and skip the cross-version walk.
  - Numbers: The copies are 19.2.18 and 19.3.3. The page reports 9 `ReactNode` members and 71,400 ms of cross-version comparisons before the fix, then 0 ms.
  - Nearest: `same-name-two-sets-of-weights`. This shows duplicate declarations forcing extra comparison work and deduplication removing it.

**Page faults**

- “Before the cause-A fix, those rows also carried the `TKey` union, because `t` was generic over it.” The shown `t` returns `string`. The `TKey` constraint checks the input and does not flow into the row's `label`.
- “The 89-second gap is the interaction: cause A's expansion sat inside cause C's declarations, so each single run removed that shared cost and both rows count it.” The runs show that A saves 6 fewer seconds after B and C saves 83 fewer after B and A. Without an A+C run, the table cannot assign all 89 seconds to the A–C interaction.
- “Ranking by single-removal savings would put C second at 65 seconds per day.” C ranks second by raw seconds saved and third by seconds per day. B saves 164 per day, A saves 157, and C saves 65.
- “It still shipped, because 177 seconds was the difference between 4m 55s and the 3-minute budget, and because it made the next emit regression a compile error.” The budget gap was 295 − 180 = 115 seconds. The 177-second saving took the build from 295 to 118 seconds.

## case_studies/migrate_a_400k_line_javascript_monorepo.md
**Clips**

- **the-declaration-drops-the-empty-result** (A)
  - Heading: 4.1 The collision, reproduced
  - Idea: A non-strict package drops `undefined` from its emitted return type, so a strict caller reads `.code` on a result that can be empty.
  - Rests on: "A strict consumer reads `Coupon`, calls `.code` on it without a check, and the compiler agrees."
  - Steps: 1. Send a coupon card and an empty result from `findCoupon` toward declaration emit. 2. Let only the coupon card through to `coupons.d.ts`. 3. Send that declaration to the strict checker, which lets the `.code` read pass. 4. Send an expired coupon lookup down the runtime path. 5. Let the empty result reach the same `.code` read and stop checkout.
  - Numbers: 2 possible results in the function, 1 in the declaration. §9.1 reports 2,300 failed checkouts over 41 minutes.

**Page faults**

- "Counts only go down." The next sentence says the codemod raises a package's baseline when it converts files.
- "Fixing it first keeps each conversion diff a pure rename." §4.4 adds suppression directives during conversion, and §9.6 says the codemod also rewrites type imports.

## classes_decorators_and_resource_management/classes_decorators_and_resource_management.md
**Clips**

- **decorator-factories-and-wrappers-run-in-opposite-orders** (A)
  - Heading: What a modern decorator actually runs
  - Idea: Decorator expressions run from top to bottom, then their wrappers attach from bottom to top.
  - Rests on: "Evaluation order and application order are opposite, so a decorator reading external state at definition time sees a different world than one reading it on apply."
  - Steps: 1. Run the top factory and park its wrapper beside the method. 2. Run the bottom factory and park its wrapper below the first. 3. Take the bottom wrapper and fit it around the method. 4. Fit the top wrapper around that result. 5. Send a call through the top wrapper, the bottom wrapper, and the method.
  - Numbers: 2 decorators in the clip. §6.7 supplies the wrapper pattern, and §5 supplies the opposite orders.
  - Nearest: `undo-redo-two-stacks`. Here, the first pass makes wrappers and the reverse pass nests them around a method.

- **cleanup-moves-with-the-handle** (A)
  - Heading: 6.8 `using`, `await using` and `DisposableStack` `[5.2]`
  - Idea: Moving a disposal stack sends its cleanup work to the caller, so the resource stays open when the original scope exits.
  - Rests on: "`DisposableStack` covers what a bare `using` cannot: a conditional acquisition, a variable number of them, `defer()` for cleanup owning no object, `adopt(value, fn)` for a non-standard close, and `move()` to transfer ownership out."
  - Steps: 1. Put an open connection and its close action in a scope. 2. Return only the handle and show the scope run the close action before delivery. 3. Reset and put the close action on a disposal stack. 4. Move the stack to the caller at return. 5. Exit the original scope with its stack empty. 6. Let the caller use the connection, then dispose of the moved stack.
  - Numbers: 1 connection and 1 close action in the clip. Pitfall 3 supplies the failed return, and §6.8 supplies `move()`.
  - Nearest: `borrowed-item-freed-while-still-listed`. Here, the caller receives the cleanup action as well as the live resource.

**Page faults**

- "The breakdown: 61 enums, 302 parameter properties, 4 namespaces with runtime values, 47 decorated classes." The first three categories give 367 errors. The other 47 are decorated classes, which the case says stayed when the flag went into `tsconfig.json`. They do not account for `erasableSyntaxOnly` errors.
- "No, it is a `TypeError`" describes cast access to `#x` in §4.1. The example in §6.3 shows `ts(18013)` for direct access outside the class. That access is a syntax error in JavaScript. A private access from inside the class on an object with the wrong brand can instead throw a `TypeError`.

## compiler_api_and_codemods/compiler_api_and_codemods.md
**Clips**

- **rename-splits-the-shorthand-token** (A)
  - Heading: Pitfall 2: `getReferencesAtPosition` on a shorthand property
  - Idea: A rename splits a shorthand token into a public key that stays and a function reference that follows the renamed export.
  - Rests on: "A shorthand property is a key and a value in one token."
  - Steps: 1. Send a caller's `helpers.toCents` lookup to the shorthand property. 2. Trace the same token back to the exported function. 3. Rename the entire token and show the next caller hit an empty slot. 4. Reset and split the token into a key and a value. 5. Roll the rename along the value's link to the export. 6. Send the old lookup through the preserved key to the renamed function.
  - Numbers: 1 shorthand token has 2 roles. Pitfall 2 supplies `helpers.toCents`, and §6.5 supplies `{ toCents: toMinorUnits }`.
  - Nearest: `rename-a-field-in-three-steps`. Here, a single token splits into two roles during one edit.

**Page faults**

- "Both calls return the same six spans in the example from §6.5." The example lists 1 export declaration, 3 uses in `checkout.ts`, and 1 shorthand in `api.ts`. That is 5 spans. The local function and string in `legacy.ts` stay untouched.
- "The argument step added `currency` at 914 sites where an identifier of type `CurrencyCode` was in scope, and wrote 266 sites to a worklist." The split sums to 1,180, but the shown code searches all descendant identifiers of the enclosing function or file. It can find a `currency` inside a sibling block or nested function and insert it where that binding is out of scope.

## conditional_and_mapped_types/conditional_and_mapped_types.md
**Clips**

- **omit-loses-fields-before-it-removes-the-key** (A)
  - Heading: Pitfall 2: `Omit` flattening a discriminated union
  - Idea: `Omit` on a whole union loses the keys unique to each member before it removes the requested key.
  - Rests on: "`keyof (A | B)` is `keyof A & keyof B`, the shared keys only — so `Omit` over a union silently keeps just those."
  - Steps: 1. Feed a click card and a key card into one tray. 2. Pull out their shared `type` and `id` tabs, leaving `x` and `code` behind. 3. Drop `id` and rebuild a card with only `type`. 4. Send a click lookup to the rebuilt card and show it find no `x`. 5. Reset and route the two cards through separate trays. 6. Drop `id` from each and reunite the two intact variants.
  - Numbers: Each example card starts with 3 keys. Whole-union `Omit` takes 2 shared keys and removes 1. Distributive `Omit` leaves 2 keys on each card.
  - Nearest: `separate-groups-stop-the-case-product`. Here, splitting keeps fields that a shared-key pass would discard.

- **reverse-builds-the-answer-before-the-return** (A)
  - Heading: Recursion: why one form survives and the other does not
  - Idea: One tuple reverse leaves a pending append at each recursive step, while the tail-recursive form moves each item straight into the answer.
  - Rests on: "Both forms agree on a 10-element tuple and differ at 60."
  - Steps: 1. Peel the first item off the tuple and park it in a pending frame. 2. Repeat until the empty tuple returns. 3. Carry the result back up the frames and append each parked item. 4. Reset and move each peeled item to the front of one accumulator. 5. Send a longer tuple through both paths and show the pending frames hit the limit while the accumulator keeps moving.
  - Numbers: §6.7 gives `[1, 2, 3]` returning `[3, 2, 1]`. Both forms handle 10 items. The slow form fails around 45 to 50, and the tail form handles 500.
  - Nearest: `open-calls-fill-the-stack`. Here, the second path does the same reversal without leaving pending appends.

**Page faults**

- "Type 'B3' is not assignable to type '{ value: Shape; at: number; }'. (2322)" Both members of `B3` fit that target. Each `value` is a `Shape`, and each `at` is a `number`.
- "The tell is a result type with more members than the input had." The example splits 2 input variants into 2 output variants. The wrapped version has 1 outer object type.
- "`MyRequired` shows the subtlety in `-?`: it strips the optional marker **and** the `undefined` the marker implied, but not an `undefined` you wrote by hand into the value type." The example writes `undefined` into `a` by hand and shows it removed. With `exactOptionalPropertyTypes` on, `a` keeps the explicit `undefined`. With it off, `-?` removes it from the optional property.
- "A map written directly over `keyof T` is homomorphic and keeps the source's `readonly` and `?`; an `as` clause does not break that, which is why `Getters` below preserves `readonly`." `Getters` maps over `keyof T & string`. An input `readonly id` produces a writable `getId`.
- "The `_Check` line is 30 characters and is what stops `ConfigDraft` drifting from `AppConfig`." The declaration has 72 characters before the comment. A failed comparison gives the alias type `never`, which is legal and raises no error.

## declaration_files_and_library_authoring/declaration_files_and_library_authoring.md
**Clips**

- **the-map-points-outside-the-tarball** (A)
  - Heading: Pitfall 3: declarations nothing keeps honest
  - Idea: A declaration map can send an editor's definition lookup to a source file the published package left behind.
  - Rests on: "The same shape appears in packaging: `declarationMap: true` with `\"files\": [\"dist\"]` publishes `.d.ts.map` files pointing at a `../src/client.ts` that is not in the tarball, so go-to-definition fails on an unresolved path — worse than landing in the stub."
  - Steps: 1. Send a definition lookup from `Client` to `dist/client.d.ts`. 2. Follow the map back to the source in the library checkout. 3. Pack `dist` and send it to a consumer, leaving `src` behind. 4. Repeat the lookup from the consumer's editor and follow the map to an empty slot. 5. Include `src` in the next tarball and repeat the jump to the source line.
  - Numbers: §6.1 supplies 1 declaration, 1 map, and 1 target source file.
  - Nearest: `rebuilt-image-loses-its-index`. Here, the map ships and the file it points to is missing.

**Page faults**

- "The patch release that broke 1,900 builds and changed nothing at runtime" uses the number of dependent repositories. The case reports 1,180 CI failures.
- "**The emitter can only use names it can reference.** If a public signature's type is not exported the emitter must error or widen — the single most common way a library ships `any`." The same-file `Envelope` alias in §6.2 can be emitted as a local declaration and named in the public signature. Pitfall 1 repeats the error for `PaymentResult`. Dropping its `export` does not turn the return type into `Promise<any>`.
- "The last row is the one teams argue about: tightening a wrongly-`any` return is an improvement *and* breaks builds, so it goes in a major." That change is in the second-to-last row. The last row raises the minimum TypeScript version.
- "Run all four in the release job, against the tarball." `npm pack` creates the tarball. The `tsc` command shown checks a project against `dist`.

## generics_and_type_parameters/generics_and_type_parameters.md
**Clips**

- **the-fallback-joins-its-own-allowlist** (A)
  - Heading: 6.6 `NoInfer<T>` `[5.4]`
  - Idea: A fallback can join the inferred set before the checker tests whether it belongs.
  - Rests on: "`NoInfer<T>` marks a position as **non-inferential**: the argument there is still type-checked, but it contributes no candidate."
  - Steps: 1. Send red, yellow, and green tiles from the array to the inferred set. 2. Send a copy of the blue fallback tile into that set. 3. Move the original blue tile to the membership check, where its copy lets it pass. 4. Replay with `NoInfer` blocking the blue copy. 5. Send the original blue tile to the same check, where it stops.
  - Numbers: The example passes 3 colors and 1 fallback. The inferred set has 4 members before the fix and 3 after it.
  - Nearest: `rule-that-checks-nothing-stays-green`. Here the check runs, but the value under test first adds itself to the rule.

**Page faults**

- "When two arguments suggest different types for one parameter the checker picks a supertype, and the result can be wider than either." Section 6.3 shows `merge("a", 1)` rejecting `1` instead of picking a common supertype.
- "Neither file contained `any` or `as`." The case study shows `as Promise<T>` in `request` and `as AuditRecord` in `auditAll`.
- "The job ran in `steam` mode — falling through to `modes[0]` at runtime while the type said otherwise — for 41 minutes before anyone noticed." `modes.includes("steam")` is false, so the guard fails and the job runs in `batch`, the first entry. The inferred type only permits `steam` as a possibility.

## modules_resolution_and_package_exports/modules_resolution_and_package_exports.md
**Clips**

- **one-package-loads-two-pool-classes** (A)
  - Heading: 6.7 The dual-package hazard, concretely
  - Idea: An app and its ORM load separate builds of the same package, then fail when they hand a pool across the split.
  - Rests on: "`instanceof` is the loud failure."
  - Steps: 1. Send the app's import and the ORM's require toward the same package. 2. Route them to `index.mjs` and `index.cjs`. 3. Move a distinct `Pool` class into each loader's cache. 4. Send a pool from the ESM class to `orm.attach`. 5. Stop it at the ORM's identity check against the CJS class. 6. Send a plugin registration into the ESM registry and show the ORM's lookup return empty from the other registry.
  - Numbers: The example has 2 entry files, 2 class objects, and 1 pool handoff. The registry example adds 2 separate stores.
  - Nearest: `reload-leaves-the-old-class-behind`. Here two callers load separate entry points in the same process, and both copies keep receiving work.

- **a-deep-await-stops-require** (A)
  - Heading: 6.2 Which format is this file, and what may it say
  - Idea: A top-level `await` in a dependency stops a synchronous `require()` of the entire ESM graph.
  - Rests on: "On Node 24 and 26 `require()` of an ES module **does work** for a graph containing no top-level await, returning the module namespace object — so `require(\"./esm-only.mjs\")` gives you `{ z }`, never `z` itself."
  - Steps: 1. Send `require()` from the caller to the ESM entry and trace its dependency link. 2. Return the namespace to the caller. 3. Replay with an `await` marker in the dependency, leaving the entry unchanged. 4. Send the synchronous load error back to the caller. 5. Send `import()` down the same graph and hold the result until the dependency finishes. 6. Release the namespace to the caller.
  - Numbers: The page names Node 24 and 26. Use 1 entry and 1 dependency to show that a single top-level `await` is enough.
  - Nearest: `half-built-module-answers-the-import`. Here `require()` rejects the graph, while `import()` waits and returns the completed namespace.

**Page faults**

- "That is the library config: anything `nodenext` accepts, Node accepts." Section 6.4 itself shows that TypeScript `paths` can accept an alias that Node cannot resolve.
- "The extension always wins; `\"type\"` decides only the ambiguous `.js`/`.ts` cases, and no `package.json` at all resolves to CJS rather than to an error." Section 6.2 says `.mjs` is always ESM, so the no-`package.json` claim needs to be limited to ambiguous extensions.

## runtime_validation_and_parse_dont_validate/runtime_validation_and_parse_dont_validate.md
**Clips**

- **the-tag-sends-errors-down-one-branch** (A)
  - Heading: 6.5 Discriminated unions and refinements
  - Idea: A discriminator sends a malformed event to the one schema that can explain what the sender needs to fix.
  - Rests on: "`z.discriminatedUnion` reads the literal key first and tries exactly one member."
  - Steps: 1. Send a `keypress` event with the key `ab` into a plain union. 2. Pass the event through all three failing branches. 3. Gather the errors from each branch into one report. 4. Replay and route the event straight to `keypress` using its tag. 5. Return only the key-length error to the sender.
  - Numbers: The page defines 3 schemas and a 1-character key limit. The clip uses `ab`, an illustrative 2-character key, to fail that limit.
  - Nearest: `first-route-takes-the-payments-page`. Here the tag prevents unrelated branches from adding errors after the intended branch rejects the event.

- **a-fast-reject-sends-the-input-back-for-details** (A)
  - Heading: 6.10 Compiled schemas: `z.compile`, `.validate`, `z.withParser`
  - Idea: A compiled parser returns good data directly but sends bad data through the interpreted parser to build an error report.
  - Rests on: "On invalid input the generated code returns `INVALID` and the interpreted parser reruns to build the `ZodError`, so error output is identical."
  - Steps: 1. Send a valid player record through the compiled checks. 2. Move its parsed result straight to the caller. 3. Send a record with a bad score through the same checks. 4. Route the original record from the `INVALID` exit to the interpreted parser. 5. Return the error with the failing field marked.
  - Numbers: `Player` has 2 fields in the example. Show 1 pass for the valid record and 2 for the rejected record.
  - Nearest: `rough-list-then-exact-order`. Here a failed first pass sends the same record back for an explanation. A successful first pass ends the work.

**Page faults**

- "A plain `z.union` tries all three and, on failure, reports an `invalid_union` issue containing every branch's errors — for a 3-member union that is a 12-issue payload where 8 issues are noise about branches the input never intended." The branch count alone gives no issue count. The stated split also leaves `12 - 8 = 4` relevant issues, while the next sentence claims the selected branch reports 1. The page gives no input that accounts for the difference.

## structural_typing_and_assignability/structural_typing_and_assignability.md
**Clips**

- **an-extra-field-gets-through-via-a-binding** (A)
  - Heading: 6.1 Width subtyping, and why the error is about literals
  - Idea: The same extra field stops a direct object literal but travels through when the caller passes a variable.
  - Rests on: "Both calls pass an identical runtime value."
  - Steps: 1. Build two identical objects with `host`, `port`, and `ssl`. 2. Send the first object directly from the call site to the checker. 3. Let `host` and `port` match, then stop the object at the extra-field check. 4. Move the second object into `raw` before sending it to the checker. 5. Match the two required fields again and pass the whole object through, with `ssl` still attached.
  - Numbers: `Config` requires 2 fields. Both objects supply 3, including `port: 5432` and the extra `ssl: true`.
  - Nearest: `extra-file-slips-past-an-open-rule-list`. Here the required shape stays fixed. Passing through a variable changes which check runs.

**Page faults**

- "// compiles clean; keepAliveMs is undefined at runtime" contradicts the declared `ServerOptions`. `keepAliveMs` is required, and `opts` only has `keepAliveMS`. Passing a variable skips the excess-property check, but the missing required field still fails.
- "`$18.40` was recorded as `18` cents." The shown `toCents` returns `m.amount` unchanged, so `refund` receives `18.4`. The shown stub neither rounds nor records it.
- "Type-check time rose from 4.1s to 4.3s, and the emitted JavaScript was byte-identical." The brands erase, but `Math.round(d * 100)` and the call to `dollarsToCents` change the emitted JavaScript.

## template_literal_types_and_type_level_programming/template_literal_types_and_type_level_programming.md
**Clips**

- **route-parameters-become-handler-fields** (A)
  - Heading: 6.2 Parsing a route
  - Idea: The checker peels parameter names from a route and gives the handler a field for each name.
  - Rests on: "Two nested conditionals do all the work: the outer one finds a parameter, the inner one finds where that parameter's name ends."
  - Steps: 1. Feed `/users/:id/posts/:postId` into the first matcher. 2. Strip the prefix through the first colon and send `id/posts/:postId` to the slash matcher. 3. Move `id` into a field card and feed `posts/:postId` back into the first matcher. 4. Strip the next prefix and move `postId` into a second field card. 5. Join the two cards and pass the resulting shape into `req.params`.
  - Numbers: The example has 2 colon markers and produces 2 fields, `id` and `postId`.
  - Nearest: `placeholder-split-across-two-chunks`. Here the checker cuts names out of one route and assembles handler fields from them.

- **one-emoji-hits-two-length-counters** (A)
  - Heading: 6.3 Splitting, and walking a string one character at a time
  - Idea: A one-character limit lets an emoji through the checker but rejects it at runtime when the two sides count different units.
  - Rests on: "TypeScript 7.0 infers template placeholders by Unicode code point, the way `for...of` iterates a string."
  - Steps: 1. Send copies of the same emoji to the checker and runtime lanes. 2. Move the whole emoji into one slot in the checker lane. 3. Move its two UTF-16 units into separate slots in the `.length` lane. 4. Send both counts to gates with a one-unit limit and watch the runtime gate stop its copy. 5. Replace the runtime counter with spread iteration and pass the whole emoji through one slot.
  - Numbers: The page's `😀` example has 1 code point and 2 UTF-16 units. Spread iteration returns 1 element.
  - Nearest: `bytes-have-no-borders`. Here the full string reaches both counters, and the choice of counting unit makes the gates disagree.

**Page faults**

- "Two things make this work and both are easy to lose." The following claim that `Params<string>` resolves to `Record<string, string>` contradicts the shown conditional. `string` does not match the required colon pattern, so the code takes the `{}` branch.
- "That is level 2 territory and defensible." The shown `CamelCase` calls itself on the remainder. The page defines level 2 as one destructuring step and puts string recursion in level 3.
- "The honest accounting: `Add<600, 600>` is one addition a CPU does in under a nanosecond, and here it is 1,200 type instantiations that then fail." The code builds two 600-element tuples independently and then joins them. Neither recursive chain reaches the stated ceiling of about 1,000. The length `1,200` is read after the join.
- "The FIX is not a cleverer type — it is a **weaker** type plus four words of runtime code." The next sentence says the fix catches `"1.4.x"` at the boundary, but the `${number}` slot rejects `x` at compile time. The shown `IsNum` also does no tuple arithmetic, despite the comment above it.
- "Total instantiations cap around 5,000,000 for the whole program." The case study reports 8.7 million for a build. Its own numbers rule out a 5-million whole-program cap.
- "// union from 96,768 to 108,864 and past the checker's 100,000-constituent limit." The prose products are correct for `9 × 14 × 96 × 8` and `9 × 14 × 96 × 9`. The code comments, with each `more` count added to the explicit literals, give 10 surfaces, 15 verbs, and 97 entities, for 116,400 before the change and 130,950 after.

## testing_typed_code/testing_typed_code.md
**Clips**

- **the-missing-error-fails-the-test** (A)
  - Heading: 6.2 `@ts-expect-error` as an assertion
  - Idea: An expected compile error keeps a negative test green until a type change lets the bad call through.
  - Rests on: "Each comment asserts that the line below it fails to compile."
  - Steps: 1. Send the `ftp` call into `connect` with its `@ts-expect-error` directive waiting beside it. 2. Route the rejection to the directive and clear both from the report. 3. Widen the parameter to `string` and replay the same call. 4. Let the call pass, leaving the directive waiting with no rejection to consume. 5. Send the unused-directive error from the checker to the failed build.
  - Numbers: The example starts with 2 allowed protocol literals, `http` and `https`. Follow 1 negative call at port `21`. Its original error disappears and 1 unused-directive error takes its place.
  - Nearest: `planted-bug-survives-a-weak-test`. Here the test fails because a previously expected error disappears.

**Page faults**

- "`expectTypeOf(x).toEqualTypeOf<Whatever>()` where `x` is `any` passes for every `Whatever`." Section 6.1 says the same exact comparison catches `any[]` in place of `User[]`. An exact comparison distinguishes bare `any` from a concrete type too.
- "The fixed form fails at `tsc` time with `Property 'refund' is missing in type ...`, which is the failure you want." The displayed fixed object supplies `refund`. The old stub lacks it. A function that ignores the added second argument can still be assignable, so this example does not prove that the typed mock catches the `idempotencyKey` change.
- "With `declaration: true`, the emitter cannot name a type it cannot reference from the declaration file, so it widened the method's return to `any`." Removing `export` from a local alias does not make it unnameable within the declaration file. The emitter can retain the alias there without exporting it. The shown edit does not explain the reported `any`.
- "TSTyche 8.0.0 (2026-12-18, Node 24 or later) supports 7.1 and excludes 7.0 from its peer range." The table pairs that exclusion with `"target": ">=5.6"`, a range that also includes 7.0. The range itself does not express the separate 7.0 leg.

## the_typescript_compiler_and_type_performance/the_typescript_compiler_and_type_performance.md
**Clips**

- **declarations-bypass-the-check-but-still-shape-calls** (A)
  - Heading: 6.8 `skipLibCheck` — what it really skips
  - Idea: A declaration skips its own check but still supplies types to the checker at each call site.
  - Rests on: "It does **not** skip parsing them, and it does **not** stop them being used: every type you import from a dependency is still resolved, still used for inference, still enforced at your call sites."
  - Steps: 1 Feed the same declaration into two parsers. 2 Send one parsed copy through the declaration check and catch the misspelled option type. 3 Route the other copy around that check into the type store. 4 Send a call to `init` to the call-site checker. 5 Pull its signature from the store and show the misspelled type leave the argument unchecked.
  - Numbers: Two settings and one misspelled `Optoins` type from §6.8.
  - Nearest: `the-declaration-drops-the-empty-result`. Here the faulty declaration reaches the consumer because a check was bypassed. The declaration emitter plays no part.

- **the-unchanged-declaration-stops-the-rebuild** (A)
  - Heading: 6.10 Incremental builds and project references
  - Idea: A project rebuilds after a private edit, but the rebuild stops at its boundary if its public declarations match.
  - Rests on: "`tsc --build` then walks `references`, checks each project at most once, and skips any project whose inputs and whose dependencies' outputs are unchanged."
  - Steps: 1 Send an edit into `core`. 2 Move its rebuilt declaration beside the saved one. 3 Overlay the matching declarations and stop the rebuild before `ui`. 4 Send a public signature edit into `core`. 5 Show the declarations fail to match and send the rebuild on to `ui`.
  - Numbers: `core` and `ui` come from the example config. Their dependency is illustrative. Two edits show the two outcomes.
  - Nearest: `source-edit-busts-the-install-layer`. Here a project reruns and its unchanged output stops the next project from running.

**Page faults**

- "94,118 lines producing 61.9M instantiations is 658 per line, twenty times the healthy ratio, with `Files` and `Lines of Library` both normal." The baseline in §6.6 is 1,904,220 ÷ 198,431 ≈ 9.6 per line. 658 ÷ 9.6 ≈ 68.5, rather than 20.
- "`Lines of Library`" is said to mean "`skipLibCheck` is off or a dependency ships an enormous `.d.ts`" when it reaches millions. §6.8 says the flag still parses the same declaration files. Turning it on leaves their line count unchanged.
- "38 x 214 = 8,132 constituents, re-derived at all 119 call sites." `StyleProps` has 38 union members, each with 214 optional token properties. The product counts property slots across the members. The shown `styled` takes the same declared `StyleProps` at each call and has no type parameter to instantiate.

## typed_javascript_and_jsdoc/typed_javascript_and_jsdoc.md
**Clips**

- **two-overloads-fall-out-before-publish** (A)
  - Heading: Upgrading a JSDoc-typed SDK to TypeScript 7.0
  - Idea: When the compiler skips overload tags on an arrow function, two distinct call paths become one broad signature in the published declaration.
  - Rests on: "On 6.0, `dist/request.d.ts` held two `export function get(...)` signatures."
  - Steps: 1 Feed the same `get` source into both compilers. 2 Move both overload cards into the 6.0 declaration. 3 Send a plain URL call and a `json: true` call through their own cards. 4 Let both cards fall away at the 7.0 arrow function and emit the implementation signature alone. 5 Send the same calls through the shared card and show both receive the broad result.
  - Numbers: The case study gives two overloads on 6.0 and one implementation signature on 7.0.
  - Nearest: `the-declaration-drops-the-empty-result`. Here two call shapes lose their link to their own result types when both overloads disappear.

**Page faults**

- "The overload change made no error in the library and would have broken its consumers." The same case study counts 33 overload errors inside the SDK.
- "a typo in a key is still an error." The example uses `Record<string, number>`, which accepts any string key. It catches `pro: "100"` because the value is a string.

## typescript_at_runtime_node_deno_bun/typescript_at_runtime_node_deno_bun.md
**Clips**

- **spaces-keep-the-error-pin-in-place** (A)
  - Heading: Why the whitespace trick matters for a stack trace
  - Idea: The stripper fills type spans with spaces so a stack-trace pointer lands at the same source position.
  - Rests on: "Because the replacement is length-preserving, every offset in the stripped output equals the offset in your source"
  - Steps: 1 Put the source and a working copy on aligned grids. 2 Pin the `{` in both rows. 3 Pull the two type spans out of the working copy and let the brace slide left. 4 Rewind and fill the spans with spaces so the brace stays put. 5 Move a position marker from the stripped row straight to the matching source cell.
  - Numbers: Line 42 in the diagram. The source spans `: number` and `: Promise<Receipt>` take 8 and 18 columns.
  - Nearest: `few-header-bytes-shift-every-chunk`. Here blank space preserves downstream positions so a pointer can cross between two versions of a line.

- **the-emitter-retargets-the-import** (A)
  - Heading: 6.9 Relative `.ts` specifiers: `allowImportingTsExtensions` and `rewriteRelativeImportExtensions` `[5.7]`
  - Idea: The source import leads to `math.ts`, and emit redirects the copied import to the `math.js` it writes.
  - Rests on: "Both `node src/app.ts` and `node dist/app.js` then run the same import graph."
  - Steps: 1 Send the source import arrow from `app.ts` to `math.ts`. 2 Feed both files into `tsc`. 3 Move the two `.js` files into `dist/`. 4 Move the emitted import arrow to `math.js` as its suffix is rewritten. 5 Run both entry points and follow each arrow to its own copy of `math`.
  - Numbers: Two source files from the §6.9 example, two emitted files, and one relative import.
  - Nearest: `the-map-points-outside-the-tarball`. Here emit changes a runtime import and writes its target at the same time.

- **the-test-loader-builds-what-production-cannot-strip** (A)
  - Heading: The enum that survived every test and killed the deploy
  - Idea: Tests run code the loader creates from the enum, while production stops at the same source because its loader can only strip types.
  - Rests on: "Nothing in the pipeline ever loaded that file the way production would."
  - Steps: 1 Split the refund module between CI and production. 2 Pass the CI copy through `tsc --noEmit`. 3 Send it through the test loader, which builds the enum object. 4 Send the production copy through the strip-only loader, where the enum stops it before startup. 5 Remove the test hook and show the same file stop during tests, before deployment.
  - Numbers: 640 tests and three enum members from the case study.
  - Nearest: `planted-bug-survives-a-weak-test`. Here the test loader generates code that the production loader cannot generate.

**Page faults**

- "Only the first row reads more than one file at a time, and only the first row can fail on a type." The bundling row combines modules into output chunks and catches unresolved imports. That requires following imports across files.
- "Rows one, two and four are the same transform with different packaging" conflicts with §6.2. A build can generate an enum object, while strip-only Node rejects the enum.

## typescript_for_node_and_backend_services/typescript_for_node_and_backend_services.md
**Clips**

- **the-error-arrives-empty** (A)
  - Heading: 6.5 Errors that survive JSON
  - Idea: JSON leaves the built-in error's details behind, while an explicit error payload carries them to the client.
  - Rests on: "`Error`'s `message` and `stack` are non-enumerable own properties, so:"
  - Steps: 1 Send a declined payment into two response paths. 2 On the first path, move the `Error` into the JSON serializer. 3 Leave its message and stack behind and send `{}` to the client. 4 On the other path, pull `detail` from `DomainError` and send its code through the status lookup. 5 Send the status and all three payload fields to the client, which can now read whether to retry.
  - Numbers: `402` and the three fields `code`, `reason`, and `retryable` come from §6.5.
  - Nearest: `only-the-name-crosses-the-wall`. Here JSON's property rules empty the first response, and sending an explicit payload carries the fields across.

**Page faults**

- "so `r.warehouse` was `undefined` on every row from every other partner sending the documented shape." The quoted payload contains `"warehouse":"eu-west"`. It is the documented `warehouseId` payload that leaves `r.warehouse` undefined. For that payload, `WAREHOUSES[r.warehouse].id` throws during `.map()`, before the insert starts or the route can send `202`. The early `202` needs a separate request that reaches the insert.
- "Any one of the four closes the incident; the codebase had none." The restart alert only detects a symptom. Moving environment assertions into `config.ts` changes neither the import body nor the unawaited insert.
- "One declaration produces the validator, the handler's static type, and a compiled response serialiser worth roughly 2x `JSON.stringify` throughput." The Fastify example registers only `schema.body`. It supplies no response schema to compile a response serializer from.

## typescript_fundamentals_and_tsconfig/typescript_fundamentals_and_tsconfig.md
**Clips**

- **the-import-brings-the-excluded-file-back** (A)
  - Heading: How the file set is really computed
  - Idea: `exclude` removes a file from the seed list, but an import can bring it into the program later.
  - Rests on: "`exclude` filters the seed and nothing after it, which is why excluding an imported file changes nothing."
  - Steps: 1 Send `src/index.ts` and `src/legacy/parser.ts` toward the program. 2 Drop the legacy file at the `exclude` filter. 3 Let `index.ts` enter and follow its import arrow. 4 Bring the same legacy file in along that arrow. 5 Send the checker to the legacy file and attach the error there.
  - Numbers: Two files, one exclusion, one import, and `TS7006` from Pitfall 1.
  - Nearest: `extra-file-slips-past-an-open-rule-list`. Here the filter does remove the file from one route. The import then brings it in through a second route.

- **one-child-alias-replaces-the-map** (A)
  - Heading: `extends` resolution and the shallow merge
  - Idea: A child config can override one ordinary compiler option, but adding one `paths` entry replaces the parent's whole alias map.
  - Rests on: "a whole `paths` object from a base is discarded the moment the child declares its own."
  - Steps: 1 Move the parent's options and alias map into the merged config. 2 Swap in the child's `outDir` and leave the other option cards in place. 3 Slide in the child's alias map and push out the entire parent map. 4 Follow an import using the child alias to its file. 5 Follow an import using a former parent alias to the empty slot.
  - Numbers: One parent with two aliases and one child with one alias are illustrative. The `outDir` override comes from the §4.3 example.
  - Nearest: `delta-rule-rewrites-one-key-and-leaves-the-rest`. Here replacing one outer key removes every entry in the old inner map.

**Page faults**

- "`strict` and its 8 members" conflicts with the nine flags listed in §6.3. The migration order there also counts only eight flags and puts `strictPropertyInitialization` among the early flags even though its row says it needs `strictNullChecks`.
- "Type information flows only through `.d.ts` files." §6.7 also describes checking JavaScript source via JSDoc. The types in that case come from `.js` comments.
- "`exactOptionalPropertyTypes` matters wherever absent and undefined differ at runtime" lists `JSON.stringify` as an example. For the object shown, both `JSON.stringify({})` and `JSON.stringify({ name: undefined })` return `"{}"`.
- "The 612 `noUncheckedIndexedAccess` errors contained 4 genuine crash sites, one the reconciliation path above" credits the wrong flag. The shown path calls `Map.get`, which already returns `Entry | undefined` once `ledger` is typed. The missing check follows from `strictNullChecks`.
- "`const enum Level { Low }`" is marked "also rejected under isolatedModules". The shown enum is local. The restriction applies to references to ambient const enums, and the snippet contains no such reference.

## typescript_in_large_codebases/typescript_in_large_codebases.md
**Clips**

- **four-apps-check-the-same-source** (A)
  - Heading: 6.8 Live types: a custom `exports` condition that points at `src`
  - Idea: One source file enters each app's checker and can pass in one app but fail in another.
  - Rests on: "`core/src` becomes part of every importing program, so with four apps importing `core`, its source is checked four times and nothing is skipped."
  - Steps: 1. Send four app imports to the `core` export map. 2. Route each import to `core/src`. 3. Slide a copy of the same source into each app's checker. 4. Feed the copy with the untyped `x` through `core`'s own checker, where it passes, then through `web`'s checker, where it stops. 5. Replay with project references and send one emitted declaration from `core` to all four apps.
  - Numbers: Four apps and four source checks come from §6.8. The `web` check reports `TS7006`.
  - Nearest: **two-type-copies-force-a-structural-walk**. Here one source file enters four independent checkers, and the receiving app's settings can change the result.

**Page faults**

- "One public entry per package, everything else unreachable:" The example exposes two public specifiers, `.` and `./styles.css`.

## typescript_patterns_and_antipatterns/typescript_patterns_and_antipatterns.md
**Clips**

- **the-builder-needs-both-steps** (A)
  - Heading: 6.5 Builders, `this` types, and where phantom parameters stop being readable
  - Idea: A builder with only `host` can pass a one-way type check, but a check in both directions blocks it until `db` has run.
  - Rests on: "The version that tracks *which* steps have run accumulates a union of step names in a phantom type parameter, and `build` constrains `this` against it:"
  - Steps: 1. Move the builder through `.host()` and slide a `host` card into it. 2. Send it to `build`, which expects `host` and `db`. 3. With the plain field, slide the builder's single card into the matching slot and let the call through. 4. Replay with the function field and send both expected cards back toward the builder. 5. Stop the `db` card at the missing slot. 6. Run `.db()`, then pass the cards in both directions and let the call through.
  - Numbers: Two required steps, `host` and `db`. The incomplete call reports `TS2684`.
  - Nearest: **order-waits-until-the-box-is-full**. Here a one-way check lets an incomplete builder through, and the reverse check exposes the missing step.

- **the-refund-needs-a-unit-conversion** (A)
  - Heading: The payments service that trusted itself
  - Idea: A refund amount crosses from minor units to major units unchanged until distinct types force it through a conversion.
  - Rests on: "The webhook delivered `amount` in minor units, as Stripe always has, and the refund path treated it as major."
  - Steps: 1. Send a webhook with `4900` minor units into the refund path. 2. Slide the unchanged number into the major-unit input and send £4,900 out. 3. Replay and attach a `Minor` tag at the parser. 4. Stop the tagged amount at the refund input. 5. Route it through `toMajor`, then send £49.00 through the refund input.
  - Numbers: The case gives a £49.00 order and two £4,900 refunds. Each refund was 100 times the order total. `toMajor` divides by 100.
  - Nearest: **ttl-unit-expires-too-soon**. Here the wrong unit stops at a type boundary, and an explicit conversion lets the amount pass.

**Page faults**

- "a widening instruction" describes `as const` backwards. It prevents literal widening.
- "Four nodes, five edges." The `Result` type lists four variants and defines no transitions. The diagram instead says "a 5-member tagged union -> 5 states", while the fixed `State` has four tags and two forms of `failure`, with and without `retryAt`.
- "Assign an `unknown` anywhere and the compiler stops you at that line, fix local." An assignment to an `unknown` target succeeds. The page's own `getJson` also returns `unknown`.
- "Assign an `any` and the target becomes unchecked, silently, along with everything it flows into" conflicts with `parseWebhook`. Its `any` return expression passes unchecked, but callers still get the declared type `RefundEvent`.
- `const parsed: User = UserSchema.parse(row);` cannot produce the shown `createdAt: Required` error with the page's schema. `UserSchema` checks `id` and `email`. Its output lacks `createdAt`, so the assignment to the shown `User` fails at compile time.
- "It found three assertions." The case shows one explicit assertion and an unchecked return from `any`. It also says "The `as string` was unrelated to the incident". The refund error came from treating minor units as major units.
- "with 0 uses of `any` in its own source" conflicts with the case's own `parseWebhook(body: any)`.

## unions_narrowing_and_exhaustiveness/unions_narrowing_and_exhaustiveness.md
**Clips**

- **branches-bring-their-types-back-together** (A)
  - Heading: 6.2 The flow graph, joins, and assignment narrowing
  - Idea: A read after a branch gets the type possibilities that reach it from all incoming paths.
  - Rests on: "The checker attaches a flow node to every reference and walks backwards to the declaration, applying each condition it passes."
  - Steps: 1. Send `string`, `number`, `null`, and `boolean` cards from `v` to the first check. 2. Peel `null` off into the early return. 3. Put a `number` card in `out` for its initial `0`. 4. Send the remaining cards down three branches and have each assignment replace `out`'s card on that path. 5. From the final read, trace back to those assignments and bring their cards to the join. 6. Stack the two `number` cards together and send `number` and `string` to the final check.
  - Numbers: Four input types, three assignment paths, and two distinct types at the join, all from `describe`.
  - Nearest: **the-tag-sends-errors-down-one-branch**. Here several paths feed one read, where the checker joins the types that survive.

- **the-new-case-reaches-every-empty-default** (A)
  - Heading: 6.4 Discriminated unions and exhaustiveness with `never`
  - Idea: One added union member reaches the `never` check in every switch that handles only the old members.
  - Rests on: "The `never` assignment is the whole trick: in the `default`, `s` holds whatever the cases did not remove."
  - Steps: 1. Send a copy of each shape card into each switch. 2. Slide each card out through its matching case, leaving `default` empty. 3. Add a fourth shape at the shared type and send its copies to the switches. 4. Let each copy pass the old exits and stop at the `never` check. 5. Open a matching exit in one switch and clear only that switch's error.
  - Numbers: §6.4 starts with three shapes and adds a fourth. The checkout case adds a fifth state and reports 11 errors in 11 files.
  - Nearest: **the-tag-sends-errors-down-one-branch**. Here one type edit sends a leftover member to several separate compile-time checks.

**Page faults**

- "a value of that type is a member of exactly one of them at runtime" fails for overlapping members. `{ id: "", name: "" }` satisfies both `{ id: string }` and `{ name: string }`.
- "A union member set shrinks, it never merges." §3 also says "a join point unions the incoming narrowings." In `describe`, the join brings `string` and `number` together.
- "Adding a fifth state fails every `switch` that omits it." A switch needs an exhaustiveness check or another check that catches the missing path. An ordinary switch can omit it.
- "it flows to and from every node including `never`" conflicts with the table's `never` row. The checker rejects `const n: never = anyVal`.
- "The reset is not specific to `await`: any call the checker cannot prove leaves `s.token` untouched does it, because a mutable property is shared state." The checker keeps the narrowing in the shown `use` after `await audit()`. The comment predicting `TS18047` is wrong.
- "`asserts v is T` narrows for the **remainder of the enclosing scope** rather than inside a block" overstates the effect. If the assertion runs only in one branch, the narrowing can be lost when that branch joins a path that skipped it.
- "a function-typed parameter all lose it." A parameter with an explicit assertion signature can be called to narrow the argument.
- `function ok(x: string | null) { return x !== null && x.length > 0; }` returns `false` for `""`, which is a string. It infers `boolean`, so the comment "`x is string — fires`" is wrong.
- `const a = (x: string | null) => { const t = x !== null; return t; };` can infer `x is string`. The local `const` preserves the condition.
- "a refunded order lands here and is shipped again" conflicts with `nextAction`. With the shown `paid: true, shipped: true, refunded: true`, the function returns `"close"`. The separate `isShippable` guard checks only `paid`, so it accepts that order.
