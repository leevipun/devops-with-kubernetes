#!/bin/sh
set -e

FILE="backup-$(date +%Y-%m-%d-%H-%M).sql"

pg_dump > "$FILE"

gcloud storage cp "$FILE" "gs://$BUCKET_NAME/$FILE"