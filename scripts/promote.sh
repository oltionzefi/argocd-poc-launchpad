#!/usr/bin/env bash
# Copy every app's image tag from stage $1 to stage $2. Only the tag moves; per-stage settings stay.
set -euo pipefail
from=$1 to=$2
[[ $from != "$to" ]] || { echo "from and to are the same stage" >&2; exit 1; }
cd "$(dirname "$0")/../deploy/stages"
for f in "$from"/*.yaml; do
  tag=$(sed -n 's/^  tag: //p' "$f")
  sed -i "s/^  tag: .*/  tag: $tag/" "$to/$(basename "$f")"
  echo "$(basename "$f" .yaml): $tag"
done
