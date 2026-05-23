import { CustomResource, Duration, Stack } from "aws-cdk-lib";
import * as customResources from "aws-cdk-lib/custom-resources";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as logs from "aws-cdk-lib/aws-logs";
import { Runtime } from "aws-cdk-lib/aws-lambda";
import { PythonFunction } from "@aws-cdk/aws-lambda-python-alpha";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import { Construct } from "constructs";

export interface MigrationRunnerProps {
  backendPath: string;
  vpc: ec2.IVpc;
  lambdaSecurityGroup: ec2.ISecurityGroup;
  dbSecret: secretsmanager.ISecret;
  databaseName: string;
  dependency?: Construct;
}

export class MigrationRunner extends Construct {
  readonly migrationLambda: PythonFunction;

  constructor(scope: Construct, id: string, props: MigrationRunnerProps) {
    super(scope, id);

    this.migrationLambda = new PythonFunction(
      this,
      "TelemetryMigrationLambda",
      {
        entry: props.backendPath,
        index: "app/migrate_handler.py",
        handler: "handler",
        runtime: Runtime.PYTHON_3_12,
        timeout: Duration.minutes(5),
        memorySize: 1024,
        logRetention: logs.RetentionDays.ONE_WEEK,
        vpc: props.vpc,
        securityGroups: [props.lambdaSecurityGroup],
        environment: {
          AWS_REGION: Stack.of(this).region,
          DATABASE_NAME: props.databaseName,
          DB_SECRET_ARN: props.dbSecret.secretArn,
        },
      },
    );

    props.dbSecret.grantRead(this.migrationLambda);

    const provider = new customResources.Provider(this, "MigrationProvider", {
      onEventHandler: this.migrationLambda,
      logRetention: logs.RetentionDays.ONE_WEEK,
    });

    const migrationResource = new CustomResource(
      this,
      "RunDatabaseMigrations",
      {
        serviceToken: provider.serviceToken,
        properties: {
          RunToken: "telemetry-migrations-v1",
        },
      },
    );

    if (props.dependency) {
      migrationResource.node.addDependency(props.dependency);
    }
  }
}
