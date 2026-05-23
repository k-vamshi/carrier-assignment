import * as path from "path";
import { CfnOutput, Stack, StackProps } from "aws-cdk-lib";
import { Construct } from "constructs";

import { TelemetryApiService } from "./definitions/api";
import { TelemetryDatabase } from "./definitions/database";
import { MigrationRunner } from "./definitions/migration-runner";
import { TelemetryAuthSecrets } from "./definitions/secrets";

export class TelemetryStack extends Stack {
  constructor(scope: Construct, id: string, props?: StackProps) {
    super(scope, id, props);

    const backendPath = path.join(__dirname, "..", "..", "backend");

    const database = new TelemetryDatabase(this, "TelemetryDatabase");
    const authSecrets = new TelemetryAuthSecrets(this, "TelemetryAuthSecrets");

    const apiService = new TelemetryApiService(this, "TelemetryApiService", {
      backendPath,
      vpc: database.vpc,
      lambdaSecurityGroup: database.appLambdaSecurityGroup,
      dbSecret: database.cluster.secret!,
      apiKeySecret: authSecrets.apiKeySecret,
    });

    new MigrationRunner(this, "TelemetryMigrationRunner", {
      backendPath,
      vpc: database.vpc,
      lambdaSecurityGroup: database.appLambdaSecurityGroup,
      dbSecret: database.cluster.secret!,
      databaseName: "telemetry",
      dependency: database.cluster,
    });

    new CfnOutput(this, "ApiBaseUrl", {
      value: apiService.httpApi.url ?? "n/a",
      description: "HTTP API base URL",
    });

    new CfnOutput(this, "AuroraClusterEndpoint", {
      value: database.cluster.clusterEndpoint.hostname,
      description: "Aurora PostgreSQL cluster writer endpoint",
    });

    new CfnOutput(this, "AuroraSecretArn", {
      value: database.cluster.secret!.secretArn,
      description: "Secrets Manager ARN for Aurora credentials",
    });

    new CfnOutput(this, "ApiKeySecretArn", {
      value: authSecrets.apiKeySecret.secretArn,
      description: "Secrets Manager ARN storing API key",
    });
  }
}
