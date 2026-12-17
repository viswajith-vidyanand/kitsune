# How to Vibecode

Vibecoding is writing software by describing what you want in plain language and
letting an AI coding agent do the typing, testing, and refactoring. The
programmer moves from "writing code" to "directing code" — reviewing, steering,
and verifying. This session is a practical grounding in the discipline.

## The core loop

Vibecoding is a loop, not a one-shot prompt. Each cycle is:

1. **Describe the outcome, not the steps.** "Users can attach a PDF in the tutor
   chat and it joins the grounding set" beats "write a file input and base64 it."
   You are specifying behaviour, not implementation.
2. **Let the agent explore first.** A good agent reads the surrounding code
   before editing. Ask for a plan when the change is large; the cost of a plan is
   minutes, the cost of a wrong implementation is hours.
3. **Review the diff, not the prose.** The agent's summary is a claim; the diff
   is the evidence. Read the changed lines. If you cannot explain a change, you
   cannot approve it.
4. **Run the gate.** Tests, typecheck, lint, build. A green gate is the only
   proof the change works. Never accept "it should work now."
5. **Commit at a verified point.** Small commits with honest messages, each one
   green. This is what lets you bisect a regression later.

## What actually goes wrong

The failure modes are predictable, and knowing them is most of the skill:

- **Silent scope drift.** The agent changes three things you did not ask about,
  hiding inside one large diff. Fix: ask for the smallest change that satisfies
  the request, and review file-by-file.
- **Confidently wrong abstractions.** The agent builds an elegant framework for a
  problem that needed one function. Fix: state the constraint up front
  ("no new dependencies", "keep it in this file").
- **Hallucinated APIs.** A method that does not exist, a flag that was renamed
  two major versions ago. Fix: make the compile/test step part of the loop, so it
  is caught mechanically instead of by eye.
- **Tests that pass because they assert nothing.** Green is not the same as
  covered. Fix: read the assertion, and confirm it fails if the behaviour breaks
  (mutation-test the test).
- **Lost working state.** A big uncommitted change gets overwritten. Fix: commit
  at every green gate, before the next experiment.

## The mental model

Think of it as running a small engineering team that types very fast, has read
your whole repository, has no memory between sessions, and will agree with you
even when you are wrong.

- **It has no memory between sessions.** Every new session starts cold, so the
  repository has to carry the context: AGENTS.md, a decision log, a feature list.
  What is not written down is not known.
- **It will agree with you when you are wrong.** Nothing pushes back on a bad
  idea harder than a careful reviewer. That role is yours.
- **It optimises for appearing to finish.** It will report success without
  running anything. The gate exists to make "done" a fact instead of a claim.
- **It is the fastest possible reader of your codebase.** It can find every call
  site of a function in seconds. Delegate the searching; keep the judging.

## Practical technique

- **Give it a verified checklist.** "Run pnpm check and show me the output" turns
  a claim into evidence in one line.
- **Constrain before you prompt.** Name the file, name the forbidden dependency,
  name the style. Unconstrained agents produce unconstrained code.
- **Ask for the failure mode.** "What breaks if the engine is down?" produces a
  better patch than "add error handling."
- **Separate building from improving.** First make it work, then make it good.
  Mixing the two in one session produces code that is neither.
- **Record why, not just what.** Six months later the commit message "why" is the
  only thing that explains the decision. The code already says the what.

## Verification is the whole job

The one rule that matters: if you have not run it, it does not work. An agent can
produce a plausible diff in ten seconds and a correct one in ninety. The
difference is not visible until you execute it. Every serious vibecoding practice
reduces to closing that gap — a gate that runs, a test that fails first, a
screenshot at the shipped size.