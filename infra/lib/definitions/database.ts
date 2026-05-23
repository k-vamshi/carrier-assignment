import { Duration, RemovalPolicy } from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as rds from "aws-cdk-lib/aws-rds";
import { Construct } from "constructs";

export class TelemetryDatabase extends Construct {
  readonly vpc: ec2.Vpc;
  readonly appLambdaSecurityGroup: ec2.SecurityGroup;
  readonly cluster: rds.DatabaseCluster;

  constructor(scope: Construct, id: string) {
    super(scope, id);

    this.vpc = new ec2.Vpc(this, "TelemetryVpc", {
      maxAzs: 2,
      natGateways: 1,
    });

    this.appLambdaSecurityGroup = new ec2.SecurityGroup(
      this,
      "AppLambdaSecurityGroup",
      {
        vpc: this.vpc,
        allowAllOutbound: true,
        description: "Security group for API and migration lambdas",
      },
    );

    const dbSecurityGroup = new ec2.SecurityGroup(this, "DbSecurityGroup", {
      vpc: this.vpc,
      allowAllOutbound: true,
      description: "Security group for Aurora PostgreSQL cluster",
    });

    dbSecurityGroup.addIngressRule(
      this.appLambdaSecurityGroup,
      ec2.Port.tcp(5432),
      "Allow lambda access to Aurora PostgreSQL",
    );

    this.cluster = new rds.DatabaseCluster(this, "TelemetryAuroraCluster", {
      engine: rds.DatabaseClusterEngine.auroraPostgres({
        version: rds.AuroraPostgresEngineVersion.VER_16_3,
      }),
      credentials: rds.Credentials.fromGeneratedSecret("telemetry_app"),
      defaultDatabaseName: "telemetry",
      writer: rds.ClusterInstance.serverlessV2("writer"),
      readers: [rds.ClusterInstance.serverlessV2("reader")],
      serverlessV2MinCapacity: 0.5,
      serverlessV2MaxCapacity: 2,
      vpc: this.vpc,
      securityGroups: [dbSecurityGroup],
      backup: {
        retention: Duration.days(7),
      },
      removalPolicy: RemovalPolicy.DESTROY,
    });
  }
}
