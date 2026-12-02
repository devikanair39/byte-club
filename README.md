# Byte Club

Interview prep for embedded and firmware roles.

*The first rule of Byte Club: you always talk about `volatile`.*

I made this while prepping for firmware interviews myself. Most prep material assumes you're going for a general software role: grind LeetCode, learn web-scale system design. Firmware interviews ask different things. What does `volatile` do? UART vs SPI vs I2C? What happens between reset and `main()`? Write a ring buffer an ISR can safely push into. Why would you avoid `malloc`? And then a long deep dive into something you built.

So this is the plan I wish I'd had.

## How it works

You start with a short C quiz and rate yourself on a few areas (architecture, OS, embedded, RTOS, C++). Pick what you're aiming for: general embedded, SSD/flash firmware, GPU/accelerator work, or embedded Linux. It builds a day-by-day plan from that and skips what you already know.

Each day is one topic: something to read or watch, something small to build in C, a LeetCode problem or two, and a quick revision of the day before. If you miss something, it shows up in a catch-up list the next day.

Every seventh day is a review with a short check-in on that week's topics. Whatever you get wrong comes back as a reinforcement day in the next week (up to three a week), and the Progress page shows where you stand in each area. So the plan keeps adjusting to you instead of just running down a list.

You can move days around, add your own tasks, put skipped topics back, or push the whole plan back a day when life happens.

For bigger changes ("I have exams next week", "more RTOS, less C++"), there's a "Change with AI" page. It writes a prompt with your plan and progress that you paste into Claude, ChatGPT or whatever you use. You paste the reply back, see a preview of every change, and apply it (or undo it). The site itself never calls an AI, so it stays free.

There's also a roadmap of the topics firmware interviews cover, the resources I'd use (most are free), a list of companies that hire firmware engineers, and a few message templates for reaching out to people.

Everything is saved in your browser. No accounts. You can export your progress from Settings if you switch devices.

## Running it

It's just HTML, CSS and JS, no build step. Open `index.html`, or:

```
python3 -m http.server
```

## Changing the content

The topics, resources, quiz and company list all live in `js/data.js`. If you know a better resource or think a topic is missing, open an issue or a PR. I'd love the help.

## License

MIT
