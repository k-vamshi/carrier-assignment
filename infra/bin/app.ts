import * as cdk from "aws-cdk-lib";
import { TelemetryStack } from "../lib/telemetry-stack";
import { FrontendStack } from "../lib/frontend-stack";

const app = new cdk.App();

const backendStack = new TelemetryStack(app, "TelemetryStack", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? "us-east-1",
  },
});

new FrontendStack(app, "FrontendStack", {
  env: {
    account: process.env.CDK_DEFAULT_ACCOUNT,
    region: process.env.CDK_DEFAULT_REGION ?? "us-east-1",
  },
});
