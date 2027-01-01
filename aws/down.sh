#!/bin/bash
# Takes the sim off AWS: the server, its address, the web address, and the bucket with the sim files. After this it costs nothing.
set -euo pipefail; export AWS_PAGER=""
STACK=deep-space-sim; BUCKET=$STACK-$(aws sts get-caller-identity --query Account --output text)-$(aws configure get region)
read -r -p "Remove the sim from AWS? The web address is lost. Type yes: " A; [ "$A" = yes ] || exit 1
aws cloudformation delete-stack --stack-name "$STACK"; aws cloudformation wait stack-delete-complete --stack-name "$STACK"
for f in server.mjs index.html 2019.html 2023.html DeepSpaceSim.html settings.json; do aws s3 rm --only-show-errors "s3://$BUCKET/$f"; done; aws s3api delete-bucket --bucket "$BUCKET"; echo Removed.
