import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import { Construct } from "constructs";

export class TelemetryAuthSecrets extends Construct {
  readonly apiKeySecret: secretsmanager.Secret;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.apiKeySecret = new secretsmanager.Secret(
      this,
      "TelemetryApiKeySecret",
      {
        description: "API key for device telemetry backend",
        generateSecretString: {
          secretStringTemplate: JSON.stringify({ username: "telemetry" }),
          generateStringKey: "api_key",
          passwordLength: 40,
          excludePunctuation: true,
        },
      },
    );
  }
}
