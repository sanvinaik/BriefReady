# BriefReady

Turns a vague client message into a clear website brief, using only what the client actually said.

![The review screen: a bakery's message with clear phrases underlined and vague ones circled, next to the decisions they settle](docs/review.png)

Clients often send freelancers a few loose lines and expect a finished website. The builder guesses at the rest, and the client finds out when they see the result. BriefReady sorts the message into what was said clearly, what was said vaguely and what was never mentioned. Clear parts go into the brief as exact quotes. Everything else stays "To be confirmed" and becomes a question.

Built by team Invictus Nexus for the HackTheFuture Hackathon, Full-Stack Product Engineering track.

## Try it

You need [Node.js](https://nodejs.org) 24.

```sh
git clone https://github.com/sanvinaik/BriefReady.git
cd BriefReady
npm install
npm run dev
```

Open http://localhost:5173 and pick one of the four samples, or paste a message of your own.

## What it does

1. **Paste** the client's message.
2. **Review** it. Clear phrases are underlined and vague ones are circled, next to the 13 decisions almost every website project has to settle. Click a phrase to see its finding, or the other way round.
3. **Send the questions.** You get up to eight, most important first, worded as an email, a chat message or a plain list. If the client wants a shop, bookings, logins, a blog, a contact form or several languages, there are extra questions about those.
4. **Add their answers.** Each one goes through the same checks. "15 March" fills in the deadline, "maybe in March" doesn't. The brief shows which answer settled what.
5. **Copy the brief** as plain text or Markdown, and tick things off the checklist as you deliver them.

It also:

- lists every sentence it didn't use, so nothing the client wrote disappears quietly
- keeps a "Not included" section for things the client clearly ruled out
- notices contradictions, such as "5 pages" and later "8 pages"
- marks anything you type as "Edited by you", never as the client's words
- saves your work in the browser, so a refresh is safe

## How it stays honest

A confirmed finding stores a position in the client's text and the quote found there. It has no field for text written by the app. Every finding goes through one function, [`finalCheck`](src/engine/finalCheck.ts), which works like this:

- If the quote doesn't match the message character for character, it's thrown out.
- If the words around it show doubt, a refusal, a question or someone else's website, it can't be confirmed. "Maybe a blog later" is Unclear.
- A feature also needs a sign that the client is asking for it. "Live chat annoys our customers" mentions live chat but doesn't request it.
- With no clipping and no edit, the field says "To be confirmed".

It works from written rules, so the same message always gives the same result and every label comes with a reason.

```
message or answer
  > split into sentences and clauses     split.ts
  > find details and vague words         detect.ts
  > read the words around them           context.ts
  > final check                          finalCheck.ts
  > 13 decisions, conflicts, answers     analyse.ts
  > brief, checklist and questions       outputs.ts, followUps.ts, messages.ts
```

These files are in `src/engine` and don't depend on the interface. The screens are in `src/ui`, and saving is in `src/session.ts`.

## Privacy

There's no server, account or tracking, and the message stays in your browser. The production build also has a security policy that blocks the page from making network requests, and a browser test checks it. The development server needs a connection for live reload, so use the build to see this for yourself:

```sh
npm run build
npm run preview
```

On a shared computer, use "Clear everything" when you're done.

## Tests

```sh
npm test           # the rules
npm run e2e        # the whole app in Chrome, which has to be installed
npm run typecheck
```

The rules are tested with labelled phrases in [`tests/phrases.ts`](tests/phrases.ts), as well as random text, other languages and 10,000-character messages, which have to be read in under 200 ms. The browser tests cover the full flow, refreshing, blocked copying and automated WCAG A and AA checks at laptop and phone sizes.

| Phrases about features | Misleading ones caught | Clear ones confirmed |
|---|---|---|
| Our target set | 40 of 40 | 20 of 20 |
| A last set the rules hadn't been adjusted for | 11 of 15 | 10 of 10 |

The second row is the fairer guide to new messages. The four that got through are listed in `KNOWN_MISSES`.

## What it can't do

- It misses sarcasm, idioms and unusual phrasing. "It would be a mistake to add a blog" is still confirmed as wanting one, so read the review before you copy the brief.
- It only reads English. For other languages it says so and doesn't guess.
- It only knows website projects.
- It can't tell whether an answer really came from the client. "Confirmed" means it was written clearly, not that it's realistic.
- It doesn't set prices, write contracts or send messages for you.

## Built with

TypeScript, React, Vite and Zod. Tested with Vitest, fast-check, Playwright and axe.
