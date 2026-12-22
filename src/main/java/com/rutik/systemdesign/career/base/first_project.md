# Base: first project

You finished "Site with a database" in [First programs](first_program.md). At the end, one other person uses a site that you built, and you have a fact for your resume. Plan about 40 hours over four weeks. This is an estimate.

Every track starts from this proof. "Service in public" comes later and is harder: two users, 30 days, tests that run on each push, and a check of the speed.

## Project that one person uses

`base-project` build, AI on, needs a network

Pass when all three are true:

- One other person used the site on three days in two weeks, without your help.
- You shipped one change that this person asked for.
- You explained each file to another person, without AI.

Tasks:

1. **Ask one person** (2 hours): half a page with the problem in their words, and one action that the site must do. Choose something that they do each week, such as a list or a booking.
2. **Build the one action** (10 hours): they can save one thing and see it again, on your computer. Start with "Build your own site", or with an empty Flask project.
3. **Test bad input** (6 hours): four tests: empty, too long, the wrong type, and text with an HTML tag. The site refuses each one or shows it as plain text. Read [Testing Flask Applications](https://flask.palletsprojects.com/en/stable/testing/).
4. **Put it online** (8 hours): an address that opens on another phone. The free plan of PythonAnywhere runs one Flask site with an SQLite database. Read [Flask on PythonAnywhere](https://help.pythonanywhere.com/pages/Flask/).
5. **Watch them use it** (1 hour): a list of the places where they stopped. Do not help them.
6. **Ship one change** (6 hours): the change that they asked for, online, in one commit.
7. **Write the README** (3 hours): what the site does, for whom, one picture, and how to start it.

## Rules for other people's data

- Ask only for data that the site needs. Do not ask for an address, a birth date, or a payment.
- Keep passwords out of the code and out of GitHub. If the site has a sign-in, store a hash, as you did in Finance.
- Tell the person that this is a study project. Delete their data when they stop.

## Cost

The free plan needs an account. It gives one site and 512 MB, and the site ends after one month. Look in your account how to extend it. To stop, delete the site and the account. We did not find a cost for this plan, and we did not test the sign-up.

## Why people stop here

- They build for many people and ask none of them.
- They add features before the first person uses the site.
- AI wrote a file that they cannot explain. Write that file again in your own way.

## Sources

- [PythonAnywhere free accounts](https://help.pythonanywhere.com/pages/FreeAccountsFeatures/) (official, 2026-12)
- [PythonAnywhere databases](https://help.pythonanywhere.com/pages/KindsOfDatabases/) (official, 2026-12)

Next: [Shared rounds](rounds.md)
