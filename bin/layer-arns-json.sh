#!/bin/sh
# Prints the latest layer version of every region in AWS_REGIONS as JSON:
# {"us-east-1": {"arn": "arn:aws:lambda:us-east-1:...:9", "version": 9}, ...}
# Fails if a region has no layer.
set -e

. "$(dirname "$0")/config.sh"

parse_args "$@"

ARNS=$("$(dirname "$0")/get-layer-arns.sh" "$@")

EXPECTED=$(echo "$AWS_REGIONS" | wc -w | tr -d ' ')
FOUND=$(echo "$ARNS" | grep -c '^arn:' || true)

if [ "$FOUND" -ne "$EXPECTED" ]; then
    echo "Error: found layers in $FOUND of $EXPECTED regions" >&2
    exit 1
fi

# arn:aws:lambda:<region>:<account>:layer:<name>:<version>
echo "$ARNS" | jq -Rn '[inputs | split(":") as $p | {key: $p[3], value: {arn: ($p | join(":")), version: ($p[7] | tonumber)}}] | from_entries'
