# Into Cards

**Paste a link to an article, get a carousel-ready set of cards.** Into Cards reads the article, rewrites it as a short visual story, matches each card with an image from the page, and hands you 1080 × 1350 PNGs ready for Instagram, LinkedIn or Threads.

[![Into Cards promo](docs/media/promo.gif)](docs/media/promo.mp4)

<sub>▶ [Watch the 47-second promo (MP4)](docs/media/promo.mp4)</sub>

![Seven cards made from the Wikipedia article on the Bauhaus](docs/media/cover-1920.png)

## Problem

Museums, libraries, magazines and educators sit on great long-form writing. Social media wants short, visual, swipeable posts. Turning one into the other by hand takes about an hour per article: you cut the text down, rewrite it so it reads on a phone, hunt for images you're actually allowed to use, then line everything up in Canva.

Asking a chatbot helps with the text, but you still copy, paste, crop and lay out every card yourself, and the AI happily invents facts the article never said.

Into Cards does the whole pass in about a minute and leaves you in charge of the final say.

## How it works

1. **Paste a link.** Pick 5–12 cards (it suggests a number from the article's length) and, if you like, add a focus: *"focus on the teachers and the workshops"*.
2. **Claude writes the story.** The article and its images go to Claude, which picks the strongest moments, rewrites each one as 1–3 short sentences, and chooses the best image for every card. It keeps the article's order, so the carousel reads with a beginning, middle and end.
3. **You review and tweak.** Edit the text, swap images, upload your own, change the layout and colours.
4. **Download.** One click renders crisp PNGs: save cards one by one or all at once as a ZIP.

| Paste a link | Review and tweak | Download |
| --- | --- | --- |
| ![Create screen](docs/media/screenshots/02-create.png) | ![Review screen](docs/media/screenshots/05-review-full-bleed.png) | ![Done screen](docs/media/screenshots/07-done.png) |

## What you can do with it

- **Article → carousel in about a minute.** Paste a link, no copy-pasting the text.
- **Story, not summary.** One clear idea per card (a name, a date, an event), readable in under four seconds.
- **No invented facts.** The text comes only from the article. The optional *Focus* field changes the angle but never adds new facts.
- **Smart image matching.** The AI sees the article's images and picks one per card. Wikimedia images are pulled in high resolution.
- **Safer images from Wikipedia.** For Wikipedia articles only freely licensed Wikimedia Commons files are used; fair-use images that belong to a single article are left out.
- **5 layouts.** Full-bleed photo with a caption, caption on top, image above or below the text, or text only. Picked automatically from the image's shape; switch with one click.
- **Your colours.** Colour picker or HEX field for text and background on every card.
- **Bring your own images.** Upload JPEG, PNG, WebP or GIF (up to 10 MB) on any card.
- **Instagram-ready output.** 1080 × 1350 PNG (4:5), source link printed on every card.
- **Download all as ZIP.**
- **Any language.** Cards come out in the language of the article (tested on English and Russian).
- **Private by design.** No accounts. Cards and uploads are deleted automatically one hour after creation.
- **Telegram bot (optional).** Send your own photos and text to a bot from your phone, get back a page link to turn into cards.

![Review screen](docs/media/screenshots/04-review.png)

## How to install

You need Node 22+ and an [Anthropic API key](https://console.anthropic.com/).

```bash
npm ci
cp .env.example .env    # paste your ANTHROPIC_API_KEY
npm run dev
```

Open http://localhost:3000 and paste a link.

Deploying to your own server (a Dockerfile is included, tested on Railway), the Telegram bot, the optional diagnostics log and known gotchas are covered in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## What's inside

| File | What it does |
| --- | --- |
| `lib/parse.ts` | Fetches the article, extracts the text, images and captions; recovers the full text when extraction comes back short |
| `lib/images.ts` | Filters images: Commons-only for Wikipedia, minimum size, high-resolution versions |
| `lib/llm.ts` | Sends the text and image previews to Claude, gets back the card text and an image per card |
| `lib/card-layout.ts`, `lib/render.tsx` | The 5 card layouts, rendered to PNG with satori + resvg |
| `lib/store.ts` | In-memory jobs that delete themselves after one hour |
| `app/jobs/[id]/page.tsx` | Review screen: text, layout, image and colour editing |
| `app/api/telegram/` | Optional Telegram bot for publishing from a phone |

Built with Next.js 16, React 19, Tailwind 4, the Claude API, satori, resvg, sharp and JSZip.

## Good to know

- Works with web pages. PDFs aren't supported yet.
- Pages behind a paywall or built entirely in JavaScript may not parse well.
- The AI can miss nuance. Every card goes through your review before rendering; check facts against the source.
- Image rights stay your responsibility outside Wikipedia. When you post, credit the source and its licence (e.g. CC BY-SA).
- Every generation is a Claude API call on your own Anthropic key (images are the main cost).

## Image credits

Demo cards in this README and the promo are made from the English Wikipedia article [Bauhaus](https://en.wikipedia.org/wiki/Bauhaus). Photos come from [Wikimedia Commons](https://commons.wikimedia.org/) and remain under their own licences; see each file page:
[Bauhaus Dessau](https://commons.wikimedia.org/wiki/File:Dessau_Bauhaus-Geb%C3%A4ude_asv2024-06_img1.jpg) ·
[Peter Keler cradle](https://commons.wikimedia.org/wiki/File:Peter_keler,_culla,_1922,_02.JPG) ·
[Joost Schmidt stage design](https://commons.wikimedia.org/wiki/File:Joost-schmidt-mechanical-stage-design-1925-1926-ink-and-tempera-on-paper-64-x-44-cm1.jpg) ·
[Kaiser Idell lamp](https://commons.wikimedia.org/wiki/File:Kaiser-idell-christian-dell.jpg) ·
[Arzberg 1382 coffee pot](https://commons.wikimedia.org/wiki/File:Kaffeekanne_arzberg_1382.jpg) ·
[Bauhaus-Archiv Berlin](https://commons.wikimedia.org/wiki/File:Bauhaus_Archiv_Berlin_2.jpg) ·
[Bauhaus Center Tel Aviv](https://commons.wikimedia.org/wiki/File:Bauhaus_Tel-Aviv_museum.jpg) ·
[Breuer folding chair D4](https://commons.wikimedia.org/wiki/File:Marcel_Breuer_Faltsessel_Chair_D4_(1927).jpg)

## License

All rights reserved. Available on [Gumroad](#) <!-- TODO: Gumroad link -->.
