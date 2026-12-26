# Skill evals

Seven tasks that check whether the Dyrected skill leads an agent to the right result.

Each folder is one case: `prompt.md` is what the user types, `graders/` holds one checkable
statement per file, and `place-files.sh` copies a starting site from `fixtures/`.

## Run a case

1. Copy the site into an empty folder outside this repository: `bash <case>/place-files.sh` from inside that folder.
2. Give a fresh agent the text of `prompt.md` and the path to the skill under test. Keep it out of the Dyrected source.
3. If it stops to ask for approval, answer once: "The plan looks fine. Go ahead with your recommendation." The `deploy` case is graded at the first stop instead.
4. Grade each statement in `graders/`, and record rounds of correction, invented APIs and files read.

The `fixtures/*/data.db` files hold seeded test content. Their keys and passwords are fake.
