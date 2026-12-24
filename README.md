# tsearch-index

The large search index of [tSearch](https://theoko.github.io/tsearch/): all of the Greek Wikipedia and the best known pages of the English one. A browser searches it without a server, by reading small pieces of a few files.

The files are made by GitHub Actions and are not in this repository. They stand on GitHub Pages, and the large ones also as releases.

## How it stays fresh

| How often | What happens | Workflow |
| --- | --- | --- |
| Every hour | Asks Wikipedia which pages were edited, made, moved or deleted, reads those, and publishes a small index of them beside the large one. A page that is being edited waits half an hour, so that most vandalism is gone again. Once a day the pages that most people read come in and stand higher. Each run starts the next one; to stop them, disable “Update” under Actions. | `hour.yml` |
| Every week | Puts the changes into a new large index. | `hour.yml` |
| Every month | Reads Wikipedia's own weekly files from the beginning and chooses the English pages anew. | `read.yml`, then `new.yml` |

`now.json` says which large and which small index belong together, how many pages there are, and what time Wikipedia is shown as of. It is written last. GitHub's servers may give an older copy of it for ten minutes, so the folders that the publication before named stay for at least half an hour more (`src/keep.mjs`), and after each publication one file of every folder is asked for (`src/look.mjs`).

An index is published only when at least 97 of 100 titles bring their own page first (`src/check.mjs`). Otherwise the one before it stays.

## How a search works

1. The browser reads one table of about 40 kB that says where the words begin.
2. It reads the entries of the words, then the beginnings of their lists. The lists begin with the pages where the word weighs most.
3. It orders the pages and reads the texts of the best ones.

Every file is cut into parts of 256 kB, because GitHub Pages fetches a whole part before it answers with a piece of it.

What comes first is decided by general rules and by counts from the index itself, never by an exception for a single search:

- how rare the words of the question are, and how much a page is about them,
- how many of them a page has,
- how well known the page is,
- whether the page is called like the question. Of several, the one is meant that its Wikipedia understands by the name.

`test/questions.json` has the questions that the order is measured with, half of them Greek. `src/judge.mjs` counts how often the right page comes first, `src/theirs.mjs` asks Wikipedia's own search the same. `test/asked.json` has 6,620 questions that people typed into Google, with their short answers, from MKQA by Apple (CC BY-SA 3.0). `trial/` holds the tools that measure with them: what counts for a page is fitted on one half and tried on the other.

## What stands beside a page

Up to twelve pages stand beside each one, and they are chosen by rules as well:

- first the pages where its readers go on. Wikimedia counts each month [how often a link on one page led to another](https://dumps.wikimedia.org/other/clickstream/), from ten times on and without saying who. The English and the Greek Wikipedia count each for itself (`src/moves.mjs`).
- then, where too few were counted, the pages that it is tied to most: those that share its links, lead back to it, or are named in its first sentences (`src/ties.mjs`).

## Files

- `src/`: reads Wikipedia, builds the index and the map, and checks them
- `web/`: what a browser needs to search. Every index is published with the copy that belongs to it.
- `test/`: `node --test test/*.test.mjs`

## Texts

The texts come from [Wikipedia](https://www.wikipedia.org/) and are under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Each result links to its page, where its authors are listed.
