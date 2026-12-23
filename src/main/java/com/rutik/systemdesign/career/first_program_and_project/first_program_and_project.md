# First program and first project

The start of every path. This page goes from no code to small programs, then to a site that one other person uses. It is also the level of an intern.

Everything here is free: [CS50x](https://cs50.harvard.edu/x/) from Harvard and [Missing Semester](https://missing.csail.mit.edu/) from MIT. A laptop, Chrome, and later a free GitHub account are enough. For a certificate, CS50x 2026 accepts work until June 30, 2027.

## Levels

| Stage | What is expected | Main evidence | Time |
|---|---|---|---|
| First program | Small programs from an empty file, without notes or AI, and a site with a database | Two unseen problems solved in 45 minutes, and an own site in a public repository | 250 to 500 hours |
| First project | A site for one real person, online, with safe input | One person used it on three days in two weeks, without help | About 36 hours |
| First coding round | One unseen medium problem in 35 minutes | A mock with another person | 250 to 450 hours |

The times are the author's estimates, and the three stages add up to about 540 to 990 hours. The steps are the author's advice, unless a source stands next to them. CS50 itself says to plan 10 to 20 hours for each problem set.

## First program

### Expected after the first program

- Small programs in C and Python work from an empty file, and they handle wrong input.
- The person can explain each line to another person.
- A site with a form and a database table is in a public repository, with at least five commits.
- The person can say what happens between a click and a saved row.

### Steps for the first program

The first hour:

1. Open the [Scratch editor](https://scratch.mit.edu/projects/editor/). It needs no account.
2. Select **Events**, and drag **when green flag clicked** to the empty middle area.
3. Select **Sensing**, and drag **ask What's your name? and wait** below the first block, until the two blocks join.
4. Select **Looks**, and drag **say Hello! for 2 seconds** below the second block.
5. Select **Sensing**, and drag the round **answer** block onto "Hello!".
6. Select the green flag above the cat, type a name, and press Enter. The cat says the name.
7. Add a second question without instructions. Then select **File**, and **Save to your computer**.

Then the courses, in this order. Each problem set has a check, `check50`, which shows green lines for a correct program.

1. **Scratch game** (10 hours): [Week 0](https://cs50.harvard.edu/x/weeks/0/) and [Problem Set 0](https://cs50.harvard.edu/x/psets/0/).
2. **C programs with loops** (14 hours): Hello, Mario, and Cash. [Week 1](https://cs50.harvard.edu/x/weeks/1/) and [Problem Set 1](https://cs50.harvard.edu/x/psets/1/).
3. **Programs on text** (18 hours): Scrabble, Readability, and Caesar. [Week 2](https://cs50.harvard.edu/x/weeks/2/) and [Problem Set 2](https://cs50.harvard.edu/x/psets/2/).
4. **Sorting and votes** (18 hours): Sort, Plurality, and Runoff. [Week 3](https://cs50.harvard.edu/x/weeks/3/) and [Problem Set 3](https://cs50.harvard.edu/x/psets/3/).
5. **Memory and files** (18 hours): Volume, Filter, and Recover. [Week 4](https://cs50.harvard.edu/x/weeks/4/) and [Problem Set 4](https://cs50.harvard.edu/x/psets/4/).
6. **Data structures** (20 hours): Inheritance, and Speller with a hash table. [Week 5](https://cs50.harvard.edu/x/weeks/5/) and [Problem Set 5](https://cs50.harvard.edu/x/psets/5/).
7. **Python** (18 hours): the first C programs again, Readability, and DNA. [Week 6](https://cs50.harvard.edu/x/weeks/6/) and [Problem Set 6](https://cs50.harvard.edu/x/psets/6/).
8. **The shell** (6 hours): [the shell lesson](https://missing.csail.mit.edu/2026/course-shell/).
9. **Six short problems under time** (10 hours): two from each of [CS50P Sets 1, 2, and 4](https://cs50.harvard.edu/python/psets/), 45 minutes each.
10. **SQL** (18 hours): Songs, Movies, and Fiftyville. [Week 7](https://cs50.harvard.edu/x/weeks/7/) and [Problem Set 7](https://cs50.harvard.edu/x/psets/7/).
11. **Web pages** (10 hours): Trivia and Homepage. [Week 8](https://cs50.harvard.edu/x/weeks/8/) and [Problem Set 8](https://cs50.harvard.edu/x/psets/8/).
12. **Web programs** (28 hours): Birthdays, and Finance with one own feature. [Week 9](https://cs50.harvard.edu/x/weeks/9/) and [Problem Set 9](https://cs50.harvard.edu/x/psets/9/).
13. **Git** (6 hours): make a merge conflict and fix it. [The Git lesson](https://missing.csail.mit.edu/2026/version-control/).
14. **An own site** (10 hours): a site for something in daily life.

After step 9, also solve problems from the [study plan](../../cs_fundamentals/dsa_patterns/study_plans.md) each week. The coding bar for this level is in [Interview rounds](../interview_rounds/interview_rounds.md).

### Evidence of the first program

- `check50` shows only green lines for each problem above.
- Caesar works again from an empty file in 45 minutes, without notes.
- Fuel Gauge and Grocery List from [CS50P Problem Set 3](https://cs50.harvard.edu/python/psets/3/), both unseen, are solved in 45 minutes without notes or search.
- Another person heard an explanation of the program and of the path from click to saved row.

### Reasons people stop at the first program

- They skip problems (author's advice).
- They stay stuck. After 30 minutes, the CS50 duck at cs50.ai or a person can give a hint (author's advice).
- They use another AI tool or a published solution. The [CS50 rules](https://cs50.harvard.edu/x/honesty/) forbid both.

## First project

### Expected after the first project

- One other person uses the site for a real need, without help.
- The site refuses bad input, or shows it as plain text.
- A change that the user asked for goes online.
- The author can explain each file without AI. AI may help with the build.

### Steps for the first project

1. **Ask one person** (2 hours): their problem in their words, and one action that the site must do. A weekly thing works well, such as a list or a booking.
2. **Build the one action** (10 hours): the person can save one thing and see it again. Save the date with it. An empty Flask project is enough.
3. **Test bad input** (6 hours): empty, too long, the wrong type, and text with an HTML tag. Read [Testing Flask Applications](https://flask.palletsprojects.com/en/stable/testing/).
4. **Put it online** (8 hours): an address that opens on another phone. The free plan of PythonAnywhere runs one Flask site with an SQLite database. Read [Flask on PythonAnywhere](https://help.pythonanywhere.com/pages/Flask/).
5. **Watch the person use it** (1 hour): list the places where they stop, and do not help.
6. **Ship one change** (6 hours) that they asked for.
7. **Write the README** (3 hours): what the site does, for whom, one picture, and how to start it.

Rules for the data of other people (author's advice):

- Ask only for data that the site needs. Leave out addresses, birth dates, and payments.
- Keep passwords out of the code and out of GitHub. Store a hash of each password.
- Say that this is a study project, and delete the data when the person stops.

The free plan gives one site and 512 MB. An unused site ends after one month, so sign in often and look at its end date.

### Evidence of the first project

- The saved dates show that one other person used the site on three days in two weeks.
- One change that this person asked for is online.
- The author explained each file to another person, without AI.

### Reasons people stop at the first project

- They build for many people and ask none of them (author's advice).
- They add features before the first person uses the site (author's advice).
- AI wrote a file that they cannot explain. Writing that file again closes the gap (author's advice).

## Sources for first program and project

- [CS50x questions and dates](https://cs50.harvard.edu/x/faqs/) and [honesty rules](https://cs50.harvard.edu/x/honesty/) (official, 2026-12)
- [Missing Semester](https://missing.csail.mit.edu/) (official, 2026-12)
- PythonAnywhere: [free accounts](https://help.pythonanywhere.com/pages/FreeAccountsFeatures/), [the changes of 2026](https://blog.pythonanywhere.com/221/), and [databases](https://help.pythonanywhere.com/pages/KindsOfDatabases/) (official, 2026-12)
