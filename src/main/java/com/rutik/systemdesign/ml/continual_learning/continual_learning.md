# Continual Learning

## 1. Concept Overview

Continual learning (also called lifelong or incremental learning) trains one model on a sequence of tasks or data distributions, one after another, without full access to the earlier data. The model must learn each new task and still perform the old ones. The default failure is catastrophic forgetting: gradient descent on the new data moves the shared weights to wherever the new loss is low, and nothing in that objective protects the old behaviour. McCloskey and Cohen (1989) and Ratcliff (1990) described the effect in connectionist networks, and it holds for modern deep networks.

The tension has a name: the stability-plasticity dilemma. A model stable enough to keep what it knows resists learning, and a model plastic enough to learn quickly overwrites what it knew. Every method on this page buys stability with one of four resources: stored data (replay), a penalty on weight movement (regularization), a frozen copy of the old function (distillation), or extra parameters (isolation).

| Setting | What arrives | What you may keep | Typical method |
|---|---|---|---|
| Task-incremental (Task-IL) | Tasks in sequence, task id given at test time | Depends on the budget | Multi-head network, regularization, isolation |
| Domain-incremental (Domain-IL) | Same label space, new input distribution | Depends on the budget | Replay, regularization |
| Class-incremental (Class-IL) | New classes in sequence, no task id at test time | A small exemplar buffer, if allowed | Replay with bias correction, iCaRL-style methods |
| Online / task-free | A stream, no task boundaries, often one pass | A reservoir buffer | Experience replay, DER |

Boundaries with neighbouring pages. Adapting one pretrained model to one new domain is [Transfer Learning and Domain Adaptation](../transfer_learning_and_domain_adaptation/transfer_learning_and_domain_adaptation.md). How a deployed LLM absorbs new knowledge (replay at pretraining scale, LoRA, model merging, knowledge editing, test-time memory) is [Continual Learning and Test-Time Memory](../../llm/data_flywheels_and_continuous_learning/continual_learning_and_test_time_memory.md). Deciding when to retrain a production model because data drifted is [Drift Monitoring and Retraining](../case_studies/cross_cutting/drift_monitoring_and_retraining.md). Online learning where the goal is regret on the current stream, not retention of old tasks, is [Online Learning and Bandits](../recommender_systems/online_learning_and_bandits.md). This page owns the classic continual-learning toolkit: the scenarios, EWC and SI, LwF, replay, gradient projection, isolation, bias correction, the metrics, and loss of plasticity.

---

## 2. Intuition

One-line analogy: a continual learner is a student who takes one course per term and is examined on every past course at the end of each term, but may keep only a thin folder of old notes.

Mental model: all tasks share one weight vector. Each new task pulls the weights toward its own low-loss region. Forgetting happens when that pull moves weights the old tasks depended on. Each method family answers one question differently: which directions may the new task move in? Regularization says "not the directions that were important before". Replay says "only directions that keep the old examples right too". Distillation says "only directions that keep the old outputs the same". Isolation says "new directions only, in new parameters".

Why it matters: production models already live in this setting. A product classifier gains new categories every month. A fraud model must learn a new attack without forgetting the old ones. A robot learns a new skill on a device that cannot store all past data. Retraining from scratch on everything is the gold standard, but the data may be gone (privacy, retention limits, storage), or the compute may be too large to repeat every week.

Key insight: the scenario decides the difficulty more than the method does. In van de Ven and Tolias's split MNIST experiments, EWC scored 98.64% when the task id was given at test time and 20.01% when the model had to choose among all ten digits, which is the same as plain fine-tuning (19.90%). A replay method with a 2,000-exemplar budget (iCaRL) scored 94.57% in that class-incremental setting. Name the scenario before choosing a method, and treat a small replay buffer as the baseline any other method must beat.

---

## 3. Core Principles

**Forgetting is interference in shared parameters.** Two tasks interfere when the gradient that lowers one loss raises the other. The size of the damage depends on how far the weights move (learning rate, steps), in which directions (overlap with directions the old tasks need), and how much old-task signal is still in the objective.

**The scenario defines the problem.** van de Ven and Tolias separate three scenarios by what the model must infer at test time. In Task-IL the task id is given, so a separate output head per task works. In Domain-IL the label space is the same and the task id is irrelevant. In Class-IL the model must also infer which task a test input came from, because it must choose among all classes seen so far. Their abstract states the consequence: for Class-IL, regularization-based approaches such as EWC fail, and replaying representations of earlier experiences seems necessary.

**Measure the full accuracy matrix, not the last number.** After training on task `i`, evaluate on every task `j` to get `R[i, j]`. Average accuracy, backward transfer, forward transfer and forgetting are all functions of that matrix (Section 6.1). A single final accuracy hides whether the model forgot old tasks or never learned new ones.

**Replay is the strongest simple baseline.** Chaudhry et al. found that experience replay with a tiny episodic memory, trained jointly on the current batch and memory samples, significantly outperformed methods designed for continual learning on four benchmarks, with gains of 7% to 17% when the memory held a single example per class, and that repeated training on tiny memories did not harm generalization.

**Losing the ability to learn is a second failure.** Dohare et al. showed that standard deep learning can lose plasticity over long task sequences: on a sequence of binary ImageNet tasks, accuracy fell from 89% on an early task to 77% by the 2,000th task, about the level of a linear network. Forgetting the old and failing to learn the new need different fixes.

**Protocol is part of the method.** Tuning hyperparameters on all tasks and then reporting a "continual" result leaks future data into the past. Tune on a held-out prefix of tasks or a separate task sequence, and report memory size, compute and whether the task id was used.

---

## 4. Types / Architectures / Strategies

### 4.1 Scenarios, with split MNIST as the example

Split MNIST divides the ten digits into five tasks of two digits each (0/1, 2/3, 4/5, 6/7, 8/9).

| Scenario | Test-time question on split MNIST | Task id at test | Output layer |
|---|---|---|---|
| Task-IL | Given the task, is it the first or second class (0 or 1)? | Given | One head per task |
| Domain-IL | Task unknown, is it an even or odd digit of its pair? | Not needed | One shared 2-way head |
| Class-IL | Task unknown, which digit 0 to 9? | Must be inferred | One growing 10-way head |

### 4.2 Method families

| Family | Methods | Mechanism | Stores old data | Extra parameters |
|---|---|---|---|---|
| Weight regularization | EWC, Online EWC, SI, MAS | Quadratic penalty on moving important weights | No | One importance value per weight |
| Functional regularization | LwF | Distill old outputs on new inputs | No (keeps a frozen model copy) | One model copy during training |
| Experience replay | ER, reservoir ER, DER, DER++ | Train on new batch plus memory batch | Yes, small buffer | No |
| Exemplar + classifier | iCaRL | Herding selection, nearest-mean-of-exemplars classifier, distillation | Yes, fixed budget | No |
| Generative replay | DGR, DGR+distill | Generator produces pseudo-samples of old tasks | No raw data, a generator | Generator network |
| Gradient projection | GEM, A-GEM | Project the new gradient so memory loss does not rise | Yes, small buffer | No |
| Parameter isolation | Progressive Networks, PackNet, HAT, per-task adapters | New parameters or masks per task | No | Grows with tasks |
| Bias correction (Class-IL) | Weight Aligning, BiC | Remove the classifier's bias toward recent classes | Small balanced set (BiC) | Two scalars (BiC) or none |
| Plasticity maintenance | Continual backprop, shrink and perturb | Reinitialize or perturb part of the network | No | No |

### 4.3 What each family assumes

| Family | Works best when | Breaks when |
|---|---|---|
| EWC, SI | Task id is given, tasks share low-level features | Class-IL, long sequences where penalties pile up and freeze the net |
| LwF | New task inputs resemble old ones | New inputs are far from old ones, so old outputs on them carry little information |
| Replay | Storing a small sample is allowed | Strict no-retention rules, buffer imbalance |
| Generative replay | Data are simple enough to generate well | Complex images, where generator quality limits replay quality |
| GEM, A-GEM | Small memory, memory loss must not rise | Memory too small to represent old tasks |
| Isolation | Task id is given, parameter growth is acceptable | Class-IL without a task router, many tasks on a fixed budget |

---

## 5. Architecture Diagrams

### Choosing a method family from your constraints

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["New task or<br/>new classes"]) --> B("Can you retrain<br/>on all data?")
    B -->|"yes"| R(["Retrain from scratch<br/>the upper bound"])
    B -->|"no"| C("May you store<br/>a small sample?")
    C -->|"yes"| D("Replay: ER, DER++,<br/>iCaRL + bias fix")
    C -->|"no"| E("Task id known<br/>at test time?")
    E -->|"yes"| F("EWC / SI, LwF,<br/>per-task heads<br/>or adapters")
    E -->|"no"| G("Generative or<br/>feature replay,<br/>LwF + bias fix")

    class A io
    class B,C,E mathOp
    class R base
    class D train
    class F req
    class G frozen
```

The first question is whether full retraining is possible, because it is the reference every continual method is measured against. The second is whether a buffer is allowed, because replay is the strongest family when it is.

### The accuracy matrix R and what each metric reads from it

```
R[i, j] = accuracy on task j after training on tasks 1..i   (T = 4 tasks, b = random-init accuracy)

                 eval task 1   eval task 2   eval task 3   eval task 4
after task 1       [0.95]        0.52 f        0.49          0.50        b = [0.50 0.50 0.50 0.50]
after task 2        0.81        [0.94]         0.55 f        0.51
after task 3        0.72         0.83         [0.93]         0.53 f
after task 4        0.66 *       0.77 *        0.85 *       [0.96] *

[ ]  diagonal R[i,i]: accuracy right after learning task i (plasticity)
 *   last row: average accuracy ACC = mean(R[T, :])                    = 0.810
 f   above the diagonal: accuracy BEFORE training on j (forward transfer)
     BWT = mean over j<T of R[T, j] - R[j, j] = (-0.29 - 0.17 - 0.08)/3 = -0.180
     FWT = mean over j>1 of R[j-1, j] - b[j]  = (0.02 + 0.05 + 0.03)/3  =  0.033
```

Backward transfer is negative when the model forgot: here task 1 lost 29 points. Forward transfer above zero means earlier tasks gave later ones a head start before any training on them.

### Class-IL on split MNIST: regularization fails, replay works

```mermaid
xychart-beta
    title "Split MNIST, Class-IL average accuracy (van de Ven and Tolias, 20 seeds)"
    x-axis ["Fine-tune", "EWC", "Online EWC", "SI", "LwF", "DGR", "DGR+distill", "iCaRL 2000", "Joint"]
    y-axis "accuracy %" 0 --> 100
    bar [19.90, 20.01, 19.96, 19.99, 23.85, 90.79, 91.79, 94.57, 97.94]
```

The three regularization methods score the same as plain fine-tuning, about 20%, which is the accuracy of a model that only knows the last task's two digits. Every method that replays something (generated samples or stored exemplars) is above 90%.

### A-GEM gradient projection

```
          g_ref (memory gradient)                  If g . g_ref >= 0: use g unchanged.
            ^                                      If g . g_ref <  0: remove the conflicting part
            |                                         g~ = g - (g . g_ref / g_ref . g_ref) g_ref
            |
            |        g~ (projected, g~ . g_ref = 0)     g~ is the closest vector to g that does not
  ----------+------------>                             raise the memory loss to first order.
             \           .
              \        .
               \     .
                v  .
                 g (new-task gradient, points away from g_ref)
```

The projection keeps as much of the new-task step as possible while making it orthogonal to the memory gradient, so the average loss on the memory buffer does not increase to first order. A-GEM uses one averaged memory gradient, which is why it is far cheaper than GEM's one constraint per past task.

### A production loop with a continual-learning gate

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    N(["New labeled<br/>increment"]) --> T("Train: new data<br/>+ replay buffer")
    T --> BC("Bias correction<br/>on new-class head")
    BC --> E("Eval every past<br/>task: new R row")
    E --> G("Gate: BWT and<br/>worst old task")
    G -->|"pass"| D(["Deploy and<br/>update buffer"])
    G -->|"fail"| F(["Full retrain<br/>or more replay"])

    class N io
    class T,BC train
    class E req
    class G mathOp
    class D base
    class F mathOp
```

The gate reads the new row of the accuracy matrix. A release that improves the new task but drops an old task below its floor goes back for more replay or a full retrain.

---

## 6. How It Works - Detailed Mechanics

All code is Python 3.10+ with type hints, using PyTorch 2.x and NumPy. The helpers assume a classifier `model(x) -> logits` with a single output layer that has one unit per class seen so far.

### 6.1 Metrics from the accuracy matrix

```python
from __future__ import annotations

import numpy as np


def cl_metrics(R: np.ndarray, b: np.ndarray | None = None) -> dict[str, float]:
    """R[i, j]: accuracy on task j after training on task i (0-indexed, T x T).
    b[j]: accuracy of a randomly initialized model on task j (for forward transfer)."""
    T = R.shape[0]
    acc = float(R[-1].mean())
    bwt = float(np.mean([R[-1, j] - R[j, j] for j in range(T - 1)]))
    # Chaudhry et al. forgetting: best accuracy ever reached on j minus final accuracy on j
    forgetting = float(np.mean([R[j:-1, j].max() - R[-1, j] for j in range(T - 1)]))
    out = {"ACC": acc, "BWT": bwt, "forgetting": forgetting}
    if b is not None:
        out["FWT"] = float(np.mean([R[j - 1, j] - b[j] for j in range(1, T)]))
    return out


R = np.array([
    [0.95, 0.52, 0.49, 0.50],
    [0.81, 0.94, 0.55, 0.51],
    [0.72, 0.83, 0.93, 0.53],
    [0.66, 0.77, 0.85, 0.96],
])
print(cl_metrics(R, b=np.full(4, 0.50)))
# ACC 0.810, BWT -0.180, forgetting 0.180, FWT 0.033
```

ACC, BWT and FWT are the definitions from Lopez-Paz and Ranzato's GEM paper. The forgetting measure is from Chaudhry et al.: for each old task, the drop from the best accuracy it ever had to its final accuracy. In this matrix every task peaked right after it was learned, so forgetting equals minus BWT. They differ when a later task raises an earlier one before it falls again. Always report ACC with BWT or forgetting, since a model that never learns anything new has zero forgetting.

### 6.2 Task-IL versus Class-IL evaluation

```python
import torch
import torch.nn.functional as F
from torch import Tensor, nn


@torch.no_grad()
def accuracy(
    model: nn.Module,
    loader: torch.utils.data.DataLoader,
    task_classes: list[int] | None,
    device: str = "cuda",
) -> float:
    """task_classes=None: Class-IL (argmax over all classes seen so far).
    task_classes=[...]: Task-IL (argmax only over this task's classes, i.e. the task id is given)."""
    model.eval()
    correct = total = 0
    for x, y in loader:
        logits = model(x.to(device))
        if task_classes is not None:
            mask = torch.full_like(logits, float("-inf"))
            mask[:, task_classes] = 0.0
            logits = logits + mask
        correct += (logits.argmax(dim=1).cpu() == y).sum().item()
        total += len(y)
    return correct / total


def fill_row(model: nn.Module, test_loaders: list, classes_per_task: list[list[int]], task_il: bool) -> list[float]:
    return [
        accuracy(model, loader, classes if task_il else None)
        for loader, classes in zip(test_loaders, classes_per_task)
    ]
```

The only difference between the two scenarios at evaluation time is the logit mask. Masking to the task's classes is legitimate only if the deployed system really knows the task id. Reporting Task-IL numbers for a system that will run without it is the most common way continual-learning results get inflated (Pitfall 1).

<!-- clip mask-hides-the-old-against-new-choice -->

### 6.3 EWC: a quadratic penalty weighted by the Fisher information

Kirkpatrick et al. treat the old task's posterior over weights as a Gaussian centred at the old optimum `theta*_A`, with precision given by the diagonal of the Fisher information `F`. Training on task B then minimizes `L_B(theta) + sum_i (lambda / 2) * F_i * (theta_i - theta*_A,i)^2`. Weights that mattered for task A (large `F_i`) are held near their old values. Weights that did not matter stay free.

```python
def fisher_diagonal(
    model: nn.Module,
    loader: torch.utils.data.DataLoader,
    n_samples: int = 1000,
    device: str = "cuda",
) -> dict[str, Tensor]:
    """Diagonal Fisher: E_x E_{y ~ p(y|x)} [ (d log p(y|x) / d theta)^2 ], one example at a time.
    Labels are SAMPLED from the model (true Fisher), not taken from the dataset (empirical Fisher)."""
    model.eval()                                   # no dropout noise in the importance estimate
    params = {n: p for n, p in model.named_parameters() if p.requires_grad}
    fisher = {n: torch.zeros_like(p) for n, p in params.items()}
    seen = 0
    for x, _ in loader:
        for xi in x:
            logits = model(xi.unsqueeze(0).to(device))
            y = torch.distributions.Categorical(logits=logits).sample()
            model.zero_grad(set_to_none=True)
            F.cross_entropy(logits, y).backward()          # = -log p(y|x) for one sample
            for n, p in params.items():
                if p.grad is not None:
                    fisher[n] += p.grad.detach() ** 2
            seen += 1
            if seen >= n_samples:
                return {n: f / seen for n, f in fisher.items()}
    return {n: f / seen for n, f in fisher.items()}


class EWC:
    """Online EWC: one anchor (the latest weights) and a decayed running Fisher (Schwarz et al.).
    gamma=1.0 accumulates Fisher over all tasks without decay."""

    def __init__(self, lam: float, gamma: float = 1.0) -> None:
        self.lam, self.gamma = lam, gamma
        self.fisher: dict[str, Tensor] = {}
        self.anchor: dict[str, Tensor] = {}

    def consolidate(self, model: nn.Module, fisher: dict[str, Tensor]) -> None:
        for n, f in fisher.items():
            old = torch.zeros_like(f)                  # a grown classifier has rows that the old Fisher lacks
            if n in self.fisher:
                old[tuple(map(slice, self.fisher[n].shape))] = self.fisher[n]
            self.fisher[n] = self.gamma * old + f
        self.anchor = {n: p.detach().clone() for n, p in model.named_parameters() if n in fisher}

    def penalty(self, model: nn.Module) -> Tensor:
        terms = [
            (self.fisher[n] * (p[tuple(map(slice, self.anchor[n].shape))] - self.anchor[n]) ** 2).sum()
            for n, p in model.named_parameters()
            if n in self.fisher
        ]
        return 0.5 * self.lam * torch.stack(terms).sum() if terms else torch.zeros(())
```

The original EWC keeps one penalty per past task, each with its own anchor and Fisher, so memory grows linearly with the number of tasks. Online EWC keeps one anchor and a running Fisher, so memory stays at two extra copies of the weights. `lambda` has no universal value: its scale depends on the Fisher magnitude, so sweep it on a log grid against a held-out task sequence. In Class-IL the classifier layer grows new output units. The slice in `penalty` keeps the penalty on the old rows and leaves the new rows free, because they have no Fisher yet.

<!-- clip new-task-drags-the-weights-off -->

### 6.4 Synaptic Intelligence: importance from the training path

SI (Zenke, Poole and Ganguli) computes importance online, during training, instead of after it. For each weight it sums `-g_k * delta_k` over training steps (the weight's contribution to the drop in loss), then divides by the total squared movement over the task plus a damping term `xi`.

```python
class SynapticIntelligence:
    def __init__(self, model: nn.Module, c: float = 0.1, xi: float = 1e-3) -> None:
        self.c, self.xi = c, xi
        self.params = {n: p for n, p in model.named_parameters() if p.requires_grad}
        zeros = {n: torch.zeros_like(p) for n, p in self.params.items()}
        self.path = {n: z.clone() for n, z in zeros.items()}      # running sum of -g * delta, this task
        self.omega = {n: z.clone() for n, z in zeros.items()}     # consolidated importance
        self.prev = {n: p.detach().clone() for n, p in self.params.items()}
        self.anchor = {n: p.detach().clone() for n, p in self.params.items()}

    def after_step(self, grads: dict[str, Tensor]) -> None:
        """Call after optimizer.step() with the gradients used for that step."""
        for n, p in self.params.items():
            delta = p.detach() - self.prev[n]
            self.path[n] -= grads[n] * delta
            self.prev[n] = p.detach().clone()

    def consolidate(self) -> None:
        for n, p in self.params.items():
            total = p.detach() - self.anchor[n]
            self.omega[n] += self.path[n] / (total**2 + self.xi)
            self.path[n].zero_()
            self.anchor[n] = p.detach().clone()

    def penalty(self) -> Tensor:
        return self.c * sum((self.omega[n] * (p - self.anchor[n]) ** 2).sum() for n, p in self.params.items())
```

SI needs no extra pass over data after each task, which suits streams. The paper accumulates the gradient of the task loss alone. Many implementations use the gradient of the total loss (task loss plus penalty), which is simpler and slightly different. Like EWC, SI keeps weights near the old optimum and does nothing to make the classifier choose correctly between old and new classes, which is why both fail in Class-IL.

### 6.5 Learning without Forgetting: distill the old model on new data

LwF (Li and Hoiem) records the old model's outputs on the new task's inputs before training, then trains the new task while matching those outputs. No old data is stored.

```python
def lwf_loss(
    new_logits_old_classes: Tensor,
    old_logits: Tensor,
    temperature: float = 2.0,
) -> Tensor:
    """KL distillation from the frozen old model, scaled by T^2 so gradients keep their size.
    Li and Hoiem use temperature 2 and weight the term equally with the new-task loss."""
    t = temperature
    return F.kl_div(
        F.log_softmax(new_logits_old_classes / t, dim=1),
        F.softmax(old_logits / t, dim=1),
        reduction="batchmean",
    ) * (t * t)


def lwf_step(model: nn.Module, old_model: nn.Module, opt: torch.optim.Optimizer,
             x: Tensor, y: Tensor, n_old: int, alpha: float = 1.0) -> float:
    with torch.no_grad():
        old_logits = old_model(x)[:, :n_old]
    logits = model(x)
    loss = F.cross_entropy(logits, y) + alpha * lwf_loss(logits[:, :n_old], old_logits)
    opt.zero_grad(set_to_none=True)
    loss.backward()
    opt.step()
    return float(loss)
```

LwF regularizes the function, not the weights, which is often more effective than EWC. Its limit is the input distribution: the old model's outputs on new-task images carry information about old tasks only if the new images resemble old ones. When the new task's inputs are far from the old ones (MNIST digits followed by street signs), the distillation targets say little and LwF forgets. van de Ven and Tolias found LwF worked on split MNIST but not on permuted MNIST, where every task's inputs are a different pixel permutation.

### 6.6 Experience replay with a reservoir buffer, and DER++

```python
import random
from dataclasses import dataclass


@dataclass
class Item:
    x: Tensor
    y: int
    logits: Tensor | None = None     # stored for DER / DER++


class ReservoirBuffer:
    """Every example seen so far has the same probability capacity / n_seen of being in memory."""

    def __init__(self, capacity: int, seed: int = 0) -> None:
        self.capacity = capacity
        self.items: list[Item] = []
        self.n_seen = 0
        self.rng = random.Random(seed)

    def add(self, x: Tensor, y: Tensor, logits: Tensor | None = None) -> None:
        for i in range(len(y)):
            item = Item(x[i].detach().cpu(), int(y[i]), None if logits is None else logits[i].detach().cpu())
            self.n_seen += 1
            if len(self.items) < self.capacity:
                self.items.append(item)
            else:
                j = self.rng.randrange(self.n_seen)
                if j < self.capacity:
                    self.items[j] = item

    def sample(self, k: int) -> list[Item]:
        return self.rng.sample(self.items, min(k, len(self.items)))


def with_replay(buf: ReservoirBuffer, x: Tensor, y: Tensor, device: str = "cuda") -> tuple[Tensor, Tensor]:
    """Append an equal-sized memory batch to the current batch (same batch, so BatchNorm sees both)."""
    replay = buf.sample(len(y))
    if not replay:
        return x, y
    xr = torch.stack([r.x for r in replay]).to(device)
    yr = torch.tensor([r.y for r in replay], device=device)
    return torch.cat([x, xr]), torch.cat([y, yr])


def er_step(model: nn.Module, opt: torch.optim.Optimizer, buf: ReservoirBuffer,
            x: Tensor, y: Tensor, device: str = "cuda") -> float:
    xb, yb = with_replay(buf, x, y, device)
    loss = F.cross_entropy(model(xb), yb)
    opt.zero_grad(set_to_none=True)
    loss.backward()
    opt.step()
    return float(loss)


def der_pp_loss(model: nn.Module, buf: ReservoirBuffer, x: Tensor, y: Tensor,
                alpha: float, beta: float, device: str = "cuda") -> Tensor:
    """DER++ (Buzzega et al.): current CE + alpha * MSE to stored logits + beta * CE on stored labels."""
    loss = F.cross_entropy(model(x), y)
    a, b = buf.sample(len(y)), buf.sample(len(y))
    if a:
        xa = torch.stack([r.x for r in a]).to(device)
        za = torch.stack([r.logits for r in a]).to(device)
        loss = loss + alpha * F.mse_loss(model(xa)[:, : za.size(1)], za)
    if b:
        xb = torch.stack([r.x for r in b]).to(device)
        yb = torch.tensor([r.y for r in b], device=device)
        loss = loss + beta * F.cross_entropy(model(xb), yb)
    return loss
```

Reservoir sampling needs no task boundaries, so it works on streams. Each new example replaces a random slot with probability `capacity / n_seen`, which keeps memory an unbiased sample of the whole history. For a fixed number of tasks with known boundaries, a class-balanced buffer (equal slots per class, shrunk as classes arrive) is usually better for Class-IL because it keeps rare old classes represented. DER stores the logits the model produced when the example was added, so replay also preserves the old function (dark knowledge), and DER++ adds the stored labels as well.

<!-- clip late-guest-same-chance -->

Memory arithmetic: a 2,000-image buffer of 32 x 32 x 3 uint8 images is 2,000 x 3,072 bytes, about 6.1 MB. Storing 100-class logits as float32 adds 2,000 x 400 bytes, about 0.8 MB. For most image tasks, the buffer is small next to the model and the optimizer state.

### 6.7 iCaRL: herding exemplars and a nearest-mean classifier

iCaRL (Rebuffi et al.) keeps a fixed total budget `K` of exemplars, split evenly across classes, picks them by herding, trains with classification plus distillation, and classifies by the nearest mean of exemplars (NME) in feature space.

```python
@torch.no_grad()
def herding(features: Tensor, m: int) -> list[int]:
    """Greedily pick m examples whose running feature mean best approximates the class mean."""
    feats = F.normalize(features, dim=1)
    mu = feats.mean(dim=0)
    chosen: list[int] = []
    running = torch.zeros_like(mu)
    for k in range(1, m + 1):
        dist = (mu - (running + feats) / k).norm(dim=1)
        if chosen:
            dist[chosen] = float("inf")
        i = int(dist.argmin())
        chosen.append(i)
        running += feats[i]
    return chosen


@torch.no_grad()
def nme_predict(query_feats: Tensor, class_means: Tensor) -> Tensor:
    """class_means: [C, d], normalized mean feature of each class's exemplars."""
    q = F.normalize(query_feats, dim=1)
    return torch.cdist(q, F.normalize(class_means, dim=1)).argmin(dim=1)
```

With `K = 2000` and 100 classes, each class keeps 20 exemplars. When 10 new classes arrive, the per-class quota for 110 classes drops to 18, and herding order makes the shrink trivial: drop the last-chosen exemplars. The NME classifier sidesteps the bias of a softmax head toward recent classes, because class means do not depend on how many training steps each class received.

### 6.8 GEM and A-GEM: never raise the memory loss

```python
def flat_grad(model: nn.Module) -> Tensor:
    return torch.cat([p.grad.reshape(-1) for p in model.parameters() if p.grad is not None])


def assign_flat_grad(model: nn.Module, g: Tensor) -> None:
    i = 0
    for p in model.parameters():
        if p.grad is not None:
            n = p.grad.numel()
            p.grad.copy_(g[i : i + n].view_as(p.grad))
            i += n


def agem_step(model: nn.Module, opt: torch.optim.Optimizer, x: Tensor, y: Tensor,
              x_mem: Tensor, y_mem: Tensor) -> None:
    opt.zero_grad(set_to_none=True)
    F.cross_entropy(model(x_mem), y_mem).backward()
    g_ref = flat_grad(model).clone()
    opt.zero_grad(set_to_none=True)
    F.cross_entropy(model(x), y).backward()
    g = flat_grad(model)
    dot = torch.dot(g, g_ref)
    if dot < 0:                                     # the step would raise the memory loss
        g = g - dot / torch.dot(g_ref, g_ref) * g_ref
        assign_flat_grad(model, g)
    opt.step()
```

GEM solves a quadratic program with one constraint per past task (the new gradient may not have a negative dot product with any task's memory gradient). A-GEM replaces those constraints with one, against the gradient on a random memory batch, which reduces the cost to two backward passes per step. Chaudhry et al. report that A-GEM matches or beats GEM while being almost as computationally and memory efficient as EWC.

### 6.9 Class-IL bias toward new classes, and two fixes

After training on new classes with only a small buffer for the old ones, the classifier sees far more new-class examples. The weight vectors of new classes grow larger, and the model predicts new classes too often. Two light fixes:

```python
@torch.no_grad()
def weight_align(fc: nn.Linear, n_old: int) -> None:
    """Weight Aligning (Zhao et al.): rescale new-class weight vectors so their mean norm
    matches the old classes' mean norm. No extra data, no extra training."""
    norms = fc.weight.norm(dim=1)
    gamma = norms[:n_old].mean() / norms[n_old:].mean()
    fc.weight[n_old:] *= gamma


class BiasCorrection(nn.Module):
    """BiC (Wu et al.): two scalars applied to the newest classes' logits,
    trained on a small class-balanced validation split after the main training stage."""

    def __init__(self) -> None:
        super().__init__()
        self.alpha = nn.Parameter(torch.ones(1))
        self.beta = nn.Parameter(torch.zeros(1))

    def forward(self, logits: Tensor, n_old: int) -> Tensor:
        return torch.cat([logits[:, :n_old], self.alpha * logits[:, n_old:] + self.beta], dim=1)
```

A quick diagnostic before either fix: on a test set balanced across all classes seen so far, plot the fraction of predictions that land on the newest task's classes. If it is far above that task's share of classes, the head is biased and the old-task accuracy loss is partly a calibration problem, not a representation problem.

<!-- clip new-class-rows-grow-taller -->

### 6.10 Loss of plasticity: detect it, then restore it

```python
@torch.no_grad()
def plasticity_stats(model: nn.Module, x: Tensor) -> dict[str, float]:
    """Dead-unit fraction per ReLU layer and total weight norm, two signals Dohare et al. track."""
    dead: list[float] = []
    hooks = []

    def hook(_m: nn.Module, _inp: tuple, out: Tensor) -> None:
        dead.append(float((out.reshape(out.size(0), -1) <= 0).all(dim=0).float().mean()))

    for m in model.modules():
        if isinstance(m, nn.ReLU):
            hooks.append(m.register_forward_hook(hook))
    model(x)
    for h in hooks:
        h.remove()
    w_norm = float(torch.sqrt(sum((p**2).sum() for p in model.parameters())))
    return {"dead_fraction": float(np.mean(dead)) if dead else 0.0, "weight_norm": w_norm}


@torch.no_grad()
def shrink_and_perturb(model: nn.Module, shrink: float = 0.4, sigma: float = 1e-3) -> None:
    """Ash and Adams: before training on new data, scale weights down and add small noise."""
    for p in model.parameters():
        p.mul_(shrink).add_(sigma * torch.randn_like(p))
```

Loss of plasticity shows up as a falling diagonal in the accuracy matrix (each new task learned less well than the last) while BWT may look fine. Dohare et al. track the growth of dead units and of weight magnitude. Their continual backpropagation reinitializes a small fraction of the least-used units on every step and, they report, appears to maintain plasticity indefinitely. Ash and Adams found a related effect in plain retraining: a network warm-started from an earlier model generalizes worse than one trained from scratch on all the data, and shrink and perturb recovers much of the gap. The `shrink` and `sigma` values above are starting points to tune, not values from the paper.

### 6.11 The training loop that ties it together

```python
def train_sequence(
    model: nn.Module,
    tasks: list[tuple[torch.utils.data.DataLoader, torch.utils.data.DataLoader, list[int]]],
    buf: ReservoirBuffer,
    ewc: EWC | None = None,
    epochs: int = 1,
    lr: float = 0.01,
    device: str = "cuda",
) -> np.ndarray:
    """tasks: (train_loader, test_loader, classes) per task. Returns the Class-IL accuracy matrix."""
    T = len(tasks)
    R = np.zeros((T, T))
    model.to(device)
    for i, (train_loader, _, _) in enumerate(tasks):
        opt = torch.optim.SGD(model.parameters(), lr=lr, momentum=0.9)
        model.train()
        for _ in range(epochs):
            for x, y in train_loader:
                x, y = x.to(device), y.to(device)
                xb, yb = with_replay(buf, x, y, device)
                loss = F.cross_entropy(model(xb), yb)
                if ewc is not None:
                    loss = loss + ewc.penalty(model)
                opt.zero_grad(set_to_none=True)
                loss.backward()
                opt.step()
                buf.add(x, y)
        if ewc is not None:
            ewc.consolidate(model, fisher_diagonal(model, train_loader, device=device))
        R[i] = [accuracy(model, test, None, device) for _, test, _ in tasks]
    return R
```

`R` comes back with every row filled, including accuracy on tasks not yet trained, which feeds forward transfer. Run the same loop with `buf` of capacity 0 and no EWC to get the fine-tuning lower bound, and train once on the union of all tasks for the joint upper bound. Report the method between those two numbers.

---

## 7. Real-World Examples

**Split and permuted MNIST across the three scenarios (van de Ven and Tolias, 2019).** Average accuracy over all tasks, 20 seeds each.

| Method | Split MNIST Task-IL | Split MNIST Domain-IL | Split MNIST Class-IL | Permuted MNIST Class-IL |
|---|---|---|---|---|
| Fine-tune (lower bound) | 87.19 | 59.21 | 19.90 | 17.26 |
| EWC | 98.64 | 63.95 | 20.01 | 25.04 |
| Online EWC | 99.12 | 64.32 | 19.96 | 33.88 |
| SI | 99.09 | 65.36 | 19.99 | 29.31 |
| LwF | 99.57 | 71.50 | 23.85 | 22.64 |
| DGR (generative replay) | 99.50 | 95.72 | 90.79 | 92.19 |
| DGR+distill | 99.61 | 96.83 | 91.79 | 96.38 |
| iCaRL (2,000 exemplars) | - | - | 94.57 | 94.85 |
| Joint training (upper bound) | 99.66 | 98.42 | 97.94 | 97.59 |

Every method looks good in Task-IL. In Class-IL only the replay-based methods are far from the lower bound. The paper turned "which method is best" into "which scenario are you in".

**EWC on Atari (Kirkpatrick et al., PNAS 2017).** The EWC paper introduced the Fisher-weighted penalty and tested it on permuted MNIST and on deep Q-network agents playing Atari 2600 games in sequence, where a single network with EWC kept playing several games that plain training forgot.

**Tiny episodic memories (Chaudhry et al., 2019).** Experience replay with a tiny memory, trained jointly with the current batch, significantly outperformed continual-learning methods built for the purpose on four benchmarks in a single-pass setting, with 7% to 17% gains from just one stored example per class. This result made small-buffer replay the standard baseline.

**GDumb (Prabhu, Torr and Dokania, ECCV 2020).** A deliberately simple learner: greedily fill a class-balanced memory, ignore the stream otherwise, and train a model from scratch on the memory alone at test time. The authors report that it outperformed many published methods across the continual-learning formulations they examined, which questioned how much of the reported progress came from the methods rather than from the stored data.

**Loss of plasticity (Dohare et al., Nature 2024).** On thousands of binary classification tasks built from ImageNet, standard networks fell from 89% accuracy on an early task to 77% by the 2,000th task, about the level of a linear network. Continual backpropagation, which reinitializes a small fraction of less-used units, maintained plasticity in their experiments.

**Production recommenders train continuously.** ByteDance's Monolith system trains on streaming data in real time and synchronizes parameters frequently from training to serving. For recommenders the goal is recency on the current stream rather than retention of old tasks, so it is continual training without the forgetting framing, and it relies on online evaluation rather than an accuracy matrix.

**LLM continual pretraining.** Replay of a fraction of earlier data plus learning-rate re-warming is the standard recipe for updating a pretrained language model on new data. The details are in [Continual Learning and Test-Time Memory](../../llm/data_flywheels_and_continuous_learning/continual_learning_and_test_time_memory.md).

---

## 8. Tradeoffs

**Method families:**

| Family | Memory cost | Compute per step | Privacy (stores raw data) | Class-IL | Long sequences |
|---|---|---|---|---|---|
| Fine-tuning | None | 1x | No | Fails | Fails |
| EWC / Online EWC | 2 weight copies (online) | About 1x, plus a Fisher pass per task | No | Fails | Penalties accumulate and stiffen the net |
| SI | 4 weight-sized buffers | About 1x | No | Fails | Same as EWC |
| LwF | 1 frozen model during training | About 1.5x (extra forward) | No | Weak | Weak when inputs drift far |
| ER / DER++ | Small buffer (MBs for images) | About 2x (double batch) | Yes | Strong | Strong, buffer per class shrinks |
| iCaRL | Fixed exemplar budget | About 2x | Yes | Strong | Strong |
| Generative replay | Generator network | 2x or more, plus generator training | No | Strong on simple data | Generator quality drifts |
| A-GEM | Small buffer | About 2x (two backward passes) | Yes | Moderate | Moderate |
| Isolation (PNN, adapters) | Grows per task | 1x | No | Needs a task router | Parameters grow without bound (PNN) |

**System-level choices:**

| Strategy | Accuracy on old and new | Compute per update | Data you must keep | When it fits |
|---|---|---|---|---|
| Retrain from scratch on all data | Best (the joint upper bound) | Highest, grows with history | All of it | Data retained, budget allows, release cadence is slow |
| Warm-start fine-tune on new data only | Old tasks drop | Lowest | New data | New data covers the whole distribution, old classes reappear |
| Warm-start with replay buffer | Close to joint with a good buffer | Low | A buffer | Retention limits, frequent increments |
| Regularization only | Fine in Task-IL, poor in Class-IL | Low | Nothing old | Task id known, no data may be kept |
| Per-task adapters on a frozen base | No forgetting of old tasks | Low | Nothing old | Task id known, many related tasks |

**Buffer size versus accuracy (rule of thumb, tune on your data):**

| Buffer per class | Typical effect in Class-IL image benchmarks |
|---|---|
| 0 | Close to the fine-tuning lower bound |
| 1 | A large jump over no memory (Chaudhry et al.: 7% to 17%) |
| 10 to 20 | Most of the gap to joint training closes for small datasets |
| 50 or more | Diminishing returns, approach full retraining |

The middle rows are a rule of thumb, not a published curve: the curve depends on dataset, model and class count.

---

## 9. When to Use / When NOT to Use

**Use continual-learning methods when:**
- Old data cannot be kept, by law, contract or retention policy, but the model must keep its old skills.
- Retraining from scratch on all history at every release costs too much compute or time for the release cadence.
- The model runs on a device that learns locally (robots, on-device personalization) and cannot store or upload history.
- New classes arrive in increments and old classes rarely reappear in fresh data.

**Choose the family by constraint:**
- A small buffer is allowed: replay (ER or DER++), plus weight aligning or BiC for Class-IL. This is the default.
- No buffer, task id known at test time: per-task heads or adapters, EWC or SI, LwF.
- No buffer, task id unknown: generative or feature replay, LwF with bias correction, and expect a large gap to joint training.
- Very long sequences: monitor plasticity and add shrink and perturb or continual backprop.

**Do NOT use continual-learning methods when:**
- You can afford to retrain on all data at each release. Full retraining is the upper bound, simpler to debug, and avoids warm-start generalization loss.
- Old classes keep appearing in fresh data. Periodic retraining on a recent window already covers them, and the problem is drift, not forgetting.
- The task is really adaptation to one new domain. Use [Transfer Learning and Domain Adaptation](../transfer_learning_and_domain_adaptation/transfer_learning_and_domain_adaptation.md).
- You cannot evaluate on old tasks. Without a frozen per-task test set you cannot see forgetting, and the method is unaudited.

---

## 10. Common Pitfalls

The war stories below are illustrative composites with constructed numbers. The mechanisms are the ones documented in the cited papers.

**Pitfall 1 - Reporting Task-IL accuracy for a Class-IL deployment.** A team reported 96% average accuracy for EWC on a five-increment product classifier. Their evaluation masked logits to the increment's classes, which assumes the task id is known. The deployed service had no task id. Re-evaluated without the mask, the same model scored 31%, close to plain fine-tuning.

```python
# BROKEN: masks logits to the increment's classes, i.e. assumes the task id at test time
row = [accuracy(model, test_loaders[j], classes_per_task[j]) for j in range(T)]
```

```python
# FIX: evaluate the way the system runs: argmax over every class seen so far
row = [accuracy(model, test_loaders[j], None) for j in range(T)]
task_il_row = [accuracy(model, test_loaders[j], classes_per_task[j]) for j in range(T)]  # report both, label both
```

The mask removes the hardest part of Class-IL, choosing between old and new classes, so it hides exactly the error regularization methods make. It is silent because the code runs, the numbers look like published Task-IL results, and nothing in the training loop knows how the model will be served.

**Pitfall 2 - Fisher from a squared mini-batch gradient.** An EWC implementation squared the gradient of the mean batch loss instead of averaging squared per-example gradients. With batch size 128, per-example gradients partly cancel inside the mean, so the estimate was far smaller and noisier than the Fisher. The penalty barely constrained anything, and the team concluded EWC "does not work" on their data.

```python
# BROKEN: square of the batch-mean gradient, not the mean of squared per-example gradients
loss = F.cross_entropy(model(x), y)        # x: [128, ...], y from the dataset
loss.backward()
fisher = {n: p.grad.detach() ** 2 for n, p in model.named_parameters()}
```

```python
# FIX: per-example gradients, labels sampled from the model's own predictive distribution
fisher = fisher_diagonal(model, loader, n_samples=1000)    # Section 6.3
```

The square of an average is not the average of squares: for gradients that point in different directions, the first can be close to zero while the second is large. Using dataset labels instead of sampled labels (the empirical Fisher) is a second, smaller distortion. Neither raises an error, and both only show up as a penalty that does too little.

**Pitfall 3 - A FIFO buffer instead of a reservoir.** A stream learner kept "the last 5,000 examples" as its replay memory. After a month, the buffer held only the most recent two weeks, and accuracy on classes that had not appeared since then fell to near zero. A reservoir (or a class-balanced) buffer keeps a sample of the whole history.

<!-- clip fifo-drops-old-reservoir-keeps-all -->

**Pitfall 4 - Tuning hyperparameters on the whole task sequence.** A paper-style experiment swept EWC `lambda`, learning rate and epochs using accuracy at the end of all ten tasks, then reported that accuracy. The chosen settings depended on tasks the learner was supposed not to know about yet. Tune on the first few tasks or on a separate sequence, then fix the settings and run the real sequence once.

**Pitfall 5 - Ignoring classifier bias after an increment.** After adding 20 new classes with a 20-per-class buffer, the model predicted a new class for 58% of a balanced test set where new classes were 20% of the classes. The team tried a bigger buffer first. Weight aligning (Section 6.9) fixed most of it with three lines and no extra data.

**Pitfall 6 - BatchNorm statistics drift.** A replay setup trained BatchNorm on batches dominated by new-task data, so running statistics tracked the newest distribution, and old-task accuracy dropped at evaluation even though the weights barely moved. Mix replay samples into every batch (not in separate batches), or use group or layer normalization in continual setups.

**Pitfall 7 - Measuring forgetting but not plasticity.** A long-running continual learner showed stable BWT for months while each new increment reached lower accuracy than the last. The diagonal of the accuracy matrix fell from 0.91 to 0.74 over 30 increments. Track `R[i, i]` as its own metric, monitor dead units and weight norm, and apply shrink and perturb or periodic partial reinitialization.

---

## 11. Technologies & Tools

| Tool | Purpose | Notes |
|---|---|---|
| Avalanche (ContinualAI) | End-to-end PyTorch continual-learning library | Strategies include Naive, EWC, LwF, GEM, AGEM, SI, MAS, Replay, GDumb, iCaRL, PNN; benchmarks such as `SplitMNIST`; `forgetting_metrics` |
| Mammoth | PyTorch framework from the DER authors | Reference implementations of DER, DER++ and many replay methods |
| PyTorch | Training, hooks, per-example gradients | `torch.func.vmap` with `torch.func.grad` speeds up Fisher estimation |

- Benchmarks: Split MNIST, permuted MNIST, split CIFAR-100, CORe50 and CLEAR. Report the scenario with every result.
- Experiment tracking stores the accuracy matrix per run. See [Experiment Tracking and Versioning](../experiment_tracking_and_versioning/experiment_tracking_and_versioning.md).
- Drift monitoring decides when an increment is needed. See [Monitoring and Drift Detection](../monitoring_and_drift_detection/monitoring_and_drift_detection.md).

---

## 12. Interview Questions with Answers

**Q: Why do EWC and SI work in task-incremental learning but fail in class-incremental learning?**
**Short:** They keep important weights near old values but do nothing to make the classifier choose between old and new classes, which is the core difficulty of class-incremental learning.
In Task-IL the task id selects a head, so keeping the shared features stable is enough. In Class-IL the model must also decide whether an input belongs to an old or a new task, and training only on new classes pushes the output layer to prefer them. van de Ven and Tolias measured EWC at 98.64% in Task-IL split MNIST and 20.01% in Class-IL, the same as fine-tuning. Use replay, ideally with bias correction, whenever the task id is unknown at test time.

**Q: What is catastrophic forgetting and why does gradient descent cause it?**
**Short:** It is the loss of earlier skills when a network is trained on new data, because the new loss alone drives updates and nothing in it protects weights the old tasks relied on.
All tasks share one weight vector, and each gradient step moves it toward a low-loss region for the current data. Where those steps overlap with directions the old tasks need, old performance falls, often within a few epochs. The effect was described in connectionist networks by McCloskey and Cohen and by Ratcliff and holds for deep networks. Every remedy adds old-task signal back into the update: stored data, a weight penalty, distillation targets, or separate parameters.

**Q: What is the stability-plasticity dilemma?**
**Short:** A model stable enough to keep old knowledge resists learning new things, and one plastic enough to learn quickly overwrites old knowledge; continual learning methods choose a point between.
Strong regularization or frozen parameters give stability but slow or block new learning. Free fine-tuning gives plasticity but forgets. The accuracy matrix shows both sides: the diagonal measures plasticity and backward transfer measures stability. Tune a method's strength (EWC lambda, replay ratio, distillation weight) on a held-out task sequence by looking at both, not just final average accuracy.

**Q: What are task-incremental, domain-incremental and class-incremental learning?**
**Short:** Task-IL gives the task id at test time, Domain-IL keeps one label space under changing inputs, and Class-IL adds new classes and must pick among all classes without a task id.
On split MNIST, Task-IL asks whether a digit is the first or second of a known pair, Domain-IL asks whether it is the even or odd member without knowing the pair, and Class-IL asks which digit 0 to 9 it is. Difficulty rises in that order because the model must infer more at test time. Results do not transfer between scenarios, so a paper's numbers mean little until you know which one it used.

**Q: How does Elastic Weight Consolidation work?**
**Short:** EWC adds a quadratic penalty that pulls each weight toward its value after the previous task, weighted by its diagonal Fisher information, so important weights move little.
The penalty is `sum_i (lambda/2) * F_i * (theta_i - theta*_i)^2`, a Laplace approximation of the old task's posterior around its optimum. The Fisher is the expected squared gradient of the log-likelihood with labels sampled from the model, estimated per example over around a thousand samples. The original method keeps one penalty per task, while Online EWC keeps one anchor and a decayed running Fisher. Sweep lambda on a log grid, because its scale depends on the Fisher magnitude.

**Q: What goes wrong when you estimate the EWC Fisher from mini-batch gradients?**
**Short:** Squaring the batch-mean gradient is not the mean of squared per-example gradients; cancellation inside the batch shrinks the estimate, so the penalty constrains far too little.
For gradients pointing in different directions, the average can be near zero while each example's squared gradient is large. The bias grows with batch size, so a batch of 128 can underestimate badly. Using dataset labels instead of labels sampled from the model gives the empirical Fisher, a second distortion. Compute per-example gradients (a loop, or `torch.func` vmap of grad), sample labels from the model, and check that the penalty actually moves the loss.

**Q: How does Synaptic Intelligence differ from EWC?**
**Short:** SI estimates each weight's importance online from its contribution to the loss decrease along the training path, while EWC computes Fisher information in a separate pass after each task.
SI accumulates `-g * delta` for each weight during training, then divides by the weight's total squared movement over the task plus a damping term `xi`. That needs no extra data pass and suits streams with soft boundaries. The penalty has the same quadratic form as EWC, so SI shares EWC's weakness: it stabilizes features but does not fix the old-versus-new choice in Class-IL. Its scores on split MNIST Class-IL (19.99%) match EWC's.

**Q: How does Learning without Forgetting work, and when does it fail?**
**Short:** LwF records the old model's outputs on new-task inputs and distills them while learning the new task, storing no old data; it fails when new inputs differ a lot from old ones.
Before training on task t, the frozen old model labels the new images with soft targets for the old classes. Training adds a temperature-scaled distillation term (Li and Hoiem use temperature 2) to the new-task loss. The targets carry old-task information only if the new inputs activate old-task features, so LwF works when tasks share an input distribution and breaks when they do not. van de Ven and Tolias found it helped on split MNIST but not on permuted MNIST.

**Q: Why is experience replay such a strong baseline, and how big must the buffer be?**
**Short:** Replay puts real old-task examples back into the loss, which directly prevents interference; even one stored example per class gave Chaudhry et al. gains of 7% to 17%.
Mixing a memory batch into each step makes the update reduce loss on old and new data together, which is the joint-training objective approximated with a sample. Chaudhry et al. found tiny-memory replay beat purpose-built continual-learning methods on four benchmarks, and that repeated training on tiny memories did not hurt generalization. A few to a few dozen examples per class usually closes most of the gap on small image datasets. Make a small buffer the baseline before trying anything more complex.

**Q: Why use reservoir sampling for a replay buffer?**
**Short:** Reservoir sampling keeps every example seen so far in memory with equal probability capacity over n_seen, so the buffer is an unbiased sample of the whole stream without knowing task boundaries.
Each new example replaces a random slot with probability `capacity / n_seen`. A FIFO buffer, by contrast, holds only the most recent data and forgets everything older than its window. Reservoir sampling is ideal for task-free streams. With known boundaries in Class-IL, a class-balanced buffer is often better, because a reservoir under-represents classes that were seen briefly.

**Q: How does iCaRL choose and use exemplars?**
**Short:** iCaRL fills a fixed exemplar budget per class by herding, trains with classification plus distillation, and classifies by the nearest mean of exemplars in feature space.
Herding greedily adds the example that brings the running mean of chosen features closest to the true class mean, so the first exemplars are the most representative and shrinking the set means dropping the last ones. With a budget of 2,000 and 100 classes, each class keeps 20. The nearest-mean classifier avoids the softmax head's bias toward recent classes. iCaRL scored 94.57% on split MNIST Class-IL, near joint training at 97.94%.

**Q: What are GEM and A-GEM?**
**Short:** Both store a small memory and modify the gradient so the loss on memory does not increase; GEM uses one constraint per past task, A-GEM uses one averaged memory gradient.
GEM solves a quadratic program to find the closest gradient to the proposed one that has a non-negative dot product with every past task's memory gradient. A-GEM checks one constraint: if the new gradient conflicts with the gradient on a memory batch, it projects out the conflicting component. That costs two backward passes per step. Chaudhry et al. report A-GEM matches or beats GEM while being nearly as efficient as EWC.

**Q: What are average accuracy, backward transfer and forward transfer?**
**Short:** From the accuracy matrix, ACC is the mean final accuracy over tasks, BWT is the mean change on old tasks since they were learned, and FWT is the gain on a task before training on it.
With `R[i, j]` as accuracy on task j after task i, ACC is the mean of the last row. BWT averages `R[T, j] - R[j, j]` over old tasks and is negative when the model forgot. FWT averages `R[j-1, j]` minus a random-init baseline and shows whether earlier tasks help later ones. Chaudhry et al.'s forgetting measure uses each task's best past accuracy instead of the diagonal. Report ACC with BWT or forgetting, plus the diagonal for plasticity.

**Q: Why does a class-incremental model over-predict the newest classes, and how do you fix it?**
**Short:** New classes get far more training examples than buffered old classes, so their weight vectors and logits grow larger; weight aligning or a BiC layer rebalances the head.
After an increment the output layer has seen thousands of new-class examples and only a few per old class. The new classes' weight norms rise, and predictions skew toward them. Weight Aligning rescales new-class weights so their mean norm matches the old classes, with no data. BiC trains two scalars on new-class logits using a small balanced validation set. Check the share of predictions on new classes on a balanced test set before and after.

**Q: What is loss of plasticity, and how is it different from forgetting?**
**Short:** Loss of plasticity is a network gradually losing the ability to learn new tasks over a long sequence, while forgetting is losing old tasks; it shows up as a falling diagonal in the accuracy matrix.
Dohare et al. showed accuracy on binary ImageNet tasks falling from 89% on an early task to 77% by the 2,000th task, about linear-network level. Symptoms include growing weight magnitudes and more dead units. Their continual backpropagation reinitializes a small fraction of less-used units and kept plasticity in their experiments. Shrink and perturb (scale weights down, add small noise) is a lighter fix. Track the diagonal separately from BWT.

**Q: What did GDumb show about continual-learning benchmarks?**
**Short:** A learner that only fills a class-balanced memory and trains from scratch on it at test time outperformed many published methods, so much reported progress came from stored data, not algorithms.
GDumb ignores the stream except to add samples greedily under a per-class balance, then trains a fresh model on the memory alone. Its strong results across formulations suggest that many benchmarks reward memory more than learning rules. Use it, along with tiny-memory ER, as a sanity baseline: a new method that does not beat GDumb at the same memory budget has not shown much.

**Q: Your team adds new product categories every month. Retrain from scratch or update continually?**
**Short:** Retrain from scratch if the data is kept and compute fits the cadence; otherwise warm-start with a replay buffer and bias correction, gated on accuracy for every old category.
Full retraining is the upper bound and avoids the warm-start generalization gap Ash and Adams describe. When retention rules, cost or cadence rule it out, train on the new categories plus a class-balanced buffer, apply weight aligning, and evaluate on a frozen test set for every category. Gate the release on BWT and on the worst old category. Many teams combine both: monthly replay updates and a quarterly full retrain to reset accumulated drift.

**Q: How do you do continual learning when you may not store any old data?**
**Short:** Use methods that keep information in the model rather than in a buffer: LwF distillation, generative or feature replay, EWC or SI when task id is known, and per-task adapters.
Generative replay trains a generator to produce pseudo-samples of old tasks, which worked well on MNIST-scale data (DGR+distill 91.79% Class-IL on split MNIST) but depends on generator quality for complex images. Feature replay stores or generates intermediate features instead of raw inputs, which may satisfy a raw-data rule. LwF needs new inputs that resemble old ones. Check with legal whether stored features or a generator count as retained data before building on them.

**Q: How should you tune hyperparameters for a continual-learning method?**
**Short:** Tune on a held-out prefix of tasks or a separate task sequence, then fix the settings and run the evaluation sequence once, because tuning on the full sequence leaks future tasks into past decisions.
A continual learner must not know which tasks are coming. Choosing lambda, learning rate or buffer use by the final average accuracy over all tasks uses exactly that knowledge and inflates results. Report the memory budget, extra compute and whether the task id was available, next to the fine-tuning lower bound and the joint upper bound. This keeps comparisons across methods honest.

**Q: How do parameter-isolation methods avoid forgetting, and what do they cost?**
**Short:** They give each task its own parameters or masks, so old parameters receive no gradient, at the cost of growing capacity and needing the task id or a router at test time.
Progressive Neural Networks add a new column per task with lateral connections to frozen old columns, so parameters grow linearly. PackNet prunes and freezes a subset of weights per task within a fixed network. HAT learns per-task attention masks over units. Per-task adapters on a frozen backbone are the modern form. They give zero forgetting in Task-IL but need a reliable task router for Class-IL.

---

## 13. Best Practices

- Name the scenario (Task-IL, Domain-IL, Class-IL, task-free) before choosing a method, and evaluate the way the system will run in production.
- Always report three numbers: the fine-tuning lower bound, the joint-training upper bound, and your method between them, at a stated memory budget.
- Store and plot the full accuracy matrix. Track ACC, BWT or forgetting, and the diagonal for plasticity.
- Start with experience replay and a class-balanced or reservoir buffer. Try regularization or isolation only when storage is forbidden or the task id is known.
- For Class-IL, add a bias-correction step (weight aligning or BiC) and check the share of predictions on new classes on a balanced test set.
- Compute the EWC Fisher per example with labels sampled from the model, in eval mode, and verify that the penalty changes the loss.
- Mix replay samples into the same batches as new data, so BatchNorm statistics see both.
- Tune hyperparameters on a separate task sequence or a held-out prefix, never on the evaluation sequence.
- Keep a frozen test set per task or class, and gate releases on the worst old task, not on average accuracy.
- Watch for loss of plasticity in long-running learners: dead-unit fraction, weight norm and a falling diagonal.
- Keep a periodic full retrain in the plan when data retention allows, to reset accumulated drift and warm-start effects.
- Version the replay buffer with the model, since the next increment depends on both.

---

## 14. Case Study

**Scenario (illustrative composite: the company, volumes and every metric below are constructed to exercise the design, not drawn from a published deployment).** A retailer runs a shelf-image product classifier on store devices. It starts with 200 product classes and adds about 40 new classes each month. A data-retention policy allows the company to keep at most 20 images per old class; all other images must be deleted 30 days after labeling. A full retrain on all data is therefore impossible after the first month. The service has no task id: every prediction chooses among all classes seen so far, which makes this Class-IL.

**Pipeline per monthly increment.**

```mermaid
flowchart LR
    classDef io      fill:#61afef,stroke:#2e86c1,color:#1a1a1a,font-weight:bold
    classDef frozen  fill:#c678dd,stroke:#9b59b6,color:#fff
    classDef train   fill:#98c379,stroke:#27ae60,color:#1a1a1a
    classDef mathOp  fill:#d19a66,stroke:#e67e22,color:#1a1a1a,font-weight:bold
    classDef lossN   fill:#e06c75,stroke:#c0392b,color:#fff,font-weight:bold
    classDef req     fill:#56b6c2,stroke:#0097a7,color:#1a1a1a
    classDef base    fill:#e5c07b,stroke:#f39c12,color:#1a1a1a

    A(["40 new classes<br/>about 300 images each"]) --> B("Train: new data<br/>+ 20 per old class,<br/>DER++ logits")
    B --> C("Weight aligning<br/>on new-class rows")
    C --> D("Herding: keep 20<br/>per new class")
    D --> E("Eval: frozen test set<br/>per class, Class-IL")
    E --> F("Gate: BWT above -3,<br/>worst old class above 70%")
    F --> G(["Ship model<br/>+ buffer version"])

    class A io
    class B,C train
    class D req
    class E mathOp
    class F mathOp
    class G base
```

**Method comparison after six increments (440 classes, illustrative).**

| Method | Final accuracy, all classes | BWT (points) | Share of predictions on newest 40 classes (true share 9%) | Buffer |
|---|---|---|---|---|
| Fine-tune on new classes only | 14.8% | -71 | 88% | None |
| Online EWC | 16.2% | -68 | 85% | None |
| LwF | 38.5% | -41 | 47% | None |
| ER, FIFO buffer of 8,000 images | 21.7% | -62 | 74% | Last 8,000 images |
| ER, 20 per class, class-balanced | 68.4% | -12 | 21% | 20 per class |
| DER++, 20 per class + weight aligning | 76.9% | -2 | 10% | 20 per class + logits |
| Reference: joint training on all data (offline, not allowed) | 83.1% | - | 9% | Everything |

The table shows the two effects this page predicts. EWC alone barely beats fine-tuning in Class-IL, and LwF stays far below class-balanced replay. Much of the remaining error after replay is classifier bias. DER++ and weight aligning together cut the newest classes' share of predictions from 21% to 10%, against a true 9%. The table changes both at once, so a run of DER++ without weight aligning is needed to say how much each one gives.

**BROKEN to FIX: the buffer that forgot its own history.** The first version kept "the most recent 8,000 images" as memory. One month brings about 12,000 new images, more than the whole buffer. So after the first increment the first 200 classes had no examples left, and in the next increment their accuracy collapsed to near zero.

```python
# BROKEN: FIFO memory holds only the newest data, so the oldest classes vanish
from collections import deque

memory: deque[Item] = deque(maxlen=8000)
for x, y in new_month_loader:
    for xi, yi in zip(x, y):
        memory.append(Item(xi.cpu(), int(yi)))
```

```python
# FIX: class-balanced memory, herding order, shrink quotas evenly as classes arrive
def update_memory(
    memory: dict[int, list[Item]],
    new_class_feats: dict[int, tuple[Tensor, Tensor]],   # class -> (images, features)
    per_class: int = 20,
) -> dict[int, list[Item]]:
    for c, (images, feats) in new_class_feats.items():
        idx = herding(feats, min(per_class, len(images)))
        memory[c] = [Item(images[i].cpu(), c) for i in idx]
    return {c: items[:per_class] for c, items in memory.items()}   # herding order: drop the tail

counts = {c: len(v) for c, v in memory.items()}
assert min(counts.values()) == max(counts.values()) == 20, "memory is not class-balanced"
```

A FIFO buffer is a window over recent data, not a sample of history. It works while every class keeps appearing in new data and fails as soon as classes stop appearing, which is the normal case in Class-IL. The failure is silent because training loss and accuracy on recent classes stay high, and old-class accuracy drops only on a per-class test set that the first version did not run.

**Operational plan.** Every increment produces a new row of the per-class accuracy matrix stored with the model version. The release gate blocks a model whose BWT is below -3 points or whose worst old class is below 70%. The buffer is versioned with the model, because the next increment trains on both. Every six months, the team retrains from scratch on the buffer plus the current month's full data to reset warm-start drift, and compares the result with the incrementally updated model. A plasticity check plots the diagonal (accuracy on each new increment right after training) to catch a model that learns each month's classes less well than the last. Sustained input drift on existing classes is handed to the retraining flow in [Drift Monitoring and Retraining](../case_studies/cross_cutting/drift_monitoring_and_retraining.md).

---

## See Also

- [Transfer Learning and Domain Adaptation](../transfer_learning_and_domain_adaptation/transfer_learning_and_domain_adaptation.md) - adapting to one new domain, fine-tuning as controlled forgetting, LP-FT
- [Continual Learning and Test-Time Memory](../../llm/data_flywheels_and_continuous_learning/continual_learning_and_test_time_memory.md) - continual pretraining, LoRA, merging and knowledge editing for LLMs
- [Drift Monitoring and Retraining](../case_studies/cross_cutting/drift_monitoring_and_retraining.md) - when to trigger an update and the retraining loop around it
- [Monitoring and Drift Detection](../monitoring_and_drift_detection/monitoring_and_drift_detection.md) - detecting the distribution changes that start an increment
- [Online Learning and Bandits](../recommender_systems/online_learning_and_bandits.md) - streaming updates where recency matters more than retention
- [Meta-Learning and Few-Shot](../meta_learning_and_few_shot/meta_learning_and_few_shot.md) - learning to learn new tasks from a few examples
- [Self-Supervised and Contrastive Learning](../self_supervised_and_contrastive_learning/self_supervised_and_contrastive_learning.md) - pretrained representations that reduce interference between tasks
- [Privacy-Preserving ML](../privacy_preserving_ml/privacy_preserving_ml.md) - retention limits and data minimization that rule out full replay
- [Imbalanced Data and Leakage Traps](../imbalanced_data_and_leakage_traps/imbalanced_data_and_leakage_traps.md) - class imbalance between new data and buffered old classes
