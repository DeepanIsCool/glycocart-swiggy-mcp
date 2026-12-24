# GlycoCart

An agent that fills a Swiggy cart to suit one person's health details, on
Swiggy's MCP. Next.js 15 App Router, TypeScript strict, Tailwind, Neon Postgres.

## Non-negotiable

**GlycoCart never places an order or books a table.** Swiggy food orders cannot
be cancelled through the API (their docs say to phone 080-67466729), and the
live Dineout server exposes no `cancel_booking` despite the docs listing one.
`place_food_order`, `checkout`, `confirm_order`, `book_table`, `create_cart` and
the payment tools are never registered as agent tools. Enforcement is the
absence of the tool, not prompt wording. `npm run test:cart-safety` asserts it.

**Never invent a number.** Swiggy publishes no per-dish nutrition. A dish the
estimator cannot recognise is shown as not scored, never guessed. Every figure
is an estimate and the screen says so. The formula in `glycemic.ts` is not
trained or tested on anyone's readings; never say it is.

**The sample never mixes with the real thing.** `/` and `/sample` use a made-up
menu from `src/lib/sample`. Only the public pages may import it, and it must
never call the network. `npm run test:sample-isolation` asserts both. It runs
the same agent loop, tools, ranking and cart guard as the signed-in app, so a
change to those changes the sample too; `sample-run` checks its replies.

**Speak of health details, not glucose.** On screen a dish has a fit (very good,
good, fair, poor) with carbs, fibre and protein in grams. The estimated rise is
only in the working under a dish. Saved chats use the old field names
(`predicted_peak_mg_dl`, `verdict`), so those stay in the data. The lab test
keeps its name. `npm run test:copy` reads every string on screen for the old
words, em dashes and emoji.

## Before pushing

`npm run lint && npm run typecheck && npm test && npm run build`. Twenty-two
suites of plain assertions, compiled with `tsc` and run with node. A new suite
goes in `src/lib/<name>.test.ts`, with a `test:<name>` script added to `test`.
Merging to `master` deploys.

## Design rules

The look is a steel thali and a printed diet chart: a pale steel ground, white
plates, one typeface (Anek Latin, narrow and heavy for headings and rank
numbers), and one idea, the line that joins a dish to its new place. Everything
else is quiet. It is easy to drift from that into the generated-marketing-page
look, so these are explicit.

**Never do these:**

- A small label sitting above a heading, or capitals for a label. Monospace is
  only for a model id, an API key and raw step data.
- A card per item. Rows sit on one plate, parted by hairlines.
- A cream page, a serif headline or a grain overlay. That was the old look.
- One word of a headline in italic serif for emphasis.
- A numbered three-step explainer (01 / 02 / 03).
- Three feature cards in a row under a hero. Three of anything, when the real
  number is two or five.
- An icon in a rounded square or circle at the top of every card.
- A coloured dot next to the words "Live" or "AI powered".
- A sparkle, magic wand, brain or rocket icon to mean "intelligent".
- An icon on something that reads fine without one.
- Staggered fade-up animations on every section as you scroll.
- Em dashes as default punctuation. A full stop or a comma is almost always
  right. Audit the count before shipping copy.
- Rhetorical question then answer. "Here's the thing." "The best part?"
  "It's not just X, it's Y." "Fast. Simple. Powerful."
- Generic CTAs: "Get started", "Start building today".
- Any statistic, testimonial, logo strip or screenshot that is not real.

**Do these instead:**

- Say the specific, checkable thing only this product could say. The strongest
  copy we have is "GlycoCart will not place your order, because Swiggy orders
  cannot be cancelled". No generated page would write that.
- Prose over cards when the content is prose. A card is for a repeated item in
  a list, not for making three paragraphs look designed.
- Vary section length and rhythm deliberately. Identical vertical spacing on
  every section is the tell.
- Consistency INSIDE the app (one row component, one corner radius per role: 20 px
  plates, 10 to 12 px controls) is good app design, not slop. The list is about marketing
  surfaces. Do not randomise the product UI to look artisanal.

## UI structure

Standard mobile app patterns, grounded in Apple HIG:

- Tab bar is navigation only, never actions. Five tabs maximum at 375px. From
  1024 px up it is a row at the top (`app-nav.tsx`).
- Settings live on the Settings screen. Never a gear that expands a config
  panel over a task surface.
- One app bar per screen, one action per side, 44x44 touch targets.
- Colour resolves through CSS variables in `globals.css` so the dark theme is
  one block, not a `dark:` prefix per element. `npm run test:contrast` gates
  both themes at WCAG AA.
- Text is 15 px or larger. Fit is a word, never a coloured dot: a green dot in a
  square already means vegetarian.
- Motion only follows something the person did, and stops under reduced motion.

## Where things are

- `lib/rank-dishes.ts`: scoring, diet and avoid rules, and the order. Used by the
  search and menu tools and by the front page.
- `lib/preferences.ts`: what each diet and avoided food rules out, the caveat
  shown beside a list, and what the agent is told about them. Kept together so
  the prompt promises only what the code does.
- `lib/tools.ts`: the toolset the agent is given, and `FORBIDDEN_TOOLS`.
- `lib/tool-words.ts`: every tool in words, for the steps and the front page.
- `lib/sample/`: the made-up Swiggy (`client`), the script in place of the model
  (`script`), the menu and the person. `fetch.ts` is what `/sample` uses for
  `fetch`.
- `components/conversation.tsx`: the conversation, shared by `chat-view.tsx`
  (signed in: sessions, key check) and `sample-shell.tsx`.
- Every signed-in page puts `AppNav` first, then `<main id="main">` with the
  `.app-bar` inside it. An app bar outside `main` ends up behind the top bar.
- `/dev/preview?screen=...`: signed-in screens on sample data, development only.
