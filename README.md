# tsearch-index

The large search index of [tSearch](https://theoko.github.io/tsearch/): all of the Greek Wikipedia and the best known pages of the English one. A browser searches it without a server, by reading small pieces of a few files.

The files are made by GitHub Actions and are not in this repository. They stand on GitHub Pages, and the large ones also as releases. All other pages of the English Wikipedia, about 6.5 million, get an index of their own on Cloudflare R2, because GitHub Pages has room for 1 GB.

## How it stays fresh

| How often | What happens | Workflow |
| --- | --- | --- |
| Every hour | Asks Wikipedia which pages were edited, made, moved or deleted, reads those, and publishes a small index of them beside the large one. A page that is being edited waits half an hour, so that most vandalism is gone again. Once a day the pages that most people read come in and stand higher. Each run starts the next one, and no machine waits in between: GitHub holds “Next” back with the wait timer of the environments `wait-5`, `wait-15` and `wait-40`. To stop the runs, disable “Update” under Actions. | `hour.yml` |
| Every week | Puts the changes into a new large index, and reads anew where the official websites are. Older ones stay among the releases. | `hour.yml` |
| Every week, on Wednesday | Makes the index of all other pages from Wikipedia's weekly files, when there is room for another one in the 10 GB of R2 that cost nothing. Older ones are not deleted. | `rest.yml` |
| Every month | Reads Wikipedia's own weekly files from the beginning and chooses the English pages anew. | `read.yml`, then `new.yml` |

`now.json` says which large and which small index belong together, how many pages there are, and what time Wikipedia is shown as of. It is written last. GitHub's servers may give an older copy of it for ten minutes, so the folders that the publication before named stay for at least half an hour more (`src/keep.mjs`), and after each publication one file of every folder is asked for (`src/look.mjs`).

An index is published only when at least 97 of 100 titles bring their own page first (`src/check.mjs`). Otherwise the one before it stays.

## How a search works

1. The browser reads one table of about 40 kB that says where the words begin.
2. It reads the entries of the words, then the beginnings of their lists. The lists begin with the pages where the word weighs most.
3. It orders the pages and reads the texts of the best ones.

Every file is cut into parts of 256 kB, because GitHub Pages fetches a whole part before it answers with a piece of it.

Lists that are 256 kB together are read whole. Of longer ones a search first reads the beginning, 24 kB each. When fewer than ten pages have all words, it reads on, 1 MB at the most, and only where such a page can stand: a page with all words is on every list, so it is on the shortest one, and of the others only the pieces matter in which the pages of the shortest one would be.

Two tests say what this gives, against reading an equal part of every list:

| | before | now | every list whole |
| --- | --- | --- | --- |
| 900 pages, each looked for with two to four words from its text: among the first ten | 47.8% | 55.7% | 56.9% |
| what a search fetches for that | 571 kB | 488 kB | 1,085 kB |
| 828 questions that people asked Google: the answer stands among the first ten | 54.2% | 54.1% | |
| what a search fetches for that | 849 kB | 772 kB | |

They are `trial/known.mjs` and `trial/deeper.mjs`.

What comes first is decided by general rules and by counts from the index itself, never by an exception for a single search:

- how rare the words of the question are, and how much a page is about them,
- how many of them a page has,
- how well known the page is,
- whether the page is called like the question. Of several, the one is meant that its Wikipedia understands by the name.

`test/questions.json` has the questions that the order is measured with, half of them Greek. `src/judge.mjs` counts how often the right page comes first, `src/theirs.mjs` asks Wikipedia's own search the same. `test/asked.json` has 6,620 questions that people typed into Google, with their short answers, from MKQA by Apple (CC BY-SA 3.0). `trial/` holds the tools that measure with them: what counts for a page is fitted on one half and tried on the other.

## From half a million pages to all of them

A search looks into up to three indexes at once and puts what they find into one row: the large one, the small one with the changes of the last days, and the one with all other pages ("the rest"). They count how rare a word is together, so a page weighs the same wherever it stands. When the host of the rest does not answer, the other two answer alone.

One machine cannot make an index of all pages, so many share the work (`src/rest.mjs`):

1. `plan` writes down which pages the large index has, and where the shares end. Pages are shared out by how well known they are.
2. `sort` reads a part of Wikipedia's files and puts each page into its share. Five machines do this.
3. `share` makes the index of one share. Six machines do this.
4. `finish` joins the shares (`src/merge.mjs`). What comes out is what one machine would have made of all pages, so a search still looks for a word in one place, however many machines made the index. The tables that say where words begin are then in two steps, so that a browser reads a few kB of them and not all.

`src/r2.mjs` puts the files into R2. Its key is the secret `R2`: three lines with the Access Key ID, the Secret Access Key and the address of the account.

## What stands beside a page

Up to twelve pages stand beside each one, and they are chosen by rules as well:

- first the pages where its readers go on. Wikimedia counts each month [how often a link on one page led to another](https://dumps.wikimedia.org/other/clickstream/), from ten times on and without saying who. The English and the Greek Wikipedia count each for itself (`src/moves.mjs`).
- then, where too few were counted, the pages that it is tied to most: those that share its links, lead back to it, or are named in its first sentences (`src/ties.mjs`).

## Websites

About 790,000 pages are about something that has an official website: companies, schools, towns, people, programs. `src/sites.mjs` asks a copy of [Wikidata](https://www.wikidata.org/) at the university of Freiburg for all of them each time a large index is made, about 40 seconds of work, and keeps one address for each: the front page before a page inside, one in English or Greek before other languages, and none that Wikidata says is out of date. The address stands behind the texts of the page, and the page is also found by the name of its website: “nbg” brings the National Bank of Greece. When Wikidata does not answer, the websites of the index before are taken.

Nobody has checked these addresses but the editors of Wikidata, so whoever shows one says where it is from.

## Files

- `src/`: reads Wikipedia, builds the index and the map, and checks them
- `web/`: what a browser needs to search. Every index is published with the copy that belongs to it.
- `test/`: `node --test test/*.test.mjs`

## Texts

The texts come from [Wikipedia](https://www.wikipedia.org/) and are under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Each result links to its page, where its authors are listed. The addresses of the websites come from [Wikidata](https://www.wikidata.org/) and are free of rights (CC0).
