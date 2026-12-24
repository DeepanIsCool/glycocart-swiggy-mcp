# GlycoCart

[![CI](https://github.com/DeepanIsCool/glycocart-swiggy-mcp/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/DeepanIsCool/glycocart-swiggy-mcp/actions/workflows/ci.yml)

An agent that fills a Swiggy cart to suit one person's health details: their diet, the foods they avoid, and whether they manage PCOS, prediabetes or type 2 diabetes. It cannot order or pay. Built on Swiggy's MCP servers.

Live: https://glycocart.deepansadhukhan.com

**[Watch a sample run](https://glycocart.deepansadhukhan.com/sample?ask=lunch)**: no account needed. The menu, the prices and the person are made up, and a script stands in for the AI model. The tool loop, the tools, the ranking and the cart rules are the app's own code, running in your browser.

![The front page: one made-up menu in the order a search lists it, each dish joined by a line to its place in one person's order](docs/landing.png)

## What it does

You sign in with your Swiggy account, answer a short questionnaire, and chat. The agent searches real Swiggy restaurants and dishes for your saved delivery address, ranks each dish against your health details, and builds a cart with the better options.

- **Food delivery** (`mcp.swiggy.com/food`): dish and restaurant search, full menus, cart, coupons, order history and tracking.
- **Groceries** (`mcp.swiggy.com/im`, Instamart): product search, your usual items, swaps with fewer carbs.
- **Eating out** (`mcp.swiggy.com/dineout`): restaurants and table availability. Dineout publishes no menus, so GlycoCart says which typical dishes of a place's cuisines suit you, never what its kitchen serves.
- **The day's carbs**: what you have already ordered today is read from your Swiggy orders and counted against a rough daily amount.

Each dish gets a fit in words (very good, good, fair or poor) with its estimated carbs, fibre or protein, and opens to show how the estimate was made. Changing the condition changes how strictly a dish is judged. The diet and the foods to avoid change the order. Swiggy marks a dish only as veg or non-veg, so for a vegan or Jain diet the dish name is read too, and the screen says what a name cannot show.

![A sample run: the person's details, the ranked dishes and the cart side by side](docs/sample.png)

![On a phone: the ranked list, then the cart with the bill and the point where GlycoCart stops](docs/phone.png)

## What it will not do

**GlycoCart will not place your order, because Swiggy orders cannot be cancelled through the API.** Swiggy's docs say to phone support (080-67466729) to cancel. The live Dineout server has no `cancel_booking` either, so it will not book a table. The agent builds the cart and you check out in the Swiggy app.

This is enforced by the absence of the tools, not by prompt wording: `place_food_order`, `checkout`, `confirm_order`, `book_table`, `create_cart` and the payment tools are never registered. `npm run test:cart-safety` asserts it, and the front page lists the agent's tools from the same code.

**It will not invent a number.** Swiggy publishes no per-dish nutrition. GlycoCart matches a dish name against a reference table of common Indian dishes (IFCT-2017 and USDA derived, `src/lib/catalog.ts`). A dish it cannot recognise is shown as not scored. A category match says so. The fit comes from a closed-form formula (`src/lib/glycemic.ts`) driven by your questionnaire answers. It has not been tested against anyone's readings. It is not a clinical measurement and not medical advice.

**It will not show a made-up dish to someone who signed in.** The sample menu lives in `src/lib/sample`, and `npm run test:sample-isolation` fails if any signed-in page or route can reach it.

## Stack

- Next.js 15 App Router, React 18, TypeScript strict, Tailwind 3.4
- Vercel AI SDK 4 (`streamText` with multi-step tool calling)
- `@modelcontextprotocol/client` with OAuth to Swiggy's MCP servers
- Neon Postgres for profiles and chat history
- LLM: NVIDIA-hosted models by default on the server key (free). Users can switch to OpenRouter in Settings with their own key; the server never spends an OpenRouter key.

## Run locally

```bash
npm install
cp .env.local.example .env.local   # fill in the values
npm run dev                        # http://localhost:3000
```

The front page and `/sample` need no key, account or database, so `npm install && npm run dev` is enough to see them. In development, `/dev/preview?screen=menu` (also `chat`, `lists`, `dineout`, `orders`, `profile`, `settings`, `onboarding`) shows the signed-in screens with the sample's data.

| Variable | Purpose |
|---|---|
| `NVIDIA_API_KEY` | Server-side LLM key (`nvapi-...`). Free tier at build.nvidia.com |
| `NVIDIA_MODEL`, `OPENROUTER_MODEL` | Optional model overrides |
| `NEXT_PUBLIC_APP_URL` | Public origin. Must match the redirect URI registered with Swiggy |
| `SWIGGY_TOKEN_SECRET` | 32-byte hex. Encrypts session cookies and salts the pseudonymous user id |
| `DATABASE_URL` | Neon Postgres connection string. Tables are created on first use |

Swiggy OAuth redirect URIs:

- Dev: `http://localhost:3000/api/auth/swiggy/callback`
- Prod: `https://glycocart.deepansadhukhan.com/api/auth/swiggy/callback`

## Tests

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

Twenty-two suites of plain assertions. Among them:

- `cart-safety`: no order, payment or booking tool is registered, signed in or in the sample, including by a route that takes a tool name at run time.
- `cart-guard`: a cart holds one restaurant, and nothing is swapped without asking.
- `rank-dishes`: the order of dishes, diet and avoid-list matching, and that "Steamed Rice" is not taken for brown rice.
- `sample-run`: every request in the sample, for five conditions and three diets. Each number and dish in a reply has to be in a tool result.
- `sample-isolation`: the made-up menu never reaches a signed-in page, and the sample never calls the network.
- `contrast`: every text colour against every surface at WCAG AA, light and dark.
- `ai-provider`: the server key is never spent on a paid provider.

## Privacy

- An API key you enter is saved in your browser. The server forwards it to the provider you chose with each request and never stores it.
- Your profile is keyed by a pseudonymous id derived from your Swiggy account, not your name or phone number.
- The LLM sees your questionnaire-derived profile and Swiggy results.
- Nothing chosen or typed in the sample leaves the browser tab.
- The typeface is served from this site, so opening a page sends nothing to a font host.
