# Gumroad page: Into Cards

Copy for the product page, laid out like the MacWhisper page: short pitch → video → full feature list → tiers → discounts and refund → requirements → reviews. Paste section by section into Gumroad's editor (it supports headings, bullet lists, images and video embeds).

**Assumption to confirm:** the product is the self-hosted app (source code + setup guide; the buyer brings their own Anthropic key). If you sell hosted access instead, swap "Requirements" and the "What you get" lines.

---

## Product name

🃏 Into Cards

## Summary (the short line under the price)

Paste an article link, get a carousel-ready set of cards in about a minute.

## Cover and thumbnail

- Cover (1920×1080): `docs/media/cover-1920.png`, then `docs/media/outro-1920.png`, then screenshots `04-review.png`, `07-done.png`
- Video: upload `docs/media/promo.mp4` to YouTube/Vimeo and embed it as the first cover
- Thumbnail (square, 600×600): crop one card from `docs/media/cards/` (card-1 or card-3 read best small)

---

## Description

Turn any long article into a swipeable carousel. Into Cards reads the page, rewrites it as a short visual story with Claude, picks the best image for every card, and gives you 1080 × 1350 PNGs ready for Instagram, LinkedIn or Threads.

Built for museums, libraries, magazines, educators and anyone who has great long reads and no time to turn them into posts. What used to take an hour in Canva now takes a minute, and you still have the final say on every card.

*[embed promo video]*

### Full feature list

- Paste a link to any article: no copying text, no prompts to write
- Choose 5 to 12 cards, or take the suggested number based on the article's length
- Optional *Focus* field to steer the angle ("focus on the architecture, skip the auction history")
- The story keeps the article's order: a beginning, a middle and an end, not a dry summary
- One clear idea per card (a name, a date, an event), readable in under four seconds
- No invented facts: the text comes only from the article
- AI picks the best image for each card from the article's own pictures
- For Wikipedia, only freely licensed Wikimedia Commons images are used; fair-use images are left out
- High-resolution versions of Wikimedia images are pulled automatically
- 5 card layouts: full-bleed photo with caption, caption on top, image above text, image below text, text only
- Layout picked automatically from the image's shape; switch with one click
- Colour picker and HEX field for text and background on every card
- Swap any image for another one from the article
- Upload your own images (JPEG, PNG, WebP, GIF, up to 10 MB)
- Edit the text of every card before rendering
- Source link printed on every card
- 1080 × 1350 PNG output (4:5, the Instagram carousel ratio)
- Download cards one by one or all at once as a ZIP
- Works in the language of the article
- No accounts, no tracking of what you write: cards and uploads delete themselves after 1 hour
- Optional Telegram bot: send photos and text from your phone, get back a page link to turn into cards
- Ready to deploy: Dockerfile included, tested on Railway
- Runs on your own Anthropic API key: you pay Anthropic directly for what you use, no markup

### What you get

- The full source code of Into Cards (Next.js, TypeScript)
- A setup guide: run it locally in 5 minutes, deploy to your own server
- Telegram bot setup guide
- Free updates for this version

### Discounts

If you work at a museum, library, school or non-profit, or you're a student or teacher, email me at **[your email]** and tell me about your work to get **[25%]** off 🙂

### Refund

If Into Cards doesn't work for you, let me know within **[7]** days what went wrong and I'll refund you.

### Requirements

- Node.js 22 or newer (or any host that runs Docker)
- An Anthropic API key (console.anthropic.com)
- Works with web pages. PDF sources aren't supported yet
- Pages behind a paywall or built entirely in JavaScript may not parse well

### Coming next

- PDF sources
- More card layouts
- Auto-posting to Instagram with the source link and licence credit in the caption

### Reviews

*[Add 3–4 short quotes from early users once you have them. MacWhisper's page works because the reviews are specific: "It did in 3 minutes what others couldn't." Ask testers for one concrete sentence.]*

### Image credits

Demo cards are made from the English Wikipedia article "Bauhaus". Photos are from Wikimedia Commons under their own licences; links in the README.

---

## Price options (suggested, adjust)

MacWhisper uses Free → Pro → multi-licence packs. A similar ladder here:

| Option | Price | Line under it |
| --- | --- | --- |
| Personal | **[€29–49]** | Source code + setup guide, one person or one brand |
| Studio | **[€99–149]** | For agencies and teams: use it for several clients' brands |
| Done-for-you setup | **[€300+]** | I deploy it on your server, in your colours and fonts |

Gumroad settings to switch on: "Allow customers to pay what they want" off; "Generate a unique license key" on if you want to track Studio seats.
