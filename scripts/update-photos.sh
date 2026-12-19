#!/bin/bash

# Script to update photos from S3
# This fetches the latest photos and regenerates the data file

set -e
cd "$(dirname "$0")/.."
npm run generate-photos
