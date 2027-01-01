#!/bin/bash
# Puts the sim on AWS, or updates it. Uses the AWS account that is signed in on this computer. A second run only sends the new version and restarts the server, which ends running matches.
set -euo pipefail; cd "$(dirname "$0")/.."; export AWS_PAGER=""
STACK=deep-space-sim; ACCOUNT=$(aws sts get-caller-identity --query Account --output text); REGION=$(aws configure get region); BUCKET=$STACK-$ACCOUNT-$REGION
node build.mjs
if ! aws s3api head-bucket --bucket "$BUCKET" >/dev/null 2>&1; then
  if [ "$REGION" = us-east-1 ]; then aws s3api create-bucket --bucket "$BUCKET" >/dev/null; else aws s3api create-bucket --bucket "$BUCKET" --create-bucket-configuration "LocationConstraint=$REGION" >/dev/null; fi
  aws s3api put-public-access-block --bucket "$BUCKET" --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
fi
for f in dist/server.mjs dist/index.html dist/2019.html dist/2023.html aws/settings.json; do aws s3 cp --only-show-errors "$f" "s3://$BUCKET/$(basename "$f")"; done
out() { aws cloudformation describe-stacks --stack-name "$STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text 2>/dev/null || true; }
OLD=$(out Server)
if [ -n "$OLD" ] && [ "$OLD" != None ]; then aws ec2 reboot-instances --instance-ids "$OLD"; echo "New version sent, the server restarts (about a minute)."
else
  VPC=$(aws ec2 describe-vpcs --filters Name=is-default,Values=true --query 'Vpcs[0].VpcId' --output text)
  ZONES=$(aws ec2 describe-instance-type-offerings --location-type availability-zone --filters Name=instance-type,Values=c8a.medium --query 'InstanceTypeOfferings[].Location' --output text | tr '\t' ',')
  SUBNET=$(aws ec2 describe-subnets --filters "Name=vpc-id,Values=$VPC" Name=default-for-az,Values=true "Name=availability-zone,Values=$ZONES" --query 'Subnets[0].SubnetId' --output text)
  LIST=$(aws ec2 describe-managed-prefix-lists --filters Name=prefix-list-name,Values=com.amazonaws.global.cloudfront.origin-facing --query 'PrefixLists[0].PrefixListId' --output text)
  aws cloudformation deploy --stack-name "$STACK" --template-file aws/sim.yaml --capabilities CAPABILITY_IAM --parameter-overrides "Vpc=$VPC" "Subnet=$SUBNET" "FromCloudFront=$LIST" "Bucket=$BUCKET"
fi
echo "Page: $(out Page)"
