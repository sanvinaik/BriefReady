# BriefReady

Turns a vague client message into a clear website brief, using only what the client actually said.

![The review screen: a bakery's message with clear phrases underlined and vague ones circled, a rough drawing of the website so far, and the decisions they settle](docs/review.png)

Clients often send freelancers a few loose lines and expect a finished website. The builder guesses at the rest, and the client finds out when they see the result. BriefReady sorts the message into what was said clearly, what was said vaguely and what was never mentioned. Clear parts go into the brief as exact quotes. Everything else stays "To be confirmed" and becomes a question.

Built by team Invictus Nexus for the HackTheFuture Hackathon, Full-Stack Product Engineering track.

## Try it

Open **[briefready-gray-nine.vercel.app](https://briefready-gray-nine.vercel.app)** and pick one of the four samples, or paste a message of your own.

To run it yourself, you need [Node.js](https://nodejs.org) 24.

```sh
git clone https://github.com/sanvinaik/BriefReady.git
cd BriefReady
npm install
npm run dev
```

Then open http://localhost:5173.

## What it does

1. **Paste** the client's message.
2. **Review** it. Clear phrases are underlined and vague ones are circled, next to the 13 decisions almost every website project has to settle. Select a phrase to see which rule decided its label and which words triggered it.
3. **See the blurry website.** A rough drawing shows what's known so far: solid is decided, dashed is unclear, hatched was never mentioned. It gets sharper with every answer, and it never draws anything the client didn't say.
4. **Send the questions**, most important first, as a link the client can tap through on their phone, or as an email, a chat message or a plain list. If they want a shop, bookings, logins, a blog, a contact form or several languages, there are extra questions about those.
5. **Add their answers.** Paste the reply back and check what will change before adding it. Typed answers go through the same checks as the message: "15 March" fills in the deadline, "maybe in March" doesn't.
6. **Copy the brief** as plain text or Markdown, print it or save it as a PDF, and tick things off the checklist as you deliver them.
7. **Check your own reply** before you send it. Guess Check compares your draft with the client's words and highlights every page count, date, price or feature they never mentioned.
8. **Check a later message** under Changes. It shows what's new, what's different and what they no longer want, next to what they said before. If you add it to the brief and it clashes with something, that decision goes back to unclear.
9. **Get it approved.** Send the brief as a link. The client reads it, taps "Yes, it's right" and sends back a short code. The approval only counts for that version, so any later change needs a new one.

You can also open a `.txt`, `.md` or `.eml` file, or drop one on the box. If it's an exported WhatsApp chat, you choose which person is the client, and everyone else's messages and all the dates are taken out.

It also:

- lists every sentence it didn't use, so nothing the client wrote disappears quietly
- keeps a "Not included" section for things the client clearly ruled out
- notices contradictions, such as "5 pages" and later "8 pages"
- marks anything you type as "Edited by you" and any option the client taps as "Picked by client", never as their words
- keeps every brief in the browser, where you can rename, duplicate or delete it

## Tap to decide

The Questions tab makes a link and a QR code. On their phone, the client picks one of three small page styles for a word like "modern", taps Now, Later or No for an undecided feature, and types the rest. "Send on WhatsApp" opens a message with their answers and a short code. You paste the whole message into BriefReady and it fills in the brief.

There's no server behind this. The questions sit in the part of the link after `#`, which browsers don't send to the host, and the answers come back inside the message. The link holds up to eight questions and the short quotes in them, not the client's message.

A phone can't open `localhost`, so make the link on the live site if you want to use it on another device. The build uses relative paths, so `dist` can go on any static host, including a subfolder on GitHub Pages.

## Optional AI

"Use AI to suggest things the rules missed" is off by default. It uses [the model built into Chrome](https://developer.chrome.com/docs/ai/prompt-api), which runs on your computer, so there's no key and the message still isn't sent anywhere. It only looks at sentences the rules didn't use, and anything it returns that isn't an exact quote is thrown away. Suggestions never change a label or a count. If you accept one, it's saved as your edit. In browsers or on computers that can't run the model, the option is disabled and everything else works the same.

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
  > final check                          finalCheck.ts, why.ts
  > 13 decisions, conflicts, answers     analyse.ts
  > brief, checklist and questions       outputs.ts, followUps.ts, messages.ts
  > drawing and draft check              picture.ts, guess.ts, changes.ts
```

These files are in `src/engine` and don't depend on the interface. The screens are in `src/ui`. Links and reply codes are in `src/share.ts`, `src/incoming.ts` and `src/signoff.ts`, opening files is in `src/importFile.ts`, and saving is in `src/session.ts` and `src/history.ts`.

## Privacy

There's no server, account or tracking, and the message stays in your browser. The questions only leave it when you share the link, and the answers when your client sends them. An approval link holds the whole brief, so only send it to your client. The production build also has a security policy that blocks the page from making network requests, and a browser test checks it. The development server needs a connection for live reload, so use the build to see this for yourself:

```sh
npm run build
npm run preview
```

On a shared computer, use "Clear everything" when you're done. It removes every saved brief.

## Tests

```sh
npm test           # the rules
npm run e2e        # the whole app in Chrome, which has to be installed
npm run typecheck
```

The rules are tested with labelled phrases in [`tests/phrases.ts`](tests/phrases.ts), as well as random text, other languages and 10,000-character messages, which have to be read in under 200 ms. The browser tests cover the full flow with a second page playing the client, refreshing, damaged links and replies, history, blocked copying and storage, AI being unavailable, and automated WCAG A and AA checks at laptop and phone sizes.

| Phrases about features | Misleading ones caught | Clear ones confirmed |
|---|---|---|
| Our target set | 40 of 40 | 20 of 20 |
| A last set the rules hadn't been adjusted for | 11 of 15 | 10 of 10 |

The second row is the fairer guide to new messages. The four that got through are listed in `KNOWN_MISSES`.

Guess Check has its own labelled claims in [`tests/claims.ts`](tests/claims.ts). It gets all 42 it was built with right, and 18 of 25 in a set that was written beforehand and never used to change a rule. Of the seven it got wrong, four weren't noticed at all, such as "Members log in", and three got the wrong result.

## What it can't do

- It misses sarcasm, idioms and unusual phrasing. "It would be a mistake to add a blog" is still confirmed as wanting one, so read the review before you copy the brief.
- It only reads English. For other languages it says so and doesn't guess.
- It only knows website projects.
- Guess Check only finds claims it has a rule for, and it misses paraphrases. "No matching quote found" doesn't mean a claim is untrue.
- Changes uses the same rules, so it can miss a reworded request or a new style. It has tests but no separate accuracy measurement.
- Files are limited to plain text and email. It can't read PDFs, Word documents or screenshots.
- It can't tell whether an answer or approval really came from the client, and a reply code doesn't prove who sent it. "Confirmed" means it was written clearly, not that it's realistic.
- It doesn't set prices, write contracts or send messages for you.

## Built with

TypeScript, React, Vite, Zod and uqr. Tested with Vitest, fast-check, Playwright and axe.
