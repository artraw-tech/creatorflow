#!/usr/bin/env bash
# Publish the static site in website/ to the gh-pages branch (GitHub Pages source).
# Usage: npm run site:publish   (or: bash scripts/publish-site.sh)
set -euo pipefail

cd "$(dirname "$0")/.."
repo_root="$(pwd)"
remote="${SITE_REMOTE:-origin}"
branch="${SITE_BRANCH:-gh-pages}"
index_dir="$repo_root/.data"
index_file="$index_dir/site-publish.index"

if [ ! -f "website/index.html" ]; then
  echo "website/index.html not found" >&2
  exit 1
fi

mkdir -p "$index_dir"
rm -f "$index_file"

# Stage website/ into a throwaway index so no worktree is needed.
# Run from website/ with the repo's .git dir and an external index file.
(
  cd "$repo_root/website"
  GIT_DIR="$repo_root/.git" \
  GIT_WORK_TREE="$repo_root/website" \
  GIT_INDEX_FILE="$index_file" \
  git add -A .
)
tree="$(GIT_DIR="$repo_root/.git" GIT_INDEX_FILE="$index_file" git write-tree)"
rm -f "$index_file"

parent_args=()
if parent="$(git ls-remote --exit-code --heads "$remote" "$branch" 2>/dev/null | awk '{print $1}' | head -n1)" && [ -n "$parent" ]; then
  parent_args=(-p "$parent")
fi

message="site: publish website/ ($(date -u +%Y-%m-%dT%H:%M:%SZ))"
commit="$(git commit-tree "$tree" "${parent_args[@]}" -m "$message")"

git update-ref "refs/heads/$branch" "$commit"
git push "$remote" "$commit:refs/heads/$branch"
echo "Published website/ to $remote/$branch ($commit)"
echo "Live at: https://artraw-tech.github.io/creatorflow/"
