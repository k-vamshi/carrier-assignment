import { Duration } from "aws-cdk-lib";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as integrations from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as cloudwatch from "aws-cdk-lib/aws-cloudwatch";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as logs from "aws-cdk-lib/aws-logs";
import { Runtime } from "aws-cdk-lib/aws-lambda";
import { PythonFunction } from "@aws-cdk/aws-lambda-python-alpha";
import * as secretsmanager from "aws-cdk-lib/aws-secretsmanager";
import { Construct } from "constructs";

export interface TelemetryApiServiceProps {
  backendPath: string;
  vpc: ec2.IVpc;
  lambdaSecurityGroup: ec2.ISecurityGroup;
  dbSecret: secretsmanager.ISecret;
  apiKeySecret: secretsmanager.ISecret;
}

export class TelemetryApiService extends Construct {
  readonly apiLambda: PythonFunction;
  readonly httpApi: apigwv2.HttpApi;

  constructor(scope: Construct, id: string, props: TelemetryApiServiceProps) {
    super(scope, id);

    this.apiLambda = new PythonFunction(this, "TelemetryApiLambda", {
      entry: props.backendPath,
      index: "app/lambda_handler.py",
      handler: "handler",
      runtime: Runtime.PYTHON_3_12,
      timeout: Duration.seconds(30),
      memorySize: 1024,
      logRetention: logs.RetentionDays.ONE_WEEK,
      reservedConcurrentExecutions: 20,
      vpc: props.vpc,
      securityGroups: [props.lambdaSecurityGroup],
      environment: {
        APP_ENV: "prod",
        APP_NAME: "Device Telemetry API",
        DATABASE_NAME: "telemetry",
        DB_SECRET_ARN: props.dbSecret.secretArn,
        API_KEY_SECRET_ARN: props.apiKeySecret.secretArn,
      },
    });

    props.dbSecret.grantRead(this.apiLambda);
    props.apiKeySecret.grantRead(this.apiLambda);

    this.httpApi = new apigwv2.HttpApi(this, "TelemetryHttpApi", {
      apiName: "telemetry-http-api",
      createDefaultStage: true,
    });

    const integration = new integrations.HttpLambdaIntegration(
      "TelemetryApiIntegration",
      this.apiLambda,
    );

    this.httpApi.addRoutes({
      path: "/{proxy+}",
      methods: [apigwv2.HttpMethod.ANY],
      integration,
    });

    this.httpApi.addRoutes({
      path: "/",
      methods: [apigwv2.HttpMethod.ANY],
      integration,
    });

    new cloudwatch.Alarm(this, "ApiLambdaErrorsAlarm", {
      metric: this.apiLambda.metricErrors({ period: Duration.minutes(5) }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "Alarm when telemetry API lambda has errors",
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });

    new cloudwatch.Alarm(this, "ApiLambdaThrottlesAlarm", {
      metric: this.apiLambda.metricThrottles({ period: Duration.minutes(5) }),
      threshold: 1,
      evaluationPeriods: 1,
      alarmDescription: "Alarm when telemetry API lambda is throttled",
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
  }
}
