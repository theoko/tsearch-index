#!/bin/bash
# Writes the official websites of all pages into a file. When the copy of Wikidata does not answer, or answers with a part, those of the newest index that has them are taken. Without any the index is made as it was before there were websites.
# Usage: src/sites.sh <file.gz to write>
# The time limit leaves the job enough time to go on without an answer.
timeout "${LIMIT:-480}" node "$(dirname "$0")/sites.mjs" "$1" && exit 0
rm -f "$1"; TAG=$(gh api "repos/$GITHUB_REPOSITORY/releases?per_page=100" --jq '[.[]|select(.draft|not)|select(any(.assets[]; .name == "sites.gz"))]|sort_by(.published_at)|last.tag_name // empty')
if test -n "$TAG" && gh release download "$TAG" --repo "$GITHUB_REPOSITORY" --pattern sites.gz --output "$1"; then echo "::warning::The websites are those of $TAG"; else rm -f "$1"; echo "::warning::No websites: Wikidata did not answer and no index has them"; fi
