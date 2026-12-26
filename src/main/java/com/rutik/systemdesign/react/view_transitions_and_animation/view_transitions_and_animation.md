# View Transitions and Animation

---

## 1. Concept Overview

React commits a state change in one synchronous step. When `open` flips from `true` to `false`, the commit phase removes the panel's DOM node in the same task, and the browser never paints a frame in which the panel is leaving. That is the root of every animation problem in React. An exit animation needs the old element to stay on screen after the state says it is gone. A layout animation needs the element's geometry from before the commit and after it, but React hands you only the after, in `useLayoutEffect`. Most animation code in React works around those two limits.

There are two families of workaround. The first keeps the old element alive inside React. A presence component such as Motion's `AnimatePresence` holds a removed child in its own state, plays an exit animation, and then lets React delete it. The second takes a picture. The browser View Transition API captures the old pixels before the DOM changes, lets the DOM change at once, and then animates from the picture to the new state. React 19.3 (released 2026-09-09, patch 19.3.1) made `<ViewTransition>` and `addTransitionType` stable, so React itself now calls `document.startViewTransition` around its own commit and decides which elements animate.

`<ViewTransition>` links animation to update priority. It animates only updates React already treats as non-urgent: a `setState` inside `startTransition`, a `<Suspense>` reveal, and the catch-up render of `useDeferredValue`. A keystroke or a checkbox commits with no animation, because a 250 ms cross-fade on something the user is aiming at reads as lag. This is why the module sits beside [Concurrent Rendering and Transitions](../concurrent_rendering_and_transitions/concurrent_rendering_and_transitions.md), whose §6.10 introduces the component, and beside [Suspense and Error Boundaries](../suspense_and_error_boundaries/suspense_and_error_boundaries.md), whose §6.8 owns the reveal pattern `update="auto" default="none"`.

The section's own version notes record that React 19.2 changed the `useId` prefix to `_r_` "for View Transitions compatibility". This module explains the reason. A generated id must be a valid CSS identifier to work as a `view-transition-name`, and the old prefixes `:r:` and `«r»` were not.

Ownership is split on purpose. [CSS Animation and Motion](../../frontend_platform/css_animation_and_motion/css_animation_and_motion.md) owns the browser side: the compositor, `@keyframes`, the Web Animations API, the View Transition pseudo-element tree, and the WCAG criteria for motion. This module owns the React side: why unmounting fights animation, how `<ViewTransition>` chooses an animation from a fiber change, how a list animates when its render can be interrupted, FLIP inside a reconciled tree, and `prefers-reduced-motion` as a decision your components make.

---

## 2. Intuition

> **One-line analogy**: a view transition is a stage crew working behind a curtain. A photographer takes a picture of the set, the curtain drops, the crew rearranges everything at once, and the audience watches the picture dissolve into the new set.

**Mental model**: in React, the hard part of an animation is not the motion. The hard part is the moment. Every animation needs a frame in which the old state still exists on screen, and React's commit does not give you that frame. Presence libraries buy the frame by delaying the deletion. `<ViewTransition>` buys it by photographing the old state, so the deletion can happen on time.

**Why it matters**: the failure has a familiar shape. A designer asks for a modal that fades out. An engineer writes `{open && <Modal />}`, adds a CSS `transition: opacity 200ms`, and nothing happens on close, because the node is gone before any style can change. The usual fix is a `setTimeout(close, 200)` that holds the state, which then breaks the first time a user clicks twice in 200 ms.

**Key insight**: `<ViewTransition>` does not animate DOM elements. It animates images of them. That one fact explains its strengths and its limits. An unmounted element can exit, because its picture survives. A route can morph a thumbnail into a hero image, because two pictures can be interpolated. But a child inside the picture cannot move by itself, so each element that needs its own motion needs its own `<ViewTransition>` boundary.

---

## 3. Core Principles

- **Commit is atomic and immediate.** React removes a node in the same task as the state change. An exit animation must either hold the node in React state or capture its pixels first.
- **Animation follows priority.** `<ViewTransition>` activates only for Transitions, Suspense reveals and `useDeferredValue` catch-up renders. An urgent update never animates.
- **React owns `startViewTransition`.** In a 19.3 app, React calls the browser API around its commit. Your own call is interrupted by React's, and a `flushSync` in the middle skips the transition.
- **Names are global.** A `view-transition-name` must be unique among elements on screen at snapshot time. A duplicate makes the browser abort the whole transition, not only the duplicate pair.
- **Placement decides the trigger.** A `<ViewTransition>` activates enter and exit only when no DOM node sits between it and the inserted or deleted subtree.
- **One event per boundary per Transition.** `share` takes precedence over `enter` and `exit`. Nested boundaries receive a mutation instead of their parent.
- **React does not apply reduced motion for you.** CSS rules on the pseudo-elements cover class-based animations. JavaScript in `onEnter` and its siblings must check the preference itself.
- **Pictures, not elements.** A snapshot is moved, scaled and cross-faded as one image. Add boundaries where a child must move on its own path.

---

## 4. Types / Architectures / Strategies

### 4.1 Five ways to animate in React

| Technique | Exit animation | Layout change | Priority-aware | Main cost |
|-----------|----------------|---------------|----------------|-----------|
| CSS `transition` on a class or style change | No, the node is already gone | No | No | Works only while the element stays mounted |
| FLIP in `useLayoutEffect` with the Web Animations API | No | Yes, per element | No | You store rects across commits and own the interruption logic |
| Presence library (Motion `AnimatePresence`) | Yes, holds the node in state | Yes, with the `layout` prop | No | Bundle size, and the removed child stays in the tree during the exit |
| `<ViewTransition>` `[19.3]` | Yes, from a snapshot | Yes, per boundary | Yes | DOM only, snapshot-based, needs browser support |
| Manual `document.startViewTransition` with `flushSync` | Yes | Yes | No, forces a synchronous render | Fights React's own call in 19.3 and blocks the main thread |

The last row was the standard pattern before React 19.3. It still works in a plain DOM app, but in a React 19.3 tree it competes with React's call and forces a synchronous render that cannot be interrupted.

### 4.2 The four triggers of `<ViewTransition>`

| Trigger | What causes it | Class prop | Event prop |
|---------|----------------|------------|------------|
| enter | The boundary is the first component inserted in this Transition | `enter` | `onEnter` |
| exit | The boundary is the first component deleted in this Transition | `exit` | `onExit` |
| update | React mutates DOM inside the boundary, or a sibling changes its size or position | `update` | `onUpdate` |
| share | A named boundary is deleted and another with the same name is inserted in the same Transition | `share` | `onShare` |

`default` sets the value for every trigger not listed. If `default` is `"none"`, every trigger is off unless you name it.

### 4.3 What a class prop accepts

| Value | Meaning |
|-------|---------|
| `"auto"` | The browser's default cross-fade. This is the default for every trigger |
| `"none"` | No animation for this trigger |
| `"slide-up"` (any class name) | React adds this View Transition class, and CSS targets it with `::view-transition-new(.slide-up)` |
| `{ "nav-forward": "slide-left", default: "none" }` | Picks a class by Transition Type, with a fallback when no type matches |

### 4.4 Animation libraries, by what they keep in React

| Library | Model | Use when |
|---------|-------|----------|
| Motion (`motion/react`) | Holds exiting children in `AnimatePresence`, FLIP-based `layout` and `layoutId` | Spring physics, gestures, animations that must reverse mid-flight |
| React Spring (`@react-spring/web`) | Spring values outside React's render cycle | Physics-driven values such as drag and pull-to-refresh |
| AutoAnimate (`@formkit/auto-animate`) | A `useAutoAnimate` ref that animates add, remove and move on one parent | A list that needs motion with no design input |
| `<ViewTransition>` | Browser snapshots driven by React's commit | Route changes, shared elements, Suspense reveals, list reorders tied to Transitions |

---

## 5. Architecture Diagrams

### What happens inside one animated commit

```mermaid
sequenceDiagram
    autonumber
    participant R as React commit
    participant B as Browser
    participant C as Your callbacks
    R->>R: getSnapshotBeforeUpdate runs
    R->>B: startViewTransition, old pixels captured
    B->>R: updateCallback starts
    R->>R: DOM mutations<br/>and useInsertionEffect
    R->>R: wait for fonts,<br/>then layout effects and refs
    R->>R: wait for pending navigation,<br/>measure layout
    B-->>R: ready promise resolves
    R->>R: remove the temporary<br/>view-transition-name styles
    R->>C: onEnter, onExit, onUpdate or onShare
    B-->>R: finished promise resolves
    R->>C: useEffect callbacks run
```

`useLayoutEffect` runs inside the update callback, while the browser holds the old snapshot on screen. `useEffect` waits until the animation has finished, so an effect that starts a fetch or a timer runs after the motion and not during it.

### Which updates animate

```mermaid
flowchart LR
    classDef inC fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    classDef yesC fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef noC fill:#2c313a,stroke:#e06c75,color:#abb2bf
    classDef qC fill:#2c313a,stroke:#61afef,color:#abb2bf

    U(["state update"]):::inC --> Q{"how was it<br/>scheduled?"}:::qC
    Q -->|"plain setState"| N1(["commits at once<br/>no animation"]):::qC
    Q -->|"startTransition"| Y(["ViewTransition<br/>activates"]):::yesC
    Q -->|"Suspense reveal"| Y
    Q -->|"useDeferredValue<br/>catch-up"| Y
    Y --> F{"flushSync or popstate<br/>during the sequence?"}:::qC
    F -->|"yes"| N2(["animation skipped"]):::qC
    F -->|"no"| A(["snapshot and animate"]):::yesC
```

Two exits from the green path cause most "it animates in one place but not another" reports. A `flushSync` inside the sequence skips the transition, and a browser Back button navigation runs through `popstate`, which must finish synchronously.

### How React picks the trigger for one boundary

```mermaid
flowchart LR
    classDef qC fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef shC fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef enC fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef exC fill:#2c313a,stroke:#e06c75,color:#abb2bf
    classDef upC fill:#2c313a,stroke:#e5c07b,color:#abb2bf

    S{"named, and a same-name<br/>boundary on the other side?"}:::qC -->|"yes, both in viewport"| SH(["share"]):::shC
    S -->|"no"| I{"inserted in<br/>this Transition?"}:::qC
    I -->|"yes"| EN(["enter"]):::enC
    I -->|"no"| D{"deleted in<br/>this Transition?"}:::qC
    D -->|"yes"| EX(["exit"]):::qC
    D -->|"no"| M{"DOM inside mutated,<br/>or box moved?"}:::qC
    M -->|"yes"| UP(["update"]):::upC
```

Only one event fires per boundary per Transition, and `share` wins over `enter` and `exit`. A pair also falls back to plain enter and exit when either side is outside the viewport.

### Two ways to keep an exiting element on screen

```mermaid
flowchart LR
    classDef stC fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    classDef keepC fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef snapC fill:#2c313a,stroke:#c678dd,color:#abb2bf
    classDef endC fill:#2c313a,stroke:#98c379,color:#abb2bf

    X(["open becomes false"]):::stC --> K1(["presence keeps<br/>the child in state"]):::keepC
    K1 --> K2(["exit animation runs<br/>on the live node"]):::keepC
    K2 --> K3(["animation ends,<br/>child removed"]):::endC
    X --> S1(["browser captures<br/>old pixels"]):::snapC
    S1 --> S2(["React deletes<br/>the node at once"]):::snapC
    S2 --> S3(["the picture fades<br/>over the new state"]):::endC
```

The top path keeps a real node, so it can respond to a hover or reverse when the user clicks again. The bottom path deletes on time, so the React tree, focus and accessibility tree are already correct while the picture fades.

<!-- clip the-picture-leaves-after-the-node -->

### FLIP inside a reconciled tree

```mermaid
sequenceDiagram
    autonumber
    participant L as Layout effect
    participant M as Rect store, a ref
    participant D as DOM node
    Note over L,D: Commit N has finished
    L->>D: read getBoundingClientRect, this is Last
    L->>M: read the rect saved after commit N-1, this is First
    L->>D: apply transform First minus Last, Invert
    L->>D: element.animate to transform none, Play
    L->>M: save Last for commit N+1
    Note over L,D: The browser paints only after the layout effect returns
```

The browser paints after `useLayoutEffect` returns, so the inverted transform and the first animation frame land together. A `useEffect` version paints one frame at the new position first, which shows as a flicker.

### The reduced-motion decision in a React tree

```mermaid
flowchart LR
    classDef qC fill:#2c313a,stroke:#61afef,color:#abb2bf
    classDef cssC fill:#2c313a,stroke:#98c379,color:#abb2bf
    classDef jsC fill:#2c313a,stroke:#e5c07b,color:#abb2bf
    classDef libC fill:#2c313a,stroke:#c678dd,color:#abb2bf

    A{"where is the<br/>motion defined?"}:::qC -->|"class props and CSS"| C1(["media query on<br/>view-transition pseudo-elements"]):::cssC
    A -->|"onEnter and WAAPI"| J1(["check matchMedia<br/>inside the callback"]):::jsC
    A -->|"Motion components"| M1(["MotionConfig<br/>reducedMotion user"]):::libC
    A -->|"spring values in JS"| J2(["useSyncExternalStore<br/>hook on the query"]):::jsC
```

A CSS media query cannot reach an animation that JavaScript started. Every branch that defines motion in code needs its own check.

---

## 6. How It Works - Detailed Mechanics

### 6.1 Why unmounting fights animation

A conditional render is a deletion. When `open` becomes `false`, the reconciler marks the `Modal` fiber for deletion, and the commit phase calls `removeChild` before the browser paints. No CSS rule can animate a node that is not in the document.

```tsx
// The node is gone in the same commit, so this opacity transition never runs on close.
function Page() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen((o) => !o)}>Toggle</button>
      {open && <Modal className="fade" />}
    </>
  );
}
```

A presence component solves this by keeping its own list of rendered children. When a child disappears from `props.children`, the component keeps rendering the old element with an exiting flag, plays the exit, and removes it when the animation finishes. Motion's `AnimatePresence` is the common implementation. Each direct child needs a stable `key`, because the key is how the component knows which child left.

```tsx
import { AnimatePresence, motion } from "motion/react";

function Toasts({ toasts }: { toasts: Toast[] }) {
  return (
    <AnimatePresence mode="popLayout">
      {toasts.map((t) => (
        <motion.li
          key={t.id}                                   // identity of the exiting child
          layout                                       // siblings slide into the gap
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96 }}
        >
          {t.text}
        </motion.li>
      ))}
    </AnimatePresence>
  );
}
```

`mode` sets how entering and exiting children share space. `"sync"` (the default) runs both at once, `"wait"` holds the new child until the old one has left and allows one child at a time, and `"popLayout"` takes the exiting child out of layout so its siblings reflow at once.

The cost of this model is that the exiting child is still a mounted component. Its effects still run, its event handlers still fire, and a screen reader can still find it for the length of the exit. A toast that exits over 300 ms is a focusable element for 300 ms after the state says it is gone.

### 6.2 `<ViewTransition>` and the commit `[19.3]`

`<ViewTransition>` takes the opposite approach. When a Transition commits, React checks which boundaries changed and calls `document.startViewTransition` around the commit. The browser captures the old pixels first. React then mutates the DOM immediately, so the deletion happens on time, and the browser animates from the old picture to the new state.

```tsx
import { ViewTransition, startTransition, useState } from "react";

function Panel() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => startTransition(() => setOpen((o) => !o))}>Toggle</button>
      {open && (
        <ViewTransition enter="fade-in" exit="fade-out">
          <Modal />
        </ViewTransition>
      )}
    </>
  );
}
```

```css
::view-transition-new(.fade-in)  { animation: 200ms ease-out both fade-in; }
::view-transition-old(.fade-out) { animation: 150ms ease-in both fade-out; }
@keyframes fade-in  { from { opacity: 0; } }
@keyframes fade-out { to { opacity: 0; } }
```

Three mechanics sit under this code.

**Names.** React gives the nearest DOM node inside the boundary a `view-transition-name` as an inline style, and only while that boundary takes part in an animation. With several sibling DOM nodes, React adds a suffix to keep each name unique. When you do not pass `name`, React generates one. The browser requires the name to be a valid CSS identifier, and this is the reason React 19.2 changed the `useId` prefix from `:r:` (19.0) and `«r»` (19.1) to `_r_`. A generated id can now be a `view-transition-name` and an XML 1.0 name without escaping.

**The commit order.** `getSnapshotBeforeUpdate` runs first. Inside the update callback React applies DOM mutations and `useInsertionEffect`, waits for fonts, runs layout effects and refs, waits for a pending navigation, and measures layout. After the browser's `ready` promise resolves, React removes the temporary names and calls `onEnter`, `onExit`, `onUpdate` or `onShare`. After `finished` resolves, `useEffect` runs.

**Exclusive ownership.** React calls `startViewTransition` itself. Other code that starts a view transition is interrupted by React's call, and a `flushSync` inside the sequence makes React skip the transition. In a React 19.3 tree, do not call the browser API directly.

### 6.3 Choosing the trigger, and the placement rule

React chooses the trigger from how the fiber tree changed (see the diagram in §5). Two rules decide whether your boundary sees that change at all.

**A boundary must come before any DOM node.** React activates enter and exit only for a `<ViewTransition>` that is the first thing inserted or deleted. Put a `<div>` above it, and the `div` is what React inserts, so the boundary gets no enter.

```tsx
// No enter or exit: the div is inserted and deleted, not the ViewTransition.
{open && (
  <div className="sheet">
    <ViewTransition enter="slide-up" exit="slide-down"><Sheet /></ViewTransition>
  </div>
)}

// Enter and exit fire: the ViewTransition is the outermost thing that changes.
{open && (
  <ViewTransition enter="slide-up" exit="slide-down">
    <div className="sheet"><Sheet /></div>
  </ViewTransition>
)}
```

**Nested boundaries take the mutation.** When content inside a nested `<ViewTransition>` changes, the nested boundary gets the update and the parent does not. To stop children from cross-fading while the parent still animates, put `<ViewTransition update="none">` around the children.

**`default="none"` turns everything off.** With `default="none"`, only the triggers you list explicitly animate. This is how the Suspense reveal pattern in [Suspense and Error Boundaries](../suspense_and_error_boundaries/suspense_and_error_boundaries.md) §6.8 keeps the fallback from fading in: `update="auto" default="none"` leaves only the fallback-to-content update active.

### 6.4 `addTransitionType` and directional motion

One state change can mean two directions. A carousel index that goes up means "next", and the same setter going down means "previous". `addTransitionType` tags the Transition with its cause, and a class prop in object form maps each type to a class.

```tsx
import { ViewTransition, addTransitionType, startTransition } from "react";

function go(step: 1 | -1, setIndex: (f: (i: number) => number) => void) {
  startTransition(() => {
    addTransitionType(step === 1 ? "nav-forward" : "nav-back");
    setIndex((i) => i + step);
  });
}

function Page({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <ViewTransition
      key={id}
      enter={{ "nav-forward": "slide-from-right", "nav-back": "slide-from-left", default: "none" }}
      exit={{ "nav-forward": "slide-to-left", "nav-back": "slide-to-right", default: "none" }}
      default="none"
    >
      {children}
    </ViewTransition>
  );
}
```

React also registers each type with the browser, so CSS can scope a rule with `:active-view-transition-type(nav-forward)`. The `types` array also arrives as the second argument of every event callback.

**Browser support.** Same-document view transitions became Baseline when Firefox 144 shipped them in October 2025, after Chrome 111 and Safari 18. React's integration also uses transition types and `view-transition-class`, which need Chromium 125 or later. Firefox's first implementation did not include transition types, so a type-keyed slide falls back to the `default` value there. Without any support, the update commits normally with no animation, so a view transition is always a progressive enhancement.

**Framework integration.** In Next.js, `<Link>`, `router.push()` and `router.replace()` are Transitions, so `<ViewTransition>` works in the App Router with no configuration. Next.js adds a `transitionTypes` prop to `<Link>` (and the same option to `push()` and `replace()`), for example `transitionTypes={['nav-forward']}`. React Router 8.5 wraps its navigations in `startTransition` and documents React's `<ViewTransition>` as the current approach. Its older `viewTransition` prop on `<Link>`, `<NavLink>` and `<Form>`, which calls `document.startViewTransition` directly, is deprecated, and React Router warns that turning on both can interrupt animations.

### 6.5 Shared elements

Give two boundaries the same `name`, unmount one and mount the other in the same Transition, and React forms a `share` pair. The browser interpolates the size and position of the two snapshots, so a grid thumbnail grows into a detail-page hero.

```tsx
const photoName = (id: string) => `photo-${id}`;   // one source of truth for the name

function Thumb({ photo }: { photo: Photo }) {
  return (
    <ViewTransition name={photoName(photo.id)} share="morph" default="none">
      <img src={photo.thumb} alt={photo.title} />
    </ViewTransition>
  );
}

function Hero({ photo }: { photo: Photo }) {
  return (
    <ViewTransition name={photoName(photo.id)} share="morph" default="none">
      <img src={photo.full} alt={photo.title} />
    </ViewTransition>
  );
}
```

Four conditions break the pair, and each one fails silently.

1. **A duplicate name.** Only one element with a given name may be on screen. If two cards both render `name="hero"`, the browser aborts the whole transition, so nothing on the page animates.
2. **Either side outside the viewport.** React forms the pair only when both sides are visible. If the thumbnail has scrolled off, the hero gets a plain enter.
3. **A Suspense fallback in between.** If the destination suspends and shows a fallback first, the old side is gone before the new side mounts. The content then animates with its enter animation when it arrives. Prefetched routes avoid this because the destination renders in the same commit.
4. **`default="none"` without `share`.** `default="none"` turns off every trigger you do not list. A named pair with `default="none"` and no `share` prop stops morphing with no warning. Keep the explicit `share` value.

<!-- clip the-skeleton-breaks-the-photo-pair -->

Use `name` only for shared elements. For every other boundary, let React generate the name, so two instances of one component cannot collide.

### 6.6 Animating a list under concurrent rendering

A list item that needs to move on its own needs its own boundary and a stable `key`. On a reorder, React keeps each fiber by key, sees that its box moved, and gives that item's boundary an `update` animation.

```tsx
function Board({ cards }: { cards: Card[] }) {
  return (
    <ul>
      {cards.map((c) => (
        <ViewTransition key={c.id}>          {/* key on the boundary, not on the li */}
          <li><CardView card={c} /></li>
        </ViewTransition>
      ))}
    </ul>
  );
}

function sortBy(field: keyof Card, setCards: (f: (c: Card[]) => Card[]) => void) {
  startTransition(() => setCards((cs) => [...cs].sort(byField(field))));
}
```

Three details decide whether this works.

**A wrapper `div` around each item stops per-item motion.** The `div` is now the first DOM node, so each item's box does not move relative to its boundary. A single `<ViewTransition>` around the whole list then cross-fades the old list into the new one instead of moving cards.

**Concurrent rendering changes what you see, not what animates.** A sort inside `startTransition` can be interrupted and restarted several times before it commits. Nothing animates until the commit, because the snapshot is taken around the commit and not around the render. An abandoned render never produces a frame or an animation.

**Updates during an animation queue.** React waits for a running view transition to finish before it starts the next. Updates that arrive in the meantime are batched. If A to B is running and updates to C and then D arrive, the next animation goes from B to D, and C never appears. For a list that the user sorts twice quickly, this is correct: the intermediate order would only add motion.

**FLIP without a library.** When you need per-element motion that responds to every commit, including urgent ones, write FLIP in a layout effect. Store each element's rect after every commit, and on the next commit compare.

```tsx
function useFlip(ids: string[]) {
  const nodes = useRef(new Map<string, HTMLElement>());
  const rects = useRef(new Map<string, DOMRect>());     // First, saved after the last commit
  const reduce = useReducedMotion();                     // the hook from §6.10

  useLayoutEffect(() => {
    for (const [id, el] of nodes.current) {
      const last = el.getBoundingClientRect();
      const first = rects.current.get(id);
      if (first && !reduce) {
        const dx = first.left - last.left;
        const dy = first.top - last.top;
        if (dx || dy) {
          el.animate(
            [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }],
            { duration: 220, easing: "cubic-bezier(0.2, 0, 0, 1)" },
          );
        }
      }
      rects.current.set(id, last);                       // becomes First next time
    }
  }, [ids, reduce]);

  return (id: string) => (el: HTMLElement | null) => {
    if (el) nodes.current.set(id, el);
    else { nodes.current.delete(id); rects.current.delete(id); }
  };
}
```

Measuring in `useLayoutEffect` matters, because the browser paints only after the layout effect returns. The rect store must hold numbers, never DOM nodes, and the ref callback must delete the entry on unmount, or a list of 5,000 rows retains 5,000 detached elements. The mechanics of FLIP itself are in [CSS Animation and Motion](../../frontend_platform/css_animation_and_motion/css_animation_and_motion.md) §6.3.

### 6.7 Crossfades driven by `useDeferredValue`

The catch-up render that `useDeferredValue` schedules is a Transition. A `<ViewTransition>` around the expensive output therefore cross-fades the stale results into the fresh ones, with no extra code.

```tsx
function Search({ all }: { all: Product[] }) {
  const [query, setQuery] = useState("");
  const deferred = useDeferredValue(query);

  return (
    <>
      <input value={query} onChange={(e) => setQuery(e.target.value)} />   {/* urgent, no animation */}
      <ViewTransition update="results-fade" default="none">
        <Results query={deferred} all={all} />                            {/* deferred, animates */}
      </ViewTransition>
    </>
  );
}
```

The input reads the live value and commits in the current frame with no animation. The results read the deferred value, and their catch-up commit gets an update animation. Two limits apply. While a previous animation runs, new catch-up commits queue (§6.6), so a user who types five characters in 400 ms sees one or two cross-fades and not five. And the cross-fade adds its duration to the moment results feel settled, so keep it short, about 150 ms, on a view the user is actively reading.

### 6.8 Suspense reveals and `<Activity>`

A `<Suspense>` reveal inside a Transition activates `<ViewTransition>`. Where you put the boundary decides the animation:

| Placement | Result |
|-----------|--------|
| `<ViewTransition>` outside `<Suspense>` | One `update`: the fallback cross-fades into the content |
| One `<ViewTransition>` inside the fallback and one around the content | An `exit` on the fallback and an `enter` on the content, so each can have its own class |

Images and `<style precedence>` fonts inside a boundary suspend while they load, and React waits up to 500 ms for fonts and visible images before it animates, so the reveal does not cross-fade into a half-loaded image. React 19.2 also batches the reveal of server-streamed boundaries for a short time, so content that streams in close together appears in one animation, and it stops batching when the page load approaches the 2.5 s LCP threshold.

`<Activity>` `[19.2]` keeps a subtree mounted while hidden. A `<ViewTransition>` inside it gets `enter` when the Activity becomes visible and `exit` when it becomes hidden, while state, DOM and scroll position stay intact. A tab panel can therefore slide out and back in without losing its draft text.

### 6.9 Event callbacks and the Web Animations API

When CSS cannot express a motion, the event props hand you the pseudo-elements as animatable targets.

```tsx
<ViewTransition
  onEnter={(instance, types) => {
    // instance.old, instance.new, instance.group, instance.imagePair, instance.name
    const anim = instance.new.animate(
      [{ opacity: 0, transform: "scale(0.98)" }, { opacity: 1, transform: "none" }],
      { duration: types.includes("nav-back") ? 180 : 260, easing: "ease-out" },
    );
    return () => anim.cancel();          // cleanup runs when the view transition finishes
  }}
>
  <Detail />
</ViewTransition>
```

Each callback receives `(instance, types)` and returns a cleanup function, which React calls when the view transition finishes. Only one event fires per boundary per Transition, with `onShare` taking precedence over `onEnter` and `onExit`.

### 6.10 `prefers-reduced-motion` as a React-level decision

React does not reduce motion for the user. The React docs recommend a media query, and that covers every animation defined through class props:

```css
@media (prefers-reduced-motion: reduce) {
  ::view-transition-old(*),
  ::view-transition-new(*),
  ::view-transition-group(*) {
    animation-duration: 0s !important;
    animation-delay: 0s !important;
  }
}
```

A media query cannot reach motion that JavaScript starts: an `onEnter` callback that calls `instance.new.animate()`, a FLIP hook, a spring. Those need the preference as React state, and a store read through `useSyncExternalStore` stays correct when the user changes the setting while the page is open.

```ts
const QUERY = "(prefers-reduced-motion: reduce)";

function subscribe(onChange: () => void) {
  const mql = window.matchMedia(QUERY);
  mql.addEventListener("change", onChange);
  return () => mql.removeEventListener("change", onChange);
}

export function useReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(QUERY).matches,
    () => true,                         // server render: assume reduced, never animate a guess
  );
}
```

The server snapshot returns `true` on purpose. The server cannot know the setting, and assuming no motion is the safe default during client hydration. Motion has the same switch built in: `<MotionConfig reducedMotion="user">` turns off transform and layout animations for users who ask for reduced motion and keeps opacity and color changes.

Reduced motion does not always mean no motion. A cross-fade moves no content across the field of view and is usually acceptable. Directional slides and large zooms are the motions to remove first. The WCAG criteria behind this belong to [Accessibility and WCAG](../../frontend_platform/accessibility_and_wcag/accessibility_and_wcag.md).

### 6.11 Routers, `popstate`, and the overlay

**The Back button does not animate.** A browser Back or Forward navigation fires `popstate`, which must finish synchronously so the browser can restore scroll and form state. React skips view transitions for those updates. In Next.js, this covers the Back and Forward buttons, history swipes, `router.back()` and `router.forward()`, including shared-element morphs. A visible "back to gallery" `<Link>` starts a new navigation, so it animates. React's docs point router authors to the Navigation API as the fix for the general case.

**A router must not block on `useEffect`.** React waits for a pending navigation inside the update callback so scroll restoration happens inside the animation. A router that waits for React must unblock in `useLayoutEffect`, because `useEffect` runs only after the animation finishes, and the two would wait on each other.

**The overlay takes clicks.** While a view transition runs, the `::view-transition` pseudo-element covers the page and captures pointer events, so a click during a 400 ms slide is lost. `::view-transition { pointer-events: none; }` lets clicks reach the live page. Named participants still skip hit-testing for the length of the transition, so keep transitions short and do not name elements that users click quickly.

---

## 7. Real-World Examples

**The Next.js view transitions guide.** Next.js documents four App Router patterns on a photo gallery demo: a thumbnail-to-hero morph through matching `name` props, a Suspense skeleton that slides down while the content slides up, directional slides through `transitionTypes={['nav-forward']}` and `['nav-back']` on `<Link>`, and a same-route cross-fade through a `key` on the boundary. Its timings are asymmetric: a 150 ms exit, a 210 ms enter fade delayed until the exit ends, and a 400 ms slide, with a 60 px slide offset. The guide also anchors the site header with its own `viewTransitionName` and `animation: none`, so the content moves and the header stays as the user's fixed point.

**React Router's move to React's component.** React Router 8.5 documents React's `<ViewTransition>` around the layout's `<Outlet>` as the current approach and deprecates its own `viewTransition` prop, `useViewTransitionState` and the `transitioning` class on `NavLink`. The legacy API called `document.startViewTransition` per navigation. Its migration guide tells you to remove the legacy props before you add the component, because both implementations together can interrupt each other's animations.

**React 19.3's own example.** The 19.3 release post animates a slide deck with `addTransitionType('next')` and `addTransitionType('previous')` mapped to `from-right`, `from-left`, `to-left` and `to-right` classes, using a 250 ms duration and a `cubic-bezier(0.22, 1, 0.36, 1)` ease. The same post recommends `update="auto" default="none"` around Suspense, because without it cached content animates on later reveals and the fallback fades in the first time.

**The dashboard tab panel that kept its draft.** A support tool moved its three tab panels into `<Activity>` boundaries, each with a `<ViewTransition enter="slide-in" exit="slide-out">` inside. Tab switches started inside `startTransition` slid the old panel out and the new one in, while a half-written reply in the hidden panel stayed in its textarea. The first build animated nothing on Firefox for the type-keyed variant, because that release lacked transition types, and the team moved the direction into the `default` value so every browser got the plain slide.

---

## 8. Tradeoffs

| Dimension | `<ViewTransition>` | Motion `AnimatePresence` and `layout` | Hand-written FLIP | CSS transition only |
|-----------|--------------------|---------------------------------------|-------------------|---------------------|
| Exit animation | Yes, from a snapshot | Yes, the node stays mounted | No | No |
| Children move independently | Only with their own boundary | Yes, each `layout` element | Yes, each tracked element | Not applicable |
| Reverses mid-flight on a second click | No, the next update queues | Yes | Yes, if you cancel the running animation | Yes |
| Runs on urgent updates | No | Yes | Yes | Yes |
| React Native | No, DOM only | No, web package | No | No |
| Added JavaScript | None, part of `react` | A library bundle | Tens of lines | None |
| Accessibility tree during exit | Already updated | Exiting child still present | Not applicable | Not applicable |
| Browser support needed | View Transition API, types for direction | None beyond WAAPI | WAAPI | None |

| Question | `default="auto"` | `default="none"` |
|----------|------------------|------------------|
| What animates | Every trigger, including unrelated Transitions on the page | Only the triggers you name |
| Risk | A named boundary cross-fades during every navigation | A named pair stops morphing if you forget `share` |
| Fits | One-off boundaries around a single panel | Shared elements, Suspense reveals, pages with many boundaries |

---

## 9. When to Use / When NOT to Use

**Use `<ViewTransition>` when:**
- A route change, tab switch or step change should show continuity, and the update is already a Transition.
- A shared element should travel between two layouts, such as a thumbnail to a hero image.
- A Suspense fallback should hand over to content without a hard swap.
- A list reorder caused by a sort or filter inside `startTransition` should move its items.

**Use a presence library or FLIP when:**
- The animation must follow a gesture, a drag or a scroll position frame by frame.
- The user can reverse the animation halfway, and it must turn around from where it is.
- Spring physics carries meaning, such as a sheet that settles with momentum.
- The target includes React Native, where `<ViewTransition>` does not run.

**Do NOT animate when:**
- The update is the user's direct input, such as typing, a checkbox or a slider. React already refuses to animate these, and wrapping them in `startTransition` only to get motion makes input feel slow.
- The view is a dense data surface that refreshes often, such as a live table. A cross-fade on each tick is noise.
- The user asked for reduced motion and the animation moves content across the screen.
- The animation hides latency. A 400 ms slide in front of a 400 ms fetch makes the app feel 400 ms slower, not faster.

---

## 10. Common Pitfalls

**Calling `document.startViewTransition` with `flushSync` in a React 19.3 tree.** This was the standard pattern before React owned the API, and it still appears in tutorials.

```tsx
// BROKEN: a synchronous render inside the browser's update callback. The render
// cannot yield, React's own view transition interrupts this one, and a flushSync
// in the middle of React's sequence makes React skip its animation.
function next() {
  document.startViewTransition(() => {
    flushSync(() => setIndex((i) => i + 1));
  });
}

// FIX: mark the update as a Transition and let React call the browser API.
function next() {
  startTransition(() => {
    addTransitionType("nav-forward");
    setIndex((i) => i + 1);
  });
}
```

**A `<ViewTransition>` inside the element that mounts.** The wrapper `div` is the first node inserted and deleted, so the boundary never gets enter or exit.

```tsx
// BROKEN: the drawer appears and disappears with no animation.
{open && (
  <aside className="drawer">
    <ViewTransition enter="slide-in" exit="slide-out"><Nav /></ViewTransition>
  </aside>
)}

// FIX: the boundary is the outermost thing that changes.
{open && (
  <ViewTransition enter="slide-in" exit="slide-out">
    <aside className="drawer"><Nav /></aside>
  </ViewTransition>
)}
```

**A fixed `name` on a component that renders more than once.** A product card that hard-codes `name="product-image"` works on the detail page and breaks the grid. With 24 cards on screen, 24 elements share one name, and the browser aborts the whole transition, so the route change, the header and every other boundary stop animating at once. Build the name from the item id, and use `name` only for shared elements.

**A JavaScript animation that ignores reduced motion.** A global media query zeroes the CSS durations, and the team believes reduced motion is handled.

```tsx
// BROKEN: the media query cannot reach an animation started from JavaScript.
<ViewTransition
  onShare={(vt) => {
    const a = vt.group.animate([{ transform: "scale(1.4)" }, { transform: "none" }], 500);
    return () => a.cancel();
  }}
/>

// FIX: read the preference as state and skip the motion.
const reduce = useReducedMotion();
<ViewTransition
  onShare={(vt) => {
    if (reduce) return;
    const a = vt.group.animate([{ transform: "scale(1.4)" }, { transform: "none" }], 500);
    return () => a.cancel();
  }}
/>
```

**Clicks lost during the animation.** A 400 ms route slide with the default overlay swallows every click in that window. On a list where users open items in quick succession, the second tap does nothing. Add `::view-transition { pointer-events: none; }`, and keep durations under about 300 ms on screens that users click through fast.

**Expecting the Back button to animate.** A morph that plays on a `<Link>` click does not play on browser Back, because `popstate` must finish synchronously and React skips the animation. Do not file it as a bug. Add a visible back link if the morph matters on return.

**The legacy router prop and React's component together.** Leaving `viewTransition` on React Router links after adding `<ViewTransition>` around the outlet starts two view transitions per navigation, and one interrupts the other. Remove the legacy props first.

**A cross-fade on every live update.** A `<ViewTransition>` around a table that receives a Transition on each WebSocket tick cross-fades the whole table every second. Wrap only the parts whose change the user should notice, and set `update="none"` on the rest.

---

## 11. Technologies & Tools

| Tool | Purpose |
|------|---------|
| React | 19.3 stable `ViewTransition` and `addTransitionType`, plus `Activity` and `useDeferredValue` integration |
| Next.js | 16 App Router navigations are Transitions, `transitionTypes` on `Link`, `push()` and `replace()` |
| React Router | 8.5 wraps navigations in `startTransition`, legacy `viewTransition` prop deprecated |
| Motion | `motion/react` with `AnimatePresence`, `layout`, `layoutId`, `MotionConfig` and `useReducedMotion` |
| React Spring | `@react-spring/web` 10 spring values for gesture-driven motion |
| AutoAnimate | `@formkit/auto-animate` with a `useAutoAnimate` ref for zero-config list motion |
| Web Animations API | `element.animate()` for FLIP and for the `onEnter` family of callbacks |
| Chrome DevTools | Animations panel to slow, pause and inspect view transition pseudo-elements |
| React Performance Tracks | 19.2 scheduler track shows the Transition that triggered an animation |
| Playwright | `page.emulateMedia({ reducedMotion: 'reduce' })` to test the reduced-motion path |
| Vitest | Unit tests for the reduced-motion hook and for the class chosen per Transition Type |

---

## 12. Interview Questions with Answers

**Q: Why is an exit animation hard to build in React?**
**Short:** Commit removes the DOM node in the same task as the state change, so no frame exists in which the element is leaving unless something holds it or captures its pixels.

A conditional render such as `{open && <Modal />}` is a deletion. When `open` becomes `false`, the commit phase calls `removeChild` before the browser paints, so a CSS `transition` on the modal never runs on close. There are two fixes. A presence component like Motion's `AnimatePresence` keeps the removed child in its own state, plays the exit and then lets React delete it. `<ViewTransition>` in React 19.3 captures the old pixels first, lets React delete the node on time and fades the picture. A `setTimeout` that delays the state change is the fix to avoid, because it breaks on a second click inside the delay.

**Q: How can ViewTransition animate an element that React already deleted?**
**Short:** The browser snapshots the old pixels before React mutates the DOM, then animates that image over the new state, so the real node can be removed at once.

React calls `document.startViewTransition` around the commit. The browser captures the old state, React applies its DOM changes inside the update callback, and the browser builds a pseudo-element tree with `::view-transition-old` holding the picture and `::view-transition-new` holding the live render. The exit is an animation of an image, not of the node. One consequence is that the React tree, focus and the accessibility tree are already correct while the old picture fades. Another is that children inside the picture cannot move independently, so a child that needs its own path needs its own boundary.

**Q: Why does a ViewTransition wrapped in a div never fire enter or exit?**
**Short:** Enter and exit fire only for the first thing inserted or deleted, and a div above the boundary is that first thing, so React sees the div change and not the boundary.

React activates enter and exit for a `<ViewTransition>` only when it is placed before any DOM node in the subtree that mounts or unmounts. With `{open && <div><ViewTransition>...</ViewTransition></div>}`, the inserted node is the `div`, and the boundary is merely inside it. Move the boundary outward so it wraps the `div`. The same rule explains why a wrapper `div` around every list item stops per-item motion on a reorder. When enter or exit seems to do nothing, check what the outermost element of the conditional branch is.

**Q: What happens when two elements on screen share one view-transition-name?**
**Short:** Duplicate names make the browser abort the entire view transition, so every boundary on the page stops animating, not only the two that collide.

A `view-transition-name` must be unique among the elements rendered at snapshot time. A card component that hard-codes `name="hero"` works on a detail page with one card and breaks a grid with 24, and the symptom is that the route change, the header and every unrelated boundary also lose their animation. Build shared names from a stable id, such as `photo-${id}`, from one helper used on both sides. Pass `name` only for shared elements. For every other boundary React generates a unique name, which is why the `useId` prefix had to become a valid CSS identifier.

**Q: Why should you not call document.startViewTransition yourself in a React 19.3 app?**
**Short:** React calls it around its own commit, so a manual call gets interrupted, and the usual flushSync inside it forces a blocking render and makes React skip its own animation.

The pre-19.3 pattern was `document.startViewTransition(() => flushSync(() => setState(x)))`. In a 19.3 tree, React starts its own view transition for any Transition that touches a boundary, and other code that starts one is interrupted. A `flushSync` during React's sequence makes React skip the transition. The flushed render also cannot yield, so a slow render freezes the page while the browser holds the old snapshot on screen. Replace the manual call with `startTransition` plus `addTransitionType` when the direction matters, and let `<ViewTransition>` do the rest.

**Q: Why did React 19.2 change the useId prefix to _r_?**
**Short:** Generated ids must work as a view-transition-name and an XML name, and the old :r: and «r» prefixes were not valid CSS identifiers, so the browser would drop the name.

React 19.0 generated ids like `:r1:` and 19.1 used `«r1»`. Both picked characters that user code would never write, which avoided collisions with hand-written ids. Neither is a valid CSS identifier, so `view-transition-name: :r1:` is a declaration the parser drops with no error and no transition. React generates a view transition name for every boundary without a `name`, so the prefix had to change before `<ViewTransition>` could be stable. With `_r_`, a generated id is a legal identifier. Any test or CSS that matched the old prefix in a snapshot needs an update.

**Q: How does React decide between enter, exit, update and share for a boundary?**
**Short:** A same-name pair across a delete and an insert is share, a boundary that is first inserted is enter, first deleted is exit, and a DOM change inside or a moved box is update.

React checks share first. If a named boundary is deleted and another with the same name is inserted in the same Transition, and both are in the viewport, they form a pair that animates from old to new. Otherwise an inserted boundary gets enter and a deleted one gets exit. A boundary that stays mounted gets update when React mutates DOM inside it or a sibling changes its size or position. Only one event fires per boundary per Transition, and nested boundaries receive a mutation instead of the parent. Each trigger maps to a class prop and an event prop of the same name.

**Q: What does default="none" do, and what is the trap with named pairs?**
**Short:** It turns off every trigger you do not list explicitly, so a named shared-element pair with default none and no share prop stops morphing without any warning.

`default` is the value for every trigger without its own prop. `"auto"` animates everything, which means a named boundary cross-fades during every unrelated navigation on the page. `"none"` is the usual fix, and it is how `update="auto" default="none"` limits a Suspense reveal to the fallback-to-content update. The trap is a morph: once `default="none"` is set, the pair needs an explicit `share="auto"` or a share class. The Next.js guide calls this out because the failure is silent: the thumbnail and hero simply swap.

**Q: Why does a shared-element morph sometimes fall back to a plain fade?**
**Short:** The pair forms only when both sides exist in the same Transition and both are in the viewport, so a scrolled-off source or a Suspense fallback in between breaks it.

React pairs a deleted named boundary with an inserted one in the same commit. If the destination suspends and shows a fallback first, the source is gone before the destination mounts, and the content arrives with its enter animation instead. Prefetching the destination route fixes this, because it renders in the same commit as the navigation. If either side is outside the viewport, React also skips the pair and runs plain enter and exit. A duplicate name is the third cause, and it is worse, because it aborts every animation on the page.

**Q: How does addTransitionType give a navigation a direction?**
**Short:** It tags the current Transition with a string such as nav-forward, and an object-form class prop maps each type to a CSS class, so one state change can slide either way.

Call `addTransitionType("nav-back")` inside `startTransition` before the setter. A boundary with `enter={{ "nav-forward": "slide-from-right", "nav-back": "slide-from-left", default: "none" }}` then picks its class from the types present. React also registers each type with the browser for `:active-view-transition-type()` selectors, and passes the array to every event callback. Next.js exposes the same idea as `transitionTypes` on `<Link>` and on `router.push()`. Firefox 144's first implementation lacked transition types, so always give the object a `default` that still reads well.

**Q: Why does the browser Back button not run your view transition?**
**Short:** Back and Forward fire popstate, which must finish synchronously so the browser can restore scroll and form state, and React skips view transitions for those updates.

The animation needs the update to go through a Transition with an asynchronous snapshot, and a synchronous `popstate` update cannot wait for that. In Next.js this covers the browser buttons, history swipe gestures, `router.back()` and `router.forward()`, including shared-element morphs. A visible back `<Link>` animates, because it starts a new navigation rather than walking history. React's docs name the Navigation API as the long-term fix for router authors. Explain this to product before a designer files the missing Back animation as a defect.

**Q: Does React apply prefers-reduced-motion to view transitions automatically?**
**Short:** No, React leaves the preference to you, so CSS must disable the view-transition pseudo-element animations and any JavaScript motion must read the setting itself.

The React docs recommend a `@media (prefers-reduced-motion: reduce)` rule that zeroes `animation-duration` on `::view-transition-old(*)`, `::view-transition-new(*)` and `::view-transition-group(*)`. That covers class-based animations. It does not reach an `onEnter` callback that calls `instance.new.animate()`, a FLIP hook or a spring, because those run in JavaScript. Read the preference with a `useSyncExternalStore` hook on `matchMedia` so it updates live, and return `true` from the server snapshot. With Motion, `<MotionConfig reducedMotion="user">` turns off transform and layout animations and keeps opacity.

**Q: How do you write FLIP for a list in React without a library?**
**Short:** Save each element's rect after every commit, and in the next useLayoutEffect compare the new rect with the saved one, apply the inverse transform and animate it to none.

The browser paints only after `useLayoutEffect` returns, so the inverted transform and the first animation frame land in the same paint. The rect from the previous commit is First, the rect read now is Last, and `element.animate([{ transform: translate(dx, dy) }, { transform: "none" }])` plays it on the compositor. Store numbers in a `Map` keyed by item id, never DOM nodes, and delete entries in the ref callback on unmount, or a long list retains every detached row. A `useEffect` version paints one frame at the new position first, which users see as a flicker.

**Q: How does ViewTransition animate a list reorder?**
**Short:** Each item gets its own boundary with a stable key, so React keeps the fiber, sees its box move, and gives that boundary an update animation from the old position.

Put the `key` on the `<ViewTransition>` that wraps each item, and trigger the sort inside `startTransition`. Do not add a wrapper `div` around each item, because then each item's box does not move relative to its boundary, and a single parent boundary cross-fades the whole list instead of moving cards. The sort render can be interrupted and restarted many times, but nothing animates until the commit, so abandoned renders cost CPU and no motion. Keys must be stable ids, never indexes, or React reuses the wrong fiber and items appear to swap content.

**Q: What happens when new updates arrive while a view transition is still running?**
**Short:** React waits for the running animation to finish and batches what arrived, so if A to B is running and C then D arrive, the next animation goes straight from B to D.

React does not cancel a running view transition to start another. The updates queue, and the next commit carries all of them, so intermediate states never paint. For a list sorted twice in a row this is the behavior you want. It also means a `<ViewTransition>` cannot reverse halfway: a second click on a toggle waits for the first animation to end, then plays the opposite one. When an animation must turn around mid-flight, for example a drawer that follows a drag, use Motion or a Web Animations API animation you cancel and replace.

**Q: How do you cross-fade search results driven by useDeferredValue?**
**Short:** Wrap the expensive results in a ViewTransition with an update class, because the deferred catch-up render is a Transition and the urgent input commit is not.

The input reads the live `query` and commits in the current frame with no animation. The results read `useDeferredValue(query)`, and their catch-up commit gets an update animation from the stale list to the fresh one. Use `update="results-fade" default="none"` so nothing else in the boundary animates. Keep the fade near 150 ms, because it adds to the time before results feel settled. Updates that arrive during a running fade queue, so fast typing produces one or two fades rather than one per keystroke.

**Q: When is Motion's AnimatePresence a better choice than ViewTransition?**
**Short:** Pick Motion when an animation must follow a gesture, reverse mid-flight, run on an urgent update, use spring physics, or animate every child independently.

`<ViewTransition>` animates images on Transitions only, queues new updates behind a running animation, and runs only in React DOM. Motion animates live elements: `AnimatePresence` holds the exiting child, `layout` and `layoutId` move each element with FLIP, and a second click reverses from the current position. The cost is a library bundle and an exiting child that stays mounted and focusable for the length of the exit. A common split is `<ViewTransition>` for route-level and Suspense motion, and Motion for drag, sheets and gestures inside a page.

**Q: How does ViewTransition behave inside an Activity boundary?**
**Short:** A ViewTransition inside Activity gets enter when the Activity becomes visible and exit when it becomes hidden, while the subtree keeps its state and DOM.

`<Activity mode="hidden">` keeps the subtree mounted, unmounts its effects and hides it with `display: none`. React treats the visibility change as an insert or delete for the boundary inside, so a tab panel can slide out on hide and slide in on show. The state, DOM and scroll position survive, so a half-written draft is still there. Start the switch inside `startTransition`, or nothing animates. The hidden panel's polling effects stop, so plan a refresh when it becomes visible.

**Q: Why are clicks lost while a view transition plays?**
**Short:** The ::view-transition overlay covers the page during the animation and captures pointer events, so a click in that window never reaches the live elements.

The pseudo-element tree sits above the document for the length of the animation. On a list where users open items quickly, a 400 ms slide swallows every second tap, and the report reads "the app ignores my clicks". Add `::view-transition { pointer-events: none; }` so clicks pass through to the new page. Named participants still skip hit-testing until the animation ends, so keep transitions short on screens that users click through fast and do not name the elements they click.

---

## 13. Best Practices

- Start every animated update with `startTransition`, and leave direct input urgent. A keystroke, a checkbox and a slider should never wait for motion.
- Let React call `document.startViewTransition`. Remove every manual call and every `flushSync` around a state change from a 19.3 tree.
- Put each `<ViewTransition>` outside the element that mounts or unmounts, and check the outermost node of each conditional branch.
- Use `name` only for shared elements, build it from a stable id in one helper, and let React generate every other name.
- Set `default="none"` on boundaries in pages with many of them, and list the triggers you want, including `share` on every named pair.
- Give every type-keyed class object a `default` value that reads well, for browsers without transition types.
- Add the reduced-motion media query for the view-transition pseudo-elements, and read the preference as React state for every animation started in JavaScript.
- Add `::view-transition { pointer-events: none; }`, and keep route animations under about 300 ms on screens users click through quickly.
- Keep the rect store of a FLIP hook as numbers keyed by id, and delete entries on unmount.
- Remove legacy router animation props before you add `<ViewTransition>` around an outlet.

---

## 14. Case Study

**Problem.** A photo-library web app had three animation complaints in one quarter. Opening a photo from the grid "jumped", with no visual link between the thumbnail and the full image. Closing the info drawer cut out with no exit, although the CSS had a 250 ms slide. And an accessibility review found that users with "Reduce motion" turned on still got a large zoom on every photo open. The app ran React 19.3 with a client router.

**Investigation.** The photo open used the pre-19.3 pattern: `document.startViewTransition(() => flushSync(...))`. Chrome's Performance panel showed the flushed render of the detail route at 180 ms on a mid-range laptop with 4x CPU throttling, and the old snapshot stayed frozen on screen for that time. A `<ViewTransition>` added later by another team around the router outlet never animated, because React's own transition interrupted the manual one and the `flushSync` made React skip its own. The drawer rendered `{open && <aside className="drawer">...</aside>}`, so the node was removed in the commit. The zoom was an `onShare` callback calling `vt.group.animate()`, which the reduced-motion stylesheet (it removed the keyframes of the slide and morph classes) could not reach.

**Root cause.** Three animation paths, each built on an assumption that React 19.3 no longer holds.

```tsx
// BROKEN
function openPhoto(id: string) {
  // 1. Manual view transition with a synchronous render: blocks for 180 ms and
  //    competes with React's own view transition around the outlet.
  document.startViewTransition(() => {
    flushSync(() => navigate(`/photo/${id}`));
  });
}

function Thumb({ photo }: { photo: Photo }) {
  // 2. A fixed name on a component rendered 60 times in the grid. The browser
  //    aborts every transition on the grid page because the name is duplicated.
  return <img src={photo.thumb} style={{ viewTransitionName: "photo" }} alt={photo.title} />;
}

function InfoDrawer({ open }: { open: boolean }) {
  // 3. Removed in the commit, so the slide-out CSS never runs.
  return open ? <aside className="drawer slide"><Info /></aside> : null;
}

const zoom = (vt: { group: Animatable }) => {
  // 4. JavaScript motion the reduced-motion media query cannot reach.
  const a = vt.group.animate([{ transform: "scale(1.3)" }, { transform: "none" }], 450);
  return () => a.cancel();
};
```

**Fix.** Hand the browser API back to React, name pairs by id, move the boundary outward, and read the motion preference as state.

```tsx
// FIX
function openPhoto(id: string) {
  startTransition(() => {
    addTransitionType("nav-forward");
    navigate(`/photo/${id}`);           // the router update is a Transition, React animates it
  });
}

const photoName = (id: string) => `photo-${id}`;

function Thumb({ photo }: { photo: Photo }) {
  return (
    <ViewTransition name={photoName(photo.id)} share="morph" default="none">
      <img src={photo.thumb} alt={photo.title} />
    </ViewTransition>
  );
}

function InfoDrawer({ open }: { open: boolean }) {
  return open ? (
    <ViewTransition enter="drawer-in" exit="drawer-out" default="none">
      <aside className="drawer"><Info /></aside>
    </ViewTransition>
  ) : null;
}

function Hero({ photo }: { photo: Photo }) {
  const reduce = useReducedMotion();
  return (
    <ViewTransition
      name={photoName(photo.id)}
      share={reduce ? "auto" : "morph"}          // reduced: a plain cross-fade, no zoom
      default="none"
    >
      <img src={photo.full} alt={photo.title} />
    </ViewTransition>
  );
}
```

The drawer toggle moved inside `startTransition` too, since an urgent update never animates. The team also prefetched the detail route on hover, so the hero rendered in the same commit as the navigation and the morph pair formed. Before the prefetch, about one open in four on a slow connection fell back to a plain enter, because the detail route showed its skeleton first.

**Results.**

- Main-thread block on photo open: 180 ms of frozen snapshot to under 10 ms, because the route render now runs as an interruptible Transition before the commit.
- Grid-page transitions: from aborted on every navigation (duplicate `photo` name across 60 thumbnails) to working, with one name per id.
- Drawer close: from an instant cut to a 200 ms slide, with the drawer removed from the accessibility tree at the start of the slide rather than at the end.
- Reduced motion: the zoom no longer runs for users with the setting on. They get the browser's default cross-fade, which moves no content, verified in Playwright with `page.emulateMedia({ reducedMotion: 'reduce' })`.
- Morph success rate on a throttled 4G profile: from about 75% to 98% after hover prefetch, with the rest falling back to a plain enter.

**Lesson.** Each defect came from code written for a React that did not own view transitions. The manual call fought React's own. The fixed name was harmless with one thumbnail and fatal with sixty. The drawer assumed the node would stay long enough to animate. And the zoom assumed a stylesheet controlled all motion. Once React drives the animation from its commit, the rules are React rules: animate Transitions only, place the boundary outside what changes, keep names unique by id, and treat the motion preference as state.
